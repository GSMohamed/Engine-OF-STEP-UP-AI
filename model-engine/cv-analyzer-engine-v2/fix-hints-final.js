const fs = require('fs');
let code = fs.readFileSync('dedupe-ontology.ts', 'utf8');
code = code.replace(/'nn': \['neural network', 'deep learning'\],/, 
'nn': ['neural network', 'deep learning'],
  'io': ['input output', 'hardware'],
  'ct': ['computed tomography', 'medical'],
  'rs': ['remote sensing', 'gis'],);
fs.writeFileSync('dedupe-ontology.ts', code, 'utf8');
