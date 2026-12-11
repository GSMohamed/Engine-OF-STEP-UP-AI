import { semanticSimilarity } from '../src/utils/semantic';
import { matchSkills } from '../src/utils/matching';
import { createConfig } from '../src/config';

async function runTest() {
    console.log('🚀 Starting Semantic Matching Test...');
    const config = createConfig('balanced');

    // Test 1: Model Loading & First Match
    console.log('\n--- Test 1: Initial Load & Semantic Similarity ---');
    console.log('Target: "JavaScript" vs Candidate: "JS"');

    const startLoad = Date.now();
    const sim1 = await semanticSimilarity('JavaScript', 'JS');
    const endLoad = Date.now();

    console.log(`Result: ${sim1.toFixed(4)}`);
    console.log(`Time taken: ${endLoad - startLoad}ms (Includes model loading if first time)`);

    // Test 2: Caching & Speed
    console.log('\n--- Test 2: Caching Effectiveness ---');
    console.log('Re-testing: "JavaScript" vs "JS"');

    const startCache = Date.now();
    const sim2 = await semanticSimilarity('JavaScript', 'JS');
    const endCache = Date.now();

    console.log(`Result: ${sim2.toFixed(4)}`);
    console.log(`Time taken: ${endCache - startCache}ms (Should be < 5ms due to cache)`);

    // Test 3: Conceptual Similarity (No explicit aliases)
    console.log('\n--- Test 3: Conceptual Similarity ---');
    const pairs = [
        ['React', 'Frontend Framework'],
        ['PostgreSQL', 'Database'],
        ['Docker', 'Containerization'],
        ['Python', 'Marketing'], // Should be low
    ];

    for (const [a, b] of pairs) {
        const score = await semanticSimilarity(a, b);
        console.log(`"${a}" vs "${b}" -> Score: ${score.toFixed(4)}`);
    }

    // Test 4: Full Skill Matching Integration
    console.log('\n--- Test 4: Integrated matchSkills ---');
    const candidateSkills = ['React', 'TypeScript', 'Node.js', 'AWS'];
    const requiredSkills = ['Frontend Development', 'JavaScript', 'Cloud Services'];

    console.log('Candidate:', candidateSkills.join(', '));
    console.log('Required:', requiredSkills.join(', '));

    const skillMatch = await matchSkills(candidateSkills, requiredSkills, [], config);

    console.log('Overall Match Score:', skillMatch.overall.toFixed(2));
    console.log('Matched Skills:', skillMatch.matchedRequired.join(', '));
    console.log('Weakly Matched:', skillMatch.weakMatchedRequired.join(', '));
    console.log('Missing:', skillMatch.missingRequired.join(', '));

    console.log('\n✅ Test complete!');
}

runTest().catch(err => {
    console.error('❌ Test failed:', err);
    process.exit(1);
});
