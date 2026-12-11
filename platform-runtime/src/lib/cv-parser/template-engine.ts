import { ScoringResult } from './scoring-engine';
import { KeywordMatchResult } from './keyword-extractor';

export interface TemplateOutput {
    /** List of candidate strengths */
    strengths: string[];
    /** List of candidate weaknesses / gaps */
    weaknesses: string[];
    /** Actionable improvement tips */
    tips: string[];
    /** One-line verdict summary */
    verdict: string;
}

export interface TemplateInput {
    score: ScoringResult;
    keywords: KeywordMatchResult;
    yearsOfExperience: number;
    requiredYearsOfExperience: number;
    hasSummary: boolean;
    hasEducation: boolean;
}

/**
 * Pure rule-based Template Engine.
 * Generates human-readable strengths, weaknesses, and tips
 * entirely from fixed logic — zero AI, instant results.
 */
export function generateFeedback(input: TemplateInput): TemplateOutput {
    const strengths: string[] = [];
    const weaknesses: string[] = [];
    const tips: string[] = [];

    const { score, keywords, yearsOfExperience, requiredYearsOfExperience } = input;

    // ══════════════════════════════════════════════════════════════
    //  STRENGTHS
    // ══════════════════════════════════════════════════════════════

    // Skills strengths
    if (keywords.matchPercent >= 80) {
        strengths.push('Excellent match with required job skills (' + keywords.matchPercent + '%).');
    } else if (keywords.matchPercent >= 50) {
        strengths.push('Good coverage of required skills (' + keywords.matchPercent + '% of requirements).');
    }

    if (keywords.matched.length > 0) {
        const topMatched = keywords.matched.slice(0, 5).join(', ');
        strengths.push('Possesses directly required skills: ' + topMatched + '.');
    }

    // Experience strengths
    if (score.studentExperienceExempt) {
        strengths.push('Experience requirement waived (Full-time Student / Fresh Graduate).');
    } else if (requiredYearsOfExperience > 0) {
        const ratio = yearsOfExperience / requiredYearsOfExperience;
        if (ratio >= 1.2) {
            strengths.push('Experience significantly exceeds requirements (' + yearsOfExperience + ' years vs ' + requiredYearsOfExperience + ' required).');
        } else if (ratio >= 1.0) {
            strengths.push('Experience level aligns with job requirements (' + yearsOfExperience + ' years).');
        }
    } else if (yearsOfExperience > 0) {
        strengths.push('Has ' + yearsOfExperience + ' years of practical experience.');
    }

    // Extra skills (bonus)
    if (keywords.extra.length > 0) {
        const topExtra = keywords.extra.slice(0, 4).join(', ');
        strengths.push('Possesses additional potentially useful skills: ' + topExtra + '.');
    }

    // Structure strengths
    if (input.hasSummary) {
        strengths.push('Resume contains a clear professional summary.');
    }

    if (input.hasEducation) {
        strengths.push('Education and qualifications section is present and organized.');
    }

    // ══════════════════════════════════════════════════════════════
    //  WEAKNESSES
    // ══════════════════════════════════════════════════════════════

    // Missing skills
    if (keywords.missing.length > 0) {
        const missingList = keywords.missing.slice(0, 5).join(', ');
        weaknesses.push('Required skills missing from the resume: ' + missingList + '.');
    }

    if (keywords.matchPercent < 40) {
        weaknesses.push('Match rate with job requirements is low (' + keywords.matchPercent + '% only).');
    }

    // Experience gaps
    if (!score.studentExperienceExempt) {
        if (requiredYearsOfExperience > 0) {
            const ratio = yearsOfExperience / requiredYearsOfExperience;
            if (ratio < 0.5) {
                weaknesses.push('Experience is significantly below required levels (' + yearsOfExperience + ' years vs ' + requiredYearsOfExperience + ' required).');
            } else if (ratio < 1.0) {
                const gap = Math.round((requiredYearsOfExperience - yearsOfExperience) * 10) / 10;
                weaknesses.push('Missing ' + gap + ' years of experience to meet the target requirement.');
            }
        }
    }

    // Structure gaps
    if (!input.hasSummary) {
        weaknesses.push('Resume does not contain a professional summary or career objective.');
    }

    if (!input.hasEducation) {
        weaknesses.push('Education section is missing or unclear in the resume.');
    }

    // ══════════════════════════════════════════════════════════════
    //  TIPS
    // ══════════════════════════════════════════════════════════════

    // Missing skills tips
    if (keywords.missing.length > 0) {
        const missingList = keywords.missing.slice(0, 3).join(' and ');
        tips.push('It is recommended to add experience or projects related to ' + missingList + ' to increase acceptance chances.');
    }

    if (keywords.missing.length > 3) {
        tips.push('Consider obtaining certifications or courses in missing skills to strengthen the profile.');
    }

    // Experience tips
    if (score.studentExperienceExempt) {
        tips.push('As a student or recent graduate, highlight academic projects, internships, and extracurricular activities to make up for lack of professional experience.');
    } else if (requiredYearsOfExperience > 0 && yearsOfExperience < requiredYearsOfExperience) {
        tips.push('Experience gap can be compensated by highlighting relevant personal or volunteer projects.');
    }

    // Structure tips
    if (!input.hasSummary) {
        tips.push('Add a brief professional summary at the top of the resume clarifying your experience and goals.');
    }

    // General tips based on score
    if (score.totalScore >= 70) {
        tips.push('Profile is strong overall — focusing on tailoring the resume for each job will increase acceptance chances.');
    } else if (score.totalScore >= 50) {
        tips.push('Profile is average — improving missing skills and restructuring the resume will significantly increase the score.');
    } else {
        tips.push('Profile needs significant improvement — a comprehensive review of the resume and developing core required skills is recommended.');
    }

    // ══════════════════════════════════════════════════════════════
    //  VERDICT (one-line summary)
    // ══════════════════════════════════════════════════════════════
    let verdict: string = '';
    switch (score.grade) {
        case 'A+':
            verdict = 'Excellent candidate — near-perfect match with job requirements. Recommended for immediate interview.';
            break;
        case 'A':
            verdict = 'Very strong candidate — clearly meets most requirements.';
            break;
        case 'B+':
            verdict = 'Good candidate — possesses most requirements with some minor gaps.';
            break;
        case 'B':
            verdict = 'Acceptable candidate — needs development in some required areas.';
            break;
        case 'C':
            verdict = 'Average candidate — notable gaps between qualifications and job requirements.';
            break;
        case 'D':
            verdict = 'Weak candidate — does not meet most basic requirements.';
            break;
        case 'F':
            verdict = 'Unsuitable — the resume does not align with the requirements for this job.';
            break;
    }

    return { strengths, weaknesses, tips, verdict };
}
