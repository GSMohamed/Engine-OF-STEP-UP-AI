export function normalizeText(value: string): string {
    return String(value || '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s+#./_-]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function normalizeKeyword(value: string): string {
    return normalizeText(value).replace(/[.\s]+/g, '_');
}

export function uniqueNormalized(values: string[]): string[] {
    const seen = new Set<string>();
    const output: string[] = [];
    for (const value of values || []) {
        const normalized = normalizeText(value);
        if (!normalized) continue;
        if (seen.has(normalized)) continue;
        seen.add(normalized);
        output.push(normalized);
    }
    return output;
}

export function tokenize(value: string): string[] {
    return normalizeText(value).split(' ').filter(Boolean);
}

export function overlapCoefficient(a: string[], b: string[]): number {
    const setA = new Set(uniqueNormalized(a));
    const setB = new Set(uniqueNormalized(b));
    const minSize = Math.min(setA.size, setB.size);
    if (minSize === 0) return 0;
    let intersection = 0;
    for (const item of setA) {
        if (setB.has(item)) intersection += 1;
    }
    return intersection / minSize;
}

export function jaccardSimilarity(a: string[], b: string[]): number {
    const setA = new Set(uniqueNormalized(a));
    const setB = new Set(uniqueNormalized(b));
    if (setA.size === 0 && setB.size === 0) return 1;
    if (setA.size === 0 || setB.size === 0) return 0;
    let intersection = 0;
    const union = new Set([...setA, ...setB]);
    for (const item of setA) {
        if (setB.has(item)) intersection += 1;
    }
    return intersection / union.size;
}

export function keywordDensity(text: string, keywords: string[]): number {
    const normalizedText = normalizeText(text);
    if (!normalizedText || keywords.length === 0) return 0;
    let hits = 0;
    for (const keyword of keywords) {
        const normalizedKeyword = normalizeText(keyword);
        if (!normalizedKeyword) continue;
        if (normalizedText.includes(normalizedKeyword)) hits += 1;
    }
    return hits / keywords.length;
}

export function countQuantifiedStatements(values: string[]): number {
    const numericPattern = /(\d+%|\$\s?\d+|\u20AC\s?\d+|\u00A3\s?\d+|\b\d{2,}\b|\b\d+\+\b)/;
    return (values || []).filter((value) => numericPattern.test(String(value))).length;
}

export function extractTextQualitySignals(text: string): {
    wordCount: number;
    avgSentenceLength: number;
    bulletRatio: number;
} {
    const normalized = String(text || '').trim();
    const words = normalized.split(/\s+/).filter(Boolean);
    const sentences = normalized.split(/[.!?]+/).map((segment) => segment.trim()).filter(Boolean);
    const lines = normalized.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const bullets = lines.filter((line) => /^[-*\u2022]/.test(line)).length;
    const avgSentenceLength = sentences.length > 0
        ? words.length / sentences.length
        : words.length;
    const bulletRatio = lines.length > 0 ? bullets / lines.length : 0;

    return {
        wordCount: words.length,
        avgSentenceLength,
        bulletRatio,
    };
}

export function containsAny(text: string, patterns: string[]): boolean {
    const normalized = normalizeText(text);
    if (!normalized) return false;
    return patterns.some((pattern) => normalized.includes(normalizeText(pattern)));
}

/**
 * Computes Levenshtein distance between two strings.
 */
export function levenshteinDistance(a: string, b: string): number {
    const matrix: number[][] = [];
    for (let i = 0; i <= b.length; i += 1) matrix[i] = [i];
    for (let j = 0; j <= a.length; j += 1) matrix[0][j] = j;

    for (let i = 1; i <= b.length; i += 1) {
        for (let j = 1; j <= a.length; j += 1) {
            if (b.charAt(i - 1) === a.charAt(j - 1)) {
                matrix[i][j] = matrix[i - 1][j - 1];
            } else {
                matrix[i][j] = Math.min(
                    matrix[i - 1][j - 1] + 1,
                    matrix[i][j - 1] + 1,
                    matrix[i - 1][j] + 1,
                );
            }
        }
    }
    return matrix[b.length][a.length];
}

/**
 * Fuzzy matching between text and pattern with configurable threshold.
 */
export function fuzzyMatch(text: string, pattern: string, threshold: number = 0.8): boolean {
    const normalizedText = normalizeText(text);
    const normalizedPattern = normalizeText(pattern);

    if (normalizedText.includes(normalizedPattern)) return true;

    const textWords = normalizedText.split(' ');
    const patternWords = normalizedPattern.split(' ');

    for (const pWord of patternWords) {
        for (const tWord of textWords) {
            const distance = levenshteinDistance(pWord, tWord);
            const maxLen = Math.max(pWord.length, tWord.length);
            if (maxLen === 0) continue;
            const similarity = 1 - (distance / maxLen);
            if (similarity >= threshold) return true;
        }
    }
    return false;
}
