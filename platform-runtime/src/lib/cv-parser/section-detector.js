"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectCvSections = detectCvSections;
// Map of canonical section names to their Arabic/English regex patterns
// We use regex boundaries (\b) for English, but for Arabic we just check sub-string or looser boundaries.
var SECTION_HEADERS = {
    summary: /^(?:summary|profile|about\sme|about|objective|professional\ssummary|career\sobjective|executive\ssummary|الملخص|نبذة|عني|الهدف\sالمهني|ملخص\sتنفيذي)$/i,
    experience: /^(?:experience|work\sexperience|employment|employment\shistory|professional\sexperience|career\shistory|work\shistory|relevant\sexperience|الخبرات|الخبرة|الخبرة\sالعملية|التاريخ\sالوظيفي|تاريخ\sالتوظيف|الخبرة\sالمهنية)$/i,
    education: /^(?:education|academic\sbackground|studies|qualifications|academic\shistory|التعليم|الدراسة|المؤهلات|المؤهلات\sالعلمية|الخلفية\sالأكاديمية)$/i,
    skills: /^(?:skills|technical\sskills|core\scompetencies|expertise|proficiencies|technologies|hard\sskills|soft\sskills|المهارات|المهارات\sالتقنية|الكفاءات|مجالات\sالخبرة)$/i,
    projects: /^(?:projects?|personal\sprojects?|portfolio|key\sprojects?|side\sprojects?|المشاريع|مشاريع|معرض\sالأعمال)$/i,
    certifications: /^(?:certifications?|certificates?|licenses?|courses?|training|professional\sdevelopment|الشهادات|الشهادة|الرخص|دورات|دورات\sتدريبية|الشهادات\sالمهنية)$/i,
    languages: /^(?:languages?|اللغات|للغات)$/i,
};
/**
 * Detects if a given line is likely a section header.
 * Criteria: Short length, matches known keywords (ignoring surrounding symbols).
 */
function identifySection(line) {
    // Clean line: remove leading/trailing spaces, bullets, and common formatting symbols
    var cleanLine = line.replace(/^[\*\-\•\➢\>\s]+/, '').replace(/[\:\s]+$/, '').trim();
    // If line is too long, it's probably a sentence, not a header
    if (cleanLine.length > 40 || cleanLine.length === 0) {
        return null;
    }
    for (var _i = 0, _a = Object.entries(SECTION_HEADERS); _i < _a.length; _i++) {
        var _b = _a[_i], section = _b[0], regex = _b[1];
        if (regex.test(cleanLine)) {
            return section;
        }
    }
    return null;
}
/**
 * Parses raw CV text into structured sections locally without AI.
 * Runs in ~O(N) where N is number of lines, taking mere milliseconds.
 */
function detectCvSections(rawText) {
    var sections = {
        summary: '',
        experience: '',
        education: '',
        skills: '',
        projects: '',
        certifications: '',
        languages: '',
        unclassified: '',
    };
    if (!rawText)
        return sections;
    var lines = rawText.split(/\r?\n/);
    var currentSection = 'unclassified';
    for (var _i = 0, lines_1 = lines; _i < lines_1.length; _i++) {
        var line = lines_1[_i];
        var detectedSection = identifySection(line);
        if (detectedSection) {
            currentSection = detectedSection;
            // We usually don't need to append the header itself to the section content,
            // but keeping it doesn't hurt. We'll skip the header to keep content clean.
            continue;
        }
        // Add line to the currently active section
        // Only add if there is actual content or if we want to preserve paragraph spacing
        if (line.trim().length > 0) {
            sections[currentSection] += line + '\n';
        }
        else if (sections[currentSection].length > 0) {
            // Preserve intentional blank lines within a section
            sections[currentSection] += '\n';
        }
    }
    // Clean up trailing newlines
    for (var key in sections) {
        var k = key;
        sections[k] = sections[k].trim();
    }
    return sections;
}
