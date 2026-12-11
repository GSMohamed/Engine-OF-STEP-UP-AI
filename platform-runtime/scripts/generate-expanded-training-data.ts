/**
 * ──────────────────────────────────────────────────────────────────────
 *  Expanded Training Data Generator v2
 *  - Generates MORE data for 6 weak categories
 *  - Adds 5 NEW popular MENA job categories
 *  - English-only CVs (matching user request)
 *  - Uses NVIDIA API (Llama 4 Maverick)
 * ──────────────────────────────────────────────────────────────────────
 *
 *  Usage:
 *    npx tsx scripts/generate-expanded-training-data.ts
 * ──────────────────────────────────────────────────────────────────────
 */

import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '..', '.env.local') });

const NVIDIA_API_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
const NVIDIA_API_KEY = process.env.NVIDIA_API_KEY || '';
const NVIDIA_API_KEY_2 = process.env.NVIDIA_API_KEY_2 || '';

if (!NVIDIA_API_KEY) {
    console.error('❌ NVIDIA_API_KEY not found in .env.local');
    process.exit(1);
}

const OUTPUT_DIR = path.resolve(__dirname, '..', 'datasets', 'training');
const OUTPUT_FILE = path.join(OUTPUT_DIR, 'Expanded_Training_Data.csv');

// ── Job Templates ──
interface JobTemplate {
    category: string;
    titles: string[];
    skills: string[];
    education: string[];
    countries: string[];
    perCountry: Record<string, number>; // How many to generate per country
}

const JOBS: JobTemplate[] = [
    // ═══════════════════════════════════════════════════════
    //  ⚠️ WEAK EXISTING CATEGORIES (need more data)
    // ═══════════════════════════════════════════════════════
    {
        category: 'Creative_Design',
        titles: ['Graphic Designer', 'UI/UX Designer', 'Motion Graphics Designer', 'Art Director', 'Web Designer', 'Brand Designer', 'Visual Designer', 'Product Designer', 'Video Editor', 'Creative Director'],
        skills: ['Photoshop', 'Illustrator', 'Figma', 'After Effects', 'Premiere Pro', 'InDesign', 'Adobe XD', 'Sketch', 'Canva', 'Cinema 4D', 'Blender', 'UI Design', 'UX Research', 'Wireframing', 'Prototyping', 'Typography', 'Branding', 'Design Systems', 'Color Theory', 'Print Design'],
        education: ['Bachelor of Fine Arts', 'Bachelor Graphic Design', 'Diploma in Visual Communication', 'Bachelor Applied Arts'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Lebanon', 'Jordan'],
        perCountry: { 'Egypt': 10, 'Saudi Arabia': 5, 'UAE': 5, 'Lebanon': 3, 'Jordan': 2 },
    },
    {
        category: 'Business_Management',
        titles: ['Project Manager', 'Business Development Manager', 'Operations Manager', 'HR Manager', 'HR Specialist', 'Recruiter', 'Management Consultant', 'Office Manager', 'Chief of Staff', 'Program Manager', 'Talent Acquisition Specialist', 'Change Manager'],
        skills: ['Project Management', 'PMP', 'Agile', 'Scrum', 'Leadership', 'Strategic Planning', 'Stakeholder Management', 'Budgeting', 'KPIs', 'Change Management', 'MS Project', 'Jira', 'Risk Management', 'Negotiation', 'Team Management', 'SAP HR', 'Workday', 'OKRs'],
        education: ['MBA', 'Bachelor Business Administration', 'Master of Management', 'PMP Certified', 'SHRM Certified'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan'],
        perCountry: { 'Egypt': 10, 'Saudi Arabia': 6, 'UAE': 6, 'Jordan': 3 },
    },
    {
        category: 'IT_General',
        titles: ['IT Support Specialist', 'Help Desk Technician', 'QA Tester', 'Technical Support Engineer', 'Desktop Support Engineer', 'IT Coordinator', 'Quality Assurance Engineer', 'Manual Tester', 'IT Helpdesk Manager', 'Network Support Technician'],
        skills: ['Windows', 'Linux', 'Networking', 'Troubleshooting', 'Active Directory', 'Office 365', 'ITIL', 'Remote Support', 'Hardware Repair', 'Ticketing System', 'CompTIA', 'Manual Testing', 'Selenium', 'Bug Tracking', 'JIRA', 'ServiceNow', 'VPN', 'TCP/IP', 'SharePoint'],
        education: ['Bachelor Information Technology', 'Diploma in Computer Science', 'CompTIA A+', 'ITIL Foundation', 'Bachelor Information Systems'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan'],
        perCountry: { 'Egypt': 10, 'Saudi Arabia': 6, 'UAE': 6, 'Jordan': 3 },
    },
    {
        category: 'Food_Beverage',
        titles: ['Executive Chef', 'Sous Chef', 'Restaurant Manager', 'F&B Supervisor', 'Hotel General Manager', 'Catering Manager', 'Pastry Chef', 'Kitchen Manager', 'Head Barista', 'Hospitality Manager', 'Banquet Manager'],
        skills: ['Menu Planning', 'Food Safety', 'HACCP', 'Kitchen Management', 'Inventory Control', 'Customer Service', 'Cost Control', 'Hygiene Standards', 'Team Leadership', 'POS Systems', 'Wine Knowledge', 'Event Planning', 'Food Costing', 'Quality Control'],
        education: ['Diploma in Culinary Arts', 'Bachelor Hotel Management', 'Certificate in Food Safety', 'Diploma in Hospitality Management'],
        countries: ['Egypt', 'UAE', 'Saudi Arabia', 'Lebanon', 'Jordan'],
        perCountry: { 'Egypt': 8, 'UAE': 6, 'Saudi Arabia': 5, 'Lebanon': 3, 'Jordan': 3 },
    },
    {
        category: 'Legal',
        titles: ['Lawyer', 'Legal Advisor', 'Corporate Counsel', 'Compliance Officer', 'Legal Researcher', 'Contract Specialist', 'Paralegal', 'Arbitrator', 'Legal Consultant', 'IP Lawyer'],
        skills: ['Legal Research', 'Contract Drafting', 'Litigation', 'Compliance', 'Corporate Law', 'Labor Law', 'Arbitration', 'Legal Writing', 'Due Diligence', 'Intellectual Property', 'Commercial Law', 'Real Estate Law', 'Tax Law', 'Family Law', 'Criminal Law'],
        education: ['Bachelor of Law (LLB)', 'Master of Laws (LLM)', 'Bar Admission', 'Diploma in International Law'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Lebanon'],
        perCountry: { 'Egypt': 10, 'Saudi Arabia': 5, 'UAE': 5, 'Lebanon': 5 },
    },
    {
        category: 'Sales_Marketing',
        titles: ['Digital Marketing Specialist', 'Sales Representative', 'Social Media Manager', 'SEO Specialist', 'Content Creator', 'Marketing Manager', 'Account Manager', 'Brand Manager', 'Email Marketing Specialist', 'Growth Hacker', 'Performance Marketing Manager', 'Media Buyer'],
        skills: ['SEO', 'Google Ads', 'Facebook Ads', 'Instagram', 'TikTok Marketing', 'Google Analytics', 'Content Strategy', 'Copywriting', 'CRM', 'HubSpot', 'WordPress', 'Email Marketing', 'Canva', 'A/B Testing', 'Funnel Optimization', 'Salesforce', 'Lead Generation'],
        education: ['Bachelor Marketing', 'Bachelor Business Administration', 'Bachelor Mass Communication', 'Google Certified', 'HubSpot Certified'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan', 'Lebanon'],
        perCountry: { 'Egypt': 10, 'Saudi Arabia': 5, 'UAE': 5, 'Jordan': 3, 'Lebanon': 2 },
    },

    // ═══════════════════════════════════════════════════════
    //  🆕 NEW POPULAR MENA CATEGORIES
    // ═══════════════════════════════════════════════════════
    {
        category: 'Customer_Service',
        titles: ['Customer Service Representative', 'Call Center Agent', 'Customer Support Specialist', 'Client Relations Manager', 'Customer Experience Manager', 'Technical Support Representative', 'BPO Team Lead', 'Contact Center Supervisor', 'Customer Success Manager'],
        skills: ['Customer Service', 'Communication', 'CRM', 'Zendesk', 'Freshdesk', 'Salesforce', 'Conflict Resolution', 'Problem Solving', 'Multi-tasking', 'Active Listening', 'Ticketing Systems', 'KPI Management', 'Quality Assurance', 'Upselling', 'Email Support', 'Live Chat'],
        education: ['Bachelor Business Administration', 'Bachelor Arts', 'Diploma in Customer Service', 'Bachelor Commerce'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan'],
        perCountry: { 'Egypt': 12, 'Saudi Arabia': 5, 'UAE': 5, 'Jordan': 3 },
    },
    {
        category: 'Media_Communications',
        titles: ['Journalist', 'Public Relations Specialist', 'Communications Manager', 'Media Producer', 'News Reporter', 'PR Manager', 'Corporate Communications Specialist', 'Broadcast Journalist', 'Content Strategist', 'Media Planner'],
        skills: ['Writing', 'Editing', 'Press Release', 'Media Relations', 'Social Media', 'Public Speaking', 'Crisis Communication', 'Photography', 'Video Production', 'Adobe Premiere', 'WordPress', 'SEO', 'Content Management', 'Storytelling', 'Research', 'Interviewing'],
        education: ['Bachelor Mass Communication', 'Bachelor Journalism', 'Bachelor Media Studies', 'Master Communication'],
        countries: ['Egypt', 'UAE', 'Saudi Arabia', 'Lebanon', 'Jordan'],
        perCountry: { 'Egypt': 10, 'UAE': 5, 'Saudi Arabia': 4, 'Lebanon': 3, 'Jordan': 3 },
    },
    {
        category: 'Real_Estate',
        titles: ['Real Estate Agent', 'Property Manager', 'Real Estate Consultant', 'Leasing Manager', 'Real Estate Sales Manager', 'Property Valuer', 'Facilities Manager', 'Real Estate Investment Analyst', 'Commercial Real Estate Broker'],
        skills: ['Sales', 'Negotiation', 'Property Valuation', 'Market Analysis', 'CRM', 'Customer Relations', 'Contract Management', 'Property Management', 'Real Estate Law', 'Investment Analysis', 'AutoCAD', 'MS Office', 'Lead Generation', 'Networking'],
        education: ['Bachelor Business Administration', 'Bachelor Real Estate', 'Certified Property Manager (CPM)', 'Real Estate License'],
        countries: ['UAE', 'Egypt', 'Saudi Arabia', 'Jordan'],
        perCountry: { 'UAE': 8, 'Egypt': 8, 'Saudi Arabia': 5, 'Jordan': 4 },
    },
    {
        category: 'Supply_Chain_Logistics',
        titles: ['Supply Chain Manager', 'Logistics Coordinator', 'Procurement Manager', 'Warehouse Manager', 'Inventory Manager', 'Import Export Specialist', 'Shipping Coordinator', 'Distribution Manager', 'Purchasing Officer', 'Fleet Manager'],
        skills: ['Supply Chain Management', 'Logistics', 'Procurement', 'SAP', 'Oracle', 'Inventory Management', 'Warehousing', 'Customs', 'Import/Export', 'ERP', 'Demand Planning', 'Vendor Management', 'Cost Optimization', 'Excel', 'WMS', 'Transportation Management'],
        education: ['Bachelor Supply Chain Management', 'Bachelor Business Administration', 'CSCM Certification', 'Bachelor Industrial Engineering', 'CIPS Certified'],
        countries: ['Egypt', 'UAE', 'Saudi Arabia', 'Jordan'],
        perCountry: { 'Egypt': 8, 'UAE': 6, 'Saudi Arabia': 6, 'Jordan': 5 },
    },
    {
        category: 'Banking_Insurance',
        titles: ['Bank Teller', 'Relationship Manager', 'Credit Analyst', 'Branch Manager', 'Insurance Agent', 'Underwriter', 'Risk Analyst', 'Loan Officer', 'Financial Advisor', 'Investment Banker', 'Wealth Management Advisor'],
        skills: ['Banking Operations', 'Credit Analysis', 'Risk Management', 'Financial Analysis', 'Customer Service', 'Sales', 'Compliance', 'Anti-Money Laundering', 'KYC', 'Core Banking Systems', 'Excel', 'SAP', 'CRM', 'Underwriting', 'Insurance Products', 'Investment Advisory'],
        education: ['Bachelor Finance', 'Bachelor Commerce', 'CFA', 'MBA Finance', 'Bachelor Economics', 'Diploma in Banking'],
        countries: ['Egypt', 'UAE', 'Saudi Arabia', 'Lebanon', 'Jordan'],
        perCountry: { 'Egypt': 10, 'UAE': 5, 'Saudi Arabia': 5, 'Lebanon': 3, 'Jordan': 2 },
    },
];

// ── Locations ──
const LOCATIONS: Record<string, string[]> = {
    'Egypt': ['Cairo', 'Giza', 'Alexandria', 'New Administrative Capital', '6th October City', 'Nasr City', 'Maadi', 'Heliopolis', 'Smart Village', 'New Cairo'],
    'Saudi Arabia': ['Riyadh', 'Jeddah', 'Dammam', 'Khobar', 'NEOM', 'Mecca', 'Medina'],
    'UAE': ['Dubai', 'Abu Dhabi', 'Sharjah', 'DIFC', 'Dubai Internet City', 'Dubai Media City'],
    'Jordan': ['Amman', 'Irbid', 'Aqaba'],
    'Lebanon': ['Beirut', 'Tripoli', 'Jounieh'],
};

const SENIORITY = ['Intern', 'Entry-level', 'Junior', 'Mid-level', 'Senior', 'Lead', 'Manager', 'Director'];

// MENA Company Names
const MENA_COMPANIES: Record<string, string[]> = {
    'Egypt': ['Vodafone Egypt', 'Orange Egypt', 'Etisalat Misr', 'CIB', 'EFG Hermes', 'Orascom', 'SWVL', 'Instabug', 'Valeo Egypt', 'Telecom Egypt', 'Fawry', 'Noon Egypt', 'Jumia Egypt', 'Raya', 'National Bank of Egypt', 'Banque Misr', 'Majid Al Futtaim Egypt', 'PepsiCo Egypt', 'Nestle Egypt', 'P&G Egypt', 'Amazon Egypt', 'Microsoft Egypt', 'IBM Egypt', 'Dell Egypt', 'Accenture Egypt'],
    'Saudi Arabia': ['Saudi Aramco', 'SABIC', 'STC', 'Al Rajhi Bank', 'NEOM', 'Saudi National Bank', 'Noon', 'Jarir', 'Almarai', 'Abdul Latif Jameel', 'Zahid Group', 'KAUST', 'Mobily', 'Zain KSA', 'Al Faisaliah Group', 'Red Sea Global', 'PIF', 'Vision 2030 Projects'],
    'UAE': ['Emirates Airlines', 'Emaar', 'Dubai Holding', 'ADNOC', 'Etisalat', 'du', 'Emirates NBD', 'Careem', 'Talabat', 'Noon.com', 'Majid Al Futtaim', 'Chalhoub Group', 'Landmark Group', 'Amazon MENA', 'Meta MENA', 'Google Dubai', 'Mashreq Bank', 'DAMAC'],
    'Jordan': ['Zain Jordan', 'Arab Bank', 'Umniah', 'Hikma Pharmaceuticals', 'King Abdullah Design and Development Bureau', 'Estarta', 'Mawdoo3'],
    'Lebanon': ['BankMed', 'BLOM Bank', 'Consolidated Contractors Company', 'Middle East Airlines', 'Murex', 'Touch Lebanon'],
};

// ── NVIDIA API ──
let currentKeyIndex = 0;
const API_KEYS = [NVIDIA_API_KEY, NVIDIA_API_KEY_2].filter(Boolean);

async function callNvidia(prompt: string, retries = 3): Promise<string> {
    for (let attempt = 0; attempt < retries; attempt++) {
        const apiKey = API_KEYS[currentKeyIndex % API_KEYS.length];
        try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 60000);

            const response = await fetch(NVIDIA_API_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKey}`,
                    'Accept': 'application/json',
                },
                body: JSON.stringify({
                    model: 'meta/llama-4-maverick-17b-128e-instruct',
                    messages: [
                        {
                            role: 'system',
                            content: 'You are a CV/resume generator for the MENA job market. Generate realistic English-language resume text. Output ONLY the resume text as a continuous paragraph. No markdown, no headers, no formatting. Include realistic company names, dates, achievements with numbers, skills, and education. Make it sound professional and authentic.'
                        },
                        { role: 'user', content: prompt }
                    ],
                    temperature: 0.9,
                    top_p: 0.92,
                    max_tokens: 1200,
                    stream: false,
                }),
                signal: controller.signal,
            });

            clearTimeout(timer);

            if (response.status === 429) {
                console.warn(`   ⚠️ Rate limited (key ${currentKeyIndex + 1}), switching...`);
                currentKeyIndex++;
                await sleep(3000);
                continue;
            }

            if (!response.ok) {
                const errText = await response.text().catch(() => '');
                throw new Error(`HTTP ${response.status}: ${errText.slice(0, 200)}`);
            }

            const data = await response.json() as any;
            const text = data?.choices?.[0]?.message?.content?.trim() || '';
            if (!text) throw new Error('Empty response');
            return text;
        } catch (err: any) {
            if (err.name === 'AbortError') {
                console.warn(`   ⚠️ Timeout, retrying (${attempt + 1}/${retries})...`);
            } else {
                console.warn(`   ⚠️ Error: ${err.message}, retrying (${attempt + 1}/${retries})...`);
            }
            currentKeyIndex++;
            await sleep(2000);
        }
    }
    return '';
}

function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)); }

function escapeCSV(text: string): string {
    return `"${text.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').replace(/"/g, '""').trim()}"`;
}

// ── Build Prompt ──
function buildPrompt(job: JobTemplate, country: string): string {
    const locations = LOCATIONS[country] || ['Unknown'];
    const city = locations[Math.floor(Math.random() * locations.length)];
    const seniority = SENIORITY[Math.floor(Math.random() * SENIORITY.length)];
    const title = job.titles[Math.floor(Math.random() * job.titles.length)];
    const edu = job.education[Math.floor(Math.random() * job.education.length)];
    const companies = MENA_COMPANIES[country] || ['Local Company'];
    const comp1 = companies[Math.floor(Math.random() * companies.length)];
    const comp2 = companies[Math.floor(Math.random() * companies.length)];

    const numSkills = 6 + Math.floor(Math.random() * 7);
    const selectedSkills = [...job.skills].sort(() => Math.random() - 0.5).slice(0, numSkills);

    const yearsExp = seniority === 'Intern' || seniority === 'Entry-level' ? Math.floor(Math.random() * 2)
        : seniority === 'Junior' ? 1 + Math.floor(Math.random() * 3)
        : seniority === 'Mid-level' ? 3 + Math.floor(Math.random() * 4)
        : seniority === 'Senior' || seniority === 'Lead' ? 5 + Math.floor(Math.random() * 8)
        : seniority === 'Manager' ? 7 + Math.floor(Math.random() * 6)
        : 10 + Math.floor(Math.random() * 8);

    return `Generate a realistic resume/CV for a ${seniority} ${title} based in ${city}, ${country}.

Requirements:
- English ONLY (no Arabic)
- ${yearsExp} years of experience
- The person has an Arabic name (e.g., Ahmed Mohammed, Fatima Al-Sayed, Omar Hassan)
- Companies worked at should include real MENA companies like ${comp1}, ${comp2}, or similar
- Skills: ${selectedSkills.join(', ')}
- Education: ${edu}
- Include 2-3 work experiences with dates, responsibilities, and achievements with SPECIFIC NUMBERS (e.g., "increased revenue by 35%", "managed team of 12", "handled 500+ tickets/month")
- Include certifications if relevant to the role
- Total length: 200-400 words
- Output as ONE continuous paragraph, no line breaks, no formatting

Output ONLY the resume text, nothing else.`;
}

// ── Main ──
async function main() {
    console.log('══════════════════════════════════════════════════════════');
    console.log('  🚀 Expanded Training Data Generator v2 (NVIDIA API)');
    console.log('══════════════════════════════════════════════════════════\n');

    if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true });

    // Build task list
    interface Task { job: JobTemplate; country: string; }
    const tasks: Task[] = [];
    for (const job of JOBS) {
        for (const [country, count] of Object.entries(job.perCountry)) {
            for (let i = 0; i < count; i++) {
                tasks.push({ job, country });
            }
        }
    }

    // Count per category
    const catCounts: Record<string, number> = {};
    for (const t of tasks) catCounts[t.job.category] = (catCounts[t.job.category] || 0) + 1;

    console.log('📊 Generation Plan:');
    for (const [cat, count] of Object.entries(catCounts).sort((a, b) => b[1] - a[1])) {
        const isNew = ['Customer_Service', 'Media_Communications', 'Real_Estate', 'Supply_Chain_Logistics', 'Banking_Insurance'].includes(cat);
        console.log(`   ${isNew ? '🆕' : '⚠️'} ${cat.padEnd(28)} ${count} CVs`);
    }
    console.log(`   ${'─'.repeat(40)}`);
    console.log(`   Total: ${tasks.length} CVs\n`);
    console.log(`📁 Output: ${OUTPUT_FILE}\n`);

    // Resume from existing
    let existingLines: string[] = [];
    let skipCount = 0;
    if (fs.existsSync(OUTPUT_FILE)) {
        existingLines = fs.readFileSync(OUTPUT_FILE, 'utf-8').split('\n').filter(l => l.trim());
        skipCount = existingLines.length - 1;
        console.log(`📂 Resuming from ${skipCount} existing entries...\n`);
    }
    const csvLines: string[] = existingLines.length > 0 ? existingLines : ['Category,Text'];
    let generated = existingLines.length > 0 ? skipCount : 0;
    let failed = 0;

    for (let i = 0; i < tasks.length; i++) {
        if (i < skipCount) continue;

        const { job, country } = tasks[i];
        process.stdout.write(`[${i + 1}/${tasks.length}] ${job.category} — ${country}... `);

        const prompt = buildPrompt(job, country);
        const cvText = await callNvidia(prompt);

        if (cvText && cvText.length > 50) {
            csvLines.push(`${job.category},${escapeCSV(cvText)}`);
            generated++;
            console.log(`✅ (${cvText.length} chars)`);
        } else {
            failed++;
            console.log(`❌ Failed`);
        }

        if (i < tasks.length - 1) await sleep(1500);

        if ((i + 1) % 20 === 0 || i === tasks.length - 1) {
            fs.writeFileSync(OUTPUT_FILE, csvLines.join('\n'), 'utf-8');
            console.log(`   💾 Saved progress (${generated} total)\n`);
        }
    }

    fs.writeFileSync(OUTPUT_FILE, csvLines.join('\n'), 'utf-8');

    console.log('\n══════════════════════════════════════════════════════════');
    console.log('  📊 Generation Complete!');
    console.log('══════════════════════════════════════════════════════════');
    console.log(`  ✅ Generated: ${generated}`);
    console.log(`  ❌ Failed:    ${failed}`);
    console.log(`  📁 Output:    ${OUTPUT_FILE}`);
    console.log(`  📏 File size: ${(fs.statSync(OUTPUT_FILE).size / 1024).toFixed(1)} KB`);
    console.log('══════════════════════════════════════════════════════════\n');
}

main().catch(err => {
    console.error('💥 Fatal error:', err);
    process.exit(1);
});
