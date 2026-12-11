import type {
    EducationLevel,
    JobMatchScoreInput,
    ScoreComponent,
    ScoreModuleConfig,
    ScoreResult,
} from '../types';
import { calibrateScore, estimateConfidence } from '../calibration';
import { clamp, logistic, round, scoreToLevel, weightedAverage } from '../utils/math';
import { matchSkills, normalizeRolePair, detectSeniority } from '../utils/matching';
import { normalizeText, levenshteinDistance } from '../utils/text';
import { normalizeLocation, locationSimilarity } from '../utils/location';

const EDUCATION_RANK: Record<EducationLevel, number> = {
    none: 0,
    high_school: 1,
    diploma: 2,
    bachelor: 3,
    master: 4,
    phd: 5,
};

function scoreExperienceFit(input: JobMatchScoreInput): {
    score: number;
    reason: string;
    signals: Record<string, unknown>;
} {
    const candidate = input.candidate;
    const job = input.job;
    const totalExperience = candidate.totalExperienceMonths || 0;
    const relevantExperience = candidate.relevantExperienceMonths || totalExperience;
    const required = job.minExperienceMonths || 0;
    const preferred = job.preferredExperienceMonths || required || 36;

    const experienceItems = candidate.experiences || [];
    const quantifiedAchievements = experienceItems
        .flatMap((item) => item.achievements || [])
        .filter((line) => /(\d+%|\b\d+\+\b|\$\s?\d+)/.test(line)).length;

    // Seniority-aware adjustments
    const seniority = detectSeniority(job.title);
    const seniorityExpectations: Record<string, { minEvidence: number; evidenceMultiplier: number }> = {
        intern: { minEvidence: 0, evidenceMultiplier: 0.5 },
        junior: { minEvidence: 1, evidenceMultiplier: 0.7 },
        mid: { minEvidence: 2, evidenceMultiplier: 1.0 },
        senior: { minEvidence: 4, evidenceMultiplier: 1.3 },
        lead: { minEvidence: 5, evidenceMultiplier: 1.5 },
        principal: { minEvidence: 6, evidenceMultiplier: 1.7 },
    };
    const expectations = seniorityExpectations[seniority] || seniorityExpectations.mid;

    let score: number;
    let reason: string;
    if (required <= 0) {
        const monthSignal = clamp(relevantExperience / 36, 0, 1);
        const itemSignal = clamp(experienceItems.length / 4, 0, 1);
        const evidenceSignal = clamp(quantifiedAchievements / Math.max(expectations.minEvidence, 2), 0, 1);
        score = clamp((monthSignal * 55) + (itemSignal * 25) + (evidenceSignal * 20), 20, 85);
        reason = `No strict experience minimum. Evidence depth used (${experienceItems.length} entries, ${quantifiedAchievements} quantified). Seniority: ${seniority}.`;
    } else {
        const requiredRatio = relevantExperience / required;
        const preferredRatio = preferred > 0 ? (relevantExperience / preferred) : 1;
        
        // More lenient experience scoring
        let requiredScore: number;
        if (requiredRatio >= 1.0) {
            requiredScore = 90; // Full marks
        } else if (requiredRatio >= 0.8) {
            requiredScore = 80; // 80% score for 80% experience
        } else if (requiredRatio >= 0.6) {
            requiredScore = 70; // 70% score for 60% experience
        } else if (requiredRatio >= 0.4) {
            requiredScore = 55; // 55% score for 40% experience
        } else {
            requiredScore = 40; // Minimum 40%
        }
        
        const preferredScore = clamp((logistic((preferredRatio - 1) * 2.4) * 65) + 25, 0, 100);
        const evidenceBonus = clamp(quantifiedAchievements * 2.5 * expectations.evidenceMultiplier, 0, 15);
        score = clamp((requiredScore * 0.55) + (preferredScore * 0.45) + evidenceBonus, 0, 100);

        // Seniority penalty: senior+ roles with insufficient evidence get penalized
        if ((seniority === 'senior' || seniority === 'lead' || seniority === 'principal')
            && quantifiedAchievements < expectations.minEvidence) {
            const evidenceGap = expectations.minEvidence - quantifiedAchievements;
            score = clamp(score - (evidenceGap * 3), 0, 100);
        }
        reason = `Relevant experience ${Math.round(relevantExperience / 12)} years vs required ${Math.round(required / 12)} years. Seniority: ${seniority}.`;
    }

    return {
        score,
        reason,
        signals: {
            totalExperienceMonths: totalExperience,
            relevantExperienceMonths: relevantExperience,
            requiredMonths: required,
            preferredMonths: preferred,
            quantifiedAchievements,
            detectedSeniority: seniority,
        },
    };
}

function scoreEducationAndCertifications(input: JobMatchScoreInput): {
    score: number;
    reason: string;
    signals: Record<string, unknown>;
} {
    const candidateLevel = input.candidate.educationLevel || 'none';
    const requiredLevel = input.job.requiredEducationLevel || 'none';
    const candidateRank = EDUCATION_RANK[candidateLevel];
    const requiredRank = EDUCATION_RANK[requiredLevel];
    const educationGap = candidateRank - requiredRank;

    const educationScore = requiredLevel === 'none'
        ? clamp(75 + (candidateRank * 3), 75, 90)  // No requirement = generous base
        : educationGap >= 0
            ? 88 + Math.min(12, educationGap * 3)   // Met requirement = good score
            : clamp(70 + (educationGap * 10), 40, 85); // Below req = less penalty

    const candidateCertsRaw = (input.candidate.certifications || []).map((item) => normalizeText(item)).filter(Boolean);
    const preferredCerts = (input.job.preferredCertifications || []).map((item) => normalizeText(item)).filter(Boolean);

    const matchedCerts: string[] = [];
    const partialCerts: string[] = [];
    for (const preferred of preferredCerts) {
        let bestSimilarity = 0;
        for (const candidate of candidateCertsRaw) {
            if (candidate === preferred) { bestSimilarity = 1; break; }
            if (candidate.includes(preferred) || preferred.includes(candidate)) {
                bestSimilarity = Math.max(bestSimilarity, 0.85);
                continue;
            }
            const maxLen = Math.max(candidate.length, preferred.length);
            if (maxLen === 0) continue;
            const similarity = 1 - (levenshteinDistance(candidate, preferred) / maxLen);
            bestSimilarity = Math.max(bestSimilarity, similarity);
        }
        if (bestSimilarity >= 0.75) matchedCerts.push(preferred);
        else if (bestSimilarity >= 0.5) partialCerts.push(preferred);
    }
    const effectiveMatches = matchedCerts.length + (partialCerts.length * 0.6);
    const certScore = preferredCerts.length === 0
        ? 65
        : clamp((effectiveMatches / preferredCerts.length) * 100, 0, 100);

    const score = clamp((educationScore * 0.60) + (certScore * 0.40), 0, 100);
    return {
        score,
        reason: `Education ${candidateLevel} vs required ${requiredLevel}, cert matches ${matchedCerts.length} full + ${partialCerts.length} partial / ${preferredCerts.length}.`,
        signals: {
            candidateLevel,
            requiredLevel,
            matchedCertifications: matchedCerts,
            partialCertifications: partialCerts,
            preferredCertificationsCount: preferredCerts.length,
        },
    };
}

function scoreContextFit(input: JobMatchScoreInput): {
    score: number;
    reason: string;
    signals: Record<string, unknown>;
} {
    const candidateEmploymentPrefs = input.candidate.preferredEmploymentTypes || [];
    const candidateWorkModePrefs = input.candidate.preferredWorkModes || [];
    const jobEmployment = input.job.employmentType || 'unknown';
    const jobWorkMode = input.job.workMode || 'unknown';

    const employmentFit = candidateEmploymentPrefs.length === 0
        ? 65
        : candidateEmploymentPrefs.includes(jobEmployment)
            ? 90
            : 45;
    const modeFit = candidateWorkModePrefs.length === 0
        ? 65
        : candidateWorkModePrefs.includes(jobWorkMode)
            ? 90
            : 50;

    const candidateLocation = normalizeLocation(input.candidate.location);
    const jobLocation = normalizeLocation(input.job.location);
    const locationFit = locationSimilarity(input.candidate.location, input.job.location, jobWorkMode);

    const score = clamp((employmentFit * 0.35) + (modeFit * 0.30) + (locationFit * 0.35), 0, 100);
    return {
        score,
        reason: `Employment/mode/location compatibility evaluated.`,
        signals: {
            employmentFit,
            modeFit,
            locationFit,
            candidateLocation,
            jobLocation,
        },
    };
}

function scoreProfileQuality(input: JobMatchScoreInput): {
    score: number;
    reason: string;
    signals: Record<string, unknown>;
} {
    const candidate = input.candidate;
    const explicitCompleteness = candidate.profileCompleteness;
    const inferredSignals = [
        Boolean(candidate.roleTitle),
        Boolean(candidate.summary),
        Boolean(candidate.skills && candidate.skills.length >= 4),
        Boolean(candidate.experiences && candidate.experiences.length > 0),
        Boolean(candidate.projects && candidate.projects.length > 0),
        Boolean(candidate.educationLevel && candidate.educationLevel !== 'none'),
        Boolean(candidate.certifications && candidate.certifications.length > 0),
    ];
    const inferredCompleteness = inferredSignals.filter(Boolean).length / inferredSignals.length;
    const completeness = explicitCompleteness !== undefined
        ? clamp(explicitCompleteness, 0, 1)
        : inferredCompleteness;

    const projectEvidence = candidate.projects?.filter((project) => project.hasQuantifiedImpact).length || 0;
    const score = clamp((completeness * 88) + Math.min(projectEvidence * 3, 12), 0, 100);
    return {
        score,
        reason: `${Math.round(completeness * 100)}% profile completeness with ${projectEvidence} impact projects.`,
        signals: {
            completeness,
            projectEvidence,
        },
    };
}

export async function scoreJobMatch(input: JobMatchScoreInput, config: ScoreModuleConfig): Promise<ScoreResult> {
    const candidateSkills = input.candidate.skills || [];
    const requiredSkills = input.job.requiredSkills || [];
    const optionalSkills = input.job.optionalSkills || [];

    const skillMatch = await matchSkills(candidateSkills, requiredSkills, optionalSkills, config);
    const skillsScore = skillMatch.overall;

    const experienceFit = scoreExperienceFit(input);
    const rolePair = normalizeRolePair(
        input.candidate.roleTitle || input.candidate.roleTrack || input.candidate.headline,
        input.job.title || input.job.roleTrack,
        config,
    );
    const roleScore = clamp(rolePair.similarity * 100, 0, 100);

    const educationCert = scoreEducationAndCertifications(input);
    const contextFit = scoreContextFit(input);
    const profileQuality = scoreProfileQuality(input);

    const components: ScoreComponent[] = [
        {
            key: 'skills_match',
            label: 'Skills Match',
            weight: config.weights.jobMatch.skillsMatch,
            score: round(skillsScore),
            weightedScore: round(skillsScore * config.weights.jobMatch.skillsMatch),
            reason: `${Math.round(skillMatch.strictCoverage * 100)}% strict + ${Math.round(skillMatch.transferableCoverage * 100)}% transferable alignment.`,
            signals: {
                matchedRequired: skillMatch.matchedRequired,
                weakMatchedRequired: skillMatch.weakMatchedRequired,
                missingRequired: skillMatch.missingRequired,
            },
        },
        {
            key: 'experience_fit',
            label: 'Experience Fit',
            weight: config.weights.jobMatch.experienceFit,
            score: round(experienceFit.score),
            weightedScore: round(experienceFit.score * config.weights.jobMatch.experienceFit),
            reason: experienceFit.reason,
            signals: experienceFit.signals,
        },
        {
            key: 'role_normalization',
            label: 'Role Fit',
            weight: config.weights.jobMatch.roleNormalization,
            score: round(roleScore),
            weightedScore: round(roleScore * config.weights.jobMatch.roleNormalization),
            reason: `${rolePair.candidateCanonical} vs ${rolePair.jobCanonical}.`,
            signals: rolePair,
        },
        {
            key: 'education_cert',
            label: 'Education & Certifications',
            weight: config.weights.jobMatch.educationCert,
            score: round(educationCert.score),
            weightedScore: round(educationCert.score * config.weights.jobMatch.educationCert),
            reason: educationCert.reason,
            signals: educationCert.signals,
        },
        {
            key: 'context_fit',
            label: 'Context Fit',
            weight: config.weights.jobMatch.contextFit,
            score: round(contextFit.score),
            weightedScore: round(contextFit.score * config.weights.jobMatch.contextFit),
            reason: contextFit.reason,
            signals: contextFit.signals,
        },
        {
            key: 'profile_quality',
            label: 'Profile Quality',
            weight: config.weights.jobMatch.profileQuality,
            score: round(profileQuality.score),
            weightedScore: round(profileQuality.score * config.weights.jobMatch.profileQuality),
            reason: profileQuality.reason,
            signals: profileQuality.signals,
        },
    ];

    const rawScore = weightedAverage(components.map((component) => ({ value: component.score, weight: component.weight })));

    const confidence = estimateConfidence({
        candidateSignalCount: candidateSkills.length + (input.candidate.experiences || []).length + (input.candidate.projects || []).length,
        jobSignalCount: requiredSkills.length + optionalSkills.length + Number(Boolean(input.job.description)),
        evidenceCount: (input.candidate.projects || []).length + (input.candidate.certifications || []).length,
        hasCoreData: Boolean(input.candidate.roleTitle || input.candidate.skills?.length),
    });

    const calibrated = calibrateScore(rawScore, confidence, config.calibration, config.preset);
    const lowJobSignals = requiredSkills.length < 2 && optionalSkills.length < 2;
    const lowCandidateSignals = candidateSkills.length < 2 && (input.candidate.experiences || []).length < 1;
    let adjustedScore = calibrated;
    if (lowJobSignals) adjustedScore = Math.max(0, adjustedScore - 10);
    if (lowCandidateSignals) adjustedScore = Math.max(0, adjustedScore - 8);

    const warnings: string[] = [];
    if (skillMatch.missingRequired.length >= Math.max(2, Math.ceil(requiredSkills.length * 0.35))) {
        warnings.push('Several required skills are missing.');
    }
    if (experienceFit.score < 55) warnings.push('Experience depth is below role expectation.');
    if (roleScore < 40) warnings.push('Role title normalization indicates a weak role-fit.');
    if (confidence < 0.45) warnings.push('Low confidence: candidate or job data is sparse.');
    if (lowJobSignals) warnings.push('Job requirement signals are weak; score may be conservative until requirements are detailed.');
    if (lowCandidateSignals) warnings.push('Candidate profile is sparse; add skills and experience for a more reliable score.');

    const recommendations: string[] = [];

    // ── Skill-gap recommendations ─────────────────────────────────────
    if (skillMatch.missingRequired.length > 0) {
        const top = skillMatch.missingRequired.slice(0, 5).join(', ');
        recommendations.push(`Prioritize adding these skills to your profile: ${top}.`);
    }
    if (skillMatch.missingRequired.length > 5) {
        recommendations.push(`${skillMatch.missingRequired.length} required skills are missing — consider upskilling or targeting a more aligned role.`);
    }
    if (skillMatch.weakMatchedRequired.length > 2) {
        recommendations.push('Strengthen partially matched skills by using exact keyword phrasing from the job description.');
    }

    // ── Experience-fit recommendations ────────────────────────────────
    if (experienceFit.score < 50) {
        recommendations.push('Your experience level is significantly below the requirement. Highlight transferable experience, freelance work, or side projects.');
    } else if (experienceFit.score < 70) {
        recommendations.push('Highlight directly relevant experience and quantified impact (metrics, percentages, revenue) for similar responsibilities.');
    }

    // ── Education & certifications ────────────────────────────────────
    if (educationCert.score < 60) {
        recommendations.push('Add relevant certifications, online courses, or training programs to strengthen your education section.');
    }

    // ── Role alignment ────────────────────────────────────────────────
    if (roleScore < 60) {
        recommendations.push('Your current role title differs significantly from the target role. Consider aligning your headline or summary with the target position title.');
    }

    // ── Profile completeness ──────────────────────────────────────────
    if (profileQuality.score < 60) {
        recommendations.push('Complete all profile sections (professional summary, projects, certifications, achievements) to maximize your match score.');
    } else if (profileQuality.score < 75) {
        recommendations.push('Your profile is nearly complete. Adding a few more projects or certifications could improve your score.');
    }

    // ── Context fit ───────────────────────────────────────────────────
    if (contextFit.score < 60) {
        recommendations.push('Mention industry-specific keywords, domain context, and relevant tools used in similar work environments.');
    }

    return {
        score: round(adjustedScore),
        rawScore: round(rawScore),
        confidence: round(confidence, 3),
        level: scoreToLevel(adjustedScore),
        preset: config.preset,
        components,
        reasons: [
            `Skills fit: ${Math.round(skillsScore)}%.`,
            `Experience fit: ${Math.round(experienceFit.score)}%.`,
            `Role normalization fit: ${Math.round(roleScore)}%.`,
        ],
        warnings,
        recommendations,
        details: {
            missingRequiredSkills: skillMatch.missingRequired,
            matchedRequiredSkills: skillMatch.matchedRequired,
            canonicalRolePair: rolePair,
            signalQuality: {
                lowJobSignals,
                lowCandidateSignals,
            },
        },
    };
}
