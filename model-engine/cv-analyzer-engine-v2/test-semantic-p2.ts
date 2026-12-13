// P2 contract tests — the semantic layer (offline, no network).
// Run: cd engine && npx tsx test-semantic-p2.ts
// Every test names the clause it guards. A failure here is a P2 regression:
// the "strictly local" and "recall-helper-only" guarantees are void.
import { SemanticMatcher, TransformersEmbedder } from './semantic-matcher';

async function main() {
const PASS: string[] = [], FAIL: string[] = [];
const check = (name: string, cond: boolean, detail = '') => {
  (cond ? PASS : FAIL).push(name);
  console.log(`  ${cond ? 'ok  ' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
};

console.log('== P2 semantic-layer contract tests ==');

// ---- clause 1: strict locality -------------------------------------------------
console.log('[clause 1] strict locality (no network at inference)');
{
  const m = await TransformersEmbedder.create();          // defaults: allowRemote=false
  const v = await m.embed(['query: python'], 'query');
  check('offline embedding returns a L2-normalized vector',
    v.length === 1 && Math.abs(Math.hypot(...Array.from(v[0])) - 1) < 1e-3,
    `norm=${Math.hypot(...Array.from(v[0])).toFixed(4)}`);
  check('vector dim is 384 (e5-small)', v[0].length === 384, `dim=${v[0].length}`);
}

// ---- clause 2: e5 query/passage prefixes --------------------------------------
console.log('[clause 2] e5 prefix discipline');
{
  const m = await TransformersEmbedder.create();
  const [q] = await m.embed(['database administrator'], 'query');
  const [p] = await m.embed(['database administrator'], 'passage');
  let dot = 0; for (let i = 0; i < 384; i++) dot += q[i] * p[i];
  check('query and passage prefixes give different vectors (same text)',
    dot < 0.999, `cos=${dot.toFixed(4)}`);
}

// ---- clause 3: recall-helper semantics — evidence must be real ------------------
console.log('[clause 3] evidence traceability');
{
  const m = new SemanticMatcher(await TransformersEmbedder.create());
  const cvText = 'Built payment services in Java with Spring Boot.\nDeployed on Kubernetes, wrote Terraform modules.\nExperience with PostgreSQL tuning and query optimization.';
  const res = await m.scoreMissing(
    [{ id: 1, label: 'docker' }, { id: 2, label: 'kubernetes' }, { id: 3, label: 'car mechanic' }],
    cvText);
  check('kubernetes found with sim >= threshold', res.evidence[1].sim >= m.simThreshold,
    `sim=${res.evidence[1].sim}`);
  check('car mechanic NOT found (no false evidence)', res.evidence[2].sim < m.simThreshold,
    `sim=${res.evidence[2].sim}`);
  check('every evidence segment is a real CV substring',
    res.evidence.every(e => cvText.includes(e.segment) || e.sim < m.simThreshold));
}

// ---- clause 4: ontology-suggestion top-2 margin -------------------------------
console.log('[clause 4] suggestion margin (ambiguity => no suggestion)');
{
  const m = new SemanticMatcher(await TransformersEmbedder.create());
  const nodes = [
    { id: 1, label: 'Java (programming language)' },
    { id: 2, label: 'JavaScript' },
    { id: 3, label: 'PostgreSQL' },
  ];
  await m.indexNodes(nodes);
  const s1 = await m.suggestNode('java programming');
  check('clear term maps to the right node', s1 !== null && s1.label.startsWith('Java'), JSON.stringify(s1));
  const s2 = await m.suggestNode('information technology');   // ambiguous vs all nodes
  check('ambiguous term gives no suggestion', s2 === null, JSON.stringify(s2));
}

// ---- clause 5: arabic cross-lingual recall -------------------------------------
console.log('[clause 5] arabic cross-lingual');
{
  const m = new SemanticMatcher(await TransformersEmbedder.create());
  const cvAr = 'خبرة في تطوير تطبيقات الويب باستخدام React و TypeScript\nبناء واجهات متجاوبة مع CSS و HTML';
  const res = await m.scoreMissing([{ id: 1, label: 'react' }, { id: 2, label: 'typescript' }], cvAr);
  const mean = res.meanMax;
  check('arabic CV carries semantic evidence for its real skills (meanMax >= 0.7)', mean >= 0.7, `meanMax=${mean.toFixed(3)}`);
  const res2 = await m.scoreMissing([{ id: 1, label: 'react' }], 'محاسب بخبرة في إعداد القوائم المالية والميزانيات');
  check('arabic CV WITHOUT the skill scores below the 0.83 operating threshold (no false evidence)',
    res2.evidence[0].sim < m.simThreshold, `sim=${res2.evidence[0].sim.toFixed(3)} vs thr=${m.simThreshold}`);
}

// ---- clause 6: determinism -----------------------------------------------------
console.log('[clause 6] determinism');
{
  const m = new SemanticMatcher(await TransformersEmbedder.create());
  const r1 = await m.scoreMissing([{ id: 1, label: 'spark' }], 'worked with apache spark and hadoop');
  const r2 = await m.scoreMissing([{ id: 1, label: 'spark' }], 'worked with apache spark and hadoop');
  check('identical inputs give identical meanMax', r1.meanMax === r2.meanMax);
}

console.log(`\n${PASS.length} passed, ${FAIL.length} failed`);
if (FAIL.length) { console.log('FAILURES:', FAIL); process.exit(1); }
}
main().catch(e => { console.error(e); process.exit(1); });
