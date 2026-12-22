// =====================================================================
// p10-extract-snowflake-v10_1.ts — targeted re-extraction of ONLY the rows
// whose cv/jd text contains the token "snowflake" (the one extraction
// behavior that changed in v10.1: ontology v10_1 + skill-ontology.ts
// exclude_hints guard on node 2446 "Snowflake").
//
// All other rows have byte-identical extraction under the v10.1 ontology
// (nodes/aliases/edges identical except the exclude_hints rule on 2446),
// so their base features stay from features_*_base_v10.jsonl — recompute_
// all_v10_1.py merges the two deterministically.
//
// Usage:
//   npx tsx p10-extract-snowflake-v10_1.ts <pairs.json> <snowflake_rows.json> <out.jsonl>
// =====================================================================
import fs from 'node:fs';
import { SkillOntology } from './skill-ontology';
import { buildFeatures, type CvInput, type JdInput } from './features';

const IN = process.argv[2];
const IDX = process.argv[3];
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
  const snowIdx: number[] = JSON.parse(fs.readFileSync(IDX, 'utf8')).snowflake_rows;
  const ont = new SkillOntology(JSON.parse(fs.readFileSync('ontology.snapshot.json', 'utf8')) as any);
  console.log(`pool=${IN} rows=${rows.length} snowflake-rows=${snowIdx.length} ontology=${(ont as any).version ?? 'n/a'}`);

  const out = fs.createWriteStream(OUT);
  let n = 0;
  const t0 = Date.now();
  for (const i of snowIdx) {
    const row = rows[i];
    const cv: CvInput = { id: row.cv.id, text: row.cv.text, title: row.cv.title, years: row.cv.years };
    const jd: JdInput = { id: row.jd.id, title: row.jd.title ?? '', text: row.jd.text };
    const { features } = await buildFeatures(cv, jd, ont, undefined);
    out.write(JSON.stringify({
      idx: i, cv_id: row.cv.id, jd_id: row.jd.id, label: row.label,
      slice: row.slice ?? '', features,
    }) + '\n');
    n++;
    if (n % 500 === 0) console.log(`  ${n}/${snowIdx.length} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
  out.end();
  console.log(`done: ${n} rows -> ${OUT} in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}

main().catch(e => { console.error(e); process.exit(1); });
