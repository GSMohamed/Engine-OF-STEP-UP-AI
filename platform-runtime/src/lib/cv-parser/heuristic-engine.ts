// ══════════════════════════════════════════════════════════════════════════════
//  LAYER 4 — Deep Heuristic & Math Engine
//  Purpose: Reduce LLM API calls by 70-80% through pure code-based reasoning.
//  This layer runs BEFORE the LLM (Layer 3) and performs:
//    1. Time-Decay Experience Weighting
//    2. Hard-Filtering Gateways (instant reject/accept)
//    3. Logical Skill Deduction (infer hidden skills)
//    4. Action Verb & Tone Analysis
//    5. Smart Pre-Screening Decision (skip LLM when confident)
// ══════════════════════════════════════════════════════════════════════════════

import { calculateYearsOfExperience, type DateRange } from './date-parser';
import type { KeywordMatchResult } from './keyword-extractor';
import type { ParsedJobDescription } from './jd-parser';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface TimeDecayResult {
    /** Total years of experience (same as date-parser) */
    totalYears: number;
    /** Recency-weighted score (0-100): recent experience = higher */
    recencyScore: number;
    /** Years of experience in the last 3 years */
    recentYears: number;
    /** Years of experience older than 5 years */
    staleYears: number;
    /** Whether the candidate is currently employed */
    isCurrentlyEmployed: boolean;
}

export interface HardFilterResult {
    /** Should this candidate be immediately rejected? */
    rejected: boolean;
    /** Reason for rejection (if rejected) */
    rejectionReason: string | null;
    /** Should this candidate be fast-tracked (skip LLM)? */
    fastTrack: boolean;
    /** Reason for fast-tracking (if applicable) */
    fastTrackReason: string | null;
    /** Confidence in the hard-filter decision (0-100) */
    confidence: number;
}

export interface InferredSkill {
    /** The skill that was inferred */
    skill: string;
    /** The evidence that led to the inference */
    evidence: string[];
    /** Confidence level */
    confidence: 'high' | 'medium' | 'low';
}

export interface ToneAnalysisResult {
    /** Overall tone score (0-100): strong action verbs = higher */
    toneScore: number;
    /** Count of strong action verbs found */
    strongVerbCount: number;
    /** Count of weak/passive phrases found */
    weakPhraseCount: number;
    /** Leadership indicators found */
    leadershipIndicators: number;
    /** Quantified achievements (numbers/metrics mentioned) */
    quantifiedAchievements: number;
    /** Grade based on tone */
    toneGrade: 'excellent' | 'good' | 'fair' | 'weak';
}

export interface Layer4PreScreenResult {
    /** Can we skip the LLM entirely? */
    skipLLM: boolean;
    /** Reason for the decision */
    reason: string;
    /** Pre-computed score from heuristics only (0-100) */
    heuristicScore: number;
    /** Time-decay analysis */
    timeDecay: TimeDecayResult;
    /** Hard filter result */
    hardFilter: HardFilterResult;
    /** Inferred skills not explicitly listed */
    inferredSkills: InferredSkill[];
    /** Tone analysis */
    toneAnalysis: ToneAnalysisResult;
    /** Recommendation without LLM */
    recommendation: 'strong_accept' | 'accept' | 'review' | 'weak_reject' | 'strong_reject';
    /** Human-readable notes explaining the decision */
    notes: string[];
}

// ══════════════════════════════════════════════════════════════════════════════
//  1. TIME-DECAY EXPERIENCE WEIGHTING
//  Skills used recently (last 2-3 years) are worth MORE than old skills.
//  A developer who used React in 2024 is more valuable than one in 2018.
// ══════════════════════════════════════════════════════════════════════════════

const CURRENT_YEAR = new Date().getFullYear();
const CURRENT_MONTH = new Date().getMonth();
const CURRENT_ABS_MONTH = CURRENT_YEAR * 12 + CURRENT_MONTH;

const PRESENT_RE = /(present|now|current|till date|to date|الان|الأن|الآن|حالي|حاليًا|حاليا|حتى الآن)/i;
const YEAR_RE = /(?:^|[^\d])(19[7-9]\d|20[0-9]\d)(?=[^\d]|$)/g;

function extractDateRangesFromText(text: string): DateRange[] {
    const ranges: DateRange[] = [];
    const lines = text.split(/\r?\n/);

    for (const line of lines) {
        const years = Array.from(line.matchAll(YEAR_RE)).map(m => parseInt(m[1], 10));
        const isPresent = PRESENT_RE.test(line);

        if (years.length === 0) continue;

        if (years.length >= 2) {
            const y1 = Math.min(years[0], years[1]);
            const y2 = Math.max(years[0], years[1]);
            ranges.push({
                startMonthValue: y1 * 12,
                endMonthValue: y2 * 12 + 11,
            });
        } else if (years.length === 1 && isPresent) {
            ranges.push({
                startMonthValue: years[0] * 12,
                endMonthValue: CURRENT_ABS_MONTH,
            });
        } else if (years.length === 1) {
            ranges.push({
                startMonthValue: years[0] * 12,
                endMonthValue: years[0] * 12 + 11,
            });
        }
    }

    return ranges;
}
import { detectCvSections } from './section-detector';

export function analyzeTimeDecay(cvText: string): TimeDecayResult {
    const sections = detectCvSections(cvText);
    const expText = sections.experience || cvText;
    const totalYears = calculateYearsOfExperience(expText);
    const ranges = extractDateRangesFromText(expText);

    if (ranges.length === 0) {
        return {
            totalYears,
            recencyScore: totalYears > 0 ? 40 : 0, // Some experience but no parseable dates
            recentYears: 0,
            staleYears: 0,
            isCurrentlyEmployed: false,
        };
    }

    // Calculate recency: how much experience is in the last 3 years?
    const threeYearsAgo = CURRENT_ABS_MONTH - 36;
    const fiveYearsAgo = CURRENT_ABS_MONTH - 60;

    let recentMonths = 0;   // last 3 years
    let staleMonths = 0;    // older than 5 years
    let isCurrentlyEmployed = false;

    for (const range of ranges) {
        // Check if currently employed
        if (range.endMonthValue >= CURRENT_ABS_MONTH - 2) {
            isCurrentlyEmployed = true;
        }

        // Recent experience (last 3 years)
        const recentStart = Math.max(range.startMonthValue, threeYearsAgo);
        const recentEnd = Math.min(range.endMonthValue, CURRENT_ABS_MONTH);
        if (recentStart < recentEnd) {
            recentMonths += recentEnd - recentStart;
        }

        // Stale experience (older than 5 years)
        const staleEnd = Math.min(range.endMonthValue, fiveYearsAgo);
        if (range.startMonthValue < staleEnd) {
            staleMonths += staleEnd - range.startMonthValue;
        }
    }

    const recentYears = Math.round((recentMonths / 12) * 10) / 10;
    const staleYears = Math.round((staleMonths / 12) * 10) / 10;

    // Recency score formula:
    // - Recent experience (last 3y) is worth 3x
    // - Mid-range (3-5y) is worth 1x
    // - Old (5y+) is worth 0.5x
    // - Currently employed bonus: +15
    const midYears = Math.max(0, totalYears - recentYears - staleYears);

    const weightedScore = (recentYears * 3.0) + (midYears * 1.0) + (staleYears * 0.5);
    const maxPossible = totalYears * 3.0; // If all experience were recent

    let recencyScore = maxPossible > 0
        ? Math.round((weightedScore / maxPossible) * 85)
        : 0;

    if (isCurrentlyEmployed) recencyScore += 15;
    recencyScore = Math.min(recencyScore, 100);

    return {
        totalYears,
        recencyScore,
        recentYears,
        staleYears,
        isCurrentlyEmployed,
    };
}

// ══════════════════════════════════════════════════════════════════════════════
//  2. HARD-FILTERING GATEWAYS
//  Instant reject/accept based on non-negotiable criteria.
//  Saves 100% of API cost for these cases.
// ══════════════════════════════════════════════════════════════════════════════

// Degree hierarchy for comparison
const DEGREE_LEVELS: Record<string, number> = {
    'phd': 5, 'doctorate': 5, 'دكتوراه': 5,
    'master': 4, 'masters': 4, 'mba': 4, 'msc': 4, 'ماجستير': 4,
    'bachelor': 3, 'bachelors': 3, 'bsc': 3, 'ba': 3, 'beng': 3, 'بكالوريوس': 3, 'ليسانس': 3,
    'diploma': 2, 'associate': 2, 'دبلوم': 2, 'دبلومة': 2, 'معهد': 2,
    'high school': 1, 'secondary': 1, 'ثانوية': 1, 'ثانوي': 1,
};

// Field categories for hard mismatch detection
const FIELD_CATEGORIES: Record<string, string[]> = {
    'medical': ['medicine', 'medical', 'doctor', 'physician', 'surgeon', 'nursing', 'pharmacy', 'pharmacist', 'dentist', 'dental', 'طب', 'طبيب', 'صيدلة', 'تمريض', 'أسنان'],
    'engineering': ['engineer', 'engineering', 'مهندس', 'هندسة'],
    'legal': ['lawyer', 'attorney', 'legal', 'law', 'محامي', 'قانون', 'محاماة'],
    'accounting': ['accountant', 'accounting', 'auditor', 'محاسب', 'محاسبة', 'مراجع'],
    'education': ['teacher', 'teaching', 'professor', 'مدرس', 'تدريس', 'أستاذ'],
    'tech': ['developer', 'programmer', 'software', 'web', 'mobile', 'data', 'devops', 'frontend', 'backend', 'fullstack', 'مبرمج', 'مطور', 'برمجة'],
    'design': ['designer', 'graphic', 'ui', 'ux', 'مصمم', 'تصميم'],
    'marketing': ['marketing', 'social media', 'seo', 'content', 'تسويق', 'محتوى'],
    'hr': ['human resources', 'hr', 'recruitment', 'recruiter', 'موارد بشرية', 'توظيف'],
    'finance': ['finance', 'financial', 'banking', 'investment', 'مالية', 'بنوك', 'استثمار'],
    'customer_service': ['customer service', 'call center', 'help desk', 'customer support', 'contact center', 'bpo', 'خدمة عملاء', 'مركز اتصال'],
    'hospitality': ['chef', 'restaurant', 'hotel', 'hospitality', 'catering', 'food', 'beverage', 'kitchen', 'فندق', 'مطعم', 'ضيافة', 'شيف'],
    'real_estate': ['real estate', 'property', 'leasing', 'facilities', 'عقارات', 'إيجار', 'عقاري'],
    'supply_chain': ['supply chain', 'logistics', 'procurement', 'warehouse', 'shipping', 'customs', 'لوجستيات', 'مشتريات', 'سلسلة توريد'],
    'banking': ['banking', 'bank', 'insurance', 'credit', 'loan', 'underwriting', 'kyc', 'بنك', 'تأمين', 'ائتمان'],
    'media': ['journalist', 'journalism', 'media', 'broadcast', 'press', 'public relations', 'صحفي', 'إعلام', 'علاقات عامة'],
    
    // Comprehensive Expansion Fields
    'cybersecurity': ['cybersecurity', 'security engineer', 'penetration tester', 'soc analyst', 'ethical hacker', 'أمن سيبراني'],
    'cloud': ['cloud architect', 'cloud engineer', 'aws', 'azure', 'gcp', 'serverless', 'حوسبة سحابية'],
    'mobile_dev': ['mobile developer', 'ios developer', 'android developer', 'flutter', 'react native', 'مطور تطبيقات'],
    'qa_testing': ['qa engineer', 'software tester', 'quality assurance', 'sdet', 'اختبار برمجيات', 'مهندس جودة'],
    'game_dev': ['game developer', 'unity', 'unreal engine', '3d modeling', 'مطور ألعاب'],
    'erp_sap': ['sap consultant', 'erp manager', 'oracle ebs', 'odoo', 'مستشار ساب', 'تخطيط موارد'],
    'oil_gas': ['petroleum engineer', 'drilling engineer', 'solar energy', 'renewable energy', 'طاقة', 'بترول'],
    'telecom': ['telecom engineer', 'network architect', 'fiber optics', 'rf planning', 'اتصالات', 'شبكات ألياف'],
    'construction': ['site manager', 'architect', 'civil engineer', 'quantity surveyor', 'autocad', 'معماري', 'مدني', 'حاسب كميات'],
    'hr_recruitment': ['hr manager', 'talent acquisition', 'compensation', 'توظيف', 'مسؤول تعيينات'],
    'tourism': ['travel consultant', 'tour guide', 'hotel manager', 'events manager', 'amadeus', 'مدير فندق', 'سياحة', 'مرشد سياحي'],
    'pharmacy': ['pharmacist', 'pharmacy', 'pharmacology', 'medical representative', 'صيدلي', 'مندوب مبيعات طبية'],

    // Additional Expansion Fields (matching Layer 2 taxonomy + Layer 3 categories)
    'data_science': ['data scientist', 'data analyst', 'machine learning', 'ai engineer', 'deep learning', 'nlp', 'محلل بيانات', 'عالم بيانات', 'تعلم آلي', 'ذكاء اصطناعي'],
    'devops': ['devops', 'sre', 'site reliability', 'platform engineer', 'infrastructure', 'ci/cd', 'مهندس بنية تحتية'],
    'embedded_iot': ['embedded', 'firmware', 'iot', 'microcontroller', 'arduino', 'raspberry pi', 'rtos', 'plc', 'scada', 'أنظمة مدمجة'],
    'blockchain': ['blockchain', 'web3', 'smart contract', 'solidity', 'ethereum', 'defi', 'nft', 'بلوك تشين'],
    'automotive': ['automotive', 'automobile', 'vehicle', 'mechanic', 'car', 'motor', 'سيارات', 'ميكانيكي'],
    'aviation': ['aviation', 'aircraft', 'pilot', 'flight', 'airline', 'طيران', 'طيار'],
    'manufacturing': ['manufacturing', 'production', 'lean', 'six sigma', 'quality control', 'kaizen', 'تصنيع', 'إنتاج', 'جودة'],
    'sales': ['sales', 'business development', 'account executive', 'account manager', 'b2b', 'cold calling', 'مبيعات', 'تطوير أعمال', 'مندوب مبيعات'],
    'gcc_business': ['mofa', 'gosi', 'zatca', 'saudization', 'emiratization', 'wps', 'iqama', 'gcc vat', 'سعودة', 'إماراتة', 'وزارة خارجية'],
    'arabic_localization': ['arabic localization', 'rtl', 'arabic nlp', 'translation', 'transcreation', 'تعريب', 'ترجمة', 'توطين'],
    'networking': ['cisco', 'juniper', 'routing', 'switching', 'firewall', 'vpn', 'ospf', 'bgp', 'شبكات', 'توجيه'],
    'training_development': ['training', 'trainer', 'instructional design', 'e-learning', 'lms', 'moodle', 'workshop', 'تدريب', 'مدرب', 'تعليم إلكتروني'],
    'clinical_research': ['clinical research', 'clinical trial', 'regulatory affairs', 'fda', 'gcp', 'أبحاث سريرية', 'تجارب سريرية'],
    'energy': ['solar', 'wind energy', 'renewable', 'nuclear', 'power plant', 'طاقة شمسية', 'طاقة رياح', 'طاقة متجددة'],
};

function detectDegreeLevel(text: string): number {
    const lower = text.toLowerCase();
    let maxLevel = 0;
    for (const [keyword, level] of Object.entries(DEGREE_LEVELS)) {
        if (lower.includes(keyword)) {
            maxLevel = Math.max(maxLevel, level);
        }
    }
    return maxLevel;
}

function detectFieldCategory(text: string): string | null {
    const lower = text.toLowerCase();
    for (const [category, keywords] of Object.entries(FIELD_CATEGORIES)) {
        for (const kw of keywords) {
            if (lower.includes(kw)) return category;
        }
    }
    return null;
}

export function applyHardFilters(
    cvText: string,
    cvSkills: string[],
    parsedJD: ParsedJobDescription,
    calculatedYears: number,
): HardFilterResult {
    const notes: string[] = [];
    let rejected = false;
    let rejectionReason: string | null = null;
    let fastTrack = false;
    let fastTrackReason: string | null = null;
    let confidence = 0;

    // ── Gate 1: Experience threshold (absolute minimum) ─────────────
    if (parsedJD.requiredYears > 0 && calculatedYears > 0) {
        const ratio = calculatedYears / parsedJD.requiredYears;

        // If candidate has less than 30% of required experience → reject
        if (ratio < 0.30 && parsedJD.requiredYears >= 3) {
            rejected = true;
            rejectionReason = `Experience far below requirement: ${calculatedYears} years vs ${parsedJD.requiredYears} required (${Math.round(ratio * 100)}%)`;
            confidence = 90;
            return { rejected, rejectionReason, fastTrack, fastTrackReason, confidence };
        }

        // If candidate has 150%+ of required experience and good skills → fast-track
        if (ratio >= 1.5) {
            notes.push(`Overqualified in experience: ${calculatedYears}y vs ${parsedJD.requiredYears}y required`);
        }
    }

    // ── Gate 2: Field mismatch (e.g., nurse applying for developer) ─
    const jdField = detectFieldCategory(parsedJD.jobTitle + ' ' + parsedJD.requiredSkills.join(' '));
    const cvField = detectFieldCategory(cvText.slice(0, 3000));

    if (jdField && cvField && jdField !== cvField) {
        // Check if it's a HARD mismatch (completely unrelated fields)
        const hardMismatches = new Set([
            'medical-tech', 'tech-medical',
            'medical-marketing', 'marketing-medical',
            'legal-tech', 'tech-legal',
            'medical-finance', 'finance-medical',
            'medical-design', 'design-medical',
            'education-medical', 'medical-education',
        ]);

        const pair = `${cvField}-${jdField}`;
        if (hardMismatches.has(pair)) {
            rejected = true;
            rejectionReason = `Critical field mismatch: CV is ${cvField}, Job requires ${jdField}`;
            confidence = 85;
            return { rejected, rejectionReason, fastTrack, fastTrackReason, confidence };
        }
    }

    // ── Gate 3: Degree requirement check ────────────────────────────
    if (parsedJD.requiredDegree) {
        const requiredLevel = detectDegreeLevel(parsedJD.requiredDegree);
        const cvLevel = detectDegreeLevel(cvText);

        // Only reject if cv degree is significantly lower AND it's a strict field
        if (requiredLevel > 0 && cvLevel > 0 && requiredLevel - cvLevel >= 2) {
            // E.g., requires Master's (4) but has High School (1) → reject
            rejected = true;
            rejectionReason = `Education gap too large: CV has level ${cvLevel}, Job requires level ${requiredLevel} (${parsedJD.requiredDegree})`;
            confidence = 75;
            return { rejected, rejectionReason, fastTrack, fastTrackReason, confidence };
        }
    }

    // ── Gate 4: Skill match threshold ───────────────────────────────
    const requiredSkillsLower = new Set(parsedJD.requiredSkills.map(s => s.toLowerCase()));
    const cvSkillsLower = new Set(cvSkills.map(s => s.toLowerCase()));

    let matchedRequired = 0;
    Array.from(requiredSkillsLower).forEach(skill => {
        if (cvSkillsLower.has(skill)) matchedRequired++;
    });

    const skillMatchRatio = requiredSkillsLower.size > 0
        ? matchedRequired / requiredSkillsLower.size
        : 0;

    // If 0% skill match on a job with 5+ required skills → reject
    if (requiredSkillsLower.size >= 5 && skillMatchRatio === 0) {
        rejected = true;
        rejectionReason = `Zero skill match: 0/${requiredSkillsLower.size} required skills found in CV`;
        confidence = 80;
        return { rejected, rejectionReason, fastTrack, fastTrackReason, confidence };
    }

    // ── Gate 5: Fast-track excellent candidates ─────────────────────
    if (skillMatchRatio >= 0.85 && calculatedYears >= parsedJD.requiredYears) {
        fastTrack = true;
        fastTrackReason = `Strong match: ${Math.round(skillMatchRatio * 100)}% skills matched, ${calculatedYears}y experience (${parsedJD.requiredYears}y required)`;
        confidence = 88;
    }

    // Default confidence
    if (confidence === 0) {
        confidence = Math.round(skillMatchRatio * 60 + 20);
    }

    return { rejected, rejectionReason, fastTrack, fastTrackReason, confidence };
}

// ══════════════════════════════════════════════════════════════════════════════
//  3. LOGICAL SKILL DEDUCTION
//  Infer skills the candidate didn't list but almost certainly has.
// ══════════════════════════════════════════════════════════════════════════════

interface SkillDeductionRule {
    /** If candidate has ALL of these skills... */
    requires: string[];
    /** ...AND optionally has experience >= N years... */
    minYears?: number;
    /** ...AND optionally has at least one of these context clues... */
    contextClues?: RegExp[];
    /** ...THEN infer these skills */
    infers: string[];
    /** Confidence level */
    confidence: 'high' | 'medium' | 'low';
}

const DEDUCTION_RULES: SkillDeductionRule[] = [
    // ── Frontend ─────────────────────────────────
    {
        requires: ['react'],
        minYears: 2,
        infers: ['JSX', 'Component Architecture', 'State Management', 'Virtual DOM'],
        confidence: 'high',
    },
    {
        requires: ['react', 'redux'],
        infers: ['State Management', 'Flux Architecture', 'Middleware'],
        confidence: 'high',
    },
    {
        requires: ['react', 'typescript'],
        infers: ['Type Safety', 'Generics', 'Interface Design'],
        confidence: 'high',
    },
    {
        requires: ['angular'],
        minYears: 1,
        infers: ['TypeScript', 'RxJS', 'Dependency Injection', 'Module Architecture'],
        confidence: 'high',
    },
    {
        requires: ['vue'],
        minYears: 1,
        infers: ['Composition API', 'Reactive Programming', 'Component Design'],
        confidence: 'medium',
    },
    {
        requires: ['next.js'],
        infers: ['React', 'Server-Side Rendering', 'API Routes', 'Static Site Generation'],
        confidence: 'high',
    },
    {
        requires: ['nuxt'],
        infers: ['Vue', 'Server-Side Rendering', 'Static Site Generation'],
        confidence: 'high',
    },

    // ── Backend ──────────────────────────────────
    {
        requires: ['node.js', 'express'],
        infers: ['REST API Design', 'Middleware', 'Server Architecture'],
        confidence: 'high',
    },
    {
        requires: ['django'],
        infers: ['Python', 'ORM', 'MVC Architecture', 'REST API Design'],
        confidence: 'high',
    },
    {
        requires: ['spring boot'],
        infers: ['Java', 'Dependency Injection', 'Microservices', 'REST API Design'],
        confidence: 'high',
    },
    {
        requires: ['laravel'],
        infers: ['PHP', 'MVC Architecture', 'ORM', 'REST API Design'],
        confidence: 'high',
    },
    {
        requires: ['fastapi'],
        infers: ['Python', 'Async Programming', 'REST API Design', 'Type Hints'],
        confidence: 'high',
    },

    // ── Database ─────────────────────────────────
    {
        requires: ['postgresql'],
        infers: ['SQL', 'Database Design', 'Query Optimization'],
        confidence: 'high',
    },
    {
        requires: ['mongodb'],
        infers: ['NoSQL', 'Document Databases', 'Schema Design'],
        confidence: 'high',
    },
    {
        requires: ['redis'],
        infers: ['Caching', 'In-Memory Data Stores', 'Performance Optimization'],
        confidence: 'medium',
    },

    // ── DevOps ───────────────────────────────────
    {
        requires: ['docker'],
        minYears: 1,
        infers: ['Containerization', 'Linux', 'CI/CD'],
        confidence: 'high',
    },
    {
        requires: ['kubernetes'],
        infers: ['Docker', 'Container Orchestration', 'Microservices', 'Cloud Infrastructure'],
        confidence: 'high',
    },
    {
        requires: ['aws'],
        minYears: 1,
        infers: ['Cloud Computing', 'Infrastructure Management', 'Scalability'],
        confidence: 'high',
    },
    {
        requires: ['terraform'],
        infers: ['Infrastructure as Code', 'Cloud Computing', 'DevOps'],
        confidence: 'high',
    },

    // ── Data Science ─────────────────────────────
    {
        requires: ['python', 'pandas'],
        infers: ['Data Analysis', 'Data Manipulation', 'NumPy'],
        confidence: 'high',
    },
    {
        requires: ['tensorflow'],
        infers: ['Deep Learning', 'Neural Networks', 'Python', 'Machine Learning'],
        confidence: 'high',
    },
    {
        requires: ['pytorch'],
        infers: ['Deep Learning', 'Neural Networks', 'Python', 'Machine Learning'],
        confidence: 'high',
    },
    {
        requires: ['scikit-learn'],
        infers: ['Machine Learning', 'Python', 'Statistical Modeling', 'Data Analysis'],
        confidence: 'high',
    },

    // ── Mobile ───────────────────────────────────
    {
        requires: ['flutter'],
        infers: ['Dart', 'Cross-Platform Development', 'Mobile UI', 'State Management'],
        confidence: 'high',
    },
    {
        requires: ['react native'],
        infers: ['React', 'JavaScript', 'Cross-Platform Development', 'Mobile Development'],
        confidence: 'high',
    },
    {
        requires: ['swift'],
        minYears: 1,
        infers: ['iOS Development', 'UIKit', 'Xcode', 'Apple Ecosystem'],
        confidence: 'high',
    },
    {
        requires: ['kotlin'],
        minYears: 1,
        infers: ['Android Development', 'JVM', 'Mobile Development'],
        confidence: 'high',
    },

    // ── General / Soft Skills ────────────────────
    {
        requires: ['git'],
        minYears: 2,
        infers: ['Version Control', 'Collaboration', 'Code Review'],
        confidence: 'high',
    },
    {
        requires: ['agile'],
        infers: ['Scrum', 'Sprint Planning', 'Team Collaboration', 'Project Management'],
        confidence: 'medium',
    },
    {
        requires: ['jira'],
        infers: ['Agile', 'Project Management', 'Issue Tracking'],
        confidence: 'medium',
    },

    // ── Leadership deduction from context ─────────
    {
        requires: [],
        contextClues: [
            /\b(?:led|managed|directed|supervised|oversaw|headed)\s+(?:a\s+)?(?:team|group|department|squad)/i,
            /\b(?:team\s+lead|tech\s+lead|engineering\s+manager|head\s+of)\b/i,
            /\b(?:أدرت|إدارة فريق|قائد فريق|رئيس قسم|مدير)\b/i,
        ],
        infers: ['Leadership', 'Team Management', 'Decision Making', 'Mentoring'],
        confidence: 'medium',
    },

    // ── Project management from context ──────────
    {
        requires: [],
        contextClues: [
            /\b(?:delivered|shipped|launched|released|deployed)\s+(?:\d+\s+)?(?:product|project|feature|app|application|release)/i,
            /\b(?:budget|timeline|deadline|milestone|roadmap|sprint)\b/i,
        ],
        infers: ['Project Delivery', 'Deadline Management', 'Stakeholder Communication'],
        confidence: 'low',
    },
];

export function inferHiddenSkills(
    cvText: string,
    existingSkills: string[],
    calculatedYears: number,
): InferredSkill[] {
    const inferredSkills: InferredSkill[] = [];
    const existingLower = new Set(existingSkills.map(s => s.toLowerCase()));
    const alreadyInferred = new Set<string>();
    const lower = cvText.toLowerCase();

    for (const rule of DEDUCTION_RULES) {
        // Check requirements
        const hasAllRequired = rule.requires.every(req =>
            existingLower.has(req.toLowerCase()) || lower.includes(req.toLowerCase())
        );
        if (!hasAllRequired && rule.requires.length > 0) continue;

        // Check minimum years
        if (rule.minYears && calculatedYears < rule.minYears) continue;

        // Check context clues (if specified)
        if (rule.contextClues && rule.contextClues.length > 0) {
            const hasContext = rule.contextClues.some(re => re.test(cvText));
            if (!hasContext) continue;
        }

        // Skip if requires is empty AND no context clue matched (avoid adding to everyone)
        if (rule.requires.length === 0 && (!rule.contextClues || rule.contextClues.length === 0)) {
            continue;
        }

        // Add inferred skills
        for (const skill of rule.infers) {
            const skillLower = skill.toLowerCase();
            if (!existingLower.has(skillLower) && !alreadyInferred.has(skillLower)) {
                alreadyInferred.add(skillLower);
                inferredSkills.push({
                    skill,
                    evidence: rule.requires.length > 0
                        ? rule.requires.map(r => `Has: ${r}`)
                        : ['Detected from CV context'],
                    confidence: rule.confidence,
                });
            }
        }
    }

    return inferredSkills;
}

// ══════════════════════════════════════════════════════════════════════════════
//  4. ACTION VERB & TONE ANALYSIS
//  Measures the "power" of the candidate's CV writing.
//  Strong verbs (Led, Architected) vs weak (Helped, Did, Was part of).
// ══════════════════════════════════════════════════════════════════════════════

const STRONG_ACTION_VERBS = new Set([
    // Leadership
    'led', 'managed', 'directed', 'supervised', 'oversaw', 'headed',
    'orchestrated', 'spearheaded', 'championed', 'pioneered',
    // Achievement
    'achieved', 'delivered', 'accomplished', 'exceeded', 'surpassed',
    'attained', 'earned', 'secured', 'won',
    // Creation
    'built', 'created', 'developed', 'designed', 'architected',
    'engineered', 'established', 'founded', 'launched', 'introduced',
    // Improvement
    'improved', 'enhanced', 'optimized', 'streamlined', 'revamped',
    'transformed', 'modernized', 'accelerated', 'boosted', 'elevated',
    // Analysis
    'analyzed', 'evaluated', 'assessed', 'diagnosed', 'identified',
    'investigated', 'researched', 'discovered',
    // Implementation
    'implemented', 'executed', 'deployed', 'automated', 'integrated',
    'configured', 'migrated', 'scaled', 'shipped',
    // Collaboration
    'mentored', 'trained', 'coached', 'collaborated', 'coordinated',
    'negotiated', 'presented', 'facilitated',
    // Arabic strong verbs
    'أدرت', 'قدت', 'طورت', 'صممت', 'بنيت', 'حسنت', 'نفذت', 'أطلقت',
    'حققت', 'أسست', 'أنجزت', 'درّبت', 'أشرفت',
]);

const WEAK_PHRASES = [
    /\b(?:helped|assisted|was part of|participated in|was involved in|contributed to)\b/i,
    /\b(?:responsible for|duties included|tasked with|worked on|dealt with)\b/i,
    /\b(?:ساعدت في|كنت جزء من|شاركت في|كان من مهامي|عملت على)\b/i,
];

const QUANTIFICATION_RE = /(?:\d+[%x×]|\$\d+|\d+\s*(?:users?|customers?|clients?|projects?|applications?|endpoints?|servers?|features?|modules?|teams?|members?|million|thousand|k\b)|reduced\s+(?:by\s+)?\d|increased\s+(?:by\s+)?\d|grew\s+(?:by\s+)?\d|saved\s+(?:\$)?\d)/gi;

const LEADERSHIP_RE = /\b(?:team\s+(?:lead|leader|manager)|tech\s+lead|senior|principal|head\s+of|director|vp|cto|ceo|co-?founder|architect|staff\s+engineer|lead\s+(?:developer|engineer|designer)|مدير|قائد فريق|رئيس قسم|مهندس رئيسي|مؤسس)\b/gi;

export function analyzeTone(cvText: string): ToneAnalysisResult {
    const words = cvText.toLowerCase().split(/\s+/);

    // Count strong action verbs
    let strongVerbCount = 0;
    for (const word of words) {
        const clean = word.replace(/[^a-zA-Z\u0600-\u06FF]/g, '');
        if (STRONG_ACTION_VERBS.has(clean)) {
            strongVerbCount++;
        }
    }

    // Count weak phrases
    let weakPhraseCount = 0;
    for (const pattern of WEAK_PHRASES) {
        const matches = cvText.match(pattern);
        if (matches) weakPhraseCount += matches.length;
    }

    // Count quantified achievements
    const quantMatches = cvText.match(QUANTIFICATION_RE);
    const quantifiedAchievements = quantMatches ? quantMatches.length : 0;

    // Count leadership indicators
    const leaderMatches = cvText.match(LEADERSHIP_RE);
    const leadershipIndicators = leaderMatches ? leaderMatches.length : 0;

    // Calculate tone score
    // Base: strong verbs contribute positively, weak phrases negatively
    const verbScore = Math.min(strongVerbCount * 4, 40);           // max 40
    const weakPenalty = Math.min(weakPhraseCount * 5, 20);         // max -20
    const quantBonus = Math.min(quantifiedAchievements * 5, 25);   // max 25
    const leaderBonus = Math.min(leadershipIndicators * 5, 15);    // max 15

    let toneScore = verbScore - weakPenalty + quantBonus + leaderBonus;
    toneScore = Math.max(0, Math.min(100, toneScore));

    // Determine grade
    let toneGrade: ToneAnalysisResult['toneGrade'];
    if (toneScore >= 70) toneGrade = 'excellent';
    else if (toneScore >= 45) toneGrade = 'good';
    else if (toneScore >= 25) toneGrade = 'fair';
    else toneGrade = 'weak';

    return {
        toneScore,
        strongVerbCount,
        weakPhraseCount,
        leadershipIndicators,
        quantifiedAchievements,
        toneGrade,
    };
}

// ══════════════════════════════════════════════════════════════════════════════
//  5. SMART PRE-SCREENING DECISION ENGINE
//  Combines all Layer 4 signals to decide: skip LLM or not?
// ══════════════════════════════════════════════════════════════════════════════

export function runLayer4PreScreen(
    cvText: string,
    cvSkills: string[],
    parsedJD: ParsedJobDescription,
    keywordMatch: KeywordMatchResult,
    semanticBoost: number = 0,
): Layer4PreScreenResult {
    const notes: string[] = [];

    // ── Step 1: Time-Decay Analysis ─────────────────────────────────
    const timeDecay = analyzeTimeDecay(cvText);
    notes.push(`Experience: ${timeDecay.totalYears}y total, ${timeDecay.recentYears}y recent, recency=${timeDecay.recencyScore}/100`);

    // ── Step 2: Hard Filters ────────────────────────────────────────
    const hardFilter = applyHardFilters(cvText, cvSkills, parsedJD, timeDecay.totalYears);

    if (hardFilter.rejected) {
        return {
            skipLLM: true,
            reason: hardFilter.rejectionReason || 'Hard filter rejection',
            heuristicScore: 0,
            timeDecay,
            hardFilter,
            inferredSkills: [],
            toneAnalysis: analyzeTone(cvText),
            recommendation: 'strong_reject',
            notes: [hardFilter.rejectionReason || 'Rejected by hard filter'],
        };
    }

    // ── Step 3: Infer Hidden Skills ─────────────────────────────────
    const inferredSkills = inferHiddenSkills(cvText, cvSkills, timeDecay.totalYears);
    if (inferredSkills.length > 0) {
        notes.push(`Inferred ${inferredSkills.length} additional skills: ${inferredSkills.slice(0, 5).map(s => s.skill).join(', ')}`);
    }

    // ── Step 4: Tone Analysis ───────────────────────────────────────
    const toneAnalysis = analyzeTone(cvText);
    notes.push(`Tone: ${toneAnalysis.toneGrade} (${toneAnalysis.toneScore}/100), ${toneAnalysis.strongVerbCount} strong verbs, ${toneAnalysis.quantifiedAchievements} metrics`);

    // ── Step 5: Calculate Heuristic Score ────────────────────────────
    // Weighted combination of all Layer 4 signals
    const skillScore = keywordMatch.matchPercent * 0.30;            // 30% weight
    const experienceRatio = parsedJD.requiredYears > 0
        ? Math.min(timeDecay.totalYears / parsedJD.requiredYears, 1.5)
        : 1.0;
    const experienceScore = experienceRatio * 25;                   // 25% weight
    const recencyContrib = timeDecay.recencyScore * 0.15;           // 15% weight
    const toneContrib = toneAnalysis.toneScore * 0.10;              // 10% weight
    const semanticContrib = Math.min(semanticBoost, 15) * (100 / 15) * 0.10; // 10% weight
    const inferredBonus = Math.min(inferredSkills.length * 2, 10);  // 10% max bonus

    let heuristicScore = Math.round(
        skillScore + experienceScore + recencyContrib + toneContrib + semanticContrib + inferredBonus
    );
    heuristicScore = Math.max(0, Math.min(100, heuristicScore));

    // ── Step 6: Decision ────────────────────────────────────────────
    let skipLLM = false;
    let reason = '';
    let recommendation: Layer4PreScreenResult['recommendation'];

    if (hardFilter.fastTrack && heuristicScore >= 75) {
        skipLLM = true;
        reason = `Strong match (score=${heuristicScore}): ${hardFilter.fastTrackReason}`;
        recommendation = 'strong_accept';
    } else if (heuristicScore >= 82) {
        skipLLM = true;
        reason = `Excellent heuristic score (${heuristicScore}/100) — high confidence accept`;
        recommendation = 'strong_accept';
    } else if (heuristicScore >= 68) {
        skipLLM = false; // Let LLM confirm
        reason = `Good score (${heuristicScore}/100) — LLM confirmation recommended`;
        recommendation = 'accept';
    } else if (heuristicScore >= 45) {
        skipLLM = false; // Ambiguous — needs LLM
        reason = `Moderate score (${heuristicScore}/100) — LLM review needed`;
        recommendation = 'review';
    } else if (heuristicScore >= 25) {
        skipLLM = true;
        reason = `Low score (${heuristicScore}/100) — weak match, skip LLM`;
        recommendation = 'weak_reject';
    } else {
        skipLLM = true;
        reason = `Very low score (${heuristicScore}/100) — clear reject`;
        recommendation = 'strong_reject';
    }

    notes.push(`Decision: ${recommendation} (heuristic=${heuristicScore}, skipLLM=${skipLLM})`);

    return {
        skipLLM,
        reason,
        heuristicScore,
        timeDecay,
        hardFilter,
        inferredSkills,
        toneAnalysis,
        recommendation,
        notes,
    };
}
