// ──────────────────────────────────────────────────────────────────────────────
// JD Parser — Structured extraction of Job Description requirements.
// Extracts: Required skills, nice-to-have skills, years, degree, work type,
//           job title, responsibilities, and benefits.
// ──────────────────────────────────────────────────────────────────────────────

import { lookupSkill } from '@/lib/skill-ontology';

export interface ParsedJobDescription {
    jobTitle: string;
    requiredSkills: string[];
    preferredSkills: string[];   // nice-to-have / preferred (not strictly required)
    niceToHaveSkills: string[];  // legacy alias for preferredSkills
    requiredYears: number;
    requiredDegree: string;
    degreeIsPreferred: boolean; // true if JD says "preferred", "beneficial", "a plus"
    workType: string; // remote | hybrid | onsite | unspecified
    responsibilities: string[];
    benefits: string[];
    seniorityLevel: string; // junior | mid | senior | lead | manager | unspecified
}

// ── Patterns ────────────────────────────────────────────────────────────────

const YEARS_RE = /(\d+)(?:\s*(?:[-–—~]|to)\s*\d+)?\s*\+?\s*(?:years?|yrs?|سنو?ات?|سنة)\s*(?:of\s+)?(?:experience|خبرة)?/gi;

const DEGREE_PATTERNS = [
    { pattern: /\b(?:ph\.?d|doctorate|دكتوراه)\b/i, level: 'PhD' },
    { pattern: /\b(?:master'?s?|msc|m\.s\.|mba|ماجستير|ماستر)\b/i, level: 'Master' },
    { pattern: /\b(?:bachelor'?s?|bsc|b\.s\.|b\.a\.|بكالوريوس|ليسانس)\b/i, level: 'Bachelor' },
    { pattern: /\b(?:diploma|دبلوم|دبلومة)\b/i, level: 'Diploma' },
    { pattern: /\b(?:high school|ثانوية|ثانوي)\b/i, level: 'High School' },
];

const WORK_TYPE_PATTERNS = [
    { pattern: /\b(?:fully?\s*remote|remote\s*(?:only|work|position)|عن\s*بعد|ريموت)\b/i, type: 'remote' },
    { pattern: /\b(?:hybrid|هجين|هايبرد)\b/i, type: 'hybrid' },
    { pattern: /\b(?:on[\s-]?site|in[\s-]?office|من المقر|من مقر|حضوري)\b/i, type: 'onsite' },
];

const SENIORITY_PATTERNS = [
    { pattern: /\b(?:intern|internship|متدرب|تدريب)\b/i, level: 'intern' },
    { pattern: /\b(?:junior|jr\.?|entry[\s-]?level|مبتدئ|جونيور)\b/i, level: 'junior' },
    { pattern: /\b(?:mid[\s-]?(?:level|senior)?|intermediate|متوسط)\b/i, level: 'mid' },
    { pattern: /\b(?:senior|sr\.?|خبير|سينيور)\b/i, level: 'senior' },
    { pattern: /\b(?:lead|tech\s*lead|team\s*lead|قائد\s*فريق)\b/i, level: 'lead' },
    { pattern: /\b(?:manager|director|head\s*of|vp|مدير|رئيس)\b/i, level: 'manager' },
];

// ── Section Detection ────────────────────────────────────────────────────────

const REQUIRED_HEADERS = /(?:requirements?|qualifications?|must[\s-]?have|required|what (?:you|we) (?:need|require|expect)|المتطلبات|الشروط|المؤهلات)/i;
const NICE_HEADERS = /(?:nice[\s-]?to[\s-]?have|preferred|bonus|plus|good[\s-]?to[\s-]?have|desirable|يفضل|مميزات إضافية)/i;
const RESPONSIBILITY_HEADERS = /(?:responsibilities|duties|what you'?ll do|what you will do|role|your role|المسؤوليات|المهام|الوصف الوظيفي)/i;
const BENEFIT_HEADERS = /(?:benefits|perks|what we offer|compensation|المزايا|المميزات|نقدم لك)/i;

function splitIntoSections(text: string): { required: string; niceToHave: string; responsibilities: string; benefits: string; general: string } {
    const lines = text.split('\n');
    let currentSection: 'general' | 'required' | 'niceToHave' | 'responsibilities' | 'benefits' = 'general';
    const sections: Record<string, string[]> = { general: [], required: [], niceToHave: [], responsibilities: [], benefits: [] };

    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;

        // Detect section header changes
        if (REQUIRED_HEADERS.test(trimmed)) { currentSection = 'required'; continue; }
        if (NICE_HEADERS.test(trimmed)) { currentSection = 'niceToHave'; continue; }
        if (RESPONSIBILITY_HEADERS.test(trimmed)) { currentSection = 'responsibilities'; continue; }
        if (BENEFIT_HEADERS.test(trimmed)) { currentSection = 'benefits'; continue; }

        sections[currentSection].push(trimmed);
    }

    return {
        required: sections.required.join('\n'),
        niceToHave: sections.niceToHave.join('\n'),
        responsibilities: sections.responsibilities.join('\n'),
        benefits: sections.benefits.join('\n'),
        general: sections.general.join('\n'),
    };
}

// ── Inline Preferred vs Required Detection ──────────────────────────────────

const REQUIRED_MARKERS = /\b(?:required|must have|must|essential|mandatory|critical|necessary|key|core|primary|compulsory|obligatory|ضروري|مطلوب|أساسي|إجباري)\b/i;
const PREFERRED_MARKERS = /\b(?:preferred|preferable|a plus|plus|bonus|good to have|desirable|advantage|ideal|nice to have|beneficial|optional|يفضل|ميزة إضافية|إضافي)\b/i;

function classifyLineAsPreferred(text: string): boolean {
    return PREFERRED_MARKERS.test(text);
}

function classifyLineAsRequired(text: string): boolean {
    return REQUIRED_MARKERS.test(text);
}

function extractSkillsWithPreference(text: string): { required: string[]; preferred: string[] } {
    const lines = text.split(/[\n;|]/).map(l => l.trim()).filter(Boolean);
    const required = new Set<string>();
    const preferred = new Set<string>();

    for (const line of lines) {
        const skills = extractSkillsFromText(line);
        if (classifyLineAsPreferred(line)) {
            for (const s of skills) preferred.add(s);
        } else {
            for (const s of skills) required.add(s);
        }
    }

    // Fallback: if no inline markers, treat all as required
    if (required.size === 0 && preferred.size === 0) {
        const allSkills = extractSkillsFromText(text);
        for (const s of allSkills) required.add(s);
    }

    return {
        required: Array.from(required),
        preferred: Array.from(preferred),
    };
}

// ── Skill Extraction from Text ──────────────────────────────────────────────

function extractSkillsFromText(text: string): string[] {
    const skills = new Set<string>();
    const words = text.toLowerCase().split(/[\s,;|•·\-–—/()[\]{}]+/).filter(Boolean);

    // Single words up to 5-gram (sliding window +3 to +5)
    for (let i = 0; i < words.length; i++) {
        // Single word
        const s1 = lookupSkill(words[i]);
        if (s1) skills.add(s1);

        // Bigram
        if (i + 1 < words.length) {
            const s2 = lookupSkill(`${words[i]} ${words[i + 1]}`);
            if (s2) skills.add(s2);
        }

        // Trigram
        if (i + 2 < words.length) {
            const s3 = lookupSkill(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
            if (s3) skills.add(s3);
        }

        // 4-gram
        if (i + 3 < words.length) {
            const s4 = lookupSkill(`${words[i]} ${words[i + 1]} ${words[i + 2]} ${words[i + 3]}`);
            if (s4) skills.add(s4);
        }

        // 5-gram
        if (i + 4 < words.length) {
            const s5 = lookupSkill(`${words[i]} ${words[i + 1]} ${words[i + 2]} ${words[i + 3]} ${words[i + 4]}`);
            if (s5) skills.add(s5);
        }
    }

    return Array.from(skills);
}

// ── Job Title Extraction ──────────────────────────────────────────────────────

// Common job title keywords/patterns
const JOB_TITLE_KEYWORDS = [
    'engineer', 'developer', 'analyst', 'manager', 'director', 'lead', 'architect',
    'scientist', 'designer', 'consultant', 'specialist', 'coordinator', 'administrator',
    'technician', 'strategist', 'associate', 'assistant', 'intern', 'trainee',
    'officer', 'head', 'chief', 'vp', 'president', 'executive', 'staff',
    'product', 'project', 'program', 'data', 'software', 'systems', 'cloud',
    'devops', 'frontend', 'backend', 'fullstack', 'mobile', 'security', 'network',
    'database', 'marketing', 'sales', 'finance', 'hr', 'operations', 'research',
    'quality', 'support', 'customer', 'business', 'it', 'ai', 'machine learning',
    'bi', 'intelligence', 'scrum', 'agile', 'ux', 'ui', 'graphic', 'content',
    'social', 'digital', 'growth', 'acquisition', 'retention', 'performance'
];

// Words that indicate the line is NOT a job title
const DESCRIPTION_INDICATORS = [
    /^s\s+/i,                    // Starts with "'s " (continuation)
    /^we\s+/i,                  // "We are..."
    /^they\s+/i,                // "They require..."
    /^the\s+/i,                 // "The candidate..."
    /^this\s+/i,                // "This role..."
    /^in\s+/i,                  // "In this position..."
    /^at\s+/i,                  // "At our company..."
    /^as\s+/i,                  // "As a member..."
    /^require/i,                 // "requires", "required"
    /^qualification/i,          // "qualifications"
    /^responsibilit/i,          // "responsibilities"
    /degree\s+(?:in|from)/i,    // "degree in Computer Science"
    /bachelor|master|phd/i,     // Education mentions
    /experience\s+(?:in|with)/i, // "experience in..."
    /looking\s+for/i,          // "We are looking for..."
    /will\s+be\s+responsible/i, // Job description start
    /must\s+have/i,             // Requirements start
    /should\s+have/i,           // Requirements start
    /preferred|preferred/i,    // Preferred qualifications
];

function isValidJobTitle(text: string): boolean {
    const trimmed = text.trim().toLowerCase();
    
    // Reject emojis (section headers often have them)
    if (/[\u{1F300}-\u{1F9FF}]/u.test(text)) return false;
    
    // Check for description indicators
    for (const indicator of DESCRIPTION_INDICATORS) {
        if (indicator.test(trimmed)) return false;
    }
    
    // Must contain at least one job title keyword OR be short (2-4 words)
    const hasKeyword = JOB_TITLE_KEYWORDS.some(kw => trimmed.includes(kw));
    const wordCount = trimmed.split(/\s+/).length;
    const isShortTitle = wordCount >= 2 && wordCount <= 6 && trimmed.length < 60;
    
    return hasKeyword || isShortTitle;
}

function extractJobTitle(text: string): string {
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);

    // Look for explicit job title patterns
    for (const line of lines.slice(0, 15)) { // Check first 15 lines
        const titleMatch = line.match(/(?:job\s*title|position|role|title)[\s:–—\-]+(.{3,60})/i);
        if (titleMatch) {
            const candidate = titleMatch[1].trim();
            if (isValidJobTitle(candidate)) return candidate;
        }
    }

    // Look for "hiring" patterns
    for (const line of lines.slice(0, 10)) {
        const hiringMatch = line.match(/(?:we\s+(?:are\s+)?(?:hiring|seeking|looking\s+for)|\bhiring\b)[\s:]*(?:a|an|the)?\s*(.{3,60})/i);
        if (hiringMatch) {
            const candidate = hiringMatch[1].trim();
            if (isValidJobTitle(candidate)) return candidate;
        }
    }
    
    // Look for numbered positions (e.g., "1. Senior Developer")
    for (const line of lines.slice(0, 10)) {
        const numberedMatch = line.match(/^\d+[.\)]\s*(.{3,60})/i);
        if (numberedMatch) {
            const candidate = numberedMatch[1].trim();
            if (isValidJobTitle(candidate)) return candidate;
        }
    }

    // Check first few non-empty lines - fallback to any reasonable line
    for (const line of lines.slice(0, 8)) {
        const cleaned = line.replace(/^[-–—•·*▪►◆●○\s]+/, '').trim();
        // Must be reasonable length and not a description - be more lenient
        if (cleaned.length >= 3 && cleaned.length < 80) {
            // Skip if has emoji
            if (/[\u{1F300}-\u{1F9FF}]/u.test(cleaned)) continue;
            // Skip if starts with description words
            let isDesc = false;
            for (const indicator of DESCRIPTION_INDICATORS) {
                if (indicator.test(cleaned.toLowerCase())) { isDesc = true; break; }
            }
            if (!isDesc) return cleaned;
        }
    }

    return ''; // Truly empty - no valid title found
}

// ── Bullet Point Extraction ──────────────────────────────────────────────────

function extractBulletPoints(text: string, maxPoints: number = 5): string[] {
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    const points: string[] = [];

    for (const line of lines) {
        const cleaned = line.replace(/^[\-•·*▪▸►◆●○→✓✔☑\d.)\]]+\s*/, '').trim();
        if (cleaned.length > 10 && cleaned.length < 300) {
            points.push(cleaned);
        }
        if (points.length >= maxPoints) break;
    }

    return points;
}

// ── Main Export ──────────────────────────────────────────────────────────────

export function parseJobDescription(jdText: string): ParsedJobDescription {
    const text = jdText || '';
    const sections = splitIntoSections(text);

    // Extract years of experience (take the FIRST / MINIMUM found for ranges like "1-5 years")
    // Rationale: "1-5 years" means minimum 1 year required, not 5.
    let requiredYears = 0;
    let match: RegExpExecArray | null;
    const yearsRe = new RegExp(YEARS_RE.source, YEARS_RE.flags);
    while ((match = yearsRe.exec(text)) !== null) {
        const y = parseInt(match[1], 10);
        if (y > 0 && y < 30) {
            if (requiredYears === 0) {
                requiredYears = y;
            } else {
                // For ranges like "1-5", prefer the smaller number (minimum requirement)
                requiredYears = Math.min(requiredYears, y);
            }
        }
    }

    // Extract degree (take the highest found)
    let degree = '';
    for (const { pattern, level } of DEGREE_PATTERNS) {
        if (pattern.test(text)) {
            degree = level;
            break; // They are ordered from highest to lowest
        }
    }

    // Extract work type
    let workType = 'unspecified';
    for (const { pattern, type } of WORK_TYPE_PATTERNS) {
        if (pattern.test(text)) {
            workType = type;
            break;
        }
    }

    // Extract seniority
    let seniority = 'unspecified';
    for (const { pattern, level } of SENIORITY_PATTERNS) {
        if (pattern.test(text)) {
            seniority = level;
            break;
        }
    }

    // Extract skills from required section (fallback to general)
    const requiredText = sections.required || sections.general;
    const niceText = sections.niceToHave;

    // Use section-aware + inline-marker-aware extraction for preferred vs required
    const sectionRequired = extractSkillsWithPreference(requiredText);
    const sectionNice = niceText ? extractSkillsFromText(niceText) : [];

    let requiredSkills = sectionRequired.required;
    let preferredSkills = [
        ...sectionRequired.preferred,
        ...sectionNice.filter(s => !sectionRequired.required.includes(s)),
    ];

    // If no skills found from sections, extract from entire text with inline markers
    if (requiredSkills.length === 0 && preferredSkills.length === 0) {
        const allClassified = extractSkillsWithPreference(text);
        requiredSkills = allClassified.required;
        preferredSkills = allClassified.preferred;
    }

    // Deduplicate preferred against required
    preferredSkills = preferredSkills.filter(s => !requiredSkills.includes(s));

    // Detect if degree is "preferred" vs "required"
    const degreeIsPreferred = /\b(?:preferred|preferable|a plus|beneficial|advantage|ideal|nice to have|optional|يفضل|ميزة إضافية)\b/i.test(text);

    return {
        jobTitle: extractJobTitle(text),
        requiredSkills,
        preferredSkills,
        niceToHaveSkills: preferredSkills, // legacy alias
        requiredYears,
        requiredDegree: degree,
        degreeIsPreferred,
        workType,
        responsibilities: extractBulletPoints(sections.responsibilities || sections.general, 5),
        benefits: extractBulletPoints(sections.benefits, 3),
        seniorityLevel: seniority,
    };
}
