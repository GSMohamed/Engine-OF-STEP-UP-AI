export type MarketLevel = 'very_weak' | 'below_average' | 'average' | 'above_average' | 'strong';

export interface RoleMarketProfile {
    minAnnualEgp: number;
    maxAnnualEgp: number;
    demandScore: number;
}

import egyptSalariesData from '../data/egypt_salaries.json';

const egyptSalaries = egyptSalariesData as Record<string, { min: number, max: number, currency: string }>;

export interface LocalBenchmarkInput {
    role: string;
    canonicalRole?: string;
    roleFamily?: string;
    roleConfidence?: number;
    location?: string;
    skills: string[];
    experienceMonths?: number;
}

export interface LocalBenchmarkResult {
    level: MarketLevel;
    overallScore: number;
    confidence: number;
    skillScore: number;
    experienceScore: number;
    demandScore: number;
    matchedSkills: string[];
    missingSkills: string[];
    salaryRangeMonthlyEgp: { min: number; max: number };
    salaryRangeAnnualEgp: { min: number; max: number };
    marketValueEgp: number;
    rationale: string[];
    roleUsed: string;
    roleFamilyUsed: string;
}

export interface ExternalMarketSignal {
    source: 'none' | 'serpapi' | 'serpapi_nvidia' | 'apify_wuzzuf' | 'bls' | 'adzuna' | 'hybrid_market_data' | 'hybrid_market_data_nvidia';
    confidence: number;
    salaryMonthlySamplesEgp: number[];
    demandSignal?: number;
    notes: string[];
}

export interface BlendedBenchmarkResult extends LocalBenchmarkResult {
    blendWeight: number;
    source: ExternalMarketSignal['source'];
    externalNotes: string[];
}

const ROLE_PROFILES: Record<string, RoleMarketProfile> = {
    data_analyst: { minAnnualEgp: 70000, maxAnnualEgp: 110000, demandScore: 95 },
    business_intelligence_engineer: { minAnnualEgp: 85000, maxAnnualEgp: 130000, demandScore: 84 },
    data_scientist: { minAnnualEgp: 100000, maxAnnualEgp: 160000, demandScore: 95 },
    ai_engineer: { minAnnualEgp: 130000, maxAnnualEgp: 190000, demandScore: 95 },
    machine_learning_engineer: { minAnnualEgp: 120000, maxAnnualEgp: 180000, demandScore: 95 },
    frontend_engineer: { minAnnualEgp: 80000, maxAnnualEgp: 140000, demandScore: 92 },
    backend_engineer: { minAnnualEgp: 90000, maxAnnualEgp: 155000, demandScore: 95 },
    full_stack_engineer: { minAnnualEgp: 95000, maxAnnualEgp: 165000, demandScore: 95 },
    mobile_engineer: { minAnnualEgp: 90000, maxAnnualEgp: 155000, demandScore: 95 },
    qa_engineer: { minAnnualEgp: 70000, maxAnnualEgp: 120000, demandScore: 94 },
    devops_engineer: { minAnnualEgp: 110000, maxAnnualEgp: 170000, demandScore: 95 },
    product_manager: { minAnnualEgp: 100000, maxAnnualEgp: 160000, demandScore: 95 },
    ui_ux_designer: { minAnnualEgp: 75000, maxAnnualEgp: 130000, demandScore: 95 },
    technical_recruiter: { minAnnualEgp: 65000, maxAnnualEgp: 110000, demandScore: 94 },
    hr_operations_specialist: { minAnnualEgp: 60000, maxAnnualEgp: 95000, demandScore: 95 },
    sales_development_representative: { minAnnualEgp: 55000, maxAnnualEgp: 85000, demandScore: 93 },
    financial_analyst: { minAnnualEgp: 70000, maxAnnualEgp: 115000, demandScore: 95 },
};

const FAMILY_BASELINES: Record<string, RoleMarketProfile> = {
    data: { minAnnualEgp: 65000, maxAnnualEgp: 145000, demandScore: 80 },
    'data & ai': { minAnnualEgp: 85000, maxAnnualEgp: 205000, demandScore: 88 },
    engineering: { minAnnualEgp: 70000, maxAnnualEgp: 165000, demandScore: 79 },
    product: { minAnnualEgp: 90000, maxAnnualEgp: 190000, demandScore: 82 },
    design: { minAnnualEgp: 60000, maxAnnualEgp: 128000, demandScore: 70 },
    hr: { minAnnualEgp: 48000, maxAnnualEgp: 115000, demandScore: 68 },
    finance: { minAnnualEgp: 65000, maxAnnualEgp: 145000, demandScore: 74 },
    sales: { minAnnualEgp: 45000, maxAnnualEgp: 100000, demandScore: 68 },
    general: { minAnnualEgp: 50000, maxAnnualEgp: 120000, demandScore: 65 },
};

const ROLE_SKILL_MAP: Record<string, string[]> = {
    data_analyst: ['sql', 'power bi', 'tableau', 'excel', 'statistics', 'data visualization', 'dashboard'],
    business_intelligence_engineer: ['sql', 'etl', 'data modeling', 'power bi', 'tableau', 'looker', 'dbt'],
    data_scientist: ['python', 'statistics', 'machine learning', 'data analysis', 'feature engineering', 'experimentation'],
    ai_engineer: ['python', 'large language model', 'generative ai', 'rag', 'prompt engineering', 'model serving'],
    machine_learning_engineer: ['python', 'machine learning', 'pytorch', 'tensorflow', 'mlops', 'feature engineering'],
    frontend_engineer: ['javascript', 'typescript', 'react', 'next.js', 'css', 'ui'],
    backend_engineer: ['node.js', 'api', 'database', 'sql', 'microservices', 'system design'],
    full_stack_engineer: ['javascript', 'typescript', 'react', 'node.js', 'api', 'database'],
    mobile_engineer: ['react native', 'flutter', 'ios', 'android', 'kotlin', 'swift'],
    qa_engineer: ['testing', 'automation', 'playwright', 'selenium', 'api testing', 'qa'],
    devops_engineer: ['docker', 'kubernetes', 'terraform', 'aws', 'ci/cd', 'observability'],
    product_manager: ['roadmap', 'stakeholder management', 'product strategy', 'analytics', 'prioritization'],
    ui_ux_designer: ['figma', 'wireframing', 'prototyping', 'usability', 'design system', 'user research'],
    technical_recruiter: ['sourcing', 'screening', 'interviewing', 'ats', 'stakeholder management'],
    hr_operations_specialist: ['hr operations', 'documentation', 'compliance', 'employee records', 'policies'],
    sales_development_representative: ['prospecting', 'lead generation', 'outreach', 'crm', 'pipeline'],
    financial_analyst: ['financial modeling', 'forecasting', 'budgeting', 'excel', 'analysis'],
};

const FAMILY_SKILL_HINTS: Record<string, string[]> = {
    data: ['sql', 'analytics', 'dashboard', 'data modeling', 'statistics'],
    'data & ai': ['python', 'machine learning', 'large language model', 'data modeling', 'deployment'],
    engineering: ['api', 'database', 'testing', 'system design', 'deployment'],
    product: ['roadmap', 'stakeholders', 'metrics', 'prioritization', 'communication'],
    design: ['figma', 'prototype', 'usability', 'research'],
    hr: ['sourcing', 'screening', 'interviewing', 'operations'],
    finance: ['financial analysis', 'forecasting', 'budgeting', 'excel'],
    sales: ['prospecting', 'crm', 'pipeline', 'outreach'],
    general: ['communication', 'problem solving', 'ownership'],
};

const LOCATION_MULTIPLIERS: Array<{ keywords: string[]; factor: number }> = [
    // ── Western & Asia-Pacific ──
    { keywords: ['united states', 'usa', 'us', 'new york', 'san francisco', 'seattle', 'austin'], factor: 1 },
    { keywords: ['canada', 'toronto', 'vancouver'], factor: 0.34 },
    { keywords: ['uk', 'united kingdom', 'london'], factor: 0.46 },
    { keywords: ['germany', 'france', 'netherlands', 'sweden', 'europe'], factor: 0.22 },
    { keywords: ['india', 'pakistan', 'bangladesh'], factor: 0.13 },
    { keywords: ['singapore'], factor: 0.18 },
    { keywords: ['australia', 'sydney', 'melbourne'], factor: 0.27 },
    { keywords: ['brazil', 'sao paulo'], factor: 0.26 },
    { keywords: ['remote'], factor: 1.0 },

    // ── Egypt (governorate-level) ──
    { keywords: ['cairo', 'القاهرة'], factor: 0.15 },
    { keywords: ['giza', 'الجيزة'], factor: 0.14 },
    { keywords: ['alexandria', 'الاسكندرية', 'اسكندرية'], factor: 0.13 },
    { keywords: ['mansoura', 'المنصورة'], factor: 0.11 },
    { keywords: ['tanta', 'طنطا'], factor: 0.11 },
    { keywords: ['assiut', 'أسيوط', 'asyut'], factor: 0.07 },
    { keywords: ['luxor', 'الأقصر'], factor: 0.07 },
    { keywords: ['aswan', 'أسوان'], factor: 0.07 },
    { keywords: ['port said', 'بورسعيد'], factor: 0.10 },
    { keywords: ['suez', 'السويس'], factor: 0.10 },
    { keywords: ['ismailia', 'الاسماعيلية'], factor: 0.10 },
    { keywords: ['zagazig', 'الزقازيق', 'sharqia', 'الشرقية'], factor: 0.07 },
    { keywords: ['fayoum', 'الفيوم'], factor: 0.07 },
    { keywords: ['beni suef', 'بنى سويف'], factor: 0.07 },
    { keywords: ['minya', 'المنيا'], factor: 0.07 },
    { keywords: ['sohag', 'سوهاج'], factor: 0.07 },
    { keywords: ['qena', 'قنا'], factor: 0.07 },
    { keywords: ['damietta', 'دمياط'], factor: 0.10 },
    { keywords: ['kafr el sheikh', 'كفر الشيخ'], factor: 0.07 },
    { keywords: ['beheira', 'البحيرة'], factor: 0.07 },
    { keywords: ['gharbia', 'الغربية'], factor: 0.08 },
    { keywords: ['menoufia', 'المنوفية'], factor: 0.07 },
    { keywords: ['new capital', 'العاصمة الادارية', 'new administrative capital'], factor: 0.15 },
    { keywords: ['6th october', 'السادس من اكتوبر', '6 october'], factor: 0.14 },
    { keywords: ['10th of ramadan', 'العاشر من رمضان'], factor: 0.09 },
    { keywords: ['egypt', 'مصر'], factor: 0.15 },

    // ── Saudi Arabia ──
    { keywords: ['riyadh', 'الرياض'], factor: 0.36 },
    { keywords: ['jeddah', 'جدة', 'jiddah'], factor: 0.33 },
    { keywords: ['dammam', 'الدمام', 'eastern province', 'المنطقة الشرقية', 'khobar', 'الخبر', 'dhahran', 'الظهران'], factor: 0.34 },
    { keywords: ['mecca', 'مكة', 'makkah'], factor: 0.31 },
    { keywords: ['medina', 'المدينة', 'madinah'], factor: 0.29 },
    { keywords: ['neom', 'نيوم'], factor: 0.41 },
    { keywords: ['saudi', 'saudi arabia', 'ksa', 'السعودية', 'المملكة العربية السعودية'], factor: 0.36 },

    // ── UAE ──
    { keywords: ['dubai', 'دبي'], factor: 0.42 },
    { keywords: ['abu dhabi', 'ابوظبي', 'أبوظبي'], factor: 0.40 },
    { keywords: ['sharjah', 'الشارقة'], factor: 0.34 },
    { keywords: ['ajman', 'عجمان'], factor: 0.30 },
    { keywords: ['ras al khaimah', 'رأس الخيمة'], factor: 0.30 },
    { keywords: ['uae', 'united arab emirates', 'الامارات', 'الإمارات'], factor: 0.40 },

    // ── Qatar ──
    { keywords: ['doha', 'الدوحة'], factor: 0.40 },
    { keywords: ['qatar', 'قطر'], factor: 0.40 },

    // ── Kuwait ──
    { keywords: ['kuwait', 'الكويت', 'kuwait city'], factor: 0.36 },

    // ── Bahrain ──
    { keywords: ['bahrain', 'البحرين', 'manama', 'المنامة'], factor: 0.32 },

    // ── Oman ──
    { keywords: ['oman', 'عمان', 'muscat', 'مسقط'], factor: 0.30 },

    // ── Jordan ──
    { keywords: ['amman', 'عمّان'], factor: 0.14 },
    { keywords: ['jordan', 'الاردن', 'الأردن'], factor: 0.13 },

    // ── Lebanon ──
    { keywords: ['beirut', 'بيروت'], factor: 0.12 },
    { keywords: ['lebanon', 'لبنان'], factor: 0.11 },

    // ── Morocco ──
    { keywords: ['casablanca', 'الدار البيضاء'], factor: 0.12 },
    { keywords: ['rabat', 'الرباط'], factor: 0.11 },
    { keywords: ['morocco', 'المغرب', 'marrakech', 'مراكش', 'tangier', 'طنجة'], factor: 0.10 },

    // ── Tunisia ──
    { keywords: ['tunis', 'تونس العاصمة'], factor: 0.10 },
    { keywords: ['tunisia', 'تونس'], factor: 0.09 },

    // ── Algeria ──
    { keywords: ['algiers', 'الجزائر العاصمة'], factor: 0.09 },
    { keywords: ['algeria', 'الجزائر'], factor: 0.08 },

    // ── Iraq ──
    { keywords: ['baghdad', 'بغداد'], factor: 0.10 },
    { keywords: ['iraq', 'العراق', 'erbil', 'أربيل', 'basra', 'البصرة'], factor: 0.09 },

    // ── Libya ──
    { keywords: ['tripoli', 'طرابلس'], factor: 0.12 },
    { keywords: ['libya', 'ليبيا'], factor: 0.11 },

    // ── Sudan ──
    { keywords: ['khartoum', 'الخرطوم'], factor: 0.06 },
    { keywords: ['sudan', 'السودان'], factor: 0.05 },

    // ── Yemen ──
    { keywords: ['yemen', 'اليمن', 'sanaa', 'صنعاء', 'aden', 'عدن'], factor: 0.04 },
];

const SKILL_ALIASES: Record<string, string> = {
    js: 'javascript',
    ts: 'typescript',
    node: 'node.js',
    nodejs: 'node.js',
    genai: 'generative ai',
    llm: 'large language model',
    llms: 'large language model',
    nlp: 'natural language processing',
    powerbi: 'power bi',
    tableaubi: 'tableau',
    ml: 'machine learning',
    ai: 'artificial intelligence',
};

function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}

function normalizeText(value: string): string {
    return String(value || '')
        .toLowerCase()
        .replace(/[^a-z0-9+#./\-\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function normalizeRoleKey(value: string): string {
    return normalizeText(value).replace(/\s+/g, '_');
}

function normalizeSkill(value: string): string {
    const token = normalizeText(value)
        .replace(/\bnodejs\b/g, 'node.js')
        .replace(/\bnextjs\b/g, 'next.js')
        .replace(/\bpowerbi\b/g, 'power bi')
        .replace(/\bllms?\b/g, 'large language model')
        .replace(/\bgen[\s-]?ai\b/g, 'generative ai')
        .replace(/\bml\b/g, 'machine learning');
    return SKILL_ALIASES[token] || token;
}

function unique(values: string[]): string[] {
    return Array.from(new Set(values.map((value) => String(value || '').trim()).filter(Boolean)));
}

function normalizeSkills(values: string[]): string[] {
    return unique(values.map((entry) => normalizeSkill(entry)).filter(Boolean));
}

function hasSkillMatch(expected: string, candidate: string): boolean {
    const left = normalizeSkill(expected);
    const right = normalizeSkill(candidate);
    if (!left || !right) return false;
    if (left === right) return true;
    if (left.includes(right) || right.includes(left)) return true;

    const leftTokens = new Set(left.split(' ').filter(Boolean));
    const rightTokens = new Set(right.split(' ').filter(Boolean));
    let overlap = 0;
    leftTokens.forEach((token) => {
        if (rightTokens.has(token)) overlap += 1;
    });
    return overlap >= Math.max(1, Math.min(leftTokens.size, rightTokens.size));
}

function resolveRoleProfile(role: string, family: string): RoleMarketProfile {
    const roleKey = normalizeRoleKey(role);
    const exact = ROLE_PROFILES[roleKey];
    if (exact) return exact;

    const looseKey = Object.keys(ROLE_PROFILES).find((key) => (
        key.includes(roleKey) || roleKey.includes(key)
    ));
    if (looseKey) return ROLE_PROFILES[looseKey];

    const familyKey = normalizeText(family || 'general');
    return FAMILY_BASELINES[familyKey] || FAMILY_BASELINES.general;
}

function resolveExpectedSkills(role: string, family: string): string[] {
    const roleKey = normalizeRoleKey(role);
    const fromRole = ROLE_SKILL_MAP[roleKey]
        || ROLE_SKILL_MAP[Object.keys(ROLE_SKILL_MAP).find((key) => key.includes(roleKey) || roleKey.includes(key)) || ''];
    if (fromRole && fromRole.length > 0) return fromRole;

    const familyKey = normalizeText(family || 'general');
    return FAMILY_SKILL_HINTS[familyKey] || FAMILY_SKILL_HINTS.general;
}

function inferLocationMultiplier(location?: string): number {
    const normalized = normalizeText(location || '');
    if (!normalized) return 1;

    for (const entry of LOCATION_MULTIPLIERS) {
        if (entry.keywords.some((keyword) => normalized.includes(normalizeText(keyword)))) {
            return entry.factor;
        }
    }
    return 1;
}

function scoreExperience(experienceMonths?: number): number {
    const months = clamp(Math.round(Number(experienceMonths || 0)), 0, 360);
    const years = months / 12;
    if (years >= 10) return 96;
    if (years >= 8) return 90;
    if (years >= 6) return 84;
    if (years >= 4) return 75;
    if (years >= 2) return 63;
    if (years >= 1) return 54;
    if (years >= 0.5) return 45;
    return 34;
}

function scoreSkills(candidateSkills: string[], expectedSkills: string[]) {
    const normalizedCandidate = normalizeSkills(candidateSkills);
    const normalizedExpected = normalizeSkills(expectedSkills);
    if (normalizedExpected.length === 0) {
        const score = clamp(42 + normalizedCandidate.length * 4, 35, 88);
        return {
            score,
            matched: normalizedCandidate.slice(0, 6),
            missing: [] as string[],
        };
    }

    const matched = normalizedExpected.filter((expected) => (
        normalizedCandidate.some((candidate) => hasSkillMatch(expected, candidate))
    ));
    const missing = normalizedExpected.filter((expected) => !matched.includes(expected));

    const coverage = matched.length / Math.max(normalizedExpected.length, 1);
    const breadth = clamp(normalizedCandidate.length / 12, 0, 1);
    const advancedTerms = ['machine learning', 'large language model', 'system design', 'kubernetes', 'mlops', 'analytics'];
    const advancedHits = normalizedCandidate.filter((skill) => advancedTerms.some((term) => hasSkillMatch(term, skill))).length;
    const advancedBonus = clamp(advancedHits / 4, 0, 1);

    const score = clamp(
        Math.round((coverage * 72) + (breadth * 18) + (advancedBonus * 10)),
        20,
        98,
    );

    return {
        score,
        matched: matched.slice(0, 8),
        missing: missing.slice(0, 8),
    };
}

function toLevel(score: number): MarketLevel {
    if (score >= 86) return 'strong';
    if (score >= 72) return 'above_average';
    if (score >= 56) return 'average';
    if (score >= 42) return 'below_average';
    return 'very_weak';
}

function levelLabel(level: MarketLevel): string {
    if (level === 'strong') return 'Strong';
    if (level === 'above_average') return 'Above Average';
    if (level === 'average') return 'Average';
    if (level === 'below_average') return 'Below Average';
    return 'Very Weak';
}

function roundEgp(value: number): number {
    return Math.round(value / 50) * 50;
}

export function computeLocalMarketBenchmark(input: LocalBenchmarkInput): LocalBenchmarkResult {
    const roleUsed = (input.canonicalRole || input.role || 'General Specialist').trim() || 'General Specialist';
    const roleFamilyUsed = (input.roleFamily || 'General').trim() || 'General';

    const roleProfile = resolveRoleProfile(roleUsed, roleFamilyUsed);
    const expectedSkills = resolveExpectedSkills(roleUsed, roleFamilyUsed);
    const skillResult = scoreSkills(input.skills || [], expectedSkills);
    const experienceScore = scoreExperience(input.experienceMonths);
    const demandScore = clamp(Math.round(roleProfile.demandScore), 30, 96);

    const overallScore = clamp(
        Math.round((skillResult.score * 0.5) + (experienceScore * 0.3) + (demandScore * 0.2)),
        0,
        100,
    );

    const locationFactor = 1.0; // Overridden to 1.0 since we use Egyptian localized data natively now.
    const seniorityFactor = 0.82 + (experienceScore / 100) * 0.48;
    const roleConfidenceBoost = clamp(Number(input.roleConfidence || 0), 0, 1) * 0.08;

    // Use egypt_salaries.json
    const titleLower = roleUsed.toLowerCase();
    let bestMatchKey = "Software Engineer"; 
    for (const key of Object.keys(egyptSalaries)) {
        if (titleLower.includes(key.toLowerCase())) {
            bestMatchKey = key;
            break;
        }
    }
    // Manual heuristcs
    if (bestMatchKey === "Software Engineer") {
        if (titleLower.includes('front')) bestMatchKey = "Frontend Developer";
        else if (titleLower.includes('back')) bestMatchKey = "Backend Developer";
        else if (titleLower.includes('data')) bestMatchKey = "Data Analyst";
        else if (titleLower.includes('ai') || titleLower.includes('machine learning')) bestMatchKey = "AI Engineer";
        else if (titleLower.includes('devops') || titleLower.includes('cloud')) bestMatchKey = "DevOps Engineer";
        else if (titleLower.includes('hr') || titleLower.includes('human')) bestMatchKey = "Human Resources";
        else if (titleLower.includes('sale') || titleLower.includes('market')) bestMatchKey = "Marketing Manager";
        else if (titleLower.includes('medic') || titleLower.includes('doctor')) bestMatchKey = "Doctor";
        else if (titleLower.includes('account') || titleLower.includes('financ')) bestMatchKey = "Accountant";
        else if (titleLower.includes('design') || titleLower.includes('ui')) bestMatchKey = "UI UX Designer";
    }

    const data = egyptSalaries[bestMatchKey] || egyptSalaries["Software Engineer"];

    const annualMin = Math.round(data.min * seniorityFactor * (0.92 + roleConfidenceBoost));
    const annualMax = Math.round(data.max * seniorityFactor * (1.02 + roleConfidenceBoost));
    
    const safeMin = annualMin;
    const safeMax = Math.max(safeMin + 6000, annualMax);
    const monthlyMin = roundEgp(safeMin / 12);
    const monthlyMax = roundEgp(safeMax / 12);
    const marketValueEgp = roundEgp(monthlyMin + ((monthlyMax - monthlyMin) * (overallScore / 100)));

    const confidence = clamp(
        Math.round(
            58
            + Math.min((input.skills || []).length * 2.1, 14)
            + (input.experienceMonths ? 8 : 0)
            + (clamp(Number(input.roleConfidence || 0), 0, 1) * 12)
        ),
        45,
        94,
    );

    const rationale: string[] = [];
    if (skillResult.matched.length > 0) {
        rationale.push(`Strong evidence in: ${skillResult.matched.slice(0, 4).join(', ')}.`);
    }
    if (skillResult.missing.length > 0) {
        rationale.push(`Market gap to close: ${skillResult.missing.slice(0, 4).join(', ')}.`);
    }
    rationale.push(`Demand for ${roleUsed} in the current market is ${demandScore >= 80 ? 'high' : demandScore >= 65 ? 'moderate' : 'limited'}.`);
    rationale.push(`Estimated market level: ${levelLabel(toLevel(overallScore))}.`);

    return {
        level: toLevel(overallScore),
        overallScore,
        confidence,
        skillScore: skillResult.score,
        experienceScore,
        demandScore,
        matchedSkills: skillResult.matched,
        missingSkills: skillResult.missing,
        salaryRangeMonthlyEgp: { min: monthlyMin, max: monthlyMax },
        salaryRangeAnnualEgp: { min: safeMin, max: safeMax },
        marketValueEgp,
        rationale: rationale.slice(0, 6),
        roleUsed,
        roleFamilyUsed,
    };
}

function median(values: number[]): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 0) {
        return (sorted[middle - 1] + sorted[middle]) / 2;
    }
    return sorted[middle];
}

export function blendWithExternalSignal(
    local: LocalBenchmarkResult,
    external: ExternalMarketSignal,
): BlendedBenchmarkResult {
    if (external.source === 'none' || external.confidence <= 0) {
        return {
            ...local,
            blendWeight: 0,
            source: 'none',
            externalNotes: [],
        };
    }

    const extSalaryMedian = median(external.salaryMonthlySamplesEgp.filter((value) => value > 0));
    const hasSalarySignal = extSalaryMedian > 0;
    const confidenceFactor = clamp(external.confidence, 0, 1);
    const blendWeight = clamp((hasSalarySignal ? 0.2 : 0.1) + (confidenceFactor * 0.28), 0.12, 0.42);

    const localMid = (local.salaryRangeMonthlyEgp.min + local.salaryRangeMonthlyEgp.max) / 2;
    const blendedMid = hasSalarySignal
        ? ((localMid * (1 - blendWeight)) + (extSalaryMedian * blendWeight))
        : localMid;

    const localSpread = Math.max(local.salaryRangeMonthlyEgp.max - local.salaryRangeMonthlyEgp.min, 450);
    const blendedSpread = hasSalarySignal
        ? Math.max(localSpread * (1 - (blendWeight * 0.35)), 380)
        : localSpread;

    const monthlyMin = roundEgp(Math.max(700, blendedMid - (blendedSpread / 2)));
    const monthlyMax = roundEgp(Math.max(monthlyMin + 300, blendedMid + (blendedSpread / 2)));
    const annualMin = roundEgp(monthlyMin * 12);
    const annualMax = roundEgp(monthlyMax * 12);

    let blendedScore = local.overallScore;
    if (typeof external.demandSignal === 'number' && Number.isFinite(external.demandSignal)) {
        blendedScore = clamp(
            Math.round((local.overallScore * (1 - (blendWeight * 0.55))) + (external.demandSignal * (blendWeight * 0.55))),
            0,
            100,
        );
    }

    const blendedConfidence = clamp(
        Math.round((local.confidence * (1 - (blendWeight * 0.5))) + ((confidenceFactor * 100) * (blendWeight * 0.5))),
        40,
        96,
    );

    const marketValueEgp = roundEgp(monthlyMin + ((monthlyMax - monthlyMin) * (blendedScore / 100)));

    return {
        ...local,
        level: toLevel(blendedScore),
        overallScore: blendedScore,
        confidence: blendedConfidence,
        salaryRangeMonthlyEgp: { min: monthlyMin, max: monthlyMax },
        salaryRangeAnnualEgp: { min: annualMin, max: annualMax },
        marketValueEgp,
        blendWeight: Number(blendWeight.toFixed(3)),
        source: external.source,
        externalNotes: external.notes.slice(0, 6),
    };
}
