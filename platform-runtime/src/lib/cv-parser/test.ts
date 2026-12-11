import { detectCvSections } from './section-detector';
import { calculateYearsOfExperience } from './date-parser';
import { extractAndCompareKeywords } from './keyword-extractor';
import { calculateScore } from './scoring-engine';
import { generateFeedback } from './template-engine';
import { performSemanticMatching } from './semantic-matcher';

// ═══════════════════════════════════════════════════════════════
//  SAMPLE CV (Arabic)
// ═══════════════════════════════════════════════════════════════
const sampleCV = `
أحمد محمد
مطور برمجيات أول

الملخص
مطور واجهات أمامية بخبرة 5+ سنوات في React و Node.js وقواعد البيانات.

الخبرات
شركة جوجل - مهندس برمجيات أول
يناير 2020 - حتى الآن
- تطوير واجهات باستخدام React و TypeScript
- بناء APIs باستخدام Node.js و Express
- إدارة قواعد بيانات PostgreSQL

شركة مايكروسوفت - مطور واجهات
مارس 2017 - ديسمبر 2019
- تطوير تطبيقات Angular
- العمل مع Docker و Kubernetes
- استخدام Git و CI/CD

التعليم
بكالوريوس هندسة الحاسوب
جامعة القاهرة - 2013 - 2017

المهارات
React, TypeScript, Node.js, Express, PostgreSQL, Docker, Kubernetes, Git, Angular, Python, AWS
`;

const sampleJD = `
Senior Frontend Developer - 5+ years experience required

Requirements:
- Strong experience with React.js and TypeScript
- Knowledge of Node.js and REST APIs
- Experience with PostgreSQL or MySQL databases
- Familiarity with Docker and CI/CD pipelines
- Experience with cloud services (AWS or Azure)
- Knowledge of GraphQL is a plus
- Experience with Redis caching
- Agile/Scrum methodology
`;

async function runFullPipeline() {
    console.log("═══════════════════════════════════════════════════════");
    console.log("  FULL PIPELINE — Layer 1 (TypeScript) + Layer 2 (Embeddings)");
    console.log("═══════════════════════════════════════════════════════\n");

    // ══════ LAYER 1 (Pure TypeScript — instant) ══════
    const l1Start = performance.now();

    const sections = detectCvSections(sampleCV);
    console.log("✅ [L1] Section Detector: All sections found");

    const yearsOfExperience = calculateYearsOfExperience(sections.experience);
    console.log(`✅ [L1] Date Parser: ${yearsOfExperience} years`);

    const fullCvText = `${sections.summary}\n${sections.experience}\n${sections.skills}`;
    const keywordResult = extractAndCompareKeywords(fullCvText, sampleJD);
    console.log(`✅ [L1] Keyword Extractor: ${keywordResult.matched.length} matched, ${keywordResult.missing.length} missing`);

    const l1End = performance.now();
    console.log(`⚡ Layer 1 Time: ${(l1End - l1Start).toFixed(2)} ms\n`);

    // ══════ LAYER 2 (Semantic Embeddings — async) ══════
    console.log("🔄 [L2] Running Semantic Matcher (via Ollama embeddings)...");
    const l2Start = performance.now();

    const semanticResult = await performSemanticMatching(sections, sampleJD, keywordResult);

    const l2End = performance.now();
    console.log(`✅ [L2] Global Similarity: ${semanticResult.globalSimilarity}%`);
    console.log(`✅ [L2] Summary Fit: ${semanticResult.summaryFit}%`);
    console.log(`✅ [L2] Partial Skill Matches:`);
    semanticResult.partialSkillMatches.forEach(p =>
        console.log(`   - ${p.skill}: ${p.similarity}% ${p.similarity >= 70 ? '🟢 Close!' : p.similarity >= 50 ? '🟡 Partial' : '🔴 Far'}`)
    );
    console.log(`✅ [L2] Experience Relevance:`);
    semanticResult.experienceRelevance.forEach(e =>
        console.log(`   - ${e.text.slice(0, 50)}... → ${e.similarity}%`)
    );
    console.log(`✅ [L2] Semantic Boost: +${semanticResult.semanticBoost} points`);
    console.log(`✅ [L2] Ranked Strengths: ${semanticResult.rankedStrengths.join(', ')}`);
    console.log(`✅ [L2] Ranked Weaknesses: ${semanticResult.rankedWeaknesses.join(', ')}`);
    console.log(`⚡ Layer 2 Time: ${((l2End - l2Start) / 1000).toFixed(2)} seconds\n`);

    // ══════ COMBINED SCORING ══════
    const scoreResult = calculateScore({
        keywordMatch: keywordResult,
        calculatedYearsOfExperience: yearsOfExperience,
        requiredYearsOfExperience: 5,
        hasEducation: sections.education.length > 0,
        hasSummary: sections.summary.length > 0,
        semanticBoost: semanticResult.semanticBoost,
    });

    const feedback = generateFeedback({
        score: scoreResult,
        keywords: keywordResult,
        yearsOfExperience,
        requiredYearsOfExperience: 5,
        hasSummary: sections.summary.length > 0,
        hasEducation: sections.education.length > 0,
    });

    console.log("═══════════════════════════════════════════════════════");
    console.log("                    FINAL RESULT");
    console.log("═══════════════════════════════════════════════════════");
    console.log(`\n   📊 Score: ${scoreResult.totalScore}/100  (Grade: ${scoreResult.grade})`);
    console.log(`   ├ Skills:     ${scoreResult.breakdown.skillsScore}/40`);
    console.log(`   ├ Experience: ${scoreResult.breakdown.experienceScore}/30`);
    console.log(`   ├ Keywords:   ${scoreResult.breakdown.keywordScore}/20`);
    console.log(`   ├ Structure:  ${scoreResult.breakdown.structureScore}/10`);
    console.log(`   └ Semantic:   +${scoreResult.breakdown.semanticBoost}/15`);
    console.log(`\n   📋 ${feedback.verdict}`);
    console.log(`\n   💪 نقاط القوة:`);
    feedback.strengths.forEach(s => console.log(`      • ${s}`));
    console.log(`\n   ⚠️  نقاط الضعف:`);
    feedback.weaknesses.forEach(w => console.log(`      • ${w}`));
    console.log(`\n   💡 نصائح:`);
    feedback.tips.forEach(t => console.log(`      • ${t}`));

    const totalTime = (l1End - l1Start) + (l2End - l2Start);
    console.log(`\n⚡ Total Time: ${(totalTime / 1000).toFixed(2)}s (L1: ${(l1End - l1Start).toFixed(0)}ms + L2: ${((l2End - l2Start) / 1000).toFixed(2)}s)`);
}

runFullPipeline().catch(console.error);
