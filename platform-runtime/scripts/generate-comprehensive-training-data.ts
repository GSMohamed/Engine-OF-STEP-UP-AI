/**
 * ──────────────────────────────────────────────────────────────────────
 *  Comprehensive Training Data Generator v3
 *  - Generates MORE data for weak categories
 *  - Adds 12 NEW popular MENA job categories (Tech + Misc)
 *  - English-only CVs (matching user request)
 *  - Uses NVIDIA API (Llama 4 Maverick)
 * ──────────────────────────────────────────────────────────────────────
 *
 *  Usage:
 *    npx tsx scripts/generate-comprehensive-training-data.ts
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
const OUTPUT_FILE = path.join(OUTPUT_DIR, 'Comprehensive_Training_Data.csv');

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
    //  🔴 CRITICAL EXISTING CATEGORIES (extremely low data)
    // ═══════════════════════════════════════════════════════
    {
        category: 'IT_Software_Developer',
        titles: ['Software Engineer', 'Full Stack Developer', 'Backend Developer', 'Frontend Developer', 'Software Developer', 'Java Developer', 'Python Developer', '.NET Developer', 'Web Developer', 'Software Architect'],
        skills: ['JavaScript', 'TypeScript', 'React', 'Angular', 'Vue', 'Node.js', 'Python', 'Django', 'Java', 'Spring Boot', 'C#', '.NET', 'SQL', 'MongoDB', 'REST APIs', 'Git', 'Agile', 'Docker'],
        education: ['Bachelor Computer Science', 'Bachelor Software Engineering', 'Bachelor Information Technology', 'Master Computer Science'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan', 'Lebanon'],
        perCountry: { 'Egypt': 20, 'Saudi Arabia': 15, 'UAE': 15, 'Jordan': 6, 'Lebanon': 4 }, // 60
    },
    {
        category: 'IT_DevOps_Infrastructure',
        titles: ['DevOps Engineer', 'Cloud Engineer', 'System Administrator', 'Network Engineer', 'Site Reliability Engineer', 'Infrastructure Engineer', 'IT Infrastructure Manager', 'Cloud Architect'],
        skills: ['Linux', 'Windows Server', 'AWS', 'Azure', 'GCP', 'Docker', 'Kubernetes', 'Terraform', 'Ansible', 'Jenkins', 'CI/CD', 'Bash', 'Networking', 'TCP/IP', 'Active Directory', 'VMware', 'Monitoring'],
        education: ['Bachelor Computer Science', 'Bachelor Information Technology', 'AWS Certified Solutions Architect', 'Cisco CCNA'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan', 'Lebanon'],
        perCountry: { 'Egypt': 20, 'Saudi Arabia': 15, 'UAE': 15, 'Jordan': 6, 'Lebanon': 4 }, // 60
    },
    {
        category: 'Data_AI',
        titles: ['Data Scientist', 'Data Analyst', 'Machine Learning Engineer', 'Data Engineer', 'BI Analyst', 'AI Engineer', 'Deep Learning Specialist', 'Business Intelligence Developer'],
        skills: ['Python', 'R', 'SQL', 'Pandas', 'NumPy', 'TensorFlow', 'PyTorch', 'Scikit-learn', 'Machine Learning', 'Data Visualization', 'Tableau', 'Power BI', 'ETL', 'Hadoop', 'Spark', 'Big Data'],
        education: ['Bachelor Computer Science', 'Bachelor Statistics', 'Master Data Science', 'PhD Machine Learning', 'Bachelor Data Analytics'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan', 'Lebanon'],
        perCountry: { 'Egypt': 20, 'Saudi Arabia': 15, 'UAE': 15, 'Jordan': 6, 'Lebanon': 4 }, // 60
    },
    {
        category: 'Engineering_Technical',
        titles: ['Civil Engineer', 'Mechanical Engineer', 'Electrical Engineer', 'Project Engineer', 'Site Engineer', 'Structural Engineer', 'Mechatronics Engineer'],
        skills: ['AutoCAD', 'SolidWorks', 'Revit', 'Project Management', 'Structural Analysis', 'MEP Design', 'Quality Control', 'Safety Standards', 'Site Supervision', 'Engineering Design', 'Primavera'],
        education: ['Bachelor Civil Engineering', 'Bachelor Mechanical Engineering', 'Bachelor Electrical Engineering', 'Master Engineering'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan', 'Lebanon'],
        perCountry: { 'Egypt': 15, 'Saudi Arabia': 15, 'UAE': 10, 'Jordan': 5, 'Lebanon': 5 }, // 50
    },
    {
        category: 'Healthcare_Fitness',
        titles: ['General Practitioner', 'Registered Nurse', 'Dentist', 'Physical Therapist', 'Medical Officer', 'Clinical Researcher', 'Dietitian', 'Fitness Trainer'],
        skills: ['Patient Care', 'Clinical Diagnosis', 'Medical Terminology', 'Treatment Planning', 'CPR', 'First Aid', 'Healthcare Management', 'EMR', 'Public Health', 'Nutrition', 'Rehabilitation'],
        education: ['Doctor of Medicine (MD)', 'Bachelor of Medicine', 'Bachelor of Nursing', 'Bachelor of Dentistry', 'Bachelor of Physiotherapy'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan', 'Lebanon'],
        perCountry: { 'Egypt': 15, 'Saudi Arabia': 15, 'UAE': 10, 'Jordan': 5, 'Lebanon': 5 }, // 50
    },
    
    // ═══════════════════════════════════════════════════════
    //  ⚠️ WEAK EXISTING CATEGORIES (need more data)
    // ═══════════════════════════════════════════════════════
    {
        category: 'Food_Beverage',
        titles: ['Executive Chef', 'Restaurant Manager', 'F&B Supervisor', 'Sous Chef', 'Catering Manager', 'Pastry Chef'],
        skills: ['Menu Planning', 'Food Safety', 'HACCP', 'Kitchen Management', 'Inventory Control', 'Cost Control', 'Hygiene Standards', 'POS Systems'],
        education: ['Diploma in Culinary Arts', 'Bachelor Hotel Management', 'Certificate in Food Safety'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Lebanon'],
        perCountry: { 'Egypt': 15, 'Saudi Arabia': 10, 'UAE': 10, 'Lebanon': 5 }, // 40
    },
    {
        category: 'Sales_Marketing',
        titles: ['Digital Marketing Specialist', 'Sales Representative', 'Social Media Manager', 'SEO Specialist', 'Content Creator', 'Marketing Manager', 'Account Manager'],
        skills: ['SEO', 'Google Ads', 'Facebook Ads', 'Google Analytics', 'Content Strategy', 'Copywriting', 'CRM', 'HubSpot', 'B2B Sales', 'Lead Generation'],
        education: ['Bachelor Marketing', 'Bachelor Business Administration', 'Bachelor Mass Communication'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan'],
        perCountry: { 'Egypt': 10, 'Saudi Arabia': 10, 'UAE': 5, 'Jordan': 5 }, // 30
    },

    // ═══════════════════════════════════════════════════════
    //  🆕 RECENTLY ADDED CATEGORIES (boost)
    // ═══════════════════════════════════════════════════════
    {
        category: 'Customer_Service',
        titles: ['Customer Service Representative', 'Call Center Agent', 'Customer Support Specialist', 'Client Relations Manager'],
        skills: ['Customer Service', 'Communication', 'CRM', 'Zendesk', 'Salesforce', 'Conflict Resolution', 'Problem Solving', 'Active Listening', 'Quality Assurance'],
        education: ['Bachelor Business Administration', 'Bachelor Arts', 'Diploma in Customer Service'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE'],
        perCountry: { 'Egypt': 12, 'Saudi Arabia': 10, 'UAE': 8 }, // 30
    },
    {
        category: 'Media_Communications',
        titles: ['Journalist', 'Public Relations Specialist', 'Communications Manager', 'Media Producer', 'News Reporter', 'PR Manager'],
        skills: ['Writing', 'Editing', 'Press Release', 'Media Relations', 'Public Speaking', 'Crisis Communication', 'Video Production', 'SEO'],
        education: ['Bachelor Mass Communication', 'Bachelor Journalism', 'Master Communication'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE'],
        perCountry: { 'Egypt': 12, 'Saudi Arabia': 10, 'UAE': 8 }, // 30
    },
    {
        category: 'Real_Estate',
        titles: ['Real Estate Agent', 'Property Manager', 'Real Estate Consultant', 'Leasing Manager', 'Property Valuer'],
        skills: ['Sales', 'Negotiation', 'Property Valuation', 'Market Analysis', 'CRM', 'Contract Management', 'Property Management', 'Real Estate Law'],
        education: ['Bachelor Business Administration', 'Bachelor Real Estate', 'Certified Property Manager'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE'],
        perCountry: { 'UAE': 15, 'Egypt': 8, 'Saudi Arabia': 7 }, // 30
    },
    {
        category: 'Supply_Chain_Logistics',
        titles: ['Supply Chain Manager', 'Logistics Coordinator', 'Procurement Manager', 'Warehouse Manager', 'Inventory Manager', 'Import Export Specialist'],
        skills: ['Supply Chain Management', 'Logistics', 'Procurement', 'SAP', 'Inventory Management', 'Warehousing', 'Customs', 'ERP', 'Demand Planning'],
        education: ['Bachelor Supply Chain Management', 'Bachelor Business Administration', 'CSCM Certification'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE'],
        perCountry: { 'Egypt': 12, 'Saudi Arabia': 10, 'UAE': 8 }, // 30
    },
    {
        category: 'Banking_Insurance',
        titles: ['Bank Teller', 'Relationship Manager', 'Credit Analyst', 'Branch Manager', 'Insurance Agent', 'Underwriter'],
        skills: ['Banking Operations', 'Credit Analysis', 'Risk Management', 'Financial Analysis', 'Customer Service', 'Sales', 'Compliance', 'KYC', 'Core Banking'],
        education: ['Bachelor Finance', 'Bachelor Commerce', 'MBA Finance'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE'],
        perCountry: { 'Egypt': 12, 'Saudi Arabia': 10, 'UAE': 8 }, // 30
    },

    // ═══════════════════════════════════════════════════════
    //  ✨ BRAND NEW IT SPECIALIZATIONS 
    // ═══════════════════════════════════════════════════════
    {
        category: 'IT_Cybersecurity',
        titles: ['Cybersecurity Analyst', 'Security Engineer', 'Penetration Tester', 'SOC Analyst', 'Information Security Manager', 'Ethical Hacker'],
        skills: ['Network Security', 'Penetration Testing', 'Vulnerability Assessment', 'SIEM', 'Firewalls', 'Incident Response', 'Cryptography', 'Risk Assessment', 'ISO 27001', 'Kali Linux', 'Wireshark', 'Burp Suite'],
        education: ['Bachelor Computer Science', 'CISSP', 'CEH', 'CompTIA Security+'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan'],
        perCountry: { 'Egypt': 15, 'Saudi Arabia': 15, 'UAE': 15, 'Jordan': 5 }, // 50
    },
    {
        category: 'IT_Cloud_Computing',
        titles: ['Cloud Architect', 'Cloud Engineer', 'AWS Solutions Architect', 'Azure Consultant', 'Cloud Security Specialist'],
        skills: ['AWS', 'Microsoft Azure', 'Google Cloud (GCP)', 'Cloud Automation', 'Terraform', 'Kubernetes', 'Docker', 'Serverless', 'IaaS', 'PaaS', 'SaaS', 'Cloud Migration'],
        education: ['Bachelor Computer Science', 'AWS Certified Solutions Architect', 'Microsoft Certified: Azure Administrator', 'Google Cloud Certified'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan'],
        perCountry: { 'Egypt': 15, 'Saudi Arabia': 15, 'UAE': 15, 'Jordan': 5 }, // 50
    },
    {
        category: 'IT_Mobile_Development',
        titles: ['Mobile Developer', 'iOS Developer', 'Android Developer', 'Flutter Developer', 'React Native Developer'],
        skills: ['Swift', 'Kotlin', 'Java', 'Flutter', 'Dart', 'React Native', 'Mobile UI/UX', 'RESTful APIs', 'App Store Deployment', 'Firebase', 'SQLite', 'Core Data'],
        education: ['Bachelor Computer Science', 'Bachelor Software Engineering'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan'],
        perCountry: { 'Egypt': 15, 'Saudi Arabia': 15, 'UAE': 15, 'Jordan': 5 }, // 50
    },
    {
        category: 'IT_QA_Testing',
        titles: ['QA Engineer', 'Software Tester', 'Automation Test Engineer', 'Quality Assurance Analyst', 'SDET'],
        skills: ['Manual Testing', 'Automated Testing', 'Selenium', 'Cypress', 'Playwright', 'Appium', 'JIRA', 'Postman', 'API Testing', 'Test Planning', 'Regression Testing', 'Performance Testing', 'JMeter'],
        education: ['Bachelor Computer Science', 'ISTQB Certified', 'Bachelor Information Technology'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan'],
        perCountry: { 'Egypt': 15, 'Saudi Arabia': 15, 'UAE': 15, 'Jordan': 5 }, // 50
    },
    {
        category: 'IT_Game_Development',
        titles: ['Game Developer', 'Unity Developer', 'Unreal Engine Developer', 'Game Designer', '3D Generalist'],
        skills: ['Unity', 'Unreal Engine', 'C#', 'C++', 'Game Design', '3D Modeling', 'Blender', 'Maya', 'Animation', 'Level Design', 'Shader Graph', 'Multiplayer Networking', 'AR/VR'],
        education: ['Bachelor Computer Science', 'Bachelor Multimedia Design', 'Diploma in Game Development'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Lebanon'],
        perCountry: { 'Egypt': 15, 'Saudi Arabia': 10, 'UAE': 10, 'Lebanon': 5 }, // 40
    },
    {
        category: 'IT_ERP_SAP',
        titles: ['SAP Consultant', 'ERP Project Manager', 'Oracle EBS Consultant', 'Odoo Developer', 'Dynamics 365 Consultant'],
        skills: ['SAP ERP', 'Oracle Apps', 'Odoo', 'Microsoft Dynamics', 'Business Processes', 'ERP Implementation', 'ABAP', 'System Integration', 'Requirements Gathering', 'Data Migration', 'End-user Training'],
        education: ['Bachelor Business Information Systems', 'Bachelor Computer Science', 'SAP Certified', 'Bachelor Accounting'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan'],
        perCountry: { 'Egypt': 10, 'Saudi Arabia': 15, 'UAE': 10, 'Jordan': 5 }, // 40
    },

    // ═══════════════════════════════════════════════════════
    //  ✨ BRAND NEW MENA DOMAINS
    // ═══════════════════════════════════════════════════════
    {
        category: 'Oil_Gas_Energy',
        titles: ['Petroleum Engineer', 'Reservoir Engineer', 'Drilling Engineer', 'Solar Energy Engineer', 'Renewable Energy Specialist', 'Plant Operator'],
        skills: ['Oil & Gas Extraction', 'Drilling Operations', 'Reservoir Simulation', 'Petrel', 'Eclipse', 'Renewable Energy Systems', 'Solar Panels', 'HSE', 'Project Management', 'Energy Efficiency', 'Piping Design'],
        education: ['Bachelor Petroleum Engineering', 'Bachelor Renewable Energy', 'Bachelor Chemical Engineering'],
        countries: ['Saudi Arabia', 'UAE', 'Egypt'],
        perCountry: { 'Saudi Arabia': 20, 'UAE': 10, 'Egypt': 10 }, // 40
    },
    {
        category: 'Telecom_Networks',
        titles: ['Radio Network Planning Engineer', 'Telecom Engineer', 'Network Architect', 'Core Network Engineer', 'Transmission Engineer', 'Fiber Optics Technician'],
        skills: ['2G/3G/4G/5G', 'RF Planning', 'Huawei Equipment', 'Ericsson', 'Nokia', 'Core Network', 'Microwave Transmission', 'Fiber Optics', 'BSS', 'OSS', 'Drive Testing', 'Network Optimization'],
        education: ['Bachelor Telecommunications Engineering', 'Bachelor Electronics Engineering', 'CCNA/CCNP'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan'],
        perCountry: { 'Egypt': 12, 'Saudi Arabia': 12, 'UAE': 10, 'Jordan': 6 }, // 40
    },
    {
        category: 'Construction_Architecture',
        titles: ['Site Manager', 'Architect', 'Senior Architect', 'Construction Manager', 'Quantity Surveyor', 'Interior Designer', 'Urban Planner'],
        skills: ['Architectural Design', 'AutoCAD', 'Revit Architecture', 'BIM', '3ds Max', 'V-Ray', 'Project Construction', 'Estimation', 'BOQ', 'Interior Design', 'Contract Administration', 'Urban Design'],
        education: ['Bachelor Architecture', 'Bachelor Civil Engineering', 'Master Urban Planning'],
        countries: ['Saudi Arabia', 'UAE', 'Egypt', 'Lebanon'],
        perCountry: { 'Saudi Arabia': 15, 'UAE': 10, 'Egypt': 10, 'Lebanon': 5 }, // 40
    },
    {
        category: 'HR_Recruitment',
        titles: ['HR Manager', 'Talent Acquisition Specialist', 'Recruitment Specialist', 'HR Generalist', 'Compensation & Benefits Specialist', 'Training & Development Manager', 'Organizational Development Specialist'],
        skills: ['Talent Acquisition', 'Sourcing', 'Interviewing', 'Employee Relations', 'Performance Management', 'HRIS', 'Workday', 'Payroll', 'Onboarding', 'Labor Law', 'Training Modules', 'KPI Setting'],
        education: ['Bachelor Business Administration', 'Master Human Resources', 'SHRM Certified', 'CIPD Certified'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan'],
        perCountry: { 'Egypt': 12, 'Saudi Arabia': 12, 'UAE': 10, 'Jordan': 6 }, // 40
    },
    {
        category: 'Tourism_Hospitality',
        titles: ['Travel Consultant', 'Tour Guide', 'Hotel Manager', 'Events Manager', 'Guest Relations Manager', 'Ticketing Supervisor', 'Reservation Agent'],
        skills: ['Hospitality Management', 'Amadeus', 'Galileo', 'Opera PMS', 'Customer Satisfaction', 'Tour Planning', 'Event Organizing', 'Tourism Marketing', 'Languages', 'Cultural Knowledge', 'Ticketing'],
        education: ['Bachelor Tourism & Hotels', 'Diploma in Hospitality', 'Bachelor Arts'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan'],
        perCountry: { 'Egypt': 15, 'Saudi Arabia': 10, 'UAE': 10, 'Jordan': 5 }, // 40
    },
    {
        category: 'Pharmacy',
        titles: ['Clinical Pharmacist', 'Retail Pharmacist', 'Medical Representative', 'Regulatory Affairs Specialist', 'Pharmacy Manager', 'Quality Assurance Pharmacist'],
        skills: ['Pharmacology', 'Patient Counseling', 'Drug Interactions', 'Inventory Management', 'Medical Sales', 'Regulatory Compliance', 'FDA Guidelines', 'Clinical Trials', 'Pharmaceutical Formulations', 'Healthcare Marketing'],
        education: ['Bachelor Pharmacy', 'PharmD', 'Master Regulatory Affairs'],
        countries: ['Egypt', 'Saudi Arabia', 'UAE', 'Jordan'],
        perCountry: { 'Egypt': 15, 'Saudi Arabia': 10, 'UAE': 10, 'Jordan': 5 }, // 40
    },
];

// ── Locations ──
const LOCATIONS: Record<string, string[]> = {
    'Egypt': ['Cairo', 'Giza', 'Alexandria', 'New Administrative Capital', '6th October City', 'Nasr City', 'Maadi', 'Heliopolis', 'Smart Village', 'Mansoura', 'Assiut'],
    'Saudi Arabia': ['Riyadh', 'Jeddah', 'Dammam', 'Khobar', 'NEOM', 'Mecca', 'Medina', 'Jubail', 'Yanbu'],
    'UAE': ['Dubai', 'Abu Dhabi', 'Sharjah', 'DIFC', 'Dubai Internet City', 'Dubai Media City', 'Ajman'],
    'Jordan': ['Amman', 'Irbid', 'Aqaba', 'Zarqa'],
    'Lebanon': ['Beirut', 'Tripoli', 'Sidon', 'Jounieh'],
};

const SENIORITY = ['Intern', 'Entry-level', 'Junior', 'Mid-level', 'Senior', 'Lead', 'Manager', 'Director'];

// MENA Company Names
const MENA_COMPANIES: Record<string, string[]> = {
    'Egypt': ['Vodafone Egypt', 'Orange Egypt', 'Etisalat Misr', 'CIB', 'EFG Hermes', 'Orascom Construction', 'SWVL', 'Instabug', 'Valeo Egypt', 'Telecom Egypt', 'Fawry', 'Noon Egypt', 'Jumia Egypt', 'Raya', 'National Bank of Egypt', 'Banque Misr', 'Majid Al Futtaim Egypt', 'PepsiCo Egypt', 'Nestle Egypt', 'P&G Egypt', 'Amazon Egypt', 'Microsoft Egypt', 'IBM Egypt', 'Dell Egypt', 'Accenture Egypt', 'Hassan Allam', 'Arab Contractors', 'Enppi', 'Petrojet', 'Eva Pharma', 'Amoun Pharmaceutical'],
    'Saudi Arabia': ['Saudi Aramco', 'SABIC', 'STC', 'Al Rajhi Bank', 'NEOM', 'Saudi National Bank', 'Noon', 'Jarir', 'Almarai', 'Abdul Latif Jameel', 'Zahid Group', 'KAUST', 'Mobily', 'Zain KSA', 'Al Faisaliah Group', 'Red Sea Global', 'PIF', 'Riyad Bank', 'Bupa Arabia', 'Maaden', 'Saudi Electricity Company'],
    'UAE': ['Emirates Airlines', 'Emaar', 'Dubai Holding', 'ADNOC', 'Etisalat', 'du', 'Emirates NBD', 'Careem', 'Talabat', 'Noon.com', 'Majid Al Futtaim', 'Chalhoub Group', 'Landmark Group', 'Amazon MENA', 'Meta MENA', 'Google Dubai', 'Mashreq Bank', 'DAMAC', 'Jumeirah Group', 'DP World', 'Mubadala'],
    'Jordan': ['Zain Jordan', 'Arab Bank', 'Umniah', 'Hikma Pharmaceuticals', 'KADDB', 'Estarta', 'Mawdoo3', 'Royal Jordanian Airlines', 'Kawar Group'],
    'Lebanon': ['BankMed', 'BLOM Bank', 'CCC (Consolidated Contractors Company)', 'Middle East Airlines', 'Murex', 'Touch Lebanon', 'Alfa Telecom'],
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
                            content: 'You are a CV/resume generator for the MENA job market. Generate realistic English-language resume text. Output ONLY the resume text as a continuous paragraph. No markdown, no headers, no json, no formatting. Include realistic company names from the provided country, dates, specific numeric achievements, relevant skills, and education. Ensure the tone is highly professional.'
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
                currentKeyIndex = (currentKeyIndex + 1) % API_KEYS.length;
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
            currentKeyIndex = (currentKeyIndex + 1) % API_KEYS.length;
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
- Domain: ${job.category.replace(/_/g, ' ')}
- English ONLY (no Arabic script)
- ${yearsExp} years of experience
- The candidate has a generic Arabic name (e.g., Ahmed, Mohammed, Fatima, Youssef, Omar)
- Include real MENA companies like ${comp1}, ${comp2}, or similar regional companies in the work experience section
- Include the following tech/soft skills naturally: ${selectedSkills.join(', ')}
- Education: ${edu}
- Include 2-3 work experiences with dates, job titles, companies, and responsibilities.
- Very Important: Include achievements with SPECIFIC NUMBERS (e.g., "reduced latency by 35%", "managed budget of 2M AED", "led team of 12 engineers").
- Length: 250-400 words.
- Output MUST BE ONE continuous block of text, no line breaks, no markdown, no quotes.`;
}

// ── Main ──
async function main() {
    console.log('══════════════════════════════════════════════════════════');
    console.log('  🚀 Comprehensive Training Data Generator v3 (NVIDIA API)');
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

    // Shuffle tasks to balance generation
    tasks.sort(() => Math.random() - 0.5);

    // Count per category
    const catCounts: Record<string, number> = {};
    for (const t of tasks) catCounts[t.job.category] = (catCounts[t.job.category] || 0) + 1;

    console.log('📊 Generation Plan:');
    const sortedCats = Object.entries(catCounts).sort((a, b) => b[1] - a[1]);
    for (const [cat, count] of sortedCats) {
        console.log(`   ${cat.padEnd(28)} ${count} CVs`);
    }
    console.log(`   ${'─'.repeat(40)}`);
    console.log(`   Total: ${tasks.length} CVs\n`);
    console.log(`📁 Output: ${OUTPUT_FILE}\n`);

    // Resume from existing
    let existingLines: string[] = [];
    let skipCount = 0;
    if (fs.existsSync(OUTPUT_FILE)) {
        existingLines = fs.readFileSync(OUTPUT_FILE, 'utf-8').split('\n').filter(l => l.trim());
        skipCount = existingLines.length > 1 ? existingLines.length - 1 : 0;
        console.log(`📂 Resuming from ${skipCount} existing entries...\n`);
    }
    
    const csvLines: string[] = existingLines.length > 0 ? existingLines : ['Category,Text'];
    let generated = existingLines.length > 0 ? skipCount : 0;
    let failed = 0;

    for (let i = skipCount; i < tasks.length; i++) {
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
