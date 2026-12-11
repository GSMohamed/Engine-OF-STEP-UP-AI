import { describe, it, expect } from 'vitest';
import { clamp, round, weightedAverage, safeRatio, logistic, scoreToLevel } from '../src/utils/math';

describe('clamp', () => {
    it('returns value within bounds', () => {
        expect(clamp(50)).toBe(50);
    });
    it('clamps to min', () => {
        expect(clamp(-10)).toBe(0);
    });
    it('clamps to max', () => {
        expect(clamp(150)).toBe(100);
    });
    it('handles NaN', () => {
        expect(clamp(NaN)).toBe(0);
    });
    it('handles Infinity', () => {
        expect(clamp(Infinity)).toBe(0);
    });
    it('handles custom bounds', () => {
        expect(clamp(5, 10, 20)).toBe(10);
        expect(clamp(25, 10, 20)).toBe(20);
    });
});

describe('round', () => {
    it('rounds to 2 digits by default', () => {
        expect(round(3.14159)).toBe(3.14);
    });
    it('rounds to 0 digits', () => {
        expect(round(3.7, 0)).toBe(4);
    });
    it('rounds to 3 digits', () => {
        expect(round(3.14159, 3)).toBe(3.142);
    });
});

describe('weightedAverage', () => {
    it('calculates correctly', () => {
        const result = weightedAverage([
            { value: 80, weight: 0.6 },
            { value: 60, weight: 0.4 },
        ]);
        expect(result).toBeCloseTo(72, 1);
    });
    it('returns 0 for empty array', () => {
        expect(weightedAverage([])).toBe(0);
    });
    it('ignores items with NaN value', () => {
        const result = weightedAverage([
            { value: 80, weight: 1 },
            { value: NaN, weight: 1 },
        ]);
        expect(result).toBe(80);
    });
    it('ignores items with 0 weight', () => {
        const result = weightedAverage([
            { value: 80, weight: 1 },
            { value: 100, weight: 0 },
        ]);
        expect(result).toBe(80);
    });
});

describe('safeRatio', () => {
    it('returns ratio normally', () => {
        expect(safeRatio(3, 4)).toBeCloseTo(0.75, 2);
    });
    it('returns 0 when denominator is 0', () => {
        expect(safeRatio(5, 0)).toBe(0);
    });
});

describe('logistic', () => {
    it('returns 0.5 when input is 0', () => {
        expect(logistic(0)).toBeCloseTo(0.5, 2);
    });
    it('approaches 1 for large positive input', () => {
        expect(logistic(10)).toBeGreaterThan(0.99);
    });
    it('approaches 0 for large negative input', () => {
        expect(logistic(-10)).toBeLessThan(0.01);
    });
});

describe('scoreToLevel', () => {
    it('maps scores to correct levels', () => {
        expect(scoreToLevel(15)).toBe('very_low');
        expect(scoreToLevel(35)).toBe('low');
        expect(scoreToLevel(55)).toBe('medium');
        expect(scoreToLevel(75)).toBe('high');
        expect(scoreToLevel(92)).toBe('excellent');
    });
});
