export function clamp(value: number, min = 0, max = 100): number {
    if (Number.isNaN(value) || !Number.isFinite(value)) return min;
    return Math.min(max, Math.max(min, value));
}

export function round(value: number, digits = 2): number {
    const factor = 10 ** digits;
    return Math.round(value * factor) / factor;
}

export function weightedAverage(parts: Array<{ value: number; weight: number }>): number {
    const safe = parts.filter((item) => Number.isFinite(item.value) && Number.isFinite(item.weight) && item.weight > 0);
    const totalWeight = safe.reduce((sum, item) => sum + item.weight, 0);
    if (totalWeight <= 0) return 0;
    const weighted = safe.reduce((sum, item) => sum + (item.value * item.weight), 0);
    return weighted / totalWeight;
}

export function safeRatio(numerator: number, denominator: number, fallback = 0): number {
    if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) return fallback;
    return numerator / denominator;
}

export function logistic(input: number): number {
    return 1 / (1 + Math.exp(-input));
}

export function scoreToLevel(score: number): 'very_low' | 'low' | 'medium' | 'high' | 'excellent' {
    if (score < 30) return 'very_low';
    if (score < 50) return 'low';
    if (score < 70) return 'medium';
    if (score < 85) return 'high';
    return 'excellent';
}
