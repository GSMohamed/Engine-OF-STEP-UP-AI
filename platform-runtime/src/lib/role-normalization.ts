import { normalizeStringArray, normalizeTrackList } from '@/lib/job-targeting';
import { callNvidiaChatCompletion } from '@/lib/nvidia';

export type RoleNormalizationMethod = 'dictionary' | 'semantic' | 'nvidia' | 'fallback';

export interface RoleNormalizationInput {
    title: string;
    description?: string;
    requirements?: string[] | string;
    track?: string;
}

export interface RoleAlternative {
    roleId: string;
    canonicalRole: string;
    roleFamily: string;
    confidence: number;
}

export interface RoleNormalizationResult {
    roleId: string;
    canonicalRole: string;
    roleFamily: string;
    confidence: number;
    method: RoleNormalizationMethod;
    suggestedTracks: string[];
    matchedPhrases: string[];
    alternatives: RoleAlternative[];
}

export interface RoleNormalizationOptions {
    minConfidence?: number;
}

interface RoleProfile {
    id: string;
    canonicalRole: string;
    family: string;
    aliases: string[];
    keywords: string[];
    tracks: string[];
}

const ROLE_PROFILES: RoleProfile[] = [
    {
        id: 'data_analyst',
        canonicalRole: 'Data Analyst',
        family: 'Data',
        aliases: ['data analyst', 'analytics analyst', 'reporting analyst', 'insights analyst', 'bi analyst', 'محلل بيانات', 'محلل ذكاء اعمال'],
        keywords: ['sql', 'dashboard', 'power bi', 'tableau', 'analytics', 'kpi'],
        tracks: ['datascience'],
    },
    {
        id: 'bi_engineer',
        canonicalRole: 'Business Intelligence Engineer',
        family: 'Data',
        aliases: ['business intelligence engineer', 'bi engineer', 'bi developer', 'analytics engineer', 'business intelligence developer', 'bi architect', 'مهندس ذكاء اعمال', 'مطور ذكاء اعمال'],
        keywords: ['etl', 'data model', 'warehouse', 'looker', 'power bi', 'dbt'],
        tracks: ['datascience', 'backend'],
    },
    {
        id: 'data_scientist',
        canonicalRole: 'Data Scientist',
        family: 'Data & AI',
        aliases: ['data scientist', 'ml scientist', 'scientific data analyst', 'عالم بيانات'],
        keywords: ['statistics', 'modeling', 'python', 'experimentation', 'a/b testing'],
        tracks: ['datascience', 'ai'],
    },
    {
        id: 'ai_engineer',
        canonicalRole: 'AI Engineer',
        family: 'Data & AI',
        aliases: ['ai engineer', 'llm engineer', 'nlp engineer', 'genai engineer', 'machine intelligence engineer', 'مهندس ذكاء اصطناعي'],
        keywords: ['llm', 'prompt', 'rag', 'nlp', 'model serving'],
        tracks: ['ai', 'backend'],
    },
    {
        id: 'ml_engineer',
        canonicalRole: 'Machine Learning Engineer',
        family: 'Data & AI',
        aliases: ['machine learning engineer', 'ml engineer', 'mlops engineer'],
        keywords: ['feature engineering', 'model training', 'mlops', 'pytorch', 'tensorflow'],
        tracks: ['ai', 'datascience'],
    },
    {
        id: 'frontend_engineer',
        canonicalRole: 'Frontend Engineer',
        family: 'Engineering',
        aliases: ['frontend engineer', 'frontend developer', 'react developer', 'ui engineer'],
        keywords: ['react', 'next.js', 'typescript', 'css', 'ui'],
        tracks: ['frontend', 'fullstack'],
    },
    {
        id: 'backend_engineer',
        canonicalRole: 'Backend Engineer',
        family: 'Engineering',
        aliases: ['backend engineer', 'backend developer', 'api engineer', 'server engineer'],
        keywords: ['node', 'java', 'python', 'api', 'database', 'microservices'],
        tracks: ['backend', 'fullstack'],
    },
    {
        id: 'fullstack_engineer',
        canonicalRole: 'Full Stack Engineer',
        family: 'Engineering',
        aliases: ['full stack engineer', 'fullstack developer', 'full stack developer'],
        keywords: ['frontend', 'backend', 'react', 'node', 'api'],
        tracks: ['fullstack', 'frontend', 'backend'],
    },
    {
        id: 'mobile_engineer',
        canonicalRole: 'Mobile Engineer',
        family: 'Engineering',
        aliases: ['mobile engineer', 'mobile developer', 'ios developer', 'android developer'],
        keywords: ['ios', 'android', 'react native', 'flutter', 'swift', 'kotlin'],
        tracks: ['mobile'],
    },
    {
        id: 'qa_engineer',
        canonicalRole: 'QA Engineer',
        family: 'Engineering',
        aliases: ['qa engineer', 'quality assurance engineer', 'test engineer', 'automation engineer'],
        keywords: ['testing', 'automation', 'playwright', 'selenium', 'regression'],
        tracks: ['qa', 'frontend', 'backend'],
    },
    {
        id: 'devops_engineer',
        canonicalRole: 'DevOps Engineer',
        family: 'Engineering',
        aliases: ['devops engineer', 'platform engineer', 'cloud engineer'],
        keywords: ['kubernetes', 'docker', 'terraform', 'aws', 'ci/cd'],
        tracks: ['devops', 'backend'],
    },
    {
        id: 'product_manager',
        canonicalRole: 'Product Manager',
        family: 'Product',
        aliases: ['product manager', 'technical product manager', 'pm'],
        keywords: ['roadmap', 'stakeholders', 'product strategy', 'metrics'],
        tracks: ['pm'],
    },
    {
        id: 'uiux_designer',
        canonicalRole: 'UI/UX Designer',
        family: 'Design',
        aliases: ['ui/ux designer', 'ux designer', 'product designer', 'ui designer'],
        keywords: ['figma', 'prototype', 'wireframe', 'usability', 'design system'],
        tracks: ['uiux', 'frontend'],
    },
    {
        id: 'technical_recruiter',
        canonicalRole: 'Technical Recruiter',
        family: 'HR',
        aliases: ['technical recruiter', 'it recruiter', 'talent acquisition specialist'],
        keywords: ['sourcing', 'hiring', 'screening', 'candidate pipeline'],
        tracks: ['pm'],
    },
];

const ROLE_BY_ID = new Map(ROLE_PROFILES.map((role) => [role.id, role]));

function normalizeText(value: string): string {
    return value
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function tokenize(value: string): string[] {
    return normalizeText(value)
        .split(' ')
        .map((token) => token.trim())
        .filter((token) => token.length > 1);
}

function unique(values: string[]): string[] {
    return Array.from(new Set(values.filter(Boolean)));
}

function toString(value: unknown): string {
    return String(value || '').trim();
}

function overlapScore(tokensA: string[], tokensB: string[]): number {
    if (tokensA.length === 0 || tokensB.length === 0) return 0;
    const setB = new Set(tokensB);
    const hits = tokensA.filter((token) => setB.has(token)).length;
    return hits / Math.max(tokensA.length, 1);
}

function clamp(value: number, min = 0, max = 1): number {
    return Math.min(max, Math.max(min, value));
}

function roleTokens(role: RoleProfile): string[] {
    return unique([
        ...tokenize(role.canonicalRole),
        ...role.aliases.flatMap((alias) => tokenize(alias)),
        ...role.keywords.flatMap((keyword) => tokenize(keyword)),
    ]);
}

function scoreRole(role: RoleProfile, input: {
    titleNorm: string;
    titleTokens: string[];
    contextNorm: string;
    contextTokens: string[];
    trackNorm: string;
}): { score: number; matchedPhrases: string[]; method: RoleNormalizationMethod } {
    const matchedPhrases: string[] = [];
    let method: RoleNormalizationMethod = 'semantic';
    let score = 0;

    const aliasesNorm = role.aliases.map((alias) => normalizeText(alias));
    const canonicalNorm = normalizeText(role.canonicalRole);
    const roleTokenSet = roleTokens(role);

    const exactCanonicalInTitle = input.titleNorm.includes(canonicalNorm);
    if (exactCanonicalInTitle) {
        score += 0.62;
        matchedPhrases.push(role.canonicalRole);
        method = 'dictionary';
    }

    const aliasMatchesInTitle = aliasesNorm.filter((alias) => alias && input.titleNorm.includes(alias));
    if (aliasMatchesInTitle.length > 0) {
        score += 0.56;
        matchedPhrases.push(...aliasMatchesInTitle);
        method = 'dictionary';
    }

    const aliasMatchesInContext = aliasesNorm.filter((alias) => alias && input.contextNorm.includes(alias));
    if (aliasMatchesInContext.length > 0) {
        score += 0.14;
        matchedPhrases.push(...aliasMatchesInContext);
    }

    const titleOverlap = overlapScore(input.titleTokens, roleTokenSet);
    const contextOverlap = overlapScore(input.contextTokens, roleTokenSet);
    score += titleOverlap * 0.38;
    score += contextOverlap * 0.2;

    if (input.trackNorm && role.tracks.some((track) => input.trackNorm.includes(track))) {
        score += 0.12;
    }

    if (role.keywords.some((keyword) => input.contextNorm.includes(normalizeText(keyword)))) {
        score += 0.08;
    }

    return {
        score: clamp(score),
        matchedPhrases: unique(matchedPhrases).slice(0, 6),
        method,
    };
}

function fallbackRole(input: RoleNormalizationInput): RoleNormalizationResult {
    const cleanTitle = input.title.trim();
    const fallbackLabel = cleanTitle || 'General Specialist';
    return {
        roleId: 'fallback_custom_role',
        canonicalRole: fallbackLabel,
        roleFamily: 'General',
        confidence: 0.32,
        method: 'fallback',
        suggestedTracks: [],
        matchedPhrases: [],
        alternatives: [],
    };
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
    const cleaned = raw.replace(/```json/gi, '').replace(/```/g, '').trim();

    try {
        return JSON.parse(cleaned) as Record<string, unknown>;
    } catch {
        const match = cleaned.match(/\{[\s\S]*\}/);
        if (!match) return null;

        try {
            return JSON.parse(match[0]) as Record<string, unknown>;
        } catch {
            return null;
        }
    }
}

function slugifyRoleId(value: string): string {
    return normalizeText(value).replace(/\s+/g, '_') || 'fallback_custom_role';
}

function parseConfidence(value: unknown, fallback: number): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return clamp(fallback);

    if (parsed > 1) {
        return clamp(parsed / 100);
    }

    return clamp(parsed);
}

function normalizeAlternatives(value: unknown, fallback: RoleAlternative[]): RoleAlternative[] {
    if (!Array.isArray(value)) return fallback;

    const mapped = value
        .map((entry) => {
            if (!entry || typeof entry !== 'object') return null;
            const row = entry as Record<string, unknown>;
            const canonicalRole = toString(row.canonicalRole);
            if (!canonicalRole) return null;

            const roleFamily = toString(row.roleFamily) || 'General';
            const roleId = toString(row.roleId) || slugifyRoleId(canonicalRole);
            const confidence = parseConfidence(row.confidence, 0.45);

            return {
                roleId,
                canonicalRole,
                roleFamily,
                confidence: Number(confidence.toFixed(3)),
            } satisfies RoleAlternative;
        })
        .filter((entry): entry is RoleAlternative => Boolean(entry));

    return mapped.length > 0 ? mapped.slice(0, 3) : fallback;
}

function buildNvidiaPrompt(input: {
    title: string;
    description: string;
    requirements: string[];
    track: string;
}): string {
    const knownRoles = ROLE_PROFILES.map((role) => role.canonicalRole).join(', ');

    return [
        'You are an NLP role normalization engine for HR systems.',
        'Goal: Convert noisy job titles into one canonical role used for matching.',
        'Return ONLY JSON, no markdown.',
        '',
        'Input:',
        `- title: ${input.title}`,
        `- track: ${input.track || 'N/A'}`,
        `- description: ${input.description || 'N/A'}`,
        `- requirements: ${input.requirements.join(', ') || 'N/A'}`,
        '',
        `Known canonical roles: ${knownRoles}`,
        '',
        'Rules:',
        '- If input matches a known canonical role or synonym, return that canonical role exactly.',
        '- If no close known role, keep a clean custom canonical role (short, professional).',
        '- confidence must be between 0 and 1.',
        '- suggestedTracks must be an array of normalized track keys (e.g. frontend, backend, fullstack, mobile, datascience, ai, uiux, pm, qa, devops).',
        '- alternatives can include up to 3 candidates with confidence.',
        '',
        'Output JSON schema:',
        '{',
        '  "canonicalRole": "string",',
        '  "roleFamily": "string",',
        '  "confidence": 0.0,',
        '  "suggestedTracks": ["string"],',
        '  "matchedPhrases": ["string"],',
        '  "alternatives": [{ "roleId": "string", "canonicalRole": "string", "roleFamily": "string", "confidence": 0.0 }]',
        '}',
    ].join('\n');
}

async function normalizeJobRoleWithNvidia(
    input: RoleNormalizationInput,
    fallback: RoleNormalizationResult
): Promise<RoleNormalizationResult | null> {
    if (process.env.NODE_ENV === 'test') {
        return null;
    }

    const requirements = normalizeStringArray(input.requirements);

    try {
        const raw = await callNvidiaChatCompletion(
            [
                { role: 'system', content: 'You normalize job roles. Return only valid JSON.' },
                {
                    role: 'user',
                    content: buildNvidiaPrompt({
                        title: input.title,
                        description: toString(input.description),
                        requirements,
                        track: toString(input.track),
                    }),
                },
            ],
            {
                useCase: 'fast',
                temperature: 0.1,
                topP: 0.8,
                maxTokens: 600,
                timeoutMs: 7000,
            }
        );
        if (!raw) return null;

        const parsed = extractJsonObject(raw);
        if (!parsed) return null;

        const canonicalRoleRaw = toString(parsed.canonicalRole) || fallback.canonicalRole;
        const matchingKnownRole = ROLE_PROFILES.find((role) => (
            normalizeText(role.canonicalRole) === normalizeText(canonicalRoleRaw)
            || role.aliases.some((alias) => normalizeText(alias) === normalizeText(canonicalRoleRaw))
        ));

        const canonicalRole = matchingKnownRole?.canonicalRole || canonicalRoleRaw;
        const roleFamily = toString(parsed.roleFamily) || matchingKnownRole?.family || fallback.roleFamily || 'General';
        const roleId = matchingKnownRole?.id || toString(parsed.roleId) || slugifyRoleId(canonicalRole);
        const confidence = parseConfidence(parsed.confidence, Math.max(fallback.confidence, 0.55));
        const suggestedTracks = unique([
            ...normalizeTrackList(parsed.suggestedTracks),
            ...(matchingKnownRole?.tracks || []),
            ...fallback.suggestedTracks,
        ]);
        const matchedPhrases = unique(normalizeStringArray(parsed.matchedPhrases)).slice(0, 6);
        const alternatives = normalizeAlternatives(parsed.alternatives, fallback.alternatives);

        return {
            roleId,
            canonicalRole,
            roleFamily,
            confidence: Number(confidence.toFixed(3)),
            method: 'nvidia',
            suggestedTracks,
            matchedPhrases,
            alternatives,
        };
    } catch {
        return null;
    }
}

export function normalizeJobRole(input: RoleNormalizationInput): RoleNormalizationResult {
    const titleNorm = normalizeText(input.title || '');
    const requirements = normalizeStringArray(input.requirements);
    const contextText = [
        input.title || '',
        input.description || '',
        requirements.join(' '),
    ].join(' ');
    const contextNorm = normalizeText(contextText);
    const titleTokens = tokenize(input.title || '');
    const contextTokens = tokenize(contextText);
    const trackNorm = normalizeText(input.track || '');

    if (!titleNorm) {
        return fallbackRole(input);
    }

    const scored = ROLE_PROFILES.map((role) => {
        const scoredRole = scoreRole(role, { titleNorm, titleTokens, contextNorm, contextTokens, trackNorm });
        return {
            role,
            score: scoredRole.score,
            matchedPhrases: scoredRole.matchedPhrases,
            method: scoredRole.method,
        };
    }).sort((a, b) => b.score - a.score);

    const top = scored[0];
    if (!top || top.score < 0.33) {
        return fallbackRole(input);
    }

    const alternatives: RoleAlternative[] = scored
        .slice(0, 3)
        .map((entry) => ({
            roleId: entry.role.id,
            canonicalRole: entry.role.canonicalRole,
            roleFamily: entry.role.family,
            confidence: Number(entry.score.toFixed(3)),
        }));

    const selectedRole = ROLE_BY_ID.get(top.role.id) || top.role;
    const suggestedTracks = unique([
        ...selectedRole.tracks,
        ...top.role.tracks,
    ]);

    return {
        roleId: selectedRole.id,
        canonicalRole: selectedRole.canonicalRole,
        roleFamily: selectedRole.family,
        confidence: Number(top.score.toFixed(3)),
        method: top.method,
        suggestedTracks,
        matchedPhrases: top.matchedPhrases,
        alternatives,
    };
}

export async function normalizeJobRoleHybrid(
    input: RoleNormalizationInput,
    options: RoleNormalizationOptions = {}
): Promise<RoleNormalizationResult> {
    const local = normalizeJobRole(input);
    const minConfidence = typeof options.minConfidence === 'number' ? options.minConfidence : 0.68;

    if (local.method !== 'fallback' && local.confidence >= minConfidence) {
        return local;
    }

    const remote = await normalizeJobRoleWithNvidia(input, local);
    if (!remote) {
        return local;
    }

    return remote.confidence >= local.confidence ? remote : local;
}
