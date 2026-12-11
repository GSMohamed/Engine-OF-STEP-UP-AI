const fs = require('fs');
const seed = JSON.parse(fs.readFileSync('custom-seed.json', 'utf8'));

const newTerms = [
  { key: 'html', label: 'HTML', kind: 'skill', domain: 'tech' },
  { key: 'oracle', label: 'Oracle', kind: 'skill', domain: 'tech' },
  { key: 'svm', label: 'Support Vector Machine', aliases: ['SVM'], kind: 'skill', domain: 'tech' },
  { key: 'jsp', label: 'JavaServer Pages', aliases: ['JSP'], kind: 'skill', domain: 'tech' },
  { key: 'knn', label: 'K-Nearest Neighbors', aliases: ['KNN'], kind: 'skill', domain: 'tech' }
];

const arabicAliases = {
  'java-computer-programming': ['????'],
  'python-computer-programming': ['??????'],
  'spring-boot': ['?????? ???'],
  'javascript': ['??????????'],
  'c++': ['?? ??? ???'],
  'php': ['?? ??? ??'],
  'sql': ['?? ??? ??']
};

for (const t of newTerms) {
  if (!seed.nodes.find(n => n.key === t.key)) seed.nodes.push(t);
}

for (const node of seed.nodes) {
  if (arabicAliases[node.key]) {
    node.aliases = [...new Set([...(node.aliases || []), ...arabicAliases[node.key]])];
  }
}

fs.writeFileSync('custom-seed.json', JSON.stringify(seed, null, 2));
