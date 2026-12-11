import { describe, expect, it } from 'vitest';
import { createConfig } from '../src/config';
import { scoreAts } from '../src/engines/ats';

describe('ATS weight overrides', () => {
    it('uses ATS weights from config instead of hardcoded values', async () => {
        const config = createConfig('balanced', {
            weights: {
                ats: {
                    structure: 0,
                    formatting: 0,
                    keywordRelevance: 1,
                    quantifiedAchievements: 0,
                    clarity: 0,
                },
            },
        });

        const result = await scoreAts(
            {
                cvText: 'React TypeScript engineer with measurable impact by 40%.',
                cvSkills: ['react', 'typescript'],
                jobKeywords: ['react', 'typescript'],
                sectionPresence: {
                    contactInfo: true,
                    professionalSummary: true,
                    skills: true,
                    workExperience: true,
                    education: true,
                    certificationsOrProjects: true,
                },
            },
            config,
        );

        const byKey = new Map(result.components.map((component) => [component.key, component]));
        expect(byKey.get('keyword_relevance')?.weight).toBe(1);
        expect(byKey.get('structure')?.weight).toBe(0);
        expect(byKey.get('formatting')?.weight).toBe(0);
        expect(byKey.get('quantified_achievements')?.weight).toBe(0);
        expect(byKey.get('clarity')?.weight).toBe(0);
    });
});
