// P6 — extract REQUIRED skill labels per JD for the EXPANSION pairs
// (same production extractor as p4-extract-jd-skills.ts, pointed at the
//  expansion pool). Output: data/processed/p6_jd_skills.jsonl
import fs from 'node:fs';
import { SkillOntology } from './skill-ontology';

async function main() {
  const onto = new SkillOntology(JSON.parse(fs.readFileSync('ontology.snapshot.json', 'utf8')));
  const pairs = JSON.parse(fs.readFileSync('pairs_expansion.json', 'utf8')) as any[];
  const out = fs.createWriteStream('/home/z/my-project/data/processed/p6_jd_skills.jsonl');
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
  console.log(`P6 JDs: ${n}`);
}

main().catch(e => { console.error(e); process.exit(1); });
