/**
 * Robust Inference with Test-Time Augmentation (TTA)
 * Runs inference across multiple perturbed variations to evaluate prediction stability and confidence.
 */

import { injectTextNoise } from '../training/text-noise-injector';

export interface RobustInferenceResult {
  score: number;
  confidence: number;
  stdDev: number;
  runs: number[];
}

export async function robustInference(
  cvText: string,
  predictFn: (text: string) => Promise<number>,
  iterations: number = 3
): Promise<RobustInferenceResult> {
  // 1. Original prediction
  const originalScore = await predictFn(cvText);
  const results: number[] = [originalScore];

  // 2. Perturbed predictions (Test-Time Augmentation)
  for (let i = 0; i < iterations; i++) {
    const noisyText = injectTextNoise(cvText, 0.08);
    const noisyScore = await predictFn(noisyText);
    results.push(noisyScore);
  }

  // 3. Compute mean and standard deviation
  const avg = results.reduce((a, b) => a + b, 0) / results.length;
  const variance = results.reduce((sum, val) => sum + Math.pow(val - avg, 2), 0) / results.length;
  const stdDev = Math.sqrt(variance);

  // 4. Derive confidence score from stability (lower stdDev = higher confidence)
  let confidence = 0.95;
  if (stdDev > 10) {
    confidence = 0.65;
  } else if (stdDev > 5) {
    confidence = 0.82;
  }

  return {
    score: Math.round(avg),
    confidence,
    stdDev: Math.round(stdDev * 100) / 100,
    runs: results
  };
}
