import type {
    JobPostInput,
    ScoreComponent,
    ScoreModuleConfig,
    ScoreResult,
} from '../types';
import { calibrateScore, estimateConfidence } from '../calibration';
import { clamp, round, scoreToLevel, weightedAverage } from '../utils/math';
import { containsAny } from '../utils/text';

function scoreRoleClarity(post: JobPostInput): {
    score: number;
    reason: string;
    signals: Record<string, unknown>;
} {
    const title = String(post.title || '').trim();
    const titleWords = title.split(/\s+/).filter(Boolean);
    const hasSeniority = /(intern|junior|mid|senior|lead|principal|manager|specialist)/i.test(title);
    const genericTitlePenalty = /(employee|staff|required|vacancy|job opening)/i.test(title) ? 18 : 0;
    const lengthScore = titleWords.length >= 2 && titleWords.length <= 7 ? 90 : 70;
    const seniorityBonus = hasSeniority ? 8 : 0;
    const score = clamp(lengthScore + seniorityBonus - genericTitlePenalty, 0, 100);

    return {
        score,
        reason: `Title clarity based on length and seniority specificity.`,
        signals: {
            titleWords: titleWords.length,
            hasSeniority,
            genericTitlePenalty,
        },
    };
}

function scoreRequirementsQuality(post: JobPostInput): {
    score: number;
    reason: string;
    signals: Record<string, unknown>;
} {
    const requirements = post.requirements || [];
    const responsibilities = post.responsibilities || [];
    const description = String(post.description || '');
    const totalRequirementItems = requirements.length + responsibilities.length;

    const requirementCountScore = totalRequirementItems >= 6 && totalRequirementItems <= 18
        ? 95
        : totalRequirementItems >= 4
            ? 80
            : 58;

    const measurableVerbs = /(build|design|optimize|deliver|analyze|lead|improve|deploy|maintain|measure)/i;
    const measurableCount = [...requirements, ...responsibilities].filter((item) => measurableVerbs.test(item)).length;
    const measurableScore = totalRequirementItems > 0
        ? clamp((measurableCount / totalRequirementItems) * 100, 0, 100)
        : 45;

    const sectionSignals = [
        /responsibilities/i.test(description),
        /requirements/i.test(description),
        /skills/i.test(description),
    ];
    const sectionScore = (sectionSignals.filter(Boolean).length / sectionSignals.length) * 100;

    const score = clamp((requirementCountScore * 0.45) + (measurableScore * 0.35) + (sectionScore * 0.20), 0, 100);
    return {
        score,
        reason: `${totalRequirementItems} requirement/responsibility items with ${measurableCount} measurable actions.`,
        signals: {
            totalRequirementItems,
            measurableCount,
            sectionScore: round(sectionScore),
        },
    };
}

function scoreSalaryLevelClarity(post: JobPostInput): {
    score: number;
    reason: string;
    signals: Record<string, unknown>;
} {
    const hasSalaryMin = Number.isFinite(post.salaryMin);
    const hasSalaryMax = Number.isFinite(post.salaryMax);
    const hasRange = hasSalaryMin && hasSalaryMax && (post.salaryMax || 0) > (post.salaryMin || 0);
    const hasSeniority = Boolean(String(post.seniority || '').trim()) || /(intern|junior|mid|senior|lead|principal)/i.test(post.title);
    const hasEmploymentType = post.employmentType && post.employmentType !== 'unknown';
    const hasLocation = Boolean(String(post.location || '').trim());
    const hasWorkMode = post.workMode && post.workMode !== 'unknown';

    let score = 35;
    if (hasRange) score += 35;
    else if (hasSalaryMin || hasSalaryMax) score += 18;

    if (hasSeniority) score += 12;
    if (hasEmploymentType) score += 10;
    if (hasWorkMode) score += 4;
    if (hasLocation) score += 4;

    return {
        score: clamp(score, 0, 100),
        reason: `Compensation and level clarity evaluated.`,
        signals: {
            hasRange,
            hasSeniority,
            hasEmploymentType,
            hasWorkMode,
            hasLocation,
        },
    };
}

function scoreBiasNoise(post: JobPostInput, config: ScoreModuleConfig): {
    score: number;
    reason: string;
    signals: Record<string, unknown>;
    warnings: string[];
} {
    const fullText = `${post.title}\n${post.description}\n${(post.requirements || []).join('\n')}`;
    const warnings: string[] = [];
    let score = 100;

    const bannedHits = config.bannedJobPostTerms.filter((term) => containsAny(fullText, [term]));
    if (bannedHits.length > 0) {
        score -= 18 * bannedHits.length;
        warnings.push(`Potentially biased terms detected: ${bannedHits.join(', ')}.`);
    }

    const vagueHits = config.vagueJobPostTerms.filter((term) => containsAny(fullText, [term]));
    if (vagueHits.length > 0) {
        score -= Math.min(20, vagueHits.length * 4);
        warnings.push(`Vague phrases detected: ${vagueHits.slice(0, 4).join(', ')}.`);
    }

    const uppercaseRatio = fullText.length > 0
        ? (fullText.match(/[A-Z]/g) || []).length / fullText.length
        : 0;
    if (uppercaseRatio > 0.18) {
        score -= 10;
        warnings.push('Excessive uppercase text reduces readability quality.');
    }

    return {
        score: clamp(score, 0, 100),
        reason: `Bias/noise checks with ${bannedHits.length} high-risk and ${vagueHits.length} vague terms.`,
        signals: {
            bannedHits,
            vagueHits,
            uppercaseRatio: round(uppercaseRatio, 4),
        },
        warnings,
    };
}

export function scoreJobPostQuality(post: JobPostInput, config: ScoreModuleConfig): ScoreResult {
    const roleClarity = scoreRoleClarity(post);
    const requirementsQuality = scoreRequirementsQuality(post);
    const salaryLevel = scoreSalaryLevelClarity(post);
    const biasNoise = scoreBiasNoise(post, config);

    const components: ScoreComponent[] = [
        {
            key: 'role_clarity',
            label: 'Role Clarity',
            weight: config.weights.jobPostQuality.roleClarity,
            score: round(roleClarity.score),
            weightedScore: round(roleClarity.score * config.weights.jobPostQuality.roleClarity),
            reason: roleClarity.reason,
            signals: roleClarity.signals,
        },
        {
            key: 'requirements_quality',
            label: 'Requirements Quality',
            weight: config.weights.jobPostQuality.requirementsQuality,
            score: round(requirementsQuality.score),
            weightedScore: round(requirementsQuality.score * config.weights.jobPostQuality.requirementsQuality),
            reason: requirementsQuality.reason,
            signals: requirementsQuality.signals,
        },
        {
            key: 'salary_level_clarity',
            label: 'Salary/Level Clarity',
            weight: config.weights.jobPostQuality.salaryLevelClarity,
            score: round(salaryLevel.score),
            weightedScore: round(salaryLevel.score * config.weights.jobPostQuality.salaryLevelClarity),
            reason: salaryLevel.reason,
            signals: salaryLevel.signals,
        },
        {
            key: 'bias_noise_checks',
            label: 'Bias/Noise Checks',
            weight: config.weights.jobPostQuality.biasNoiseChecks,
            score: round(biasNoise.score),
            weightedScore: round(biasNoise.score * config.weights.jobPostQuality.biasNoiseChecks),
            reason: biasNoise.reason,
            signals: biasNoise.signals,
        },
    ];

    const rawScore = weightedAverage(components.map((component) => ({
        value: component.score,
        weight: component.weight,
    })));

    const confidence = estimateConfidence({
        jobSignalCount: (post.requirements || []).length + (post.responsibilities || []).length + Number(Boolean(post.description)),
        evidenceCount: Number(Boolean(post.salaryMin || post.salaryMax)) + Number(Boolean(post.location)),
        hasCoreData: Boolean(post.title && post.description),
    });

    const calibrated = calibrateScore(rawScore, confidence, config.calibration, config.preset);

    const warnings = [
        ...biasNoise.warnings,
    ];
    if (requirementsQuality.score < 70) warnings.push('Requirements are not detailed enough for strong candidate targeting.');
    if (salaryLevel.score < 60) warnings.push('Compensation/level clarity is weak and may reduce application quality.');

    const recommendations: string[] = [];
    if (roleClarity.score < 75) recommendations.push('Use a specific title with role + seniority (e.g. Senior Backend Engineer).');
    if (requirementsQuality.score < 80) recommendations.push('Add measurable responsibilities and clear must-have skills.');
    if (salaryLevel.score < 75) recommendations.push('Add salary range, employment type, and level to increase qualified applications.');
    if (biasNoise.score < 85) recommendations.push('Remove biased/vague language and keep criteria objective.');

    return {
        score: round(calibrated),
        rawScore: round(rawScore),
        confidence: round(confidence, 3),
        level: scoreToLevel(calibrated),
        preset: config.preset,
        components,
        reasons: [
            `Role clarity score: ${Math.round(roleClarity.score)}%.`,
            `Requirements quality score: ${Math.round(requirementsQuality.score)}%.`,
            `Bias/noise hygiene score: ${Math.round(biasNoise.score)}%.`,
        ],
        warnings,
        recommendations,
        details: {
            bannedTermsDetected: (biasNoise.signals.bannedHits as string[]) || [],
            vagueTermsDetected: (biasNoise.signals.vagueHits as string[]) || [],
        },
    };
}
