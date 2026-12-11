import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseCVText } from '@/lib/cv-parser';
import { canonicalizeSkills } from '@/lib/skill-ontology';

// ── Layer 1 Engines ──
import { detectCvSections } from '@/lib/cv-parser/section-detector';
import { calculateYearsOfExperience } from '@/lib/cv-parser/date-parser';
import { extractAndCompareKeywords } from '@/lib/cv-parser/keyword-extractor';
import {
    createScoreModule,
    type CandidateProfileInput,
    type DeepPartial,
    type JobProfileInput,
    type ScoreModuleConfig,
    type ScorePreset,
    type ScoreResult,
} from 'matchhire-scoring-module';

type MaybeString = string | null | undefined;
export type ScreeningDecision = 'accept' | 'review' | 'reject';
export interface ScreeningThresholds {
    accept: number;
    review: number;
}

let cachedModule: ReturnType<typeof createScoreModule> | null = null;
let cachedPreset: ScorePreset | null = null;
let cachedOverridesKey: string | null = null;
let cachedScreeningThresholds: ScreeningThresholds | null = null;
let cachedScreeningThresholdsKey: string | null = null;
let cachedAliasPairs: Array<{ canonical: string; alias: string }> | null = null;
let cachedAliasPairsKey: string | null = null;

const DEFAULT_OVERRIDES_FILE = resolve(process.cwd(), 'module', 'examples', 'calibration-overrides.generated.json');
const DEFAULT_SCREENING_THRESHOLDS: ScreeningThresholds = { accept: 80, review: 62 };

function safeJsonParse(raw: string): unknown {
    try {
        return JSON.parse(raw) as unknown;
    } catch {
        return null;
    }
}

function toFiniteNumber(value: unknown): number | undefined {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
}

function getCalibrationCandidateFiles(): string[] {
    return [
        process.env.SCORING_OVERRIDES_PATH ? String(process.env.SCORING_OVERRIDES_PATH).trim() : '',
        DEFAULT_OVERRIDES_FILE,
    ]
        .filter(Boolean)
        .map((item) => resolve(item));
}

function loadCalibrationPayloads(): Array<Record<string, unknown>> {
    const payloads: Array<Record<string, unknown>> = [];
    for (const filePath of getCalibrationCandidateFiles()) {
        if (!existsSync(filePath)) continue;
        try {
            const parsed = safeJsonParse(readFileSync(filePath, 'utf-8'));
            if (parsed && typeof parsed === 'object') {
                payloads.push(parsed as Record<string, unknown>);
            }
        } catch (error) {
            if (process.env.NODE_ENV !== 'production') {
                console.warn('Failed to read calibration file:', filePath, error);
            }
        }
    }
    return payloads;
}

function normalizeOverrides(value: unknown): DeepPartial<ScoreModuleConfig> | undefined {
    if (!value || typeof value !== 'object') return undefined;
    const objectValue = value as Record<string, unknown>;

    if (objectValue.configOverrides && typeof objectValue.configOverrides === 'object') {
        return objectValue.configOverrides as DeepPartial<ScoreModuleConfig>;
    }

    if (objectValue.weights || objectValue.thresholds || objectValue.calibration) {
        return objectValue as DeepPartial<ScoreModuleConfig>;
    }

    return undefined;
}

function loadRuntimeScoringOverrides(): DeepPartial<ScoreModuleConfig> | undefined {
    for (const payload of loadCalibrationPayloads()) {
        const overrides = normalizeOverrides(payload);
        if (overrides) return overrides;
    }

    return undefined;
}

function normalizeScreeningThresholds(
    acceptValue: unknown,
    reviewValue: unknown,
): ScreeningThresholds | undefined {
    const accept = toFiniteNumber(acceptValue);
    const review = toFiniteNumber(reviewValue);
    if (accept === undefined || review === undefined) return undefined;

    const normalizedAccept = Math.max(1, Math.min(100, Math.round(accept)));
    const normalizedReview = Math.max(0, Math.min(99, Math.round(review)));
    if (normalizedReview >= normalizedAccept) return undefined;
    return { accept: normalizedAccept, review: normalizedReview };
}

function extractScreeningThresholdsFromPayload(payload: Record<string, unknown>): ScreeningThresholds | undefined {
    const candidates: unknown[] = [
        payload.recommendedThresholds,
        payload.screeningThresholds,
        payload.thresholds,
        payload,
    ];

    for (const candidate of candidates) {
        if (!candidate || typeof candidate !== 'object') continue;
        const objectCandidate = candidate as Record<string, unknown>;
        const byAcceptReview = normalizeScreeningThresholds(
            objectCandidate.accept,
            objectCandidate.review,
        );
        if (byAcceptReview) return byAcceptReview;

        const byAcceptThreshold = normalizeScreeningThresholds(
            objectCandidate.acceptThreshold,
            objectCandidate.reviewThreshold,
        );
        if (byAcceptThreshold) return byAcceptThreshold;
    }

    return undefined;
}

function loadRuntimeScreeningThresholds(): ScreeningThresholds {
    const fromEnv = normalizeScreeningThresholds(
        process.env.SCORING_ACCEPT_THRESHOLD,
        process.env.SCORING_REVIEW_THRESHOLD,
    );

    let fromFile: ScreeningThresholds | undefined;
    for (const payload of loadCalibrationPayloads()) {
        const candidate = extractScreeningThresholdsFromPayload(payload);
        if (candidate) {
            fromFile = candidate;
            break;
        }
    }

    const resolved = fromEnv || fromFile || DEFAULT_SCREENING_THRESHOLDS;
    const key = JSON.stringify(resolved);

    if (!cachedScreeningThresholds || cachedScreeningThresholdsKey !== key) {
        cachedScreeningThresholds = resolved;
        cachedScreeningThresholdsKey = key;
    }

    return cachedScreeningThresholds;
}

function normalizeText(value: MaybeString): string {
    return String(value || '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s+#./_-]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function unique(values: string[]): string[] {
    return Array.from(new Set(values.map((value) => String(value || '').trim()).filter(Boolean)));
}

function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsWholePhrase(haystack: string, phrase: string): boolean {
    const normalizedHaystack = normalizeText(haystack);
    const normalizedPhrase = normalizeText(phrase);
    if (!normalizedHaystack || !normalizedPhrase) return false;

    const pattern = new RegExp(`(^|\\s)${escapeRegex(normalizedPhrase).replace(/\\\s+/g, '\\s+')}($|\\s)`, 'i');
    return pattern.test(` ${normalizedHaystack} `);
}

const EXTRA_SKILL_PATTERNS: Array<{ canonical: string; patterns: string[] }> = [
    { canonical: 'business intelligence', patterns: ['business intelligence', 'bi analyst', 'bi developer', 'bi engineer'] },
    { canonical: 'power bi', patterns: ['power bi', 'powerbi', 'dax', 'power query'] },
    { canonical: 'tableau', patterns: ['tableau', 'tableau desktop', 'tableau prep'] },
    { canonical: 'sql', patterns: ['sql', 't-sql', 'postgresql', 'mysql', 'sql server'] },
    { canonical: 'python', patterns: ['python', 'pandas', 'numpy', 'jupyter'] },
    { canonical: 'data visualization', patterns: ['data visualization', 'dashboard', 'dashboards', 'reporting dashboard', 'kpi reporting'] },
    { canonical: 'data analysis', patterns: ['data analysis', 'data analytics', 'analytics', 'insights generation'] },
    { canonical: 'data modeling', patterns: ['data modeling', 'data modelling', 'dimensional modeling', 'dimensional modelling', 'star schema', 'snowflake schema'] },
    { canonical: 'etl', patterns: ['etl', 'elt', 'data pipeline', 'data pipelines', 'pipeline orchestration'] },
    { canonical: 'excel', patterns: ['excel', 'microsoft excel', 'spreadsheets'] },
    { canonical: 'a/b testing', patterns: ['a/b testing', 'ab testing', 'experimentation'] },
    { canonical: 'statistics', patterns: ['statistics', 'statistical analysis', 'probability'] },
    { canonical: 'microsoft office', patterns: ['microsoft office', 'ms office', 'word excel', 'excel word'] },
    { canonical: 'data entry', patterns: ['data entry', 'data input', 'record entry'] },
    { canonical: 'typing', patterns: ['typing speed', 'typing', 'wpm'] },
    { canonical: 'administration', patterns: ['administrative', 'administration', 'office administration'] },
    { canonical: 'communication', patterns: ['communication', 'stakeholder communication', 'presentation skills'] },
    { canonical: 'apache spark', patterns: ['apache spark', 'spark'] },
    { canonical: 'hadoop', patterns: ['hadoop'] },
    { canonical: 'kafka', patterns: ['apache kafka', 'kafka'] },
    { canonical: 'flink', patterns: ['apache flink', 'flink'] },
    { canonical: 'databricks', patterns: ['databricks'] },
    { canonical: 'redshift', patterns: ['redshift', 'amazon redshift'] },
    { canonical: 'synapse', patterns: ['synapse', 'azure synapse'] },
    { canonical: 'airflow', patterns: ['airflow', 'apache airflow'] },
    { canonical: 'jenkins', patterns: ['jenkins'] },
    { canonical: 'docker', patterns: ['docker'] },
    { canonical: 'kubernetes', patterns: ['kubernetes', 'k8s'] },
    { canonical: 'nosql', patterns: ['nosql', 'mongodb', 'cassandra'] },
    { canonical: 'ci/cd', patterns: ['ci/cd', 'ci cd', 'continuous integration', 'continuous delivery'] },
    { canonical: 'data governance', patterns: ['data governance', 'governance framework', 'governance'] },
    { canonical: 'gdpr', patterns: ['gdpr'] },
    { canonical: 'hipaa', patterns: ['hipaa'] },
];

type SemanticSkillRule = {
    canonical: string;
    phrases?: string[];
    allTokens?: string[];
    anyTokens?: string[];
    minAnyTokens?: number;
};

const SEMANTIC_SKILL_RULES: SemanticSkillRule[] = [
    {
        canonical: 'sql',
        phrases: ['query optimization', 'database querying'],
        anyTokens: ['sql', 'query', 'queries', 'joins', 'relational', 'database'],
        minAnyTokens: 3,
    },
    {
        canonical: 'business intelligence',
        phrases: ['business intelligence', 'decision support'],
        anyTokens: ['business', 'intelligence', 'reporting', 'kpi', 'dashboards'],
        minAnyTokens: 3,
    },
    {
        canonical: 'data visualization',
        phrases: ['interactive dashboard', 'executive dashboard'],
        anyTokens: ['dashboard', 'dashboards', 'visualization', 'visualisation', 'reporting', 'kpi'],
        minAnyTokens: 2,
    },
    {
        canonical: 'etl',
        phrases: ['extract transform load', 'data pipeline orchestration'],
        anyTokens: ['extract', 'transform', 'load', 'pipeline', 'pipelines', 'orchestration', 'workflow'],
        minAnyTokens: 3,
    },
    {
        canonical: 'data modeling',
        phrases: ['dimensional model', 'star schema', 'snowflake schema'],
        anyTokens: ['modeling', 'modelling', 'schema', 'dimensional', 'fact', 'dimension'],
        minAnyTokens: 2,
    },
    {
        canonical: 'ci/cd',
        phrases: ['continuous integration', 'continuous delivery', 'continuous deployment', 'build pipeline'],
        anyTokens: ['continuous', 'integration', 'delivery', 'deployment', 'pipeline', 'automation'],
        minAnyTokens: 3,
    },
    {
        canonical: 'nosql',
        phrases: ['non relational database', 'document database', 'key value store'],
        anyTokens: ['nosql', 'document', 'key', 'value', 'columnar', 'cassandra', 'mongodb'],
        minAnyTokens: 2,
    },
    {
        canonical: 'data governance',
        phrases: ['data governance framework', 'data stewardship'],
        anyTokens: ['governance', 'stewardship', 'compliance', 'policy', 'lineage', 'quality'],
        minAnyTokens: 2,
    },
    {
        canonical: 'communication',
        phrases: ['stakeholder communication', 'cross functional communication'],
        anyTokens: ['communication', 'stakeholder', 'presentation', 'documentation'],
        minAnyTokens: 2,
    },
    {
        canonical: 'leadership',
        phrases: ['team leadership', 'people management', 'managed team'],
        anyTokens: ['leadership', 'lead', 'led', 'managed', 'manager', 'mentored', 'coached', 'team'],
        minAnyTokens: 2,
    },
    {
        canonical: 'english',
        phrases: ['fluent english', 'advanced english', 'english communication', 'c1', 'c2'],
        anyTokens: ['english', 'fluency', 'fluent', 'documentation', 'stakeholder'],
        minAnyTokens: 2,
    },
];

function normalizeCanonicalSkill(value: string): string {
    return normalizeText(canonicalizeSkills([value])[0] || value).replace(/_/g, ' ').trim();
}

function collectCanonicalSkillAliases(config: ScoreModuleConfig): Array<{ canonical: string; alias: string }> {
    const cacheKey = JSON.stringify({
        aliases: config.skillAliases || {},
        families: config.skillFamilies || {},
    });

    if (cachedAliasPairs && cachedAliasPairsKey === cacheKey) {
        return cachedAliasPairs;
    }

    const aliasPairs: Array<{ canonical: string; alias: string }> = [];

    for (const [canonical, aliases] of Object.entries(config.skillAliases || {})) {
        const normalizedCanonical = normalizeCanonicalSkill(canonical);
        if (normalizedCanonical) {
            aliasPairs.push({ canonical: normalizedCanonical, alias: normalizedCanonical });
        }

        for (const alias of aliases || []) {
            const normalizedAlias = normalizeText(alias);
            if (!normalizedAlias) continue;
            aliasPairs.push({ canonical: normalizedCanonical || normalizedAlias, alias: normalizedAlias });
        }
    }

    for (const skills of Object.values(config.skillFamilies || {})) {
        for (const skill of skills || []) {
            const normalized = normalizeCanonicalSkill(skill);
            if (!normalized) continue;
            aliasPairs.push({ canonical: normalized, alias: normalized });
        }
    }

    for (const item of EXTRA_SKILL_PATTERNS) {
        const canonical = normalizeCanonicalSkill(item.canonical);
        if (!canonical) continue;
        for (const alias of item.patterns) {
            const normalizedAlias = normalizeText(alias);
            if (!normalizedAlias) continue;
            aliasPairs.push({ canonical, alias: normalizedAlias });
        }
    }

    cachedAliasPairs = aliasPairs;
    cachedAliasPairsKey = cacheKey;
    return aliasPairs;
}

function normalizeToken(value: string): string {
    let token = normalizeText(value);
    if (!token) return '';

    if (token.endsWith('ies') && token.length > 4) {
        token = `${token.slice(0, -3)}y`;
    } else if (token.endsWith('ing') && token.length > 5) {
        token = token.slice(0, -3);
    } else if (token.endsWith('ed') && token.length > 4) {
        token = token.slice(0, -2);
    } else if (token.endsWith('es') && token.length > 4) {
        token = token.slice(0, -2);
    } else if (token.endsWith('s') && token.length > 3) {
        token = token.slice(0, -1);
    }

    return token;
}

function tokenizeToSet(text: string): Set<string> {
    const tokens = normalizeText(text)
        .split(/\s+/)
        .map((token) => normalizeToken(token))
        .filter(Boolean);

    return new Set(tokens);
}

function includesAllTokens(tokens: Set<string>, required: string[]): boolean {
    if (required.length === 0) return true;
    return required.every((token) => tokens.has(normalizeToken(token)));
}

function countMatchedTokens(tokens: Set<string>, candidates: string[]): number {
    let count = 0;
    for (const token of candidates) {
        if (tokens.has(normalizeToken(token))) count += 1;
    }
    return count;
}

function inferSemanticSkills(text: string): string[] {
    const normalized = normalizeText(text);
    if (!normalized) return [];

    const tokens = tokenizeToSet(normalized);
    const inferred = new Set<string>();

    for (const rule of SEMANTIC_SKILL_RULES) {
        const canonical = normalizeCanonicalSkill(rule.canonical);
        if (!canonical) continue;

        const phraseMatch = (rule.phrases || []).some((phrase) => containsWholePhrase(normalized, phrase));
        const allOk = includesAllTokens(tokens, rule.allTokens || []);
        const anyMatches = countMatchedTokens(tokens, rule.anyTokens || []);
        const minAny = Math.max(1, rule.minAnyTokens || 1);
        const tokenMatch = allOk && ((rule.anyTokens || []).length === 0 || anyMatches >= minAny);

        if (phraseMatch || tokenMatch) {
            inferred.add(canonical);
        }
    }

    return Array.from(inferred);
}

function normalizeRequirements(value: unknown): string[] {
    if (Array.isArray(value)) {
        return unique(value.map((entry) => String(entry || '').trim()));
    }
    if (typeof value === 'string') {
        return unique(
            value
                .split(/[,;\n]/)
                .map((entry) => entry.trim())
                .filter(Boolean),
        );
    }
    return [];
}

function extractRoleTitleFromText(text: string): string {
    const clean = String(text || '').trim();
    if (!clean) return 'General Role';

    const roleLinePattern = /(?:^|\n)\s*(?:role|job title|position)\s*:\s*([^\n]{3,120})/i;
    const roleLineMatch = clean.match(roleLinePattern);
    if (roleLineMatch?.[1]) return roleLineMatch[1].trim();

    const hiringPattern = /(?:we\s+are\s+hiring|hiring|looking\s+for)\s+(?:a|an)?\s*([a-zA-Z0-9\s\-&/]{3,80})/i;
    const hiringMatch = clean.match(hiringPattern);
    if (hiringMatch?.[1]) return hiringMatch[1].trim();

    const focusPattern = /focus\s+area\s*:\s*([^\n.]{3,80})/i;
    const focusMatch = clean.match(focusPattern);
    if (focusMatch?.[1]) return focusMatch[1].trim();

    const firstLine = clean.split(/\r?\n/).map((line) => line.trim()).find(Boolean) || '';
    if (firstLine.length > 2 && firstLine.length <= 80) return firstLine;
    return 'General Role';
}

function extractExperienceMonthsFromText(text: string): number | undefined {
    const value = String(text || '');
    const yearsPattern = /(\d{1,2})\+?\s*(?:years|year|yrs|yr|سن(?:ة|وات))/gi;
    const monthsPattern = /(\d{1,3})\s*(?:months|month|mos|mo|شهر)/gi;

    let maxYears = 0;
    let maxMonths = 0;
    let match: RegExpExecArray | null;

    while ((match = yearsPattern.exec(value)) !== null) {
        maxYears = Math.max(maxYears, Number(match[1] || 0));
    }
    while ((match = monthsPattern.exec(value)) !== null) {
        maxMonths = Math.max(maxMonths, Number(match[1] || 0));
    }

    const monthsFromYears = maxYears * 12;
    const total = Math.max(monthsFromYears, maxMonths);
    return total > 0 ? total : undefined;
}

export function getScoringModule(preset: ScorePreset = 'growth') {
    const runtimeOverrides = loadRuntimeScoringOverrides();
    const overridesKey = JSON.stringify(runtimeOverrides || {});

    if (!cachedModule || cachedPreset !== preset || cachedOverridesKey !== overridesKey) {
        cachedModule = createScoreModule(preset, runtimeOverrides);
        cachedPreset = preset;
        cachedOverridesKey = overridesKey;
    }

    return cachedModule;
}

export function resetScoringRuntimeCache() {
    cachedModule = null;
    cachedPreset = null;
    cachedOverridesKey = null;
    cachedScreeningThresholds = null;
    cachedScreeningThresholdsKey = null;
    cachedAliasPairs = null;
    cachedAliasPairsKey = null;
}

export function getScreeningThresholds(): ScreeningThresholds {
    return loadRuntimeScreeningThresholds();
}

export function getScreeningRecommendation(score: number): ScreeningDecision {
    const thresholds = getScreeningThresholds();
    const safeScore = Number.isFinite(score) ? Number(score) : 0;

    if (safeScore >= thresholds.accept) return 'accept';
    if (safeScore >= thresholds.review) return 'review';
    return 'reject';
}

export function extractSkillsFromText(text: string): string[] {
    const scorer = getScoringModule();
    const config = scorer.getConfig();
    const normalized = normalizeText(text);
    if (!normalized) return [];

    const aliasPairs = collectCanonicalSkillAliases(config);
    const matches = new Set<string>();

    for (const { canonical, alias } of aliasPairs) {
        if (!canonical || !alias) continue;
        if (containsWholePhrase(normalized, alias)) {
            matches.add(canonical);
        }
    }

    for (const item of EXTRA_SKILL_PATTERNS) {
        const canonical = normalizeCanonicalSkill(item.canonical);
        if (!canonical) continue;
        for (const pattern of item.patterns) {
            if (containsWholePhrase(normalized, pattern)) {
                matches.add(canonical);
                break;
            }
        }
    }

    for (const inferred of inferSemanticSkills(normalized)) {
        matches.add(inferred);
    }

    return canonicalizeSkills(unique(Array.from(matches))).slice(0, 60);
}

export function buildCandidateProfileFromCv(args: {
    cvText: string;
    fullName?: string;
    roleTitle?: string;
    headline?: string;
    skills?: string[];
    experience?: string[] | string;
    educationLevel?: CandidateProfileInput['educationLevel'];
    certifications?: string[];
    profileCompleteness?: number;
    location?: string;
    lastUpdatedAt?: string;
}): CandidateProfileInput {
    const parsed = parseCVText(args.cvText || '');
    const experienceLines = Array.isArray(args.experience)
        ? args.experience
        : typeof args.experience === 'string'
            ? args.experience.split(/\r?\n/).filter(Boolean)
            : parsed.experience || [];

    const projectLines = parsed.projects || [];
    const certLines = unique([...(args.certifications || []), ...(parsed.certifications || [])]);

    // ── Layer 1: Enhanced extraction using Section Detector + Date Parser ──
    const sections = detectCvSections(args.cvText || '');
    const l1YearsOfExperience = calculateYearsOfExperience(sections.experience);
    const l1ExperienceMonths = l1YearsOfExperience > 0 ? Math.round(l1YearsOfExperience * 12) : undefined;

    const extractedContextSkills = unique([
        ...extractSkillsFromText(args.cvText || ''),
        ...extractSkillsFromText(experienceLines.join('\n')),
        ...extractSkillsFromText(projectLines.join('\n')),
        ...extractSkillsFromText(certLines.join('\n')),
    ]);

    const sourceSkills = canonicalizeSkills(unique([
        ...(args.skills || []),
        ...(parsed.skills || []),
        ...extractedContextSkills,
    ])).slice(0, 40);

    // Prefer Layer 1 math-based experience over regex heuristic
    const inferredExperienceMonths =
        l1ExperienceMonths
        || extractExperienceMonthsFromText(args.cvText)
        || extractExperienceMonthsFromText(experienceLines.join('\n'))
        || undefined;

    return {
        roleTitle: args.roleTitle || args.headline || parsed.summary || '',
        headline: args.headline || parsed.summary || '',
        summary: sections.summary || parsed.summary || '',
        skills: sourceSkills,
        totalExperienceMonths: inferredExperienceMonths,
        relevantExperienceMonths: inferredExperienceMonths,
        experiences: experienceLines.slice(0, 8).map((entry) => ({
            title: entry,
            achievements: /(\d+%|\b\d+\+\b|\$\s?\d+)/.test(entry) ? [entry] : [],
        })),
        projects: projectLines.slice(0, 6).map((project) => ({
            name: project,
            hasQuantifiedImpact: /(\d+%|\b\d+\+\b|\$\s?\d+)/.test(project),
        })),
        certifications: certLines.slice(0, 12),
        educationLevel: args.educationLevel || (parsed.education?.length ? 'bachelor' : 'none'),
        profileCompleteness: args.profileCompleteness,
        location: args.location,
        lastUpdatedAt: args.lastUpdatedAt,
    };
}

function extractRequirementLines(description: string): string[] {
    const lines = String(description || '')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

    const extracted: string[] = [];
    let inRequirementsBlock = false;

    for (const line of lines) {
        const normalizedLine = normalizeText(line);
        if (!normalizedLine) continue;

        if (/^(requirements?|qualifications?|skills?|must have|responsibilities?)\s*:?$/.test(normalizedLine)) {
            inRequirementsBlock = true;
            continue;
        }

        if (/^(experience|employment|location|salary|benefits|about|role|company)\s*:/.test(normalizedLine)) {
            inRequirementsBlock = false;
        }

        const isBullet = /^[-*•]\s+/.test(line) || /^\d+[\).\-]\s+/.test(line);
        if (!inRequirementsBlock && !isBullet) continue;

        const cleaned = line
            .replace(/^[-*•]\s+/, '')
            .replace(/^\d+[\).\-]\s+/, '')
            .trim();

        if (cleaned.length >= 3) {
            extracted.push(cleaned);
        }
    }

    return unique(extracted).slice(0, 40);
}

export function buildJobProfile(args: {
    title?: string;
    description?: string;
    requirements?: string[] | string;
    skillExtractionMode?: 'hybrid' | 'requirements_first' | 'requirements_only';
    location?: string;
    employmentType?: JobProfileInput['employmentType'];
    workMode?: JobProfileInput['workMode'];
}): JobProfileInput {
    const description = String(args.description || '').trim();
    const title = String(args.title || '').trim() || extractRoleTitleFromText(description);
    const extractionMode = args.skillExtractionMode || 'hybrid';
    const requirements = unique([
        ...normalizeRequirements(args.requirements),
        ...extractRequirementLines(description),
    ]);

    const titleSkills = extractSkillsFromText(title);
    const requirementsSkills = extractSkillsFromText(requirements.join('\n'));
    const descriptionSkills = extractSkillsFromText(description);

    let requiredSkills = unique([
        ...titleSkills,
        ...requirementsSkills,
    ]);

    if (extractionMode === 'hybrid') {
        requiredSkills = unique([...requiredSkills, ...descriptionSkills]);
    } else if (extractionMode === 'requirements_first') {
        if (requiredSkills.length < 2) {
            requiredSkills = unique([...requiredSkills, ...descriptionSkills]);
        }
    }

    requiredSkills = canonicalizeSkills(requiredSkills).slice(0, 30);
    const requiredSet = new Set(requiredSkills.map((skill) => skill.toLowerCase()));
    const optionalSkills = extractionMode === 'requirements_only'
        ? []
        : canonicalizeSkills(descriptionSkills.filter((skill) => !requiredSet.has(skill.toLowerCase()))).slice(0, 15);

    return {
        title: title || 'General Role',
        description,
        requiredSkills,
        optionalSkills,
        minExperienceMonths: extractExperienceMonthsFromText(description),
        employmentType: args.employmentType || 'unknown',
        workMode: args.workMode || 'unknown',
        location: args.location,
    };
}

export function summarizeScoring(result: ScoreResult): string {
    const top = [...result.components]
        .sort((left, right) => right.weightedScore - left.weightedScore)
        .slice(0, 3)
        .map((component) => `${component.label}: ${Math.round(component.score)}%`)
        .join(' | ');

    const warnings = result.warnings.length > 0
        ? `Warnings: ${result.warnings.slice(0, 2).join(' ')}`
        : 'No major warnings.';

    return `${top}. ${warnings}`;
}
