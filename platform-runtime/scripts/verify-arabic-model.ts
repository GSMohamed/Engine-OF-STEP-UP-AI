import { readFileSync, existsSync } from 'fs';
import { join, resolve } from 'path';
import * as dotenv from 'dotenv';
import { parsePDF } from '../src/lib/pdf-parser';
import { analyzeCvContent } from '../src/lib/cv-analysis-service';

// Load environment variables for NVIDIA API access
dotenv.config({ path: resolve(process.cwd(), '.env.local') });

async function main() {
    const cvPath = join(process.cwd(), 'Mohamed_Shaban_Data_Analyst_CV.pdf');
    if (!existsSync(cvPath)) {
        console.error(`❌ Error: CV file not found at ${cvPath}`);
        process.exit(1);
    }
    console.log(`[Test] Reading Arabic CV from: ${cvPath}`);
    
    const buffer = readFileSync(cvPath);
    
    // 1. Test Layer 1: Extraction
    console.log('\n--- Layer 1: Structural Extraction Test ---');
    const rawText = await parsePDF(buffer);
    console.log('Extracted Text Preview (First 500 chars):');
    console.log(rawText.substring(0, 500));
    
    if (rawText.includes('الخبرات') || rawText.includes('تاربلخلا')) {
        console.log('✅ Section Detection Signal Found (Arabic/Reversed)');
    }

    // 2. Test Layer 5: Semantic Evaluation with NVIDIA
    console.log('\n--- Layer 5: AI Reasoning & Translation Test ---');
    
    const jobDescription = `
    نبحث عن محلل بيانات (Data Analyst) للعمل في فريقنا.
    المتطلبات:
    1. خبرة لا تقل عن سنتين في تحليل البيانات باستخدام Python و SQL.
    2. القدرة على بناء لوحات تحكم (Dashboards) باستخدام Power BI أو Tableau.
    3. مهارات تواصل ممتازة باللغة العربية والإنجليزية.
    `;

    const result = await analyzeCvContent({
        cvText: rawText,
        jobDescription: jobDescription,
        fileName: 'Mohamed_Shaban_Data_Analyst_CV.pdf',
        mode: 'full'
    });

    console.log('\n=== ANALYSIS RESULTS ===');
    console.log(`Final Score: ${result.score}%`);
    console.log(`ATS Score: ${result.ats_score}%`);
    console.log(`Recommendation: ${result.recommendation}`);
    console.log('\nAI Summary (Should be in English):');
    console.log(result.llm.summary || result.analysis);
    
    console.log('\nStrong Points:');
    console.log(result.strongPoints.join(', '));
    
    console.log('\nMissing Skills:');
    console.log(result.missingSkills.join(', '));

    console.log('\nDebug Info:');
    console.log(`LLM Used: ${result.llm.used}`);
    console.log(`LLM Provider: ${result.llm.provider}`);
}

main().catch(console.error);
