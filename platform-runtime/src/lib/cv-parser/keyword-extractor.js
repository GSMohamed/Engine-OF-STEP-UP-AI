"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractAndCompareKeywords = extractAndCompareKeywords;
var skill_ontology_1 = require("../skill-ontology");
// Common stop words to skip — these are never skills
var STOP_WORDS = new Set([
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
    'ability', 'skills', 'skill', 'understanding', 'proficiency',
    // Arabic stop words
    'في', 'من', 'على', 'مع', 'و', 'أو', 'إلى', 'عن', 'هو', 'هي',
    'هذا', 'هذه', 'ذلك', 'تلك', 'كل', 'بعض', 'كان', 'يكون',
    'لا', 'لم', 'لن', 'قد', 'ما', 'التي', 'الذي', 'التى',
]);
/**
 * Extract ONLY ontology-verified skills from a block of text.
 * Uses a sliding window of 1-3 word n-grams, but ONLY keeps
 * results that the ontology actually recognizes.
 */
function extractVerifiedSkills(text) {
    var skills = new Set();
    if (!text)
        return skills;
    var cleanText = text
        .toLowerCase()
        .replace(/[^a-z0-9\u0600-\u06FF\s+#./_-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    var words = cleanText.split(' ').filter(function (w) { return w.length > 1; });
    for (var n = 1; n <= 3; n++) {
        for (var i = 0; i <= words.length - n; i++) {
            var ngram = words.slice(i, i + n).join(' ');
            var ngramWords = ngram.split(' ');
            if (ngramWords.every(function (w) { return STOP_WORDS.has(w); }))
                continue;
            var canonical = (0, skill_ontology_1.lookupSkill)(ngram);
            if (canonical) {
                skills.add(canonical);
            }
        }
    }
    return skills;
}
/**
 * Calculate TF-IDF importance for each skill in the JD.
 * Skills that appear more frequently and in key positions
 * (e.g., requirements section) get higher scores.
 */
function calculateSkillImportance(jdText, skills) {
    var importance = {};
    var jdLower = jdText.toLowerCase();
    var totalWords = jdLower.split(/\s+/).length || 1;
    for (var _i = 0, _a = Array.from(skills); _i < _a.length; _i++) {
        var skill = _a[_i];
        var skillLower = skill.toLowerCase();
        // Term Frequency: count occurrences of the skill in the JD
        var count = 0;
        var searchPos = 0;
        while (true) {
            var idx = jdLower.indexOf(skillLower, searchPos);
            if (idx === -1)
                break;
            count++;
            searchPos = idx + skillLower.length;
        }
        // TF = occurrences / total words (normalized)
        var tf = count / totalWords;
        // Position bonus: skills mentioned early in the JD are more important
        var firstPos = jdLower.indexOf(skillLower);
        var positionBonus = firstPos >= 0 ? 1 + (1 - firstPos / jdLower.length) * 0.5 : 1;
        // Context bonus: skills near "required", "must", "essential" get boosted
        var contextBonus = 1;
        var contextWords = ['required', 'must', 'essential', 'mandatory', 'critical', 'key', 'مطلوب', 'ضروري', 'أساسي'];
        for (var _b = 0, contextWords_1 = contextWords; _b < contextWords_1.length; _b++) {
            var cw = contextWords_1[_b];
            var cwIdx = jdLower.indexOf(cw);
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
function extractAndCompareKeywords(cvText, jobDescriptionText) {
    var cvSkills = extractVerifiedSkills(cvText);
    var jdSkills = extractVerifiedSkills(jobDescriptionText);
    // Calculate importance for all JD skills
    var skillImportance = calculateSkillImportance(jobDescriptionText, jdSkills);
    var matched = [];
    var missing = [];
    var extra = [];
    for (var _i = 0, _a = Array.from(jdSkills); _i < _a.length; _i++) {
        var skill = _a[_i];
        if (cvSkills.has(skill)) {
            matched.push(skill);
        }
        else {
            missing.push(skill);
        }
    }
    for (var _b = 0, _c = Array.from(cvSkills); _b < _c.length; _b++) {
        var skill = _c[_b];
        if (!jdSkills.has(skill)) {
            extra.push(skill);
        }
    }
    var totalRequired = jdSkills.size || 1;
    var matchPercent = Math.round((matched.length / totalRequired) * 100);
    // Sort by importance (most important first)
    var sortByImportance = function (a, b) {
        return (skillImportance[b] || 0) - (skillImportance[a] || 0);
    };
    return {
        matched: matched.sort(sortByImportance),
        missing: missing.sort(sortByImportance),
        extra: extra.sort(),
        matchPercent: matchPercent,
        skillImportance: skillImportance,
    };
}
