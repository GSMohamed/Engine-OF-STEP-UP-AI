import type { CalibrationConfig, ScorePreset } from './types';
import { clamp } from './utils/math';

export function calibrateScore(
    rawScore: number,
    confidence: number,
    config: CalibrationConfig,
    preset: ScorePreset,
): number {
    const safeRaw = clamp(rawScore, 0, 100);
    const safeConfidence = clamp(confidence, config.confidenceFloor, config.confidenceCeiling);

    let optimisticLift = config.optimisticLift;
    let uncertaintyPenalty = config.uncertaintyPenalty;

    if (preset === 'strict') {
        uncertaintyPenalty += config.strictPenaltyBoost;
    } else if (preset === 'growth') {
        optimisticLift += config.growthLiftBoost;
    }

    const lift = (100 - safeRaw) * optimisticLift * safeConfidence;
    // Cap the uncertainty penalty to avoid crushing legitimate scores
    const maxPenalty = safeRaw * 0.08;
    const penalty = Math.min(safeRaw * uncertaintyPenalty * (1 - safeConfidence), maxPenalty);

    return clamp(safeRaw + lift - penalty, 0, 100);
}

export function estimateConfidence(signals: {
    candidateSignalCount?: number;
    jobSignalCount?: number;
    cvSignalCount?: number;
    evidenceCount?: number;
    hasCoreData?: boolean;
}): number {
    // More generous thresholds — a typical CV with 5-8 skills should get decent confidence
    const candidateSignal = Math.min((signals.candidateSignalCount || 0) / 8, 1);
    const jobSignal = Math.min((signals.jobSignalCount || 0) / 6, 1);
    const cvSignal = Math.min((signals.cvSignalCount || 0) / 6, 1);
    const evidenceSignal = Math.min((signals.evidenceCount || 0) / 5, 1);

    let confidence =
        (candidateSignal * 0.30)
        + (jobSignal * 0.25)
        + (cvSignal * 0.25)
        + (evidenceSignal * 0.20);

    if (signals.hasCoreData) confidence += 0.12;
    return clamp(confidence, 0.30, 0.98);
}
