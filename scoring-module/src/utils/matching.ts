import type { ScoreModuleConfig, SeniorityLevel } from '../types';
import { clamp, safeRatio } from './math';
import {
    type KnowledgeBase,
    buildKnowledgeBase,
    normalizeRole,
    normalizeSkill,
    resolveSkillFamily,
} from './knowledge-base';
import { normalizeText, levenshteinDistance } from './text';
import { semanticSimilarity } from './semantic';

export interface SkillMatchDetails {
    overall: number;
    strictCoverage: number;
    transferableCoverage: number;
    matchedRequired: string[];
    weakMatchedRequired: string[];
    missingRequired: string[];
}

function tokenSimilarity(a: string, b: string): number {
    const aTokens = new Set(toTokenSource(a).split(' ').filter(Boolean));
    const bTokens = new Set(toTokenSource(b).split(' ').filter(Boolean));
    if (aTokens.size === 0 || bTokens.size === 0) return 0;

    let overlap = 0;
    for (const tokenA of aTokens) {
        let bestMatch = 0;
        for (const tokenB of bTokens) {
            const distance = levenshteinDistance(tokenA, tokenB);
            const maxLen = Math.max(tokenA.length, tokenB.length);
            if (maxLen === 0) continue;
            const similarity = 1 - (distance / maxLen);
            bestMatch = Math.max(bestMatch, similarity);
        }
        if (bestMatch >= 0.7) overlap += 1;
    }
    const smaller = Math.min(aTokens.size, bTokens.size);
    return safeRatio(overlap, smaller, 0);
}

function toTokenSource(value: string): string {
    return normalizeText(value)
        .replace(/_/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

const STOP_TOKENS = new Set([
    'and',
    'or',
    'with',
    'for',
    'of',
    'the',
    'a',
    'an',
    'in',
    'to',
    'on',
    'using',
    'through',
    'via',
]);

const TOKEN_TO_CONCEPT: Record<string, string> = {
    reporting: 'viz',
    intelligence: 'bi',
    dashboard: 'viz',
    dashboards: 'viz',
    visualization: 'viz',
    visualisation: 'viz',
    analytic: 'analytics',
    analytics: 'analytics',
    pipeline: 'pipeline',
    pipelines: 'pipeline',
    orchestration: 'pipeline',
    workflow: 'pipeline',
    extract: 'etl',
    transform: 'etl',
    load: 'etl',
    integration: 'cicd',
    delivery: 'cicd',
    deployment: 'cicd',
    continuous: 'cicd',
    'ci/cd': 'cicd',
    cicd: 'cicd',
    ci: 'cicd',
    cd: 'cicd',
    stream: 'streaming',
    streaming: 'streaming',
    realtime: 'streaming',
    'real-time': 'streaming',
    distributed: 'bigdata',
    governance: 'governance',
    compliance: 'governance',
    regulatory: 'governance',
    privacy: 'governance',
    stewardship: 'governance',
    leadership: 'leadership',
    leading: 'leadership',
    managed: 'leadership',
    mentor: 'leadership',
    mentoring: 'leadership',
    communication: 'communication',
    stakeholder: 'communication',
    presentation: 'communication',
    document: 'nosql',
    keyvalue: 'nosql',
    key_value: 'nosql',
};

const HIGH_SIGNAL_CONCEPTS = new Set([
    'sql',
    'bi',
    'viz',
    'etl',
    'cicd',
    'nosql',
    'governance',
    'leadership',
    'streaming',
    'machine_learning',
    'data_modeling',
]);

function stemToken(token: string): string {
    let normalized = token.trim().toLowerCase();
    if (!normalized) return '';

    if (normalized.endsWith('ies') && normalized.length > 4) {
        normalized = `${normalized.slice(0, -3)}y`;
    } else if (normalized.endsWith('ing') && normalized.length > 5) {
        normalized = normalized.slice(0, -3);
    } else if (normalized.endsWith('ed') && normalized.length > 4) {
        normalized = normalized.slice(0, -2);
    } else if (normalized.endsWith('es') && normalized.length > 4) {
        normalized = normalized.slice(0, -2);
    } else if (normalized.endsWith('s') && normalized.length > 3) {
        normalized = normalized.slice(0, -1);
    }

    return normalized;
}

function addSemanticBigrams(tokens: Set<string>): void {
    if (tokens.has('machine') && tokens.has('learn')) tokens.add('machine_learning');
    if (tokens.has('business') && tokens.has('intelligence')) tokens.add('bi');
    if (tokens.has('continuous') && tokens.has('integration')) tokens.add('cicd');
    if (tokens.has('continuous') && tokens.has('delivery')) tokens.add('cicd');
    if (tokens.has('continuous') && tokens.has('deployment')) tokens.add('cicd');
    if (tokens.has('real') && tokens.has('time')) tokens.add('streaming');
    if (tokens.has('data') && tokens.has('governance')) tokens.add('governance');
    if (tokens.has('data') && tokens.has('model')) tokens.add('data_modeling');
    if (tokens.has('power') && tokens.has('bi')) tokens.add('power_bi');
}

function semanticTokens(value: string): Set<string> {
    const tokens = new Set<string>();
    const normalized = toTokenSource(value);
    if (!normalized) return tokens;

    for (const raw of normalized.split(' ')) {
        const token = stemToken(raw);
        if (!token || STOP_TOKENS.has(token)) continue;
        const mapped = TOKEN_TO_CONCEPT[token] || token;
        if (!mapped) continue;
        tokens.add(mapped);
    }

    addSemanticBigrams(tokens);
    return tokens;
}

function compactForNgrams(value: string): string {
    return toTokenSource(value).replace(/\s+/g, '');
}

function trigrams(value: string): Set<string> {
    const cleaned = compactForNgrams(value);
    const output = new Set<string>();
    if (!cleaned) return output;
    if (cleaned.length <= 3) {
        output.add(cleaned);
        return output;
    }
    for (let index = 0; index <= cleaned.length - 3; index += 1) {
        output.add(cleaned.slice(index, index + 3));
    }
    return output;
}

function setSimilarity(a: Set<string>, b: Set<string>): number {
    if (a.size === 0 || b.size === 0) return 0;
    let overlap = 0;
    for (const token of a) {
        if (b.has(token)) overlap += 1;
    }
    return safeRatio(overlap, Math.min(a.size, b.size), 0);
}

type SkillVector = {
    normalized: string;
    family: string | null;
    semantic: Set<string>;
    ngrams: Set<string>;
};

function createSkillVector(skill: string, kb: KnowledgeBase): SkillVector | null {
    const normalized = normalizeSkill(skill, kb);
    if (!normalized) return null;
    return {
        normalized,
        family: resolveSkillFamily(normalized, kb),
        semantic: semanticTokens(normalized),
        ngrams: trigrams(normalized),
    };
}

function pairSimilarity(candidate: SkillVector, target: SkillVector): number {
    const normalizedCandidate = candidate.normalized;
    const normalizedTarget = target.normalized;
    const sourceCandidate = toTokenSource(normalizedCandidate);
    const sourceTarget = toTokenSource(normalizedTarget);

    if (!normalizedCandidate || !normalizedTarget) return 0;
    if (normalizedCandidate === normalizedTarget) return 1;

    // Strong lexical containment catches phrasing differences quickly.
    if (
        sourceCandidate.length >= 4
        && sourceTarget.length >= 4
        && (
            sourceCandidate.includes(sourceTarget)
            || sourceTarget.includes(sourceCandidate)
        )
    ) {
        return 0.9;
    }

    const lexical = tokenSimilarity(normalizedCandidate, normalizedTarget);
    const semantic = setSimilarity(candidate.semantic, target.semantic);
    const trigram = setSimilarity(candidate.ngrams, target.ngrams);
    const sameFamily = Boolean(candidate.family && target.family && candidate.family === target.family);
    const sharedHighSignalConcept = Array.from(candidate.semantic).some(
        (token) => target.semantic.has(token) && HIGH_SIGNAL_CONCEPTS.has(token)
    );

    let score = Math.max(
        lexical,
        semantic * 0.92,
        trigram * 0.82,
    );

    if (sameFamily) {
        score = Math.max(score, 0.67 + (semantic * 0.18));
    }

    if (lexical >= 0.75 && semantic >= 0.75) {
        score = Math.max(score, 0.83);
    }
    if (sharedHighSignalConcept) {
        score = Math.max(score, 0.84);
    }

    return clamp(score, 0, 0.96);
}

export async function matchSkills(
    candidateSkills: string[],
    requiredSkills: string[],
    optionalSkills: string[],
    config: ScoreModuleConfig,
): Promise<SkillMatchDetails> {
    const kb = buildKnowledgeBase(config);
    const cleanCandidate = (candidateSkills || []).filter(Boolean);
    const cleanRequired = (requiredSkills || []).filter(Boolean);
    const cleanOptional = (optionalSkills || []).filter(Boolean);
    const candidateVectors = cleanCandidate
        .map((skill) => createSkillVector(skill, kb))
        .filter((vector): vector is SkillVector => Boolean(vector));

    if (cleanRequired.length === 0 && cleanOptional.length === 0) {
        return {
            overall: cleanCandidate.length > 0 ? 55 : 35,
            strictCoverage: cleanCandidate.length > 0 ? 0.55 : 0.35,
            transferableCoverage: cleanCandidate.length > 0 ? 0.58 : 0.40,
            matchedRequired: [],
            weakMatchedRequired: [],
            missingRequired: [],
        };
    }

    const matchedRequired: string[] = [];
    const weakMatchedRequired: string[] = [];
    const missingRequired: string[] = [];

    // Compute similarities for each required skill vs all candidate skills
    // Uses BOTH lexical and semantic similarity — takes the MAX of each
    const requiredSimilarities = await Promise.all(cleanRequired.map(async (requiredSkill) => {
        const requiredVector = createSkillVector(requiredSkill, kb);
        const lexicalSimilarities = requiredVector
            ? candidateVectors.map((candidateVector) => pairSimilarity(candidateVector, requiredVector))
            : [];
        const bestLexical = lexicalSimilarities.length > 0 ? Math.max(...lexicalSimilarities) : 0;

        // Semantic boost: compute embedding-based similarity for each candidate skill
        let bestSemantic = 0;
        try {
            const semanticScores = await Promise.all(
                cleanCandidate.map((cs) => semanticSimilarity(cs, requiredSkill)),
            );
            const validScores = semanticScores.filter((s) => s >= 0);
            if (validScores.length > 0) {
                bestSemantic = Math.max(...validScores);
            }
        } catch {
            // Model unavailable — lexical only
        }

        // Take the best of lexical and semantic — semantic never hurts
        const best = Math.max(bestLexical, bestSemantic);

        if (best >= 0.55) matchedRequired.push(requiredSkill);
        else if (best >= 0.30) weakMatchedRequired.push(requiredSkill);
        else missingRequired.push(requiredSkill);
        return best;
    }));

    const optionalSimilarities = await Promise.all(cleanOptional.map(async (optionalSkill) => {
        const optionalVector = createSkillVector(optionalSkill, kb);
        const lexicalSimilarities = optionalVector
            ? candidateVectors.map((candidateVector) => pairSimilarity(candidateVector, optionalVector))
            : [];
        const bestLexical = lexicalSimilarities.length > 0 ? Math.max(...lexicalSimilarities) : 0;

        let bestSemantic = 0;
        try {
            const semanticScores = await Promise.all(
                cleanCandidate.map((cs) => semanticSimilarity(cs, optionalSkill)),
            );
            const validScores = semanticScores.filter((s) => s >= 0);
            if (validScores.length > 0) {
                bestSemantic = Math.max(...validScores);
            }
        } catch {
            // Model unavailable — lexical only
        }

        return Math.max(bestLexical, bestSemantic);
    }));

    const requiredAvg = requiredSimilarities.length > 0
        ? requiredSimilarities.reduce((sum, value) => sum + value, 0) / requiredSimilarities.length
        : 0.7;
    const optionalAvg = optionalSimilarities.length > 0
        ? optionalSimilarities.reduce((sum, value) => sum + value, 0) / optionalSimilarities.length
        : 0.6;

    const strictCoverage = requiredSimilarities.length > 0
        ? matchedRequired.length / requiredSimilarities.length
        : 0.7;
    const transferableCoverage = clamp((requiredAvg * 0.8) + (optionalAvg * 0.2), 0, 1);
    const overall = clamp(((strictCoverage * 0.65) + (transferableCoverage * 0.35)) * 100, 0, 100);

    return {
        overall,
        strictCoverage,
        transferableCoverage,
        matchedRequired,
        weakMatchedRequired,
        missingRequired,
    };
}

export function normalizeRolePair(
    candidateRole: string | undefined,
    jobRole: string | undefined,
    config: ScoreModuleConfig,
): {
    candidateCanonical: string;
    jobCanonical: string;
    similarity: number;
} {
    const kb = buildKnowledgeBase(config);
    const candidateCanonical = normalizeRole(candidateRole, kb);
    const jobCanonical = normalizeRole(jobRole, kb);

    if (candidateCanonical === 'unknown' || jobCanonical === 'unknown') {
        return {
            candidateCanonical,
            jobCanonical,
            similarity: 0.55,
        };
    }

    if (candidateCanonical === jobCanonical) {
        return {
            candidateCanonical,
            jobCanonical,
            similarity: 1,
        };
    }

    const relationForward = config.roleRelations?.[candidateCanonical]?.[jobCanonical];
    const relationBackward = config.roleRelations?.[jobCanonical]?.[candidateCanonical];
    const relationSimilarity = typeof relationForward === 'number'
        ? relationForward
        : typeof relationBackward === 'number'
            ? relationBackward
            : null;

    if (relationSimilarity !== null) {
        return {
            candidateCanonical,
            jobCanonical,
            similarity: clamp(relationSimilarity, 0.45, 0.95),
        };
    }

    const candidateFamily = resolveSkillFamily(candidateCanonical, kb);
    const jobFamily = resolveSkillFamily(jobCanonical, kb);
    if (candidateFamily && jobFamily && candidateFamily === jobFamily) {
        return {
            candidateCanonical,
            jobCanonical,
            similarity: 0.72,
        };
    }

    return {
        candidateCanonical,
        jobCanonical,
        similarity: clamp(tokenSimilarity(candidateCanonical, jobCanonical), 0.35, 0.68),
    };
}

// ── Seniority Detection ──────────────────────────────────────────────

const SENIORITY_PATTERNS: Array<{ level: SeniorityLevel; keywords: string[] }> = [
    { level: 'intern', keywords: ['intern', 'internship', 'trainee', 'apprentice'] },
    { level: 'junior', keywords: ['junior', 'jr', 'entry level', 'entry-level', 'associate', 'graduate'] },
    { level: 'mid', keywords: ['mid', 'mid-level', 'mid level', 'intermediate'] },
    { level: 'senior', keywords: ['senior', 'sr', 'experienced', 'advanced'] },
    { level: 'lead', keywords: ['lead', 'team lead', 'tech lead', 'staff', 'principal', 'head of'] },
    { level: 'principal', keywords: ['principal', 'staff engineer', 'distinguished', 'fellow', 'director', 'vp', 'cto', 'cio'] },
];

/**
 * Detect seniority level from a role title string.
 * Returns 'mid' as default when no seniority indicators are found.
 */
export function detectSeniority(title: string | undefined): SeniorityLevel {
    if (!title) return 'mid';
    const normalized = title.toLowerCase().trim();
    // Check from most senior to least, return first match
    for (let i = SENIORITY_PATTERNS.length - 1; i >= 0; i--) {
        const pattern = SENIORITY_PATTERNS[i];
        for (const keyword of pattern.keywords) {
            if (normalized.includes(keyword)) return pattern.level;
        }
    }
    return 'mid';
}
