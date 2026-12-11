/**
 * LightGBM Scorer - Uses LightGBM model in ONNX format
 * Fast, accurate gradient boosting inference via ONNX Runtime
 */

let ort: any = null;
try {
  ort = require('onnxruntime-node');
} catch (e) {
  // onnxruntime native binary not supported or missing MSVC runtime on this host
}
import * as fs from 'fs';
import * as path from 'path';

export interface CVInputFeatures {
  track_id: number;
  seniority_level: 'Junior' | 'Mid' | 'Senior' | 'Lead';
  required_years_of_experience: number;
  cv_years_of_experience: number;
  experience_gap: number;
  core_skills_match_ratio: number;
  secondary_skills_match_ratio: number;
  tools_match_ratio: number;
  education_weight: number;
  exaggeration_flag: number;
  exp_x_track: number;
  skills_x_track: number;
  tools_x_track: number;
  resume_word_count: number;
}

export class LightGBMScorer {
  private session: ort.InferenceSession | null = null;
  private inputFeaturesSchema: string[] = [];
  private modelPath: string;
  private schemaPath: string;
  private isLoaded: boolean = false;

  constructor(modelPath?: string, schemaPath?: string) {
    this.modelPath = modelPath || path.join(
      process.cwd(),
      'training/cv-analyzer-engine-v2/lightgbm_cv_scorer.onnx'
    );
    this.schemaPath = schemaPath || path.join(
      process.cwd(),
      'training/cv-analyzer-engine-v2/onnx_schema.json'
    );
  }

  async loadModel(): Promise<void> {
    if (this.isLoaded && this.session) return;
    
    try {
      console.log('[LightGBM] Loading model from:', this.modelPath);
      
      if (!ort) {
        console.warn(`[LightGBM] ONNX runtime binary is not available on this platform, falling back to alternative models`);
        this.isLoaded = false;
        return;
      }

      // Check if model exists
      if (!fs.existsSync(this.modelPath)) {
        console.warn(`[LightGBM] Model not found at ${this.modelPath}, falling back to alternative models`);
        this.isLoaded = false;
        return;
      }
      
      const sessionOptions = {
        intraOpNumThreads: 1,
        interOpNumThreads: 1,
        executionMode: 'sequential' as const,
        graphOptimizationLevel: 'all' as const,
      };
      this.session = await ort.InferenceSession.create(this.modelPath, sessionOptions);
      
      // Load schema
      if (fs.existsSync(this.schemaPath)) {
        const schemaRaw = fs.readFileSync(this.schemaPath, 'utf-8');
        this.inputFeaturesSchema = JSON.parse(schemaRaw).input_features;
      }
      
      this.isLoaded = true;
      console.log('[LightGBM] Model loaded successfully! Features schema:', this.inputFeaturesSchema.length);
    } catch (error) {
      this.isLoaded = false;
      console.error('[LightGBM] Failed to load model:', error);
      throw error;
    }
  }

  private mapSeniority(level: string): number {
    const map: { [key: string]: number } = {
      'Junior': 1,
      'Mid': 2,
      'Senior': 3,
      'Lead': 4
    };
    return map[level] || 1;
  }

  private prepareInputArray(input: CVInputFeatures): number[] {
    const dataArray: number[] = [];
    
    if (!this.inputFeaturesSchema || this.inputFeaturesSchema.length === 0) {
      // Default fallback schema if json not loaded
      return [
        this.mapSeniority(input.seniority_level),
        input.required_years_of_experience,
        input.cv_years_of_experience,
        input.experience_gap,
        input.core_skills_match_ratio,
        input.secondary_skills_match_ratio,
        input.tools_match_ratio,
        input.education_weight,
        input.exaggeration_flag,
        input.exp_x_track,
        input.skills_x_track,
        input.tools_x_track,
        input.resume_word_count
      ];
    }
    
    for (const feature of this.inputFeaturesSchema) {
      if (feature.startsWith('track_id_')) {
        const trackIdNum = parseInt(feature.split('_')[2]);
        dataArray.push(input.track_id === trackIdNum ? 1.0 : 0.0);
      } else if (feature === 'seniority_level') {
        dataArray.push(this.mapSeniority(input.seniority_level));
      } else {
        if (input[feature as keyof CVInputFeatures] !== undefined) {
          dataArray.push(Number(input[feature as keyof CVInputFeatures]));
        } else {
          dataArray.push(0.0);
        }
      }
    }
    return dataArray;
  }

  async predictScore(input: CVInputFeatures): Promise<number> {
    if (!this.isLoaded || !this.session) {
      await this.loadModel();
      if (!this.session) {
        throw new Error('LightGBM model not loaded');
      }
    }

    const inputData = this.prepareInputArray(input);
    const float32Data = Float32Array.from(inputData);
    const inputName = this.session.inputNames[0];
    const tensor = new ort.Tensor('float32', float32Data, [1, inputData.length]);

    const results = await this.session.run({ [inputName]: tensor });
    
    const outputName = this.session.outputNames[0];
    const scoreTensor = results[outputName];
    
    const score = Number(scoreTensor.data[0]);
    return Math.max(0, Math.min(100, score));
  }

  isModelLoaded(): boolean {
    return this.isLoaded && this.session !== null;
  }
}
