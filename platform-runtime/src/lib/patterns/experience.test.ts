import { describe, test, expect } from 'vitest';
import { extractExperience } from './experience';

describe('Experience Extraction Patterns', () => {
  test('Extracts direct pattern: "5 years experience"', () => {
    const result = extractExperience('I have 5 years experience in software development');
    expect(result.years).toBe(5);
    expect(result.patterns_matched).toBeGreaterThan(0);
  });

  test('Extracts professional pattern: "5+ years professional experience"', () => {
    const result = extractExperience('5+ years professional experience in the field');
    expect(result.years).toBe(5);
  });

  test('Extracts action-based: "Developing for 3 years"', () => {
    const result = extractExperience('Developing for 3 years in React');
    expect(result.years).toBe(3);
  });

  test('Extracts since pattern: "Since 2020"', () => {
    const result = extractExperience('Working as developer since 2020');
    const expectedYears = new Date().getFullYear() - 2020;
    expect(result.years).toBe(expectedYears);
  });

  test('Extracts date range: "Aug 2020 - Present"', () => {
    const result = extractExperience('Software Engineer: Aug 2020 - Present');
    expect(result.years).toBeGreaterThan(0);
  });

  test('Extracts ISO date: "2020-08 - Present"', () => {
    const result = extractExperience('Experience: 2020-08 - Present');
    expect(result.years).toBeGreaterThan(0);
  });

  test('Detects trainee and applies weight', () => {
    const result = extractExperience('Trainee for 1 year at ITI');
    expect(result.is_trainee).toBe(true);
    expect(result.weighted_years).toBeLessThan(1); // Should be 0.75
  });

  test('Detects intern and applies weight', () => {
    const result = extractExperience('Internship 6 months at Google');
    expect(result.is_internship).toBe(true);
    expect(result.weighted_years).toBeLessThanOrEqual(0.5); // 0.5 * 0.75 = 0.375 -> rounded to 0.4
  });

  test('Extracts multiple patterns', () => {
    const cv = `
      Software Engineer at Google (Jan 2020 - Present)
      Previous: 3 years experience as Developer
      Also: Since 2018 working on side projects
    `;
    const result = extractExperience(cv);
    expect(result.patterns_matched).toBeGreaterThan(1);
    expect(result.years).toBeGreaterThan(0);
  });

  test('Returns zero for no experience found', () => {
    const result = extractExperience('Fresh graduate looking for opportunities');
    expect(result.years).toBe(0);
  });

  test('Extracts months: "6 months experience"', () => {
    const result = extractExperience('6 months experience in data analysis');
    expect(result.years).toBeCloseTo(0.5, 1);
  });

  test('Extracts tech-specific: "3+ years with React"', () => {
    const result = extractExperience('3+ years experience with React and Node.js');
    expect(result.years).toBe(3);
  });
});
