/**
 * Ensemble Scorer - Combines LightGBM + XGBoost + Rule-based Safeguard
 * Default Weights: LightGBM (60%), XGBoost (40%)
 * Dynamically adapts if one model is unavailable, and falls back to rule-based scoring if both fail.
 */

import * as path from 'path';
import { LightGBMScorer, type CVInputFeatures } from './lightgbm-scorer';
import { CVScorerEngine } from '../cv-parser/onnx-scorer';

export type { CVInputFeatures };

export interface EnsembleResult {
  finalScore: number;
  lightgbmScore: number | null;
  xgboostScore: number | null;
  ruleBasedScore: number;
  method: string;
  weights: {
    lightgbm: number;
    xgboost: number;
    ruleBased: number;
  };
}

export class EnsembleScorer {
  private lightgbmScorer: LightGBMScorer;
  private xgboostScorer: CVScorerEngine;
  private isXGBoostLoaded: boolean = false;
  
  // Ensemble weights
  private readonly WEIGHTS = {
    lightgbm: 0.6,  // 60% weight for LightGBM
    xgboost: 0.4,   // 40% weight for XGBoost
    ruleBased: 1.0  // Rule-based fallback if ML models fail
  };

  constructor(customPaths?: {
    lightgbmModel?: string;
    xgboostModel?: string;
    schemaPath?: string;
  }) {
    const lgbPath = customPaths?.lightgbmModel || path.join(
      process.cwd(),
      'training/cv-analyzer-engine-v2/lightgbm_cv_scorer.onnx'
    );
    const xgbPath = customPaths?.xgboostModel || path.join(
      process.cwd(),
      'training/cv-analyzer-engine-v2/xgboost_cv_scorer.onnx'
    );
    const schemaPath = customPaths?.schemaPath || path.join(
      process.cwd(),
      'training/cv-analyzer-engine-v2/onnx_schema.json'
    );

    this.lightgbmScorer = new LightGBMScorer(lgbPath, schemaPath);
    this.xgboostScorer = new CVScorerEngine(xgbPath, schemaPath);
  }

  async initialize(): Promise<void> {
    console.log('[Ensemble] Initializing models...');
    
    // Load XGBoost model
    try {
      await this.xgboostScorer.loadModel();
      this.isXGBoostLoaded = true;
      console.log('[Ensemble] XGBoost loaded ✅');
    } catch (error) {
      this.isXGBoostLoaded = false;
      console.error('[Ensemble] XGBoost failed to load:', error);
    }
    
    // Load LightGBM model
    try {
      await this.lightgbmScorer.loadModel();
      console.log('[Ensemble] LightGBM loaded ✅');
    } catch (error) {
      console.warn('[Ensemble] LightGBM not available, using XGBoost only:', error);
    }
    
    console.log('[Ensemble] Initialization complete');
  }

  async predictScore(input: CVInputFeatures): Promise<EnsembleResult> {
    let lightgbmScore: number | null = null;
    let xgboostScore: number | null = null;
    
    // 1. Try LightGBM
    if (this.lightgbmScorer.isModelLoaded()) {
      try {
        lightgbmScore = await this.lightgbmScorer.predictScore(input);
      } catch (error) {
        console.error('[Ensemble] LightGBM prediction failed:', error);
      }
    }
    
    // 2. Try XGBoost
    if (this.isXGBoostLoaded) {
      try {
        xgboostScore = await this.xgboostScorer.predictScore(input);
      } catch (error) {
        console.error('[Ensemble] XGBoost prediction failed:', error);
      }
    }
    
    // 3. Calculate rule-based fallback
    const ruleBasedScore = this.calculateRuleBasedScore(input);
    
    // 4. Calculate final blended score
    let finalScore: number;
    let method: string;
    let weights: { lightgbm: number; xgboost: number; ruleBased: number };
    
    if (lightgbmScore !== null && xgboostScore !== null) {
      // Both models available - use weighted ensemble
      finalScore = (
        lightgbmScore * this.WEIGHTS.lightgbm +
        xgboostScore * this.WEIGHTS.xgboost
      );
      method = 'ensemble_lightgbm_xgboost';
      weights = { ...this.WEIGHTS, ruleBased: 0 };
    } else if (lightgbmScore !== null) {
      // Only LightGBM available
      finalScore = lightgbmScore;
      method = 'lightgbm_only';
      weights = { lightgbm: 1.0, xgboost: 0, ruleBased: 0 };
    } else if (xgboostScore !== null) {
      // Only XGBoost available
      finalScore = xgboostScore;
      method = 'xgboost_only';
      weights = { lightgbm: 0, xgboost: 1.0, ruleBased: 0 };
    } else {
      // Safeguard fallback to rule-based
      finalScore = ruleBasedScore;
      method = 'rule_based_fallback';
      weights = { lightgbm: 0, xgboost: 0, ruleBased: 1.0 };
    }
    
    // Clamp to 0-100 range
    finalScore = Math.max(0, Math.min(100, Math.round(finalScore)));
    
    return {
      finalScore,
      lightgbmScore,
      xgboostScore,
      ruleBasedScore,
      method,
      weights
    };
  }

  private calculateRuleBasedScore(input: CVInputFeatures): number {
    let score = 0;
    
    // Base score for complete submission
    score += 20;
    
    // Skills match
    score += Math.round(input.core_skills_match_ratio * 25); // Max 25
    score += Math.round(input.tools_match_ratio * 15); // Max 15
    
    // Experience match
    if (input.required_years_of_experience > 0) {
      if (input.cv_years_of_experience >= input.required_years_of_experience) {
        score += 20;
      } else if (input.cv_years_of_experience > 0) {
        score += Math.round((input.cv_years_of_experience / input.required_years_of_experience) * 20);
      }
    } else {
      score += 20;
    }
    
    // Education weight
    score += Math.round(Math.min(1.0, input.education_weight) * 10); // Max 10
    
    // Cap at 100
    return Math.min(100, Math.max(0, score));
  }

  getModelStatus(): {
    lightgbm: boolean;
    xgboost: boolean;
  } {
    return {
      lightgbm: this.lightgbmScorer.isModelLoaded(),
      xgboost: this.isXGBoostLoaded
    };
  }
}
