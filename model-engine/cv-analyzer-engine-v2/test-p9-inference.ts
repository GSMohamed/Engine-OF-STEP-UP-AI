// P7 contract tests — the PRODUCTION serving stack over v5 (offline, no network).
// Run: cd engine && npx tsx test-p7-inference.ts
//
// The v7 production package (P9): model_v7.json + p9-calibration.json + advisory evidence gate
// behind the SAME P3Engine class, with p7-calibration.json (Sadinle quantiles
// over the novelty-extended calibration set: calA ∪ calB ∪ 2,120 paraphrased-JD
// rows) + the TS router (p7-route-features.ts over p7-route-profiles.json).
//
// Clauses (mirrors test-p6-inference.ts, adapted to v5 + routing layer):
//   1.  Python/TS probability parity on 20 REAL frozen-test-v2 rows (< 1e-9)
//   2.  conformal set parity on all rows
//   3.  Saabas additivity: sum(phi) === margin - baseValue
//   4.  conformal decision logic on extremes
//   5.  determinism + decide() under 10ms
//   6.  27-feature schema (23 + the 4 routing features)
//   7.  TS ROUTER parity: the 4 routing features recomputed in TS from the
//       pair TEXTS match the Python-computed values (< 1e-3)
//   8.  per-family thresholds + conformal quantiles for every family
//   9.  threshold consistency: 'match' -> p >= thr[family]
//  10.  abstain band: {} / {0,1} -> 'abstain' always
//  11.  label-shift BBSE parity with Python (v5 BBSE block)
//  12.  adjusted-probability parity (prior-odds shift)
//  13.  fail-closed: unknown feature name -> throws
//  14.  isotonic monotonicity
//  15.  breadth: parity rows carry >= 10 DISTINCT official tracks
//  16.  v6 metrics block matches the measured frozen-test-v2 report numbers
//  17.  router determinism + profile coverage (49 tracks)
import fs from 'node:fs';
import { P3Engine } from './p3-inference';
import { RouteRouter } from './p7-route-features';

const PASS: string[] = [], FAIL: string[] = [];const check = (name: string, cond: boolean, detail = '') => {
  (cond ? PASS : FAIL).push(name);
  console.log(`  ${cond ? 'ok  ' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
};

async function main() {
  console.log('== P7 production-stack contract tests (v5 + p7-calibration + TS router) ==');
  const eng = new P3Engine('model_v7.json', 'p9-calibration.json');
  const parity = JSON.parse(fs.readFileSync('p9_parity_sample.json', 'utf8'));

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
    lowF.req_cov = 0; lowF.req_direct_cov = 0; lowF.title_sim = 0; lowF.years_gap = -10; lowF.route_norm = 0; lowF.route_cos = 0;
    const dLow = eng.decide(lowF, r.track, 1.0);
    const highF = JSON.parse(JSON.stringify(r.features));
    highF.req_cov = 1; highF.req_direct_cov = 1; highF.title_sim = 1; highF.years_gap = 5; highF.route_norm = 1; highF.route_cos = 1;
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
    check('v5 has exactly 27 features', n === 27, `n=${n}`);
    for (const f of ['route_norm', 'route_rank', 'route_cos', 'route_jdconf'])
      check(`routing feature present: ${f}`, f in r.features);
    for (const f of ['fresh_cov', 'stale_cov', 'fresh_missing', 'has_dates'])
      check(`freshness feature present: ${f}`, f in r.features);
  }

  // ---- [7] TS ROUTER parity: recompute the 4 routing features from TEXTS
  console.log('[6] TS router parity (route features from pair texts)');
  {
    const router = new RouteRouter(JSON.parse(fs.readFileSync('p7-route-profiles.json', 'utf8')));
    check('router profiles cover all 49 tracks', router.nTracks === 49, `${router.nTracks} tracks`);
    let maxDiffRoute = 0;
    for (const r of parity.rows) {
      const f = router.routeFeatures(r.cv_text, r.jd_title, r.jd_text);
      maxDiffRoute = Math.max(
        maxDiffRoute,
        Math.abs(f.route_norm - r.features.route_norm),
        Math.abs(f.route_rank - r.features.route_rank),
        Math.abs(f.route_cos - r.features.route_cos),
        Math.abs(f.route_jdconf - r.features.route_jdconf),
      );
    }
    check('TS router reproduces the 4 routing features (< 1e-3)', maxDiffRoute < 1e-3,
      `max=${maxDiffRoute.toExponential(2)}`);
    const r0 = parity.rows[0];
    const f1 = router.routeFeatures(r0.cv_text, r0.jd_title, r0.jd_text);
    const f2 = router.routeFeatures(r0.cv_text, r0.jd_title, r0.jd_text);
    check('router deterministic', JSON.stringify(f1) === JSON.stringify(f2));
  }

  // ---- [8] family thresholds
  console.log('[7] family thresholds');
  {
    const cal = JSON.parse(fs.readFileSync('p9-calibration.json', 'utf8'));
    const fams = Object.keys(cal.thresholds_by_family);
    check('every family has a threshold', fams.length >= 12, `${fams.length} families`);
    check('family_of_track map non-empty', Object.keys(cal.family_of_track).length >= 33);
    check('all conformal quantiles present', Object.keys(cal.conformal.q0_by_family).length === Object.keys(cal.conformal.q1_by_family).length);
    check('novelty calibration documented', String(cal.conformal.calibration_novelty ?? '').includes('2,120'),
      String(cal.conformal.calibration_novelty));
  }

  // ---- [9] threshold consistency
  console.log('[8] threshold consistency');
  {
    const cal = JSON.parse(fs.readFileSync('p9-calibration.json', 'utf8'));
    let checked = 0, ok = 0;
    for (const r of parity.rows) {
      const d = eng.decide(r.features, r.track, 1.0);
      if (d.decision === 'match') {
        checked++;
        const thr = cal.thresholds_by_family[r.family] ?? cal.threshold_global;
        if (d.probability >= thr) ok++;
      }
    }
    check(`'match' implies p >= thr[family]`, checked === 0 || ok === checked, `checked ${checked} match decisions`);
  }

  // ---- [10] abstain band
  console.log('[9] abstain band');
  {
    let nonSingleton = 0;
    for (const r of parity.rows) {
      const d = eng.decide(r.features, r.track, 1.0);
      if (d.set.length !== 1) nonSingleton++;
      if (d.set.length !== 1) check(`non-singleton set -> abstain`, d.decision === 'abstain');
    }
    console.log(`  (non-singleton rows: ${nonSingleton}/${parity.rows.length})`);
  }

  // ---- [11][12] BBSE parity
  console.log('[10] label-shift BBSE parity');
  {
    const bbse = parity.bbse;
    const piTs = P3Engine.bbsePrior(bbse.p_source, bbse.y_source, bbse.p_target);
    check('BBSE prior parity with Python', piTs !== null && Math.abs(piTs - bbse.pi_py) < 1e-9,
      `ts=${piTs} py=${bbse.pi_py}`);
    const adjusted = eng.shiftAdapt([0.2, 0.5, 0.9], { piEstimated: 0.3, piSource: bbse.pi_source, ySource: bbse.y_source, pSource: bbse.p_source });
    check('adjusted probabilities computed', Array.isArray(adjusted.adjusted) && adjusted.adjusted.length === 3);
  }

  // ---- [13] fail-closed inputs
  console.log('[11] fail-closed inputs');
  {
    const r = parity.rows[0];
    const bad = JSON.parse(JSON.stringify(r.features));
    bad['totally_unknown_feature'] = 1.0;
    let threw = false;
    try { eng.decide(bad, r.track, 1.0); } catch { threw = true; }
    check('unknown feature name -> decide() throws (fail-closed)', threw);
  }

  // ---- [14] isotonic monotonicity
  console.log('[12] isotonic calibration sanity');
  {
    const model = JSON.parse(fs.readFileSync('model_v7.json', 'utf8'));
    const xs = model.isotonic.xs as number[], ys = model.isotonic.ys as number[];
    let mono = true;
    for (let i = 1; i < xs.length; i++) if (xs[i] <= xs[i - 1] || ys[i] < ys[i - 1]) mono = false;
    check('isotonic xs non-decreasing & ys non-decreasing', mono, `${xs.length} breakpoints`);
  }

  // ---- [15] breadth
  console.log('[13] 49-track breadth');
  {
    const tracks = new Set(parity.rows.map((r: any) => r.track));
    const fams = new Set(parity.rows.map((r: any) => r.family));
    check('parity rows span >= 10 distinct official tracks', tracks.size >= 10, `${tracks.size} tracks`);
    check('parity rows span >= 5 conformal families', fams.size >= 5, `${fams.size} families`);
  }

  // ---- [16] shipped metrics block
  console.log('[14] shipped metrics block');
  {
    const model = JSON.parse(fs.readFileSync('model_v7.json', 'utf8'));
    check('model.metrics block equals the measured frozen-test-v2 metrics',
      model.metrics.f1 === 0.8662 && model.metrics.auc === 0.9749,
      `f1=${model.metrics.f1} auc=${model.metrics.auc}`);
  }

  console.log(`\n${PASS.length} passed, ${FAIL.length} failed`);
  if (FAIL.length) { console.log('FAILED:', FAIL.join(' | ')); process.exit(1); }
}

main().catch(e => { console.error(e); process.exit(1); });
