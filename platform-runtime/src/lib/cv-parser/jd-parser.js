"use strict";
// ──────────────────────────────────────────────────────────────────────────────
// JD Parser — Structured extraction of Job Description requirements.
// Extracts: Required skills, nice-to-have skills, years, degree, work type,
//           job title, responsibilities, and benefits.
// ──────────────────────────────────────────────────────────────────────────────
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseJobDescription = parseJobDescription;
var skill_ontology_1 = require("@/lib/skill-ontology");
// ── Patterns ────────────────────────────────────────────────────────────────
var YEARS_RE = /(\d+)\+?\s*(?:years?|yrs?|سنو?ات?|سنة)\s*(?:of\s+)?(?:experience|خبرة)?/gi;
var DEGREE_PATTERNS = [
    { pattern: /\b(?:ph\.?d|doctorate|دكتوراه)\b/i, level: 'PhD' },
    { pattern: /\b(?:master'?s?|msc|m\.s\.|mba|ماجستير|ماستر)\b/i, level: 'Master' },
    { pattern: /\b(?:bachelor'?s?|bsc|b\.s\.|b\.a\.|بكالوريوس|ليسانس)\b/i, level: 'Bachelor' },
    { pattern: /\b(?:diploma|دبلوم|دبلومة)\b/i, level: 'Diploma' },
    { pattern: /\b(?:high school|ثانوية|ثانوي)\b/i, level: 'High School' },
];
var WORK_TYPE_PATTERNS = [
    { pattern: /\b(?:fully?\s*remote|remote\s*(?:only|work|position)|عن\s*بعد|ريموت)\b/i, type: 'remote' },
    { pattern: /\b(?:hybrid|هجين|هايبرد)\b/i, type: 'hybrid' },
    { pattern: /\b(?:on[\s-]?site|in[\s-]?office|من المقر|من مقر|حضوري)\b/i, type: 'onsite' },
];
var SENIORITY_PATTERNS = [
    { pattern: /\b(?:intern|internship|متدرب|تدريب)\b/i, level: 'intern' },
    { pattern: /\b(?:junior|jr\.?|entry[\s-]?level|مبتدئ|جونيور)\b/i, level: 'junior' },
    { pattern: /\b(?:mid[\s-]?(?:level|senior)?|intermediate|متوسط)\b/i, level: 'mid' },
    { pattern: /\b(?:senior|sr\.?|خبير|سينيور)\b/i, level: 'senior' },
    { pattern: /\b(?:lead|tech\s*lead|team\s*lead|قائد\s*فريق)\b/i, level: 'lead' },
    { pattern: /\b(?:manager|director|head\s*of|vp|مدير|رئيس)\b/i, level: 'manager' },
];
// ── Section Detection ────────────────────────────────────────────────────────
var REQUIRED_HEADERS = /(?:requirements?|qualifications?|must[\s-]?have|required|what (?:you|we) (?:need|require|expect)|المتطلبات|الشروط|المؤهلات)/i;
var NICE_HEADERS = /(?:nice[\s-]?to[\s-]?have|preferred|bonus|plus|good[\s-]?to[\s-]?have|desirable|يفضل|مميزات إضافية)/i;
var RESPONSIBILITY_HEADERS = /(?:responsibilities|duties|what you'?ll do|what you will do|role|your role|المسؤوليات|المهام|الوصف الوظيفي)/i;
var BENEFIT_HEADERS = /(?:benefits|perks|what we offer|compensation|المزايا|المميزات|نقدم لك)/i;
function splitIntoSections(text) {
    var lines = text.split('\n');
    var currentSection = 'general';
    var sections = { general: [], required: [], niceToHave: [], responsibilities: [], benefits: [] };
    for (var _i = 0, lines_1 = lines; _i < lines_1.length; _i++) {
        var line = lines_1[_i];
        var trimmed = line.trim();
        if (!trimmed)
            continue;
        // Detect section header changes
        if (REQUIRED_HEADERS.test(trimmed)) {
            currentSection = 'required';
            continue;
        }
        if (NICE_HEADERS.test(trimmed)) {
            currentSection = 'niceToHave';
            continue;
        }
        if (RESPONSIBILITY_HEADERS.test(trimmed)) {
            currentSection = 'responsibilities';
            continue;
        }
        if (BENEFIT_HEADERS.test(trimmed)) {
            currentSection = 'benefits';
            continue;
        }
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
// ── Skill Extraction from Text ──────────────────────────────────────────────
function extractSkillsFromText(text) {
    var skills = new Set();
    var words = text.toLowerCase().split(/[\s,;|•·\-–—/()[\]{}]+/).filter(Boolean);
    // Single words and bigrams/trigrams
    for (var i = 0; i < words.length; i++) {
        // Single word
        var s1 = (0, skill_ontology_1.lookupSkill)(words[i]);
        if (s1)
            skills.add(s1);
        // Bigram
        if (i + 1 < words.length) {
            var s2 = (0, skill_ontology_1.lookupSkill)("".concat(words[i], " ").concat(words[i + 1]));
            if (s2)
                skills.add(s2);
        }
        // Trigram
        if (i + 2 < words.length) {
            var s3 = (0, skill_ontology_1.lookupSkill)("".concat(words[i], " ").concat(words[i + 1], " ").concat(words[i + 2]));
            if (s3)
                skills.add(s3);
        }
    }
    return Array.from(skills);
}
// ── Job Title Extraction ──────────────────────────────────────────────────────
// Common job title keywords/patterns
var JOB_TITLE_KEYWORDS = [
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
var DESCRIPTION_INDICATORS = [
    /^s\s+/i, // Starts with "'s " (continuation)
    /^we\s+/i, // "We are..."
    /^they\s+/i, // "They require..."
    /^the\s+/i, // "The candidate..."
    /^this\s+/i, // "This role..."
    /^in\s+/i, // "In this position..."
    /^at\s+/i, // "At our company..."
    /^as\s+/i, // "As a member..."
    /^require/i, // "requires", "required"
    /^qualification/i, // "qualifications"
    /^responsibilit/i, // "responsibilities"
    /degree\s+(?:in|from)/i, // "degree in Computer Science"
    /bachelor|master|phd/i, // Education mentions
    /experience\s+(?:in|with)/i, // "experience in..."
    /looking\s+for/i, // "We are looking for..."
    /will\s+be\s+responsible/i, // Job description start
    /must\s+have/i, // Requirements start
    /should\s+have/i, // Requirements start
    /preferred|preferred/i, // Preferred qualifications
];
function isValidJobTitle(text) {
    var trimmed = text.trim().toLowerCase();
    // Reject emojis (section headers often have them)
    if (/[\u{1F300}-\u{1F9FF}]/u.test(text))
        return false;
    // Check for description indicators
    for (var _i = 0, DESCRIPTION_INDICATORS_1 = DESCRIPTION_INDICATORS; _i < DESCRIPTION_INDICATORS_1.length; _i++) {
        var indicator = DESCRIPTION_INDICATORS_1[_i];
        if (indicator.test(trimmed))
            return false;
    }
    // Must contain at least one job title keyword OR be short (2-4 words)
    var hasKeyword = JOB_TITLE_KEYWORDS.some(function (kw) { return trimmed.includes(kw); });
    var wordCount = trimmed.split(/\s+/).length;
    var isShortTitle = wordCount >= 2 && wordCount <= 6 && trimmed.length < 60;
    return hasKeyword || isShortTitle;
}
function extractJobTitle(text) {
    var lines = text.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    // Look for explicit job title patterns
    for (var _i = 0, _a = lines.slice(0, 15); _i < _a.length; _i++) { // Check first 15 lines
        var line = _a[_i];
        var titleMatch = line.match(/(?:job\s*title|position|role|title)[\s:–—\-]+(.{3,60})/i);
        if (titleMatch) {
            var candidate = titleMatch[1].trim();
            if (isValidJobTitle(candidate))
                return candidate;
        }
    }
    // Look for "hiring" patterns
    for (var _b = 0, _c = lines.slice(0, 10); _b < _c.length; _b++) {
        var line = _c[_b];
        var hiringMatch = line.match(/(?:we\s+(?:are\s+)?(?:hiring|seeking|looking\s+for)|\bhiring\b)[\s:]*(?:a|an|the)?\s*(.{3,60})/i);
        if (hiringMatch) {
            var candidate = hiringMatch[1].trim();
            if (isValidJobTitle(candidate))
                return candidate;
        }
    }
    // Look for numbered positions (e.g., "1. Senior Developer")
    for (var _d = 0, _e = lines.slice(0, 10); _d < _e.length; _d++) {
        var line = _e[_d];
        var numberedMatch = line.match(/^\d+[.\)]\s*(.{3,60})/i);
        if (numberedMatch) {
            var candidate = numberedMatch[1].trim();
            if (isValidJobTitle(candidate))
                return candidate;
        }
    }
    // Check first few non-empty lines - fallback to any reasonable line
    for (var _f = 0, _g = lines.slice(0, 8); _f < _g.length; _f++) {
        var line = _g[_f];
        var cleaned = line.replace(/^[-–—•·*▪►◆●○\s]+/, '').trim();
        // Must be reasonable length and not a description - be more lenient
        if (cleaned.length >= 3 && cleaned.length < 80) {
            // Skip if has emoji
            if (/[\u{1F300}-\u{1F9FF}]/u.test(cleaned))
                continue;
            // Skip if starts with description words
            var isDesc = false;
            for (var _h = 0, DESCRIPTION_INDICATORS_2 = DESCRIPTION_INDICATORS; _h < DESCRIPTION_INDICATORS_2.length; _h++) {
                var indicator = DESCRIPTION_INDICATORS_2[_h];
                if (indicator.test(cleaned.toLowerCase())) {
                    isDesc = true;
                    break;
                }
            }
            if (!isDesc)
                return cleaned;
        }
    }
    return ''; // Truly empty - no valid title found
}
// ── Bullet Point Extraction ──────────────────────────────────────────────────
function extractBulletPoints(text, maxPoints) {
    if (maxPoints === void 0) { maxPoints = 5; }
    var lines = text.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    var points = [];
    for (var _i = 0, lines_2 = lines; _i < lines_2.length; _i++) {
        var line = lines_2[_i];
        var cleaned = line.replace(/^[\-•·*▪▸►◆●○→✓✔☑\d.)\]]+\s*/, '').trim();
        if (cleaned.length > 10 && cleaned.length < 300) {
            points.push(cleaned);
        }
        if (points.length >= maxPoints)
            break;
    }
    return points;
}
// ── Main Export ──────────────────────────────────────────────────────────────
function parseJobDescription(jdText) {
    var text = jdText || '';
    var sections = splitIntoSections(text);
    // Extract years of experience (take the max found)
    var maxYears = 0;
    var match;
    var yearsRe = new RegExp(YEARS_RE.source, YEARS_RE.flags);
    while ((match = yearsRe.exec(text)) !== null) {
        var y = parseInt(match[1], 10);
        if (y > maxYears && y < 30)
            maxYears = y;
    }
    // Extract degree (take the highest found)
    var degree = '';
    for (var _i = 0, DEGREE_PATTERNS_1 = DEGREE_PATTERNS; _i < DEGREE_PATTERNS_1.length; _i++) {
        var _a = DEGREE_PATTERNS_1[_i], pattern = _a.pattern, level = _a.level;
        if (pattern.test(text)) {
            degree = level;
            break; // They are ordered from highest to lowest
        }
    }
    // Extract work type
    var workType = 'unspecified';
    for (var _b = 0, WORK_TYPE_PATTERNS_1 = WORK_TYPE_PATTERNS; _b < WORK_TYPE_PATTERNS_1.length; _b++) {
        var _c = WORK_TYPE_PATTERNS_1[_b], pattern = _c.pattern, type = _c.type;
        if (pattern.test(text)) {
            workType = type;
            break;
        }
    }
    // Extract seniority
    var seniority = 'unspecified';
    for (var _d = 0, SENIORITY_PATTERNS_1 = SENIORITY_PATTERNS; _d < SENIORITY_PATTERNS_1.length; _d++) {
        var _e = SENIORITY_PATTERNS_1[_d], pattern = _e.pattern, level = _e.level;
        if (pattern.test(text)) {
            seniority = level;
            break;
        }
    }
    // Extract skills from required section (fallback to general)
    var requiredText = sections.required || sections.general;
    var niceText = sections.niceToHave;
    var requiredSkills = extractSkillsFromText(requiredText);
    var niceToHaveSkills = extractSkillsFromText(niceText).filter(function (s) { return !requiredSkills.includes(s); });
    // If no skills found from sections, extract from entire text
    if (requiredSkills.length === 0) {
        var allSkills = extractSkillsFromText(text);
        requiredSkills.push.apply(requiredSkills, allSkills);
    }
    return {
        jobTitle: extractJobTitle(text),
        requiredSkills: requiredSkills,
        niceToHaveSkills: niceToHaveSkills,
        requiredYears: maxYears,
        requiredDegree: degree,
        workType: workType,
        responsibilities: extractBulletPoints(sections.responsibilities || sections.general, 5),
        benefits: extractBulletPoints(sections.benefits, 3),
        seniorityLevel: seniority,
    };
}
