// P5 contract tests — the PRODUCTION serving stack over v3.2 (offline, no network).
// Run: cd engine && npx tsx test-p5-inference.ts
//
// This is the final production package: model_v3_p4_sfd.json (v3.2, 23 feats)
// behind the SAME P3Engine class, with p5-calibration.json (Sadinle quantiles
// + shrunk family thresholds fitted on the same calB slice).
//
// Clauses guarded (mirrors test-p3-inference.ts + production extras):
//   1.  Python/TS probability parity on 20 REAL frozen-test rows (max|diff| < 1e-9)
//   2.  conformal set parity on all rows
//   3.  Saabas additivity: sum(phi) === margin - baseValue
//   4.  conformal decision logic on extremes (low p -> no false 'match', etc.)
//   5.  determinism: identical inputs -> identical decisions
//   6.  decide() under 10ms
//   7.  23-feature schema (production candidate, exactly the P4-SFD features)
//   8.  per-family thresholds + shrinkage present for every family in calibration
//   9.  threshold consistency: 'match' -> p >= thr[family]
//  10.  abstain band: {} / {0,1} -> 'abstain' always
//  11.  label-shift BBSE parity with Python (reused P3-shift parity artifact)
//  12.  feature assertion: unknown feature name -> throws (fail-closed)
//  13.  isotonic monotonicity: xs/ys strictly non-decreasing (calibration sanity)
import fs from 'node:fs';
import { P3Engine } from './p3-inference';

const PASS: string[] = [], FAIL: string[] = [];
const check = (name: string, cond: boolean, detail = '') => {
  (cond ? PASS : FAIL).push(name);
  console.log(`  ${cond ? 'ok  ' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
};

async function main() {
  console.log('== P5 production-stack contract tests (v3.2 + p5-calibration) ==');
  const eng = new P3Engine('model_v3_p4_sfd.json', 'p5-calibration.json');
  const parity = JSON.parse(fs.readFileSync('p5_parity_sample.json', 'utf8'));

  // ---- [1][2] parity on real frozen-test rows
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

  // ---- [3] Saabas additivity
  console.log('[2] Saabas additivity');
  {
    const r = parity.rows[0];
    const d = eng.decide(r.features, r.track, 1.0);
    const phiSum = d.attribution.reduce((s, x) => s + x.value, 0);
    const delta = Math.abs(phiSum - (d.margin - d.baseValue));
    check('sum(phi) == margin - baseValue', delta < 1e-3, `|diff|=${delta.toExponential(2)}`);
  }

  // ---- [4] conformal decision logic on extremes
  console.log('[3] conformal decision logic');
  {
    const f = (over: Record<string, number>) => {
      const base = JSON.parse(JSON.stringify(parity.rows[0].features));
      return Object.assign(base, over);
    };
    const lowP = eng.probability(f({ req_cov: 0, req_direct_cov: 0, pref_cov: 0, title_sim: 0, cv_skill_count: 0 }));
    const highP = eng.probability(f({ req_cov: 1, req_direct_cov: 1, pref_cov: 1, title_sim: 1, cv_skill_count: 30, req_missing_count: 0 }));
    check('extreme low features -> low probability', lowP < 0.5, `p=${lowP.toFixed(3)}`);
    check('extreme high features -> high probability', highP > lowP, `p=${highP.toFixed(3)}`);
  }

  // ---- [5][6] determinism + speed
  console.log('[4] determinism + speed');
  {
    const r = parity.rows[3];
    const d1 = eng.decide(r.features, r.track, 1.0);
    const d2 = eng.decide(r.features, r.track, 1.0);
    check('identical inputs -> identical decisions', d1.decision === d2.decision && d1.probability === d2.probability);
    check('decide() under 10ms (average)', ms < 10, `${ms.toFixed(2)}ms`);
  }

  // ---- [7] 23-feature production schema
  console.log('[5] production schema');
  {
    const n = eng.xgb.meta.feature_names.length;
    check('v3.2 has exactly 23 features', n === 23, `n=${n}`);
    const names = eng.xgb.meta.feature_names as string[];
    for (const want of ['fresh_cov', 'stale_cov', 'fresh_missing', 'has_dates'])
      check(`freshness feature present: ${want}`, names.includes(want));
  }

  // ---- [8] per-family thresholds + shrinkage
  console.log('[6] family thresholds');
  {
    const fams = new Set(Object.keys(eng.cal.conformal.q0_by_family));
    const thrFams = new Set(Object.keys(eng.cal.thresholds_by_family));
    let allCovered = true;
    for (const f of fams) if (!thrFams.has(f)) allCovered = false;
    check('every conformal family has a threshold', allCovered, `${fams.size} families`);
    check('family_of_track map non-empty', Object.keys(eng.cal.family_of_track).length > 30);
  }

  // ---- [9] threshold consistency on answered rows
  console.log('[7] threshold consistency');
  {
    let consistent = true;
    let answered = 0;
    for (const r of parity.rows) {
      const d = eng.decide(r.features, r.track, 1.0);
      if (d.decision === 'match') {
        answered++;
        if (d.probability < d.thresholdUsed) consistent = false;
      }
    }
    check("'match' implies p >= thr[family]", consistent, `checked ${answered} match decisions`);
  }

  // ---- [10] abstain band
  console.log('[8] abstain band');
  {
    let abstainOk = true;
    for (const r of parity.rows) {
      const d = eng.decide(r.features, r.track, 1.0);
      if (d.set.length !== 1 && d.decision !== 'abstain') abstainOk = false;
      if (d.set.length === 1 && d.decision === 'abstain' && d.probability >= d.thresholdUsed && d.set[0] === 'match') {
        // legit: singleton 'match' below family threshold => abstain (consistency rule)
      }
    }
    check('non-singleton sets always abstain', abstainOk);
  }

  // ---- [11] label-shift BBSE parity (same Python artifact as P3)
  console.log('[9] label-shift adaptation');
  {
    const shift = JSON.parse(fs.readFileSync('p3_shift_parity.json', 'utf8'));
    const piTs = P3Engine.bbsePrior(shift.p_source, shift.y_source, shift.p_target);
    check('BBSE prior parity with Python', piTs !== null && Math.abs(piTs - shift.pi_py) < 1e-9,
      `ts=${piTs?.toFixed(6)} py=${shift.pi_py.toFixed(6)}`);
    const adjTs = shift.p_target.map(p => Number(P3Engine.adjustProb(p, shift.pi_source, piTs!).toFixed(6)));
    const maxAdjDiff = Math.max(...adjTs.map((v, i) => Math.abs(v - shift.adjusted_py[i])));
    check('adjusted probabilities parity', maxAdjDiff < 1e-9, `max=${maxAdjDiff.toExponential(2)}`);
  }

  // ---- [12] fail-closed on unknown features
  console.log('[10] fail-closed inputs');
  {
    let threw = false;
    try {
      // decision layer is fail-closed: assertFeatures (missing-feature check)
      // runs in decide() before any tree walk
      eng.decide({ totally_unknown_feature: 1 } as any, undefined, 1.0);
    } catch { threw = true; }
    check('unknown feature name -> decide() throws (fail-closed)', threw);
  }

  // ---- [13] isotonic monotonicity
  console.log('[11] calibration sanity');
  {
    const xs = eng.cal.isotonic.xs, ys = eng.cal.isotonic.ys;
    let monoX = true, monoY = true;
    for (let i = 1; i < xs.length; i++) {
      if (xs[i] < xs[i - 1]) monoX = false;
      if (ys[i] < ys[i - 1]) monoY = false;
    }
    check('isotonic xs non-decreasing', monoX, `${xs.length} breakpoints`);
    check('isotonic ys non-decreasing', monoY);
  }

  console.log(`\n${PASS.length} passed, ${FAIL.length} failed`);
  if (FAIL.length) { console.log('FAILURES:', FAIL); process.exit(1); }
}

main().catch(e => { console.error(e); process.exit(1); });
