# MatchHire Scoring Module

Standalone TypeScript scoring module (pure logic, no UI, no API dependency) for:

1. ATS Score (0-100)
2. Job Match Score (0-100)
3. Smart Screening Final Score (0-100)
4. Job Post Quality Score (0-100)

This module is intentionally isolated from the web app so you can test and evolve it outside the platform first.

## Highlights

- Pure scoring logic only (no database, no network calls)
- Explainable scores (breakdown + reasons + warnings + recommendations)
- Role normalization + skill aliasing + transferable-skill matching
- Confidence estimation + calibration presets:
  - `strict`
  - `balanced`
  - `growth`

## Folder Structure

```txt
module/
  src/
    dataset-calibration.ts
    config.ts
    module.ts
    types.ts
    engines/
      ats.ts
      job-match.ts
      smart-screening.ts
      job-post-quality.ts
    utils/
      math.ts
      text.ts
      knowledge-base.ts
      matching.ts
  examples/
    sample-input.json
    sample-calibration-input.json
    run-example.ts
    run-calibration-example.ts
  package.json
  tsconfig.json
```

## Install and Run (inside `module`)

```bash
npm install
npm run typecheck
npm run build
npm run demo
npm run calibrate:demo
```

## Basic Usage

```js
const { createScoreModule } = require('./dist/src/index.js');

const scorer = createScoreModule('balanced');
```

Or TypeScript/ES import:

```ts
import { createScoreModule } from './dist/src/index.js';

const scorer = createScoreModule('balanced');

const atsResult = scorer.scoreAts({
  cvText: '...',
  sectionPresence: {
    contactInfo: true,
    professionalSummary: true,
    skills: true,
    workExperience: true,
    education: true,
    certificationsOrProjects: true
  },
  jobKeywords: ['SQL', 'Power BI', 'Data Visualization'],
  cvSkills: ['SQL', 'Power BI', 'Python'],
  achievements: ['Reduced reporting time by 35%']
});

console.log(atsResult.score, atsResult.components, atsResult.recommendations);
```

## Dataset Calibration

Use historical outcomes (hired/interview/rejected...) to tune thresholds and weights:

```ts
import { createScoreModule, calibrateDataset } from './dist/src/index.js';

const scorer = createScoreModule('growth');
const report = calibrateDataset(
  [
    { smartScore: 88, jobMatchScore: 85, atsScore: 84, outcome: 'hired' },
    { smartScore: 61, jobMatchScore: 58, atsScore: 62, outcome: 'rejected' }
  ],
  scorer.getConfig()
);

console.log(report.recommendation.acceptThreshold, report.recommendation.reviewThreshold);
console.log(report.configOverrides);
```

## Presets

- `strict`: tighter scoring and higher penalty for weak confidence.
- `balanced`: default.
- `growth`: more opportunity-sensitive calibration (better for borderline transferable profiles).

## Notes

- "Higher results" here means better *quality* and fair uplift through better matching logic and calibration, not fake score inflation.
- You can tune all weights and aliases in `src/config.ts`.
