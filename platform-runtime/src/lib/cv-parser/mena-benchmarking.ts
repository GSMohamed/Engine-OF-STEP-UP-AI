// ──────────────────────────────────────────────────────────────────────────────
// Layer 6: MENA Market Benchmarking
// Compares a CV against Egyptian & Gulf job market standards.
// Provides market-calibrated score adjustments, seniority signals,
// and a MENA-specific readiness score.
// ──────────────────────────────────────────────────────────────────────────────

export interface MenaBenchmarkResult {
    /** Final MENA-calibrated score adjustment (-10 to +10) */
    scoreAdjustment: number;
    /** Estimated seniority level based on MENA market signals */
    estimatedLevel: 'intern' | 'junior' | 'mid' | 'senior' | 'lead' | 'director';
    /** Salary range estimate in EGP/month */
    salaryRangeEGP: { min: number; max: number };
    /** Salary range estimate in USD/month (Gulf market) */
    salaryRangeUSD: { min: number; max: number };
    /** How well the CV matches MENA hiring norms (0-100) */
    menaReadinessScore: number;
    /** Specific MENA market signals detected */
    signals: MenaSignal[];
    /** Missing elements critical for MENA job market */
    gaps: string[];
    /** Dominant market detected: egypt | gulf | levant | north_africa */
    dominantMarket: 'egypt' | 'gulf' | 'levant' | 'north_africa' | 'international';
    /** Summary label */
    label: string;
}

export interface MenaSignal {
    type: 'positive' | 'negative' | 'neutral';
    message: string;
    impact: number; // -5 to +5
}

// ── MENA Market Data ─────────────────────────────────────────────────────────

// Egyptian university keywords
const EG_UNIVERSITIES = [
    'cairo university', 'ain shams', 'alexandria university', 'helwan',
    'mansoura', 'zagazig', 'assiut', 'tanta', 'benha', 'suez canal',
    'nile university', 'guc', 'german university', 'auc', 'american university',
    'msa university', 'bue', 'misr international', 'october university',
    'جامعة القاهرة', 'عين شمس', 'الإسكندرية', 'حلوان', 'المنصورة',
    'الزقازيق', 'أسيوط', 'طنطا', 'بنها', 'قناة السويس', 'النيل',
];

// Gulf country keywords
const GULF_KEYWORDS = [
    'saudi', 'uae', 'dubai', 'riyadh', 'abu dhabi', 'qatar', 'kuwait',
    'bahrain', 'oman', 'ksa', 'gcc', 'mena', 'aramco', 'sabic', 'adnoc',
    'السعودية', 'الإمارات', 'دبي', 'الرياض', 'أبوظبي', 'قطر', 'الكويت',
    'البحرين', 'عمان', 'خليج', 'أرامكو',
];

// MENA-specific certifications that boost market value
const MENA_VALUED_CERTS: Record<string, number> = {
    'pmp': 8,
    'cpa': 10,
    'cma': 9,
    'cia': 7,
    'cfa': 10,
    'shrm': 6,
    'aws certified': 8,
    'google cloud': 7,
    'microsoft certified': 7,
    'cisco': 8,
    'ccna': 7,
    'ccnp': 9,
    'oracle certified': 7,
    'sap certified': 8,
    'comptia': 6,
    'cism': 8,
    'cissp': 9,
    'itil': 6,
    'prince2': 5,
    'scrum': 5,
    'أوراكل': 7,
    'ساب': 8,
};

// High-demand skills in MENA 2024-2025
const MENA_HOT_SKILLS: Record<string, number> = {
    // Tech
    'react': 3, 'next.js': 4, 'node.js': 3, 'python': 3, 'flutter': 4,
    'react native': 4, 'typescript': 3, 'docker': 3, 'kubernetes': 4,
    'aws': 4, 'azure': 3, 'power bi': 5, 'tableau': 4,
    'machine learning': 4, 'ai': 3, 'llm': 5, 'data analysis': 4,
    // Finance
    'odoo': 5, 'sap': 5, 'erp': 4, 'quickbooks': 3,
    'ifrs': 4, 'vat': 3, 'tax': 2, 'zakat': 4,
    // Engineering
    'autocad': 4, 'revit': 4, 'etabs': 5, 'primavera': 5,
    'matlab': 3, 'solidworks': 4,
    // General
    'arabic': 2, 'bilingual': 3, 'iso': 3, 'lean': 3, 'six sigma': 4,
};

// Salary benchmarks by track (EGP/month)
const SALARY_BENCHMARKS_EGP: Record<string, Record<string, { min: number; max: number }>> = {
    tech: {
        intern: { min: 3000, max: 6000 },
        junior: { min: 8000, max: 18000 },
        mid: { min: 20000, max: 40000 },
        senior: { min: 45000, max: 80000 },
        lead: { min: 80000, max: 150000 },
        director: { min: 150000, max: 300000 },
    },
    finance: {
        intern: { min: 2500, max: 5000 },
        junior: { min: 6000, max: 14000 },
        mid: { min: 15000, max: 30000 },
        senior: { min: 30000, max: 55000 },
        lead: { min: 55000, max: 100000 },
        director: { min: 100000, max: 200000 },
    },
    marketing: {
        intern: { min: 2000, max: 4000 },
        junior: { min: 5000, max: 12000 },
        mid: { min: 12000, max: 25000 },
        senior: { min: 25000, max: 45000 },
        lead: { min: 45000, max: 80000 },
        director: { min: 80000, max: 150000 },
    },
    default: {
        intern: { min: 2500, max: 5000 },
        junior: { min: 6000, max: 14000 },
        mid: { min: 15000, max: 30000 },
        senior: { min: 30000, max: 60000 },
        lead: { min: 60000, max: 120000 },
        director: { min: 120000, max: 250000 },
    },
};

// Gulf salary multiplier (USD) — roughly 3-5x EGP rates
const SALARY_BENCHMARKS_USD: Record<string, Record<string, { min: number; max: number }>> = {
    tech: {
        intern: { min: 800, max: 1500 },
        junior: { min: 1500, max: 3500 },
        mid: { min: 3500, max: 7000 },
        senior: { min: 7000, max: 14000 },
        lead: { min: 12000, max: 25000 },
        director: { min: 20000, max: 50000 },
    },
    default: {
        intern: { min: 600, max: 1200 },
        junior: { min: 1200, max: 3000 },
        mid: { min: 3000, max: 6000 },
        senior: { min: 6000, max: 12000 },
        lead: { min: 10000, max: 20000 },
        director: { min: 18000, max: 40000 },
    },
};

// ── Helper Functions ─────────────────────────────────────────────────────────

function detectDominantMarket(cvText: string): MenaBenchmarkResult['dominantMarket'] {
    const lower = cvText.toLowerCase();
    let gulfScore = 0;
    let egyptScore = 0;

    for (const kw of GULF_KEYWORDS) {
        if (lower.includes(kw)) gulfScore++;
    }
    for (const uni of EG_UNIVERSITIES) {
        if (lower.includes(uni)) egyptScore += 2;
    }

    if (lower.includes('egypt') || lower.includes('cairo') || lower.includes('مصر')) egyptScore += 2;
    if (lower.includes('lebanon') || lower.includes('jordan') || lower.includes('syria')) return 'levant';
    if (lower.includes('morocco') || lower.includes('tunisia') || lower.includes('algeria')) return 'north_africa';
    if (lower.includes('global') || lower.includes('international') || lower.includes('remote')) return 'international';

    if (gulfScore > egyptScore) return 'gulf';
    return 'egypt';
}

function estimateSeniority(
    yearsOfExperience: number,
    cvText: string,
    track: string,
): MenaBenchmarkResult['estimatedLevel'] {
    const lower = cvText.toLowerCase();

    // Title-based override
    if (/\b(director|chief|vp|vice president|head of|رئيس قسم|مدير عام)\b/i.test(lower)) return 'director';
    if (/\b(lead|principal|architect|staff engineer|tech lead|قائد فريق)\b/i.test(lower)) return 'lead';
    if (/\b(senior|sr\.|كبير|أول)\b/i.test(lower)) return 'senior';
    if (/\b(intern|trainee|intern|متدرب|تحت التمرين)\b/i.test(lower)) return 'intern';
    if (/\b(junior|jr\.|مبتدئ|حديث التخرج|fresh graduate)\b/i.test(lower)) return 'junior';

    // Years-based fallback
    if (yearsOfExperience === 0) return 'intern';
    if (yearsOfExperience <= 2) return 'junior';
    if (yearsOfExperience <= 5) return 'mid';
    if (yearsOfExperience <= 9) return 'senior';
    if (yearsOfExperience <= 14) return 'lead';
    return 'director';
}

function detectTrackFromCV(cvText: string): string {
    const lower = cvText.toLowerCase();
    if (/\b(software|developer|programmer|react|node|python|مطور|مبرمج)\b/.test(lower)) return 'tech';
    if (/\b(accountant|finance|محاسب|مالية|tax|audit)\b/.test(lower)) return 'finance';
    if (/\b(marketing|تسويق|brand|digital marketing)\b/.test(lower)) return 'marketing';
    if (/\b(engineer|مهندس|civil|mechanical|electrical)\b/.test(lower)) return 'engineering';
    return 'default';
}

// ── Main Benchmarking Function ───────────────────────────────────────────────

export function runMenaBenchmarking(
    cvText: string,
    yearsOfExperience: number,
    matchedSkills: string[],
    hasEducation: boolean,
): MenaBenchmarkResult {
    const lower = cvText.toLowerCase();
    const signals: MenaSignal[] = [];
    const gaps: string[] = [];
    let scoreAdjustment = 0;

    // ── 1. Dominant Market Detection ────────────────────────────────────────
    const dominantMarket = detectDominantMarket(cvText);

    // ── 2. Track Detection ──────────────────────────────────────────────────
    const track = detectTrackFromCV(cvText);

    // ── 3. Seniority Estimation ─────────────────────────────────────────────
    const estimatedLevel = estimateSeniority(yearsOfExperience, cvText, track);

    // ── 4. MENA Hot Skills Check ────────────────────────────────────────────
    let hotSkillBonus = 0;
    const hotSkillsFound: string[] = [];
    for (const [skill, weight] of Object.entries(MENA_HOT_SKILLS)) {
        if (lower.includes(skill) || matchedSkills.some(s => s.toLowerCase().includes(skill))) {
            hotSkillsFound.push(skill);
            hotSkillBonus += weight;
        }
    }

    if (hotSkillBonus > 0) {
        const clampedBonus = Math.min(hotSkillBonus, 8);
        scoreAdjustment += clampedBonus;
        signals.push({
            type: 'positive',
            message: `High-demand MENA skills detected: ${hotSkillsFound.slice(0, 3).join(', ')}`,
            impact: clampedBonus,
        });
    }

    // ── 5. MENA Certification Check ─────────────────────────────────────────
    let certBonus = 0;
    const certsFound: string[] = [];
    for (const [cert, weight] of Object.entries(MENA_VALUED_CERTS)) {
        if (lower.includes(cert)) {
            certsFound.push(cert.toUpperCase());
            certBonus += weight;
        }
    }

    if (certBonus > 0) {
        const clampedCert = Math.min(certBonus, 5);
        scoreAdjustment += clampedCert;
        signals.push({
            type: 'positive',
            message: `Valued MENA certifications: ${certsFound.slice(0, 2).join(', ')}`,
            impact: clampedCert,
        });
    }

    // ── 6. Arabic Language Check ─────────────────────────────────────────────
    const hasArabicContent = /[\u0600-\u06FF]/.test(cvText);
    const mentionsArabic = /arabic.*fluent|fluent.*arabic|native arabic|اللغة العربية|لغة عربية/i.test(cvText);

    if (hasArabicContent || mentionsArabic) {
        signals.push({ type: 'positive', message: 'Arabic language proficiency — critical advantage in MENA market', impact: 2 });
        scoreAdjustment += 2;
    } else {
        gaps.push('Add Arabic language proficiency — essential for MENA hiring managers');
    }

    // ── 7. Photo / Personal Info (MENA norm) ────────────────────────────────
    if (/nationality|جنسية|national id|date of birth|تاريخ الميلاد|marital status|الحالة الاجتماعية/i.test(lower)) {
        signals.push({ type: 'neutral', message: 'Personal details (nationality/DOB) present — standard in MENA CVs', impact: 0 });
    } else {
        gaps.push('Consider adding nationality and personal details (standard practice in MENA CVs)');
    }

    // ── 8. Gulf-Specific Signals ────────────────────────────────────────────
    if (dominantMarket === 'gulf') {
        if (/iqama|residency|transferable|قابل للنقل/i.test(lower)) {
            signals.push({ type: 'positive', message: 'Transferable Iqama mentioned — strong signal for Gulf hiring', impact: 3 });
            scoreAdjustment += 3;
        } else {
            gaps.push('For Gulf market: mention Iqama status or visa type if applicable');
        }

        if (/\b(vat|zakat|ifrs|ias|saudi.*standard|uae.*tax)\b/i.test(lower)) {
            signals.push({ type: 'positive', message: 'Gulf regulatory knowledge (VAT/Zakat/IFRS) detected', impact: 2 });
            scoreAdjustment += 2;
        }
    }

    // ── 9. Egypt-Specific Signals ───────────────────────────────────────────
    if (dominantMarket === 'egypt') {
        if (EG_UNIVERSITIES.some(u => lower.includes(u))) {
            signals.push({ type: 'positive', message: 'Egyptian university education detected — recognized by local employers', impact: 1 });
            scoreAdjustment += 1;
        }

        if (/military.*exemp|تجنيد|خدمة عسكرية|معفى/i.test(lower)) {
            signals.push({ type: 'positive', message: 'Military service status mentioned — important for Egyptian male candidates', impact: 1 });
            scoreAdjustment += 1;
        } else if (dominantMarket === 'egypt') {
            gaps.push('Male candidates: mention military service status (exemption/completed) — required by Egyptian employers');
        }
    }

    // ── 10. Education Level for MENA ────────────────────────────────────────
    if (!hasEducation) {
        signals.push({ type: 'negative', message: 'No education section — critical gap for MENA hiring standards', impact: -3 });
        scoreAdjustment -= 3;
        gaps.push('Add education details — degree and institution required by most MENA employers');
    } else if (/phd|ph\.d|doctorate|دكتوراه/i.test(lower)) {
        signals.push({ type: 'positive', message: 'PhD qualification — highly valued in MENA academic and research roles', impact: 2 });
        scoreAdjustment += 2;
    }

    // ── 11. LinkedIn Profile ────────────────────────────────────────────────
    if (/linkedin\.com\//i.test(lower)) {
        signals.push({ type: 'positive', message: 'LinkedIn profile included — MENA recruiters heavily use LinkedIn', impact: 1 });
        scoreAdjustment += 1;
    } else {
        gaps.push('Add LinkedIn profile URL — MENA recruiters use LinkedIn as primary sourcing tool');
    }

    // ── 12. Clamp adjustment ─────────────────────────────────────────────────
    scoreAdjustment = Math.max(-10, Math.min(10, Math.round(scoreAdjustment)));

    // ── 13. MENA Readiness Score ─────────────────────────────────────────────
    const positiveSignals = signals.filter(s => s.type === 'positive').length;
    const negativeSignals = signals.filter(s => s.type === 'negative').length;
    const menaReadinessScore = Math.max(
        20,
        Math.min(100, Math.round(50 + positiveSignals * 8 - negativeSignals * 12 + scoreAdjustment * 2))
    );

    // ── 14. Salary Ranges ────────────────────────────────────────────────────
    const egpTable = SALARY_BENCHMARKS_EGP[track] || SALARY_BENCHMARKS_EGP.default;
    const usdTable = SALARY_BENCHMARKS_USD[track] || SALARY_BENCHMARKS_USD.default;
    const salaryRangeEGP = egpTable[estimatedLevel] || egpTable.mid;
    const salaryRangeUSD = usdTable[estimatedLevel] || usdTable.mid;

    // ── 15. Label ───────────────────────────────────────────────────────────
    const label =
        menaReadinessScore >= 80 ? 'Market Ready' :
        menaReadinessScore >= 60 ? 'Mostly Ready' :
        menaReadinessScore >= 40 ? 'Needs Improvement' : 'Not Market Ready';

    return {
        scoreAdjustment,
        estimatedLevel,
        salaryRangeEGP,
        salaryRangeUSD,
        menaReadinessScore,
        signals: signals.slice(0, 8),
        gaps: gaps.slice(0, 5),
        dominantMarket,
        label,
    };
}
