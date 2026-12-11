import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { calibrateDataset, createScoreModule, type CalibrationSample } from '../src/index.js';

type CalibrationInputFile = {
    samples?: CalibrationSample[];
};

function loadSamples(): CalibrationSample[] {
    const filePath = resolve(process.cwd(), 'examples', 'sample-calibration-input.json');
    const raw = readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as CalibrationInputFile;
    return Array.isArray(parsed.samples) ? parsed.samples : [];
}

function main(): void {
    const samples = loadSamples();
    const scorer = createScoreModule('growth');
    const report = calibrateDataset(samples, scorer.getConfig(), {
        acceptThresholdRange: [72, 92],
        reviewThresholdRange: [45, 74],
    });

    console.log(JSON.stringify(report, null, 2));
}

main();
