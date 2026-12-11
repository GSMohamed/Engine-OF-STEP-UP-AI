let ort: any = null;
try {
    ort = require('onnxruntime-node');
} catch (e) {
    // onnxruntime native binary not supported on this host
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

export class CVScorerEngine {
    private session: any = null;
    private inputFeaturesSchema: string[] = [];
    private modelPath: string;
    private schemaPath: string;

    constructor(modelPath: string, schemaPath: string) {
        this.modelPath = modelPath;
        this.schemaPath = schemaPath;
    }

    public async loadModel() {
        try {
            if (!ort) {
                console.warn('ONNX Runtime not available on this platform, skipping ONNX model load.');
                return;
            }
            console.log('Loading ONNX Model...');
            const sessionOptions = {
                intraOpNumThreads: 1,
                interOpNumThreads: 1,
                executionMode: 'sequential' as const,
                graphOptimizationLevel: 'all' as const,
            };
            this.session = await ort.InferenceSession.create(this.modelPath, sessionOptions);
            
            const schemaRaw = fs.readFileSync(this.schemaPath, 'utf-8');
            this.inputFeaturesSchema = JSON.parse(schemaRaw).input_features;
            
            console.log('✅ Model loaded successfully!');
            console.log(`Expected Input Features: ${this.inputFeaturesSchema.length} features.`);
        } catch (error) {
            console.error('Failed to load ONNX model:', error);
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

    public async predictScore(input: CVInputFeatures): Promise<number> {
        if (!this.session) {
            throw new Error('Model is not loaded. Please call loadModel() first.');
        }

        const inputData = this.prepareInputArray(input);
        const float32Data = Float32Array.from(inputData);
        const inputName = this.session.inputNames[0]; 
        const tensor = new ort.Tensor('float32', float32Data, [1, inputData.length]);

        const results = await this.session.run({ [inputName]: tensor });
        
        const outputName = this.session.outputNames[0];
        const scoreTensor = results[outputName];
        
        const score = scoreTensor.data[0] as number;
        return Math.max(0, Math.min(100, score));
    }
}

async function runTest() {
    const modelPath = path.join(__dirname, 'xgboost_cv_scorer.onnx');
    const schemaPath = path.join(__dirname, 'onnx_schema.json');

    const scorer = new CVScorerEngine(modelPath, schemaPath);
    await scorer.loadModel();

    const sampleCV: CVInputFeatures = {
        track_id: 2,
        seniority_level: 'Senior',
        required_years_of_experience: 5,
        cv_years_of_experience: 6,
        experience_gap: 1,
        core_skills_match_ratio: 0.85,
        secondary_skills_match_ratio: 0.60,
        tools_match_ratio: 0.90,
        education_weight: 1.5,
        exaggeration_flag: 0,
        exp_x_track: 12,
        skills_x_track: 1.7,
        tools_x_track: 1.8,
        resume_word_count: 450
    };

    console.log('\nRunning Inference for Sample CV...');
    const startTime = Date.now();
    const matchScore = await scorer.predictScore(sampleCV);
    const endTime = Date.now();

    console.log(`🧠 Predicted Match Score: ${matchScore.toFixed(2)}%`);
    console.log(`⚡ Inference Time: ${endTime - startTime} ms`);
}

if (require.main === module) {
    runTest().catch(console.error);
}
