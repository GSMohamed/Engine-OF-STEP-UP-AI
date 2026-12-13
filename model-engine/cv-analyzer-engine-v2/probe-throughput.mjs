// P2 throughput probe — embed ~3k REAL CV segments, report ms/text to size the v3 run.
import fs from 'node:fs';
import { pipeline, env } from '@xenova/transformers';
env.localModelPath = './models';
env.allowRemoteModels = false;

const pairs = JSON.parse(fs.readFileSync('/home/z/my-project/engine/pairs_v2.json', 'utf8'));
// collect segments exactly like SemanticMatcher.segments does
const segs = new Set();
for (const p of pairs.slice(0, 400)) {
  const parts = p.cv.text.split(/\r?\n|(?<=[.!?؟])\s+/).map(s => s.trim()).filter(s => s.length >= 4 && s.length <= 400);
  for (const s of parts) segs.add(s);
  if (segs.size > 3000) break;
}
const texts = [...segs].slice(0, 3000);
console.log('probe texts:', texts.length);

const t0 = Date.now();
const ext = await pipeline('feature-extraction', 'Xenova/multilingual-e5-small', { quantized: true });
console.log('load ms:', Date.now() - t0);

const t1 = Date.now();
let done = 0;
for (let i = 0; i < texts.length; i += 32) {
  const batch = texts.slice(i, i + 32).map(t => 'passage: ' + t);
  await ext(batch, { pooling: 'mean', normalize: true });
  done += batch.length;
}
const ms = Date.now() - t1;
console.log(`embedded ${done} segments in ${ms}ms -> ${(ms / done).toFixed(2)} ms/text`);
const TOTAL_EST = 27000;
console.log(`estimated full-corpus embed (~${TOTAL_EST} unique segments): ${((ms / done) * TOTAL_EST / 1000 / 60).toFixed(1)} min`);
// token length stats (padding cost driver)
const toks = await ext.tokenizer(texts.slice(0, 200));
const lens = toks.map(t => t.length !== undefined ? t.length : 0);
console.log('sample token lens (first 200):', JSON.stringify(lens.slice(0, 20)));
