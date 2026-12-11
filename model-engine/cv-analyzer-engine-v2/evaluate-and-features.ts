// =====================================================================
// evaluate-and-features.ts
//
// Usage:
//   npx tsx evaluate-and-features.ts <gold.json> <ontology> <out.jsonl> [--semantic] [--fake-embedder]
//     <ontology> = ./ontology.snapshot.json  |  seed:./custom-seed.json
//
// gold.json = [{ "cv": {id,text,title?,years?}, "jd": {id,title,text,required?,preferred?,minYears?}, "label": 0|1 }]
//   label = human judgement: 1 = suitable candidate, 0 = not suitable
//
// Output: one JSON line per pair -> {cv_id, jd_id, label, features:{...}}  (input of train-model.py)
// Also prints metrics of a heuristic baseline (a proxy of your current weights).
// =====================================================================
import fs from 'node:fs';
import { SkillOntology, snapshotFromSeed, type Snapshot } from './skill-ontology';
import { SemanticMatcher, TransformersEmbedder, HashEmbedder } from './semantic-matcher';
import { buildFeatures, type CvInput, type JdInput, type Features } from './features';

interface GoldRow { cv: CvInput; jd: JdInput; label: 0 | 1 }

export function loadOntology(spec: string): SkillOntology {
  if (spec.startsWith('seed:')) return new SkillOntology(snapshotFromSeed(JSON.parse(fs.readFileSync(spec.slice(5), 'utf8'))));
  return new SkillOntology(JSON.parse(fs.readFileSync(spec, 'utf8')) as Snapshot);
}

/**
 * PROXY of the current local-job-evaluator weights (55% skills / 25% domain / 20% title).
 * Replace the body with a call to your real function to get the TRUE baseline.
 */
export function legacyBaseline(f: Features): number {
  const skills = f.pref_count ? 0.7 * f.req_cov + 0.3 * f.pref_cov : f.req_cov;
  return 0.55 * skills + 0.25 * f.cv_tech_ratio + 0.2 * f.title_sim;
}

// ---------- metrics ----------
export function confusion(y: number[], p: number[], thr: number) {
  let tp = 0, fp = 0, fn = 0, tn = 0;
  y.forEach((t, i) => { const q = p[i] >= thr; if (q && t) tp++; else if (q) fp++; else if (t) fn++; else tn++; });
  const prec = tp + fp ? tp / (tp + fp) : 0, rec = tp + fn ? tp / (tp + fn) : 0;
  return { tp, fp, fn, tn, precision: prec, recall: rec, f1: prec + rec ? (2 * prec * rec) / (prec + rec) : 0, accuracy: (tp + tn) / y.length };
}
export function auc(y: number[], p: number[]): number {
  const idx = p.map((_, i) => i).sort((a, b) => p[a] - p[b]);
  const rank = new Array(p.length).fill(0);
  for (let i = 0; i < idx.length;) {                       // average ranks for ties
    let j = i; while (j + 1 < idx.length && p[idx[j + 1]] === p[idx[i]]) j++;
    for (let k = i; k <= j; k++) rank[idx[k]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  const pos = y.filter(Boolean).length, neg = y.length - pos;
  if (!pos || !neg) return NaN;
  const sumPos = y.reduce((s, t, i) => s + (t ? rank[i] : 0), 0);
  return (sumPos - (pos * (pos + 1)) / 2) / (pos * neg);
}

async function main() {
  const [goldPath, ontSpec, outPath, ...flags] = process.argv.slice(2);
  if (!goldPath || !ontSpec || !outPath) { console.error('usage: see header of this file'); process.exit(1); }
  const gold: GoldRow[] = JSON.parse(fs.readFileSync(goldPath, 'utf8'));
  const ont = loadOntology(ontSpec);

  let matcher: SemanticMatcher | undefined;
  if (flags.includes('--fake-embedder')) matcher = new SemanticMatcher(new HashEmbedder(), { simThreshold: 0.6 });
  else if (flags.includes('--semantic')) matcher = new SemanticMatcher(await TransformersEmbedder.create());
  console.log(`pairs=${gold.length} ontology=${ont.version} semantic=${matcher ? 'on' : 'off'}`);

  const lines: string[] = [], y: number[] = [], base: number[] = [];
  const unknown = new Map<string, number>();
  for (const row of gold) {
    const { features, explain } = await buildFeatures(row.cv, row.jd, ont, matcher);
    for (const t of explain.unknownTerms) unknown.set(t, (unknown.get(t) ?? 0) + 1);
    lines.push(JSON.stringify({ cv_id: row.cv.id, jd_id: row.jd.id, label: row.label, features }));
    y.push(row.label); base.push(legacyBaseline(features));
  }
  fs.writeFileSync(outPath, lines.join('\n') + '\n');

  // ---- baseline report ----
  const at05 = confusion(y, base, 0.5);
  let best = { thr: 0, f1: -1 };
  for (let t = 0.05; t < 0.96; t += 0.01) { const f1 = confusion(y, base, t).f1; if (f1 > best.f1) best = { thr: t, f1 }; }
  console.log(`positives: ${y.filter(Boolean).length}/${y.length}`);
  console.log(`baseline AUC            : ${auc(y, base).toFixed(3)}`);
  console.log(`baseline F1 @ thr=0.50  : ${at05.f1.toFixed(3)} (P=${at05.precision.toFixed(2)} R=${at05.recall.toFixed(2)})`);
  console.log(`baseline F1 @ best thr  : ${best.f1.toFixed(3)} at ${best.thr.toFixed(2)}  <- optimistic (threshold tuned on the same data)`);
  const top = [...unknown].sort((a, b) => b[1] - a[1]).slice(0, 10);
  if (top.length) console.log('top unknown terms (add to ontology):', top.map(([t, n]) => `${t}×${n}`).join(', '));
  console.log('features ->', outPath);
}

if (process.argv[1] && /evaluate-and-features\.(ts|js)$/.test(process.argv[1])) main().catch(e => { console.error(e); process.exit(1); });
