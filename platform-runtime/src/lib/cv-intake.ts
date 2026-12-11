import { parseCVText, type ParsedCV } from '@/lib/cv-parser';
import { getSuggestedTracks, getTrackLabel, normalizeStringArray } from '@/lib/job-targeting';
import { getNvidiaResponse } from '@/lib/nvidia';
import { isAtsFriendlyFileName } from '@/lib/cv-file';
import { extractSkillsFromText, getScoringModule } from '@/lib/scoring-service';
import { runLayer4PreScreen, type Layer4PreScreenResult } from '@/lib/cv-parser/heuristic-engine';
import { runLayer2Enhancements, type Layer2EnhancedResult } from '@/lib/cv-parser/semantic-enhancer';
import { extractAndCompareKeywords } from '@/lib/cv-parser/keyword-extractor';
import { parseJobDescription } from '@/lib/cv-parser/jd-parser';
import { calculateYearsOfExperience } from '@/lib/cv-parser/date-parser';
import { runRuleBasedSemanticBridge, type RuleBasedBridgeResult } from '@/lib/cv-parser/rule-based-semantic-bridge';
import { getGlobalSkillTrie } from '@/lib/cv-parser/skill-trie';

export type CvSectionKey =
    | 'personal_info'
    | 'summary'
    | 'skills'
    | 'experience'
    | 'education_training'
    | 'projects_or_certifications';

export interface CvSectionReport {
    key: CvSectionKey;
    label: string;
    present: boolean;
}

export interface ParsedCvProfile {
    fullName: string;
    headline: string;
    summary: string;
    email: string;
    phone: string;
    linkedin: string;
    github: string;
    portfolio: string;
    skills: string[];
    experience: string[];
    education: string[];
    projects: string[];
    certifications: string[];
    suggestedTracks: string[];
    location?: string;
}

export interface CvValidationReport {
    isCvLike: boolean;
    isLikelyBookContent: boolean;
    cvEvidenceScore: number;
    structuralPass: boolean;
    atsPass: boolean;
    isValid: boolean;
    fileNamePass: boolean;
    fileNameEnforced: boolean;
    sectionOrderPass: boolean;
    formattingPass: boolean;
    sectionScore: number;
    minimumSectionsRequired: number;
    minimumAtsScore: number;
    detectedSectionOrder: string[];
    detectedSections: CvSectionReport[];
    presentSections: string[];
    missingSections: string[];
    issues: string[];
    recommendations: string[];
}

export interface CvAtsReport {
    score: number;
    level: 'weak' | 'needs_improvement' | 'good' | 'strong';
    source: 'hybrid' | 'heuristic';
    notes: string[];
}

export interface CvAutoFixPatch {
    canProceedWithFix: boolean;
    summary: string;
    headline: string;
    skills: string[];
    experience: string[];
    education: string[];
    projects: string[];
    certifications: string[];
    recommendations: string[];
}

export interface CvIntakeResult {
    parsedProfile: ParsedCvProfile;
    validation: CvValidationReport;
    ats: CvAtsReport;
    autoFix: CvAutoFixPatch;
    phases: {
        phase1: {
            name: 'completeness';
            passed: boolean;
            issues: string[];
        };
        phase2: {
            name: 'validation';
            passed: boolean;
            score: number;
            issues: string[];
        };
        phase3: {
            name: 'evaluation';
            passed: boolean;
            score: number;
            level: CvAtsReport['level'];
            notes: string[];
        };
    };
    ai: {
        used: boolean;
        error: string | null;
        note?: string;
    };
    layers: {
        logic: {
            engine: 'typescript_rules';
            atsScore: number;
            sectionScore: number;
            isCvLike: boolean;
            structuralPass: boolean;
            atsPass: boolean;
        };
        semantic: {
            enabled: true;
            model: 'nomic-embed-text';
            score: number;
            notes: string[];
            fallback: boolean;
        };
        llm: {
            enabled: true;
            provider: 'ollama' | 'nvidia';
            used: boolean;
            atsScore: number | null;
            error: string | null;
            note?: string;
        };
        blend: {
            preValidationScore: number;
            finalScore: number;
            weights: {
                logic: number;
                semantic: number;
                bridge: number;
                llm: number;
            };
        };
    };
    /** Layer 4: Deep Heuristic & Math Engine results */
    layer4?: Layer4PreScreenResult;
    /** Layer 2 Enhanced: Role context, concept taxonomy, micro-summary */
    layer2Enhanced?: Layer2EnhancedResult;
}

type NvidiaCvExtraction = {
    is_cv?: boolean;
    full_name?: string;
    headline?: string;
    summary?: string;
    skills?: string[];
    experience?: string[];
    education?: string[];
    projects?: string[];
    certifications?: string[];
    ats_score?: number;
};

const SECTION_LABELS: Record<CvSectionKey, string> = {
    personal_info: 'Personal Info',
    summary: 'Summary',
    skills: 'Skills',
    experience: 'Experience',
    education_training: 'Education/Training',
    projects_or_certifications: 'Projects/Certifications',
};

const REQUIRED_SECTION_KEYS: CvSectionKey[] = [
    'personal_info',
    'summary',
    'skills',
    'experience',
    'education_training',
    'projects_or_certifications',
];

const MIN_REQUIRED_SECTIONS = 5;
const MIN_ATS_SCORE = 55;

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

function normalizeText(value: string): string {
    return value
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function toLines(value: string): string[] {
    return value
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
}

function uniqueStrings(values: unknown[]): string[] {
    const seen = new Set<string>();
    const output: string[] = [];

    for (const value of values) {
        const normalized = String(value || '').trim();
        if (!normalized) continue;
        const key = normalized.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        output.push(normalized);
    }

    return output;
}

function hasAnyPhrase(text: string, phrases: string[]): boolean {
    return phrases.some((phrase) => text.includes(phrase.toLowerCase()));
}

function countPhraseHits(text: string, phrases: string[]): number {
    return phrases.filter((phrase) => text.includes(phrase.toLowerCase())).length;
}

function isProfessionalEmail(email: string): boolean {
    const value = email.trim().toLowerCase();
    if (!value) return false;
    if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(value)) return false;
    const noisyLocalParts = ['king', 'queen', 'boss', 'cool', 'funny', 'joke', 'lol', 'killer', 'crazy'];
    const localPart = value.split('@')[0] || '';
    return !noisyLocalParts.some((token) => localPart.includes(token));
}

function containsLikelyTablePatterns(lines: string[]): boolean {
    const tableLikeLines = lines.filter((line) => /(\|.+\|)|(\t{2,})|([^\w]\s{2,}[^\w])/.test(line));
    return tableLikeLines.length >= 3;
}

function hasGoodDateFormat(text: string): boolean {
    const standaloneYears = text.match(/\b(19|20)\d{2}\b/g) || [];
    const hasYearRange = /\b(19|20)\d{2}\s*[-–/]\s*(present|current|now|(19|20)\d{2})\b/i.test(text);
    return (
        /\b(0?[1-9]|1[0-2])\/\d{4}\b/.test(text)
        || /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\b/i.test(text)
        || hasYearRange
        || standaloneYears.length > 0
    );
}

function hasWeakDateFormatOnly(text: string): boolean {
    const normalized = text.toLowerCase();
    const weakPatterns = /\b\d{2}\s*-\s*(present|current)\b|\b(ongoing|current)\b/g;
    return weakPatterns.test(normalized);
}

function isLikelyBookContent(lines: string[], normalizedText: string): boolean {
    const chapterHits = countPhraseHits(normalizedText, [
        'chapter 1',
        'chapter 2',
        'table of contents',
        'isbn',
        'copyright',
        'introduction',
    ]);
    const veryLongParagraphs = lines.filter((line) => line.length > 260).length;
    const longParagraphRatio = lines.length > 0 ? (veryLongParagraphs / lines.length) : 0;
    return chapterHits >= 2 || (veryLongParagraphs >= 24 && longParagraphRatio >= 0.55);
}

const SECTION_PHRASES: Record<CvSectionKey, string[]> = {
    personal_info: [
        'contact',
        'contact information',
        'personal information',
        'email',
        'phone',
        'linkedin',
        'معلومات الاتصال',
        'بيانات الاتصال',
    ],
    summary: [
        'professional summary',
        'summary',
        'objective',
        'profile',
        'about me',
        'الملخص',
        'نبذة',
        'نبذه',
        'الهدف الوظيفي',
    ],
    skills: [
        'skills',
        'technical skills',
        'core skills',
        'competencies',
        'المهارات',
        'المهارات التقنية',
    ],
    experience: [
        'experience',
        'work history',
        'employment',
        'professional experience',
        'الخبرة',
        'الخبرة العملية',
        'خبرات',
    ],
    education_training: [
        'education',
        'training',
        'courses',
        'university',
        'degree',
        'التعليم',
        'الدورات',
        'التدريب',
        'المؤهل',
    ],
    projects_or_certifications: [
        'projects',
        'portfolio',
        'certification',
        'certifications',
        'awards',
        'المشاريع',
        'الشهادات',
        'الاعتمادات',
    ],
};

const SECTION_HEADER_PATTERNS: Record<CvSectionKey, RegExp[]> = {
    personal_info: [
        /^(contact|contact information|personal information)$/i,
        /^(\u0645\u0639\u0644\u0648\u0645\u0627\u062A\s+\u0627\u0644\u0627\u062A\u0635\u0627\u0644|\u0628\u064A\u0627\u0646\u0627\u062A\s+\u0627\u0644\u0627\u062A\u0635\u0627\u0644)$/i,
    ],
    summary: [
        /^(professional summary|summary|profile|about me|objective)$/i,
        /^(\u0627\u0644\u0645\u0644\u062E\u0635|\u0646\u0628\u0630\u0629|\u0627\u0644\u0647\u062F\u0641\s+\u0627\u0644\u0648\u0638\u064A\u0641\u064A)$/i,
    ],
    skills: [
        /^(skills|technical skills|core skills|competencies)$/i,
        /^(\u0627\u0644\u0645\u0647\u0627\u0631\u0627\u062A|\u0627\u0644\u0645\u0647\u0627\u0631\u0627\u062A\s+\u0627\u0644\u062A\u0642\u0646\u064A\u0629)$/i,
    ],
    experience: [
        /^(experience|work experience|work history|employment|professional experience)$/i,
        /^(\u0627\u0644\u062E\u0628\u0631\u0629|\u0627\u0644\u062E\u0628\u0631\u0629\s+\u0627\u0644\u0639\u0645\u0644\u064A\u0629|\u062E\u0628\u0631\u0627\u062A)$/i,
    ],
    education_training: [
        /^(education|education and training|training|courses|academic background)$/i,
        /^(\u0627\u0644\u062A\u0639\u0644\u064A\u0645|\u0627\u0644\u062F\u0648\u0631\u0627\u062A|\u0627\u0644\u062A\u062F\u0631\u064A\u0628|\u0627\u0644\u0645\u0624\u0647\u0644)$/i,
    ],
    projects_or_certifications: [
        /^(projects|project|portfolio|certification|certifications|certificates|awards)$/i,
        /^(\u0627\u0644\u0645\u0634\u0627\u0631\u064A\u0639|\u0627\u0644\u0634\u0647\u0627\u062F\u0627\u062A|\u0627\u0644\u0627\u0639\u062A\u0645\u0627\u062F\u0627\u062A)$/i,
    ],
};

function normalizeHeaderLine(value: string): string {
    return value
        .replace(/^[\-*•\d.)\s]+/, '')
        .replace(/[:\-–—]+$/, '')
        .trim();
}

function detectSectionOrder(cvText: string, profile: ParsedCvProfile): {
    detectedSectionOrder: string[];
    sectionOrderPass: boolean;
    issues: string[];
} {
    const lines = toLines(cvText);
    const firstIndex: Partial<Record<CvSectionKey, number>> = {};

    const emailPattern = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,}/i;
    const phonePattern = /(\+?\d[\d\s().-]{6,}\d)/;

    for (let index = 0; index < lines.length; index += 1) {
        const line = normalizeHeaderLine(lines[index]);
        if (!line) continue;

        if (firstIndex.personal_info === undefined && (emailPattern.test(line) || phonePattern.test(line) || /linkedin\.com\/in\//i.test(line))) {
            firstIndex.personal_info = index;
        }

        for (const key of REQUIRED_SECTION_KEYS) {
            if (firstIndex[key] !== undefined) continue;
            const patterns = SECTION_HEADER_PATTERNS[key] || [];
            if (patterns.some((pattern) => pattern.test(line))) {
                firstIndex[key] = index;
            }
        }
    }

    if (firstIndex.personal_info === undefined && (profile.email || profile.phone || profile.fullName)) {
        firstIndex.personal_info = 0;
    }

    const detected = REQUIRED_SECTION_KEYS
        .filter((key) => firstIndex[key] !== undefined)
        .sort((a, b) => (firstIndex[a] || 0) - (firstIndex[b] || 0))
        .map((key) => SECTION_LABELS[key]);

    const seenKeys = REQUIRED_SECTION_KEYS.filter((key) => firstIndex[key] !== undefined);
    let sectionOrderPass = true;
    let lastExpectedPosition = -1;

    for (const key of seenKeys) {
        const expectedPosition = REQUIRED_SECTION_KEYS.indexOf(key);
        if (expectedPosition < lastExpectedPosition) {
            sectionOrderPass = false;
            break;
        }
        lastExpectedPosition = expectedPosition;
    }

    const issues: string[] = [];
    if (seenKeys.length >= 3 && !sectionOrderPass) {
        issues.push('Section order is not ATS-friendly (recommended order: Contact > Summary > Skills > Experience > Education > Projects/Certifications).');
    }

    return {
        detectedSectionOrder: detected,
        sectionOrderPass,
        issues,
    };
}

function hasDenseDecorativeSymbols(cvText: string): boolean {
    const symbols = cvText.match(/\p{Extended_Pictographic}/gu) || [];
    return symbols.length >= 12;
}

function hasLikelyHeaderFooterNoise(lines: string[]): boolean {
    const normalizedShort = lines
        .map((line) => normalizeText(line))
        .filter((line) => line.length >= 5 && line.length <= 40);

    const counts = new Map<string, number>();
    for (const line of normalizedShort) {
        counts.set(line, (counts.get(line) || 0) + 1);
    }

    const repeated = Array.from(counts.entries())
        .filter(([line, count]) => count >= 3 && /(page\s*\d+|curriculum vitae|resume|confidential)/i.test(line));

    return repeated.length > 0;
}

const GENERIC_TEXT_VALUES = new Set([
    'general',
    'unknown',
    'none',
    'na',
    'n a',
    'n/a',
    'candidate',
    'resume',
    'cv',
    'profile',
    'professional',
]);

function sanitizeComparable(value: string): string {
    return String(value || '')
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function isGenericTextValue(value: string): boolean {
    const normalized = sanitizeComparable(value);
    return !normalized || GENERIC_TEXT_VALUES.has(normalized);
}

function isLikelyHumanName(value: string): boolean {
    const raw = String(value || '').trim();
    if (!raw || raw.length < 4 || raw.length > 80) return false;
    if (raw.includes('@') || /\d/.test(raw)) return false;
    const normalized = sanitizeComparable(raw);
    if (isGenericTextValue(normalized)) return false;
    const words = normalized.split(/\s+/).filter(Boolean);
    if (words.length < 2 || words.length > 5) return false;
    return words.every((word) => word.length >= 2);
}

function isLikelyHeadlineValue(value: string): boolean {
    const raw = String(value || '').trim();
    if (!raw || raw.length < 3 || raw.length > 120) return false;
    if (raw.includes('@') || /\+?\d[\d\s().-]{7,}\d/.test(raw)) return false;
    if (isGenericTextValue(raw)) return false;
    const words = raw.split(/\s+/).filter(Boolean);
    if (words.length > 14) return false;
    return /[\p{L}]/u.test(raw);
}

function scoreSummaryQuality(value: string): number {
    const text = String(value || '').trim();
    if (!text) return 0;
    const words = text.split(/\s+/).filter(Boolean).length;
    if (words < 10) return 1;
    let score = 0;
    if (words >= 18 && words <= 90) score += 3;
    if (/[.!?]/.test(text)) score += 1;
    if (/\b(experience|skills|analysis|engineering|data|projects|business|internship)\b/i.test(text)) score += 2;
    if (isGenericTextValue(text)) score -= 2;
    return score;
}

function extractHeadlineFromCv(cvText: string): string {
    const rolePattern = /\b(analyst|engineer|developer|scientist|manager|specialist|architect|consultant|intern|lead|officer)\b/i;
    const lines = toLines(cvText).slice(0, 14);
    for (const line of lines) {
        const cleaned = line.replace(/[|]/g, ' ').trim();
        if (cleaned.length < 4 || cleaned.length > 90) continue;
        if (cleaned.includes('@') || /\+?\d[\d\s().-]{7,}\d/.test(cleaned)) continue;
        if (rolePattern.test(cleaned)) return cleaned;
    }
    return '';
}

function extractSectionEntries(
    cvText: string,
    sectionPattern: RegExp,
    maxItems: number,
): string[] {
    const lines = toLines(cvText);
    const results: string[] = [];
    let collecting = false;

    const stopPattern = /^(professional\s+summary|summary|profile|objective|skills|technical\s+skills|core\s+technical\s+skills|experience|work\s+experience|professional\s+experience|employment|work\s+history|education|education\s+and\s+training|academic\s+background|projects?|portfolio|certifications?|certificates|courses|contact|contact\s+information|personal\s+information)$/i;

    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        if (!collecting && sectionPattern.test(line)) {
            collecting = true;
            continue;
        }
        if (!collecting) continue;

        if (stopPattern.test(line)) break;

        const cleaned = line
            .replace(/^[-*•\u2022\d.)\s]+/, '')
            .replace(/\s+/g, ' ')
            .trim();
        if (!cleaned) continue;
        if (/^[-–—]?\s*\d+\s+of\s+\d+\s*[-–—]?$/i.test(cleaned)) continue;
        if (cleaned.length < 3 || cleaned.length > 200) continue;
        results.push(cleaned);
        if (results.length >= maxItems) break;
    }

    return uniqueStrings(results);
}

function normalizeArray(input: unknown): string[] {
    if (Array.isArray(input)) {
        return uniqueStrings(input);
    }
    if (typeof input === 'string') {
        return uniqueStrings(input.split(/[,\n|]/));
    }
    return [];
}

function sanitizeListEntries(entries: string[], maxItems: number): string[] {
    const rejected = /^(general|unknown|none|n\/a|na|profile|resume|cv|skills?|experience|education|projects?|certifications?|languages?)$/i;
    const cleaned = entries
        .map((entry) => String(entry || '').replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .filter((entry) => entry.length >= 2 && entry.length <= 200)
        .filter((entry) => !rejected.test(entry))
        .filter((entry) => !/^[-–—]?\s*\d+\s+of\s+\d+\s*[-–—]?$/i.test(entry));
    return uniqueStrings(cleaned).slice(0, maxItems);
}

function inferFullName(cvText: string): string {
    // Arabic name pattern: 2–5 Arabic words
    const arabicNamePattern = /^[\u0600-\u06FF\u0750-\u077F]{2,}(\s+[\u0600-\u06FF\u0750-\u077F]{2,}){1,4}$/;
    // Section headers to skip
    const sectionHeaders = /^(summary|profile|objective|skills|experience|education|projects|certifications|contact|about|curriculum vitae|resume|cv)$/i;
    // Job title keywords (not a name)
    const jobTitleKeywords = /\b(engineer|developer|analyst|manager|designer|scientist|consultant|specialist|officer|intern|lead|architect|director)\b/i;

    const lines = toLines(cvText).slice(0, 15);
    for (const line of lines) {
        const cleaned = line.replace(/[|,:;]/g, ' ').replace(/\s+/g, ' ').trim();
        // Skip emails, phones, URLs, section headers
        if (!cleaned || cleaned.length < 4 || cleaned.length > 60) continue;
        if (cleaned.includes('@') || cleaned.includes('http') || cleaned.includes('linkedin')) continue;
        if (/[\d+\-()]{7,}/.test(cleaned)) continue; // phone-like
        if (sectionHeaders.test(cleaned)) continue;
        // Arabic name check
        if (arabicNamePattern.test(cleaned)) return cleaned;
        // English name check (no job title keywords in a pure name)
        if (isLikelyHumanName(cleaned) && !jobTitleKeywords.test(cleaned)) return cleaned;
    }
    return '';
}


function extractSummaryFromCv(cvText: string): string {
    const lines = toLines(cvText);
    const summaryHeaderPattern = /^(professional\s+summary|summary|profile|about\s+me|objective)$/i;

    let collecting = false;
    const collected: string[] = [];

    for (const line of lines) {
        if (summaryHeaderPattern.test(line)) {
            collecting = true;
            continue;
        }

        if (collecting) {
            if (/^(experience|work\s+history|skills|education|projects|certifications?|courses|contact)$/i.test(line)) {
                break;
            }
            collected.push(line);
            if (collected.join(' ').length > 320) break;
        }
    }

    if (collected.length > 0) {
        return collected.join(' ').slice(0, 420);
    }

    const fallback = lines
        .filter((line) => line.length > 30 && !/@/.test(line))
        .slice(0, 3)
        .join(' ');

    return fallback.slice(0, 420);
}

function mergeParsedProfile(cvText: string, parsed: ParsedCV, aiExtraction: NvidiaCvExtraction | null): ParsedCvProfile {
    const aiSkills = sanitizeListEntries(normalizeArray(aiExtraction?.skills), 24);
    const aiExperience = sanitizeListEntries(normalizeArray(aiExtraction?.experience), 12);
    const aiEducation = sanitizeListEntries(normalizeArray(aiExtraction?.education), 8);
    const aiProjects = sanitizeListEntries(normalizeArray(aiExtraction?.projects), 8);
    const aiCertifications = sanitizeListEntries(normalizeArray(aiExtraction?.certifications), 8);

    const parsedSkills = sanitizeListEntries(normalizeStringArray(parsed.skills), 24);
    const parsedExperience = sanitizeListEntries(normalizeStringArray(parsed.experience), 12);
    const parsedEducation = sanitizeListEntries(normalizeStringArray(parsed.education), 8);
    const parsedProjects = sanitizeListEntries(normalizeStringArray(parsed.projects || []), 8);
    const parsedCertifications = sanitizeListEntries(normalizeStringArray(parsed.certifications || []), 8);

    const extractedExperience = extractSectionEntries(cvText, /^(experience|work\s+experience|professional\s+experience|employment|work\s+history)$/i, 12);
    const extractedEducation = extractSectionEntries(cvText, /^(education|education\s+and\s+training|academic\s+background)$/i, 8);
    const extractedProjects = extractSectionEntries(cvText, /^(projects?|portfolio)$/i, 8);
    const extractedCertifications = extractSectionEntries(cvText, /^(certifications?|certificates|courses)$/i, 8);

    const skills = uniqueStrings([...parsedSkills, ...aiSkills]).slice(0, 24);
    const experience = uniqueStrings([...parsedExperience, ...extractedExperience, ...aiExperience]).slice(0, 12);
    const education = uniqueStrings([...parsedEducation, ...extractedEducation, ...aiEducation]).slice(0, 8);
    const projects = uniqueStrings([...parsedProjects, ...extractedProjects, ...aiProjects]).slice(0, 8);
    const certifications = uniqueStrings([...parsedCertifications, ...extractedCertifications, ...aiCertifications]).slice(0, 8);

    const aiSummary = String(aiExtraction?.summary || '').trim();
    const parsedSummary = String(parsed.summary || '').trim();
    const extractedSummary = extractSummaryFromCv(cvText);
    const summaryCandidates = [aiSummary, parsedSummary, extractedSummary]
        .filter(Boolean)
        .sort((a, b) => scoreSummaryQuality(b) - scoreSummaryQuality(a));
    const summary = summaryCandidates[0] || '';

    const aiHeadline = String(aiExtraction?.headline || '').trim();
    const extractedHeadline = extractHeadlineFromCv(cvText);
    const fallbackHeadline = summary.split('.').slice(0, 1).join('.').trim();
    const headline = [aiHeadline, extractedHeadline, fallbackHeadline]
        .find((value) => isLikelyHeadlineValue(value || '')) || '';

    const aiFullName = String(aiExtraction?.full_name || '').trim();
    const parsedFullName = String(parsed.fullName || '').trim();
    const inferredName = inferFullName(cvText);
    const fullName = [aiFullName, parsedFullName, inferredName].find((value) => isLikelyHumanName(value || '')) || '';

    const suggestedTracks = getSuggestedTracks(
        headline || fullName,
        skills,
        `${headline} ${summary}`.trim(),
    ).slice(0, 4);

    return {
        fullName,
        headline,
        summary,
        email: String(parsed.email || '').trim(),
        phone: String(parsed.phone || '').trim(),
        linkedin: String(parsed.linkedin || '').trim(),
        github: String(parsed.github || '').trim(),
        portfolio: String(parsed.portfolio || '').trim(),
        skills,
        experience,
        education,
        projects,
        certifications,
        suggestedTracks,
        location: String(parsed.location || '').trim(),
    };
}

function detectSections(cvText: string, profile: ParsedCvProfile): CvSectionReport[] {
    const text = normalizeText(cvText);
    const hasEmail = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,}/i.test(cvText);
    const hasPhone = /(\+?\d[\d\s().-]{6,}\d)/.test(cvText);
    const hasLinkedIn = /linkedin\.com\/in\/[^\s]+/i.test(cvText);
    const hasName = profile.fullName.trim().length >= 4;

    const sectionState: Record<CvSectionKey, boolean> = {
        personal_info:
            hasEmail
            || hasPhone
            || hasLinkedIn
            || (hasName && hasAnyPhrase(text, SECTION_PHRASES.personal_info)),
        summary:
            profile.summary.length >= 40
            || hasAnyPhrase(text, SECTION_PHRASES.summary),
        skills:
            profile.skills.length >= 3
            || hasAnyPhrase(text, SECTION_PHRASES.skills),
        experience:
            profile.experience.length >= 1
            || hasAnyPhrase(text, SECTION_PHRASES.experience),
        education_training:
            profile.education.length >= 1
            || hasAnyPhrase(text, SECTION_PHRASES.education_training),
        projects_or_certifications:
            profile.projects.length + profile.certifications.length >= 1
            || hasAnyPhrase(text, SECTION_PHRASES.projects_or_certifications),
    };

    return REQUIRED_SECTION_KEYS.map((key) => ({
        key,
        label: SECTION_LABELS[key],
        present: sectionState[key],
    }));
}

function computeHeuristicAts(cvText: string, sections: CvSectionReport[], profile: ParsedCvProfile): {
    score: number;
    notes: string[];
} {
    const lines = toLines(cvText);
    const words = cvText.split(/\s+/).filter(Boolean);
    const normalized = normalizeText(cvText);

    const presentSections = sections.filter((section) => section.present).length;
    const sectionPoints = (presentSections / REQUIRED_SECTION_KEYS.length) * 45;

    const hasEmail = Boolean(profile.email);
    const hasPhone = Boolean(profile.phone);
    const hasLinkedIn = /linkedin\.com\/in\/[^\s]+/i.test(cvText);
    const professionalEmail = isProfessionalEmail(profile.email);
    const contactPoints = (hasEmail ? 5 : 0) + (hasPhone ? 3 : 0) + (hasLinkedIn ? 2 : 0);

    const bulletMatches = cvText.match(/(^|\\n)\\s*[-*]\\s+/g) || [];
    const hasBullets = bulletMatches.length >= 2;
    const bulletPoints = hasBullets ? 10 : 3;

    const quantifiedMatches = cvText.match(/\b\d+%|\$\s?\d+|\b\d+\+\b|\b\d{4}\b/g) || [];
    const quantifiedPoints = quantifiedMatches.length > 0 ? Math.min(10, 4 + quantifiedMatches.length) : 0;

    const headingHits = ['summary', 'experience', 'skills', 'education', 'projects', 'certifications', 'المهارات', 'الخبرة', 'التعليم']
        .filter((heading) => normalized.includes(heading))
        .length;
    const headingPoints = Math.min(10, headingHits * 2);

    const datePoints = hasGoodDateFormat(cvText) ? 6 : 1;

    const lengthPoints = words.length >= 250 && words.length <= 900
        ? 15
        : words.length >= 150 && words.length <= 1300
            ? 10
            : 5;

    const longLines = lines.filter((line) => line.length > 180).length;
    const readabilityPenalty = longLines > 6 ? 6 : longLines > 2 ? 3 : 0;
    const tablePenalty = containsLikelyTablePatterns(lines) ? 6 : 0;
    const weakDatePenalty = hasWeakDateFormatOnly(cvText) && !hasGoodDateFormat(cvText) ? 4 : 0;
    const emailPenalty = hasEmail && !professionalEmail ? 3 : 0;

    const rawScore =
        sectionPoints
        + contactPoints
        + bulletPoints
        + quantifiedPoints
        + headingPoints
        + datePoints
        + lengthPoints
        - readabilityPenalty
        - tablePenalty
        - weakDatePenalty
        - emailPenalty;
    const score = clamp(Math.round(rawScore), 20, 99);

    const notes: string[] = [];
    if (!hasBullets) notes.push('Use bullet points for achievements and responsibilities.');
    if (quantifiedMatches.length < 2) notes.push('Add measurable outcomes (percentages, revenue, counts).');
    if (longLines > 2) notes.push('Avoid long paragraphs; keep lines concise for ATS parsing.');
    if (profile.skills.length < 5) notes.push('Add more role-specific skills for stronger ATS matching.');
    if (!hasGoodDateFormat(cvText)) notes.push('Use ATS-friendly date formats like YYYY, MM/YYYY, or Month YYYY.');
    if (containsLikelyTablePatterns(lines)) notes.push('Avoid tables/multi-column formatting; use a simple single-column layout.');
    if (hasEmail && !professionalEmail) notes.push('Use a professional email address format.');
    if (!hasLinkedIn) notes.push('Add a direct LinkedIn profile URL in contact information.');

    return { score, notes };
}

function getQuickIntakeSignals(cvText: string): {
    skipAi: boolean;
    forcedAiCvSignal: boolean | null;
    reason: 'empty' | 'non_cv' | null;
} {
    const words = cvText.split(/\s+/).filter(Boolean);
    const normalized = normalizeText(cvText);
    const hasContact = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(cvText)
        || /(?:\+?\d[\d\s().-]{7,}\d)/.test(cvText)
        || /linkedin\.com\/in\/[^\s]+/i.test(cvText);
    const resumeHintHits = countPhraseHits(normalized, [
        'experience',
        'work experience',
        'education',
        'skills',
        'projects',
        'certification',
        'professional summary',
        'resume',
        'curriculum vitae',
        'الخبرة',
        'التعليم',
        'المهارات',
        'المشاريع',
        'الشهادات',
    ]);

    if (words.length < 12 || normalized.length < 70) {
        return { skipAi: true, forcedAiCvSignal: false, reason: 'empty' };
    }

    if (words.length < 85 && resumeHintHits < 2 && !hasContact) {
        return { skipAi: true, forcedAiCvSignal: false, reason: 'non_cv' };
    }

    return { skipAi: false, forcedAiCvSignal: null, reason: null };
}

/**
 * ══════════════════════════════════════════════════════════════════════════
 *  MULTI-AGENT CV EXTRACTION (Cost-Optimized)
 * ──────────────────────────────────────────────────────────────────────────
 *  Agent 1 (FREE — Code): Builds a compact Persona JSON from Layer 1/2/4
 *  Agent 2 (NVIDIA API): Receives ONLY the slim persona (~200 words)
 *                         instead of the raw CV (~2000+ words).
 *  Result: ~90% token reduction per NVIDIA call.
 * ══════════════════════════════════════════════════════════════════════════
 */

/** Agent 1: Build slim persona from pre-parsed data (FREE — zero API cost) */
function buildCandidatePersona(
    cvText: string,
    parsed: ParsedCV,
    layer4?: import('@/lib/cv-parser/heuristic-engine').Layer4PreScreenResult,
    layer2e?: import('@/lib/cv-parser/semantic-enhancer').Layer2EnhancedResult,
    ruleBridge?: import('@/lib/cv-parser/rule-based-semantic-bridge').RuleBasedBridgeResult,
    domainClarity?: { score: number; label: string },
): Record<string, unknown> {
    const fullName = parsed.fullName || '';
    const skills = uniqueStrings([...(parsed.skills || [])]).slice(0, 15);
    const yearsOfExperience = layer4?.timeDecay?.totalYears ?? 0;
    const toneGrade = layer4?.toneAnalysis?.toneGrade ?? 'unknown';
    const inferredSkills = (layer4?.inferredSkills || []).slice(0, 8).map(s => s.skill);
    const seniorityLevel = layer2e?.roleContext?.seniorityLevel ?? 'unknown';
    const primaryDomain = layer2e?.roleContext?.primaryDomain ?? 'unknown';
    const strongCategories = (layer2e?.conceptTaxonomy?.strongCategories || []).slice(0, 5);
    const topStrengths = (layer2e?.microSummary?.topStrengths || []).slice(0, 3);
    const fitLabel = layer2e?.microSummary?.fitLabel ?? 'unknown';

    // Extract a brief summary (first 300 chars of summary section or CV top)
    const summarySnippet = (parsed.summary || cvText.slice(0, 300)).slice(0, 300);

    return {
        full_name: fullName,
        summary_snippet: summarySnippet,
        skills,
        inferred_skills: inferredSkills,
        years_of_experience: yearsOfExperience,
        seniority: seniorityLevel,
        domain: primaryDomain,
        strong_categories: strongCategories,
        top_strengths: topStrengths,
        fit_label: fitLabel,
        tone_grade: toneGrade,
        heuristic_score: layer4?.heuristicScore ?? null,
        recommendation: layer4?.recommendation ?? null,
        // Rule-Based Semantic Bridge signals (new)
        rule_based_bridge: ruleBridge ? {
            score: ruleBridge.score,
            domain_overlap: ruleBridge.domainOverlap,
            expanded_matches: ruleBridge.expandedMatches.slice(0, 6),
            top_notes: ruleBridge.notes.slice(0, 3),
        } : null,
        domain_clarity: domainClarity ?? null,
    };
}

/** Agent 2: Send slim persona JSON to NVIDIA for focused extraction */
async function tryNvidiaExtraction(
    cvText: string,
    parsed?: ParsedCV,
    layer4?: import('@/lib/cv-parser/heuristic-engine').Layer4PreScreenResult,
    layer2e?: import('@/lib/cv-parser/semantic-enhancer').Layer2EnhancedResult,
    ruleBridge?: import('@/lib/cv-parser/rule-based-semantic-bridge').RuleBasedBridgeResult,
    domainClarity?: { score: number; label: string },
): Promise<{ extraction: NvidiaCvExtraction | null; error: string | null }> {
    try {
        // If we have pre-parsed data, use the slim Multi-Agent approach
        const useSlimAgent = Boolean(parsed && (layer4 || layer2e));

        let prompt: string;
        if (useSlimAgent) {
            const persona = buildCandidatePersona(cvText, parsed!, layer4, layer2e, ruleBridge, domainClarity);
            prompt = [
                'You are an expert ATS reviewer. Analyze this candidate persona report (pre-extracted by our system) and return JSON only.',
                'Candidate Persona Report:',
                JSON.stringify(persona, null, 1),
                '',
                'Return JSON with this schema:',
                '{"is_cv":boolean,"full_name":string,"headline":string,"summary":string,"skills":string[],"experience":string[],"education":string[],"projects":string[],"certifications":string[],"ats_score":number}',
                'Rules:',
                '- Infer experience/education/projects from the summary and domain context.',
                '- ats_score 0-100 based on completeness, skills depth, seniority, and rule_based_bridge score if available.',
                '- If rule_based_bridge is provided, weight its domain_overlap and expanded_matches into your ats_score assessment.',
                '- If domain_clarity is high (>=70), the candidate has a clear career focus — boost ats_score slightly.',
                '- Keep arrays concise (max 12 items).',
            ].join('\n');
        } else {
            // Fallback: legacy full-text approach (only if no pre-parsed data)
            prompt = [
                'You are a resume parser and ATS reviewer.',
                'Read the CV text and return JSON only.',
                'JSON schema:',
                '{"is_cv":boolean,"full_name":string,"headline":string,"summary":string,"skills":string[],"experience":string[],"education":string[],"projects":string[],"certifications":string[],"ats_score":number}',
                'Rules:',
                '- Keep arrays concise (max 12 items each).',
                '- ats_score must be 0-100.',
                '- If this is not a CV, set is_cv to false.',
                `CV text:\n${cvText.slice(0, 12000)}`,
            ].join('\n');
        }

        const responseText = await getNvidiaResponse(
            [
                { role: 'system', content: 'You parse resumes and return strict JSON only.' },
                { role: 'user', content: prompt },
            ],
            {
                useCase: 'extraction',
                temperature: 0.1,
                maxTokens: useSlimAgent ? 400 : 600, // Slim agent needs fewer output tokens too
                timeoutMs: useSlimAgent ? 5000 : 7000, // Faster response with less input
            },
        );

        const jsonMatch = responseText.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            return { extraction: null, error: 'NVIDIA response did not include JSON' };
        }

        const extractionResult = JSON.parse(jsonMatch[0]) as NvidiaCvExtraction;
        return { extraction: extractionResult, error: null };
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown NVIDIA error';
        return { extraction: null, error: message };
    }
}

function getFallbackSkillsForTrack(trackKey: string): string[] {
    const key = String(trackKey || '').toLowerCase();
    if (key.includes('data')) {
        return ['SQL', 'Python', 'Excel', 'Data Visualization', 'Statistics', 'Communication'];
    }
    if (key.includes('frontend') || key.includes('ui')) {
        return ['HTML', 'CSS', 'JavaScript', 'React', 'TypeScript', 'Responsive Design'];
    }
    if (key.includes('backend')) {
        return ['Node.js', 'API Design', 'SQL', 'System Design', 'Testing', 'Git'];
    }
    if (key.includes('mobile')) {
        return ['Flutter', 'React Native', 'REST APIs', 'Debugging', 'State Management', 'Git'];
    }
    if (key.includes('qa') || key.includes('test')) {
        return ['Manual Testing', 'Test Cases', 'Bug Tracking', 'Automation Basics', 'API Testing', 'Attention to Detail'];
    }
    return ['Communication', 'Problem Solving', 'Teamwork', 'Ownership', 'Time Management', 'Documentation'];
}

function buildAutoFix(profile: ParsedCvProfile, validation: CvValidationReport, cvText: string): CvAutoFixPatch {
    const primaryTrack = profile.suggestedTracks?.[0] || '';
    const trackLabel = getTrackLabel(primaryTrack) || (isLikelyHeadlineValue(profile.headline) ? profile.headline : 'Professional');
    const fallbackSkills = getFallbackSkillsForTrack(primaryTrack);
    const fixedSkills = profile.skills.length >= 5
        ? uniqueStrings([...(profile.skills || [])]).slice(0, 20)
        : uniqueStrings([...(profile.skills || []), ...fallbackSkills]).slice(0, 20);

    const summaryFromCv = extractSummaryFromCv(cvText);
    const fixedSummary = profile.summary && scoreSummaryQuality(profile.summary) >= 2
        ? profile.summary.trim().slice(0, 420)
        : summaryFromCv && scoreSummaryQuality(summaryFromCv) >= 2
            ? summaryFromCv.trim().slice(0, 420)
            : `Results-driven ${trackLabel} with hands-on experience in ${fixedSkills.slice(0, 4).join(', ')}. Focused on delivering measurable outcomes, clean execution, and strong cross-team collaboration.`;

    const fixedHeadline = profile.headline && isLikelyHeadlineValue(profile.headline)
        ? profile.headline.trim()
        : (extractHeadlineFromCv(cvText) || trackLabel);

    const extractedExperience = extractSectionEntries(cvText, /^(experience|work\s+experience|professional\s+experience|employment|work\s+history)$/i, 12);
    const fixedExperience = profile.experience.length > 0
        ? profile.experience
        : extractedExperience.length > 0
            ? extractedExperience
            : [];

    const extractedEducation = extractSectionEntries(cvText, /^(education|education\s+and\s+training|academic\s+background)$/i, 8);
    const fixedEducation = profile.education.length > 0
        ? profile.education
        : extractedEducation.length > 0
            ? extractedEducation
            : ['Degree/Program - Institution | Graduation Year'];

    const extractedProjects = extractSectionEntries(cvText, /^(projects?|portfolio)$/i, 8);
    const fixedProjects = profile.projects.length > 0
        ? profile.projects
        : extractedProjects.length > 0
            ? extractedProjects
            : ['Project Name - Tech Stack - Quantified impact/result'];

    const extractedCertifications = extractSectionEntries(cvText, /^(certifications?|certificates|courses)$/i, 8);
    const fixedCertifications = profile.certifications.length > 0
        ? profile.certifications
        : extractedCertifications.length > 0
            ? extractedCertifications
            : ['Relevant Certification - Issuer'];

    const hasRecoverableSignals = (
        Boolean(profile.fullName || profile.email || profile.phone || inferFullName(cvText))
        && (
            profile.summary.trim().length >= 30
            || summaryFromCv.trim().length >= 30
            || profile.skills.length >= 2
            || fixedSkills.length >= 2
            || fixedExperience.length > 0
            || fixedEducation.length > 0
            || fixedProjects.length > 0
            || fixedCertifications.length > 0
        )
    );

    return {
        canProceedWithFix: !validation.isLikelyBookContent && (validation.isCvLike || hasRecoverableSignals),
        summary: fixedSummary,
        headline: fixedHeadline,
        skills: fixedSkills,
        experience: fixedExperience,
        education: fixedEducation,
        projects: fixedProjects,
        certifications: fixedCertifications,
        recommendations: uniqueStrings([
            ...validation.recommendations,
            'Use standard section titles exactly (Summary, Skills, Work Experience, Education, Projects/Certifications).',
            'Keep one-column layout, avoid tables/text boxes/icons.',
            'Use ATS-friendly dates: MM/YYYY - Present.',
        ]),
    };
}

async function computeSemanticAtsBridge(profile: ParsedCvProfile, cvText: string): Promise<{
    score: number;
    notes: string[];
    fallback: boolean;
}> {
    try {
        const scorer = getScoringModule('balanced');
        const roleHintText = [
            profile.headline,
            profile.summary,
            ...(profile.suggestedTracks || []),
        ].join(' ');

        const requiredSkills = uniqueStrings([
            ...extractSkillsFromText(roleHintText),
            ...extractSkillsFromText(cvText.slice(0, 2500)),
            ...(profile.skills || []).slice(0, 12),
        ]).slice(0, 20);

        const candidateSkills = uniqueStrings([
            ...(profile.skills || []),
            ...extractSkillsFromText((profile.experience || []).join(' ')),
            ...extractSkillsFromText((profile.projects || []).join(' ')),
            ...extractSkillsFromText((profile.certifications || []).join(' ')),
        ]).slice(0, 28);

        if (candidateSkills.length === 0 || requiredSkills.length === 0) {
            return {
                score: 55,
                notes: ['Semantic layer used a fallback score because extracted skill evidence was limited.'],
                fallback: true,
            };
        }

        const semanticResult = await scorer.scoreJobMatch({
            candidate: {
                roleTitle: profile.headline || profile.suggestedTracks?.[0] || 'Candidate',
                headline: profile.headline,
                summary: profile.summary,
                skills: candidateSkills,
                experiences: (profile.experience || []).slice(0, 8).map((item) => ({
                    title: item.slice(0, 90),
                    achievements: [item],
                })),
                projects: (profile.projects || []).slice(0, 6).map((item) => ({
                    name: item.slice(0, 80),
                    skills: extractSkillsFromText(item),
                    hasQuantifiedImpact: /(\d+%|\b\d+\+\b|\$\s?\d+)/.test(item),
                })),
                certifications: (profile.certifications || []).slice(0, 10),
                totalExperienceMonths: 24,
                relevantExperienceMonths: 24,
                educationLevel: 'none',
                profileCompleteness: Math.min(1, (profile.summary?.length || 0) / 500),
            },
            job: {
                title: profile.headline || 'Target Role',
                description: `${profile.summary || ''}\n${(profile.experience || []).join('\n')}`.trim(),
                requiredSkills,
                optionalSkills: requiredSkills.slice(0, 10),
                minExperienceMonths: 0,
                preferredExperienceMonths: 24,
                requiredEducationLevel: 'none',
                employmentType: 'unknown',
                workMode: 'unknown',
            },
        });

        return {
            score: clamp(Math.round(semanticResult.score), 0, 100),
            notes: [
                `Semantic match layer scored ${Math.round(semanticResult.score)}% based on role/skills alignment.`,
            ],
            fallback: false,
        };
    } catch {
        return {
            score: 58,
            notes: ['Semantic layer fallback applied (model unavailable).'],
            fallback: true,
        };
    }
}

function buildValidation(
    cvText: string,
    profile: ParsedCvProfile,
    sections: CvSectionReport[],
    atsScore: number,
    aiCvSignal: boolean | null,
    options?: { fileName?: string; enforceFileName?: boolean; isTrainingMode?: boolean },
): CvValidationReport {
    const isTraining = options?.isTrainingMode === true;

    const words = cvText.split(/\s+/).filter(Boolean);
    const lines = toLines(cvText);
    const normalized = normalizeText(cvText);
    const sectionOrder = detectSectionOrder(cvText, profile);

    const resumeHints = [
        'experience',
        'education',
        'skills',
        'projects',
        'certification',
        'resume',
        'curriculum vitae',
        'الخبرة',
        'التعليم',
        'المهارات',
        'المشاريع',
        'الشهادات',
    ];
    const hintCount = resumeHints.filter((hint) => normalized.includes(hint)).length;

    const hasEmail = Boolean(profile.email);
    const hasPhone = Boolean(profile.phone);
    const hasLinkedIn = /linkedin\.com\/in\/[^\s]+/i.test(cvText);
    const contactSignalCount = Number(hasEmail) + Number(hasPhone) + Number(hasLinkedIn);
    const profileSignalCount =
        Number(profile.summary.trim().length >= 30)
        + Number(profile.skills.length >= 3)
        + Number(profile.experience.length >= 1)
        + Number(profile.education.length >= 1)
        + Number((profile.projects.length + profile.certifications.length) >= 1);
    const professionalEmail = hasEmail ? isProfessionalEmail(profile.email) : false;
    const fileNameEnforced = options?.enforceFileName !== false;
    const fileNamePass = options?.fileName ? isAtsFriendlyFileName(options.fileName, isTraining) : true;
    const fileNameGatePass = fileNameEnforced ? fileNamePass : true;
    const decorativeSymbols = hasDenseDecorativeSymbols(cvText);
    const headerFooterNoise = hasLikelyHeaderFooterNoise(lines);
    const tableLikeFormatting = containsLikelyTablePatterns(lines);
    const formattingPass = !tableLikeFormatting && !decorativeSymbols && !headerFooterNoise;

    const presentSections = sections.filter((section) => section.present);
    const missingSections = sections.filter((section) => !section.present);

    const rawBookLike = isLikelyBookContent(lines, normalized);
    const likelyStructuredCv = presentSections.length >= (isTraining ? 1 : 3) && (isTraining || contactSignalCount >= 1 || profileSignalCount >= 2);
    const bookLike = rawBookLike && !likelyStructuredCv && hintCount < 3;
    const cvEvidenceScore = clamp(
        Math.round(
            (presentSections.length * 8)
            + (Math.min(hintCount, 5) * 8)
            + (contactSignalCount * 15)
            + (profileSignalCount * 9)
            + ((isTraining ? (words.length >= 25 && words.length <= 6000) : (words.length >= 80 && words.length <= 3400)) ? 14 : 0)
        ),
        0,
        100,
    );
    const minSections = isTraining ? 1 : MIN_REQUIRED_SECTIONS;
    const heuristicCvSignal = isTraining
        ? (words.length >= 20 && words.length <= 5000 && (hintCount >= 1 || presentSections.length >= 1))
        : (words.length >= 80 && words.length <= 3400 && hintCount >= 2 && presentSections.length >= 3 && !bookLike && (contactSignalCount >= 1 || profileSignalCount >= 2));

    const aiSupportsCv = aiCvSignal === true;
    const aiRejectsCv = aiCvSignal === false;
    let isCvLike = heuristicCvSignal;

    if (aiSupportsCv && presentSections.length >= (isTraining ? 1 : 2) && !bookLike && (isTraining || (contactSignalCount >= 1 || profileSignalCount >= 2))) {
        isCvLike = true;
    }
    if (aiRejectsCv && cvEvidenceScore < 55) {
        isCvLike = false;
    }
    if (bookLike) {
        isCvLike = false;
    }
    if (contactSignalCount === 0 && cvEvidenceScore < (isTraining ? 20 : 60)) isCvLike = false;
    if (words.length < (isTraining ? 30 : 60)) isCvLike = false;

    const isNearEmpty = words.length < 20 || normalized.length < 90;
    if (isNearEmpty) {
        isCvLike = false;
    }

    const structuralPass = (
        isCvLike
        && presentSections.length >= minSections
        && fileNameGatePass
        && sectionOrder.sectionOrderPass
        && formattingPass
    );
    const atsPass = isCvLike && atsScore >= MIN_ATS_SCORE;
    const isValid = structuralPass && atsPass;
    const sectionScore = Math.round((presentSections.length / REQUIRED_SECTION_KEYS.length) * 100);

    const issues: string[] = [];
    if (isNearEmpty) issues.push('Uploaded file appears empty or unreadable.');
    if (!isCvLike) issues.push('Uploaded file does not look like a standard CV/resume.');
    if (!hasEmail && !isTraining) issues.push('Missing contact email in CV.');
    if (contactSignalCount === 0 && !isTraining) issues.push('No clear contact block detected (email/phone/LinkedIn).');
    if (hasEmail && !professionalEmail) issues.push('Email format looks unprofessional for ATS screening.');
    if (!hasGoodDateFormat(cvText)) issues.push('ATS-friendly date format is missing (YYYY or MM/YYYY or Month YYYY).');
    if (!fileNamePass && !isTraining) issues.push('File name is not ATS-friendly (use format like First-Last-Resume.pdf).');
    if (!sectionOrder.sectionOrderPass) issues.push(...sectionOrder.issues);
    if (tableLikeFormatting) issues.push('Complex table/multi-column formatting detected; ATS may parse it poorly.');
    if (decorativeSymbols) issues.push('Decorative icons/symbols detected; ATS-safe CVs should avoid graphic-heavy content.');
    if (headerFooterNoise) issues.push('Possible header/footer text repetition detected; ATS may ignore repeated header/footer content.');
    if (presentSections.length < minSections) {
        issues.push(`CV must include at least ${minSections} core sections.`);
    }
    for (const section of missingSections) {
        issues.push(`Missing section: ${section.label}.`);
    }
    if (!atsPass) {
        issues.push(`ATS score is below ${MIN_ATS_SCORE}.`);
    }

    const recommendations: string[] = [];
    if (isNearEmpty) recommendations.push('Upload a non-empty CV file (PDF/DOCX) with readable text content.');
    if (contactSignalCount === 0) recommendations.push('Add a clear contact block at the top (name, email, phone, LinkedIn).');
    if (!hasEmail || !hasPhone) recommendations.push('Add both email and phone at the top of your CV.');
    if (!hasLinkedIn) recommendations.push('Add your direct LinkedIn profile URL.');
    if (!fileNamePass) recommendations.push('Rename file to ATS-friendly format: First-Last-Resume.pdf');
    if (!sections.find((section) => section.key === 'summary')?.present) {
        recommendations.push('Add a concise professional summary (3-4 lines).');
    }
    if (!sections.find((section) => section.key === 'projects_or_certifications')?.present) {
        recommendations.push('Include at least one project or certification section.');
    }
    if (!sectionOrder.sectionOrderPass) {
        recommendations.push('Keep section order: Contact > Summary > Skills > Work Experience > Education > Certifications/Projects.');
    }
    if (!hasGoodDateFormat(cvText)) {
        recommendations.push('Use clear dates like 2023 - Present, 03/2023 - Present, or January 2023 - Present.');
    }
    if (headerFooterNoise) {
        recommendations.push('Avoid heavy headers/footers and keep contact details in main body at the top.');
    }
    if (!atsPass) {
        recommendations.push('Use standard headings and concise bullet points to improve ATS readability.');
    }
    if (!isValid) {
        recommendations.push('Use ATS-safe fonts (Arial/Calibri/Times New Roman/Helvetica/Roboto), simple dark text on white, and avoid icons/charts.');
    }

    return {
        isCvLike,
        isLikelyBookContent: bookLike,
        cvEvidenceScore,
        structuralPass,
        atsPass,
        isValid,
        fileNamePass,
        fileNameEnforced,
        sectionOrderPass: sectionOrder.sectionOrderPass,
        formattingPass,
        sectionScore,
        minimumSectionsRequired: minSections,
        minimumAtsScore: MIN_ATS_SCORE,
        detectedSectionOrder: sectionOrder.detectedSectionOrder,
        detectedSections: sections,
        presentSections: presentSections.map((section) => section.label),
        missingSections: missingSections.map((section) => section.label),
        issues: uniqueStrings(issues),
        recommendations: uniqueStrings(recommendations),
    };
}

export async function runCvIntake(
    cvText: string,
    options?: { 
        fileName?: string; 
        enforceFileName?: boolean; 
        isTrainingMode?: boolean;
        skipEducation?: boolean; 
        skipExperience?: boolean; 
        skipCertification?: boolean 
    },
): Promise<CvIntakeResult> {
    console.log('[CV-Intake] 🚀 Starting 5-Layer Analysis...');

    const parsed = parseCVText(cvText);
    const quickSignals = getQuickIntakeSignals(cvText);

    // ── Layer 1: Text Parsing ─────────────────────────────────────────
    console.log(`[CV-Intake] 📄 Layer 1: Parsed CV → ${parsed.skills.length} skills, ${parsed.experience.length} exp entries`);

    // ── Layer 4: Run heuristic pre-screen (zero API cost) ───────────
    console.log('[CV-Intake] 🔍 Layer 4: Heuristic Pre-Screen...');
    const yearsOfExperience = calculateYearsOfExperience(parsed.experience.join('\n') || cvText);
    const dummyJD = parseJobDescription('');
    const keywordResult = extractAndCompareKeywords(cvText, '');
    const cvSkillsForL4 = extractSkillsFromText(cvText.slice(0, 5000));
    const layer4Result = runLayer4PreScreen(
        cvText,
        cvSkillsForL4,
        dummyJD,
        keywordResult,
        0,
    );
    console.log(`[CV-Intake] 🔍 Layer 4: Score=${layer4Result.heuristicScore}, Rec=${layer4Result.recommendation}, Conf=${layer4Result.hardFilter.confidence}%`);

    // ── Layer 4 Early Exit: Skip NVIDIA if heuristic is outside the Zone of Uncertainty (40-80%) ───
    const heuristicConfidence = layer4Result.heuristicScore;
    const layer4SkipAi = quickSignals.skipAi || (
        layer4Result.skipLLM
    ) || (heuristicConfidence >= 80 || heuristicConfidence < 40);

    // ── Layer 5: LLM (NVIDIA) ───────────────────────────────────────
    if (layer4SkipAi) {
        console.log(`[CV-Intake] ⚡ Layer 5: LLM skipped (${quickSignals.reason || 'fast-path'} → conf=${layer4Result.hardFilter.confidence}%)`);
    } else {
        console.log('[CV-Intake] 🤖 Layer 5: Calling NVIDIA LLM...');
    }

    const aiResult = layer4SkipAi
        ? {
            extraction: null,
            error: layer4Result.skipLLM
                ? `AI skipped by Layer 4: ${layer4Result.reason}`
                : `AI extraction skipped (${quickSignals.reason || 'fast-path'})`,
        }
        : await tryNvidiaExtraction(cvText, parsed, layer4Result, undefined);
    const profile = mergeParsedProfile(cvText, parsed, aiResult.extraction);
    const sections = detectSections(cvText, profile);

    // ── Layer 3: Rule-Based Semantic Bridge ─────────────────────────
    console.log('[CV-Intake] 🌉 Layer 3: Rule-Based Semantic Bridge...');
    const cvOntologySkillsForBridge = Array.from(getGlobalSkillTrie().extract(cvText));
    const parsedJDForBridge = parseJobDescription(''); // standalone CV intake — no JD
    const ruleBridgeForLlm = runRuleBasedSemanticBridge(cvText, cvOntologySkillsForBridge, parsedJDForBridge);
    console.log(`[CV-Intake] 🌉 Layer 3: Bridge Score=${ruleBridgeForLlm.score}, Overlap=[${ruleBridgeForLlm.domainOverlap.join(', ') || 'none'}]`);

    // Re-run NVIDIA extraction with bridge context if it was attempted without it
    if (aiResult.extraction && !aiResult.error) {
        console.log(`[CV-Intake] 🤖 Layer 5: LLM returned ATS=${aiResult.extraction.ats_score}`);
    }

    // ── Layer 2 Enhanced: Role context, taxonomy, micro-summary ─────
    console.log('[CV-Intake] 🧠 Layer 2: Semantic Enhancements...');
    const allCvSkills = uniqueStrings([
        ...profile.skills,
        ...cvSkillsForL4,
    ]);
    const layer2Enhanced = runLayer2Enhancements(
        cvText,
        allCvSkills,
        [],  // JD skills (empty for standalone CV intake)
        allCvSkills,
        [],  // Missing skills
        100, // Match percent (self-match)
        yearsOfExperience,
        profile.fullName || undefined,
    );
    console.log(`[CV-Intake] 🧠 Layer 2: Domain=${layer2Enhanced.roleContext?.primaryDomain || 'unknown'}, Seniority=${layer2Enhanced.roleContext?.seniorityLevel || 'unknown'}`);

    // ── Layer Scoring & Blending ─────────────────────────────────────
    console.log('[CV-Intake] ⚖️  Computing layer scores...');
    const heuristicAts = computeHeuristicAts(cvText, sections, profile);
    const semanticAts = await computeSemanticAtsBridge(profile, cvText);
    const aiAts = typeof aiResult.extraction?.ats_score === 'number'
        ? clamp(Math.round(aiResult.extraction?.ats_score), 0, 100)
        : null;

    // Rule-Based Semantic Bridge score (zero-cost, instant — already computed above)
    const bridgeAts = ruleBridgeForLlm.score;

    // Blending formula with 4 sources:
    // - heuristic (logic): core rule-based ATS
    // - semantic (embedding): nomic-embed-text similarity
    // - bridge (rule-based semantic): domain/skill/taxonomy overlap
    // - llm: NVIDIA extraction score
    let hybridAtsScore: number;
    let blendWeights: { logic: number; semantic: number; bridge: number; llm: number };

    if (aiAts === null) {
        // No LLM: heuristic 55%, semantic 20%, bridge 25%
        hybridAtsScore = clamp(Math.round(
            (heuristicAts.score * 0.55) +
            (semanticAts.score * 0.20) +
            (bridgeAts * 0.25)
        ), 0, 100);
        blendWeights = { logic: 0.55, semantic: 0.20, bridge: 0.25, llm: 0 };
        console.log(`[CV-Intake] ⚖️  Blend (no LLM): Logic=${heuristicAts.score}×0.55 + Semantic=${semanticAts.score}×0.20 + Bridge=${bridgeAts}×0.25 = ${hybridAtsScore}`);
    } else {
        // With LLM: heuristic 40%, semantic 15%, bridge 15%, llm 30%
        hybridAtsScore = clamp(Math.round(
            (heuristicAts.score * 0.40) +
            (semanticAts.score * 0.15) +
            (bridgeAts * 0.15) +
            (aiAts * 0.30)
        ), 0, 100);
        blendWeights = { logic: 0.40, semantic: 0.15, bridge: 0.15, llm: 0.30 };
        console.log(`[CV-Intake] ⚖️  Blend (with LLM): Logic=${heuristicAts.score}×0.40 + Semantic=${semanticAts.score}×0.15 + Bridge=${bridgeAts}×0.15 + LLM=${aiAts}×0.30 = ${hybridAtsScore}`);
    }

    const validation = buildValidation(
        cvText,
        profile,
        sections,
        heuristicAts.score,
        layer4Result.hardFilter.fastTrack ? true : (layer4Result.hardFilter.rejected ? false : null),
        options,
    );
    const autoFix = buildAutoFix(profile, validation, cvText);

    const wordCount = cvText.split(/\s+/).filter(Boolean).length;
    const finalAtsScore = validation.isCvLike
        ? hybridAtsScore
        : (
            wordCount < 12
                ? 0
                : wordCount < 40
                    ? 5
                    : wordCount < 80
                        ? 10
                        : Math.min(20, Math.round(hybridAtsScore * 0.3))
        );

    const level: CvAtsReport['level'] = finalAtsScore >= 80
        ? 'strong'
        : finalAtsScore >= 65
            ? 'good'
            : finalAtsScore >= 50
                ? 'needs_improvement'
                : 'weak';

    const phase1Issues = validation.issues.filter((issue) =>
        /does not look like|book|contact email|file name|corrupted|empty/i.test(issue)
    );
    const phase2Issues = validation.issues.filter((issue) =>
        /section|date format|table|formatting|header\/footer|education|experience|skills|summary/i.test(issue)
    );
    const phase3Notes = uniqueStrings([
        ...heuristicAts.notes,
        ...semanticAts.notes,
    ]);

    return {
        parsedProfile: profile,
        validation,
        autoFix,
        ats: {
            score: finalAtsScore,
            level,
            source: 'hybrid',
            notes: phase3Notes,
        },
        phases: {
            phase1: {
                name: 'completeness',
                passed: validation.isCvLike && (validation.fileNameEnforced ? validation.fileNamePass : true),
                issues: uniqueStrings(phase1Issues),
            },
            phase2: {
                name: 'validation',
                passed: validation.structuralPass,
                score: validation.sectionScore,
                issues: uniqueStrings(phase2Issues),
            },
            phase3: {
                name: 'evaluation',
                passed: validation.isCvLike && finalAtsScore >= (options?.isTrainingMode ? (MIN_ATS_SCORE - 15) : MIN_ATS_SCORE),
                score: finalAtsScore,
                level,
                notes: phase3Notes,
            },
        },
        ai: {
            used: Boolean(aiResult.extraction),
            // For training/test mode, don't treat 429/timeout as a "fatal error" in the UI
            error: (aiResult.error && (!options?.isTrainingMode || (!aiResult.error.includes('429') && !aiResult.error.includes('timeout')))) 
                ? aiResult.error : null,
            note: aiResult.error ? `AI Fallback: ${aiResult.error}` : undefined
        },
        layers: {
            logic: {
                engine: 'typescript_rules',
                atsScore: heuristicAts.score,
                sectionScore: validation.sectionScore,
                isCvLike: validation.isCvLike,
                structuralPass: validation.structuralPass,
                atsPass: validation.atsPass,
            },
            semantic: {
                enabled: true,
                model: 'nomic-embed-text',
                score: semanticAts.score,
                notes: semanticAts.notes,
                fallback: semanticAts.fallback,
            },
            llm: {
                enabled: true,
                provider: 'ollama',
                used: Boolean(aiResult.extraction),
                atsScore: aiAts,
                error: aiResult.error,
            },
            blend: {
                preValidationScore: hybridAtsScore,
                finalScore: finalAtsScore,
                weights: blendWeights,
            },
        },
        layer4: layer4Result,
        layer2Enhanced,
    };

    // ── Final Summary ──────────────────────────────────────────────────────
    console.log(`[CV-Intake] ✅ FINAL: Score=${finalAtsScore}/100 (${level.toUpperCase()}) | Valid=${validation.isCvLike} | Layers: L1→L4→L3→L2→${aiAts === null ? 'L5(skip)' : 'L5'}`);
    console.log('─'.repeat(70));

    return {
        parsedProfile: profile,
        validation,
        autoFix,
        ats: {
            score: finalAtsScore,
            level,
            source: 'hybrid',
            notes: phase3Notes,
        },
        phases: {
            phase1: {
                name: 'completeness',
                passed: validation.isCvLike && (validation.fileNameEnforced ? validation.fileNamePass : true),
                issues: uniqueStrings(phase1Issues),
            },
            phase2: {
                name: 'validation',
                passed: validation.structuralPass,
                score: validation.sectionScore,
                issues: uniqueStrings(phase2Issues),
            },
            phase3: {
                name: 'evaluation',
                passed: validation.isCvLike && finalAtsScore >= (options?.isTrainingMode ? (MIN_ATS_SCORE - 15) : MIN_ATS_SCORE),
                score: finalAtsScore,
                level,
                notes: phase3Notes,
            },
        },
        ai: {
            used: Boolean(aiResult.extraction),
            error: (aiResult.error && (!options?.isTrainingMode || (!aiResult.error?.includes('429') && !aiResult.error?.includes('timeout')))) 
                ? aiResult.error : null,
            note: aiResult.error ? `AI Fallback: ${aiResult.error}` : undefined
        },
        layers: {
            logic: {
                engine: 'typescript_rules',
                atsScore: heuristicAts.score,
                sectionScore: validation.sectionScore,
                isCvLike: validation.isCvLike,
                structuralPass: validation.structuralPass,
                atsPass: validation.atsPass,
            },
            semantic: {
                enabled: true,
                model: 'nomic-embed-text',
                score: semanticAts.score,
                notes: semanticAts.notes,
                fallback: semanticAts.fallback,
            },
            llm: {
                enabled: true,
                provider: 'ollama',
                used: Boolean(aiResult.extraction),
                atsScore: aiAts,
                error: aiResult.error,
            },
            blend: {
                preValidationScore: hybridAtsScore,
                finalScore: finalAtsScore,
                weights: blendWeights,
            },
        },
        layer4: layer4Result,
        layer2Enhanced,
    };
}
