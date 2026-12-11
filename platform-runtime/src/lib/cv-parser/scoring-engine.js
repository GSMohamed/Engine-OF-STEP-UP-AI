"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.calculateScore = calculateScore;
// ══════════════════════════════════════════════════════════════
//  WEIGHTS — More lenient scoring (adjusted 2024)
// ══════════════════════════════════════════════════════════════
var WEIGHTS = {
    skills: 45, // Increased: skills matter most
    experience: 25, // Decreased: less penalty for years
    keywords: 20, // Same
    structure: 10, // Same
};
/**
 * Pure mathematical scoring engine.
 * Takes structured data from all previous parsers and calculates a score
 * using a weighted formula — zero AI, instant results.
 */
function calculateScore(input) {
    // ── 1. Skills Score (out of 40) ─────────────────────────────────
    var _a;
    // Based on matched skills percentage from the ontology matcher
    var skillsRatio = input.keywordMatch.matchPercent / 100;
    var skillsScore = Math.round(skillsRatio * WEIGHTS.skills);
    // ── 2. Experience Score (out of 30) ─────────────────────────────
    var experienceScore = 0;
    if (input.requiredYearsOfExperience <= 0) {
        // No experience requirement specified → full marks
        experienceScore = WEIGHTS.experience;
    }
    else {
        // More lenient: 60% of required = 70% score, 80% = 90% score
        var experienceRatio = input.calculatedYearsOfExperience / input.requiredYearsOfExperience;
        if (experienceRatio >= 1.0) {
            experienceScore = WEIGHTS.experience; // Full marks
        }
        else if (experienceRatio >= 0.8) {
            experienceScore = Math.round(WEIGHTS.experience * 0.9); // 90%
        }
        else if (experienceRatio >= 0.6) {
            experienceScore = Math.round(WEIGHTS.experience * 0.75); // 75%
        }
        else if (experienceRatio >= 0.4) {
            experienceScore = Math.round(WEIGHTS.experience * 0.55); // 55%
        }
        else {
            experienceScore = Math.round(WEIGHTS.experience * 0.35); // 35% minimum
        }
        // Bonus for having projects/certifications (compensates for less experience)
        if (input.hasEducation) {
            experienceScore = Math.min(experienceScore + 2, WEIGHTS.experience);
        }
    }
    // ── 3. Keyword Match Score (out of 20) ──────────────────────────
    // This is different from skills: it counts raw keyword hits including
    // non-skill terms (like company names, tools mentioned in JD).
    var totalKeywords = input.keywordMatch.matched.length + input.keywordMatch.missing.length;
    var keywordRatio = totalKeywords > 0
        ? input.keywordMatch.matched.length / totalKeywords
        : 0;
    var keywordScore = Math.round(keywordRatio * WEIGHTS.keywords);
    // ── 4. Structure Score (out of 10) ──────────────────────────────
    // Rewards well-structured CVs that have all important sections
    var structureScore = 0;
    if (input.hasSummary)
        structureScore += 4; // Has a summary/objective
    if (input.hasEducation)
        structureScore += 4; // Has education section
    if (input.calculatedYearsOfExperience > 0)
        structureScore += 2; // Has parseable dates (well formatted)
    structureScore = Math.min(structureScore, WEIGHTS.structure);
    // ── 5. Semantic Boost (from Layer 2, optional) ────────────────
    var boost = Math.min((_a = input.semanticBoost) !== null && _a !== void 0 ? _a : 0, 15);
    // ── TOTAL ───────────────────────────────────────────────────────
    var totalScore = Math.min(skillsScore + experienceScore + keywordScore + structureScore + boost, 100);
    // ── GRADE ───────────────────────────────────────────────────────
    // More lenient grading scale
    var grade;
    if (totalScore >= 92)
        grade = 'A+';
    else if (totalScore >= 85)
        grade = 'A';
    else if (totalScore >= 78)
        grade = 'B+';
    else if (totalScore >= 68)
        grade = 'B';
    else if (totalScore >= 55)
        grade = 'C';
    else if (totalScore >= 40)
        grade = 'D';
    else
        grade = 'F';
    return {
        totalScore: totalScore,
        breakdown: {
            skillsScore: skillsScore,
            experienceScore: experienceScore,
            keywordScore: keywordScore,
            structureScore: structureScore,
            semanticBoost: boost,
        },
        grade: grade,
    };
}
