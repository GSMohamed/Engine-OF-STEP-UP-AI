// =====================================================================
// p10-extract-features-v10.ts — FULL re-extraction of the base features
// over the three training pools with the v10 ontology + the v10 pref_cov
// fix (GSM_V10_FINAL_RETRAIN_PLAN step 3: re-extract ALL 24 features, not
// just route_*, so there is zero train/serve skew).
//
// Runs buildFeatures WITHOUT the e5 matcher (sem_* = 0 here); the original
// sem_* columns are re-attached from the .pre-v10 pools in Python so the
// 27-col schema survives for the future sem variant. The nosem model uses
// the 24 non-sem features only.
//
// Usage:
//   npx tsx p10-extract-features-v10.ts <pairs.json> <ontology> <out.jsonl>
//   (pairs.json = bare array OR {rows: [...]})
// =====================================================================
import fs from 'node:fs';
import { SkillOntology } from './skill-ontology';
import { buildFeatures, type CvInput, type JdInput } from './features';

const IN = process.argv[2];
const ONT = process.argv[3] || 'ontology.snapshot.json';
const OUT = process.argv[4];

interface Row {
  cv: { id: string; text: string; title?: string; years?: number };
  jd: { id: string; title?: string; text: string; required?: string[]; preferred?: string[]; minYears?: number };
  label: 0 | 1;
  slice?: string;
}

async function main() {
  const payload = JSON.parse(fs.readFileSync(IN, 'utf8')) as Row[] | { rows: Row[] };
  const rows = Array.isArray(payload) ? payload : payload.rows;
  const ont = new SkillOntology(JSON.parse(fs.readFileSync(ONT, 'utf8')) as any);
  console.log(`rows=${rows.length} ontology=${(ont as any).version ?? 'n/a'} semantic=off (sem_* re-attached in Python)`);

  const out = fs.createWriteStream(OUT);
  let n = 0;
  const t0 = Date.now();
  for (const row of rows) {
    const cv: CvInput = { id: row.cv.id, text: row.cv.text, title: row.cv.title, years: row.cv.years };
    const jd: JdInput = { id: row.jd.id, title: row.jd.title ?? '', text: row.jd.text };
    const { features } = await buildFeatures(cv, jd, ont, undefined);
    out.write(JSON.stringify({
      cv_id: row.cv.id, jd_id: row.jd.id, label: row.label,
      slice: row.slice ?? '', features,
    }) + '\n');
    n++;
    if (n % 2000 === 0) console.log(`  ${n}/${rows.length} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
  out.end();
  console.log(`done: ${n} rows -> ${OUT} in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}

main().catch(e => { console.error(e); process.exit(1); });
