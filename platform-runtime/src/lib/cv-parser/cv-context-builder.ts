// ──────────────────────────────────────────────────────────────────────────────
// CV Context Builder — Produces a rich, structured contextual report from a
// CV by combining: Contact Extraction, Section Detection, Smart Summarization
// (TF-IDF sentence ranking), Experience/Education Parsing, and Skills+JD data.
//
// This report replaces raw CV text in the LLM prompt, giving the AI all the
// context it needs to produce high-quality advice — without the slow overhead
// of reading thousands of tokens of unstructured CV text.
// ──────────────────────────────────────────────────────────────────────────────

import { extractContactInfo, type ContactInfo } from './contact-extractor';
import { parseJobDescription, type ParsedJobDescription } from './jd-parser';
import { detectCvSections } from './section-detector';
import { calculateYearsOfExperience } from './experience-evaluator';
import { extractAndCompareKeywords, type KeywordMatchResult } from './keyword-extractor';
import { calculateScore, type ScoringResult } from './scoring-engine';
import { generateFeedback, type TemplateOutput } from './template-engine';
import { extractMlFeatures, predictCategoryHeuristic, calculateMlMatchScore, type MlPrediction, type MatchScoreResult } from './ml-predictor';
import { runRuleBasedSemanticBridge, type RuleBasedBridgeResult } from './rule-based-semantic-bridge';

// ── TF-IDF Sentence Scoring (using `natural`) ──────────────────────────────

let TfIdf: any = null;
try {
    const natural = require('natural');
    TfIdf = natural.TfIdf;
} catch {
    // If `natural` is not installed, fall back to simple extraction
}

/**
 * Uses TF-IDF to rank sentences by importance relative to the JD context.
 * Returns the top N most relevant sentences.
 */
function extractTopSentences(text: string, contextText: string, topN: number = 3): string[] {
    if (!text || text.trim().length < 20) return [];

    const sentences = text
        .split(/[.!?。؟\n]/)
        .map(s => s.trim())
        .filter(s => s.length > 15 && s.length < 300);

    if (sentences.length <= topN) return sentences;

    if (TfIdf) {
        try {
            const tfidf = new TfIdf();
            // Add the JD as the reference document (index 0)
            tfidf.addDocument(contextText || '');

            // Score each sentence against the JD context
            const scored = sentences.map(sentence => {
                let score = 0;
                const words = sentence.toLowerCase().split(/\s+/);
                for (const word of words) {
                    if (word.length > 2) {
                        score += tfidf.tfidf(word, 0);
                    }
                }
                return { sentence, score };
            });

            scored.sort((a, b) => b.score - a.score);
            return scored.slice(0, topN).map(s => s.sentence);
        } catch {
            // Fall through to simple extraction
        }
    }

    // Fallback: return the first N sentences
    return sentences.slice(0, topN);
}

// ── Domain Clarity Score ────────────────────────────────────────────────────

interface DomainSignal {
    keywords: string[];
    domain: string;
}

const DOMAIN_SIGNALS: DomainSignal[] = [
    { domain: 'tech', keywords: ['developer', 'programmer', 'software', 'web', 'mobile', 'data', 'devops', 'frontend', 'backend', 'fullstack', 'مبرمج', 'مطور', 'برمجة'] },
    { domain: 'medical', keywords: ['medicine', 'medical', 'doctor', 'physician', 'nursing', 'pharmacy', 'pharmacist', 'طب', 'طبيب', 'صيدلة', 'تمريض'] },
    { domain: 'marketing', keywords: ['marketing', 'social media', 'seo', 'content', 'تسويق', 'محتوى'] },
    { domain: 'finance', keywords: ['finance', 'accounting', 'banking', 'investment', 'محاسب', 'محاسبة', 'مالية', 'بنوك'] },
    { domain: 'hr', keywords: ['human resources', 'hr', 'recruitment', 'recruiter', 'موارد بشرية', 'توظيف'] },
    { domain: 'design', keywords: ['designer', 'graphic', 'ui', 'ux', 'مصمم', 'تصميم'] },
    { domain: 'education', keywords: ['teacher', 'teaching', 'professor', 'مدرس', 'تدريس', 'أستاذ'] },
    { domain: 'legal', keywords: ['lawyer', 'attorney', 'legal', 'law', 'محامي', 'قانون', 'محاماة'] },
    { domain: 'customer_service', keywords: ['customer service', 'call center', 'help desk', 'bpo', 'خدمة عملاء', 'مركز اتصال'] },
    { domain: 'hospitality', keywords: ['chef', 'restaurant', 'hotel', 'hospitality', 'فندق', 'مطعم', 'ضيافة', 'شيف'] },
    { domain: 'sales', keywords: ['sales', 'business development', 'account executive', 'مبيعات', 'تطوير أعمال'] },
];

function detectDomainHits(text: string): Map<string, number> {
    const lower = text.toLowerCase();
    const hits = new Map<string, number>();
    for (const signal of DOMAIN_SIGNALS) {
        let count = 0;
        for (const kw of signal.keywords) {
            const re = new RegExp('\\b' + kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'gi');
            const matches = lower.match(re);
            if (matches) count += matches.length;
        }
        if (count > 0) hits.set(signal.domain, count);
    }
    return hits;
}

/**
 * Calculates how clearly the CV communicates its primary domain.
 * Score 0-100. Higher = clearer domain focus.
 * Medium impact as additional informational signal.
 */
function calculateDomainClarityScore(
    cvText: string,
    sections: ReturnType<typeof detectCvSections>,
): number {
    const sectionTexts = [
        sections.summary,
        sections.skills,
        sections.experience,
        sections.education,
    ].filter(Boolean);

    const fullHits = detectDomainHits(cvText);
    const sectionHits = sectionTexts.map(t => detectDomainHits(t));

    if (fullHits.size === 0) return 20; // No domain signals at all

    // Find dominant domain
    let maxHits = 0;
    let dominantDomain = '';
    for (const [domain, count] of fullHits) {
        if (count > maxHits) {
            maxHits = count;
            dominantDomain = domain;
        }
    }

    // How many sections mention the dominant domain?
    let sectionsWithDomain = 0;
    for (const hits of sectionHits) {
        if (hits.has(dominantDomain) && (hits.get(dominantDomain) || 0) > 0) {
            sectionsWithDomain++;
        }
    }

    // Consistency: ratio of dominant domain hits vs total hits
    const totalHits = Array.from(fullHits.values()).reduce((a, b) => a + b, 0);
    const dominanceRatio = totalHits > 0 ? maxHits / totalHits : 0;

    // Clarity score formula
    let score = 30; // base
    score += Math.min(maxHits * 8, 30); // density of domain signals
    score += sectionsWithDomain * 12;   // coverage across sections
    score += dominanceRatio * 25;       // consistency (single domain focus)

    // Penalty for conflicting strong domains
    const strongDomains = Array.from(fullHits.entries()).filter(([, c]) => c >= 2);
    if (strongDomains.length >= 3) score -= 15; // Too many conflicting domains
    else if (strongDomains.length >= 2) score -= 5;

    return Math.max(0, Math.min(100, Math.round(score)));
}

// ── Experience Block Parser ─────────────────────────────────────────────────

interface ExperienceEntry {
    title: string;
    company: string;
    period: string;
    years?: number;
    highlights: string[];
}

function parseExperienceEntries(experienceText: string): ExperienceEntry[] {
    if (!experienceText || experienceText.trim().length < 10) return [];

    const entries: ExperienceEntry[] = [];
    const lines = experienceText.split('\n').map(l => l.trim()).filter(Boolean);

    // Pattern for detecting job title lines (usually contain a title + company, sometimes with dates)
    const titleLineRe = /^(.+?)(?:\s+(?:at|@|–|-|—|,|\|)\s+(.+?))?(?:\s*[\(|\[]?\s*(\d{4}\s*[-–—]\s*(?:\d{4}|present|current|الآن|حالي)))?$/i;
    const dateRe = /(\d{4})\s*[-–—]\s*(\d{4}|present|current|الآن|حالي)/i;

    let current: ExperienceEntry | null = null;

    for (const line of lines) {
        const dateMatch = line.match(dateRe);
        const isBullet = /^[\-•·*▪▸►◆●○→✓✔☑]/.test(line);

        if (dateMatch && !isBullet) {
            // This looks like a new entry header
            if (current) entries.push(current);

            const cleanedLine = line.replace(dateRe, '').replace(/[\-–—|,]/g, ' ').replace(/\s+/g, ' ').trim();
            const parts = cleanedLine.split(/\s+(?:at|@|in|في|بشركة)\s+/i);

            current = {
                title: parts[0] || cleanedLine,
                company: parts[1] || '',
                period: dateMatch[0],
                highlights: [],
            };
        } else if (current && isBullet) {
            const cleaned = line.replace(/^[\-•·*▪▸►◆●○→✓✔☑]+\s*/, '').trim();
            if (cleaned.length > 5) current.highlights.push(cleaned);
        } else if (!current && !isBullet && line.length > 10 && line.length < 100) {
            // Might be a title line without a clear date
            current = { title: line, company: '', period: '', highlights: [] };
        } else if (current && !isBullet && line.length > 10) {
            // Continuation text or paragraph highlight for current role
            current.highlights.push(line);
        }
    }

    if (current) entries.push(current);
    return entries.slice(0, 5); // Max 5 most recent entries
}

// ── Education Parser ────────────────────────────────────────────────────────

interface EducationEntry {
    degree: string;
    field: string;
    institution: string;
    year: string;
}

function parseEducationEntries(educationText: string): EducationEntry[] {
    if (!educationText || educationText.trim().length < 10) return [];

    const entries: EducationEntry[] = [];
    const lines = educationText.split('\n').map(l => l.trim()).filter(Boolean);

    const degreeRe = /(?:ph\.?d|doctorate|master'?s?|msc|mba|bachelor'?s?|bsc|b\.s\.|b\.a\.|diploma|دكتوراه|ماجستير|بكالوريوس|ليسانس|دبلوم)/i;
    const yearRe = /(\d{4})/g;

    for (const line of lines) {
        if (degreeRe.test(line) || /university|college|جامعة|كلية|معهد/i.test(line)) {
            const yearMatches = [...line.matchAll(yearRe)];
            let parsedYear = '';
            if (yearMatches.length > 0) {
                // Get the last year on the line to capture future end dates (e.g. 2024 - 2027)
                parsedYear = yearMatches[yearMatches.length - 1][1];
            }
            const degreeMatch = line.match(degreeRe);

            entries.push({
                degree: degreeMatch ? degreeMatch[0] : '',
                field: line.replace(degreeRe, '').replace(yearRe, '').replace(/[\-–—|,()[\]]/g, ' ').replace(/\s+/g, ' ').trim(),
                institution: '',
                year: parsedYear,
            });
        }
    }

    return entries.slice(0, 3);
}

// ── Main Context Builder ────────────────────────────────────────────────────

export interface CvContextReport {
    // Contact
    contact: ContactInfo;
    // Parsed JD
    parsedJD: ParsedJobDescription;
    // CV Structure
    sections: ReturnType<typeof detectCvSections>;
    // Experience
    yearsOfExperience: number;
    experienceEntries: ExperienceEntry[];
    educationEntries: EducationEntry[];
    // Skills Comparison
    keywords: KeywordMatchResult;
    // Scoring
    score: ScoringResult;
    feedback: TemplateOutput;
    // Smart Summaries (TF-IDF ranked)
    summarySentences: string[];        // Top sentences from CV summary
    experienceHighlights: string[];     // Top experience highlights relevant to JD
    projectHighlights: string[];        // Top project highlights
    // Domain Clarity (additional info — medium impact)
    domainClarityScore: number;
    domainClarityLabel: string;
    // Rule-Based Semantic Bridge (zero-embedding semantic scoring)
    ruleBasedBridge: RuleBasedBridgeResult;
    // Layer 3: ML Predictions
    mlPrediction?: MlPrediction;
    mlMatchScore?: MatchScoreResult;
    // Student Status
    isStudent: boolean;
}

export function buildCvContext(cvText: string, jobDescription: string, semanticBoost?: number): CvContextReport {
    // 1. Contact extraction
    const contact = extractContactInfo(cvText);

    // 2. JD parsing
    const parsedJD = parseJobDescription(jobDescription);

    // 3. Section detection
    const sections = detectCvSections(cvText);

    // 4. Experience calculation (only on experience section to avoid parsing false dates like "Vision 2030")
    let yearsOfExperience = calculateYearsOfExperience(cvText, sections.experience);

    // 5. Experience and Education parsing
    const experienceEntries = parseExperienceEntries(sections.experience);
    const educationEntries = parseEducationEntries(sections.education);

    // Student Detector
    let isFullTimeStudent = false;
    let studentPenaltyApplied = false;
    const currentYear = new Date().getFullYear();
    
    const experienceReport = require('./experience-evaluator').calculateExperienceDetails(cvText, { experience: sections.experience });
    
    for (const edu of educationEntries) {
        if (edu.year && parseInt(edu.year, 10) > currentYear) {
            isFullTimeStudent = true;
            break;
        }
    }
    
    // Override with experience-evaluator's deep analysis
    if (experienceReport.studentStatus === 'fulltime' || experienceReport.studentStatus === 'working') {
        isFullTimeStudent = true;
    }
    
    if (experienceReport.professionalYears > 3 || (experienceReport.studentStatus === 'working' && yearsOfExperience > 3)) {
        // If they have verified long-term jobs (>3 years), they are a working professional taking a degree.
        isFullTimeStudent = false; 
    }

    if (isFullTimeStudent && yearsOfExperience > 1.5) {
        // Cap experience to 1.5 years max (for internships/part-time) if they are a full-time student
        yearsOfExperience = 1.5;
        studentPenaltyApplied = true;
    }
    const isStudent = isFullTimeStudent;

    // 6. Keyword comparison
    // Use detected sections if available, otherwise fall back to the FULL CV text.
    // This is critical for Arabic PDFs where the section detector may fail
    // because PDF extraction garbles/reverses Arabic section headers.
    const sectionCvText = [
        sections.summary, 
        sections.experience, 
        sections.skills, 
        sections.education, 
        sections.projects,
        sections.certifications,
        sections.languages
    ].filter(Boolean).join('\n');
    const fullCvText = sectionCvText.length > 50 ? sectionCvText : cvText;
    const keywords = extractAndCompareKeywords(fullCvText, jobDescription, parsedJD.preferredSkills);

    // 7. Scoring
    const requiredYears = parsedJD.requiredYears;
    const totalPreferred = keywords.preferredMatched.length + keywords.preferredMissing.length;
    const preferredMatchPercent = totalPreferred > 0
        ? Math.round((keywords.preferredMatched.length / totalPreferred) * 100)
        : 0;
    const score = calculateScore({
        keywordMatch: keywords,
        calculatedYearsOfExperience: yearsOfExperience,
        requiredYearsOfExperience: requiredYears,
        hasEducation: sections.education.length > 0,
        hasSummary: sections.summary.length > 0,
        semanticBoost: semanticBoost,
        preferredSkillsMatchPercent: preferredMatchPercent,
        isStudent: isStudent,
    });

    // 8. Domain Clarity Score (before ML so it can feed into it)
    const domainClarityScore = calculateDomainClarityScore(cvText, sections);
    const domainClarityLabel =
        domainClarityScore >= 80 ? 'Very Clear' :
        domainClarityScore >= 60 ? 'Clear' :
        domainClarityScore >= 40 ? 'Moderate' :
        domainClarityScore >= 25 ? 'Unclear' : 'Very Unclear';

    // 9. Rule-Based Semantic Bridge (before ML so it can feed into it)
    const cvSkillList = [
        ...keywords.matched,
        ...keywords.extra,
    ];
    const ruleBasedBridge = runRuleBasedSemanticBridge(cvText, cvSkillList, parsedJD);

    // 10. Layer 3: ML Prediction (now with domain clarity + bridge signals)
    const mlPrediction = predictCategoryHeuristic(extractMlFeatures(fullCvText));
    const mlMatchScore = calculateMlMatchScore(
        fullCvText,
        jobDescription,
        score.totalScore,
        domainClarityScore,
        preferredMatchPercent,
        ruleBasedBridge.score,
    );

    // 11. Feedback
    const feedback = generateFeedback({
        score,
        keywords,
        yearsOfExperience,
        requiredYearsOfExperience: requiredYears,
        hasSummary: sections.summary.length > 0,
        hasEducation: sections.education.length > 0,
    });

    if (studentPenaltyApplied) {
        feedback.weaknesses.unshift("Credibility Flag: Claimed extensive professional experience while still a student.");
        feedback.tips.unshift("Be realistic about experience. Full-time years are usually counted post-graduation.");
    }

    // 12. TF-IDF ranked summaries
    const summarySentences = extractTopSentences(sections.summary, jobDescription, 2);
    const experienceHighlights = extractTopSentences(sections.experience, jobDescription, 4);
    const projectHighlights = extractTopSentences(sections.projects || '', jobDescription, 2);

    return {
        contact,
        parsedJD,
        sections,
        yearsOfExperience,
        experienceEntries,
        educationEntries,
        keywords,
        score,
        feedback,
        summarySentences,
        experienceHighlights,
        projectHighlights,
        domainClarityScore,
        domainClarityLabel,
        ruleBasedBridge,
        mlPrediction,
        mlMatchScore,
        isStudent,
    };
}

// ── Report Generator (produces the text sent to the LLM) ────────────────────

export function generateContextualReport(ctx: CvContextReport, semanticResult?: any): string {
    const lines: string[] = [];

    lines.push('=== PRE-COMPUTED ANALYSIS (use as primary data source) ===');
    lines.push('');

    // ── Candidate Info ──
    lines.push(`Candidate: ${ctx.contact.name || 'N/A'}`);
    if (ctx.contact.location) lines.push(`Location: ${ctx.contact.location}`);
    lines.push('');

    // ── Scores ──
    lines.push(`Overall Score: ${ctx.score.totalScore}/100 (Grade: ${ctx.score.grade})`);
    lines.push(`Skills Score: ${ctx.score.breakdown.skillsScore}/50`);
    lines.push(`Experience Score: ${ctx.score.breakdown.experienceScore}/20`);
    lines.push(`Keyword Match: ${ctx.score.breakdown.keywordScore}/20`);
    lines.push(`CV Structure: ${ctx.score.breakdown.structureScore}/10`);
    if (ctx.score.breakdown.semanticBoost) lines.push(`Semantic Boost: +${ctx.score.breakdown.semanticBoost}/15`);
    lines.push(`Domain Clarity: ${ctx.domainClarityScore}/100 (${ctx.domainClarityLabel})`);
    lines.push(`Rule-Based Semantic Bridge: ${ctx.ruleBasedBridge.score}/100`);
    if (ctx.ruleBasedBridge.notes.length > 0) {
        for (const note of ctx.ruleBasedBridge.notes.slice(0, 4)) {
            lines.push(`  • ${note}`);
        }
    }
    lines.push('');

    // ── Experience ──
    if (ctx.isStudent) {
        lines.push(`Candidate Status: Currently a Student (Expected Graduation Detected)`);
    }
    lines.push(`Years of Experience: ${ctx.yearsOfExperience} (Required: ${ctx.parsedJD.requiredYears > 0 ? ctx.parsedJD.requiredYears : 'Not specified'})`);
    if (ctx.experienceEntries.length > 0) {
        lines.push('Recent Positions:');
        for (const entry of ctx.experienceEntries.slice(0, 3)) {
            const parts = [entry.title, entry.company, entry.period].filter(Boolean);
            lines.push(`  • ${parts.join(' — ')}`);
            if (entry.highlights.length > 0) {
                lines.push(`    Key: ${entry.highlights.slice(0, 2).join('; ')}`);
            }
        }
    }
    lines.push('');

    // ── Education ──
    if (ctx.educationEntries.length > 0) {
        lines.push('Education:');
        for (const edu of ctx.educationEntries) {
            lines.push(`  • ${[edu.degree, edu.field, edu.year].filter(Boolean).join(' — ')}`);
        }
        lines.push('');
    }

    // ── Skills ──
    lines.push(`Matched Skills (${ctx.keywords.matched.length}): ${ctx.keywords.matched.join(', ')}`);
    lines.push(`Missing Skills (${ctx.keywords.missing.length}): ${ctx.keywords.missing.join(', ')}`);
    lines.push(`Extra Skills (${ctx.keywords.extra.length}): ${ctx.keywords.extra.join(', ')}`);
    lines.push(`Skill Match: ${ctx.keywords.matchPercent}%`);
    if (ctx.keywords.preferredMatched.length > 0) {
        lines.push(`Preferred Skills Matched (${ctx.keywords.preferredMatched.length}): ${ctx.keywords.preferredMatched.join(', ')}`);
    }
    if (ctx.keywords.preferredMissing.length > 0) {
        lines.push(`Preferred Skills Missing (${ctx.keywords.preferredMissing.length}): ${ctx.keywords.preferredMissing.join(', ')}`);
    }
    lines.push('');

    // ── JD Requirements ──
    if (ctx.parsedJD.jobTitle) lines.push(`Target Role: ${ctx.parsedJD.jobTitle}`);
    if (ctx.parsedJD.seniorityLevel !== 'unspecified') lines.push(`Seniority: ${ctx.parsedJD.seniorityLevel}`);
    if (ctx.parsedJD.requiredDegree) lines.push(`Required Degree: ${ctx.parsedJD.requiredDegree}`);
    if (ctx.parsedJD.workType !== 'unspecified') lines.push(`Work Type: ${ctx.parsedJD.workType}`);
    if (ctx.parsedJD.niceToHaveSkills.length > 0) lines.push(`Nice-to-Have Skills: ${ctx.parsedJD.niceToHaveSkills.join(', ')}`);
    if (ctx.parsedJD.responsibilities.length > 0) {
        lines.push(`Key Responsibilities: ${ctx.parsedJD.responsibilities.slice(0, 3).join('; ')}`);
    }
    lines.push('');

    // ── CV Highlights (TF-IDF ranked & Additional Sections) ──
    if (ctx.summarySentences.length > 0) {
        lines.push(`Candidate Summary: ${ctx.summarySentences.join('. ')}`);
    }
    if (ctx.experienceHighlights.length > 0) {
        lines.push(`Key Experience Highlights: ${ctx.experienceHighlights.join('; ')}`);
    }

    // Add explicitly requested extra sections (truncated to keep it lightweight but informative)
    if (ctx.sections.projects && ctx.sections.projects.length > 10) {
        lines.push(`Projects Section: ${ctx.sections.projects.substring(0, 400).replace(/\n/g, ' - ')}...`);
    }
    if (ctx.sections.certifications && ctx.sections.certifications.length > 10) {
        lines.push(`Certifications: ${ctx.sections.certifications.substring(0, 300).replace(/\n/g, ' - ')}`);
    }
    // Although education is parsed above, the raw text often contains thesis/honors info not captured by the simple regex parser
    if (ctx.sections.education && ctx.sections.education.length > 10) {
        lines.push(`Education Details: ${ctx.sections.education.substring(0, 300).replace(/\n/g, ' - ')}`);
    }

    lines.push('');

    // ── Semantic Matching ──
    if (semanticResult) {
        lines.push(`Global Semantic Similarity: ${semanticResult.globalSimilarity}%`);
        if (semanticResult.summaryFit) lines.push(`Summary-Job Fit: ${semanticResult.summaryFit}%`);
        if (semanticResult.partialSkillMatches?.length > 0) {
            lines.push(`Partial Skill Matches: ${semanticResult.partialSkillMatches.map((p: any) => `${p.skill}(${p.similarity}%)`).join(', ')}`);
        }
        if (semanticResult.experienceRelevance?.length > 0) {
            lines.push(`Experience Relevance: ${semanticResult.experienceRelevance.map((e: any) => `${e.text.slice(0, 40)}...(${e.similarity}%)`).join(' | ')}`);
        }
        lines.push('');
    }

    // ── Layer 3: ML Predictions ──
    if (ctx.mlPrediction) {
        lines.push(`[ML Layer 3] Predicted Category: ${ctx.mlPrediction.predictedCategory}`);
        lines.push(`[ML Layer 3] Confidence: ${Math.round(ctx.mlPrediction.confidence)}%`);
        if (ctx.mlMatchScore) {
            lines.push(`[ML Layer 3] Category Match: ${Math.round(ctx.mlMatchScore.categoryMatch)}%`);
            lines.push(`[ML Layer 3] Skill Match: ${Math.round(ctx.mlMatchScore.skillMatch)}%`);
            lines.push(`[ML Layer 3] Experience Match: ${Math.round(ctx.mlMatchScore.experienceMatch)}%`);
            lines.push(`[ML Layer 3] Education Match: ${Math.round(ctx.mlMatchScore.educationMatch)}%`);
        }
        lines.push('');
    }

    // ── Feedback ──
    lines.push(`Strengths: ${ctx.feedback.strengths.join(' | ')}`);
    lines.push(`Weaknesses: ${ctx.feedback.weaknesses.join(' | ')}`);
    lines.push(`Tips: ${ctx.feedback.tips.join(' | ')}`);
    lines.push(`Verdict: ${ctx.feedback.verdict}`);
    lines.push('===');

    return lines.join('\n');
}
