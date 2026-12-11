// =====================================================================
// shadow-mode.ts — run the local engine NEXT TO the current (NVIDIA) flow and log both.
// Hard rules:
//   * never awaited by the request, never throws, has a timeout  -> zero impact on users
//   * stores ids + features + scores, NOT the raw CV text       -> minimal personal data
//   * the legacy (LLM) score is NOT ground truth: disagreements are used to choose
//     which pairs a human should label, not as labels themselves.
// =====================================================================
import { evaluateLocally, type LocalDeps, type LocalResult } from './decision';
import type { CvInput, JdInput } from './features';

export interface ShadowRow {
  cv_id: string;
  jd_id: string;
  local_decision: string;
  local_score: number;
  abstain_reasons: string;           // comma-joined
  features_json: string;
  missing_json: string;
  legacy_score: number | null;
  legacy_decision: string | null;
  disagrees: boolean;
  latency_ms: number;
  model_version: string;
  ontology_version: string;
}
export type ShadowSink = (row: ShadowRow) => Promise<void>;     // e.g. INSERT into shadow_evaluations via your DB client

/** "Disagree" = both answered and the verdicts differ, or scores are far apart. */
export function disagrees(local: LocalResult, legacy?: { score: number; decision?: string }, delta = 25): boolean {
  if (!legacy || local.decision === 'abstain') return false;
  const legacyYes = legacy.decision ? legacy.decision === 'match' : legacy.score >= 50;
  return (local.decision === 'match') !== legacyYes || Math.abs(local.score - legacy.score) >= delta;
}

export function shadowEvaluate(a: {
  cv: CvInput; jd: JdInput; deps: LocalDeps; sink: ShadowSink;
  legacy?: { score: number; decision?: string };
  enabled?: boolean; timeoutMs?: number;
}): void {
  if (a.enabled === false) return;
  const t0 = Date.now();
  const work = (async () => {
    const r = await evaluateLocally(a.cv, a.jd, a.deps);
    await a.sink({
      cv_id: a.cv.id, jd_id: a.jd.id,
      local_decision: r.decision, local_score: r.score, abstain_reasons: r.abstainReasons.join(','),
      features_json: JSON.stringify(r.features), missing_json: JSON.stringify(r.explain.missing),
      legacy_score: a.legacy?.score ?? null, legacy_decision: a.legacy?.decision ?? null,
      disagrees: disagrees(r, a.legacy), latency_ms: Date.now() - t0,
      model_version: r.modelVersion, ontology_version: r.ontologyVersion,
    });
  })();
  const timeout = new Promise<void>((_, rej) => setTimeout(() => rej(new Error('shadow timeout')), a.timeoutMs ?? 5000));
  void Promise.race([work, timeout]).catch(e => console.warn('[shadow] skipped:', e instanceof Error ? e.message : e));
}

/* ---------------------------------------------------------------------
   SQL (Postgres / Supabase):

   CREATE TABLE shadow_evaluations (
     id BIGSERIAL PRIMARY KEY, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
     cv_id TEXT NOT NULL, jd_id TEXT NOT NULL,
     local_decision TEXT NOT NULL, local_score INT NOT NULL, abstain_reasons TEXT,
     features_json JSONB NOT NULL, missing_json JSONB,
     legacy_score INT, legacy_decision TEXT, disagrees BOOLEAN NOT NULL DEFAULT FALSE,
     latency_ms INT, model_version TEXT, ontology_version TEXT,
     human_label SMALLINT                        -- filled later by a reviewer: this is the real Gold Set
   );

   -- queue for human labelling: biggest disagreements + abstains first
   SELECT cv_id, jd_id, local_score, legacy_score, abstain_reasons
   FROM shadow_evaluations
   WHERE human_label IS NULL AND (disagrees OR local_decision = 'abstain')
   ORDER BY abs(local_score - coalesce(legacy_score, local_score)) DESC LIMIT 100;

   CALL SITE in cv-analysis-service.ts (AFTER the legacy result exists; do not await):
     shadowEvaluate({ cv: {id: cvId, text: cvText}, jd: {id: jobId, title, text: desc, required, preferred},
                      deps, sink: insertShadowRow, legacy: { score: legacyResult.finalScore },
                      enabled: process.env.LOCAL_SHADOW === '1' });
   --------------------------------------------------------------------- */
