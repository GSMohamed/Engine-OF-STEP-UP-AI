import { describe, it, expect, beforeEach } from 'vitest';
import { scoreAts } from '../src/engines/ats';
import { scoreJobMatch } from '../src/engines/job-match';
import { scoreSmartScreening } from '../src/engines/smart-screening';
import { scoreJobPostQuality } from '../src/engines/job-post-quality';
import { createConfig } from '../src/config';
import { clearKnowledgeBaseCache } from '../src/utils/knowledge-base';
import type { AtsScoreInput, JobMatchScoreInput, SmartScreeningInput, JobPostInput } from '../src/types';

const config = createConfig('balanced');

beforeEach(() => {
    clearKnowledgeBaseCache();
});

// ── ATS Engine ───────────────────────────────────────────────────────

describe('scoreAts', () => {
    it('returns valid score for complete input', async () => {
        const input: AtsScoreInput = {
            cvText: 'Experienced software engineer with 5+ years in React, TypeScript, and Node.js. Led team of 8 developers. Increased performance by 40%. Reduced bugs by 60%.',
            sectionPresence: {
                contactInfo: true,
                professionalSummary: true,
                skills: true,
                workExperience: true,
                education: true,
                certificationsOrProjects: true,
            },
            cvSkills: ['react', 'typescript', 'nodejs', 'javascript'],
            jobKeywords: ['react', 'typescript', 'frontend'],
            achievements: ['Increased performance by 40%', 'Reduced bugs by 60%'],
        };
        const result = await scoreAts(input, config);
        expect(result.score).toBeGreaterThanOrEqual(0);
        expect(result.score).toBeLessThanOrEqual(100);
        expect(result.level).toBeTruthy();
        expect(result.components.length).toBeGreaterThan(0);
    });

    it('returns low score for empty input', async () => {
        const input: AtsScoreInput = {};
        const result = await scoreAts(input, config);
        expect(result.score).toBeLessThanOrEqual(65);
    });

    it('generates warnings for missing sections', async () => {
        const input: AtsScoreInput = {
            sectionPresence: {
                contactInfo: true,
                professionalSummary: false,
                skills: false,
                workExperience: false,
                education: false,
                certificationsOrProjects: false,
            },
        };
        const result = await scoreAts(input, config);
        expect(result.warnings.length).toBeGreaterThan(0);
    });

    it('respects preset differences', async () => {
        const input: AtsScoreInput = {
            cvText: 'Some basic resume text with a few skills.',
            cvSkills: ['javascript'],
            jobKeywords: ['javascript', 'react'],
        };
        const strictConfig = createConfig('strict');
        const growthConfig = createConfig('growth');
        const strict = await scoreAts(input, strictConfig);
        const growth = await scoreAts(input, growthConfig);
        expect(growth.score).toBeGreaterThanOrEqual(strict.score - 5);
    });
});

// ── Job Match Engine ─────────────────────────────────────────────────

describe('scoreJobMatch', () => {
    const baseInput: JobMatchScoreInput = {
        candidate: {
            roleTitle: 'Frontend Developer',
            skills: ['react', 'typescript', 'javascript', 'css', 'html'],
            totalExperienceMonths: 48,
            relevantExperienceMonths: 36,
            educationLevel: 'bachelor',
            certifications: ['AWS Solutions Architect'],
            location: 'Cairo',
        },
        job: {
            title: 'Senior Frontend Developer',
            requiredSkills: ['react', 'typescript', 'javascript'],
            optionalSkills: ['nextjs', 'tailwind'],
            minExperienceMonths: 36,
            requiredEducationLevel: 'bachelor',
            preferredCertifications: ['AWS Certified Solutions Architect'],
            workMode: 'hybrid',
            location: 'Cairo',
        },
    };

    it('returns valid score for well-matched candidate', async () => {
        const result = await scoreJobMatch(baseInput, config);
        expect(result.score).toBeGreaterThanOrEqual(60);
        expect(result.score).toBeLessThanOrEqual(100);
        expect(result.components.length).toBeGreaterThan(0);
    });

    it('returns lower score for mismatched candidate', async () => {
        const mismatchInput: JobMatchScoreInput = {
            candidate: {
                roleTitle: 'Marketing Specialist',
                skills: ['social media', 'content writing'],
                totalExperienceMonths: 12,
            },
            job: {
                title: 'Senior Backend Developer',
                requiredSkills: ['python', 'django', 'postgresql'],
                minExperienceMonths: 60,
                requiredEducationLevel: 'master',
            },
        };
        const result = await scoreJobMatch(mismatchInput, config);
        expect(result.score).toBeLessThan(60);
    });

    it('fuzzy matches certifications', async () => {
        // "AWS Solutions Architect" should fuzzy-match "AWS Certified Solutions Architect"
        const result = await scoreJobMatch(baseInput, config);
        const certComponent = result.components.find(c => c.key === 'education_cert');
        expect(certComponent).toBeTruthy();
        expect(certComponent!.score).toBeGreaterThan(50);
    });

    it('handles location matching with Arabic names', async () => {
        const arabicInput: JobMatchScoreInput = {
            candidate: {
                ...baseInput.candidate,
                location: 'القاهرة',
            },
            job: {
                ...baseInput.job,
                location: 'Cairo',
            },
        };
        const result = await scoreJobMatch(arabicInput, config);
        const contextComponent = result.components.find(c => c.key === 'context_fit');
        expect(contextComponent).toBeTruthy();
        expect(contextComponent!.score).toBeGreaterThan(60);
    });

    it('detects seniority in experience scoring', async () => {
        const result = await scoreJobMatch(baseInput, config);
        const expComponent = result.components.find(c => c.key === 'experience_fit');
        expect(expComponent).toBeTruthy();
    });
});

// ── Smart Screening Engine ───────────────────────────────────────────

describe('scoreSmartScreening', () => {
    it('returns valid score for complete input', async () => {
        const input: SmartScreeningInput = {
            candidate: {
                roleTitle: 'Frontend Developer',
                skills: ['react', 'typescript'],
                totalExperienceMonths: 48,
                relevantExperienceMonths: 36,
                projects: [
                    { name: 'E-commerce Platform', skills: ['react'], hasQuantifiedImpact: true },
                    { name: 'Dashboard App', skills: ['typescript'], hasQuantifiedImpact: false },
                ],
                lastUpdatedAt: new Date().toISOString(),
            },
            job: {
                title: 'Frontend Developer',
                requiredSkills: ['react', 'typescript'],
                minExperienceMonths: 24,
            },
        };
        const result = await scoreSmartScreening(input, config);
        expect(result.score).toBeGreaterThanOrEqual(0);
        expect(result.score).toBeLessThanOrEqual(100);
        expect(result.components.length).toBeGreaterThanOrEqual(4);
    });

    it('uses precomputed scores when provided', async () => {
        const input: SmartScreeningInput = {
            candidate: {
                skills: ['react'],
                lastUpdatedAt: new Date().toISOString(),
            },
            job: { title: 'Developer', requiredSkills: ['react'] },
            precomputedAtsScore: 85,
            precomputedJobMatchScore: 75,
        };
        const result = await scoreSmartScreening(input, config);
        expect(result.score).toBeGreaterThanOrEqual(0);
        expect(result.score).toBeLessThanOrEqual(100);
    });
});

// ── Job Post Quality Engine ──────────────────────────────────────────

describe('scoreJobPostQuality', () => {
    it('returns high score for well-written job post', () => {
        const input: JobPostInput = {
            title: 'Senior Frontend Developer',
            description: 'We are looking for a senior frontend developer with experience in React, TypeScript, and modern web technologies. You will lead a team of 5 developers building our next-generation SaaS platform. Requirements include 5+ years of professional experience, strong communication skills, and experience with CI/CD pipelines.',
            requirements: ['5+ years React experience', 'TypeScript proficiency', 'Team leadership'],
            employmentType: 'full_time',
            workMode: 'hybrid',
            salaryMin: 80000,
            salaryMax: 120000,
        };
        const result = scoreJobPostQuality(input, config);
        expect(result.score).toBeGreaterThanOrEqual(60);
    });

    it('returns low score for vague job post', () => {
        const input: JobPostInput = {
            title: 'Dev',
            description: 'We need a fast-paced self-starter rockstar ninja.',
        };
        const result = scoreJobPostQuality(input, config);
        expect(result.score).toBeLessThan(60);
        expect(result.warnings.length).toBeGreaterThan(0);
    });

    it('flags biased or banned terms', () => {
        const input: JobPostInput = {
            title: 'Software Developer',
            description: 'Looking for a young and energetic male only developer who is a rockstar.',
        };
        const result = scoreJobPostQuality(input, config);
        expect(result.warnings.some(w => w.toLowerCase().includes('bias') || w.toLowerCase().includes('banned') || w.toLowerCase().includes('discrim'))).toBe(true);
    });

    it('rewards salary transparency', () => {
        const withSalary: JobPostInput = {
            title: 'Backend Developer',
            description: 'Build scalable APIs with Node.js and PostgreSQL.',
            salaryMin: 60000,
            salaryMax: 90000,
        };
        const withoutSalary: JobPostInput = {
            title: 'Backend Developer',
            description: 'Build scalable APIs with Node.js and PostgreSQL.',
        };
        const scoreWith = scoreJobPostQuality(withSalary, config);
        const scoreWithout = scoreJobPostQuality(withoutSalary, config);
        expect(scoreWith.score).toBeGreaterThanOrEqual(scoreWithout.score);
    });
});
