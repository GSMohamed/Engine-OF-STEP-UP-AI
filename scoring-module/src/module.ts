import {
    cloneConfigValue,
    createConfig,
    type DeepPartial,
} from './config';
import { scoreAts } from './engines/ats';
import { scoreJobMatch } from './engines/job-match';
import { scoreSmartScreening } from './engines/smart-screening';
import { scoreJobPostQuality } from './engines/job-post-quality';
import { SmartScreeningModule } from './smart-screening';
import type {
    AIEngineProvider,
    AtsScoreInput,
    JobMatchScoreInput,
    JobPostInput,
    ScoreAllInput,
    ScoreAllResult,
    ScoreModuleConfig,
    ScorePreset,
    ScoreResult,
    SmartScreeningResult,
    SmartScreeningInput,
} from './types';

export class ScoreModule {
    private readonly config: ScoreModuleConfig;

    constructor(
        preset: ScorePreset = 'balanced',
        overrides?: DeepPartial<ScoreModuleConfig>,
    ) {
        this.config = createConfig(preset, overrides);
    }

    getConfig(): ScoreModuleConfig {
        return cloneConfigValue(this.config);
    }

    async scoreAts(input: AtsScoreInput): Promise<ScoreResult> {
        return scoreAts(input, this.config);
    }

    async scoreJobMatch(input: JobMatchScoreInput): Promise<ScoreResult> {
        return scoreJobMatch(input, this.config);
    }

    async scoreJobMatchWithAI(
        input: JobMatchScoreInput,
        aiProvider: AIEngineProvider,
    ): Promise<SmartScreeningResult> {
        const algoResult = await this.scoreJobMatch(input);
        const aiEngine = new SmartScreeningModule(aiProvider);
        return aiEngine.evaluateCandidate(input.candidate, input.job, algoResult);
    }

    async scoreSmartScreening(input: SmartScreeningInput): Promise<ScoreResult> {
        return scoreSmartScreening(input, this.config);
    }

    scoreJobPostQuality(input: JobPostInput): ScoreResult {
        return scoreJobPostQuality(input, this.config);
    }

    async scoreAll(input: ScoreAllInput): Promise<ScoreAllResult> {
        const output: ScoreAllResult = {};

        if (input.ats) {
            output.ats = await this.scoreAts(input.ats);
        }

        if (input.jobMatch) {
            output.jobMatch = await this.scoreJobMatch(input.jobMatch);
        }

        if (input.smartScreening) {
            output.smartScreening = await this.scoreSmartScreening(input.smartScreening);
        }

        if (input.jobPostQuality) {
            output.jobPostQuality = this.scoreJobPostQuality(input.jobPostQuality);
        }

        return output;
    }
}

export function createScoreModule(
    preset: ScorePreset = 'balanced',
    overrides?: DeepPartial<ScoreModuleConfig>,
): ScoreModule {
    return new ScoreModule(preset, overrides);
}
