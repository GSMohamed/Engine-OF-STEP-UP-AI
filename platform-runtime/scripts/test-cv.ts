import { parsePDF } from '../src/lib/pdf-parser';
import { analyzeCvContent } from '../src/lib/cv-analysis-service';
import * as fs from 'fs';

async function run() {
    const filePath = 'docs/project/Mahmoud A. Eissa - Associate Professor - CV - Revised Academic short.pdf';
    console.log(`Reading file: ${filePath}`);
    const dataBuffer = fs.readFileSync(filePath);
    
    console.log('Extracting text...');
    const text = await parsePDF(dataBuffer);

    console.log(`Extracted Text (${text.length} chars)`);

    console.log(`\n--- Scoring CV ---`);
    const analysis = await analyzeCvContent({
        cvText: text,
        jobDescription: 'Seeking Associate Professor position in academic research',
        fileName: 'Mahmoud A. Eissa - CV.pdf'
    });

    console.log("\n--- OVERALL SCORES ---");
    console.log("Final Score:", analysis.score);
    console.log("ATS Score:", analysis.ats_score);
    console.log("LLM Used:", analysis.llm.used);

    console.log("\n--- OVERVIEW CARDS ---");
    analysis.overviewCards?.forEach((c: any) => {
        console.log(`${(c.title || c.label || '').padEnd(25)} : ${c.score}`);
    });

    console.log("\n--- ATS COMPONENTS ---");
    (analysis.scoring.ats as any).components?.forEach((c: any) => {
        console.log(`${c.label.padEnd(25)} : ${c.score}`);
    });
}

run().catch(console.error);
