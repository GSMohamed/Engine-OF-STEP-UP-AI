// =====================================================================
// decision.ts — replaces the "zone of uncertainty -> NVIDIA LLM" branch.
//
// match / no_match  : the model is confident and the CV is readable
// abstain           : human review needed (borderline, unreadable CV, JD without
//                     recognizable skills, probable non-tech CV, unreliable extraction)
// =====================================================================
import fs from 'node:fs';
import { SkillOntology, type Snapshot } from './skill-ontology';
import { SemanticMatcher, TransformersEmbedder } from './semantic-matcher';
import { XgbModel } from './xgb-inference';
import { buildFeatures, type CvInput, type JdInput, type Explain, type Features } from './features';

export type Decision = 'match' | 'no_match' | 'abstain';
export interface LocalDeps { ontology: SkillOntology; model: XgbModel; matcher?: SemanticMatcher }

export interface LocalResult {
  decision: Decision;
  score: number;                 // 0..100 = calibrated probability x 100
  probability: number;
  confidence: number;            // 0..1 distance from the threshold, reduced by extraction quality
  abstainReasons: string[];      // why a human should look (empty when answered)
  explain: Explain;              // covered / missing skills, semantic evidence, unknown terms
  features: Features;
  modelVersion: string;
  ontologyVersion: string;
}

export interface GateConfig {
  minCvChars: number;            // below this the PDF parse probably failed
  minCvSkills: number;           // below this: probably non-tech or unparsed CV
  maxUnverified: number;         // above this the extraction is too unreliable to trust a "clear" verdict
  maxArabicRatio: number;        // share of Arabic letters above which we ABSTAIN (set to 1 once Arabic coverage is proven on the Gold Set)
}
export const DEFAULT_GATES: GateConfig = { minCvChars: 200, minCvSkills: 2, maxUnverified: 0.5, maxArabicRatio: 0.25 };

const arabicRatio = (t: string) => {
  const ar = (t.match(/[\u0600-\u06FF]/g) ?? []).length, letters = (t.match(/\p{L}/gu) ?? []).length;
  return letters ? ar / letters : 0;
};

export async function loadDeps(opts: { snapshotPath: string; modelPath: string; semantic?: boolean; localModelPath?: string }): Promise<LocalDeps> {
  const ontology = new SkillOntology(JSON.parse(fs.readFileSync(opts.snapshotPath, 'utf8')) as Snapshot);
  const model = XgbModel.load(opts.modelPath);
  let matcher: SemanticMatcher | undefined;
  if (opts.semantic) {
    // MUST match how the training features were generated (same on/off, same model)
    matcher = new SemanticMatcher(await TransformersEmbedder.create({ allowRemote: !opts.localModelPath, localModelPath: opts.localModelPath }));
    await matcher.indexNodes(ontology.allNodes().filter(n => n.kind !== 'category').map(n => ({ id: n.id, label: n.label })));
  }
  return { ontology, model, matcher };
}

export async function evaluateLocally(cv: CvInput, jd: JdInput, deps: LocalDeps, gates: GateConfig = DEFAULT_GATES): Promise<LocalResult> {
  const { features, explain } = await buildFeatures(cv, jd, deps.ontology, deps.matcher);
  deps.model.assertFeatures(features);
  const p = deps.model.proba(features);
  const { threshold, abstain } = deps.model.meta;

  // ---- hard gates: cases where the NUMBER cannot be trusted regardless of p ----
  const reasons: string[] = [];
  if (cv.text.length < gates.minCvChars) reasons.push('cv_text_too_short_parse_failed');
  if (features.req_count === 0) reasons.push('jd_has_no_recognized_skills');
  if (features.cv_skill_count < gates.minCvSkills) reasons.push('few_recognized_skills_possible_non_tech_or_unparsed_cv');
  if (features.unverified_ratio > gates.maxUnverified) reasons.push('many_unverified_terms');
  // Never silently REJECT a candidate because of language: until Arabic is validated, route to a human.
  if (arabicRatio(cv.text) > gates.maxArabicRatio) reasons.push('arabic_content_not_validated');

  // ---- model band: inside [low, high] the model itself is not sure ----
  if (p > abstain.low && p < abstain.high) reasons.push('borderline_probability');

  const decision: Decision = reasons.length ? 'abstain' : p >= threshold ? 'match' : 'no_match';
  const span = Math.max(threshold, 1 - threshold);
  const confidence = Math.max(0, Math.min(1, Math.abs(p - threshold) / span)) * (1 - 0.5 * features.unverified_ratio);

  return {
    decision, score: Math.round(p * 100), probability: p, confidence: Number(confidence.toFixed(3)),
    abstainReasons: reasons, explain, features,
    modelVersion: deps.model.meta.version, ontologyVersion: deps.ontology.version,
  };
}

/* =====================================================================
   HOW TO WIRE INTO cv-analysis-service.ts
   (I have not seen that file, so adapt names/types to yours.)

   // once at startup (not per request):
   const deps = await loadDeps({ snapshotPath: 'ontology.snapshot.json', modelPath: 'model.json', semantic: false });

   // BEFORE ----------------------------------------------------------
   // if (heuristicConfidence > 0.8 || heuristicConfidence < 0.4) return instantDecision(...);
   // const llm = await callNvidia(cv, jd);                  // <- remove
   // return blend(localScore, llm);                          // <- remove

   // AFTER -----------------------------------------------------------
   const local = await evaluateLocally(
     { id: cvId, text: cvText },
     { id: jobId, title: job.title, text: job.description, required: job.requiredSkills, preferred: job.preferredSkills },
     deps,
   );
   if (local.decision === 'abstain') {
     return { ...yourLegacyShape(local), needsHumanReview: true, reviewReasons: local.abstainReasons };
   }
   return yourLegacyShape(local);         // finalScore = local.score, strengths/missing = local.explain

   // and enqueue local.explain.unknownTerms into the unknown_terms table (data flywheel)
   ===================================================================== */
