/**
 * Feature Noise Injector for Tabular ML Models
 * Injects bounded Gaussian noise and generates augmented feature rows for regularized training.
 */

import type { CVInputFeatures } from '../scoring/lightgbm-scorer';

export function injectFeatureNoise(
  features: number[],
  noiseLevel: number = 0.05
): number[] {
  return features.map(feature => {
    if (Math.random() < noiseLevel) {
      const noise = (Math.random() - 0.5) * 0.1; // ±5% noise
      return Math.max(0, Math.min(1, feature + noise));
    }
    return feature;
  });
}

export function generateAugmentedFeatures(
  originalFeatures: CVInputFeatures,
  augmentations: number = 3
): CVInputFeatures[] {
  const augmented: CVInputFeatures[] = [{ ...originalFeatures }];

  for (let i = 0; i < augmentations; i++) {
    const noisy: CVInputFeatures = { ...originalFeatures };

    // Skills perturbation
    const skillsNoise = (Math.random() - 0.5) * 0.08;
    noisy.core_skills_match_ratio = Math.max(0, Math.min(1, 
      originalFeatures.core_skills_match_ratio + skillsNoise
    ));

    // Experience perturbation
    const expNoise = (Math.random() - 0.5) * 0.4;
    noisy.cv_years_of_experience = Math.max(0, 
      Math.round((originalFeatures.cv_years_of_experience + expNoise) * 10) / 10
    );

    // Derived updates
    noisy.experience_gap = noisy.cv_years_of_experience - noisy.required_years_of_experience;
    noisy.exp_x_track = noisy.cv_years_of_experience * noisy.track_id;

    augmented.push(noisy);
  }

  return augmented;
}
