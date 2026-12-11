// ──────────────────────────────────────────────────────────────────────────────
// Layer 3: Local ML Model Predictor
// Provides neural network predictions for CV classification and matching
// Enhanced: ontology-based skill detection, new features, softmax confidence
// ──────────────────────────────────────────────────────────────────────────────

import { lookupSkill } from '@/lib/skill-ontology';

// Feature extraction constants (must match training script)
const TECH_SKILLS = [
    // ── Core Programming & Frameworks ──
    'python', 'javascript', 'java', 'react', 'angular', 'vue', 'node', 'django',
    'flask', 'express', 'mongodb', 'postgresql', 'mysql', 'sql', 'aws', 'azure',
    'docker', 'kubernetes', 'git', 'ci/cd', 'linux', 'html', 'css', 'typescript',
    'php', 'ruby', 'go', 'rust', 'c++', 'c#', '.net', 'spring', 'hibernate',
    'tensorflow', 'pytorch', 'scikit-learn', 'pandas', 'numpy', 'matplotlib',
    'tableau', 'powerbi', 'excel', 'spark', 'hadoop', 'kafka', 'elasticsearch',
    'redis', 'rabbitmq', 'nginx', 'apache', 'terraform', 'ansible', 'jenkins',
    'jira', 'confluence', 'bitbucket', 'github', 'gitlab', 'vscode', 'intellij',
    'eclipse', 'postman', 'selenium', 'junit', 'maven', 'gradle', 'npm', 'yarn',
    'webpack', 'babel', 'sass', 'less', 'bootstrap', 'tailwind', 'materialui',
    'graphql', 'rest', 'soap', 'api', 'microservices', 'serverless', 'lambda',
    // ── MENA Market Additions ──
    'next.js', 'nuxt', 'flutter', 'dart', 'kotlin', 'swift', 'figma',
    'photoshop', 'illustrator', 'indesign', 'after effects', 'premiere',
    'autocad', 'solidworks', 'revit', 'matlab', 'sap', 'oracle', 'erp',
    'quickbooks', 'odoo', 'power bi', 'google ads', 'seo',
    'wordpress', 'shopify', 'hubspot', 'salesforce', 'canva',
    'vmware', 'active directory', 'office 365', 'sharepoint',
    'plc', 'scada', 'etabs', 'primavera',
    'oncology', 'radiotherapy', 'brachytherapy', 'imrt', 'vmat', 'monaco', 'mosaiq', 'treatment planning',
    // ── Medical & Healthcare ──
    'surgery', 'pediatrics', 'cardiology', 'neurology', 'orthopedics', 'gynecology', 'dermatology',
    'psychiatry', 'radiology', 'mri', 'ct scan', 'ultrasound', 'x-ray', 'pathology', 'phlebotomy',
    'pharmacology', 'clinical trials', 'cpr', 'bls', 'acls', 'patient care', 'triage', 'vital signs',
    'emr', 'ehr', 'epic', 'cerner', 'infection control', 'medical coding', 'icd-10', 'hipaa',
];

// Arabic tech skill aliases (mapped during detection)
const TECH_SKILLS_AR: Record<string, string> = {
    'برمجة': 'programming', 'تطوير': 'development', 'قواعد بيانات': 'sql',
    'تعلم آلي': 'machine learning', 'ذكاء اصطناعي': 'ai',
    'تصميم واجهات': 'ui design', 'تطوير واجهات': 'frontend',
    'تطوير تطبيقات': 'mobile development', 'شبكات': 'networking',
    'أمن سيبراني': 'cybersecurity', 'حوسبة سحابية': 'cloud computing',
    'تحليل بيانات': 'data analysis', 'معالجة لغات طبيعية': 'nlp',
    'جراحة': 'surgery', 'تمريض': 'patient care', 'أشعة': 'radiology', 'تحاليل': 'pathology', 'طب أسنان': 'dentistry'
};

const SOFT_SKILLS = [
    'communication', 'leadership', 'teamwork', 'problem solving', 'analytical',
    'creativity', 'time management', 'project management', 'collaboration',
    'presentation', 'negotiation', 'critical thinking', 'adaptability',
    'organization', 'attention to detail', 'multitasking', 'initiative',
    'decision making', 'conflict resolution', 'mentoring', 'coaching',
    // Arabic soft skills (detected in bilingual MENA CVs)
    'تواصل', 'قيادة', 'عمل جماعي', 'حل المشكلات', 'تحليل',
    'إبداع', 'إدارة الوقت', 'إدارة المشاريع', 'تعاون',
    'تفاوض', 'تفكير نقدي', 'مبادرة', 'اتخاذ القرار',
];

const EDUCATION_KEYWORDS: Record<string, string[]> = {
    'phd': ['phd', 'ph.d', 'doctorate', 'doctoral', 'd.phil', 'دكتوراه', 'دكتوراة'],
    'master': ['master', 'mba', 'msc', 'ma', 'ms ', 'm.s', 'm.tech', 'ماجستير', 'ماستر', 'دراسات عليا'],
    'bachelor': ['bachelor', 'bsc', 'ba', 'bs ', 'b.s', 'b.tech', 'btech', 'undergraduate', 'بكالوريوس', 'ليسانس', 'بكلوريوس'],
    'diploma': ['diploma', 'associate', 'certificate', 'certified', 'دبلوم', 'دبلومة', 'شهادة', 'معهد'],
    'high_school': ['high school', 'secondary', 'ged', 'ثانوية', 'ثانوي', 'ثانوية عامة']
};

const EXPERIENCE_PATTERNS = [
    /(\d+)\+?\s*years?\s*(?:of\s*)?experience/i,
    /(\d+)\+?\s*yrs?\s*(?:of\s*)?exp/i,
    /experience\s*:\s*(\d+)\+?\s*years?/i,
    /(\d+)\+?\s*years?\s*(?:in\s*)?(?:software|industry|relevant|professional)/i,
    /(\d+)\+?\s*yrs?\s*(?:of\s*)?(?:relevant|professional|work)/i,
    // Arabic experience patterns
    /(\d+)\+?\s*سن[وة]ات?\s*(?:من\s*)?(?:الخبرة|خبرة)/,
    /خبرة\s*(?:تزيد عن|أكثر من|لمدة)?\s*(\d+)\s*سن[وة]ات?/,
    /(\d+)\+?\s*سنين?\s*خبرة/,
];

const JOB_LEVEL_INDICATORS: Record<string, string[]> = {
    'senior': ['senior', 'sr.', 'lead', 'principal', 'architect', 'staff', 'أول', 'كبير', 'رئيسي', 'قائد'],
    'mid': ['mid', 'intermediate', 'associate', 'متوسط', 'مستوى متوسط'],
    'junior': ['junior', 'jr.', 'entry', 'intern', 'trainee', 'fresh', 'مبتدئ', 'متدرب', 'حديث التخرج', 'تحت التمرين']
};

// Job category groups — Tech/CS specialized only
// Non-tech domains (Finance, Medical, Legal, HR, etc.) removed for speed + accuracy
const CATEGORY_GROUPS = [
    // Core Software
    'IT_Software_Developer',      // Frontend, Backend, Full-Stack
    'IT_DevOps_Infrastructure',   // DevOps, SRE, Platform Eng
    'Data_AI',                    // Data Science, ML, AI, BI, Analytics
    'IT_General',                 // General IT Support, Help Desk
    // Specialized IT
    'IT_Cybersecurity',           // SOC, Penetration Testing, InfoSec
    'IT_Cloud_Computing',         // AWS, Azure, GCP, Cloud Arch
    'IT_Mobile_Development',      // iOS, Android, Flutter, React Native
    'IT_QA_Testing',              // QA Automation, SDET, Manual QA
    'IT_Game_Development',        // Unity, Unreal, Game Design
    'IT_ERP_SAP',                 // SAP, Oracle, Odoo, ERP Systems
    // Adjacent Tech
    'Telecom_Networks',           // Network Eng, Telecom, RF
    'Embedded_IoT',               // Embedded C, Arduino, RTOS, IoT
];

// Domain keywords for feature extraction
const DOMAIN_KEYWORDS: Record<string, string[]> = {
    'software': ['software', 'development', 'programming', 'coding', 'engineering', 'برمجة', 'تطوير', 'مطور', 'مهندس برمجيات'],
    'data': ['data', 'analytics', 'machine learning', 'ai', 'statistics', 'visualization', 'بيانات', 'تحليل', 'ذكاء اصطناعي', 'تعلم آلي'],
    'management': ['management', 'leadership', 'strategy', 'planning', 'operations', 'إدارة', 'قيادة', 'استراتيجية', 'تخطيط', 'عمليات', 'موارد بشرية'],
    'finance': ['finance', 'accounting', 'budget', 'financial', 'audit', 'tax', 'محاسبة', 'مالية', 'ميزانية', 'مراجعة', 'ضرائب'],
    'marketing': ['marketing', 'sales', 'brand', 'customer', 'market research', 'تسويق', 'مبيعات', 'علامة تجارية', 'عملاء', 'تسويق رقمي'],
    'academic': ['research', 'publication', 'thesis', 'university', 'phd', 'postdoc', 'scholar', 'teaching', 'academic', 'science', 'أبحاث', 'رسالة', 'علمي', 'أكاديمي', 'دكتوراه']
};

// Category-specific keywords for direct matching — Tech/CS only
const CATEGORY_KEYWORDS: Record<string, string[]> = {
    'IT_Software_Developer': [
        'software engineer', 'developer', 'web developer', 'full stack', 'frontend', 'backend',
        'application developer', 'react developer', 'angular', 'node.js', 'python developer',
        'java developer', 'full-stack', 'مطور', 'مهندس برمجيات', 'مطور ويب',
    ],
    'IT_DevOps_Infrastructure': [
        'devops', 'infrastructure', 'system admin', 'cloud engineer', 'sre', 'site reliability',
        'platform engineer', 'sysadmin', 'ci/cd', 'kubernetes', 'docker', 'terraform',
        'مهندس شبكات', 'مدير أنظمة', 'مهندس بنية تحتية',
    ],
    'Data_AI': [
        'data scientist', 'data analyst', 'machine learning', 'artificial intelligence', 'deep learning',
        'nlp', 'data engineer', 'bi analyst', 'business intelligence', 'analytics engineer',
        'power bi', 'tableau', 'llm', 'mlops', 'feature engineering',
        'محلل بيانات', 'عالم بيانات', 'مهندس تعلم آلي', 'ذكاء اصطناعي', 'تعلم عميق',
    ],
    'IT_General': [
        'it support', 'help desk', 'technical support', 'support specialist', 'troubleshooting',
        'دعم فني', 'مختبر جودة',
    ],
    'IT_Cybersecurity': [
        'cybersecurity', 'security engineer', 'penetration tester', 'soc analyst',
        'information security', 'ethical hacker', 'vulnerability assessment', 'firewall', 'siem',
        'devsecops', 'cissp', 'ceh', 'أمن سيبراني', 'مهندس أمن', 'أمن معلومات',
    ],
    'IT_Cloud_Computing': [
        'cloud architect', 'cloud engineer', 'aws', 'azure', 'gcp', 'cloud migration',
        'serverless', 'iaas', 'paas', 'cloudformation', 'eks', 'ecs',
        'حوسبة سحابية', 'مهندس سحابي', 'معماري سحابي',
    ],
    'IT_Mobile_Development': [
        'mobile developer', 'ios developer', 'android developer', 'flutter', 'react native',
        'swift', 'kotlin', 'swiftui', 'expo',
        'مطور تطبيقات', 'مطور اندرويد', 'مطور ايفون', 'مطور موبايل',
    ],
    'IT_QA_Testing': [
        'qa engineer', 'software tester', 'automation test', 'quality assurance',
        'sdet', 'selenium', 'cypress', 'playwright', 'jest', 'junit', 'tdd', 'bdd',
        'اختبار برمجيات', 'مهندس جودة', 'مختبر برمجيات',
    ],
    'IT_Game_Development': [
        'game developer', 'unity', 'unreal engine', 'game designer', '3d modeling',
        'مطور ألعاب', 'تصميم ألعاب', 'مبرمج ألعاب',
    ],
    'IT_ERP_SAP': [
        'sap consultant', 'erp manager', 'oracle ebs', 'odoo', 'dynamics 365',
        'abap', 'system integration', 'sap hana', 'workday', 'netsuite',
        'مستشار ساب', 'نظام تخطيط موارد المؤسسات', 'مستشار أنظمة',
    ],
    'Telecom_Networks': [
        'telecom engineer', 'network architect', 'core network', 'transmission engineer',
        'fiber optics', 'rf planning', 'ccna', 'ccnp', 'cisco', 'routing', 'switching',
        'مهندس اتصالات', 'شبكات ألياف ضوئية', 'مهندس شبكات',
    ],
    'Embedded_IoT': [
        'embedded engineer', 'embedded systems', 'firmware engineer', 'iot developer',
        'arduino', 'raspberry pi', 'stm32', 'rtos', 'microcontroller', 'fpga', 'plc', 'scada',
        'مهندس أنظمة مدمجة', 'مهندس إنترنت الأشياء', 'مبرمج مايكروكونترولر',
    ],
};

// ── Feature Extraction ─────────────────────────────────────────────────────

// ── Feature Extraction ─────────────────────────────────────────────────────

export interface MlFeatures {
    techSkillsCount: number;
    techSkillsDensity: number;
    softSkillsCount: number;
    educationLevel: number;
    yearsExperience: number;
    seniorityLevel: number;
    wordCount: number;
    charCount: number;
    avgWordLength: number;
    hasEducation: number;
    hasExperience: number;
    hasSkills: number;
    hasProjects: number;
    hasCertifications: number;
    softwareMentions: number;
    dataMentions: number;
    managementMentions: number;
    financeMentions: number;
    marketingMentions: number;
    academicMentions: number;
    categoryKeywordScores: Record<string, number>;
    // ── Enhanced features (ontology-based) ──
    ontologyVerifiedSkillsCount: number;   // skills verified via lookupSkill (not just includes)
    ontologySkillDensity: number;          // verified skills / total words
    domainClarityScore: number;            // 0-100 from Domain Clarity module
    preferredSkillsMatch: number;          // 0-100 preferred skills match percent
    ruleBridgeScore: number;               // 0-100 from Rule-Based Semantic Bridge
    healthcareMentions: number;            // new domain signal
    legalMentions: number;                 // new domain signal
    engineeringMentions: number;           // new domain signal
}

export function extractMlFeatures(text: string): MlFeatures {
    const textLower = text.toLowerCase();
    const words = text.split(/\s+/);
    
    // 1. Tech skills (English primary + Arabic aliases)
    let techSkillsCount = TECH_SKILLS.filter(skill => textLower.includes(skill)).length;
    // Also count Arabic tech skill mentions
    for (const arSkill of Object.keys(TECH_SKILLS_AR)) {
        if (text.includes(arSkill)) techSkillsCount++;
    }
    const techSkillsDensity = techSkillsCount / Math.max(words.length, 1) * 100;

    // 1b. Ontology-verified skills (more accurate than includes)
    const cleanText = text
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[^a-z0-9\u0600-\u06FF\s+#./_-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const cleanWords = cleanText.split(' ').filter(w => w.length > 1);
    const ontologyVerified = new Set<string>();
    for (let n = 1; n <= 5; n++) {
        for (let i = 0; i <= cleanWords.length - n; i++) {
            const ngram = cleanWords.slice(i, i + n).join(' ');
            const canonical = lookupSkill(ngram);
            if (canonical) ontologyVerified.add(canonical);
        }
    }
    const ontologyVerifiedSkillsCount = ontologyVerified.size;
    const ontologySkillDensity = ontologyVerifiedSkillsCount / Math.max(words.length, 1) * 100;
    
    // 2. Soft skills (English + Arabic)
    const softSkillsCount = SOFT_SKILLS.filter(skill => textLower.includes(skill) || text.includes(skill)).length;
    
    // 3. Education level
    let educationLevel = 0;
    for (const [level, keywords] of Object.entries(EDUCATION_KEYWORDS)) {
        for (const kw of keywords) {
            if (textLower.includes(kw)) {
                educationLevel = { 'high_school': 1, 'diploma': 2, 'bachelor': 3, 'master': 4, 'phd': 5 }[level] || 0;
                break;
            }
        }
        if (educationLevel > 0) break;
    }
    
    // 4. Years of experience (English + Arabic patterns)
    let yearsExperience = 0;
    for (const pattern of EXPERIENCE_PATTERNS) {
        const match = textLower.match(pattern) || text.match(pattern);
        if (match) {
            yearsExperience = Math.min(parseInt(match[1]), 30);
            break;
        }
    }
    
    // 5. Seniority level (English lowercase + Arabic original text)
    let seniorityLevel = 0;
    for (const [level, indicators] of Object.entries(JOB_LEVEL_INDICATORS)) {
        for (const ind of indicators) {
            if (textLower.includes(ind) || text.includes(ind)) {
                seniorityLevel = { 'junior': 1, 'mid': 2, 'senior': 3 }[level] || 0;
                break;
            }
        }
        if (seniorityLevel > 0) break;
    }
    
    // 6. Document metrics
    const wordCount = words.length;
    const charCount = text.length;
    const avgWordLength = wordCount > 0 
        ? words.reduce((sum, w) => sum + w.length, 0) / wordCount 
        : 0;
    
    // 7. Section presence
    const sections = {
        'hasEducation': ['education', 'academic', 'degree', 'university', 'college', 'school', 'التعليم', 'جامعة', 'كلية', 'بكالوريوس', 'ماجستير', 'دكتوراه'],
        'hasExperience': ['experience', 'employment', 'work history', 'career', 'professional', 'الخبرات', 'خبرة', 'الخبرة العملية', 'الوظائف', 'العمل'],
        'hasSkills': ['skills', 'technologies', 'tools', 'expertise', 'competencies', 'المهارات', 'مهارات', 'التقنيات', 'الأدوات'],
        'hasProjects': ['projects', 'portfolio', 'github', 'contributions', 'المشاريع', 'مشاريع', 'أعمال سابقة'],
        'hasCertifications': ['certifications', 'certificates', 'awards', 'licenses', 'الشهادات', 'شهادات', 'دورات', 'تدريب']
    };
    
    const hasEducation = sections.hasEducation.some(kw => textLower.includes(kw) || text.includes(kw)) ? 1 : 0;
    const hasExperience = sections.hasExperience.some(kw => textLower.includes(kw) || text.includes(kw)) ? 1 : 0;
    const hasSkills = sections.hasSkills.some(kw => textLower.includes(kw) || text.includes(kw)) ? 1 : 0;
    const hasProjects = sections.hasProjects.some(kw => textLower.includes(kw) || text.includes(kw)) ? 1 : 0;
    const hasCertifications = sections.hasCertifications.some(kw => textLower.includes(kw) || text.includes(kw)) ? 1 : 0;
    
    // 8. Domain mentions
    const countMentions = (keywords: string[]) => 
        keywords.reduce((sum, kw) => sum + (textLower.match(new RegExp(kw, 'g')) || []).length, 0);

    // 9. New domain signals
    const HEALTHCARE_KEYWORDS = ['doctor', 'nurse', 'medical', 'hospital', 'clinical', 'patient', 'pharmacy', 'pharmacist', 'healthcare', 'طبيب', 'ممرض', 'صيدلي', 'رعاية صحية', 'oncology', 'radiotherapy', 'brachytherapy'];
    const LEGAL_KEYWORDS = ['lawyer', 'attorney', 'legal', 'law', 'litigation', 'compliance', 'contract', 'محامي', 'قانون', 'محاماة', 'امتثال'];
    const ENGINEERING_KEYWORDS = ['civil engineer', 'mechanical', 'electrical engineer', 'petroleum', 'construction', 'architect', 'autocad', 'revit', 'مهندس مدني', 'مهندس ميكانيكا', 'مهندس كهرباء', 'مهندس بترول', 'معماري'];

    const healthcareMentions = countMentions(HEALTHCARE_KEYWORDS);
    const legalMentions = countMentions(LEGAL_KEYWORDS);
    const engineeringMentions = countMentions(ENGINEERING_KEYWORDS);

    return {
        techSkillsCount,
        techSkillsDensity,
        softSkillsCount,
        educationLevel,
        yearsExperience,
        seniorityLevel,
        wordCount,
        charCount,
        avgWordLength,
        hasEducation,
        hasExperience,
        hasSkills,
        hasProjects,
        hasCertifications,
        softwareMentions: countMentions(DOMAIN_KEYWORDS.software),
        dataMentions: countMentions(DOMAIN_KEYWORDS.data),
        managementMentions: countMentions(DOMAIN_KEYWORDS.management),
        financeMentions: countMentions(DOMAIN_KEYWORDS.finance),
        marketingMentions: countMentions(DOMAIN_KEYWORDS.marketing),
        academicMentions: countMentions(DOMAIN_KEYWORDS.academic),
        categoryKeywordScores: Object.fromEntries(
            Object.entries(CATEGORY_KEYWORDS).map(([cat, kws]) => [
                cat,
                kws.reduce((s, kw) => s + (textLower.includes(kw) || text.includes(kw) ? 1 : 0), 0)
            ])
        ),
        ontologyVerifiedSkillsCount,
        ontologySkillDensity,
        domainClarityScore: 0,       // populated externally
        preferredSkillsMatch: 0,     // populated externally
        ruleBridgeScore: 0,          // populated externally
        healthcareMentions,
        legalMentions,
        engineeringMentions,
    };
}

// ── Heuristic-based classification (until we integrate TensorFlow.js) ────────

export interface MlPrediction {
    predictedCategory: string;
    confidence: number;
    allScores: Record<string, number>;
    features: MlFeatures;
    /** Top 3 predicted categories with softmax confidence */
    top3Categories: Array<{ category: string; confidence: number }>;
}

const LEARNED_WEIGHTS: Record<string, number[]> = {
    // Format: [techSkills, softSkills, education, experience, seniority,
    //          hasEdu, hasExp, hasSkills, hasProjects, hasCerts,
    //          softwareMentions, dataMentions, mgmtMentions, financeMentions, marketingMentions,
    //          academicMentions, categoryKeywordBoost]
    'IT_Software_Developer':     [1.52, 1.03, 0.87, 0.50, 5.00, 0.00, 0.00, 1.21, 0.72, 0.00, 2.91, 1.00, 0.00, 0.63, 0.00, 0.76, 8.33],
    'IT_DevOps_Infrastructure':  [2.20, 0.00, 0.00, 0.80, 3.76, 0.47, 0.00, 2.11, 0.00, 4.77, 2.12, 0.88, 0.05, 0.00, 0.00, 0.00, 7.82],
    'Data_AI':                   [1.50, 0.00, 3.00, 0.50, 1.53, 0.00, 0.00, 1.00, 1.93, 0.00, 0.10, 5.00, 0.00, 0.84, 0.12, 0.40, 8.04],
    'Finance_Accounting':        [0.31, 0.73, 2.85, 0.18, 0.64, 2.45, 0.51, 0.55, 1.65, 1.44, 1.32, 0.00, 0.00, 4.87, 0.00, 0.00, 8.56],
    'Business_Management':       [0.30, 1.95, 1.00, 1.00, 3.88, 0.17, 0.00, 0.00, 0.00, 0.49, 0.69, 0.02, 4.36, 0.41, 0.00, 0.20, 8.96],
    'Engineering_Technical':     [1.84, 0.50, 3.00, 0.70, 1.99, 1.67, 0.77, 0.98, 0.56, 2.10, 1.41, 0.70, 0.00, 0.72, 0.00, 0.17, 8.24],
    'Sales_Marketing':           [0.24, 2.00, 0.00, 0.50, 1.00, 2.36, 0.00, 0.36, 0.00, 0.00, 0.00, 0.62, 0.00, 0.00, 5.00, 0.00, 8.00],
    'Creative_Design':           [1.77, 2.30, 1.03, 1.22, 1.00, 0.00, 0.94, 0.39, 3.00, 0.00, 0.00, 0.00, 0.19, 0.64, 0.83, 0.00, 9.20],
    'Legal':                     [0.00, 0.50, 3.81, 0.00, 2.52, 0.00, 0.00, 0.00, 0.00, 0.97, 0.20, 0.00, 0.00, 0.00, 0.77, 1.12, 8.56],
    'Education':                 [0.00, 0.49, 2.20, 0.00, 1.00, 2.05, 0.00, 0.00, 0.69, 1.87, 0.00, 0.00, 0.00, 0.21, 0.00, 2.59, 8.00],
    'Healthcare_Fitness':        [0.05, 1.10, 2.74, 0.00, 1.51, 0.00, 1.32, 0.58, 0.00, 2.86, 0.90, 0.00, 0.53, 0.00, 0.00, 1.62, 8.00],
    'Automotive_Aviation':       [1.50, 0.31, 1.00, 1.00, 2.49, 0.00, 0.90, 0.82, 0.29, 1.30, 1.08, 0.98, 0.00, 0.84, 0.08, 0.00, 8.00],
    'Food_Beverage':             [0.20, 2.23, 0.50, 0.36, 1.12, 2.41, 0.00, 1.68, 0.32, 1.12, 1.08, 0.00, 0.36, 0.83, 0.00, 2.47, 9.31],
    'IT_General':                [0.03, 3.25, 2.21, 0.00, 0.00, 0.53, 0.84, 1.67, 0.17, 0.38, 1.02, 0.00, 1.31, 0.81, 0.61, 1.47, 5.64],
    'Customer_Service':          [1.25, 1.76, 0.61, 1.05, 1.00, 0.00, 0.00, 0.42, 0.54, 0.00, 0.00, 0.68, 1.40, 0.62, 0.63, 0.00, 8.00],
    'Media_Communications':      [0.30, 1.32, 2.60, 0.41, 1.30, 2.23, 0.00, 0.00, 1.04, 0.78, 0.80, 0.00, 0.25, 0.00, 2.00, 0.00, 10.33],
    'Real_Estate':               [0.00, 2.10, 1.50, 0.94, 2.00, 0.94, 1.77, 0.00, 0.00, 0.45, 1.56, 2.34, 1.00, 2.10, 1.28, 0.00, 7.89],
    'Supply_Chain_Logistics':    [0.50, 1.11, 1.30, 0.58, 2.50, 1.15, 2.23, 0.00, 0.00, 1.76, 0.31, 0.35, 2.25, 0.54, 0.00, 1.10, 8.00],
    'Banking_Insurance':         [0.30, 0.81, 2.08, 1.37, 1.98, 1.34, 1.00, 0.00, 0.83, 2.00, 0.00, 0.00, 0.09, 2.83, 0.00, 1.30, 8.08],
    'IT_Cybersecurity':          [0.91, 1.91, 1.57, 0.24, 1.50, 0.90, 0.88, 0.42, 0.55, 4.57, 1.50, 0.99, 0.95, 0.62, 0.86, 1.60, 8.83],
    'IT_Cloud_Computing':        [1.56, 2.25, 1.21, 0.20, 0.93, 0.06, 1.25, 0.81, 0.00, 2.06, 3.10, 0.00, 0.42, 1.24, 1.48, 1.68, 8.00],
    'IT_Mobile_Development':     [1.91, 1.21, 0.02, 1.25, 0.00, 1.40, 1.73, 0.00, 1.04, 0.00, 1.81, 0.90, 0.48, 0.73, 0.48, 0.23, 8.32],
    'IT_QA_Testing':             [0.36, 0.00, 0.63, 0.61, 0.07, 0.99, 0.00, 1.63, 0.00, 0.00, 1.84, 0.00, 0.00, 0.00, 1.06, 0.27, 6.27],
    'IT_Game_Development':       [1.90, 1.03, 0.00, 1.25, 1.11, 1.71, 1.53, 1.28, 3.65, 0.00, 1.73, 0.00, 1.50, 0.00, 0.15, 1.64, 8.91],
    'IT_ERP_SAP':                [0.00, 1.58, 1.04, 0.73, 2.18, 0.00, 0.15, 0.06, 0.77, 2.09, 1.20, 1.14, 1.02, 0.05, 1.07, 0.00, 7.87],
    'Oil_Gas_Energy':            [0.47, 1.89, 1.18, 0.95, 1.97, 1.04, 0.04, 0.83, 0.23, 0.00, 0.06, 0.48, 0.46, 0.32, 1.17, 1.32, 5.50],
    'Telecom_Networks':          [1.50, 1.26, 1.36, 0.61, 0.52, 2.21, 0.00, 0.00, 0.89, 1.00, 0.00, 0.00, 0.92, 0.63, 0.00, 0.75, 8.03],
    'Construction_Architecture': [1.35, 0.00, 1.03, 0.56, 0.60, 1.00, 0.98, 1.27, 0.51, 2.85, 1.61, 0.00, 4.83, 1.25, 0.00, 0.85, 9.50],
    'HR_Recruitment':            [0.82, 3.38, 0.00, 0.00, 2.48, 0.00, 0.00, 0.95, 1.04, 0.95, 1.83, 0.00, 2.00, 1.69, 0.90, 0.00, 6.73],
    'Tourism_Hospitality':       [0.86, 1.84, 1.19, 0.00, 2.10, 0.00, 0.00, 1.68, 0.00, 0.00, 1.27, 0.00, 0.46, 0.05, 0.00, 1.59, 6.41],
    'Pharmacy':                  [0.00, 1.44, 3.30, 0.26, 0.51, 0.40, 1.76, 0.00, 0.00, 1.21, 0.60, 0.81, 0.50, 0.00, 1.42, 0.48, 10.75]
};

export function predictCategoryHeuristic(features: MlFeatures): MlPrediction {
    const scores: Record<string, number> = {};
    
    CATEGORY_GROUPS.forEach(category => {
        const w = LEARNED_WEIGHTS[category];
        if (!w) { scores[category] = 0; return; }
        
        // Original 17 features
        const baseScore =
            features.techSkillsCount * w[0] +
            features.softSkillsCount * w[1] +
            features.educationLevel * w[2] +
            features.yearsExperience * w[3] +
            features.seniorityLevel * w[4] +
            features.hasEducation * w[5] +
            features.hasExperience * w[6] +
            features.hasSkills * w[7] +
            features.hasProjects * w[8] +
            features.hasCertifications * w[9] +
            features.softwareMentions * w[10] +
            features.dataMentions * w[11] +
            features.managementMentions * w[12] +
            features.financeMentions * w[13] +
            features.marketingMentions * w[14] +
            features.academicMentions * w[15] +
            (features.categoryKeywordScores[category] || 0) * w[16];

        // New enhanced features: ontology-verified skills boost
        const ontologyBoost = features.ontologyVerifiedSkillsCount * 0.5;

        // Domain-specific boosts from new features
        const domainBoost =
            features.healthcareMentions * 2.0 * (category === 'Healthcare_Fitness' || category === 'Pharmacy' ? 1 : 0.1) +
            features.legalMentions * 2.5 * (category === 'Legal' ? 1 : 0.1) +
            features.engineeringMentions * 2.0 * (category === 'Engineering_Technical' || category === 'Construction_Architecture' || category === 'Oil_Gas_Energy' ? 1 : 0.1);

        // Domain clarity and bridge signals (populated externally, default 0)
        const clarityBoost = features.domainClarityScore * 0.02;
        const bridgeBoost = features.ruleBridgeScore * 0.01;

        scores[category] = baseScore + ontologyBoost + domainBoost + clarityBoost + bridgeBoost;
    });
    
    // ── Softmax normalization for confidence ──────────────────────────────
    const maxScore = Math.max(...Object.values(scores));
    const temperature = Math.max(maxScore * 0.1, 1); // adaptive temperature
    const expScores: Record<string, number> = {};
    let expSum = 0;
    for (const [cat, score] of Object.entries(scores)) {
        const expVal = Math.exp((score - maxScore) / temperature); // numerical stability
        expScores[cat] = expVal;
        expSum += expVal;
    }
    const softmaxScores: Record<string, number> = {};
    for (const [cat, expVal] of Object.entries(expScores)) {
        softmaxScores[cat] = expVal / expSum;
    }

    // ── Min-max normalized scores (legacy compatibility) ──────────────────
    const minScore = Math.min(...Object.values(scores));
    const range = maxScore - minScore || 1;
    const normalizedScores: Record<string, number> = {};
    for (const [cat, score] of Object.entries(scores)) {
        normalizedScores[cat] = (score - minScore) / range;
    }

    // ── Top-3 categories with softmax confidence ─────────────────────────
    const sortedBySoftmax = Object.entries(softmaxScores)
        .sort((a, b) => b[1] - a[1]);
    const top3Categories = sortedBySoftmax.slice(0, 3).map(([cat, conf]) => ({
        category: cat,
        confidence: Math.round(conf * 100),
    }));

    const predictedCategory = top3Categories[0].category;
    const confidence = top3Categories[0].confidence;
    
    return {
        predictedCategory,
        confidence,
        allScores: normalizedScores,
        features,
        top3Categories,
    };
}

// ── CV-Job Matching Score ───────────────────────────────────────────────────

export interface MatchScoreResult {
    overallScore: number;
    categoryMatch: number;
    skillMatch: number;
    experienceMatch: number;
    educationMatch: number;
    mlConfidence: number;
    mlPrediction: MlPrediction;
    /** Rule-Based Semantic Bridge contribution */
    bridgeScore: number;
    /** Preferred skills match contribution */
    preferredMatch: number;
}

export function calculateMlMatchScore(
    cvText: string,
    jdText: string,
    existingScore: number,
    domainClarityScore?: number,
    preferredSkillsMatchPercent?: number,
    ruleBridgeScore?: number,
): MatchScoreResult {
    const cvFeatures = extractMlFeatures(cvText);
    const jdFeatures = extractMlFeatures(jdText);

    // Inject externally-computed signals into features
    cvFeatures.domainClarityScore = domainClarityScore ?? 0;
    cvFeatures.preferredSkillsMatch = preferredSkillsMatchPercent ?? 0;
    cvFeatures.ruleBridgeScore = ruleBridgeScore ?? 0;

    const mlPrediction = predictCategoryHeuristic(cvFeatures);
    const jdPrediction = predictCategoryHeuristic(jdFeatures);
    
    // Category match: exact = 100, top-3 overlap = 80+, partial = scaled
    const cvTop3 = mlPrediction.top3Categories.map(t => t.category);
    let categoryMatch = 60;
    if (mlPrediction.predictedCategory === jdPrediction.predictedCategory) {
        categoryMatch = 100;
    } else if (cvTop3.includes(jdPrediction.predictedCategory)) {
        categoryMatch = 80;
    } else {
        categoryMatch = 60 + (mlPrediction.allScores[jdPrediction.predictedCategory] || 0) * 40;
    }
    
    // Skill match: use ontology-verified skills instead of simple includes
    const cvOntologySkills = new Set<string>();
    const cvClean = cvText.normalize('NFKC').toLowerCase().replace(/[^a-z0-9\u0600-\u06FF\s+#./_-]/g, ' ').replace(/\s+/g, ' ').trim();
    const cvCleanWords = cvClean.split(' ').filter(w => w.length > 1);
    for (let n = 1; n <= 5; n++) {
        for (let i = 0; i <= cvCleanWords.length - n; i++) {
            const canonical = lookupSkill(cvCleanWords.slice(i, i + n).join(' '));
            if (canonical) cvOntologySkills.add(canonical);
        }
    }
    const jdOntologySkills = new Set<string>();
    const jdClean = jdText.normalize('NFKC').toLowerCase().replace(/[^a-z0-9\u0600-\u06FF\s+#./_-]/g, ' ').replace(/\s+/g, ' ').trim();
    const jdCleanWords = jdClean.split(' ').filter(w => w.length > 1);
    for (let n = 1; n <= 5; n++) {
        for (let i = 0; i <= jdCleanWords.length - n; i++) {
            const canonical = lookupSkill(jdCleanWords.slice(i, i + n).join(' '));
            if (canonical) jdOntologySkills.add(canonical);
        }
    }
    const commonOntologySkills = [...cvOntologySkills].filter(s => jdOntologySkills.has(s));
    const skillMatch = jdOntologySkills.size > 0 
        ? Math.round((commonOntologySkills.length / jdOntologySkills.size) * 100)
        : 70;
    
    const expDiff = Math.abs(cvFeatures.yearsExperience - jdFeatures.yearsExperience);
    const experienceMatch = Math.max(0, 100 - expDiff * 10);
    
    const eduDiff = Math.abs(cvFeatures.educationLevel - jdFeatures.educationLevel);
    const educationMatch = Math.max(50, 100 - eduDiff * 15);
    
    const mlConfidence = mlPrediction.confidence;

    // Bridge score (from Rule-Based Semantic Bridge, 0-100)
    const bridgeScore = ruleBridgeScore ?? 0;

    // Preferred skills match (0-100)
    const preferredMatch = preferredSkillsMatchPercent ?? 0;

    // New weight distribution:
    // skillMatch 30%, categoryMatch 20%, experienceMatch 15%,
    // educationMatch 10%, bridgeScore 15%, mlConfidence 10%
    const overallScore = Math.round(
        skillMatch * 0.30 +
        categoryMatch * 0.20 +
        experienceMatch * 0.15 +
        educationMatch * 0.10 +
        bridgeScore * 0.15 +
        mlConfidence * 0.10
    );
    
    return {
        overallScore,
        categoryMatch,
        skillMatch,
        experienceMatch,
        educationMatch,
        mlConfidence,
        mlPrediction,
        bridgeScore,
        preferredMatch,
    };
}