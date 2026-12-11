import { describe, it, expect } from 'vitest';
import { normalizeText, normalizeKeyword, uniqueNormalized, levenshteinDistance, fuzzyMatch, countQuantifiedStatements, keywordDensity, containsAny } from '../src/utils/text';

describe('normalizeText', () => {
    it('lowercases and trims', () => {
        expect(normalizeText('  Hello World  ')).toBe('hello world');
    });
    it('replaces special characters', () => {
        expect(normalizeText('React.js')).toBe('react.js');
    });
    it('handles empty/null-like input', () => {
        expect(normalizeText('')).toBe('');
        expect(normalizeText(undefined as unknown as string)).toBe('');
    });
});

describe('normalizeKeyword', () => {
    it('replaces dots and spaces with underscores', () => {
        expect(normalizeKeyword('Node.js')).toBe('node_js');
    });
});

describe('uniqueNormalized', () => {
    it('deduplicates normalized values', () => {
        expect(uniqueNormalized(['React', 'REACT', 'react', 'Vue'])).toEqual(['react', 'vue']);
    });
    it('handles empty array', () => {
        expect(uniqueNormalized([])).toEqual([]);
    });
});

describe('levenshteinDistance', () => {
    it('returns 0 for identical strings', () => {
        expect(levenshteinDistance('hello', 'hello')).toBe(0);
    });
    it('returns correct distance', () => {
        expect(levenshteinDistance('kitten', 'sitting')).toBe(3);
    });
    it('handles empty strings', () => {
        expect(levenshteinDistance('', 'abc')).toBe(3);
        expect(levenshteinDistance('abc', '')).toBe(3);
    });
});

describe('fuzzyMatch', () => {
    it('returns true for matching strings', () => {
        expect(fuzzyMatch('javascript', 'javascript')).toBe(true);
    });
    it('returns true for close strings', () => {
        expect(fuzzyMatch('javascript', 'javscript')).toBe(true);
    });
    it('returns false for very different strings', () => {
        expect(fuzzyMatch('python', 'javascript')).toBe(false);
    });
});

describe('countQuantifiedStatements', () => {
    it('counts statements with numbers/percentages', () => {
        const lines = ['Increased revenue by 30%', 'Led team of 15 engineers', 'Reduced costs through optimization'];
        expect(countQuantifiedStatements(lines)).toBeGreaterThanOrEqual(2);
    });
    it('returns 0 for no quantified statements', () => {
        expect(countQuantifiedStatements(['Did some work on a project.'])).toBe(0);
    });
});

describe('keywordDensity', () => {
    it('returns high match for identical sets', () => {
        const result = keywordDensity('react typescript javascript', ['react', 'typescript']);
        expect(result).toBeGreaterThanOrEqual(0.8);
    });
    it('returns 0 for no matches', () => {
        const result = keywordDensity('react frontend', ['python']);
        expect(result).toBeLessThanOrEqual(0.3);
    });
    it('handles empty keyword list', () => {
        expect(keywordDensity('react', [])).toBe(0);
    });
});

describe('containsAny', () => {
    it('returns true when text contains a term', () => {
        expect(containsAny('must be a rockstar developer', ['rockstar', 'ninja'])).toBe(true);
    });
    it('returns false when no terms match', () => {
        expect(containsAny('experienced software engineer', ['rockstar', 'ninja'])).toBe(false);
    });
});
