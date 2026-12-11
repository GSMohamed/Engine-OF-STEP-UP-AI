import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '..', '.env.local') });

const NVIDIA_API_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
const NVIDIA_API_KEY = process.env.NVIDIA_API_KEY || '';

if (!NVIDIA_API_KEY) {
    console.error('❌ NVIDIA_API_KEY not found in .env.local');
    process.exit(1);
}

const OUTPUT_FILE = path.resolve(__dirname, '..', 'datasets', 'training', 'Comprehensive_Training_Data.csv');

function escapeCSV(text: string): string {
    return `"${text.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').replace(/"/g, '""').trim()}"`;
}

async function callNvidia(prompt: string): Promise<string> {
    for (let i = 0; i < 3; i++) {
        try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 60000);

            const response = await fetch(NVIDIA_API_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${NVIDIA_API_KEY}`,
                },
                body: JSON.stringify({
                    model: 'meta/llama-4-maverick-17b-128e-instruct',
                    messages: [
                        { role: 'system', content: 'You are a CV/resume generator. Generate a highly realistic academic/research English CV. Output ONLY the resume text as a continuous paragraph without line breaks, formatting, or markdown.' },
                        { role: 'user', content: prompt }
                    ],
                    temperature: 0.8,
                    max_tokens: 1000,
                }),
                signal: controller.signal,
            });

            clearTimeout(timer);

            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json() as any;
            return data?.choices?.[0]?.message?.content?.trim() || '';
        } catch (e) {
            console.warn(`Attempt ${i+1} failed...`);
            await new Promise(r => setTimeout(r, 2000));
        }
    }
    return '';
}

async function main() {
    console.log('Generating 15 Academic CVs...');
    let lines = fs.existsSync(OUTPUT_FILE) ? fs.readFileSync(OUTPUT_FILE, 'utf-8').split('\n').filter(Boolean) : ['Category,Text'];
    
    const academicTitles = ['University Professor', 'Postdoctoral Researcher', 'PhD Candidate', 'Lecturer', 'Research Scientist'];
    const fields = ['Computational Mathematics', 'Physics', 'Data Science', 'Linguistics', 'Biology'];
    
    let success = 0;
    for (let i = 0; i < 15; i++) {
        const title = academicTitles[i % academicTitles.length];
        const field = fields[i % fields.length];
        const prompt = `Generate an academic CV for a ${title} in ${field}. Include sections for publications, thesis, teaching experience, university name, and research grants. Ensure it mentions academic and research keywords. Word count: 250-350. Output as a SINGLE RAW PARAGRAPH.`;
        
        process.stdout.write(`Generating CV ${i+1}/15 (${title})... `);
        const text = await callNvidia(prompt);
        if (text && text.length > 100) {
            lines.push(`Education,${escapeCSV(text)}`);
            success++;
            console.log('✅');
        } else {
            console.log('❌ Failed');
        }
    }

    fs.writeFileSync(OUTPUT_FILE, lines.join('\n'), 'utf-8');
    console.log(`\n🎉 Done! Generated ${success} Academic CVs. Next: run trainer script.`);
}

main().catch(console.error);
