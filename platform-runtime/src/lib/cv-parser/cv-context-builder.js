"use strict";
// ──────────────────────────────────────────────────────────────────────────────
// CV Context Builder — Produces a rich, structured contextual report from a
// CV by combining: Contact Extraction, Section Detection, Smart Summarization
// (TF-IDF sentence ranking), Experience/Education Parsing, and Skills+JD data.
//
// This report replaces raw CV text in the LLM prompt, giving the AI all the
// context it needs to produce high-quality advice — without the slow overhead
// of reading thousands of tokens of unstructured CV text.
// ──────────────────────────────────────────────────────────────────────────────
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildCvContext = buildCvContext;
exports.generateContextualReport = generateContextualReport;
var contact_extractor_1 = require("./contact-extractor");
var jd_parser_1 = require("./jd-parser");
var section_detector_1 = require("./section-detector");
var date_parser_1 = require("./date-parser");
var keyword_extractor_1 = require("./keyword-extractor");
var scoring_engine_1 = require("./scoring-engine");
var template_engine_1 = require("./template-engine");
var ml_predictor_1 = require("./ml-predictor");
// ── TF-IDF Sentence Scoring (using `natural`) ──────────────────────────────
var TfIdf = null;
try {
    var natural = require('natural');
    TfIdf = natural.TfIdf;
}
catch (_a) {
    // If `natural` is not installed, fall back to simple extraction
}
/**
 * Uses TF-IDF to rank sentences by importance relative to the JD context.
 * Returns the top N most relevant sentences.
 */
function extractTopSentences(text, contextText, topN) {
    if (topN === void 0) { topN = 3; }
    if (!text || text.trim().length < 20)
        return [];
    var sentences = text
        .split(/[.!?。؟\n]/)
        .map(function (s) { return s.trim(); })
        .filter(function (s) { return s.length > 15 && s.length < 300; });
    if (sentences.length <= topN)
        return sentences;
    if (TfIdf) {
        try {
            var tfidf_1 = new TfIdf();
            // Add the JD as the reference document (index 0)
            tfidf_1.addDocument(contextText || '');
            // Score each sentence against the JD context
            var scored = sentences.map(function (sentence) {
                var score = 0;
                var words = sentence.toLowerCase().split(/\s+/);
                for (var _i = 0, words_1 = words; _i < words_1.length; _i++) {
                    var word = words_1[_i];
                    if (word.length > 2) {
                        score += tfidf_1.tfidf(word, 0);
                    }
                }
                return { sentence: sentence, score: score };
            });
            scored.sort(function (a, b) { return b.score - a.score; });
            return scored.slice(0, topN).map(function (s) { return s.sentence; });
        }
        catch (_a) {
            // Fall through to simple extraction
        }
    }
    // Fallback: return the first N sentences
    return sentences.slice(0, topN);
}
function parseExperienceEntries(experienceText) {
    if (!experienceText || experienceText.trim().length < 10)
        return [];
    var entries = [];
    var lines = experienceText.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    // Pattern for detecting job title lines (usually contain a title + company, sometimes with dates)
    var titleLineRe = /^(.+?)(?:\s+(?:at|@|–|-|—|,|\|)\s+(.+?))?(?:\s*[\(|\[]?\s*(\d{4}\s*[-–—]\s*(?:\d{4}|present|current|الآن|حالي)))?$/i;
    var dateRe = /(\d{4})\s*[-–—]\s*(\d{4}|present|current|الآن|حالي)/i;
    var current = null;
    for (var _i = 0, lines_1 = lines; _i < lines_1.length; _i++) {
        var line = lines_1[_i];
        var dateMatch = line.match(dateRe);
        var isBullet = /^[\-•·*▪▸►◆●○→✓✔☑]/.test(line);
        if (dateMatch && !isBullet) {
            // This looks like a new entry header
            if (current)
                entries.push(current);
            var cleanedLine = line.replace(dateRe, '').replace(/[\-–—|,]/g, ' ').replace(/\s+/g, ' ').trim();
            var parts = cleanedLine.split(/\s+(?:at|@|in|في|بشركة)\s+/i);
            current = {
                title: parts[0] || cleanedLine,
                company: parts[1] || '',
                period: dateMatch[0],
                highlights: [],
            };
        }
        else if (current && isBullet) {
            var cleaned = line.replace(/^[\-•·*▪▸►◆●○→✓✔☑]+\s*/, '').trim();
            if (cleaned.length > 10)
                current.highlights.push(cleaned);
        }
        else if (!current && !isBullet && line.length > 10 && line.length < 100) {
            // Might be a title line without a clear date
            current = { title: line, company: '', period: '', highlights: [] };
        }
    }
    if (current)
        entries.push(current);
    return entries.slice(0, 5); // Max 5 most recent entries
}
function parseEducationEntries(educationText) {
    if (!educationText || educationText.trim().length < 10)
        return [];
    var entries = [];
    var lines = educationText.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    var degreeRe = /(?:ph\.?d|doctorate|master'?s?|msc|mba|bachelor'?s?|bsc|b\.s\.|b\.a\.|diploma|دكتوراه|ماجستير|بكالوريوس|ليسانس|دبلوم)/i;
    var yearRe = /(\d{4})/;
    for (var _i = 0, lines_2 = lines; _i < lines_2.length; _i++) {
        var line = lines_2[_i];
        if (degreeRe.test(line) || /university|college|جامعة|كلية|معهد/i.test(line)) {
            var yearMatch = line.match(yearRe);
            var degreeMatch = line.match(degreeRe);
            entries.push({
                degree: degreeMatch ? degreeMatch[0] : '',
                field: line.replace(degreeRe, '').replace(yearRe, '').replace(/[\-–—|,()[\]]/g, ' ').replace(/\s+/g, ' ').trim(),
                institution: '',
                year: yearMatch ? yearMatch[1] : '',
            });
        }
    }
    return entries.slice(0, 3);
}
function buildCvContext(cvText, jobDescription, semanticBoost) {
    // 1. Contact extraction
    var contact = (0, contact_extractor_1.extractContactInfo)(cvText);
    // 2. JD parsing
    var parsedJD = (0, jd_parser_1.parseJobDescription)(jobDescription);
    // 3. Section detection
    var sections = (0, section_detector_1.detectCvSections)(cvText);
    // 4. Experience calculation (pass the full text so explicit regex matching can search the Summary too)
    var yearsOfExperience = (0, date_parser_1.calculateYearsOfExperience)(cvText);
    // 5. Experience and Education parsing
    var experienceEntries = parseExperienceEntries(sections.experience);
    var educationEntries = parseEducationEntries(sections.education);
    // 6. Keyword comparison
    var fullCvText = [sections.summary, sections.experience, sections.skills].filter(Boolean).join('\n');
    var keywords = (0, keyword_extractor_1.extractAndCompareKeywords)(fullCvText, jobDescription);
    // 7. Scoring
    var requiredYears = parsedJD.requiredYears;
    var score = (0, scoring_engine_1.calculateScore)({
        keywordMatch: keywords,
        calculatedYearsOfExperience: yearsOfExperience,
        requiredYearsOfExperience: requiredYears,
        hasEducation: sections.education.length > 0,
        hasSummary: sections.summary.length > 0,
        semanticBoost: semanticBoost,
    });
    // 8. Layer 3: ML Prediction
    var mlPrediction = (0, ml_predictor_1.predictCategoryHeuristic)((0, ml_predictor_1.extractMlFeatures)(fullCvText));
    var mlMatchScore = (0, ml_predictor_1.calculateMlMatchScore)(fullCvText, jobDescription, score.totalScore);
    // 9. Feedback
    var feedback = (0, template_engine_1.generateFeedback)({
        score: score,
        keywords: keywords,
        yearsOfExperience: yearsOfExperience,
        requiredYearsOfExperience: requiredYears,
        hasSummary: sections.summary.length > 0,
        hasEducation: sections.education.length > 0,
    });
    // 9. TF-IDF ranked summaries
    var summarySentences = extractTopSentences(sections.summary, jobDescription, 2);
    var experienceHighlights = extractTopSentences(sections.experience, jobDescription, 4);
    var projectHighlights = extractTopSentences(sections.projects || '', jobDescription, 2);
    return {
        contact: contact,
        parsedJD: parsedJD,
        sections: sections,
        yearsOfExperience: yearsOfExperience,
        experienceEntries: experienceEntries,
        educationEntries: educationEntries,
        keywords: keywords,
        score: score,
        feedback: feedback,
        summarySentences: summarySentences,
        experienceHighlights: experienceHighlights,
        projectHighlights: projectHighlights,
        mlPrediction: mlPrediction,
        mlMatchScore: mlMatchScore,
    };
}
// ── Report Generator (produces the text sent to the LLM) ────────────────────
function generateContextualReport(ctx, semanticResult) {
    var _a, _b;
    var lines = [];
    lines.push('=== PRE-COMPUTED ANALYSIS (use as primary data source) ===');
    lines.push('');
    // ── Candidate Info ──
    lines.push("Candidate: ".concat(ctx.contact.name || 'N/A'));
    if (ctx.contact.location)
        lines.push("Location: ".concat(ctx.contact.location));
    lines.push('');
    // ── Scores ──
    lines.push("Overall Score: ".concat(ctx.score.totalScore, "/100 (Grade: ").concat(ctx.score.grade, ")"));
    lines.push("Skills Score: ".concat(ctx.score.breakdown.skillsScore, "/40"));
    lines.push("Experience Score: ".concat(ctx.score.breakdown.experienceScore, "/30"));
    lines.push("Keyword Match: ".concat(ctx.score.breakdown.keywordScore, "/20"));
    lines.push("CV Structure: ".concat(ctx.score.breakdown.structureScore, "/10"));
    if (ctx.score.breakdown.semanticBoost)
        lines.push("Semantic Boost: +".concat(ctx.score.breakdown.semanticBoost, "/15"));
    lines.push('');
    // ── Experience ──
    lines.push("Years of Experience: ".concat(ctx.yearsOfExperience, " (Required: ").concat(ctx.parsedJD.requiredYears > 0 ? ctx.parsedJD.requiredYears : 'Not specified', ")"));
    if (ctx.experienceEntries.length > 0) {
        lines.push('Recent Positions:');
        for (var _i = 0, _c = ctx.experienceEntries.slice(0, 3); _i < _c.length; _i++) {
            var entry = _c[_i];
            var parts = [entry.title, entry.company, entry.period].filter(Boolean);
            lines.push("  \u2022 ".concat(parts.join(' — ')));
            if (entry.highlights.length > 0) {
                lines.push("    Key: ".concat(entry.highlights.slice(0, 2).join('; ')));
            }
        }
    }
    lines.push('');
    // ── Education ──
    if (ctx.educationEntries.length > 0) {
        lines.push('Education:');
        for (var _d = 0, _e = ctx.educationEntries; _d < _e.length; _d++) {
            var edu = _e[_d];
            lines.push("  \u2022 ".concat([edu.degree, edu.field, edu.year].filter(Boolean).join(' — ')));
        }
        lines.push('');
    }
    // ── Skills ──
    lines.push("Matched Skills (".concat(ctx.keywords.matched.length, "): ").concat(ctx.keywords.matched.join(', ')));
    lines.push("Missing Skills (".concat(ctx.keywords.missing.length, "): ").concat(ctx.keywords.missing.join(', ')));
    lines.push("Extra Skills (".concat(ctx.keywords.extra.length, "): ").concat(ctx.keywords.extra.join(', ')));
    lines.push("Skill Match: ".concat(ctx.keywords.matchPercent, "%"));
    lines.push('');
    // ── JD Requirements ──
    if (ctx.parsedJD.jobTitle)
        lines.push("Target Role: ".concat(ctx.parsedJD.jobTitle));
    if (ctx.parsedJD.seniorityLevel !== 'unspecified')
        lines.push("Seniority: ".concat(ctx.parsedJD.seniorityLevel));
    if (ctx.parsedJD.requiredDegree)
        lines.push("Required Degree: ".concat(ctx.parsedJD.requiredDegree));
    if (ctx.parsedJD.workType !== 'unspecified')
        lines.push("Work Type: ".concat(ctx.parsedJD.workType));
    if (ctx.parsedJD.niceToHaveSkills.length > 0)
        lines.push("Nice-to-Have Skills: ".concat(ctx.parsedJD.niceToHaveSkills.join(', ')));
    if (ctx.parsedJD.responsibilities.length > 0) {
        lines.push("Key Responsibilities: ".concat(ctx.parsedJD.responsibilities.slice(0, 3).join('; ')));
    }
    lines.push('');
    // ── CV Highlights (TF-IDF ranked & Additional Sections) ──
    if (ctx.summarySentences.length > 0) {
        lines.push("Candidate Summary: ".concat(ctx.summarySentences.join('. ')));
    }
    if (ctx.experienceHighlights.length > 0) {
        lines.push("Key Experience Highlights: ".concat(ctx.experienceHighlights.join('; ')));
    }
    // Add explicitly requested extra sections (truncated to keep it lightweight but informative)
    if (ctx.sections.projects && ctx.sections.projects.length > 10) {
        lines.push("Projects Section: ".concat(ctx.sections.projects.substring(0, 400).replace(/\n/g, ' - '), "..."));
    }
    if (ctx.sections.certifications && ctx.sections.certifications.length > 10) {
        lines.push("Certifications: ".concat(ctx.sections.certifications.substring(0, 300).replace(/\n/g, ' - ')));
    }
    // Although education is parsed above, the raw text often contains thesis/honors info not captured by the simple regex parser
    if (ctx.sections.education && ctx.sections.education.length > 10) {
        lines.push("Education Details: ".concat(ctx.sections.education.substring(0, 300).replace(/\n/g, ' - ')));
    }
    lines.push('');
    // ── Semantic Matching ──
    if (semanticResult) {
        lines.push("Global Semantic Similarity: ".concat(semanticResult.globalSimilarity, "%"));
        if (semanticResult.summaryFit)
            lines.push("Summary-Job Fit: ".concat(semanticResult.summaryFit, "%"));
        if (((_a = semanticResult.partialSkillMatches) === null || _a === void 0 ? void 0 : _a.length) > 0) {
            lines.push("Partial Skill Matches: ".concat(semanticResult.partialSkillMatches.map(function (p) { return "".concat(p.skill, "(").concat(p.similarity, "%)"); }).join(', ')));
        }
        if (((_b = semanticResult.experienceRelevance) === null || _b === void 0 ? void 0 : _b.length) > 0) {
            lines.push("Experience Relevance: ".concat(semanticResult.experienceRelevance.map(function (e) { return "".concat(e.text.slice(0, 40), "...(").concat(e.similarity, "%)"); }).join(' | ')));
        }
        lines.push('');
    }
    // ── Layer 3: ML Predictions ──
    if (ctx.mlPrediction) {
        lines.push("[ML Layer 3] Predicted Category: ".concat(ctx.mlPrediction.predictedCategory));
        lines.push("[ML Layer 3] Confidence: ".concat(Math.round(ctx.mlPrediction.confidence), "%"));
        if (ctx.mlMatchScore) {
            lines.push("[ML Layer 3] Category Match: ".concat(Math.round(ctx.mlMatchScore.categoryMatch), "%"));
            lines.push("[ML Layer 3] Skill Match: ".concat(Math.round(ctx.mlMatchScore.skillMatch), "%"));
            lines.push("[ML Layer 3] Experience Match: ".concat(Math.round(ctx.mlMatchScore.experienceMatch), "%"));
            lines.push("[ML Layer 3] Education Match: ".concat(Math.round(ctx.mlMatchScore.educationMatch), "%"));
        }
        lines.push('');
    }
    // ── Feedback ──
    lines.push("Strengths: ".concat(ctx.feedback.strengths.join(' | ')));
    lines.push("Weaknesses: ".concat(ctx.feedback.weaknesses.join(' | ')));
    lines.push("Tips: ".concat(ctx.feedback.tips.join(' | ')));
    lines.push("Verdict: ".concat(ctx.feedback.verdict));
    lines.push('===');
    return lines.join('\n');
}
