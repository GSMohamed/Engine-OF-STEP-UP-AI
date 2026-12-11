/**
 * ──────────────────────────────────────────────────────────────────────
 *  Pull Real Job Data from RapidAPI (LinkedIn Jobs) for MENA Region
 *  Downloads job listings for Egypt, Saudi Arabia, UAE and saves as CSV
 * ──────────────────────────────────────────────────────────────────────
 *
 *  Usage:
 *    npx tsx scripts/pull-mena-jobs-rapidapi.ts
 *
 *  Environment:
 *    RAPIDAPI_KEY  — required (from .env.local)
 * ──────────────────────────────────────────────────────────────────────
 */

import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '..', '.env.local') });

const RAPIDAPI_KEY = process.env.RAPIDAPI_KEY || '';
if (!RAPIDAPI_KEY) {
    console.error('❌ RAPIDAPI_KEY not found in .env.local');
    process.exit(1);
}

// ── Output ──
const OUTPUT_DIR = path.resolve(__dirname, '..', 'datasets', 'training');
const OUTPUT_FILE = path.join(OUTPUT_DIR, 'MENA_RapidAPI_Jobs.csv');

// ── Category Mapping (map job titles → our ML categories) ──
const TITLE_TO_CATEGORY: Array<{ pattern: RegExp; category: string }> = [
    { pattern: /software|developer|programmer|full.?stack|front.?end|back.?end|react|angular|vue|node|java(?!script)|\.net|mobile.?dev|ios.?dev|android.?dev|flutter/i, category: 'IT_Software_Developer' },
    { pattern: /devops|sre|infrastructure|cloud|system.?admin|network|sysadmin|platform.?engineer/i, category: 'IT_DevOps_Infrastructure' },
    { pattern: /data.?scien|data.?analy|machine.?learn|ai.?engineer|ml.?engineer|deep.?learn|nlp|data.?engineer|bi.?analyst|business.?intelligence/i, category: 'Data_AI' },
    { pattern: /account|financ|audit|tax|treasury|bookkeep|cpa|payroll/i, category: 'Finance_Accounting' },
    { pattern: /project.?manage|business.?develop|operation|hr|human.?resource|recruit|talent|office.?manage|admin.?manage|coo|ceo|director/i, category: 'Business_Management' },
    { pattern: /civil|mechanical|electrical|chemical|petroleum|architect|structural|construction/i, category: 'Engineering_Technical' },
    { pattern: /marketing|sales|seo|digital.?market|social.?media|content|brand|advertis|ecommerce|growth/i, category: 'Sales_Marketing' },
    { pattern: /design|graphic|ui.?ux|creative|art.?direct|motion|video|animat|illustrat/i, category: 'Creative_Design' },
    { pattern: /lawyer|legal|compliance|attorney|advocate/i, category: 'Legal' },
    { pattern: /teacher|professor|lecturer|educat|trainer|academ|instruct|tutor/i, category: 'Education' },
    { pattern: /doctor|nurs|pharmac|medical|health|clinic|dental|physiotherap|fitness/i, category: 'Healthcare_Fitness' },
    { pattern: /it.?support|help.?desk|tech.?support|qa|test|quality.?assur/i, category: 'IT_General' },
];

function classifyTitle(title: string): string {
    for (const { pattern, category } of TITLE_TO_CATEGORY) {
        if (pattern.test(title)) return category;
    }
    return 'Business_Management'; // fallback
}

// ── Search Queries ──
interface SearchConfig {
    query: string;
    location: string;
    country: string;
}

const SEARCHES: SearchConfig[] = [
    // 🇪🇬 Egypt (most queries)
    { query: 'Software Engineer', location: 'Cairo, Egypt', country: 'Egypt' },
    { query: 'Data Analyst', location: 'Cairo, Egypt', country: 'Egypt' },
    { query: 'Accountant', location: 'Cairo, Egypt', country: 'Egypt' },
    { query: 'Graphic Designer', location: 'Cairo, Egypt', country: 'Egypt' },
    { query: 'Digital Marketing', location: 'Cairo, Egypt', country: 'Egypt' },
    { query: 'Project Manager', location: 'Cairo, Egypt', country: 'Egypt' },
    { query: 'HR Specialist', location: 'Cairo, Egypt', country: 'Egypt' },
    { query: 'Civil Engineer', location: 'Cairo, Egypt', country: 'Egypt' },
    { query: 'Sales Representative', location: 'Cairo, Egypt', country: 'Egypt' },
    { query: 'Teacher', location: 'Cairo, Egypt', country: 'Egypt' },
    { query: 'Pharmacist', location: 'Cairo, Egypt', country: 'Egypt' },
    { query: 'DevOps Engineer', location: 'Cairo, Egypt', country: 'Egypt' },
    { query: 'Full Stack Developer', location: 'Alexandria, Egypt', country: 'Egypt' },
    { query: 'Data Scientist', location: 'Giza, Egypt', country: 'Egypt' },

    // 🇸🇦 Saudi Arabia
    { query: 'Software Engineer', location: 'Riyadh, Saudi Arabia', country: 'Saudi Arabia' },
    { query: 'IT Specialist', location: 'Riyadh, Saudi Arabia', country: 'Saudi Arabia' },
    { query: 'Accountant', location: 'Jeddah, Saudi Arabia', country: 'Saudi Arabia' },
    { query: 'Project Manager', location: 'Riyadh, Saudi Arabia', country: 'Saudi Arabia' },
    { query: 'Mechanical Engineer', location: 'Dammam, Saudi Arabia', country: 'Saudi Arabia' },
    { query: 'Marketing Manager', location: 'Riyadh, Saudi Arabia', country: 'Saudi Arabia' },

    // 🇦🇪 UAE
    { query: 'Software Developer', location: 'Dubai, UAE', country: 'UAE' },
    { query: 'Business Development', location: 'Dubai, UAE', country: 'UAE' },
    { query: 'Finance Analyst', location: 'Abu Dhabi, UAE', country: 'UAE' },
    { query: 'Marketing Manager', location: 'Dubai, UAE', country: 'UAE' },
    { query: 'HR Manager', location: 'Dubai, UAE', country: 'UAE' },

    // 🇯🇴 Jordan
    { query: 'Web Developer', location: 'Amman, Jordan', country: 'Jordan' },
    { query: 'Mobile Developer', location: 'Amman, Jordan', country: 'Jordan' },

    // 🇱🇧 Lebanon
    { query: 'Designer', location: 'Beirut, Lebanon', country: 'Lebanon' },
    { query: 'Digital Marketing', location: 'Beirut, Lebanon', country: 'Lebanon' },
];

// ── API Helpers ──
function sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function escapeCSV(text: string): string {
    const clean = text
        .replace(/[\r\n]+/g, ' ')
        .replace(/\s+/g, ' ')
        .replace(/"/g, '""')
        .trim();
    return `"${clean}"`;
}

// ── LinkedIn Jobs API via RapidAPI ──
async function searchLinkedInJobs(query: string, location: string): Promise<any[]> {
    const url = `https://linkedin-jobs-search.p.rapidapi.com/`;

    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-rapidapi-key': RAPIDAPI_KEY,
                'x-rapidapi-host': 'linkedin-jobs-search.p.rapidapi.com',
            },
            body: JSON.stringify({
                search_terms: query,
                location: location,
                page: '1',
                fetch_full_text: 'yes',
            }),
        });

        if (!response.ok) {
            const errText = await response.text().catch(() => '');
            // Try fallback API if main one fails
            if (response.status === 403 || response.status === 401) {
                return await searchLinkedInJobsFallback(query, location);
            }
            throw new Error(`HTTP ${response.status}: ${errText.slice(0, 200)}`);
        }

        const data = await response.json() as any[];
        return Array.isArray(data) ? data : [];
    } catch (err: any) {
        console.warn(`      ⚠️ Primary API failed: ${err.message}`);
        return await searchLinkedInJobsFallback(query, location);
    }
}

// ── Fallback: JSearch API (Indeed/LinkedIn/Glassdoor) ──
async function searchLinkedInJobsFallback(query: string, location: string): Promise<any[]> {
    const url = `https://jsearch.p.rapidapi.com/search?query=${encodeURIComponent(query + ' in ' + location)}&page=1&num_pages=1`;

    try {
        const response = await fetch(url, {
            method: 'GET',
            headers: {
                'x-rapidapi-key': RAPIDAPI_KEY,
                'x-rapidapi-host': 'jsearch.p.rapidapi.com',
            },
        });

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json() as any;
        const jobs = data?.data || [];
        // Normalize to common format
        return jobs.map((j: any) => ({
            job_title: j.job_title || '',
            company_name: j.employer_name || '',
            job_location: j.job_city ? `${j.job_city}, ${j.job_country}` : location,
            job_description: j.job_description || '',
            job_skills: '',
        }));
    } catch (err: any) {
        console.warn(`      ⚠️ Fallback API also failed: ${err.message}`);
        return [];
    }
}

// ── Build training text from job data ──
function jobToTrainingText(job: any, country: string): string {
    const title = job.job_title || job.title || '';
    const company = job.company_name || job.company || '';
    const location = job.job_location || job.location || country;
    const description = job.job_description || job.description || '';
    const skills = job.job_skills || '';

    if (!title && !description) return '';

    const parts = [
        title,
        company,
        location,
        description,
        skills,
    ].filter(Boolean);

    const text = parts.join(' ').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
    return text.length > 50 ? text : '';
}

// ── Main ──
async function main() {
    console.log('══════════════════════════════════════════════════════════');
    console.log('  🌐 MENA Real Job Data Downloader (RapidAPI)');
    console.log('══════════════════════════════════════════════════════════\n');

    if (!fs.existsSync(OUTPUT_DIR)) {
        fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    }

    const csvLines: string[] = ['Category,Text'];
    let totalJobs = 0;
    let totalFailed = 0;

    for (let i = 0; i < SEARCHES.length; i++) {
        const search = SEARCHES[i];
        const progress = `[${i + 1}/${SEARCHES.length}]`;

        process.stdout.write(`${progress} "${search.query}" in ${search.location}... `);

        try {
            const jobs = await searchLinkedInJobs(search.query, search.location);

            let added = 0;
            for (const job of jobs) {
                const text = jobToTrainingText(job, search.country);
                if (text) {
                    const title = job.job_title || job.title || search.query;
                    const category = classifyTitle(title);
                    csvLines.push(`${category},${escapeCSV(text)}`);
                    added++;
                }
            }

            totalJobs += added;
            console.log(`✅ ${added} jobs`);
        } catch (err: any) {
            totalFailed++;
            console.log(`❌ ${err.message}`);
        }

        // Rate limit: 1 request per 2 seconds
        if (i < SEARCHES.length - 1) {
            await sleep(2000);
        }

        // Save progress every 5 searches
        if ((i + 1) % 5 === 0 || i === SEARCHES.length - 1) {
            fs.writeFileSync(OUTPUT_FILE, csvLines.join('\n'), 'utf-8');
            console.log(`   💾 Saved progress (${totalJobs} total jobs)\n`);
        }
    }

    // Final save
    fs.writeFileSync(OUTPUT_FILE, csvLines.join('\n'), 'utf-8');

    console.log('\n══════════════════════════════════════════════════════════');
    console.log('  📊 Download Complete!');
    console.log('══════════════════════════════════════════════════════════');
    console.log(`  ✅ Total jobs downloaded: ${totalJobs}`);
    console.log(`  ❌ Failed searches:       ${totalFailed}`);
    console.log(`  📁 Output: ${OUTPUT_FILE}`);
    if (fs.existsSync(OUTPUT_FILE)) {
        console.log(`  📏 File size: ${(fs.statSync(OUTPUT_FILE).size / 1024).toFixed(1)} KB`);
    }
    console.log('══════════════════════════════════════════════════════════\n');
}

main().catch(err => {
    console.error('💥 Fatal error:', err);
    process.exit(1);
});
