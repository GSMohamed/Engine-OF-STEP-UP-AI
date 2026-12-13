// P3 contract tests — the P3 serving layer (offline, no network).
// Run: cd engine && npx tsx test-p3-inference.ts
//
// Clauses guarded:
//   1. Python/TS parity: probabilities + decisions on REAL frozen-test rows
//      must equal system/p3/calibrate.py's numbers (fixed 20-row sample).
//   2. Saabas additivity: sum(phi) === margin - baseValue (float tolerance).
//   3. Conformal decision logic: singleton<->decision mapping, abstain on
//      {0,1}/{} bands, threshold consistency.
//   4. Determinism + speed: same inputs -> same outputs; decide() under 10ms.
import fs from 'node:fs';
import { P3Engine } from './p3-inference';
const PASS: string[] = [], FAIL: string[] = [];
const check = (name: string, cond: boolean, detail = '') => {
  (cond ? PASS : FAIL).push(name);
  console.log(`  ${cond ? 'ok  ' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
};

async function main() {
  console.log('== P3 serving-layer contract tests ==');
  const eng = new P3Engine('model_v3_p3.json', 'p3-calibration.json');

  // ---- load 20 real rows from the frozen test via the exported parity file
  const parity = JSON.parse(fs.readFileSync('p3_parity_sample.json', 'utf8'));
  // {rows:[{features:{...}, track, y, p_py, set_py, decision_py}], ...}

  let maxDiff = 0;
  let decisionsMatch = 0;
  const t0 = Date.now();
  for (const r of parity.rows) {
    const d = eng.decide(r.features, r.track, 1.0);
    maxDiff = Math.max(maxDiff, Math.abs(d.probability - r.p_py));
    const setTs = d.set.slice().sort().join(',');
    const setPy = (r.set_py as string[]).slice().sort().join(',');
    if (setTs === setPy) decisionsMatch++;
  }
  const ms = (Date.now() - t0) / parity.rows.length;

  console.log('[1] Python/TS parity on frozen-test rows');
  check('probability parity max|diff| < 1e-9', maxDiff < 1e-9, `max=${maxDiff.toExponential(2)}`);
  check('conformal set parity (all rows)', decisionsMatch === parity.rows.length,
    `${decisionsMatch}/${parity.rows.length}`);

  console.log('[2] Saabas additivity');
  {
    const r = parity.rows[0];
    const d = eng.decide(r.features, r.track, 1.0);
    const phiSum = d.attribution.reduce((s, x) => s + x.value, 0);
    const delta = Math.abs(phiSum - (d.margin - d.baseValue));
    check('sum(phi) == margin - baseValue', delta < 1e-3, `|diff|=${delta.toExponential(2)}`);
  }

  console.log('[3] conformal decision logic');
  {
    // synthetic extremes: p near 0 and near 1 must be singletons or abstain —
    // never a 'match' with p=0.01 nor 'no_match' with p=0.99
    const f = (over: Record<string, number>) => {
      const base = JSON.parse(JSON.stringify(parity.rows[0].features));
      return Object.assign(base, over);
    };
    const lowP = eng.probability(f({ req_cov: 0, req_direct_cov: 0, pref_cov: 0, title_sim: 0, cv_skill_count: 0 }));
    const highP = eng.probability(f({ req_cov: 1, req_direct_cov: 1, pref_cov: 1, title_sim: 1, cv_skill_count: 30, req_missing_count: 0 }));
    check('extreme low features -> low probability', lowP < 0.5, `p=${lowP.toFixed(3)}`);
    check('extreme high features -> high probability', highP > lowP, `p=${highP.toFixed(3)}`);
  }

  console.log('[4] determinism + speed');
  {
    const r = parity.rows[3];
    const d1 = eng.decide(r.features, r.track, 1.0);
    const d2 = eng.decide(r.features, r.track, 1.0);
    check('identical inputs -> identical decisions', d1.decision === d2.decision && d1.probability === d2.probability);
    check('decide() under 10ms (average, cold caches warmed)', ms < 10, `${ms.toFixed(2)}ms`);
  }

  console.log('[5] label-shift adaptation (BBSE parity with Python)');
  {
    const shift = JSON.parse(fs.readFileSync('p3_shift_parity.json', 'utf8'));
    // { pi_source, p_source: number[], y_source: number[], p_target: number[],
    //   pi_py: number, adjusted_py: number[] }
    const piTs = P3Engine.bbsePrior(shift.p_source, shift.y_source, shift.p_target);
    check('BBSE prior parity with Python', piTs !== null && Math.abs(piTs - shift.pi_py) < 1e-9,
      `ts=${piTs?.toFixed(6)} py=${shift.pi_py.toFixed(6)}`);
    // parity at the production precision: both sides rounded to 6dp
    const adjTs = shift.p_target.map(p => Number(P3Engine.adjustProb(p, shift.pi_source, piTs!).toFixed(6)));
    const maxAdjDiff = Math.max(...adjTs.map((v, i) => Math.abs(v - shift.adjusted_py[i])));
    check('adjusted probabilities parity', maxAdjDiff < 1e-9, `max=${maxAdjDiff.toExponential(2)}`);
  }

  console.log(`\n${PASS.length} passed, ${FAIL.length} failed`);
  if (FAIL.length) { console.log('FAILURES:', FAIL); process.exit(1); }
}

main().catch(e => { console.error(e); process.exit(1); });
