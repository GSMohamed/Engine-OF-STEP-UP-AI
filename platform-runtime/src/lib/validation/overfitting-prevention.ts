/**
 * Overfitting Prevention & Generalization Validator
 * Compares statistical/ML model outputs against deterministic rule-based baselines
 * to correct extreme anomalies and model over-specialization.
 */

export interface GeneralizationResult {
  isValid: boolean;
  adjustedScore: number;
  originalScore: number;
  adjustment: number;
  reasons: string[];
}

export function validateGeneralization(
  modelScore: number,
  features: { core_skills_match_ratio?: number; cv_years_of_experience?: number },
  ruleBasedScore: number
): GeneralizationResult {
  let score = modelScore;
  const reasons: string[] = [];

  const skillsMatch = features.core_skills_match_ratio ?? 0;

  // 1. Large discrepancy between AI model and Rule-based formula (> 30 points)
  const difference = Math.abs(modelScore - ruleBasedScore);
  if (difference > 30) {
    // Average them to mitigate extreme black-box prediction
    const averaged = Math.round((modelScore + ruleBasedScore) / 2);
    score = averaged;
    reasons.push(`Large discrepancy (${difference} pts) between ML model (${modelScore}) and rule baseline (${ruleBasedScore}). Smoothed to ${averaged}.`);
  }

  // 2. High initial score (>85) without sufficient skill coverage (<0.50)
  if (modelScore > 85 && skillsMatch < 0.50) {
    score -= 20;
    reasons.push('Model over-confidence: Score > 85 penalized by -20 due to core skills match < 50%.');
  }

  // 3. Unreasonably low initial score (<30) despite high skill mastery (>0.80)
  if (modelScore < 30 && skillsMatch > 0.80) {
    score += 15;
    reasons.push('Model under-prediction: Score < 30 lifted by +15 due to high core skills match > 80%.');
  }

  const finalAdjusted = Math.max(0, Math.min(100, Math.round(score)));

  return {
    isValid: reasons.length === 0,
    adjustedScore: finalAdjusted,
    originalScore: modelScore,
    adjustment: finalAdjusted - modelScore,
    reasons: reasons.length > 0 ? reasons : ['Model score is calibrated and well-generalized.']
  };
}
