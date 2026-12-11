import { describe, it, expect } from 'vitest';
import { normalizeLocation, locationSimilarity } from '../src/utils/location';

describe('normalizeLocation', () => {
    it('normalizes Arabic city names to English', () => {
        expect(normalizeLocation('القاهرة')).toBe('cairo');
        expect(normalizeLocation('الإسكندرية')).toBe('alexandria');
        expect(normalizeLocation('الجيزة')).toBe('giza');
    });

    it('normalizes English variations', () => {
        expect(normalizeLocation('6th of October')).toBe('6th_october');
        expect(normalizeLocation('New Cairo')).toBe('new_cairo');
        expect(normalizeLocation('Sharm El Sheikh')).toBe('sharm');
    });

    it('handles undefined/empty', () => {
        expect(normalizeLocation(undefined)).toBe('');
        expect(normalizeLocation('')).toBe('');
    });

    it('handles already canonical names', () => {
        expect(normalizeLocation('cairo')).toBe('cairo');
        expect(normalizeLocation('dubai')).toBe('dubai');
    });

    it('normalizes Gulf cities in Arabic', () => {
        expect(normalizeLocation('دبي')).toBe('dubai');
        expect(normalizeLocation('الرياض')).toBe('riyadh');
        expect(normalizeLocation('جدة')).toBe('jeddah');
    });
});

describe('locationSimilarity', () => {
    it('returns high score for exact match', () => {
        expect(locationSimilarity('cairo', 'cairo')).toBeGreaterThanOrEqual(95);
    });

    it('returns high score for Arabic to English match', () => {
        expect(locationSimilarity('القاهرة', 'Cairo')).toBeGreaterThanOrEqual(95);
    });

    it('returns high score for same metro area', () => {
        // Cairo and Giza are in the same proximity group
        expect(locationSimilarity('cairo', 'giza')).toBeGreaterThanOrEqual(85);
        expect(locationSimilarity('القاهرة', 'الجيزة')).toBeGreaterThanOrEqual(85);
    });

    it('returns 6th October as near Cairo', () => {
        expect(locationSimilarity('6th of October', 'القاهرة')).toBeGreaterThanOrEqual(85);
    });

    it('is lenient for remote work mode', () => {
        const score = locationSimilarity('cairo', 'dubai', 'remote');
        expect(score).toBeGreaterThanOrEqual(75);
    });

    it('returns neutral for missing locations', () => {
        expect(locationSimilarity(undefined, 'cairo')).toBeGreaterThanOrEqual(60);
        expect(locationSimilarity('cairo', undefined)).toBeGreaterThanOrEqual(60);
    });

    it('returns low score for different cities, onsite', () => {
        const score = locationSimilarity('cairo', 'dubai', 'onsite');
        expect(score).toBeLessThanOrEqual(65);
    });

    it('gives moderate score for same country different region', () => {
        const score = locationSimilarity('cairo', 'alexandria', 'onsite');
        expect(score).toBeGreaterThanOrEqual(50);
        expect(score).toBeLessThanOrEqual(75);
    });
});
