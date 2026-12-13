// P2 latency — cold (model load) and warm (per-pair) inference times.
// Warm path = the production serving path: embed missing skills (per-skill
// queries) + CV segments + XGBoost tree walk. Cold = one-time load.
import fs from 'node:fs';
import { pipeline, env } from '@xenova/transformers';
env.localModelPath = './models';
env.allowRemoteModels = false;

const pairs = JSON.parse(fs.readFileSync('/home/z/my-project/engine/pairs_v2.json', 'utf8'));
const model = JSON.parse(fs.readFileSync('/home/z/my-project/engine/model_v3_p2.json', 'utf8'));

// ---- cold load
const t0 = Date.now();
const ext = await pipeline('feature-extraction', 'Xenova/multilingual-e5-small', { quantized: true });
const coldLoadMs = Date.now() - t0;

// ---- XGBoost walk in JS (mirror of xgb-inference.ts walk)
const names = model.feature_names;
function walk(node, x) {
  let steps = 0;
  while (node.leaf === undefined) {
    const v = x[names.indexOf(node.split)];
    const nxt = (v === undefined || Number.isNaN(v)) ? node.missing
      : (v < node.split_condition ? node.yes : node.no);
    node = node.children.find(c => c.nodeid === nxt);
    steps++;
  }
  return node.leaf;
}
function margin(x) { let s = 0; for (const t of model.trees) s += walk(t, x); return s; }

// ---- warm: realistic serving loop over 100 sampled pairs
const sample = [];
for (let i = 0; sample.length < 100 && i < pairs.length; i += 70) sample.push(pairs[i]);

const embedMs = [];
const walkMs = [];
let totalSkills = 0, totalSegs = 0;
for (const p of sample) {
  // missing skills: simulate the realistic serving path — a few skill labels as queries
  const skills = (p.jd.text.match(/[A-Za-z][A-Za-z0-9.+#\-]{1,}/g) || []).slice(0, 8);
  const segs = p.cv.text.split(/\r?\n|(?<=[.!?؟])\s+/).map(s => s.trim()).filter(s => s.length >= 4 && s.length <= 400);
  const useSegs = segs.slice(0, 60);
  totalSkills += skills.length; totalSegs += useSegs.length;
  const t1 = Date.now();
  if (skills.length && useSegs.length) {
    const q = await ext(skills.map(s => 'query: ' + s), { pooling: 'mean', normalize: true });
    const g = await ext(useSegs.map(s => 'passage: ' + s), { pooling: 'mean', normalize: true });
  }
  embedMs.push(Date.now() - t1);
  const t2 = Date.now();
  const x = names.map(n => ({ req_cov: 0.3, req_direct_cov: 0.2, req_count: 8, req_missing_count: 4,
    pref_cov: 0.25, pref_count: 3, sem_missing_mean: 0.81, sem_missing_max: 0.85, sem_frac_above: 0.4,
    title_sim: 0.5, seniority_gap: 0, years_cv: 4, years_req: 3, years_gap: 1, years_known: 1,
    cv_skill_count: 12, cv_tech_ratio: 0.8, unverified_ratio: 0.1, listed_count: 9 })[n]);
  margin(x);
  walkMs.push(Date.now() - t2);
}
const avg = a => a.reduce((s, x) => s + x, 0) / a.length;
const out = {
  cold_load_ms: coldLoadMs,
  warm_pairs_measured: sample.length,
  avg_embed_ms_per_pair: Math.round(avg(embedMs)),
  avg_walk_ms_per_pair: Math.round(avg(walkMs)),
  avg_total_ms_per_pair: Math.round(avg(embedMs) + avg(walkMs)),
  p95_embed_ms: Math.round(embedMs.sort((a, b) => a - b)[Math.floor(embedMs.length * 0.95)]),
  avg_skills_per_pair: Math.round(totalSkills / sample.length),
  avg_segments_per_pair: Math.round(totalSegs / sample.length),
  budget_50ms: (avg(embedMs) + avg(walkMs)) < 50,
};
fs.writeFileSync('/home/z/my-project/data/results/p2_latency.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
