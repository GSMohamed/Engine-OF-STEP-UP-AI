import fs from 'fs';
const snap = JSON.parse(fs.readFileSync('ontology.snapshot.json', 'utf8'));
const counts = new Map<string, Set<number>>();
for (const a of snap.aliases) {
  if (!counts.has(a.alias_norm)) counts.set(a.alias_norm, new Set());
  counts.get(a.alias_norm).add(a.node_id);
}
let marked = 0;
for (const a of snap.aliases) {
  if (a.alias_norm.length <= 2 || counts.get(a.alias_norm).size > 1) {
    if (!a.needs_context) marked++;
    a.needs_context = true;
  }
}
fs.writeFileSync('ontology.snapshot.json', JSON.stringify(snap));
console.log('Needs context marked:', marked);
