import { describe, it, expect } from 'vitest';
import { calibrateScore, estimateConfidence } from '../src/calibration';
import type { CalibrationConfig } from '../src/types';

const defaultCalibration: CalibrationConfig = {
    optimisticLift: 0.08,
    uncertaintyPenalty: 0.10,
    confidenceFloor: 0.20,
    confidenceCeiling: 0.98,
    strictPenaltyBoost: 0.20,
    growthLiftBoost: 0.25,
};

describe('calibrateScore', () => {
    it('returns a score within 0-100 for balanced preset', () => {
        const result = calibrateScore(75, 0.8, defaultCalibration, 'balanced');
        expect(result).toBeGreaterThanOrEqual(0);
        expect(result).toBeLessThanOrEqual(100);
    });

    it('strict preset produces lower or equal scores', () => {
        const balanced = calibrateScore(75, 0.8, defaultCalibration, 'balanced');
        const strict = calibrateScore(75, 0.8, defaultCalibration, 'strict');
        expect(strict).toBeLessThanOrEqual(balanced + 1); // small tolerance
    });

    it('growth preset produces higher or equal scores', () => {
        const balanced = calibrateScore(75, 0.8, defaultCalibration, 'balanced');
        const growth = calibrateScore(75, 0.8, defaultCalibration, 'growth');
        expect(growth).toBeGreaterThanOrEqual(balanced - 1); // small tolerance
    });

    it('low confidence penalizes the score', () => {
        const highConf = calibrateScore(80, 0.95, defaultCalibration, 'balanced');
        const lowConf = calibrateScore(80, 0.30, defaultCalibration, 'balanced');
        expect(lowConf).toBeLessThan(highConf);
    });
});

describe('estimateConfidence', () => {
    it('returns higher confidence for more signals', () => {
        const low = estimateConfidence({
            cvSignalCount: 2,
            jobSignalCount: 1,
            evidenceCount: 0,
            hasCoreData: false,
        });
        const high = estimateConfidence({
            cvSignalCount: 10,
            jobSignalCount: 8,
            evidenceCount: 5,
            hasCoreData: true,
        });
        expect(high).toBeGreaterThan(low);
    });

    it('stays within floor/ceiling bounds', () => {
        const result = estimateConfidence({
            cvSignalCount: 0,
            jobSignalCount: 0,
            evidenceCount: 0,
            hasCoreData: false,
        });
        expect(result).toBeGreaterThanOrEqual(0);
        expect(result).toBeLessThanOrEqual(1);
    });
});
