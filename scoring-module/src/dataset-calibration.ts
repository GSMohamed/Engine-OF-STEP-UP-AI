import type { DeepPartial } from './config';
import type {
    ScoreModuleConfig,
    ScorePreset,
    ScoreResult,
    ScoreWeightsSmartScreening,
} from './types';
import { clamp, round } from './utils/math';

export type CalibrationOutcomeClass = 'accept' | 'review' | 'reject';

export interface CalibrationSample {
    id?: string;
    smartScore: number;
    atsScore?: number;
    jobMatchScore?: number;
    componentScores?: Partial<Record<keyof ScoreWeightsSmartScreening, number>>;
    outcome: string;
}

export interface CalibrationSampleResolved extends CalibrationSample {
    resolvedOutcome: CalibrationOutcomeClass;
}

export interface BinaryMetrics {
    precision: number;
    recall: number;
    f1: number;
    accuracy: number;
}

export interface CalibrationMetrics {
    sampleCount: number;
    mae: number;
    rmse: number;
    brier: number;
    acceptMetrics: BinaryMetrics;
    confusionMatrix: {
        accept: Record<CalibrationOutcomeClass, number>;
        review: Record<CalibrationOutcomeClass, number>;
        reject: Record<CalibrationOutcomeClass, number>;
    };
}

export interface ThresholdRecommendation {
    acceptThreshold: number;
    reviewThreshold: number;
    averageUtility: number;
    metrics: CalibrationMetrics;
}

export interface SmartWeightRecommendation {
    weights: ScoreWeightsSmartScreening;
    objective: number;
    evaluatedCombos: number;
}

export interface CalibrationReport {
    recommendation: ThresholdRecommendation;
    weightRecommendation?: SmartWeightRecommendation;
    notes: string[];
    configOverrides: DeepPartial<ScoreModuleConfig>;
}

export interface CalibrateDatasetOptions {
    preset?: ScorePreset;
    positiveOutcomes?: string[];
    reviewOutcomes?: string[];
    rejectOutcomes?: string[];
    acceptThresholdRange?: [number, number];
    reviewThresholdRange?: [number, number];
}

const DEFAULT_POSITIVE = ['hired', 'hire', 'accepted', 'accept', 'offer', 'offered'];
const DEFAULT_REVIEW = ['interview', 'screening', 'shortlisted', 'shortlist', 'pending', 'review'];
const DEFAULT_REJECT = ['rejected', 'reject', 'declined', 'failed', 'withdrawn', 'archive', 'archived'];

function normalize(value: unknown): string {
    return String(value || '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function resolveOutcomeClass(
    outcome: string,
    options: {
        positiveOutcomes: string[];
        reviewOutcomes: string[];
        rejectOutcomes: string[];
    },
): CalibrationOutcomeClass {
    const normalized = normalize(outcome);

    if (options.positiveOutcomes.some((token) => normalized.includes(normalize(token)))) return 'accept';
    if (options.rejectOutcomes.some((token) => normalized.includes(normalize(token)))) return 'reject';
    if (options.reviewOutcomes.some((token) => normalized.includes(normalize(token)))) return 'review';
    return 'review';
}

function toPrediction(score: number, acceptThreshold: number, reviewThreshold: number): CalibrationOutcomeClass {
    if (score >= acceptThreshold) return 'accept';
    if (score >= reviewThreshold) return 'review';
    return 'reject';
}

function expectedScoreForOutcome(outcome: CalibrationOutcomeClass): number {
    if (outcome === 'accept') return 85;
    if (outcome === 'review') return 62;
    return 30;
}

function probabilityFromScore(score: number): number {
    const centered = (score - 50) / 14;
    const value = 1 / (1 + Math.exp(-centered));
    return clamp(value, 0, 1);
}

function utilityForPair(predicted: CalibrationOutcomeClass, actual: CalibrationOutcomeClass): number {
    const matrix: Record<CalibrationOutcomeClass, Record<CalibrationOutcomeClass, number>> = {
        accept: { accept: 4, review: 1, reject: -5 },
        review: { accept: 2, review: 2, reject: -1 },
        reject: { accept: -4, review: -1, reject: 1 },
    };
    return matrix[predicted][actual];
}

function safeDivide(numerator: number, denominator: number): number {
    if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return 0;
    return numerator / denominator;
}

function buildBinaryMetrics(tp: number, fp: number, fn: number, tn: number): BinaryMetrics {
    const precision = safeDivide(tp, tp + fp);
    const recall = safeDivide(tp, tp + fn);
    const f1 = safeDivide(2 * precision * recall, precision + recall);
    const accuracy = safeDivide(tp + tn, tp + tn + fp + fn);
    return {
        precision: round(precision, 4),
        recall: round(recall, 4),
        f1: round(f1, 4),
        accuracy: round(accuracy, 4),
    };
}

function evaluateThresholds(
    samples: CalibrationSampleResolved[],
    acceptThreshold: number,
    reviewThreshold: number,
): {
    averageUtility: number;
    metrics: CalibrationMetrics;
} {
    const confusion = {
        accept: { accept: 0, review: 0, reject: 0 },
        review: { accept: 0, review: 0, reject: 0 },
        reject: { accept: 0, review: 0, reject: 0 },
    };

    let utilitySum = 0;
    let maeSum = 0;
    let rmseSum = 0;
    let brierSum = 0;

    let tp = 0;
    let fp = 0;
    let fn = 0;
    let tn = 0;

    for (const sample of samples) {
        const predicted = toPrediction(sample.smartScore, acceptThreshold, reviewThreshold);
        confusion[predicted][sample.resolvedOutcome] += 1;
        utilitySum += utilityForPair(predicted, sample.resolvedOutcome);

        const expected = expectedScoreForOutcome(sample.resolvedOutcome);
        const absError = Math.abs(sample.smartScore - expected);
        maeSum += absError;
        rmseSum += absError ** 2;

        const prob = probabilityFromScore(sample.smartScore);
        const actual = sample.resolvedOutcome === 'accept' ? 1 : 0;
        brierSum += (prob - actual) ** 2;

        const predictedPositive = predicted === 'accept';
        const actualPositive = sample.resolvedOutcome === 'accept';
        if (predictedPositive && actualPositive) tp += 1;
        if (predictedPositive && !actualPositive) fp += 1;
        if (!predictedPositive && actualPositive) fn += 1;
        if (!predictedPositive && !actualPositive) tn += 1;
    }

    const count = Math.max(samples.length, 1);
    const metrics: CalibrationMetrics = {
        sampleCount: samples.length,
        mae: round(maeSum / count, 3),
        rmse: round(Math.sqrt(rmseSum / count), 3),
        brier: round(brierSum / count, 4),
        acceptMetrics: buildBinaryMetrics(tp, fp, fn, tn),
        confusionMatrix: confusion,
    };

    return {
        averageUtility: round(utilitySum / count, 4),
        metrics,
    };
}

function normalizeSmartWeights(weights: ScoreWeightsSmartScreening): ScoreWeightsSmartScreening {
    const raw = {
        jobMatch: Math.max(0.01, weights.jobMatch),
        ats: Math.max(0.01, weights.ats),
        experienceDepth: Math.max(0.01, weights.experienceDepth),
        evidenceProjects: Math.max(0.01, weights.evidenceProjects),
        freshness: Math.max(0.01, weights.freshness),
    };
    const sum = raw.jobMatch + raw.ats + raw.experienceDepth + raw.evidenceProjects + raw.freshness;
    return {
        jobMatch: round(raw.jobMatch / sum, 4),
        ats: round(raw.ats / sum, 4),
        experienceDepth: round(raw.experienceDepth / sum, 4),
        evidenceProjects: round(raw.evidenceProjects / sum, 4),
        freshness: round(raw.freshness / sum, 4),
    };
}

function scoreWithWeights(sample: CalibrationSampleResolved, weights: ScoreWeightsSmartScreening): number {
    const components = sample.componentScores || {};
    const fallbackJobMatch = clamp(sample.jobMatchScore ?? sample.smartScore, 0, 100);
    const fallbackAts = clamp(sample.atsScore ?? sample.smartScore, 0, 100);

    const jobMatch = clamp(components.jobMatch ?? fallbackJobMatch, 0, 100);
    const ats = clamp(components.ats ?? fallbackAts, 0, 100);
    const experienceDepth = clamp(components.experienceDepth ?? fallbackJobMatch, 0, 100);
    const evidenceProjects = clamp(components.evidenceProjects ?? fallbackJobMatch, 0, 100);
    const freshness = clamp(components.freshness ?? 68, 0, 100);

    return clamp(
        jobMatch * weights.jobMatch
        + ats * weights.ats
        + experienceDepth * weights.experienceDepth
        + evidenceProjects * weights.evidenceProjects
        + freshness * weights.freshness,
        0,
        100,
    );
}

function optimizeSmartWeights(
    samples: CalibrationSampleResolved[],
    defaultWeights: ScoreWeightsSmartScreening,
): SmartWeightRecommendation | undefined {
    if (samples.length < 20) return undefined;

    const fixedFreshness = Math.max(0.04, defaultWeights.freshness);
    const sweepValues = [0.20, 0.25, 0.30, 0.35, 0.40, 0.45, 0.50];

    let bestObjective = -Infinity;
    let bestWeights = normalizeSmartWeights(defaultWeights);
    let evaluated = 0;

    for (const jobMatch of sweepValues) {
        for (const ats of sweepValues) {
            for (const exp of [0.08, 0.12, 0.16, 0.20]) {
                for (const evidence of [0.08, 0.12, 0.16]) {
                    const raw = { jobMatch, ats, experienceDepth: exp, evidenceProjects: evidence, freshness: fixedFreshness };
                    const normalized = normalizeSmartWeights(raw);
                    evaluated += 1;

                    const rescored = samples.map((sample) => ({
                        ...sample,
                        smartScore: scoreWithWeights(sample, normalized),
                    }));

                    const { averageUtility, metrics } = evaluateThresholds(rescored, 80, 58);
                    const objective = averageUtility
                        + metrics.acceptMetrics.f1 * 1.8
                        + (1 - metrics.brier) * 0.6;

                    if (objective > bestObjective) {
                        bestObjective = objective;
                        bestWeights = normalized;
                    }
                }
            }
        }
    }

    return {
        weights: bestWeights,
        objective: round(bestObjective, 4),
        evaluatedCombos: evaluated,
    };
}

export function calibrateDataset(
    samples: CalibrationSample[],
    config: ScoreModuleConfig,
    options?: CalibrateDatasetOptions,
): CalibrationReport {
    const positiveOutcomes = options?.positiveOutcomes || DEFAULT_POSITIVE;
    const reviewOutcomes = options?.reviewOutcomes || DEFAULT_REVIEW;
    const rejectOutcomes = options?.rejectOutcomes || DEFAULT_REJECT;

    const resolved = samples
        .filter((sample) => Number.isFinite(sample.smartScore))
        .map((sample) => ({
            ...sample,
            smartScore: clamp(sample.smartScore, 0, 100),
            atsScore: sample.atsScore !== undefined ? clamp(sample.atsScore, 0, 100) : undefined,
            jobMatchScore: sample.jobMatchScore !== undefined ? clamp(sample.jobMatchScore, 0, 100) : undefined,
            resolvedOutcome: resolveOutcomeClass(sample.outcome, { positiveOutcomes, reviewOutcomes, rejectOutcomes }),
        }));

    if (resolved.length === 0) {
        const fallbackRecommendation: ThresholdRecommendation = {
            acceptThreshold: 80,
            reviewThreshold: 58,
            averageUtility: 0,
            metrics: {
                sampleCount: 0,
                mae: 0,
                rmse: 0,
                brier: 0,
                acceptMetrics: { precision: 0, recall: 0, f1: 0, accuracy: 0 },
                confusionMatrix: {
                    accept: { accept: 0, review: 0, reject: 0 },
                    review: { accept: 0, review: 0, reject: 0 },
                    reject: { accept: 0, review: 0, reject: 0 },
                },
            },
        };

        return {
            recommendation: fallbackRecommendation,
            notes: ['No valid samples were provided for calibration.'],
            configOverrides: {},
        };
    }

    const acceptRange = options?.acceptThresholdRange || [70, 92];
    const reviewRange = options?.reviewThresholdRange || [40, 75];

    let best: ThresholdRecommendation | null = null;
    for (let acceptThreshold = acceptRange[0]; acceptThreshold <= acceptRange[1]; acceptThreshold += 1) {
        for (let reviewThreshold = reviewRange[0]; reviewThreshold <= reviewRange[1]; reviewThreshold += 1) {
            if (reviewThreshold >= acceptThreshold - 6) continue;

            const evaluated = evaluateThresholds(resolved, acceptThreshold, reviewThreshold);
            const objective = evaluated.averageUtility
                + evaluated.metrics.acceptMetrics.f1 * 1.6
                + (1 - evaluated.metrics.brier) * 0.5;

            if (!best) {
                best = {
                    acceptThreshold,
                    reviewThreshold,
                    averageUtility: round(objective, 4),
                    metrics: evaluated.metrics,
                };
                continue;
            }

            if (objective > best.averageUtility) {
                best = {
                    acceptThreshold,
                    reviewThreshold,
                    averageUtility: round(objective, 4),
                    metrics: evaluated.metrics,
                };
            }
        }
    }

    const fallbackBest: ThresholdRecommendation = best || {
        acceptThreshold: 80,
        reviewThreshold: 58,
        averageUtility: 0,
        metrics: evaluateThresholds(resolved, 80, 58).metrics,
    };

    const weightRecommendation = optimizeSmartWeights(resolved, config.weights.smartScreening);
    const notes: string[] = [];

    if (resolved.length < 30) {
        notes.push('Sample size is small; threshold recommendations are directional, not final.');
    }
    if (fallbackBest.metrics.acceptMetrics.precision < 0.55) {
        notes.push('Accept precision is still low; tighten accept threshold or require recruiter confirmation step.');
    }
    if (fallbackBest.metrics.acceptMetrics.recall < 0.45) {
        notes.push('Accept recall is low; consider a lower accept threshold for growth mode.');
    }

    const configOverrides: DeepPartial<ScoreModuleConfig> = {
        thresholds: {
            minimumAts: Math.max(config.thresholds.minimumAts, 55),
        },
        weights: weightRecommendation
            ? {
                smartScreening: weightRecommendation.weights,
            }
            : undefined,
    };

    return {
        recommendation: fallbackBest,
        weightRecommendation,
        notes,
        configOverrides,
    };
}

export function deriveScreeningRecommendation(
    score: number,
    thresholds: Pick<ThresholdRecommendation, 'acceptThreshold' | 'reviewThreshold'>,
): CalibrationOutcomeClass {
    return toPrediction(score, thresholds.acceptThreshold, thresholds.reviewThreshold);
}

export function buildCalibrationSampleFromScoreResult(args: {
    result: ScoreResult;
    outcome: string;
    atsScore?: number;
    jobMatchScore?: number;
    id?: string;
}): CalibrationSample {
    const byKey = new Map(args.result.components.map((component) => [component.key, component.score]));

    return {
        id: args.id,
        smartScore: args.result.score,
        atsScore: args.atsScore,
        jobMatchScore: args.jobMatchScore,
        componentScores: {
            jobMatch: Number(byKey.get('job_match') ?? args.jobMatchScore ?? args.result.score),
            ats: Number(byKey.get('ats') ?? args.atsScore ?? args.result.score),
            experienceDepth: Number(byKey.get('experience_depth') ?? args.result.score),
            evidenceProjects: Number(byKey.get('evidence_projects') ?? args.result.score),
            freshness: Number(byKey.get('freshness') ?? 65),
        },
        outcome: args.outcome,
    };
}
