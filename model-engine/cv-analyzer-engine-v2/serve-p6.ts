// =====================================================================
// serve-p5.ts — P5 production inference API (local, offline, zero-dep).
//
// Serves the v4 production stack (P6): model_v4.json (23 feats, 49-track expanded pool)
// behind the P3Engine class with p6-calibration.json (Sadinle set-valued
// conformal + per-family shrunk thresholds). Runs on plain node:http — no
// framework, no network calls, no external APIs.
//
// Run:      cd model-engine/cv-analyzer-engine-v2 && npx tsx serve-p5.ts
// Env:      PORT (default 8787), HOST (default 127.0.0.1)
//
// Endpoints:
//   GET  /health                 -> readiness + artifact versions
//   POST /decide  {features:{...23...}, track?, mult?}
//        -> P3Decision + latencyMs  (fail-closed: unknown feature => 422)
//   POST /batch   {rows:[{features, track?, mult?}...], priorInfo?}
//        -> decisions[] + optional BBSE label-shift adjusted confidence
//
// Semantics (see AGENT_INTEGRATION_GUIDE.md):
//   decision === 'abstain'  => calibrated right to remain silent — route
//                              the pair to human review, NEVER force a label.
//   'match' / 'no_match'    => conformal singleton + threshold-consistent.
// =====================================================================
import http from 'node:http';
import { P3Engine } from './p3-inference';

const PORT = Number(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? '127.0.0.1';
const MODEL = process.env.P6_MODEL || 'model_v4.json';
const CAL = process.env.P6_CAL || 'p6-calibration.json';

const eng = new P3Engine(MODEL, CAL);
const t0 = Date.now();
let served = 0;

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
      engine: 'P5Engine (P3Engine class)',
      model: MODEL,
      calibration: CAL,
      features: eng.names.length,
      families: Object.keys(eng.cal.conformal.q0_by_family).length,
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
        return json(res, 400, { error: 'body must be { features: {..23..}, track?, mult? }' });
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
      // BBSE display layer: adjust REPORTED confidence for the batch prior
      if (body.priorInfo) {
        const { piEstimated, adjusted } = eng.shiftAdapt(probs, body.priorInfo);
        out.shift = { piEstimated, adjusted };
      }
      return json(res, 200, out);
    } catch (e: any) {
      return json(res, 422, { error: 'fail-closed', message: String(e?.message ?? e) });
    }
  }

  return json(res, 404, { error: 'not found', endpoints: ['GET /health', 'POST /decide', 'POST /batch'] });
});

server.listen(PORT, HOST, () => {
  console.log(`[serve-p5] production stack live on http://${HOST}:${PORT}`);
  console.log(`[serve-p5] model=${MODEL} (23 feats) calibration=${CAL} — offline, zero external calls`);
});
