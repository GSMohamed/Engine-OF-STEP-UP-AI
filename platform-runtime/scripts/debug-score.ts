import { extractFeaturesForModel } from '../src/lib/cv-parser/feature-extractor';
import { extractCandidateData } from '../src/lib/cv-parser/nlp-parser';
import { matchSkillsSemantically } from '../src/lib/semantic/skill-matcher';
import fs from 'fs';
import path from 'path';

async function main() {
  const tracks = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src/data/tracks_data.json'), 'utf-8'));
  const daTrack = tracks.find((t: any) => t.track_name === 'Data Analyst') || tracks[21];

  console.log('Target Track:', daTrack.track_name, '(Index:', tracks.indexOf(daTrack) + 1, ')');
  console.log('Core Skills in Track:', daTrack.core_skills);
  console.log('Tools in Track:', daTrack.tools_and_technologies);

  const cvText = `
  Mohamed Shaban
  Data Analyst | Business Intelligence Specialist
  Skills: SQL, Python, Tableau, Power BI, Excel, Pandas, DAX, PostgreSQL, ETL Pipelines, Data Warehousing, Data Modeling
  Experience: 2.5 years as Data Analyst at Nile Tech Solutions.
  Designed 15+ Power BI dashboards, wrote complex SQL queries across 500k+ customer records, analyzed customer churn using Python and Pandas.
  Education: Bachelor of Science in Computer Science, Menoufia University
  `;

  const glossary = daTrack.core_skills.concat(daTrack.tools_and_technologies);
  const candData = extractCandidateData(cvText, glossary);
  console.log('\nExtracted Candidate Skills:', candData.candidateSkills);
  console.log('Extracted Experience:', candData.candidateExp, 'years');

  const semantic = await matchSkillsSemantically(candData.candidateSkills, daTrack.core_skills);
  console.log('Semantic Matched:', semantic.matched);

  const features = extractFeaturesForModel(
    candData.candidateSkills,
    candData.candidateExp,
    daTrack,
    'Junior',
    22,
    semantic.matched
  );

  console.log('\n--- FEATURES EXTRACTED ---');
  console.log(JSON.stringify(features, null, 2));

  // Let's test the live API endpoint directly via fetch
  const fd = new FormData();
  fd.append('raw_text', cvText);
  fd.append('track_id', '0');

  const res = await fetch('http://localhost:3000/api/ml/evaluate-cv', {
    method: 'POST',
    body: fd
  });
  const json = await res.json();
  console.log('\n--- LIVE API EVALUATION RESPONSE ---');
  console.log('Target Track Selected:', json.target_track);
  console.log('Overall Match Score:', json.score);
  console.log('ATS Score:', json.ats_score);
  console.log('Ensemble Details:', JSON.stringify(json.details?.ensemble_details, null, 2));
  console.log('Features Vector Used:', JSON.stringify(json.details?.features_vector_used, null, 2));
}

main().catch(console.error);
