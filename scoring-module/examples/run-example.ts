import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createScoreModule, type ScoreAllInput } from '../src/index.js';

function loadInput(): ScoreAllInput {
    const filePath = resolve(process.cwd(), 'examples', 'sample-input.json');
    const raw = readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as ScoreAllInput;
}

function main(): void {
    const input = loadInput();
    const module = createScoreModule('growth');
    const result = module.scoreAll(input);
    console.log(JSON.stringify(result, null, 2));
}

main();
