/**
 * Weighted Ensemble Scorer
 * Blends ML Models (XGBoost & LightGBM), Deterministic Rule-Based Scorer, and Semantic Vector Matching.
 */

export interface EnsembleModelsInput {
  xgboost: number | null;
  lightgbm: number | null;
  ruleBased: number;
  semantic: number;
}

export interface EnsembleScoreOutput {
  score: number;
  weights: {
    xgboost: number;
    lightgbm: number;
    ruleBased: number;
    semantic: number;
  };
  breakdown: {
    xgboostContribution: number;
    lightgbmContribution: number;
    ruleBasedContribution: number;
    semanticContribution: number;
  };
}

export function calculateWeightedScore(models: EnsembleModelsInput): number {
  return calculateWeightedScoreDetailed(models).score;
}

export function calculateWeightedScoreDetailed(models: EnsembleModelsInput): EnsembleScoreOutput {
  let weights = {
    xgboost: 0.35,
    lightgbm: 0.35,
    ruleBased: 0.15,
    semantic: 0.15
  };

  const hasXGB = models.xgboost !== null && !isNaN(models.xgboost);
  const hasLGB = models.lightgbm !== null && !isNaN(models.lightgbm);

  if (hasXGB && !hasLGB) {
    // Only XGBoost available
    weights = {
      xgboost: 0.55,
      lightgbm: 0.0,
      ruleBased: 0.25,
      semantic: 0.20
    };
  } else if (!hasXGB && hasLGB) {
    // Only LightGBM available
    weights = {
      xgboost: 0.0,
      lightgbm: 0.55,
      ruleBased: 0.25,
      semantic: 0.20
    };
  } else if (!hasXGB && !hasLGB) {
    // Neither ML model available -> rule + semantic
    weights = {
      xgboost: 0.0,
      lightgbm: 0.0,
      ruleBased: 0.60,
      semantic: 0.40
    };
  }

  const xgbVal = hasXGB ? models.xgboost! : 0;
  const lgbVal = hasLGB ? models.lightgbm! : 0;
  const ruleVal = models.ruleBased;
  const semVal = models.semantic;

  const xgbCont = xgbVal * weights.xgboost;
  const lgbCont = lgbVal * weights.lightgbm;
  const ruleCont = ruleVal * weights.ruleBased;
  const semCont = semVal * weights.semantic;

  const rawScore = xgbCont + lgbCont + ruleCont + semCont;
  const finalScore = Math.max(0, Math.min(100, Math.round(rawScore)));

  return {
    score: finalScore,
    weights,
    breakdown: {
      xgboostContribution: Math.round(xgbCont * 10) / 10,
      lightgbmContribution: Math.round(lgbCont * 10) / 10,
      ruleBasedContribution: Math.round(ruleCont * 10) / 10,
      semanticContribution: Math.round(semCont * 10) / 10
    }
  };
}
