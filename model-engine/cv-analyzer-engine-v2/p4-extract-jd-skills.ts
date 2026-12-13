// P4 — SFD step 0: extract REQUIRED skill labels per JD with the production
// extractor. Output: data/processed/p4_jd_skills.jsonl {jd_id, skills:[labels]}
import fs from 'node:fs';
import { SkillOntology } from './skill-ontology';

async function main() {
  const onto = new SkillOntology(JSON.parse(fs.readFileSync('ontology.snapshot.json', 'utf8')));
  const pairs = JSON.parse(fs.readFileSync('pairs_v2.json', 'utf8')) as any[];
  const out = fs.createWriteStream('/home/z/my-project/data/processed/p4_jd_skills.jsonl');
  const seen = new Set<string>();
  let n = 0;
  for (const p of pairs) {
    if (seen.has(p.jd.id)) continue;
    seen.add(p.jd.id);
    const { direct } = onto.extract(p.jd.text);
    const skills = [...direct.keys()].map(id => onto.label(id));
    out.write(JSON.stringify({ jd_id: p.jd.id, skills }) + '\n');
    n++;
  }
  out.end();
  console.log(`JDs: ${n}`);
}

main().catch(e => { console.error(e); process.exit(1); });
