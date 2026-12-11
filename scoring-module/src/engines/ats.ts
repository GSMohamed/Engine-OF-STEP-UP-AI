import type {
    AtsScoreInput,
    ScoreComponent,
    ScoreModuleConfig,
    ScoreResult,
} from '../types';
import { calibrateScore, estimateConfidence } from '../calibration';
import { clamp, round, scoreToLevel, weightedAverage } from '../utils/math';
import { countQuantifiedStatements, extractTextQualitySignals, keywordDensity } from '../utils/text';
import { matchSkills } from '../utils/matching';

const REQUIRED_SECTIONS: Array<keyof NonNullable<AtsScoreInput['sectionPresence']>> = [
    'contactInfo',
    'professionalSummary',
    'skills',
    'workExperience',
    'education',
    'certificationsOrProjects',
];

const ATS_SECTION_ORDER = ['contact', 'summary', 'skills', 'experience', 'education', 'projects'];

function inferSectionsFromText(cvText: string): NonNullable<AtsScoreInput['sectionPresence']> {
    const normalized = cvText.toLowerCase();
    return {
        contactInfo: /@/.test(normalized)
            || /linkedin/.test(normalized)
            || /github/.test(normalized)
            || /portfolio/.test(normalized)
            || /\b(phone|mobile|tel|cell)\b/.test(normalized)
            || /\b\d{3}[-.\s]?\d{3,4}[-.\s]?\d{4}\b/.test(normalized)
            || /\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/.test(normalized),
        professionalSummary: /(summary|profile|objective|about me|executive profile|executive summary|career summary|career objective|personal statement|professional profile|career profile|professional summary)/.test(normalized),
        skills: /(skills|technical skills|core skills|core competencies|competencies|technical expertise|technical proficiencies|areas of expertise|key skills|tools and technologies|technologies)/.test(normalized),
        workExperience: /(experience|work experience|professional experience|work history|employment|employment history|career history|relevant experience|career experience)/.test(normalized),
        education: /(education|university|degree|college|academic|bachelor|master|phd|diploma|school|qualifications|academic background)/.test(normalized),
        certificationsOrProjects: /(projects|project|certification|certifications|certificates|portfolio|courses|training|professional development|professional certifications|licenses|selected projects|key projects|notable projects)/.test(normalized),
    };
}

function inferSectionOrderScore(sectionOrder: string[] | undefined): number {
    if (!sectionOrder || sectionOrder.length < 3) return 75;
    const normalized = sectionOrder.map((item) => String(item || '').toLowerCase());
    const positions = ATS_SECTION_ORDER.map((section) => normalized.findIndex((item) => item.includes(section)));
    const usable = positions.filter((position) => position >= 0);
    if (usable.length < 3) return 75;
    let monotonicPairs = 0;
    let totalPairs = 0;
    for (let i = 0; i < positions.length - 1; i += 1) {
        if (positions[i] < 0) continue;
        for (let j = i + 1; j < positions.length; j += 1) {
            if (positions[j] < 0) continue;
            totalPairs += 1;
            if (positions[i] <= positions[j]) monotonicPairs += 1;
        }
    }
    if (totalPairs === 0) return 75;
    return clamp((monotonicPairs / totalPairs) * 100, 0, 100);
}

function buildFormattingScore(input: AtsScoreInput): {
    score: number;
    issues: string[];
} {
    const formatting = input.formatting || {};
    let score = 100;
    const issues: string[] = [];

    if (formatting.isScanned) {
        score -= 45;
        issues.push('Scanned or image-like CV detected.');
    }
    if (formatting.hasTables || formatting.hasTextBoxes) {
        score -= 10;
        issues.push('Tables/text-boxes may break ATS parsing.');
    }
    if (formatting.hasMultiColumnLayout) {
        score -= 5;
        issues.push('Multi-column layout may reduce ATS accuracy.');
    }
    if (formatting.hasDecorativeIcons) {
        score -= 5;
        issues.push('Decorative icons may interfere with ATS reading.');
    }
    if (formatting.hasHeaderFooterNoise) {
        score -= 5;
        issues.push('Repeated header/footer content may be ignored by ATS.');
    }
    if (formatting.usesAllowedFonts === false) {
        score -= 8;
        issues.push('Non-standard fonts detected.');
    }
    if (formatting.usesSimpleColors === false) {
        score -= 6;
        issues.push('Complex visual styling can hurt ATS parsing.');
    }

    return {
        score: clamp(score, 0, 100),
        issues,
    };
}

export async function scoreAts(input: AtsScoreInput, config: ScoreModuleConfig): Promise<ScoreResult> {
    const atsWeights = config.weights.ats;
    const sections = input.sectionPresence || inferSectionsFromText(input.cvText || '');
    const presentSections = REQUIRED_SECTIONS.filter((sectionKey) => Boolean(sections[sectionKey]));
    const missingSections = REQUIRED_SECTIONS.filter((sectionKey) => !sections[sectionKey]);

    const structureCoverage = presentSections.length / REQUIRED_SECTIONS.length;
    const sectionOrderScore = inferSectionOrderScore(input.sectionOrder);
    const structureScore = clamp((structureCoverage * 90) + (sectionOrderScore * 0.10), 0, 100);

    const formattingEvaluation = buildFormattingScore(input);
    const formattingScore = formattingEvaluation.score;

    const jobKeywords = input.jobKeywords || [];
    const cvKeywordPool = [
        ...(input.cvKeywords || []),
        ...(input.cvSkills || []),
        ...(input.cvText ? input.cvText.split(/\r?\n/) : []),
    ];

    const keywordMatch = await matchSkills(cvKeywordPool, jobKeywords, [], config);
    const keywordDensityScore = keywordDensity(input.cvText || '', jobKeywords) * 100;
    // Keyword relevance: higher weight on skill match, with keyword density as minor signal
    const keywordRelevanceScore = jobKeywords.length === 0 ? 100 : clamp((keywordMatch.overall * 0.80) + (keywordDensityScore * 0.20), 0, 100);

    const achievements = input.achievements
        || (input.cvText || '').split(/\r?\n/).filter((line) => /^[-*\u2022\u25BA\u25AA\u2713\u2714\u2192\u00BB\d+[.)]]\s/.test(line.trim()));
    const quantifiedCount = countQuantifiedStatements(achievements);
    const quantifiedRatio = achievements.length > 0 ? quantifiedCount / achievements.length : 0;
    // Base score 50 when no achievements found (avoid over-penalizing)
    const quantifiedAchievementsScore = achievements.length === 0
        ? 50
        : clamp((quantifiedRatio * 60) + 50, 0, 100);

    const inferredQuality = input.cvText ? extractTextQualitySignals(input.cvText) : {
        wordCount: 0,
        avgSentenceLength: 24,
        bulletRatio: 0,
    };
    const quality = {
        wordCount: input.textQuality?.wordCount ?? inferredQuality.wordCount,
        avgSentenceLength: input.textQuality?.avgSentenceLength ?? inferredQuality.avgSentenceLength,
        bulletRatio: input.textQuality?.bulletRatio ?? inferredQuality.bulletRatio,
        typoRatio: input.textQuality?.typoRatio ?? 0.01,
    };

    const [idealMin, idealMax] = config.scoringThresholds.atsWordCountIdeal;
    const [acceptMin, acceptMax] = config.scoringThresholds.atsWordCountAcceptable;
    const wordCountScore = quality.wordCount >= idealMin && quality.wordCount <= idealMax
        ? 100
        : quality.wordCount >= acceptMin && quality.wordCount <= acceptMax
            ? 90
            : quality.wordCount >= 80
                ? 80
                : 65;
    const sentenceScore = quality.avgSentenceLength >= 8 && quality.avgSentenceLength <= 28
        ? 100
        : quality.avgSentenceLength <= 40
            ? 85
            : 70;
    const bulletScore = quality.bulletRatio >= 0.25
        ? 95
        : quality.bulletRatio >= 0.10
            ? 80
            : 65;
    const typoPenalty = clamp(quality.typoRatio * 120, 0, 20);
    const clarityScore = clamp((wordCountScore * 0.35) + (sentenceScore * 0.35) + (bulletScore * 0.30) - typoPenalty, 0, 100);

    const components: ScoreComponent[] = [
        {
            key: 'keyword_relevance',
            label: 'Keyword Relevance',
            weight: jobKeywords.length === 0 ? 0 : atsWeights.keywordRelevance,
            score: round(keywordRelevanceScore),
            weightedScore: jobKeywords.length === 0 ? 0 : round(keywordRelevanceScore * atsWeights.keywordRelevance),
            reason: jobKeywords.length === 0 
                ? 'General evaluation: no target job keywords provided.' 
                : `${Math.round(keywordMatch.strictCoverage * 100)}% strict and ${Math.round(keywordMatch.transferableCoverage * 100)}% transferable keyword alignment.`,
            signals: {
                matchedRequired: keywordMatch.matchedRequired.slice(0, 10),
                weakMatchedRequired: keywordMatch.weakMatchedRequired.slice(0, 10),
                missingRequired: keywordMatch.missingRequired.slice(0, 10),
            },
        },
        {
            key: 'quantified_achievements',
            label: 'Quantified Achievements',
            weight: atsWeights.quantifiedAchievements,
            score: round(quantifiedAchievementsScore),
            weightedScore: round(quantifiedAchievementsScore * atsWeights.quantifiedAchievements),
            reason: `${quantifiedCount} quantified statements found in ${achievements.length} achievement lines.`,
            signals: { quantifiedCount, achievementLines: achievements.length, quantifiedRatio: round(quantifiedRatio, 3) },
        },
        {
            key: 'clarity',
            label: 'Clarity & Readability',
            weight: atsWeights.clarity,
            score: round(clarityScore),
            weightedScore: round(clarityScore * atsWeights.clarity),
            reason: `Word count ${quality.wordCount}, avg sentence ${round(quality.avgSentenceLength, 1)} words.`,
            signals: quality,
        },
        {
            key: 'structure',
            label: 'Structure',
            weight: atsWeights.structure,
            score: round(structureScore),
            weightedScore: round(structureScore * atsWeights.structure),
            reason: `${presentSections.length}/${REQUIRED_SECTIONS.length} core sections detected.`,
            signals: { presentSections, missingSections, sectionOrderScore: round(sectionOrderScore) },
        },
        {
            key: 'formatting',
            label: 'ATS Formatting',
            weight: atsWeights.formatting,
            score: round(formattingScore),
            weightedScore: round(formattingScore * atsWeights.formatting),
            reason: formattingEvaluation.issues.length > 0
                ? formattingEvaluation.issues.slice(0, 2).join(' ')
                : 'ATS-safe formatting signals look good.',
            signals: { issues: formattingEvaluation.issues },
        },
    ];

    const rawScore = weightedAverage(components.map((component) => ({
        value: component.score,
        weight: component.weight,
    })));

    const confidence = estimateConfidence({
        candidateSignalCount: (input.cvSkills || []).length + (input.cvKeywords || []).length,
        cvSignalCount: presentSections.length + achievements.length,
        jobSignalCount: jobKeywords.length,
        evidenceCount: quantifiedCount + presentSections.length,
        hasCoreData: Boolean(input.cvText || (input.cvSkills || []).length > 0),
    });

    let calibrated = calibrateScore(rawScore, confidence, config.calibration, config.preset);

    const warnings: string[] = [];
    if (presentSections.length < config.thresholds.minimumSections) {
        warnings.push(`Less than ${config.thresholds.minimumSections} core sections are present.`);
    }
    if (formattingScore < 65) warnings.push('Formatting risk is high for ATS parsing.');
    if (keywordRelevanceScore < 55) warnings.push('Low overlap with job keywords.');
    if (quality.wordCount < 120) {
        const cap = quality.wordCount < 80 ? config.scoringThresholds.shortCvCap : config.scoringThresholds.moderateShortCvCap;
        calibrated = Math.min(calibrated, cap);
        warnings.push(`CV text appears too short (${quality.wordCount} words), limiting ATS confidence.`);
    }
    if (keywordRelevanceScore < 40) {
        calibrated = Math.min(calibrated, config.scoringThresholds.lowKeywordCap + 8);
        warnings.push('Keyword alignment is weak for the target role.');
    }
    if (calibrated < config.thresholds.minimumAts) warnings.push(`ATS score is below threshold ${config.thresholds.minimumAts}.`);

    const recommendations: string[] = [];
    if (missingSections.length > 0) recommendations.push(`Add missing sections: ${missingSections.join(', ')}.`);
    if (quantifiedCount < 3) recommendations.push('Add more measurable outcomes (percentages, totals, revenue, impact metrics).');
    if (quality.bulletRatio < 0.20) recommendations.push('Use concise bullet points in experience/projects.');
    if (formattingEvaluation.issues.length > 0) recommendations.push('Use single-column ATS-safe formatting with minimal visuals.');

    return {
        score: round(calibrated),
        rawScore: round(rawScore),
        confidence: round(confidence, 3),
        level: scoreToLevel(calibrated),
        preset: config.preset,
        components,
        reasons: [
            `Structure coverage: ${Math.round(structureCoverage * 100)}%.`,
            `Keyword alignment: ${Math.round(keywordRelevanceScore)}%.`,
            `Formatting stability: ${Math.round(formattingScore)}%.`,
        ],
        warnings,
        recommendations,
        details: {
            presentSections,
            missingSections,
            sectionOrderScore: round(sectionOrderScore),
            thresholdAts: config.thresholds.minimumAts,
        },
    };
}
