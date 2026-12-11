/**
 * Statistical Guardrails for CV Scoring
 * Enforces deterministic bounds, penalties, and boosts to prevent extreme or unrealistic AI scores.
 */

export interface GuardrailFeatures {
  cv_years_of_experience: number;
  core_skills_match_ratio: number;
  ats_score?: number;
  quantified_achievements?: number;
}

export interface GuardrailResult {
  score: number;
  originalScore: number;
  modifications: string[];
}

export function applyStatisticalGuardrails(
  aiScore: number,
  features: GuardrailFeatures
): number {
  return applyStatisticalGuardrailsWithAudit(aiScore, features).score;
}

export function applyStatisticalGuardrailsWithAudit(
  aiScore: number,
  features: GuardrailFeatures
): GuardrailResult {
  let score = aiScore;
  const modifications: string[] = [];
  
  const exp = features.cv_years_of_experience ?? 0;
  const skillsRatio = features.core_skills_match_ratio ?? 0;
  const ats = features.ats_score ?? 100;
  const quant = features.quantified_achievements ?? 0;

  // 1. Soft rules (Deductions)
  if (ats < 50) {
    score -= 15;
    modifications.push('Soft Penalty: ATS score < 50 (-15 points)');
  }
  
  // Penalize zero quantified achievements only for experienced candidates (exp >= 2)
  if (quant === 0 && exp >= 2) {
    score -= 10;
    modifications.push('Soft Penalty: Zero quantified achievements for experienced profile (-10 points)');
  }
  
  // 2. Boost rules (Bonuses)
  if (skillsRatio >= 0.9) {
    score += 5;
    modifications.push('Boost: Core skills match >= 90% (+5 points)');
  }
  
  if (quant >= 5) {
    score += 5;
    modifications.push('Boost: Quantified achievements >= 5 (+5 points)');
  }
  
  // 3. Hard rules (Absolute final caps that CANNOT be exceeded)
  
  // 0 experience + very low skills (<= 30%) → capped at 30
  if (exp === 0 && skillsRatio <= 0.30) {
    if (score > 30) {
      modifications.push(`Hard Cap: 0 exp & low skills (<=30%) capped score from ${score} to 30`);
      score = 30;
    }
  }
  
  // 0 experience but high skills (> 70%) → capped at 70 (Junior ceiling)
  if (exp === 0 && skillsRatio > 0.7) {
    if (score > 70) {
      modifications.push(`Hard Cap: 0 exp high skills capped score from ${score} to 70 (Junior Cap)`);
      score = 70;
    }
  }
  
  // Experience < 2 years → cannot be Senior (capped at 75)
  if (exp < 2) {
    if (score > 75) {
      modifications.push(`Hard Cap: <2 years exp capped score from ${score} to 75 (Seniority Bound)`);
      score = 75;
    }
  }
  
  // Experience < 5 years → cannot be Lead (capped at 85)
  if (exp < 5) {
    if (score > 85) {
      modifications.push(`Hard Cap: <5 years exp capped score from ${score} to 85 (Lead Bound)`);
      score = 85;
    }
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  
  return {
    score: finalScore,
    originalScore: aiScore,
    modifications
  };
}
