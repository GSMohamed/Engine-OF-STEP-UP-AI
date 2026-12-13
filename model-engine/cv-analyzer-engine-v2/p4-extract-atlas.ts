// P4 — SDP step 1: extract skills for every atlas CV with the PRODUCTION
// extractor (SkillOntology.extract — the exact code path the engine serves).
// Output: JSONL {cv_id, class, skills: [[node_id, label, count]]}.
// The distribution + gate are computed in Python (sdp_gate.py).
import fs from 'node:fs';
import { SkillOntology } from './skill-ontology';

const SNAP = 'ontology.snapshot.json';
const OUT = '/home/z/my-project/data/processed/p4_atlas_skills.jsonl';

async function main() {
  const onto = new SkillOntology(JSON.parse(fs.readFileSync(SNAP, 'utf8')));
  const atlas = JSON.parse(fs.readFileSync('/home/z/my-project/data/results/p4_atlas_texts.json', 'utf8'));
  const out = fs.createWriteStream(OUT);
  let n = 0, nEmpty = 0;
  for (const row of atlas.rows) {
    const { direct } = onto.extract(row.text);
    if (direct.size === 0) { nEmpty++; continue; }
    const skills = [...direct.entries()].map(([id]) => [id, onto.label(id), 1]);
    out.write(JSON.stringify({ cv_id: row.cv_id, class: row.cls, skills }) + '\n');
    n++;
  }
  out.end();
  console.log(`extracted for ${n} CVs (${nEmpty} empty) -> ${OUT}`);
}

main().catch(e => { console.error(e); process.exit(1); });
