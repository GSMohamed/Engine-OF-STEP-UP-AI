import { describe, expect, it } from 'vitest';
import { createConfig } from '../src/config';
import { createScoreModule } from '../src/module';

describe('config isolation', () => {
    it('creates independent configs per instance', () => {
        const first = createConfig('balanced');
        const second = createConfig('balanced');

        first.weights.jobMatch.skillsMatch = 0.99;
        first.skillAliases.javascript.push('mutated-alias');

        expect(second.weights.jobMatch.skillsMatch).toBe(0.35);
        expect(second.skillAliases.javascript.includes('mutated-alias')).toBe(false);
    });

    it('returns defensive config snapshots from getConfig()', () => {
        const scorer = createScoreModule('balanced');

        const configSnapshot = scorer.getConfig();
        configSnapshot.weights.jobMatch.skillsMatch = 0.99;
        configSnapshot.thresholds.minimumAts = 99;
        configSnapshot.skillAliases.javascript.push('local-only-alias');

        const freshSnapshot = scorer.getConfig();
        expect(freshSnapshot.weights.jobMatch.skillsMatch).toBe(0.35);
        expect(freshSnapshot.thresholds.minimumAts).toBe(55);
        expect(freshSnapshot.skillAliases.javascript.includes('local-only-alias')).toBe(false);
    });
});
