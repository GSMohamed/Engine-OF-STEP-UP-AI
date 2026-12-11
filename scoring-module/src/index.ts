export * from './types';
export * from './config';
export * from './module';
export * from './dataset-calibration';
export * from './engines/ats';
export * from './engines/job-match';
export * from './engines/smart-screening';
export * from './engines/job-post-quality';
export * from './smart-screening';

import type {
    AIEngineProvider,
    JobMatchScoreInput,
    ScoreModuleConfig,
} from './types';
import type { DeepPartial } from './config';
import { createScoreModule } from './module';
import { SmartScreeningModule } from './smart-screening';

export class ResumeScoringEngine {
    private readonly scorer: ReturnType<typeof createScoreModule>;

    constructor(
        private readonly preset: 'strict' | 'balanced' | 'growth' = 'balanced',
        private readonly overrides?: DeepPartial<ScoreModuleConfig>,
    ) {
        this.scorer = createScoreModule(this.preset, this.overrides);
    }

    // Fast path: deterministic algorithmic scoring.
    async evaluateJobMatch(input: JobMatchScoreInput) {
        return this.scorer.scoreJobMatch(input);
    }

    // Smart path: blends algorithmic score with AI evidence analysis.
    async evaluateWithAI(input: JobMatchScoreInput, aiProvider: AIEngineProvider) {
        const algoResult = await this.evaluateJobMatch(input);
        const aiEngine = new SmartScreeningModule(aiProvider);
        return aiEngine.evaluateCandidate(input.candidate, input.job, algoResult);
    }
}
