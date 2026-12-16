// =====================================================================
// p9-extract-features-real.ts — extract the 23 frozen features for the
// REAL-DATA dataset (cnamuangtoun/resume-job-description-fit, human-labeled)
// using the SAME production pipeline as training (evaluate-and-features.ts
// internals: SkillOntology + e5 SemanticMatcher + buildFeatures).
//
// Input:  pairs_real_train.json  (built by scripts/p9_build_real_dataset.py)
//         rows: { cv:{id,text}, jd:{id,title,text}, label, slice }
// Output: /home/z/my-project/engine/features_real_23.jsonl
//         one line per row: { cv_id, jd_id, label, slice, features:{23} }
//
// The 4 routing features + provenance are appended later in Python
// (scripts/p9_append_route_freshness.py) to mirror build_features_v5.py.
// =====================================================================
import fs from 'node:fs';
import { SkillOntology } from './skill-ontology';
import { SemanticMatcher, TransformersEmbedder } from './semantic-matcher';
import { buildFeatures, type CvInput, type JdInput } from './features';

const IN = process.argv[2] || '/home/z/my-project/engine/pairs_real_train.json';
const OUT = process.argv[3] || '/home/z/my-project/engine/features_real_23.jsonl';

interface Row {
  cv: { id: string; text: string };
  jd: { id: string; title?: string; text: string };
  label: 0 | 1;
  slice?: string;
}

async function main() {
  const payload = JSON.parse(fs.readFileSync(IN, 'utf8')) as { rows: Row[] };
  const rows = payload.rows;
  const ont = new SkillOntology(JSON.parse(fs.readFileSync('ontology.snapshot.json', 'utf8')) as any);
  const emb = await TransformersEmbedder.create({ allowRemote: false });
  const matcher = new SemanticMatcher(emb);
  console.log(`rows=${rows.length} ontology=${(ont as any).version ?? 'n/a'} semantic=on (e5 local)`);

  const out = fs.createWriteStream(OUT);
  let n = 0;
  const t0 = Date.now();
  for (const row of rows) {
    const cv: CvInput = { id: row.cv.id, text: row.cv.text };
    const jd: JdInput = { id: row.jd.id, title: row.jd.title ?? '', text: row.jd.text };
    const { features } = await buildFeatures(cv, jd, ont, matcher);
    out.write(JSON.stringify({
      cv_id: row.cv.id, jd_id: row.jd.id, label: row.label,
      slice: row.slice ?? '', features,
    }) + '\n');
    n++;
    if (n % 500 === 0) console.log(`  ${n}/${rows.length} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
  out.end();
  console.log(`done: ${n} rows -> ${OUT} in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}

main().catch(e => { console.error(e); process.exit(1); });
