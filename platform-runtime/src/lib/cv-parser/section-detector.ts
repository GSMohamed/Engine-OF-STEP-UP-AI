export interface ParsedCvSections {
    summary: string;
    experience: string;
    education: string;
    skills: string;
    projects: string;
    certifications: string;
    languages: string;
    unclassified: string; // The text at the top of the CV (often Name/Contact info)
}

// Map of canonical section names to their Arabic/English regex patterns
// Relaxed boundaries to catch variations like "Education and Qualifications" or "Professional Experience:"
const SECTION_HEADERS: Record<keyof Omit<ParsedCvSections, 'unclassified'>, RegExp> = {
    summary: /^(?:summary|profile|about\sme|about|objective|professional\ssummary|career\sobjective|executive\ssummary|personal\sstatement|who\sam\si|bio|الملخص|نبذة|عني|الهدف\sالمهني|ملخص\sتنفيذي|الملف\sالشخصي|الملف\sالشخصي\sالتنفيذي|ملخص|نبذة\sتعريفية|نبذة\sشخصية|يصخشلا\sفلملا)/i,
    experience: /^(?:experience|work\sexperience|employment|employment\shistory|professional\sexperience|career\shistory|work\shistory|relevant\sexperience|career\sbackground|previous\sroles|professional\sbackground|work\sbackground|clinical\sexperience|academic\sexperience|teaching\sexperience|research\sexperience|الخبرات|الخبرة|الخبرة\sالعملية|التاريخ\sالوظيفي|تاريخ\sالتوظيف|الخبرة\sالمهنية|الخبرات\sالمهنية|تأثير\sالمشاريع|الخبرة\sالأكاديمية|الخبرة\sالسريرية|خبرات\sالعمل|عيراشملا\sريثأت|ةراتخملا)/i,
    education: /^(?:education|academic\sbackground|studies|qualifications|academic\shistory|education\sand\squalifications|education\s\&\squalifications|academic\squalifications|degree|degrees|university|التعليم|الدراسة|المؤهلات|المؤهلات\sالعلمية|الخلفية\sالأكاديمية|الشهادات\sالعلمية|المؤهلات\sالأكاديمية|ميلعتلا|التحصيل\sالعلمي)/i,
    skills: /^(?:skills|technical\sskills|core\scompetencies|expertise|proficiencies|technologies|hard\sskills|soft\sskills|areas\sof\sexpertise|key\sskills|competencies|professional\sskills|computer\sskills|it\sskills|المهارات|المهارات\sالتقنية|الكفاءات|مجالات\sالخبرة|المهارات\sالأساسية|الخبرة\sالتقنية|المهارات\sالمهنية|المهارات\sالشخصية|مهارات|المهارات\sالحاسوبية|ةيساسلأا\sتاراهملا|ةينقتلا\sةربخلا)/i,
    projects: /^(?:projects?|personal\sprojects?|portfolio|key\sprojects?|side\sprojects?|academic\sprojects?|open\ssource|المشاريع|مشاريع|معرض\sالأعمال|المشاريع\sالأكاديمية|مشاريع\sسابقة|أعمال\sسابقة|عيراشملا)/i,
    certifications: /^(?:certifications?|certificates?|licenses?|courses?|training|professional\sdevelopment|accreditations?|workshops?|الشهادات|الشهادة|الرخص|دورات|دورات\sتدريبية|الشهادات\sالمهنية|ورش\sالعمل|التدريب|التطوير\sالمهني|الاعتمادات|تاداهشلا)/i,
    languages: /^(?:languages?|اللغات|للغات|اللغات\sالتي\sأجيدها|لغات|تاغللا)/i,
};

/**
 * Detects if a given line is likely a section header.
 * Criteria: Short length, matches known keywords (ignoring surrounding symbols).
 */
function identifySection(line: string): keyof Omit<ParsedCvSections, 'unclassified'> | null {
    // Clean line: remove leading/trailing spaces, bullets, and common formatting symbols
    const cleanLine = line.replace(/^[\*\-\•\➢\>\s]+/, '').replace(/[\:\s]+$/, '').trim();

    // If line is too long, it's probably a sentence, not a header
    if (cleanLine.length > 40 || cleanLine.length === 0) {
        return null;
    }

    for (const [section, regex] of Object.entries(SECTION_HEADERS)) {
        if (regex.test(cleanLine)) {
            return section as keyof Omit<ParsedCvSections, 'unclassified'>;
        }
    }

    return null;
}

/**
 * Normalizes spaced-letter headers produced by some PDF extractors.
 * e.g. "S U M M A R Y" → "SUMMARY", "E X P E R I E N C E" → "EXPERIENCE"
 * Only collapses lines where EVERY word is a single letter (typical for spaced headers).
 */
function normalizeSpacedLetters(text: string): string {
    return text.replace(/^((?:[A-Za-z\u0600-\u06FF]\s+){2,}[A-Za-z\u0600-\u06FF])$/gm, (match) => {
        // Remove all spaces between single-letter tokens
        return match.replace(/\s+/g, '');
    });
}

/**
 * Parses raw CV text into structured sections locally without AI.
 * Runs in ~O(N) where N is number of lines, taking mere milliseconds.
 */
export function detectCvSections(rawText: string): ParsedCvSections {
    const sections: ParsedCvSections = {
        summary: '',
        experience: '',
        education: '',
        skills: '',
        projects: '',
        certifications: '',
        languages: '',
        unclassified: '',
    };

    if (!rawText) return sections;

    // Normalize "S U M M A R Y" style spaced headers before splitting
    const normalizedText = normalizeSpacedLetters(rawText);
    const lines = normalizedText.split(/\r?\n/);
    let currentSection: keyof ParsedCvSections = 'unclassified';

    for (const line of lines) {
        const detectedSection = identifySection(line);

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
        } else if (sections[currentSection].length > 0) {
            // Preserve intentional blank lines within a section
            sections[currentSection] += '\n';
        }
    }

    // Clean up trailing newlines
    for (const key in sections) {
        const k = key as keyof ParsedCvSections;
        sections[k] = sections[k].trim();
    }

    return sections;
}
