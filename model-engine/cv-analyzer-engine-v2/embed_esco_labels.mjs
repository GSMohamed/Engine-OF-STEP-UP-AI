// P2 — precompute ESCO label embeddings (the roadmap's "ترميز مسبق لكل تسميات ESCO").
// Strictly local: engine/models/Xenova/multilingual-e5-small (q8), no network.
// Output: engine/esco_label_vecs.json {model, dim, labels[], vecs[]}
// Usage: cd engine && node system/../scripts/... — run from engine/: node scripts/embed_esco_labels.mjs
import fs from 'node:fs';
import { pipeline, env } from '@xenova/transformers';
env.localModelPath = './models';
env.allowRemoteModels = false;

const snap = JSON.parse(fs.readFileSync('ontology.snapshot.json', 'utf8'));
const labels = snap.nodes.map(n => n.label).filter(Boolean);
console.log('embedding', labels.length, 'ESCO labels...');

const ext = await pipeline('feature-extraction', 'Xenova/multilingual-e5-small', { quantized: true });
const t0 = Date.now();
const vecs = [];
for (let i = 0; i < labels.length; i += 64) {
  const batch = labels.slice(i, i + 64).map(l => 'passage: ' + l);
  const out = await ext(batch, { pooling: 'mean', normalize: true });
  const dim = out.dims[out.dims.length - 1];
  for (let r = 0; r < batch.length; r++) vecs.push(Array.from(out.data.slice(r * dim, (r + 1) * dim)));
}
console.log('embedded', vecs.length, 'labels in', ((Date.now() - t0) / 1000).toFixed(1), 's');
fs.writeFileSync('esco_label_vecs.json', JSON.stringify({ model: 'Xenova/multilingual-e5-small q8', dim: vecs[0].length, labels, vecs }));
console.log('-> esco_label_vecs.json');
