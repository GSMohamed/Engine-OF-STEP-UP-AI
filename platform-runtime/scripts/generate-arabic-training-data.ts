/**
 * ──────────────────────────────────────────────────────────────────────
 *  Generate Synthetic Arabic Training Data for Layer 3 ML Model
 *  Uses NVIDIA API (Llama 4 Maverick) to generate realistic CVs
 *  Output: CSV in Category,Text format matching ResumeAtlas_Preprocessed.csv
 * ──────────────────────────────────────────────────────────────────────
 *
 *  Usage:
 *    npx tsx scripts/generate-arabic-training-data.ts
 *
 *  Environment:
 *    NVIDIA_API_KEY  — required (from .env.local)
 * ──────────────────────────────────────────────────────────────────────
 */

import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

// Load env
dotenv.config({ path: path.resolve(__dirname, '..', '.env.local') });

const NVIDIA_API_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
const NVIDIA_API_KEY = process.env.NVIDIA_API_KEY || '';
const NVIDIA_API_KEY_2 = process.env.NVIDIA_API_KEY_2 || '';

if (!NVIDIA_API_KEY) {
    console.error('❌ NVIDIA_API_KEY not found in .env.local');
    process.exit(1);
}

// ── Output Config ──
const OUTPUT_DIR = path.resolve(__dirname, '..', 'datasets', 'training');
const OUTPUT_FILE = path.join(OUTPUT_DIR, 'MENA_Synthetic_Training.csv');

// ── MENA Job Categories with Skills ──
interface JobTemplate {
    category: string;       // ML category (matches CATEGORY_GROUPS)
    titles: string[];       // Possible job titles
    skills: string[];       // Common skills
    education: string[];    // Education keywords
    countries: string[];    // Target countries
}

const MENA_JOBS: JobTemplate[] = [
    // ── 🇪🇬 Egypt-heavy ──
    {
        category: 'IT_Software_Developer',
        titles: ['Software Engineer', 'مهندس برمجيات', 'Full Stack Developer', 'مطور واجهات أمامية', 'Backend Developer', 'React Developer', 'مطور تطبيقات'],
        skills: ['JavaScript', 'TypeScript', 'React', 'Node.js', 'Python', 'Java', 'Angular', 'Vue.js', 'Express', 'MongoDB', 'PostgreSQL', 'MySQL', 'Git', 'Docker', 'REST API', 'GraphQL', 'Next.js', 'CSS', 'HTML', 'Redux'],
        education: ['بكالوريوس هندسة حاسبات', 'Bachelor Computer Science', 'بكالوريوس علوم حاسب', 'هندسة البرمجيات'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan'],
    },
    {
        category: 'Data_AI',
        titles: ['Data Analyst', 'محلل بيانات', 'Data Scientist', 'عالم بيانات', 'AI Engineer', 'Machine Learning Engineer', 'مهندس تعلم آلي'],
        skills: ['Python', 'SQL', 'Power BI', 'Tableau', 'Excel', 'Pandas', 'NumPy', 'Scikit-learn', 'TensorFlow', 'PyTorch', 'R', 'Statistics', 'Machine Learning', 'Deep Learning', 'NLP', 'Data Visualization', 'Spark', 'ETL'],
        education: ['بكالوريوس علوم حاسب', 'ماجستير ذكاء اصطناعي', 'Bachelor Statistics', 'Master Data Science'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan'],
    },
    {
        category: 'Finance_Accounting',
        titles: ['Accountant', 'محاسب', 'Financial Analyst', 'محلل مالي', 'مراجع حسابات', 'Auditor', 'مدير مالي', 'Finance Manager'],
        skills: ['Excel', 'SAP', 'QuickBooks', 'Oracle', 'Financial Reporting', 'Budgeting', 'Tax', 'Auditing', 'ERP', 'Cost Accounting', 'IFRS', 'Financial Modeling', 'Payroll', 'Accounts Payable', 'Accounts Receivable'],
        education: ['بكالوريوس محاسبة', 'Bachelor Accounting', 'بكالوريوس تجارة', 'CPA', 'CMA', 'ماجستير إدارة أعمال'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Lebanon'],
    },
    {
        category: 'Sales_Marketing',
        titles: ['Digital Marketing Specialist', 'أخصائي تسويق رقمي', 'Social Media Manager', 'مدير وسائل التواصل', 'Marketing Manager', 'مدير تسويق', 'Sales Representative', 'مندوب مبيعات', 'Content Creator', 'صانع محتوى'],
        skills: ['SEO', 'Google Ads', 'Social Media', 'Facebook Ads', 'Instagram Marketing', 'Analytics', 'Content Strategy', 'Copywriting', 'Email Marketing', 'CRM', 'Hubspot', 'WordPress', 'Canva', 'Adobe Creative Suite', 'TikTok Marketing'],
        education: ['بكالوريوس إدارة أعمال', 'Bachelor Marketing', 'بكالوريوس إعلام', 'Bachelor Business Administration'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Lebanon', 'Jordan'],
    },
    {
        category: 'Creative_Design',
        titles: ['Graphic Designer', 'مصمم جرافيك', 'UI/UX Designer', 'مصمم واجهات', 'Motion Graphics Designer', 'مصمم فيديو', 'Web Designer'],
        skills: ['Photoshop', 'Illustrator', 'InDesign', 'Figma', 'After Effects', 'Premiere Pro', 'Adobe XD', 'Sketch', 'Canva', 'Blender', 'Cinema 4D', 'UI Design', 'UX Research', 'Wireframing', 'Prototyping', 'Typography'],
        education: ['بكالوريوس فنون جميلة', 'Bachelor Fine Arts', 'بكالوريوس تصميم جرافيك', 'دبلوم تصميم'],
        countries: ['Egypt', 'Lebanon', 'Jordan', 'UAE'],
    },
    {
        category: 'Business_Management',
        titles: ['Project Manager', 'مدير مشروعات', 'Business Development Manager', 'مدير تطوير أعمال', 'Operations Manager', 'مدير عمليات', 'HR Manager', 'مدير موارد بشرية', 'HR Specialist', 'أخصائي موارد بشرية'],
        skills: ['Project Management', 'PMP', 'Agile', 'Scrum', 'Leadership', 'Strategic Planning', 'Stakeholder Management', 'Budgeting', 'KPIs', 'Change Management', 'MS Project', 'Jira', 'Risk Management', 'Negotiation', 'Team Management'],
        education: ['ماجستير إدارة أعمال', 'MBA', 'بكالوريوس إدارة أعمال', 'Bachelor Business Administration', 'PMP Certified'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan'],
    },
    {
        category: 'Engineering_Technical',
        titles: ['Civil Engineer', 'مهندس مدني', 'Mechanical Engineer', 'مهندس ميكانيكا', 'Electrical Engineer', 'مهندس كهرباء', 'Petroleum Engineer', 'مهندس بترول', 'Chemical Engineer'],
        skills: ['AutoCAD', 'SolidWorks', 'MATLAB', 'Revit', 'SAP2000', 'ETABS', 'PLC', 'SCADA', 'P&ID', 'Project Management', 'Technical Drawing', 'Quality Control', 'Safety Standards', 'ISO', 'Six Sigma'],
        education: ['بكالوريوس هندسة مدنية', 'Bachelor Civil Engineering', 'بكالوريوس هندسة ميكانيكية', 'Bachelor Mechanical Engineering'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Qatar'],
    },
    {
        category: 'IT_DevOps_Infrastructure',
        titles: ['DevOps Engineer', 'مهندس DevOps', 'System Administrator', 'مدير أنظمة', 'Cloud Engineer', 'مهندس سحابة', 'Network Engineer', 'مهندس شبكات', 'IT Specialist', 'أخصائي تقنية معلومات'],
        skills: ['Docker', 'Kubernetes', 'AWS', 'Azure', 'Linux', 'Terraform', 'Ansible', 'Jenkins', 'CI/CD', 'Nginx', 'Apache', 'Monitoring', 'Grafana', 'Prometheus', 'Bash', 'Python', 'Networking', 'Firewall', 'VMware'],
        education: ['بكالوريوس نظم معلومات', 'Bachelor IT', 'CCNA', 'AWS Certified', 'CompTIA'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE'],
    },
    {
        category: 'Healthcare_Fitness',
        titles: ['Pharmacist', 'صيدلي', 'Doctor', 'طبيب', 'Nurse', 'ممرض', 'Dietitian', 'أخصائي تغذية', 'Physical Therapist', 'أخصائي علاج طبيعي'],
        skills: ['Patient Care', 'Medical Records', 'Clinical Research', 'Pharmacy Management', 'Drug Interactions', 'Healthcare Administration', 'CPR', 'First Aid', 'EMR Systems', 'Medical Terminology'],
        education: ['بكالوريوس صيدلة', 'بكالوريوس طب', 'Bachelor Pharmacy', 'Bachelor Medicine', 'دبلوم تمريض'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan'],
    },
    {
        category: 'Education',
        titles: ['Teacher', 'مدرس', 'Lecturer', 'محاضر', 'Education Coordinator', 'منسق تعليمي', 'Trainer', 'مدرب', 'Translator', 'مترجم'],
        skills: ['Teaching', 'Curriculum Development', 'Classroom Management', 'E-learning', 'Assessment', 'Lesson Planning', 'Student Engagement', 'Microsoft Office', 'Google Classroom', 'Moodle', 'Translation', 'Interpreting'],
        education: ['بكالوريوس تربية', 'بكالوريوس آداب', 'Bachelor Education', 'Bachelor Arts', 'ماجستير لغويات'],
        countries: ['Egypt', 'Saudi Arabia', 'Jordan', 'Lebanon'],
    },
    {
        category: 'Legal',
        titles: ['Lawyer', 'محامي', 'Legal Advisor', 'مستشار قانوني', 'Legal Researcher', 'باحث قانوني', 'Compliance Officer'],
        skills: ['Legal Research', 'Contract Drafting', 'Litigation', 'Compliance', 'Corporate Law', 'Labor Law', 'Arbitration', 'Legal Writing', 'Due Diligence', 'Intellectual Property'],
        education: ['بكالوريوس حقوق', 'Bachelor Law', 'ماجستير قانون', 'LLM'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Lebanon'],
    },
    {
        category: 'IT_General',
        titles: ['Technical Support', 'دعم فني', 'IT Support Specialist', 'أخصائي دعم تقني', 'Help Desk', 'QA Tester', 'مختبر جودة برمجيات'],
        skills: ['Windows', 'Linux', 'Networking', 'Troubleshooting', 'Active Directory', 'Office 365', 'Help Desk', 'ITIL', 'Remote Support', 'Hardware', 'Software Installation', 'Ticketing System'],
        education: ['بكالوريوس نظم معلومات', 'دبلوم حاسب آلي', 'Bachelor Information Systems', 'CompTIA A+'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan'],
    },
];

// ── Egyptian Cities & Arab Locations ──
const LOCATIONS: Record<string, string[]> = {
    'Egypt': ['Cairo', 'القاهرة', 'Giza', 'الجيزة', 'Alexandria', 'الاسكندرية', 'New Capital', 'العاصمة الإدارية', '6th October', 'Nasr City', 'Maadi', 'Heliopolis', 'Mansoura', 'Tanta', 'Zagazig', 'Smart Village'],
    'Saudi Arabia': ['Riyadh', 'الرياض', 'Jeddah', 'جدة', 'Dammam', 'الدمام', 'Khobar', 'NEOM', 'Mecca', 'Medina'],
    'UAE': ['Dubai', 'دبي', 'Abu Dhabi', 'أبوظبي', 'Sharjah', 'الشارقة', 'DIFC', 'Dubai Internet City'],
    'Jordan': ['Amman', 'عمّان', 'Irbid', 'Aqaba'],
    'Lebanon': ['Beirut', 'بيروت', 'Tripoli', 'Jounieh'],
    'Qatar': ['Doha', 'الدوحة', 'Lusail', 'West Bay'],
};

// ── Seniority Levels ──
const SENIORITY = ['Junior', 'Mid-level', 'Senior', 'Lead', 'Manager', 'Intern', 'Entry-level'];
const SENIORITY_AR = ['مبتدئ', 'متوسط', 'أول', 'قائد فريق', 'مدير', 'متدرب', 'حديث التخرج'];

// ── NVIDIA API Call ──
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
                            content: 'You are a CV/resume generator for the MENA job market. Generate realistic resume text. Output ONLY the resume text, no markdown formatting, no headers like "Category:" or "Resume:", just the raw resume content. Mix English and Arabic naturally as done in real MENA CVs.'
                        },
                        { role: 'user', content: prompt }
                    ],
                    temperature: 0.85,
                    top_p: 0.9,
                    max_tokens: 1200,
                    stream: false,
                }),
                signal: controller.signal,
            });

            clearTimeout(timer);

            if (response.status === 429) {
                console.warn(`   ⚠️ Rate limited (key ${currentKeyIndex + 1}), switching key...`);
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

function sleep(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// ── CSV Escaping ──
function escapeCSV(text: string): string {
    // Remove newlines, normalize whitespace, escape quotes
    const clean = text
        .replace(/[\r\n]+/g, ' ')
        .replace(/\s+/g, ' ')
        .replace(/"/g, '""')
        .trim();
    return `"${clean}"`;
}

// ── Build Prompt ──
function buildPrompt(job: JobTemplate, country: string): string {
    const location = LOCATIONS[country] || ['Unknown'];
    const city = location[Math.floor(Math.random() * location.length)];
    const seniority = SENIORITY[Math.floor(Math.random() * SENIORITY.length)];
    const seniorityAr = SENIORITY_AR[Math.floor(Math.random() * SENIORITY_AR.length)];
    const title = job.titles[Math.floor(Math.random() * job.titles.length)];
    const edu = job.education[Math.floor(Math.random() * job.education.length)];

    // Pick random subset of skills (6-12)
    const numSkills = 6 + Math.floor(Math.random() * 7);
    const shuffled = [...job.skills].sort(() => Math.random() - 0.5);
    const selectedSkills = shuffled.slice(0, numSkills);

    const yearsExp = seniority === 'Intern' || seniority === 'Entry-level'
        ? Math.floor(Math.random() * 2)
        : seniority === 'Junior' ? 1 + Math.floor(Math.random() * 3)
        : seniority === 'Mid-level' ? 3 + Math.floor(Math.random() * 4)
        : seniority === 'Senior' || seniority === 'Lead' ? 5 + Math.floor(Math.random() * 8)
        : 3 + Math.floor(Math.random() * 10);

    return `Generate a realistic CV/resume text for a ${seniority} ${title} (${seniorityAr}) based in ${city}, ${country}.

Requirements:
- ${yearsExp} years of experience
- Skills used: ${selectedSkills.join(', ')}
- Education: ${edu}
- Mix Arabic and English naturally (like real MENA CVs — section headers can be in Arabic, skills/tools in English)
- Include: name (Arabic), summary, work experience (2-3 jobs with company names and dates), education, skills section, certifications if relevant
- Make it realistic for the ${country} job market
- Include quantified achievements (numbers, percentages)
- Total length: 200-400 words

Output ONLY the resume text, nothing else.`;
}

// ── Main Generator ──
async function main() {
    console.log('══════════════════════════════════════════════════════════');
    console.log('  🚀 MENA Synthetic Training Data Generator (NVIDIA API)');
    console.log('══════════════════════════════════════════════════════════\n');

    // Create output dir
    if (!fs.existsSync(OUTPUT_DIR)) {
        fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    }

    // Calculate total: ~20 CVs per category × 12 categories = ~240 CVs
    // Weighted more towards Egypt
    const COUNTRY_WEIGHTS: Record<string, number> = {
        'Egypt': 8,         // 8 CVs per category for Egypt
        'Saudi Arabia': 5,  // 5 per category
        'UAE': 4,           // 4 per category
        'Jordan': 2,        // 2 per category
        'Lebanon': 1,       // 1 per category
        'Qatar': 2,         // 2 per category
    };

    // Build generation plan
    interface GenerationTask {
        job: JobTemplate;
        country: string;
    }

    const tasks: GenerationTask[] = [];
    for (const job of MENA_JOBS) {
        for (const country of job.countries) {
            const count = COUNTRY_WEIGHTS[country] || 1;
            for (let i = 0; i < count; i++) {
                tasks.push({ job, country });
            }
        }
    }

    console.log(`📊 Total CVs to generate: ${tasks.length}`);
    console.log(`📁 Output: ${OUTPUT_FILE}\n`);

    // Resume from existing file if it exists (skip already generated)
    let existingLines: string[] = [];
    let skipCount = 0;
    if (fs.existsSync(OUTPUT_FILE)) {
        const existing = fs.readFileSync(OUTPUT_FILE, 'utf-8').split('\n');
        existingLines = existing;
        skipCount = existing.length - 1; // minus header
        console.log(`📂 Found existing file with ${skipCount} entries, resuming...\n`);
    }
    const csvLines: string[] = existingLines.length > 0 ? existingLines : ['Category,Text'];
    let generated = existingLines.length > 0 ? skipCount : 0;
    let failed = 0;

    for (let i = 0; i < tasks.length; i++) {
        // Skip already generated entries
        if (i < skipCount) continue;

        const { job, country } = tasks[i];
        const progress = `[${i + 1}/${tasks.length}]`;

        process.stdout.write(`${progress} ${job.category} — ${country}... `);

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

        // Rate limit: ~1 request per 1.5 seconds
        if (i < tasks.length - 1) {
            await sleep(1500);
        }

        // Save progress every 20 CVs
        if ((i + 1) % 20 === 0 || i === tasks.length - 1) {
            fs.writeFileSync(OUTPUT_FILE, csvLines.join('\n'), 'utf-8');
            console.log(`   💾 Saved progress (${generated} generated)\n`);
        }
    }

    // Final save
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
