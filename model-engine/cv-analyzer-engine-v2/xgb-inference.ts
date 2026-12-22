// =====================================================================
// xgb-inference.ts — runs model.json from train-model.py. No Python, no native addon.
// 250 depth-4 trees ≈ 4000 comparisons per prediction: microseconds.
// =====================================================================
import fs from 'node:fs';

interface DumpNode {
  nodeid: number;
  leaf?: number;
  split?: string;
  split_condition?: number;
  yes?: number;
  no?: number;
  missing?: number;
  children?: DumpNode[];
}
export interface ModelFile {
  version: string;
  feature_names: string[];
  base_margin: number;
  trees: DumpNode[];
  calibration: { a: number; b: number };      // p = sigmoid(a * margin + b)
  threshold: number;                          // max-F1 threshold on the validation subset
  abstain: { low: number; high: number };     // inside [low, high] => human review
  metrics?: Record<string, number>;
  importance?: Record<string, number>;
}

export class XgbModel {
  readonly meta: ModelFile;
  constructor(meta: ModelFile) { this.meta = meta; }
  static load(path: string): XgbModel { return new XgbModel(JSON.parse(fs.readFileSync(path, 'utf8'))); }

  private walk(node: DumpNode, f: Record<string, number>): number {
    while (node.leaf === undefined) {
      const raw = f[node.split!];
      let next: number;
      // v10: null === missing too (feature vectors arriving from JSON — e.g.
      // parity samples / API payloads — serialize NaN as null)
      if (raw === undefined || raw === null || Number.isNaN(raw)) next = node.missing!;
      else next = Math.fround(raw) < Math.fround(node.split_condition!) ? node.yes! : node.no!;   // XGBoost: yes when x < cond
      node = node.children!.find(c => c.nodeid === next)!;
    }
    return node.leaf;
  }

  /** Raw additive score of all trees. */
  margin(f: Record<string, number>): number {
    let m = this.meta.base_margin;
    for (const t of this.meta.trees) m += this.walk(t, f);
    return m;
  }

  /** Calibrated probability that the candidate is suitable. */
  proba(f: Record<string, number>): number {
    const { a, b } = this.meta.calibration;
    return 1 / (1 + Math.exp(-(a * this.margin(f) + b)));
  }

  /** Guard: the feature set must be exactly the one the model was trained on. */
  assertFeatures(f: Record<string, number>): void {
    const missing = this.meta.feature_names.filter(n => !(n in f));
    if (missing.length) throw new Error(`model expects features not provided: ${missing.join(', ')}`);
    // P6 hardening: extra unknown keys are also fail-closed (the documented
    // contract "any unknown feature name -> no decision ever")
    const extra = Object.keys(f).filter(n => !this.meta.feature_names.includes(n));
    if (extra.length) throw new Error(`unknown features provided: ${extra.join(', ')}`);
  }
}
