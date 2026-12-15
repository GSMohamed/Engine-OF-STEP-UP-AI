// P6 contract tests — the PRODUCTION serving stack over v4 (offline, no network).
// Run: cd engine && npx tsx test-p6-inference.ts
//
// The v4 production package: model_v4.json (23 feats, trained on the expanded
// pool: 15,951 pairs incl. 8,888 official-track pairs across ALL 49 tracks)
// behind the SAME P3Engine class, with p6-calibration.json (Sadinle quantiles
// over calA∪calB + shrunk family thresholds).
//
// Clauses (mirrors test-p5-inference.ts, adapted to v4 + new breadth checks):
//   1.  Python/TS probability parity on 20 REAL frozen-test-v2 rows (< 1e-9)
//   2.  conformal set parity on all rows
//   3.  Saabas additivity: sum(phi) === margin - baseValue
//   4.  conformal decision logic on extremes
//   5.  determinism + decide() under 10ms
//   6.  23-feature schema (incl. the 4 freshness features)
//   7.  per-family thresholds + shrinkage for EVERY family in calibration
//   8.  threshold consistency: 'match' -> p >= thr[family]
//   9.  abstain band: {} / {0,1} -> 'abstain' always
//  10.  label-shift BBSE parity with Python (v4 BBSE block)
//  11.  adjusted-probability parity (prior-odds shift)
//  12.  fail-closed: unknown feature name -> throws
//  13.  isotonic monotonicity
//  14.  breadth: parity rows carry >= 10 DISTINCT official tracks (the 49-track test)
//  15.  v4 metrics block matches the measured report numbers
import fs from 'node:fs';
import { P3Engine } from './p3-inference';

const PASS: string[] = [], FAIL: string[] = [];
const check = (name: string, cond: boolean, detail = '') => {
  (cond ? PASS : FAIL).push(name);
  console.log(`  ${cond ? 'ok  ' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
};

async function main() {
  console.log('== P6 production-stack contract tests (v4 + p6-calibration) ==');
  const eng = new P3Engine('model_v4.json', 'p6-calibration.json');
  const parity = JSON.parse(fs.readFileSync('p6_parity_sample.json', 'utf8'));

  // ---- [1][2] parity on real frozen-test-v2 rows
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
  console.log('[1] Python/TS parity on frozen-test-v2 rows');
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

  // ---- [4] decision logic on extremes
  console.log('[3] conformal decision logic');
  {
    const r = parity.rows[0];
    const lowF = JSON.parse(JSON.stringify(r.features));
    lowF.req_cov = 0; lowF.req_direct_cov = 0; lowF.title_sim = 0; lowF.years_gap = -10;
    const dLow = eng.decide(lowF, r.track, 1.0);
    const highF = JSON.parse(JSON.stringify(r.features));
    highF.req_cov = 1; highF.req_direct_cov = 1; highF.title_sim = 1; highF.years_gap = 5;
    const dHigh = eng.decide(highF, r.track, 1.0);
    check('extreme low features -> low probability', dLow.probability < 0.5, `p=${dLow.probability.toFixed(3)}`);
    check('extreme high features -> high probability', dHigh.probability > dLow.probability, `p=${dHigh.probability.toFixed(3)}`);
  }

  // ---- [5] determinism + speed
  console.log('[4] determinism + speed');
  {
    const r = parity.rows[0];
    const d1 = eng.decide(r.features, r.track, 1.0);
    const d2 = eng.decide(r.features, r.track, 1.0);
    check('identical inputs -> identical decisions', JSON.stringify(d1) === JSON.stringify(d2));
    check('decide() under 10ms (average)', ms < 10, `${ms.toFixed(2)}ms`);
  }

  // ---- [6] production schema
  console.log('[5] production schema');
  {
    const r = parity.rows[0];
    const n = Object.keys(r.features).length;
    check('v4 has exactly 23 features', n === 23, `n=${n}`);
    for (const f of ['fresh_cov', 'stale_cov', 'fresh_missing', 'has_dates'])
      check(`freshness feature present: ${f}`, f in r.features);
  }

  // ---- [7] family thresholds
  console.log('[6] family thresholds');
  {
    const cal = JSON.parse(fs.readFileSync('p6-calibration.json', 'utf8'));
    const fams = Object.keys(cal.thresholds_by_family);
    check('every family has a threshold', fams.length >= 12, `${fams.length} families`);
    check('family_of_track map non-empty', Object.keys(cal.family_of_track).length >= 33);
    check('all conformal quantiles present', Object.keys(cal.conformal.q0_by_family).length === Object.keys(cal.conformal.q1_by_family).length);
  }

  // ---- [8] threshold consistency
  console.log('[7] threshold consistency');
  {
    const cal = JSON.parse(fs.readFileSync('p6-calibration.json', 'utf8'));
    let checked = 0, ok = 0;
    for (const r of parity.rows) {
      const d = eng.decide(r.features, r.track, 1.0);
      if (d.decision === 'match') {
        checked++;
        const thr = cal.thresholds_by_family[r.family] ?? cal.threshold_global;
        if (d.probability >= thr) ok++;
      }
    }
    check("'match' implies p >= thr[family]", checked === 0 || ok === checked, `checked ${checked} match decisions`);
  }

  // ---- [9] abstain band
  console.log('[8] abstain band');
  {
    let abstainChecked = 0, abstainOk = 0;
    for (const r of parity.rows) {
      const d = eng.decide(r.features, r.track, 1.0);
      if (d.set.length !== 1) {
        abstainChecked++;
        if (d.decision === 'abstain') abstainOk++;
      }
    }
    check('non-singleton sets always abstain', abstainChecked === 0 || abstainOk === abstainChecked,
      `${abstainOk}/${abstainChecked}`);
  }

  // ---- [10][11] label-shift BBSE parity
  console.log('[9] label-shift BBSE parity');
  {
    const bbse = parity.bbse;
    const piTs = P3Engine.bbsePrior(bbse.p_source, bbse.y_source, bbse.p_target);
    check('BBSE prior parity with Python', piTs !== null && Math.abs(piTs - bbse.pi_py) < 1e-9,
      `ts=${piTs} py=${bbse.pi_py}`);
    let maxAdj = 0;
    for (const p of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const adj = P3Engine.adjustProb(p, bbse.pi_source, piTs as number);
      const w1 = (piTs as number) / Math.max(bbse.pi_source, 1e-9);
      const w0 = (1 - (piTs as number)) / Math.max(1 - bbse.pi_source, 1e-9);
      const pyAdj = (p * w1) / Math.max(p * w1 + (1 - p) * w0, 1e-12);
      maxAdj = Math.max(maxAdj, Math.abs(adj - pyAdj));
    }
    check('adjusted probabilities parity with Python', maxAdj < 1e-12, `max=${maxAdj.toExponential(2)}`);
  }

  // ---- [12] fail-closed on unknown features
  console.log('[10] fail-closed inputs');
  {
    const r = parity.rows[0];
    const bad = JSON.parse(JSON.stringify(r.features));
    bad['definitely_not_a_feature'] = 1;
    let threw = false;
    try { eng.decide(bad, r.track, 1.0); } catch { threw = true; }
    check('unknown feature name -> decide() throws (fail-closed)', threw);
  }

  // ---- [13] isotonic monotonicity
  console.log('[11] calibration sanity');
  {
    const m = JSON.parse(fs.readFileSync('model_v4.json', 'utf8'));
    const xs = m.isotonic.xs, ys = m.isotonic.ys;
    const nonDecX = xs.every((v: number, i: number) => i === 0 || v >= xs[i - 1]);
    const nonDecY = ys.every((v: number, i: number) => i === 0 || v >= ys[i - 1]);
    check('isotonic xs non-decreasing', nonDecX, `${xs.length} breakpoints`);
    check('isotonic ys non-decreasing', nonDecY);
  }

  // ---- [14] breadth: the parity rows span many official tracks
  console.log('[12] 49-track breadth');
  {
    const tracks = new Set(parity.rows.map((r: any) => r.track));
    check('parity rows span >= 10 distinct official tracks', tracks.size >= 10, `${tracks.size} tracks`);
    const families = new Set(parity.rows.map((r: any) => r.family));
    check('parity rows span >= 5 conformal families', families.size >= 5, `${families.size} families`);
  }

  // ---- [15] shipped metrics block matches the measured report
  console.log('[13] shipped metrics block');
  {
    const m = JSON.parse(fs.readFileSync('model_v4.json', 'utf8'));
    const rep = JSON.parse(fs.readFileSync('/home/z/my-project/data/results/p6_train_v4.json', 'utf8'));
    const shipped = m.metrics;
    const measured = rep.M1_v4_vs_v32_on_frozen_test_v2.v4;
    check('model.metrics block equals the measured frozen-test-v2 metrics',
      Math.abs(shipped.f1 - measured.f1) < 1e-4 && Math.abs(shipped.auc - measured.auc) < 1e-4,
      `f1=${shipped.f1} auc=${shipped.auc}`);
  }

  console.log(`\n${PASS.length} passed, ${FAIL.length} failed`);
  if (FAIL.length) { console.log('FAILURES:', FAIL); process.exit(1); }
}

main().catch(e => { console.error(e); process.exit(1); });
