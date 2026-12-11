/**
 * Pure Rule-Based Mathematical Scorer
 * Deterministic baseline calculation based on skills (35%), experience (25%),
 * education (15%), ATS score (15%), and quantified achievements (10%).
 */

export interface RuleBasedInput {
  skills_match_ratio: number;
  experience_years: number;
  education_weight: number;
  ats_score: number;
  quantified_achievements: number;
}

export function calculateRuleBasedScore(input: RuleBasedInput): number {
  let score = 0;
  
  // 1. Skills (35%)
  const skillsRatio = Math.max(0, Math.min(1.0, input.skills_match_ratio || 0));
  score += skillsRatio * 35;
  
  // 2. Experience (25%)
  const exp = input.experience_years || 0;
  if (exp >= 5) score += 25;
  else if (exp >= 2) score += 20;
  else if (exp >= 1) score += 15;
  else if (exp > 0) score += 10;
  else if ((input.education_weight || 0) >= 0.8) {
    // For fresh graduates with complete degree: academic projects substitute for 8 practical points
    score += 8;
  }
  
  // 3. Education (15%)
  const eduWeight = Math.max(0, Math.min(1.0, input.education_weight || 0));
  score += eduWeight * 15;
  
  // 4. ATS Score (15%)
  const atsRatio = Math.max(0, Math.min(100, input.ats_score ?? 70)) / 100;
  score += atsRatio * 15;
  
  // 5. Quantified Achievements (10%)
  const quant = input.quantified_achievements || 0;
  if (quant >= 5) score += 10;
  else if (quant >= 3) score += 7;
  else if (quant >= 1) score += 5;
  else if (exp < 1) {
    // Fresh grads get 5 baseline points for project outcomes
    score += 5;
  }
  
  return Math.min(100, Math.max(0, Math.round(score)));
}
