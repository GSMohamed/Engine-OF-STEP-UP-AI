// =====================================================================
// serve-p7.ts — P7 production inference API (local, offline, zero-dep).
//
// Serves the v5 production stack: model_v5.json (27 feats = 23 frozen +
// 4 routing) behind the P3Engine class with p7-calibration.json (Sadinle
// set-valued conformal over the NOVELTY-EXTENDED calibration set +
// per-family shrunk thresholds), plus a live /route endpoint that computes
// the 4 routing features from raw CV/JD texts via the TS router
// (p7-route-features.ts over p7-route-profiles.json).
//
// Run:      cd model-engine/cv-analyzer-engine-v2 && npx tsx serve-p7.ts
// Env:      PORT (default 8787), HOST (default 127.0.0.1), P7_MODEL, P7_CAL
//
// Endpoints:
//   GET  /health                 -> readiness + artifact versions
//   POST /decide  {features:{..27..}, track?, mult?}
//        -> P3Decision + latencyMs  (fail-closed: unknown feature => 422)
//   POST /route   {cvText, jdTitle?, jdText}
//        -> the 4 routing features computed from TEXTS (deterministic)
//   POST /batch   {rows:[{features, track?, mult?}...], priorInfo?}
//        -> decisions[] + optional BBSE label-shift adjusted confidence
//   POST /ingest  {fileB64, fileName, wantSections?, jdText?, jdTitle?, features?}
//        -> raw file (PDF/DOCX/image/txt) -> text (OCR ara+eng when needed)
//           + sections + optional route/decision when jdText is given
//   POST /evaluate {cvText, jdText, jdTitle?, mult?}
//        -> ONE-CALL integration: sections + JD structure + route + decision
//
// Semantics (see AGENT_INTEGRATION_GUIDE.md):
//   decision === 'abstain'  => calibrated right to remain silent — route
//                              the pair to human review, NEVER force a label.
//   'match' / 'no_match'    => conformal singleton + threshold-consistent.
// =====================================================================
import http from 'node:http';
import fs from 'node:fs';
import { P3Engine } from './p3-inference';
import { RouteRouter } from './p7-route-features';
import { extractRawText, extractSections, extractJdSections } from './ingest';
import { SkillOntology } from './skill-ontology';
import { SemanticMatcher, TransformersEmbedder } from './semantic-matcher';
import { buildFeatures, type CvInput, type JdInput, type Features } from './features';

const PORT = Number(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? '127.0.0.1';
// v10.1 (the clean retrain that closes train/serve skew) is the production
// default: the nosem 24-feature anti-bloat depth-6 model over the CLEAN
// tree-canonical-JD router profiles (zero raw CVs / zero ESCO prose unigrams)
// + the exclude_hints ontology ("star schema, snowflake" no longer extracts
// the Snowflake cloud DW) + max-F1 calibration thresholds floored at
// 0.85*global. v10/v9/v8/v7 stay loadable via P7_MODEL/P7_CAL.
const MODEL = process.env.P7_MODEL || 'model_v10_1_nosem.json';
const CAL = process.env.P7_CAL || 'p9-calibration-v10_1-nosem.json';

const eng = new P3Engine(MODEL, CAL);
const router = new RouteRouter(JSON.parse(fs.readFileSync('p7-route-profiles.json', 'utf8')));
// family-level routing (P8): route_norm/rank measured over the JD track's
// conformal FAMILY — robust to title-vs-body naming drift in real JDs
router.setFamilyMap((eng.cal as any).family_of_track ?? {});
const t0 = Date.now();
let served = 0;

/** Feature adapter: the pipeline always computes the full 27-feature vector;
 * a NOSEM model (24 features, e.g. model_v9_nosem) must not receive the
 * sem_* keys — assertFeatures is fail-closed on unknown names. Subselect
 * EXACTLY the model's feature_names, keeping the full vector for the API
 * response (so callers still see the whole evidence). */
function featuresForModel(feats: Record<string, number>): Record<string, number> {
  const want = (eng as any).names as string[] | undefined;
  if (!want) return feats;
  const out: Record<string, number> = {};
  for (const n of want) out[n] = feats[n] ?? 0;
  return out;
}

// ---- full-pipeline engine (lazy: e5 weighs ~118MB, load on first use) ----
const ONTOLOGY = process.env.P7_ONTOLOGY || 'ontology.snapshot.json';
const RECENT_FRESHNESS_FILE = process.env.P7_FRESHNESS || null; // optional {cv_id:{skill:year}} — freshness features default to 0 otherwise
let fullPipe: {
  ont: SkillOntology;
  matcher: SemanticMatcher | null;
} | null = null;

async function getPipeline(): Promise<{ ont: SkillOntology; matcher: SemanticMatcher | null }> {
  if (fullPipe) return fullPipe;
  const ont = new SkillOntology(JSON.parse(fs.readFileSync(ONTOLOGY, 'utf8')) as any);
  let matcher: SemanticMatcher | null = null;
  try {
    const emb = await TransformersEmbedder.create({ allowRemote: false });
    matcher = new SemanticMatcher(emb);
    console.log('[serve-p7] e5 embedder loaded (local ONNX, offline)');
  } catch (e: any) {
    // e5 unavailable => semantic features degrade to 0. This is an OFFICIALLY
    // SUPPORTED mode (report problem 2): a model trained without the sem_*
    // features would avoid the train/serve skew entirely; with v8 the sem_*
    // weights simply lose their contribution and the decision stays valid
    // (slightly less recall). The e5 download is one command:
    //   bash scripts/download_e5_model.sh   (~118MB, Xenova/multilingual-e5-small)
    console.warn('[serve-p7] e5 not available, semantic features degraded:', String(e?.message ?? e).slice(0, 120));
  }
  fullPipe = { ont, matcher };
  return fullPipe;
}

/** Compute ALL 27 features from raw CV/JD texts (the frozen training path). */
async function fullFeatures(cvText: string, jdTitle: string, jdText: string): Promise<Features & Record<string, number>> {
  const { ont, matcher } = await getPipeline();
  const cv: CvInput = { id: 'req', text: cvText };
  const jd: JdInput = { id: 'req', title: jdTitle, text: jdText };
  const { features } = await buildFeatures(cv, jd, ont, matcher ?? undefined);
  // ---- freshness features (EXACTLY the sfd_gate.py / build_features_v4.py
  // code path): bind each extracted skill to its LAST mentioned year within
  // ±12 tokens, then decay = 0.5 ** (years_since / 5) over covered reqs.
  const FRESH: Record<string, number> = freshnessFeatures(cvText, jdText, ont);
  const rf = router.routeFeatures(cvText, jdTitle, jdText);
  return { ...features, ...FRESH, ...rf };
}

// ---- freshness (mirror of p4-extract-recency.ts + sfd_gate.py) ----------
const YEARS_WINDOW = 12;
const HALF_LIFE = 5.0;
const NOW_YEAR = 2026;

function normTok(t: string): string[] {
  return t.toLowerCase().replace(/[^a-z0-9\u0600-\u06FF ]+/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
}
function yearsInTokenSpace(text: string): Map<number, number> {
  const toks = normTok(text);
  const at = new Map<number, number>();
  for (let i = 0; i < toks.length; i++) {
    const m = toks[i].match(/^(19|20)\d{2}$/);
    if (m) {
      const y = Number(toks[i]);
      if (1950 <= y && y <= 2035) at.set(i, y);
    }
  }
  return at;
}
function findMentions(toks: string[], needle: string[]): number[] {
  const at: number[] = [];
  for (let i = 0; i + needle.length <= toks.length; i++) {
    let ok = true;
    for (let j = 0; j < needle.length; j++) if (toks[i + j] !== needle[j]) { ok = false; break; }
    if (ok) at.push(i);
  }
  return at;
}
function freshnessFeatures(cvText: string, jdText: string, ont: SkillOntology): Record<string, number> {
  try {
    const req = (() => {
      const { direct } = ont.extract(jdText);
      return [...direct.keys()].map(id => ont.label(id));
    })();
    const cvToks = normTok(cvText);
    const yearAt = yearsInTokenSpace(cvText);
    const rec: Record<string, number | null> = {};
    const { direct } = ont.extract(cvText);
    for (const nodeId of direct.keys()) {
      const label = ont.label(nodeId);
      const positions = findMentions(cvToks, normTok(label));
      if (!positions.length) continue;
      let lastYear: number | null = null;
      for (const pos of positions) {
        for (let d = -YEARS_WINDOW; d <= YEARS_WINDOW; d++) {
          const y = yearAt.get(pos + d);
          if (y !== undefined && (lastYear === null || y > lastYear)) lastYear = y;
        }
      }
      rec[label] = lastYear;
    }
    if (!req.length) {
      return { fresh_cov: 0, stale_cov: 0, fresh_missing: 0, has_dates: yearAt.size > 0 ? 1 : 0 };
    }
    const covered: number[] = [];
    let missing = 0;
    for (const lab of req) {
      const y = rec[lab];
      if (y === undefined) { missing++; continue; }         // not in CV at all
      if (y === null) continue;                              // present, year unknown
      covered.push(Math.pow(0.5, Math.max(0, NOW_YEAR - y) / HALF_LIFE));
    }
    const mean = (a: number[]) => a.length ? a.reduce((x, s) => x + s, 0) / a.length : 0;
    return {
      fresh_cov: Number(mean(covered).toFixed(4)),
      stale_cov: Number(mean(covered.map(c => 1 - c)).toFixed(4)),
      fresh_missing: Number((missing / Math.max(1, req.length)).toFixed(4)),
      has_dates: yearAt.size > 0 ? 1 : 0,
    };
  } catch {
    // graceful degradation — never NaN (production contract)
    return { fresh_cov: 0, stale_cov: 0, fresh_missing: 0, has_dates: 0 };
  }
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 10_000_000) req.destroy(); });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function json(res: http.ServerResponse, code: number, obj: unknown) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  const url = (req.url ?? '/').split('?')[0];

  // ---- health -------------------------------------------------------
  if (req.method === 'GET' && url === '/health') {
    return json(res, 200, {
      ok: true,
      engine: 'P7Engine (P3Engine class + TS route router)',
      model: MODEL,
      calibration: CAL,
      features: eng.names.length,
      families: Object.keys(eng.cal.conformal.q0_by_family).length,
      routerTracks: router.nTracks,
      uptimeS: Number(((Date.now() - t0) / 1000).toFixed(1)),
      decisionsServed: served,
      offline: true,
    });
  }

  // ---- single decision ----------------------------------------------
  if (req.method === 'POST' && url === '/decide') {
    try {
      const body = JSON.parse(await readBody(req) || '{}');
      const { features, track, mult } = body ?? {};
      if (!features || typeof features !== 'object') {
        return json(res, 400, { error: 'body must be { features: {..27..}, track?, mult? }' });
      }
      const t = Date.now();
      const d = eng.decide(features, track, typeof mult === 'number' ? mult : 1.0);
      const latencyMs = Number((Date.now() - t).toFixed(3));
      served++;
      return json(res, 200, { ...d, latencyMs });
    } catch (e: any) {
      // fail-closed: unknown feature name, wrong types => explicit 422, never a guess
      return json(res, 422, { error: 'fail-closed', message: String(e?.message ?? e) });
    }
  }

  // ---- routing features from raw texts --------------------------------
  if (req.method === 'POST' && url === '/route') {
    try {
      const body = JSON.parse(await readBody(req) || '{}');
      const { cvText, jdTitle, jdText } = body ?? {};
      if (typeof cvText !== 'string' || typeof jdText !== 'string') {
        return json(res, 400, { error: 'body must be { cvText: string, jdTitle?: string, jdText: string }' });
      }
      const t = Date.now();
      const f = router.routeFeatures(cvText, typeof jdTitle === 'string' ? jdTitle : '', jdText);
      const jdTrack = router.jdTrackOf(jdText, typeof jdTitle === 'string' ? jdTitle : '');
      served++;
      return json(res, 200, { features: f, jdTrack, latencyMs: Number((Date.now() - t).toFixed(3)) });
    } catch (e: any) {
      return json(res, 422, { error: 'fail-closed', message: String(e?.message ?? e) });
    }
  }

  // ---- batch + optional label-shift adaptation -----------------------
  if (req.method === 'POST' && url === '/batch') {
    try {
      const body = JSON.parse(await readBody(req) || '{}');
      const rows: any[] = body?.rows;
      if (!Array.isArray(rows) || rows.length === 0) {
        return json(res, 400, { error: 'body must be { rows: [{features, track?, mult?}], priorInfo? }' });
      }
      const t = Date.now();
      const probs: number[] = [];
      const decisions = rows.map((r) => {
        const d = eng.decide(r.features, r.track, typeof r.mult === 'number' ? r.mult : 1.0);
        probs.push(d.probability);
        served++;
        return d;
      });
      const out: any = { n: rows.length, decisions, latencyMs: Number((Date.now() - t).toFixed(3)) };
      if (body.priorInfo) {
        const { piEstimated, adjusted } = eng.shiftAdapt(probs, body.priorInfo);
        out.shift = { piEstimated, adjusted };
      }
      return json(res, 200, out);
    } catch (e: any) {
      return json(res, 422, { error: 'fail-closed', message: String(e?.message ?? e) });
    }
  }

  // ---- ingest: raw file -> sections (+ optional full decision) --------
  // body (JSON): { fileB64, fileName, jd?: {title?, text} | jdB64+jdName }
  // multipart and raw-binary are NOT accepted: the site layer already reads
  // uploads into base64. OCR (ara+eng) runs automatically when needed.
  if (req.method === 'POST' && url === '/ingest') {
    try {
      const body = JSON.parse(await readBody(req) || '{}');
      const { fileB64, fileName, wantSections } = body ?? {};
      if (typeof fileB64 !== 'string' || typeof fileName !== 'string') {
        return json(res, 400, { error: 'body must be { fileB64: base64 string, fileName: string, wantSections?: boolean }' });
      }
      const t = Date.now();
      const buf = Buffer.from(fileB64, 'base64');
      const ing = extractRawText(buf, fileName);
      const out: any = {
        method: ing.method,
        ocrUsed: ing.ocrUsed,
        pages: ing.pages ?? null,
        text: ing.text,
      };
      if (wantSections !== false) {
        const secs = extractSections(ing.text);
        out.sections = secs.map(s => ({ kind: s.kind, header: s.header, text: s.text }));
      }
      if (typeof body.jdText === 'string') {
        const jdTitle = typeof body.jdTitle === 'string' ? body.jdTitle : '';
        const feats = await fullFeatures(ing.text, jdTitle, body.jdText);
        const jdTrack = router.jdTrackOf(body.jdText, jdTitle);
        out.route = { features: router.routeFeatures(ing.text, jdTitle, body.jdText), jdTrack };
        out.features = feats;
        out.decision = eng.decide(featuresForModel(feats), jdTrack ?? undefined, 1.0);
      }
      served++;
      out.latencyMs = Number((Date.now() - t).toFixed(1));
      return json(res, 200, out);
    } catch (e: any) {
      return json(res, 422, { error: 'ingest-failed', message: String(e?.message ?? e) });
    }
  }

  // ---- evaluate: CV text + JD text -> sections, route, decision -------
  // The one-call integration endpoint for the website:
  //   { cvText, jdText, jdTitle? }  ->  { sections, jd, route, decision }
  if (req.method === 'POST' && url === '/evaluate') {
    try {
      const body = JSON.parse(await readBody(req) || '{}');
      const { cvText, jdText } = body ?? {};
      if (typeof cvText !== 'string' || typeof jdText !== 'string' || !cvText.trim() || !jdText.trim()) {
        return json(res, 400, { error: 'body must be { cvText: string, jdText: string, jdTitle?: string }' });
      }
      const t = Date.now();
      const secs = extractSections(cvText);
      const jd = extractJdSections(jdText);
      const jdTitle = typeof body.jdTitle === 'string' && body.jdTitle.trim() ? body.jdTitle : (jd.title ?? '');
      const feats = await fullFeatures(cvText, jdTitle, jdText);
      const jdTrack = router.jdTrackOf(jdText, jdTitle);
      const decision = eng.decide(featuresForModel(feats), jdTrack ?? undefined, typeof body.mult === 'number' ? body.mult : 1.0);
      served++;
      return json(res, 200, {
        cvSections: secs.map(s => ({ kind: s.kind, header: s.header, text: s.text })),
        jd: { title: jdTitle || undefined, track: jdTrack ?? undefined,
              responsibilities: jd.responsibilities || undefined,
              requirements: jd.requirements || undefined,
              niceToHave: jd.niceToHave || undefined },
        route: { features: router.routeFeatures(cvText, jdTitle, jdText), jdTrack },
        features: feats,
        decision,
        latencyMs: Number((Date.now() - t).toFixed(1)),
      });
    } catch (e: any) {
      return json(res, 422, { error: 'fail-closed', message: String(e?.message ?? e) });
    }
  }

  return json(res, 404, { error: 'not found', endpoints: ['GET /health', 'POST /decide', 'POST /route', 'POST /batch', 'POST /ingest', 'POST /evaluate'] });
});

server.listen(PORT, HOST, () => {
  console.log(`[serve-p7] production stack live on http://${HOST}:${PORT}`);
  console.log(`[serve-p7] model=${MODEL} (27 feats) calibration=${CAL} router=${router.nTracks} tracks — offline, zero external calls`);
});
