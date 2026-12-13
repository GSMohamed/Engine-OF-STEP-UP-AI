// score-v2.ts — score features_v2.jsonl with the CURRENT model (baseline for P1).
// Uses the same XgbModel tree-walk as production decision.ts — zero skew.
// Usage: npx tsx score-v2.ts <features.jsonl> <model.json> <out.json>
import fs from 'node:fs';
import { XgbModel } from './xgb-inference';

interface Row { cv_id: string; jd_id: string; label: 0 | 1; provenance?: string; features: Record<string, number>; [k: string]: unknown }

function auc(y: number[], p: number[]): number {
  const idx = p.map((_, i) => i).sort((a, b) => p[a] - p[b]);
  const rank = new Array(p.length).fill(0);
  for (let i = 0; i < idx.length;) {
    let j = i; while (j + 1 < idx.length && p[idx[j + 1]] === p[idx[i]]) j++;
    for (let k = i; k <= j; k++) rank[idx[k]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  const pos = y.filter(Boolean).length, neg = y.length - pos;
  if (!pos || !neg) return NaN;
  const sumPos = y.reduce((s, t, i) => s + (t ? rank[i] : 0), 0);
  return (sumPos - (pos * (pos + 1)) / 2) / (pos * neg);
}

function metrics(y: number[], p: number[], thr: number) {
  let tp = 0, fp = 0, fn = 0, tn = 0;
  y.forEach((t, i) => { const q = p[i] >= thr; if (q && t) tp++; else if (q) fp++; else if (t) fn++; else tn++; });
  const prec = tp + fp ? tp / (tp + fp) : 0, rec = tp + fn ? tp / (tp + fn) : 0;
  return { n: y.length, tp, fp, fn, tn, precision: +prec.toFixed(4), recall: +rec.toFixed(4),
           f1: +(prec + rec ? (2 * prec * rec) / (prec + rec) : 0).toFixed(4) };
}

function dist(p: number[]) {
  const bins = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  p.forEach(x => bins[Math.min(9, Math.floor(x * 10))]++);
  return bins;
}

const [featPath, modelPath, outPath, pairsPath] = process.argv.slice(2);
const rows: Row[] = fs.readFileSync(featPath, 'utf8').trim().split('\n').map(l => JSON.parse(l));
const model = XgbModel.load(modelPath);
const thr = model.meta.threshold;
// pairs sidecar (same order): attach provenance for grouping
if (pairsPath) {
  const pairs = JSON.parse(fs.readFileSync(pairsPath, 'utf8'));
  rows.forEach((r, i) => { r.provenance = String(pairs[i]?.provenance ?? 'unknown'); });
}

const out: Record<string, unknown> = { model_version: model.meta.version, threshold: thr, abstain: model.meta.abstain };
const perProv: Record<string, ReturnType<typeof metrics> & { auc: number; p_dist: number[]; mean_p_pos?: number; mean_p_neg?: number }> = {};

const groups = new Map<string, { y: number[]; p: number[] }>();
for (const r of rows) {
  const prov = String(r.provenance ?? 'unknown');
  if (!groups.has(prov)) groups.set(prov, { y: [], p: [] });
  const g = groups.get(prov)!;
  // attach provenance for rows that lack it (gold/benchmark loaded separately)
  g.y.push(r.label); g.p.push(model.proba(r.features));
}

for (const [prov, g] of groups) {
  const ps = g.p.filter((_, i) => g.y[i] === 1), ns = g.p.filter((_, i) => g.y[i] === 0);
  perProv[prov] = { ...metrics(g.y, g.p, thr), auc: +auc(g.y, g.p).toFixed(4),
    p_dist: dist(g.p), mean_p_pos: +(ps.reduce((a, b) => a + b, 0) / (ps.length || 1)).toFixed(4),
    mean_p_neg: +(ns.reduce((a, b) => a + b, 0) / (ns.length || 1)).toFixed(4) };
}

// global
const y = rows.map(r => r.label), p = rows.map(r => model.proba(r.features));
out.global = { ...metrics(y, p, thr), auc: +auc(y, p).toFixed(4), p_dist: dist(p) };
out.per_provenance = perProv;

// probability degeneration check: share of pairs within [0.90, 1.00]
out.p_above_090 = +(p.filter(x => x >= 0.9).length / p.length).toFixed(4);
out.p_exact_955 = +(p.filter(x => x > 0.949 && x < 0.961).length / p.length).toFixed(4);

fs.writeFileSync(outPath, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ global: out.global, p_above_090: out.p_above_090, p_exact_955: out.p_exact_955, per_provenance: Object.fromEntries(Object.entries(perProv).map(([k, v]) => [k, { n: v.n, auc: v.auc, f1: v.f1, precision: v.precision, recall: v.recall, mean_p_pos: v.mean_p_pos, mean_p_neg: v.mean_p_neg }])) }, null, 1));
