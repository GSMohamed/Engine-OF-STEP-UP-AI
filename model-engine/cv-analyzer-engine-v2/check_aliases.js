const fs = require('fs');
const snap = JSON.parse(fs.readFileSync('ontology.snapshot.json', 'utf8'));

const needsContext = snap.aliases.filter(a => a.needs_context);
const nodesById = new Map(snap.nodes.map(n => [n.id, n.label]));

const crucial = ['java', 'python', 'sql', 'git', 'c++', 'c#', 'php', 'ruby', 'react', 'go', 'r', 'c'];

console.log('Total needs_context: ' + needsContext.length);
let foundCrucial = [];

for (const a of needsContext) {
  const label = nodesById.get(a.node_id);
  const aliasNorm = a.alias_norm;
  if (crucial.includes(aliasNorm)) {
    foundCrucial.push(`[CRUCIAL] Alias: '${aliasNorm}' -> Node: '${label}'`);
  }
}
console.log('Crucial matches:');
console.log(foundCrucial.join('\n'));
