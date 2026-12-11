import { getEmbeddings, cosineSimilarity } from '../embeddings-local';
import { KeywordMatchResult } from './keyword-extractor';
import { ParsedCvSections } from './section-detector';

export interface SemanticMatchResult {
    /** Global CV-vs-JD semantic similarity (0-100) */
    globalSimilarity: number;
    /** Summary-vs-JD semantic fit (0-100) */
    summaryFit: number;
    /** Per-skill semantic scores for skills that were "missing" literally but may be close semantically */
    partialSkillMatches: Array<{ skill: string; similarity: number }>;
    /** Experience blocks ranked by relevance to JD */
    experienceRelevance: Array<{ text: string; similarity: number }>;
    /** Semantic boost to add to the pure math score (0-15 points max) */
    semanticBoost: number;
    /** Strengths ordered by semantic importance (most relevant first) */
    rankedStrengths: string[];
    /** Weaknesses ordered by semantic importance (most impactful first) */
    rankedWeaknesses: string[];
    /** Job title semantic match (0-100) comparing candidate's current title to required title */
    jobTitleMatch?: number;
}

/**
 * Splits the experience section into individual job blocks.
 * Heuristic: a new block starts when a line looks like a company/title header.
 */
function splitExperienceBlocks(experienceText: string): string[] {
    if (!experienceText) return [];

    const lines = experienceText.split(/\r?\n/);
    const blocks: string[] = [];
    let currentBlock = '';

    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) {
            // Empty line often separates job entries
            if (currentBlock.trim().length > 30) {
                blocks.push(currentBlock.trim());
                currentBlock = '';
            }
            continue;
        }
        currentBlock += trimmed + '\n';
    }
    // Push last block
    if (currentBlock.trim().length > 30) {
        blocks.push(currentBlock.trim());
    }

    return blocks;
}

/**
 * Layer 2: Semantic Matcher
 * Uses embedding vectors to perform deep semantic comparisons between
 * CV sections and Job Description requirements.
 * 
 * This layer ENHANCES the Layer 1 pure-math results with semantic intelligence.
 */
export async function performSemanticMatching(
    sections: ParsedCvSections,
    jobDescription: string,
    keywordResult: KeywordMatchResult,
    currentJobTitle: string = '',
    requiredJobTitle: string = ''
): Promise<SemanticMatchResult> {

    // 1. GLOBAL SIMILARITY (CV summary + skills vs JD)
    const cvCore = [sections.summary, sections.skills, sections.experience]
        .filter(Boolean)
        .join('\n')
        .slice(0, 1500);

    const jdSnippet = jobDescription.slice(0, 1500);

    const [cvEmbedding, jdEmbedding] = await Promise.all([
        getEmbeddings(cvCore),
        getEmbeddings(jdSnippet)
    ]);

    const globalSimilarity = Math.round(cosineSimilarity(cvEmbedding, jdEmbedding) * 100);

    // 2. SUMMARY FIT (Summary section vs JD)
    let summaryFit = 0;
    if (sections.summary && sections.summary.length > 20) {
        const summaryEmb = await getEmbeddings(sections.summary);
        summaryFit = Math.round(cosineSimilarity(summaryEmb, jdEmbedding) * 100);
    }

    // 3. PER-SKILL SEMANTIC MATCHING (for "missing" skills)
    const partialSkillMatches: Array<{ skill: string; similarity: number }> = [];

    const cvFullText = [sections.summary, sections.experience, sections.skills]
        .filter(Boolean)
        .join(' ')
        .slice(0, 1500);
    const cvFullEmb = await getEmbeddings(cvFullText);

    // Fast parallel evaluation of top missing skills (capped at 5)
    const missingSkills = keywordResult.missing.slice(0, 5); 
    const skillEmbeddings = await Promise.all(missingSkills.map(s => getEmbeddings(s)));
    for (let i = 0; i < missingSkills.length; i++) {
        const sim = Math.round(cosineSimilarity(cvFullEmb, skillEmbeddings[i]) * 100);
        partialSkillMatches.push({ skill: missingSkills[i], similarity: sim });
    }

    partialSkillMatches.sort((a, b) => b.similarity - a.similarity);

    // 4. EXPERIENCE RELEVANCE (top job blocks vs JD in parallel)
    const experienceBlocks = splitExperienceBlocks(sections.experience).slice(0, 3);
    const experienceRelevance: Array<{ text: string; similarity: number }> = [];

    const blockEmbeddings = await Promise.all(experienceBlocks.map(block => getEmbeddings(block.slice(0, 400))));
    for (let i = 0; i < experienceBlocks.length; i++) {
        const sim = Math.round(cosineSimilarity(blockEmbeddings[i], jdEmbedding) * 100);
        experienceRelevance.push({ text: experienceBlocks[i].slice(0, 80) + '...', similarity: sim });
    }

    // 5. JOB TITLE SEMANTIC MATCH
    let jobTitleMatch = 0;
    if (currentJobTitle && requiredJobTitle && currentJobTitle.length > 2 && requiredJobTitle.length > 2) {
        const [currTitleEmb, reqTitleEmb] = await Promise.all([
            getEmbeddings(currentJobTitle),
            getEmbeddings(requiredJobTitle)
        ]);
        jobTitleMatch = Math.round(cosineSimilarity(currTitleEmb, reqTitleEmb) * 100);
    }

    // 6. SEMANTIC BOOST CALCULATION
    let semanticBoost = 0;

    if (globalSimilarity >= 80) semanticBoost += 5;
    else if (globalSimilarity >= 60) semanticBoost += 3;
    else if (globalSimilarity >= 40) semanticBoost += 1;

    const strongPartials = partialSkillMatches.filter(p => p.similarity >= 70).length;
    semanticBoost += Math.min(strongPartials * 2, 5);

    if (summaryFit >= 70) semanticBoost += 5;
    else if (summaryFit >= 50) semanticBoost += 3;
    else if (summaryFit >= 30) semanticBoost += 1;

    if (jobTitleMatch >= 85) semanticBoost += 5;
    else if (jobTitleMatch >= 70) semanticBoost += 3;
    else if (jobTitleMatch >= 50) semanticBoost += 1;

    semanticBoost = Math.min(semanticBoost, 20); 

    // 7. RANK STRENGTHS & WEAKNESSES BY SEMANTIC IMPORTANCE
    const rankedStrengths: Array<{ skill: string; sim: number }> = [];
    for (const skill of keywordResult.matched) {
        const skillEmb = await getEmbeddings(skill);
        const sim = cosineSimilarity(skillEmb, jdEmbedding);
        rankedStrengths.push({ skill, sim });
    }
    rankedStrengths.sort((a, b) => b.sim - a.sim);

    const rankedWeaknesses: Array<{ skill: string; sim: number }> = [];
    for (const skill of keywordResult.missing) {
        const skillEmb = await getEmbeddings(skill);
        const sim = cosineSimilarity(skillEmb, jdEmbedding);
        rankedWeaknesses.push({ skill, sim });
    }
    rankedWeaknesses.sort((a, b) => b.sim - a.sim);
    
    return {
        globalSimilarity,
        summaryFit,
        partialSkillMatches,
        experienceRelevance,
        semanticBoost,
        rankedStrengths: rankedStrengths.map(s => s.skill),
        rankedWeaknesses: rankedWeaknesses.map(s => s.skill),
        ...(jobTitleMatch > 0 && { jobTitleMatch }),
    };
}
