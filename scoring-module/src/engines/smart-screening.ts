import type {
    ScoreComponent,
    ScoreModuleConfig,
    ScoreResult,
    SmartScreeningInput,
} from '../types';
import { calibrateScore, estimateConfidence } from '../calibration';
import { round, scoreToLevel, weightedAverage, clamp } from '../utils/math';
import { scoreAts } from './ats';
import { scoreJobMatch } from './job-match';

function scoreExperienceDepth(input: SmartScreeningInput, config: ScoreModuleConfig): {
    score: number;
    reason: string;
    signals: Record<string, unknown>;
} {
    const relevantMonths = input.candidate.relevantExperienceMonths
        || input.candidate.totalExperienceMonths
        || 0;
    const projectCount = input.candidate.projects?.length || 0;
    const quantifiedProjects = input.candidate.projects?.filter((project) => project.hasQuantifiedImpact).length || 0;

    const bands = config.scoringThresholds.experienceDepthBands;
    let baseExperienceScore = bands[bands.length - 1]?.score ?? 48;
    for (const band of bands) {
        if (relevantMonths >= band.months) {
            baseExperienceScore = band.score;
            break;
        }
    }
    const projectBonus = Math.min(projectCount * 2, 8) + Math.min(quantifiedProjects * 2, 8);

    const score = clamp(baseExperienceScore + projectBonus, 0, 100);
    return {
        score,
        reason: `${Math.round(relevantMonths / 12)} years relevant experience with ${projectCount} projects.`,
        signals: {
            relevantMonths,
            projectCount,
            quantifiedProjects,
        },
    };
}

function scoreEvidenceProjects(input: SmartScreeningInput): {
    score: number;
    reason: string;
    signals: Record<string, unknown>;
} {
    const projects = input.candidate.projects || [];
    const certifications = input.candidate.certifications || [];
    const experiences = input.candidate.experiences || [];
    const quantifiedExperience = experiences
        .flatMap((item) => item.achievements || [])
        .filter((line) => /(\d+%|\b\d+\+\b|\$\s?\d+)/.test(line)).length;

    const projectEvidence = Math.min(projects.length * 12, 55);
    const certEvidence = Math.min(certifications.length * 8, 25);
    const quantifiedEvidence = Math.min(quantifiedExperience * 4, 20);
    const score = clamp(projectEvidence + certEvidence + quantifiedEvidence, 0, 100);

    return {
        score,
        reason: `${projects.length} projects, ${certifications.length} certifications, ${quantifiedExperience} quantified statements.`,
        signals: {
            projects: projects.length,
            certifications: certifications.length,
            quantifiedExperience,
        },
    };
}

function scoreFreshness(lastUpdatedAt?: string): {
    score: number;
    reason: string;
    signals: Record<string, unknown>;
} {
    if (!lastUpdatedAt) {
        return {
            score: 60,
            reason: 'Profile update date is missing.',
            signals: { daysSinceUpdate: null },
        };
    }

    const updatedTime = Date.parse(lastUpdatedAt);
    if (Number.isNaN(updatedTime)) {
        return {
            score: 58,
            reason: 'Profile update date could not be parsed.',
            signals: { daysSinceUpdate: null },
        };
    }

    const now = Date.now();
    const daysSinceUpdate = Math.max(0, Math.round((now - updatedTime) / (1000 * 60 * 60 * 24)));

    const score = daysSinceUpdate <= 14
        ? 98
        : daysSinceUpdate <= 45
            ? 90
            : daysSinceUpdate <= 90
                ? 78
                : daysSinceUpdate <= 180
                    ? 66
                    : 52;

    return {
        score,
        reason: `Profile last updated ${daysSinceUpdate} days ago.`,
        signals: { daysSinceUpdate },
    };
}

export async function scoreSmartScreening(input: SmartScreeningInput, config: ScoreModuleConfig): Promise<ScoreResult> {
    const atsScore = input.precomputedAtsScore
        ?? (input.ats ? (await scoreAts(input.ats, config)).score : 60);
    const jobMatchScore = input.precomputedJobMatchScore
        ?? (await scoreJobMatch({ candidate: input.candidate, job: input.job }, config)).score;

    const experienceDepth = scoreExperienceDepth(input, config);
    const evidenceProjects = scoreEvidenceProjects(input);
    const freshness = scoreFreshness(input.candidate.lastUpdatedAt);

    const components: ScoreComponent[] = [
        {
            key: 'job_match',
            label: 'Job Match',
            weight: config.weights.smartScreening.jobMatch,
            score: round(jobMatchScore),
            weightedScore: round(jobMatchScore * config.weights.smartScreening.jobMatch),
            reason: 'Composite role-fit between candidate and job.',
            signals: { jobMatchScore: round(jobMatchScore) },
        },
        {
            key: 'ats',
            label: 'ATS',
            weight: config.weights.smartScreening.ats,
            score: round(atsScore),
            weightedScore: round(atsScore * config.weights.smartScreening.ats),
            reason: 'ATS readability and structural quality.',
            signals: { atsScore: round(atsScore) },
        },
        {
            key: 'experience_depth',
            label: 'Experience Depth',
            weight: config.weights.smartScreening.experienceDepth,
            score: round(experienceDepth.score),
            weightedScore: round(experienceDepth.score * config.weights.smartScreening.experienceDepth),
            reason: experienceDepth.reason,
            signals: experienceDepth.signals,
        },
        {
            key: 'evidence_projects',
            label: 'Evidence & Projects',
            weight: config.weights.smartScreening.evidenceProjects,
            score: round(evidenceProjects.score),
            weightedScore: round(evidenceProjects.score * config.weights.smartScreening.evidenceProjects),
            reason: evidenceProjects.reason,
            signals: evidenceProjects.signals,
        },
        {
            key: 'freshness',
            label: 'Freshness',
            weight: config.weights.smartScreening.freshness,
            score: round(freshness.score),
            weightedScore: round(freshness.score * config.weights.smartScreening.freshness),
            reason: freshness.reason,
            signals: freshness.signals,
        },
    ];

    const rawScore = weightedAverage(components.map((component) => ({
        value: component.score,
        weight: component.weight,
    })));

    const confidence = estimateConfidence({
        candidateSignalCount: (input.candidate.skills || []).length + (input.candidate.experiences || []).length,
        jobSignalCount: (input.job.requiredSkills || []).length + Number(Boolean(input.job.description)) + Number(Boolean(input.job.title)),
        cvSignalCount: input.ats ? 6 : 2,
        evidenceCount: (input.candidate.projects || []).length + (input.candidate.certifications || []).length,
        hasCoreData: Boolean(input.candidate.skills?.length && input.job.title),
    });

    let calibrated = calibrateScore(rawScore, confidence, config.calibration, config.preset);

    const warnings: string[] = [];
    if (atsScore < config.thresholds.minimumAts) {
        calibrated = Math.min(calibrated, 62);
        warnings.push('ATS score is below minimum screening threshold.');
    }
    if (jobMatchScore < 55) {
        calibrated = Math.min(calibrated, 68);
        warnings.push('Job-match score is below strong-fit baseline.');
    }
    if (jobMatchScore < 60) warnings.push('Job-match score is below preferred range.');
    if (freshness.score < 60) warnings.push('Candidate profile seems outdated.');

    const recommendations: string[] = [];
    if (jobMatchScore < 70) recommendations.push('Review role-specific skills and work evidence before final decision.');
    if (atsScore < 70) recommendations.push('Request an updated ATS-friendly resume.');
    if (evidenceProjects.score < 65) recommendations.push('Ask candidate for portfolio links, quantified projects, or case studies.');

    return {
        score: round(calibrated),
        rawScore: round(rawScore),
        confidence: round(confidence, 3),
        level: scoreToLevel(calibrated),
        preset: config.preset,
        components,
        reasons: [
            `Job Match contributes ${Math.round(config.weights.smartScreening.jobMatch * 100)}% weight.`,
            `ATS contributes ${Math.round(config.weights.smartScreening.ats * 100)}% weight.`,
            `Final screening score balances quality, fit, and evidence.`,
        ],
        warnings,
        recommendations,
        details: {
            derivedRecommendation: calibrated >= 80 ? 'accept' : calibrated >= 62 ? 'review' : 'reject',
            thresholdAts: config.thresholds.minimumAts,
            atsScore: round(atsScore),
            jobMatchScore: round(jobMatchScore),
        },
    };
}
