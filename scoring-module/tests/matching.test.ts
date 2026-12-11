import { describe, it, expect, beforeEach } from 'vitest';
import { matchSkills, normalizeRolePair, detectSeniority } from '../src/utils/matching';
import { clearKnowledgeBaseCache } from '../src/utils/knowledge-base';
import { createConfig } from '../src/config';

const config = createConfig('balanced');

beforeEach(() => {
    clearKnowledgeBaseCache();
});

describe('matchSkills', () => {
    it('returns 100% for exact match of all required skills', async () => {
        const result = await matchSkills(
            ['javascript', 'react', 'typescript'],
            ['javascript', 'react', 'typescript'],
            [],
            config,
        );
        expect(result.overall).toBeGreaterThanOrEqual(90);
        expect(result.missingRequired).toHaveLength(0);
    });

    it('recognizes skill aliases', async () => {
        const result = await matchSkills(
            ['js', 'reactjs'],
            ['javascript', 'react'],
            [],
            config,
        );
        expect(result.overall).toBeGreaterThanOrEqual(80);
        expect(result.missingRequired).toHaveLength(0);
    });

    it('identifies missing skills', async () => {
        const result = await matchSkills(
            ['javascript'],
            ['javascript', 'python', 'docker'],
            [],
            config,
        );
        expect(result.missingRequired.length).toBeGreaterThanOrEqual(1);
        expect(result.overall).toBeLessThan(80);
    });

    it('gives partial credit for skill family matches', async () => {
        const result = await matchSkills(
            ['react', 'vue', 'css'],
            ['angular'],
            [],
            config,
        );
        // react/vue/angular are all in "frontend" family
        expect(result.transferableCoverage).toBeGreaterThan(0);
    });

    it('handles empty candidate skills', async () => {
        const result = await matchSkills(
            [],
            ['javascript', 'react'],
            [],
            config,
        );
        expect(result.overall).toBeLessThan(30);
        expect(result.missingRequired.length).toBeGreaterThanOrEqual(1);
    });

    it('handles empty required skills', async () => {
        const result = await matchSkills(
            ['javascript', 'react'],
            [],
            [],
            config,
        );
        expect(result.overall).toBeGreaterThanOrEqual(0);
    });
});

describe('normalizeRolePair', () => {
    it('returns high similarity for same role', () => {
        const result = normalizeRolePair('Frontend Developer', 'Frontend Developer', config);
        expect(result.similarity).toBeGreaterThanOrEqual(0.9);
    });

    it('recognizes role aliases', () => {
        const result = normalizeRolePair('React Developer', 'Frontend Engineer', config);
        expect(result.similarity).toBeGreaterThanOrEqual(0.7);
    });

    it('returns lower similarity for unrelated roles', () => {
        const result = normalizeRolePair('Backend Developer', 'Marketing Specialist', config);
        expect(result.similarity).toBeLessThan(0.7);
    });
});

describe('detectSeniority', () => {
    it('detects intern', () => {
        expect(detectSeniority('Software Engineering Intern')).toBe('intern');
    });
    it('detects junior', () => {
        expect(detectSeniority('Junior Frontend Developer')).toBe('junior');
    });
    it('detects mid by default', () => {
        expect(detectSeniority('Software Engineer')).toBe('mid');
    });
    it('detects senior', () => {
        expect(detectSeniority('Senior Backend Developer')).toBe('senior');
    });
    it('detects lead', () => {
        expect(detectSeniority('Tech Lead')).toBe('lead');
    });
    it('detects principal', () => {
        expect(detectSeniority('Principal Engineer')).toBe('principal');
    });
    it('detects director level', () => {
        expect(detectSeniority('Director of Engineering')).toBe('principal');
    });
    it('defaults to mid for undefined', () => {
        expect(detectSeniority(undefined)).toBe('mid');
    });
});
