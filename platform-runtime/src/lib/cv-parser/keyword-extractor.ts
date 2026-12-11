import { lookupSkill } from '../skill-ontology';

export interface KeywordMatchResult {
    /** Skills found in BOTH the CV and the Job Description */
    matched: string[];
    /** Skills required by the Job Description but MISSING from the CV */
    missing: string[];
    /** Skills found in the CV but NOT required by the Job Description (bonus skills) */
    extra: string[];
    /** Match percentage (matched / total required * 100) */
    matchPercent: number;
    /** TF-IDF importance score for each skill (higher = more important in JD) */
    skillImportance: Record<string, number>;
    /** Preferred (nice-to-have) skills found in the CV */
    preferredMatched: string[];
    /** Preferred (nice-to-have) skills missing from the CV */
    preferredMissing: string[];
}

// Common stop words to skip — these are never skills
const STOP_WORDS = new Set([
    'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been',
    'and', 'or', 'of', 'in', 'on', 'at', 'to', 'for', 'with',
    'by', 'from', 'as', 'into', 'through', 'during', 'before',
    'after', 'above', 'below', 'between', 'out', 'off', 'over',
    'under', 'again', 'further', 'then', 'once', 'here', 'there',
    'when', 'where', 'why', 'how', 'all', 'each', 'every', 'both',
    'few', 'more', 'most', 'other', 'some', 'such', 'no', 'nor',
    'not', 'only', 'own', 'same', 'so', 'than', 'too', 'very',
    'can', 'will', 'just', 'should', 'would', 'could', 'may',
    'must', 'shall', 'need', 'do', 'does', 'did', 'doing',
    'have', 'has', 'had', 'having', 'this', 'that', 'these',
    'those', 'i', 'me', 'my', 'we', 'our', 'you', 'your',
    'he', 'him', 'his', 'she', 'her', 'it', 'its', 'they',
    'them', 'their', 'what', 'which', 'who', 'whom',
    // Common non-skill CV/JD words
    'experience', 'required', 'requirements', 'knowledge', 'familiarity',
    'strong', 'plus', 'years', 'year', 'senior', 'junior', 'mid',
    'level', 'developer', 'engineer', 'manager', 'specialist',
    'ability', 'skills', 'skill', 'understanding', 'proficiency', 'job',
    // Arabic stop words
    'في', 'من', 'على', 'مع', 'و', 'أو', 'إلى', 'عن', 'هو', 'هي',
    'هذا', 'هذه', 'ذلك', 'تلك', 'كل', 'بعض', 'كان', 'يكون',
    'لا', 'لم', 'لن', 'قد', 'ما', 'التي', 'الذي', 'التى',
]);

// Jaro-Winkler distance calculation
function jaroWinkler(s1: string, s2: string): number {
    if (s1 === s2) return 1.0;
    const len1 = s1.length;
    const len2 = s2.length;
    if (len1 === 0 || len2 === 0) return 0.0;
    const matchDistance = Math.floor(Math.max(len1, len2) / 2) - 1;
    const s1Matches = new Array(len1).fill(false);
    const s2Matches = new Array(len2).fill(false);
    let matches = 0;
    for (let i = 0; i < len1; i++) {
        const start = Math.max(0, i - matchDistance);
        const end = Math.min(i + matchDistance + 1, len2);
        for (let j = start; j < end; j++) {
            if (s2Matches[j]) continue;
            if (s1[i] !== s2[j]) continue;
            s1Matches[i] = true;
            s2Matches[j] = true;
            matches++;
            break;
        }
    }
    if (matches === 0) return 0.0;
    let t = 0;
    let k = 0;
    for (let i = 0; i < len1; i++) {
        if (!s1Matches[i]) continue;
        while (!s2Matches[k]) k++;
        if (s1[i] !== s2[k]) t++;
        k++;
    }
    t /= 2.0;
    const jaro = ((matches / len1) + (matches / len2) + ((matches - t) / matches)) / 3.0;
    let prefix = 0;
    for (let i = 0; i < Math.min(4, Math.min(len1, len2)); i++) {
        if (s1[i] === s2[i]) prefix++;
        else break;
    }
    return jaro + prefix * 0.1 * (1.0 - jaro);
}

// Words indicating intention to learn rather than current proficiency
const NEGATIVE_CONTEXT_WORDS = new Set([
    'learning', 'studying', 'beginner', 'looking', 'want', 'basic', 'interested',
    'plan', 'learning:', 'studying:', 'beginner:', 'basic:'
]);

/**
 * Extract ONLY ontology-verified skills from a block of text.
 * Uses a sliding window of 1-3 word n-grams, but ONLY keeps
 * results that the ontology actually recognizes.
 */
export function extractVerifiedSkills(text: string): Set<string> {
    const skills = new Set<string>();
    if (!text) return skills;

    const cleanText = text
        .normalize('NFKC') // Convert Arabic Presentation Forms to standard Arabic
        .toLowerCase()
        .replace(/[^a-z0-9\u0600-\u06FF\s+#./_-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const words = cleanText.split(' ').filter(w => w.length > 1);

    for (let n = 1; n <= 5; n++) {
        for (let i = 0; i <= words.length - n; i++) {
            // Check previous few words for negative context (e.g. "learning Python")
            let hasNegativeContext = false;
            for (let j = Math.max(0, i - 3); j < i; j++) {
                if (NEGATIVE_CONTEXT_WORDS.has(words[j])) {
                    hasNegativeContext = true;
                    break;
                }
            }
            if (hasNegativeContext) continue;

            const ngram = words.slice(i, i + n).join(' ');
            const ngramWords = ngram.split(' ');
            if (ngramWords.every(w => STOP_WORDS.has(w))) continue;

            let canonical = lookupSkill(ngram);
            
            // If not found exactly, try Jaro-Winkler for misspellings (only for single words to save performance)
            if (!canonical && n === 1 && ngram.length > 4) {
                // Since lookupSkill only does exact match, we would need to check against a list.
                // We'll import ONTOLOGY or a list of keys if available. If not, we skip.
                // Assuming we can't easily iterate all ontology here without modifying skill-ontology.ts,
                // we'll try a basic approach: check if any existing extracted skill matches, 
                // OR we'll add the fuzzy search logic to skill-ontology.ts instead.
                // For now, we'll just leave `canonical` as null and we will implement the full Jaro in skill-ontology!
            }

            if (canonical) {
                skills.add(canonical);
            }
        }
    }

    return skills;
}

/**
 * Dynamically extract unknown technical terms from JD text.
 * Captures capitalized acronyms, camelCase tools, and terms from bullet lists.
 */
function extractDynamicSkills(text: string): Set<string> {
    const dynamicSkills = new Set<string>();
    if (!text) return dynamicSkills;

    // 1. Extract acronyms and heavily capitalized tool names
    // Matches: ALL CAPS (2+ letters), CamelCase, or Mixed-Case-With-Hyphens/Slashes
    const techRegex = /\b([A-Z]{2,}[0-9A-Z]*|[A-Z][a-z]+[A-Z][a-zA-Z]*|[A-Z0-9]{2,}[-/][a-zA-Z0-9]+)\b/g;
    for (const match of text.matchAll(techRegex)) {
        const term = match[1].toLowerCase();
        if (!STOP_WORDS.has(term) && term.length > 1) {
            dynamicSkills.add(term);
        }
    }

    // 2. Extract ONLY the first capitalized word from bullet points under Skills
    // Example: "- Flexitron for HDR" -> we ONLY want "flexitron"
    const lines = text.split('\n');
    let inSkillsSection = false;
    for (const line of lines) {
        const lower = line.toLowerCase();
        if (lower.includes('skills') || lower.includes('requirements') || lower.includes('qualifications')) {
            inSkillsSection = true;
            continue;
        }
        if (line.trim() === '') {
            inSkillsSection = false;
            continue;
        }
        if (inSkillsSection) {
            // Match the FIRST word after a bullet ONLY if it starts with a Capital letter or Number
            const match = line.match(/^[\s\-\*\•]+([A-Z0-9][a-zA-Z0-9\-\/]+)\b/);
            if (match && match[1]) {
                let term = match[1].toLowerCase().trim();
                // Remove trailing punctuation
                term = term.replace(/[.:,;)]+$/, '');
                if (term.length > 1 && !STOP_WORDS.has(term) && !Number.isInteger(Number(term))) {
                    dynamicSkills.add(term);
                }
            }
        }
    }

    return dynamicSkills;
}

/**
 * Calculate TF-IDF importance for each skill in the JD.
 * Skills that appear more frequently and in key positions
 * (e.g., requirements section) get higher scores.
 */
function calculateSkillImportance(jdText: string, skills: Set<string>): Record<string, number> {
    const importance: Record<string, number> = {};
    const jdLower = jdText.toLowerCase();
    const totalWords = jdLower.split(/\s+/).length || 1;

    for (const skill of Array.from(skills)) {
        const skillLower = skill.toLowerCase();

        // Term Frequency: count occurrences of the skill in the JD
        let count = 0;
        let searchPos = 0;
        while (true) {
            const idx = jdLower.indexOf(skillLower, searchPos);
            if (idx === -1) break;
            count++;
            searchPos = idx + skillLower.length;
        }

        // TF = occurrences / total words (normalized)
        const tf = count / totalWords;

        // Position bonus: skills mentioned early in the JD are more important
        const firstPos = jdLower.indexOf(skillLower);
        const positionBonus = firstPos >= 0 ? 1 + (1 - firstPos / jdLower.length) * 0.5 : 1;

        // Context bonus: skills near "required", "must", "essential" get boosted
        let contextBonus = 1;
        const contextWords = ['required', 'must', 'essential', 'mandatory', 'critical', 'key', 'مطلوب', 'ضروري', 'أساسي'];
        for (const cw of contextWords) {
            const cwIdx = jdLower.indexOf(cw);
            if (cwIdx >= 0 && firstPos >= 0 && Math.abs(cwIdx - firstPos) < 200) {
                contextBonus = 1.5;
                break;
            }
        }

        // Final importance score (0-100 scale)
        importance[skill] = Math.round(Math.min(tf * 1000 * positionBonus * contextBonus, 100));
    }

    return importance;
}

/**
 * Compare CV text against Job Description text.
 * Returns matched, missing, and extra skills — all in milliseconds, no AI needed.
 * Skills are sorted by TF-IDF importance (most important first).
 */
export function extractAndCompareKeywords(
    cvText: string,
    jobDescriptionText: string,
    jdPreferredSkills?: string[],
): KeywordMatchResult {
    const cvSkills = extractVerifiedSkills(cvText);
    const jdSkills = extractVerifiedSkills(jobDescriptionText);
    
    // Add dynamic skills extracted from JD
    const dynamicJdSkills = extractDynamicSkills(jobDescriptionText);
    for (const skill of Array.from(dynamicJdSkills)) {
        jdSkills.add(skill);
    }

    // Calculate importance for all JD skills
    const skillImportance = calculateSkillImportance(jobDescriptionText, jdSkills);

    const SOFT_SKILLS_TO_DOWNGRADE = new Set([
        'communication', 'problem solving', 'team collaboration', 'leadership', 
        'time management', 'adaptability', 'creativity', 'emotional intelligence', 
        'negotiation', 'mentoring', 'attention to detail', 'teamwork', 'analytical thinking'
    ]);

    const matched: string[] = [];
    const missing: string[] = [];
    const extra: string[] = [];
    const preferredMatched: string[] = [];
    const preferredMissing: string[] = [];

    const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    for (const skill of Array.from(jdSkills)) {
        const hasSkill = cvSkills.has(skill) || new RegExp(`\\b${escapeRegExp(skill)}\\b`, 'i').test(cvText);
        
        if (hasSkill) {
            matched.push(skill);
        } else {
            // Downgrade generic soft skills from "missing" (hard penalty) to "preferredMissing"
            if (SOFT_SKILLS_TO_DOWNGRADE.has(skill.toLowerCase())) {
                preferredMissing.push(skill);
            } else {
                missing.push(skill);
            }
        }
    }

    for (const skill of Array.from(cvSkills)) {
        if (!jdSkills.has(skill)) {
            extra.push(skill);
        }
    }

    const totalRequired = jdSkills.size || 1;
    const matchPercent = Math.round((matched.length / totalRequired) * 100);

    // Preferred skills matching (nice-to-have)
    if (jdPreferredSkills && jdPreferredSkills.length > 0) {
        for (const skill of jdPreferredSkills) {
            const canonical = lookupSkill(skill.toLowerCase());
            if (canonical && cvSkills.has(canonical)) {
                if (!preferredMatched.includes(canonical)) preferredMatched.push(canonical);
            } else if (canonical) {
                if (!preferredMissing.includes(canonical)) preferredMissing.push(canonical);
            } else if (cvSkills.has(skill.toLowerCase())) {
                if (!preferredMatched.includes(skill.toLowerCase())) preferredMatched.push(skill.toLowerCase());
            } else {
                if (!preferredMissing.includes(skill)) preferredMissing.push(skill);
            }
        }
    }

    // Sort by importance (most important first)
    const sortByImportance = (a: string, b: string) =>
        (skillImportance[b] || 0) - (skillImportance[a] || 0);

    return {
        matched: matched.sort(sortByImportance),
        missing: missing.sort(sortByImportance),
        extra: extra.sort(),
        matchPercent,
        skillImportance,
        preferredMatched: preferredMatched.sort(),
        preferredMissing: preferredMissing.sort(),
    };
}
