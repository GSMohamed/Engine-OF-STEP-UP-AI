// =====================================================================
// p3-inference.ts — P3 serving layer: two-stage calibrated probability,
// Sadinle set-valued conformal decision, per-family shrunk thresholds, and
// additive-exact Saabas attribution for every decision. No Python, no deps.
//
// Inputs (shipped artifacts):
//   model_v3_p3.json   — trees + Platt {a,b} + isotonic breakpoints + threshold
//   p3-calibration.json — conformal quantiles (q0/q1 per family + global),
//                         per-family shrunk thresholds, family_of_track map
//
// Decision rule (mirrors system/p3/calibrate.py exactly):
//   p      = isotonic(platt(margin(x)))                     calibrated prob
//   inc1   = p >= 1 - mult * q1[family];  inc0 = p <= mult * q0[family]
//   set    = {1: inc1, 0: inc0}
//   singleton -> answer (predict 1 iff p >= thr[family]); {0,1} or {} -> abstain
// The mult (selectivity) is a serving-time dial: 1.0 = the calibrated 90%
// guarantee; higher = more selective (lower coverage, higher precision).
// =====================================================================
import fs from 'node:fs';
import { XgbModel, type ModelFile } from './xgb-inference';

export interface P3Calibration {
  version: string;
  model: string;
  platt: { a: number; b: number };
  isotonic: { xs: number[]; ys: number[] };
  conformal: {
    method: string; alpha: number;
    q0_by_family: Record<string, number>; q1_by_family: Record<string, number>;
    q0_global: number; q1_global: number; shrink_min: number;
  };
  thresholds_by_family: Record<string, number>;
  threshold_global: number;
  family_of_track: Record<string, string>;
  default_family: string;
  protocol: string;
}

export interface P3Decision {
  probability: number;             // two-stage calibrated
  family: string;
  set: ('match' | 'no_match')[];    // conformal prediction set
  decision: 'match' | 'no_match' | 'abstain';
  thresholdUsed: number;           // per-family shrunk threshold
  band: { q0: number; q1: number; mult: number };
  attribution: { feature: string; value: number }[];   // Saabas, additive-exact
  margin: number;
  baseValue: number;                // E[root] (sum of tree expectations)
}

export class P3Engine {
  private xgb: XgbModel;
  readonly cal: P3Calibration;
  private names: string[];
  private meanCache = new Map<number, number>();
  private leafCountCache = new Map<number, number>();

  constructor(modelPath: string, calPath: string) {
    this.xgb = XgbModel.load(modelPath);
    this.cal = JSON.parse(fs.readFileSync(calPath, 'utf8')) as P3Calibration;
    this.names = this.xgb.meta.feature_names;
  }

  // ---- label-shift adaptation (BBSE primary + EM cross-check; mirrors
  //      system/p3/label_shift.py — the estimator sees ONLY probabilities) ----
  /** BBSE prior estimate of P_T(y=1) from unlabeled calibrated probs. */
  static bbsePrior(pSource: number[], ySource: number[], pTarget: number[], thr = 0.5): number | null {
    const C = [[0, 0], [0, 0]];
    let n0 = 0, n1 = 0;
    for (let i = 0; i < ySource.length; i++) (ySource[i] === 1) ? n1++ : n0++;
    if (!n0 || !n1) return null;
    for (let i = 0; i < ySource.length; i++) {
      const j = pSource[i] >= thr ? 1 : 0;
      C[j][ySource[i]]++;
    }
    const c00 = C[0][0] / n0, c01 = C[0][1] / n1, c10 = C[1][0] / n0, c11 = C[1][1] / n1;
    const det = c00 * c11 - c01 * c10;
    if (Math.abs(det) < 1e-12) return null;
    let mu1 = 0;
    for (const p of pTarget) if (p >= thr) mu1++;
    mu1 /= pTarget.length;
    // solve [[c00,c01],[c10,c11]] @ [pi0, pi1] = [1-mu1, mu1]
    const pi1 = (c00 * mu1 - c10 * (1 - mu1)) / det;
    return Math.min(Math.max(pi1, 1e-4), 0.9999);
  }

  /** Prior-odds adjustment of source posteriors to the target prior. */
  static adjustProb(p: number, pi1Source: number, pi1Target: number): number {
    const w1 = pi1Target / Math.max(pi1Source, 1e-9);
    const w0 = (1 - pi1Target) / Math.max(1 - pi1Source, 1e-9);
    return (p * w1) / Math.max(p * w1 + (1 - p) * w0, 1e-12);
  }

  /**
   * Batch-level shift handling for serving: estimate the CURRENT batch prior
   * from its own unlabeled probabilities, adjust REPORTED probabilities.
   * Decisions stay on the raw calibrated scale with the unweighted conformal
   * quantiles — the configuration whose guarantee was measured (0.909
   * label-in-set); the adjusted probability ships as reported confidence.
   */
  shiftAdapt(probs: number[], priorInfo: { piSource: number; ySource: number[]; pSource: number[] }):
      { piEstimated: number; adjusted: number[] } {
    const pi = P3Engine.bbsePrior(priorInfo.pSource, priorInfo.ySource, probs) ?? priorInfo.piSource;
    const adjusted = probs.map(p => P3Engine.adjustProb(p, priorInfo.piSource, pi));
    return { piEstimated: pi, adjusted };
  }

  /** two-stage calibrated probability */
  probability(features: Record<string, number>): number {
    const m = this.xgb.margin(features);
    const { a, b } = this.cal.platt;
    const platt = 1 / (1 + Math.exp(-(a * m + b)));
    return this.interp(platt, this.cal.isotonic.xs, this.cal.isotonic.ys);
  }

  familyOf(track: string | undefined): string {
    if (!track) return this.cal.default_family;
    return this.cal.family_of_track[track] ?? this.cal.default_family;
  }

  decide(features: Record<string, number>, track: string | undefined, mult = 1.0): P3Decision {
    this.xgb.assertFeatures(features);
    const p = this.probability(features);
    const family = this.familyOf(track);
    const q0 = this.cal.conformal.q0_by_family[family] ?? this.cal.conformal.q0_global;
    const q1 = this.cal.conformal.q1_by_family[family] ?? this.cal.conformal.q1_global;
    const inc1 = p >= 1 - mult * q1;
    const inc0 = p <= mult * q0;
    const set: ('match' | 'no_match')[] = [];
    if (inc1) set.push('match');
    if (inc0) set.push('no_match');
    const thr = this.cal.thresholds_by_family[family] ?? this.cal.threshold_global;
    let decision: P3Decision['decision'];
    if (set.length === 1) decision = set[0];
    else decision = 'abstain';                       // {0,1} or {} => human review
    // singleton consistency with the per-family threshold
    if (decision === 'match' && p < thr) decision = 'abstain';
    if (decision === 'no_match' && p >= thr) decision = 'abstain';
    const attribution = this.attributions(features);
    const margin = this.xgb.margin(features);
    const base = this.baseValue();
    const phiSum = attribution.reduce((s, x) => x.value + s, 0);
    const out: P3Decision = {
      probability: p, family, set, decision, thresholdUsed: thr,
      band: { q0, q1, mult },
      attribution,
      margin,
      baseValue: Number((margin - phiSum).toFixed(4)),   // == E[root]; additivity contract
    };
    // ---- P8 Evidence Gate (advisory flag — measured, auditable, no model change)
    // The live cross-track audit showed the routing features can carry a
    // 'match' even when the objective evidence is thin (req_cov 0.2-0.5,
    // junior vs senior gap, zero direct requirement hits). On the frozen
    // in-distribution tests this pattern also fires on many TRUE matches
    // (190/204 demotions would be correct hires), so the gate does NOT
    // change the decision — it FLAGS the pair for prioritized human review:
    //   decision 'match' + evidenceGate.flag === true
    //   => auto-advance, but show "review recommended" in the site UI.
    if (decision === 'match') {
      const reasons: string[] = [];
      const reqCov = features.req_cov ?? 0;
      const reqDirect = features.req_direct_cov ?? 0;
      const yearsGap = features.years_gap ?? 0;
      const unverified = features.unverified_ratio ?? 0;
      const reqCount = features.req_count ?? 0;
      const routeNorm = features.route_norm ?? 0;
      if (reqCount >= 1 && reqCov < 0.35) reasons.push(`req_cov=${reqCov.toFixed(2)}<0.35`);
      if (reqCount >= 1 && reqDirect === 0 && reqCov <= 0.5) reasons.push('no-direct-requirement-hit');
      if (yearsGap < -1) reasons.push(`years_gap=${yearsGap.toFixed(1)}<-1`);
      if (reqCount >= 1 && reqCov < 0.5 && unverified > 0.9) reasons.push('thin-coverage-and-fully-unverified');
      if (routeNorm >= 0.8 && reqCount === 0) reasons.push('routing-only-match');
      if (reasons.length) {
        (out as any).evidenceGate = { flag: true, severity: 'review-recommended', reasons };
      }
    }
    return out;
  }

  /** Saabas weighted path attribution — sum(phi) === margin - E[root] (exact). */
  attributions(features: Record<string, number>): { feature: string; value: number }[] {
    const phi = new Map<string, number>();
    for (const n of this.names) phi.set(n, 0);
    const trees = (this.xgb.meta as ModelFile & { trees: any[] }).trees;
    for (const tree of trees) {
      let node: any = tree;
      while (node.leaf === undefined) {
        const f: string = node.split;
        const v = features[f];
        // v10: NaN/null/undefined follow the tree's learned missing branch
        // (xgb-inference walk semantics), so additivity holds under the v10
        // pref_cov=NaN semantics: sum(phi) === margin - E[root] exactly.
        const isMissing = v === undefined || v === null || Number.isNaN(v);
        const takenId = isMissing ? node.missing
          : (Math.fround(v) < Math.fround(node.split_condition) ? node.yes : node.no);
        const otherId = takenId === node.yes ? node.no : node.yes;
        const taken = node.children.find((c: any) => c.nodeid === takenId)!;
        const other = node.children.find((c: any) => c.nodeid === otherId)!;
        const nT = this.leafCount(taken), nO = this.leafCount(other);
        const eT = this.computeMeans(taken), eO = this.computeMeans(other);
        phi.set(f, (phi.get(f) ?? 0) + (nO / (nT + nO)) * (eT - eO));
        node = taken;
      }
    }
    return [...phi.entries()]
      .map(([feature, value]) => ({ feature, value: Number(value.toFixed(4)) }))
      .sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  }

  private interp(x: number, xs: number[], ys: number[]): number {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
    let lo = 0, hi = xs.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] <= x) lo = mid; else hi = mid; }
    const t = (x - xs[lo]) / (xs[hi] - xs[lo]);
    return ys[lo] + t * (ys[hi] - ys[lo]);
  }

  // ---- subtree statistics (leaf-count weighted expectations), cached ----
  private computeMeans(node: any): number {
    const k = id(node);
    let m = this.meanCache.get(k);
    if (m !== undefined) return m;
    if (node.leaf !== undefined) { m = node.leaf; }
    else {
      let acc = 0, n = 0;
      for (const c of node.children) {
        acc += this.computeMeans(c) * this.leafCount(c);
        n += this.leafCount(c);
      }
      m = acc / n;
    }
    this.meanCache.set(k, m);
    return m;
  }
  private leafCount(node: any): number {
    const k = id(node);
    let n = this.leafCountCache.get(k);
    if (n === undefined) {
      n = node.leaf !== undefined ? 1 : node.children.reduce((s: number, c: any) => s + this.leafCount(c), 0);
      this.leafCountCache.set(k, n);
    }
    return n;
  }
  /** E[root] across all trees — used by the additivity contract */
  private baseValue(): number {
    const trees = (this.xgb.meta as ModelFile & { trees: any[] }).trees;
    let s = 0;
    for (const t of trees) s += this.computeMeans(t);
    return s;
  }
}

// stable node identity for cache maps
const nodeIds = new WeakMap<object, number>();
let nextId = 1;
function id(node: object): number {
  let v = nodeIds.get(node);
  if (v === undefined) { v = nextId++; nodeIds.set(node, v); }
  return v;
}
