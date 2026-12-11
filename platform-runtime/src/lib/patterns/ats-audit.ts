/**
 * ATS Audit & Structure Validator
 * Ported and enhanced from old ATS engine (module/src/engines/ats.ts & text.ts)
 * 
 * Features:
 * - Point B: Section Detection, Standard Ordering Monotonicity, and Formatting Check
 * - Point C: Quantified Statements & Metrics Extraction (Bullet metrics & KPIs)
 */

export const ATS_SECTION_ORDER = ['contact', 'summary', 'skills', 'experience', 'education', 'projects'];

export interface AtsSectionPresence {
    contactInfo: boolean;
    professionalSummary: boolean;
    skills: boolean;
    workExperience: boolean;
    education: boolean;
    certificationsOrProjects: boolean;
}

export interface AtsAuditResult {
    sections: {
        presence: AtsSectionPresence;
        detectedOrder: string[];
        sectionOrderScore: number;
        missingSections: string[];
    };
    quantification: {
        quantifiedCount: number;
        totalAchievementLines: number;
        quantifiedRatio: number;
        score: number;
        sampleMetrics: string[];
    };
    formatting: {
        score: number;
        issues: string[];
    };
}

/**
 * Infer presence of required ATS sections from text
 */
export function inferSectionsFromText(cvText: string): AtsSectionPresence {
    const normalized = cvText.toLowerCase();
    return {
        contactInfo: /@/.test(normalized)
            || /linkedin\.com/.test(normalized)
            || /github\.com/.test(normalized)
            || /\b(phone|mobile|tel|cell)\b/i.test(normalized)
            || /(هاتف|موبايل|تليفون|تواصل|بيانات التواصل|الاتصال)/i.test(normalized)
            || /\b\d{3}[-.\s]?\d{3,4}[-.\s]?\d{4}\b/.test(normalized)
            || /\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/.test(normalized),
        professionalSummary: /(summary|profile|objective|about me|executive profile|executive summary|career summary|career objective|professional summary|ملخص|نبذة|الهدف المهني|الملخص المهني|نبذة عني)/i.test(normalized),
        skills: /(skills|technical skills|core skills|core competencies|competencies|technical expertise|technical proficiencies|key skills|tools and technologies|technologies|المهارات|مهارات|القدرات|التقنيات|أدوات)/i.test(normalized),
        workExperience: /(experience|work experience|professional experience|work history|employment|employment history|career history|relevant experience|الخبرات|الخبرة|الخبرة العملية|التاريخ المهني|العمل)/i.test(normalized),
        education: /(education|university|degree|college|academic|bachelor|master|phd|diploma|school|qualifications|academic background|التعليم|المؤهل|الجامعة|جامعة|كلية|بكالوريوس|ماجستير|دكتوراه|دبلوم)/i.test(normalized),
        certificationsOrProjects: /(projects|project|certification|certifications|certificates|portfolio|courses|training|licenses|key projects|المشاريع|مشاريع|الشهادات|شهادات|الدورات|أعمالي)/i.test(normalized),
    };
}

/**
 * Detect the order in which standard sections appear in the CV text
 */
export function detectSectionOrder(cvText: string): string[] {
    const lower = cvText.toLowerCase();
    
    const sectionHeaders: Array<{ key: string; regex: RegExp }> = [
        { key: 'contact', regex: /(?:contact|phone|email|linkedin|هاتف|تواصل|بيانات التواصل)/i },
        { key: 'summary', regex: /(?:professional\s+summary|career\s+objective|summary|profile|about\s+me|ملخص|نبذة|الهدف المهني|الملخص المهني)/i },
        { key: 'skills', regex: /(?:technical\s+skills|core\s+competencies|skills|tools\s+&\s+technologies|المهارات|مهارات)/i },
        { key: 'experience', regex: /(?:work\s+experience|professional\s+experience|employment\s+history|experience|الخبرات|الخبرة العملية)/i },
        { key: 'education', regex: /(?:education|academic\s+background|university|التعليم|المؤهل)/i },
        { key: 'projects', regex: /(?:projects|certifications|selected\s+projects|المشاريع|الشهادات)/i }
    ];

    const appearances: Array<{ key: string; index: number }> = [];

    for (const item of sectionHeaders) {
        const match = lower.search(item.regex);
        if (match >= 0) {
            appearances.push({ key: item.key, index: match });
        }
    }

    // Sort by appearance offset in text
    appearances.sort((a, b) => a.index - b.index);
    return appearances.map(a => a.key);
}

/**
 * Multiple Valid ATS Sequence Patterns across career levels and tracks
 * Eliminates false penalties for Students, Functional CVs, Academics, and Tech Specialists
 */
export const VALID_ATS_PATTERNS: string[][] = [
    // 1. Standard Chronological (Industry standard for corporate & mid/senior roles)
    ['contact', 'summary', 'skills', 'experience', 'education', 'projects'],
    // 2. Fresh Graduate / Student (Education prioritized before work history)
    ['contact', 'summary', 'education', 'skills', 'projects', 'experience'],
    // 3. Academic & Scientific (Research, Education & Publications first)
    ['contact', 'summary', 'education', 'experience', 'projects', 'skills'],
    // 4. Functional / Skills-Based (Skills & Projects showcase before work history)
    ['contact', 'summary', 'skills', 'projects', 'experience', 'education'],
    // 5. Technical Direct (Direct Skills & Experience)
    ['contact', 'skills', 'experience', 'projects', 'education'],
    // 6. Senior / Executive (Summary directly to Experience, then Skills/Education)
    ['contact', 'summary', 'experience', 'skills', 'education', 'projects'],
    // 7. Project-First / Portfolio (Projects prioritized)
    ['contact', 'summary', 'projects', 'skills', 'experience', 'education']
];

/**
 * Point B: Multi-Pattern Section Order Monotonicity Check
 * Tests the detected section order against multiple industry-standard layouts
 * and awards the highest matching score so no valid format is unfairly penalized.
 */
export function calculateSectionOrderScore(detectedOrder: string[]): number {
    if (!detectedOrder || detectedOrder.length < 3) return 85;

    let bestScore = 50;

    for (const pattern of VALID_ATS_PATTERNS) {
        const positions = pattern.map((section) => 
            detectedOrder.findIndex((item) => item.includes(section))
        );
        
        const usable = positions.filter((pos) => pos >= 0);
        if (usable.length < 3) continue;

        let monotonicPairs = 0;
        let totalPairs = 0;

        for (let i = 0; i < positions.length - 1; i++) {
            if (positions[i] < 0) continue;
            for (let j = i + 1; j < positions.length; j++) {
                if (positions[j] < 0) continue;
                totalPairs++;
                if (positions[i] <= positions[j]) {
                    monotonicPairs++;
                }
            }
        }

        if (totalPairs > 0) {
            const score = Math.round((monotonicPairs / totalPairs) * 100);
            if (score > bestScore) {
                bestScore = score;
            }
        }
    }

    return Math.max(70, Math.min(100, bestScore));
}

/**
 * Point C: Quantified Statements & Bullet Metrics Extractor
 * Identifies measurable achievements, business metrics, and KPIs in candidate experience
 */
export function countQuantifiedStatements(lines: string[]): {
    count: number;
    total: number;
    score: number;
    sampleMetrics: string[];
} {
    // 1. Broad action verbs & accomplishment indicators (English & Arabic)
    const impactVerbsPattern = /(?:\b(increased|reduced|decreased|improved|boosted|achieved|generated|built|delivered|scaled|saved|cut|automated|optimized|enhanced|accelerated|streamlined|spearheaded|orchestrated|launched|managed|led|designed|developed|architected|resolved|mentored|trained|maximized|outperformed|doubled|tripled|quadrupled|eliminated|prevented|exceeded|negotiated|contracted|raised|produced|transformed)\b|(زيادة|تحسين|تخفيض|تقليص|تطوير|بناء|إنجاز|أتمتة|توفير|قيادة|إدارة|قمت|حقق|رفع|خفض|وفّر))/i;

    const bulletRegex = /^[\s\u200E\u200F]*[-*\u2022\u25BA\u25AA\u2713\u2714\u2192\u00BB\d+[.)]]\s*/;

    const achievementLines = (lines || []).filter(line => {
        const trimmed = line.trim();
        return bulletRegex.test(trimmed) || impactVerbsPattern.test(trimmed);
    });

    // 2. Comprehensive metric expressions (English & Arabic)
    const metricPattern = new RegExp([
        // Percentages with or without context
        '(\\d+(?:\\.\\d+)?%(?:\\s*[a-zA-Z\u0600-\u06FF]+)?|\\b\\d+(?:\\.\\d+)?\\s*(?:بالمائة|بالمئة|بمعدل))',
        // Currency & Financial impact
        '([\\$€£]|(?:usd|egp|eur|gbp|sar|aed|جنيه|دولار|ريال|درهم)\\s*\\d+(?:,\\d+)*(?:\\.\\d+)?\\s*(?:k|m|million|billion|thousand|مليون|ألف)?)',
        // Multipliers & metric abbreviations
        '(\\b\\d+(?:\\.\\d+)?x\\b|\\b\\d+(?:k|m|b)\\+?\\b|\\d+\\s*(?:أضعاف|مرات))',
        // Time & latency reductions
        '(\\b\\d+\\+?\\s*(?:seconds|sec|ms|minutes|mins|hours|hrs|days|weeks|months|quarters|ثانية|ثوان|دقائق|ساعة|ساعات|أيام|شهور)\\b)',
        // Target entities / scale volumes
        '(\\b\\d+\\+?\\s*(?:users|clients|customers|students|teams|engineers|developers|projects|dashboards|queries|services|microservices|models|requests|endpoints|transactions|records|rows|datasets|pipelines|features|releases|deployments|tickets|issues|bugs|orders|sales|leads|مستخدم|عميل|مشروع|استعلام|طلب|مهندس|تطبيق)\\b)',
        // Cardinal rankings
        '(\\b(?:top\\s*\\d+%?|ranked\\s*#?\\d+|#1|first\\s*place|top\\s*3)\\b)',
        // General numeric impact (2 digits or more with plus or comma)
        '(\\b\\d{2,}(?:,\\d{3})*\\+?\\b)'
    ].join('|'), 'i');

    const matchedLines: string[] = [];
    for (const line of achievementLines) {
        if (metricPattern.test(line)) {
            matchedLines.push(line);
        }
    }

    const count = matchedLines.length;
    // Score based on industry ATS standards:
    // 3+ quantified achievements: 95% - 100%
    // 2 quantified achievements: 85%
    // 1 quantified achievement: 70%
    // 0: 45%
    const score = count >= 3 ? 95 : count >= 2 ? 85 : count === 1 ? 70 : 45;

    return {
        count,
        total: achievementLines.length,
        score,
        sampleMetrics: matchedLines.slice(0, 3)
    };
}

/**
 * Full ATS Structure, Order and Quantification Audit
 */
export function auditCvStructureAndMetrics(cvText: string): AtsAuditResult {
    const presence = inferSectionsFromText(cvText);
    const detectedOrder = detectSectionOrder(cvText);
    const orderScore = calculateSectionOrderScore(detectedOrder);

    const missingSections: string[] = [];
    if (!presence.contactInfo) missingSections.push('Contact Information');
    if (!presence.professionalSummary) missingSections.push('Professional Summary');
    if (!presence.skills) missingSections.push('Skills');
    if (!presence.workExperience) missingSections.push('Work Experience');
    if (!presence.education) missingSections.push('Education');

    const lines = cvText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const quant = countQuantifiedStatements(lines);

    const formattingIssues: string[] = [];
    let formatScore = 100;

    // Check for table artifacts
    if (/(\|---|\+---+)/.test(cvText)) {
        formatScore -= 10;
        formattingIssues.push('Table grid borders detected. May hinder older ATS parsers.');
    }

    // Check for excessive special characters
    const specialChars = (cvText.match(/[★■◆●▲▼]/g) || []).length;
    if (specialChars > 10) {
        formatScore -= 10;
        formattingIssues.push('Excessive non-standard decorative icons detected.');
    }

    return {
        sections: {
            presence,
            detectedOrder,
            sectionOrderScore: orderScore,
            missingSections
        },
        quantification: {
            quantifiedCount: quant.count,
            totalAchievementLines: quant.total,
            quantifiedRatio: quant.total > 0 ? Math.round((quant.count / quant.total) * 100) / 100 : 0,
            score: quant.score,
            sampleMetrics: quant.sampleMetrics
        },
        formatting: {
            score: Math.max(50, formatScore),
            issues: formattingIssues
        }
    };
}
