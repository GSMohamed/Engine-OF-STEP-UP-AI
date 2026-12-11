/**
 * ──────────────────────────────────────────────────────────────────────
 *  Train ML Predictor v3 — Optimize Heuristic Weights from Data
 *  Strategy: Keep the heuristic scoring structure, but optimize the
 *  numeric weights using hill-climbing on the training data.
 *  This approach preserves the 85% baseline and improves from there.
 * ──────────────────────────────────────────────────────────────────────
 *
 *  Usage:
 *    npx tsx scripts/train-ml-predictor.ts
 * ──────────────────────────────────────────────────────────────────────
 */

import * as fs from 'fs';
import * as path from 'path';

// ── Constants (mirrored from ml-predictor.ts) ──

const TECH_SKILLS = [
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
    'next.js', 'nuxt', 'flutter', 'dart', 'kotlin', 'swift', 'figma',
    'photoshop', 'illustrator', 'indesign', 'after effects', 'premiere',
    'autocad', 'solidworks', 'revit', 'matlab', 'sap', 'oracle', 'erp',
    'quickbooks', 'odoo', 'power bi', 'google ads', 'seo',
    'wordpress', 'shopify', 'hubspot', 'salesforce', 'canva',
    'vmware', 'active directory', 'office 365', 'sharepoint',
    'plc', 'scada', 'etabs', 'primavera',
];

const TECH_SKILLS_AR: Record<string, string> = {
    'برمجة': 'programming', 'تطوير': 'development', 'قواعد بيانات': 'sql',
    'تعلم آلي': 'machine learning', 'ذكاء اصطناعي': 'ai',
    'تصميم واجهات': 'ui design', 'تطوير واجهات': 'frontend',
    'تطوير تطبيقات': 'mobile development', 'شبكات': 'networking',
    'أمن سيبراني': 'cybersecurity', 'حوسبة سحابية': 'cloud computing',
    'تحليل بيانات': 'data analysis', 'معالجة لغات طبيعية': 'nlp',
};

const SOFT_SKILLS = [
    'communication', 'leadership', 'teamwork', 'problem solving', 'analytical',
    'creativity', 'time management', 'project management', 'collaboration',
    'presentation', 'negotiation', 'critical thinking', 'adaptability',
    'organization', 'attention to detail', 'multitasking', 'initiative',
    'decision making', 'conflict resolution', 'mentoring', 'coaching',
    'تواصل', 'قيادة', 'عمل جماعي', 'حل المشكلات', 'تحليل',
    'إبداع', 'إدارة الوقت', 'إدارة المشاريع', 'تعاون',
    'تفاوض', 'تفكير نقدي', 'مبادرة', 'اتخاذ القرار',
];

const EDUCATION_KEYWORDS: Record<string, string[]> = {
    'phd': ['phd', 'ph.d', 'doctorate', 'doctoral', 'd.phil', 'دكتوراه', 'دكتوراة'],
    'master': ['master', 'mba', 'msc', 'ma', 'ms ', 'm.s', 'm.tech', 'ماجستير', 'ماستر', 'دراسات عليا'],
    'bachelor': ['bachelor', 'bsc', 'ba', 'bs ', 'b.s', 'b.tech', 'btech', 'undergraduate', 'بكالوريوس', 'ليسانس', 'بكلوريوس'],
    'diploma': ['diploma', 'associate', 'certificate', 'certified', 'دبلوم', 'دبلومة', 'شهادة', 'معهد'],
    'high_school': ['high school', 'secondary', 'ged', 'ثانوية', 'ثانوي', 'ثانوية عامة'],
};

const EXPERIENCE_PATTERNS = [
    /(\d+)\+?\s*years?\s*(?:of\s*)?experience/i,
    /(\d+)\+?\s*yrs?\s*(?:of\s*)?exp/i,
    /experience\s*:\s*(\d+)\+?\s*years?/i,
    /(\d+)\+?\s*years?\s*(?:in\s*)?(?:software|industry|relevant|professional)/i,
    /(\d+)\+?\s*yrs?\s*(?:of\s*)?(?:relevant|professional|work)/i,
    /(\d+)\+?\s*سن[وة]ات?\s*(?:من\s*)?(?:الخبرة|خبرة)/,
    /خبرة\s*(?:تزيد عن|أكثر من|لمدة)?\s*(\d+)\s*سن[وة]ات?/,
    /(\d+)\+?\s*سنين?\s*خبرة/,
];

const JOB_LEVEL_INDICATORS: Record<string, string[]> = {
    'senior': ['senior', 'sr.', 'lead', 'principal', 'architect', 'staff', 'أول', 'كبير', 'رئيسي', 'قائد'],
    'mid': ['mid', 'intermediate', 'associate', 'متوسط', 'مستوى متوسط'],
    'junior': ['junior', 'jr.', 'entry', 'intern', 'trainee', 'fresh', 'مبتدئ', 'متدرب', 'حديث التخرج', 'تحت التمرين'],
};

const DOMAIN_KEYWORDS: Record<string, string[]> = {
    'software': ['software', 'development', 'programming', 'coding', 'engineering', 'برمجة', 'تطوير', 'مطور', 'مهندس برمجيات'],
    'data': ['data', 'analytics', 'machine learning', 'ai', 'statistics', 'visualization', 'بيانات', 'تحليل', 'ذكاء اصطناعي', 'تعلم آلي'],
    'management': ['management', 'leadership', 'strategy', 'planning', 'operations', 'إدارة', 'قيادة', 'استراتيجية', 'تخطيط', 'عمليات', 'موارد بشرية'],
    'finance': ['finance', 'accounting', 'budget', 'financial', 'audit', 'tax', 'محاسبة', 'مالية', 'ميزانية', 'مراجعة', 'ضرائب'],
    'marketing': ['marketing', 'sales', 'brand', 'customer', 'market research', 'تسويق', 'مبيعات', 'علامة تجارية', 'عملاء', 'تسويق رقمي'],
    'academic': ['research', 'publication', 'thesis', 'university', 'phd', 'postdoc', 'scholar', 'teaching', 'academic', 'science', 'أبحاث', 'رسالة', 'علمي', 'أكاديمي', 'دكتوراه']
};

// ── Additional category-specific keywords (NEW) ──
const CATEGORY_KEYWORDS: Record<string, string[]> = {
    'IT_Software_Developer': ['software engineer', 'developer', 'web developer', 'full stack', 'frontend', 'backend', 'mobile developer', 'react', 'angular', 'node.js', 'مطور', 'مهندس برمجيات', 'full-stack', 'application developer'],
    'IT_DevOps_Infrastructure': ['devops', 'infrastructure', 'system admin', 'cloud engineer', 'network engineer', 'sre', 'site reliability', 'platform engineer', 'sysadmin', 'مهندس شبكات', 'مدير أنظمة'],
    'Data_AI': ['data scientist', 'data analyst', 'machine learning', 'artificial intelligence', 'deep learning', 'nlp', 'data engineer', 'bi analyst', 'محلل بيانات', 'عالم بيانات', 'مهندس تعلم آلي'],
    'Finance_Accounting': ['accountant', 'accounting', 'finance', 'financial analyst', 'auditor', 'bookkeeper', 'tax', 'cpa', 'cma', 'payroll', 'محاسب', 'محلل مالي', 'مراجع حسابات', 'مدير مالي'],
    'Business_Management': ['project manager', 'business development', 'operations manager', 'hr manager', 'hr specialist', 'human resources', 'recruiter', 'consultant', 'مدير مشروعات', 'موارد بشرية', 'مدير عمليات', 'تطوير أعمال'],
    'Engineering_Technical': ['civil engineer', 'mechanical engineer', 'electrical engineer', 'petroleum', 'chemical engineer', 'construction', 'architect', 'مهندس مدني', 'مهندس ميكانيكا', 'مهندس كهرباء', 'مهندس بترول'],
    'Sales_Marketing': ['marketing', 'digital marketing', 'sales', 'seo', 'social media', 'content', 'brand', 'advertising', 'تسويق', 'مبيعات', 'تسويق رقمي', 'مندوب مبيعات', 'صانع محتوى'],
    'Creative_Design': ['graphic design', 'ui/ux', 'designer', 'illustrator', 'photoshop', 'figma', 'motion graphics', 'art director', 'web design', 'مصمم', 'تصميم جرافيك', 'مصمم واجهات'],
    'Legal': ['lawyer', 'legal', 'attorney', 'compliance', 'advocate', 'litigation', 'contract', 'arbitration', 'محامي', 'مستشار قانوني', 'باحث قانوني'],
    'Education': ['teacher', 'lecturer', 'professor', 'education', 'trainer', 'curriculum', 'academic', 'instructor', 'tutor', 'translator', 'researcher', 'scientist', 'phd candidate', 'postdoctoral', 'university', 'مدرس', 'محاضر', 'مدرب', 'مترجم', 'منسق تعليمي', 'باحث', 'أكاديمي'],
    'Healthcare_Fitness': ['doctor', 'nurse', 'pharmacist', 'medical', 'healthcare', 'hospital', 'clinical', 'patient', 'physiotherapy', 'dentist', 'صيدلي', 'طبيب', 'ممرض', 'أخصائي تغذية'],
    'Automotive_Aviation': ['automotive', 'automobile', 'aviation', 'aircraft', 'mechanic', 'vehicle', 'pilot', 'flight', 'car', 'motor', 'transport', 'logistics'],
    'Food_Beverage': ['chef', 'restaurant', 'food', 'beverage', 'culinary', 'kitchen', 'cooking', 'hospitality', 'hotel', 'catering', 'bakery', 'agriculture', 'farming'],
    'IT_General': ['it support', 'help desk', 'technical support', 'qa tester', 'quality assurance', 'testing', 'support specialist', 'troubleshooting', 'دعم فني', 'مختبر جودة'],
    // New MENA categories
    'Customer_Service': ['customer service', 'call center', 'customer support', 'contact center', 'bpo', 'customer success', 'client relations', 'customer experience', 'zendesk', 'freshdesk', 'خدمة عملاء', 'مركز اتصال'],
    'Media_Communications': ['journalist', 'journalism', 'public relations', 'pr manager', 'media', 'broadcast', 'press release', 'communications', 'news reporter', 'content strategist', 'صحفي', 'إعلام', 'علاقات عامة'],
    'Real_Estate': ['real estate', 'property manager', 'leasing', 'real estate agent', 'property valuation', 'facilities manager', 'real estate consultant', 'عقارات', 'إدارة عقارات', 'إدارة ممتلكات'],
    'Supply_Chain_Logistics': ['supply chain', 'logistics', 'procurement', 'warehouse', 'inventory', 'import export', 'shipping', 'customs', 'fleet manager', 'distribution', 'لوجستيات', 'مشتريات', 'سلسلة توريد'],
    'Banking_Insurance': ['banking', 'bank teller', 'credit analyst', 'branch manager', 'insurance', 'underwriter', 'loan officer', 'investment banker', 'wealth management', 'kyc', 'بنك', 'تأمين', 'ائتمان', 'مصرفي'],
};

const CATEGORY_GROUPS = [
    'IT_Software_Developer', 'IT_DevOps_Infrastructure', 'Data_AI',
    'Finance_Accounting', 'Business_Management', 'Engineering_Technical',
    'Sales_Marketing', 'Creative_Design', 'Legal', 'Education',
    'Healthcare_Fitness', 'Automotive_Aviation', 'Food_Beverage', 'IT_General',
    // New MENA categories
    'Customer_Service', 'Media_Communications', 'Real_Estate',
    'Supply_Chain_Logistics', 'Banking_Insurance',
];

// ── Feature extraction ──
interface Features {
    techSkillsCount: number;
    softSkillsCount: number;
    educationLevel: number;
    yearsExperience: number;
    seniorityLevel: number;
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
    // New: direct category keyword matches
    categoryKeywordScores: Record<string, number>;
}

function extractFeatures(text: string): Features {
    const textLower = text.toLowerCase();
    const words = text.split(/\s+/);

    let techSkillsCount = TECH_SKILLS.filter(s => textLower.includes(s)).length;
    for (const arSkill of Object.keys(TECH_SKILLS_AR)) {
        if (text.includes(arSkill)) techSkillsCount++;
    }
    const softSkillsCount = SOFT_SKILLS.filter(s => textLower.includes(s) || text.includes(s)).length;

    let educationLevel = 0;
    const eduLevels: Record<string, number> = { phd: 5, master: 4, bachelor: 3, diploma: 2, high_school: 1 };
    for (const [level, keywords] of Object.entries(EDUCATION_KEYWORDS)) {
        if (keywords.some(kw => textLower.includes(kw) || text.includes(kw))) {
            educationLevel = eduLevels[level] || 0;
            break;
        }
    }

    let yearsExperience = 0;
    for (const pattern of EXPERIENCE_PATTERNS) {
        const match = textLower.match(pattern) || text.match(pattern);
        if (match) { yearsExperience = Math.min(parseInt(match[1]), 30); break; }
    }

    let seniorityLevel = 0;
    for (const [level, indicators] of Object.entries(JOB_LEVEL_INDICATORS)) {
        for (const ind of indicators) {
            if (textLower.includes(ind) || text.includes(ind)) {
                seniorityLevel = ({ junior: 1, mid: 2, senior: 3 } as Record<string, number>)[level] || 0;
                break;
            }
        }
        if (seniorityLevel > 0) break;
    }

    const sc = (keywords: string[]) => keywords.some(kw => textLower.includes(kw) || text.includes(kw)) ? 1 : 0;
    const cm = (keywords: string[]) => keywords.reduce((c, kw) => c + (textLower.includes(kw) || text.includes(kw) ? 1 : 0), 0);

    // Category keyword scores — a powerful direct signal
    const categoryKeywordScores: Record<string, number> = {};
    for (const [cat, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
        categoryKeywordScores[cat] = keywords.reduce((score, kw) => {
            return score + (textLower.includes(kw) || text.includes(kw) ? 1 : 0);
        }, 0);
    }

    return {
        techSkillsCount,
        softSkillsCount,
        educationLevel,
        yearsExperience,
        seniorityLevel,
        hasEducation: sc(['education', 'academic', 'degree', 'university', 'التعليم', 'جامعة', 'بكالوريوس']),
        hasExperience: sc(['experience', 'employment', 'career', 'الخبرات', 'خبرة']),
        hasSkills: sc(['skills', 'technologies', 'tools', 'المهارات', 'مهارات']),
        hasProjects: sc(['projects', 'portfolio', 'github', 'المشاريع', 'مشاريع']),
        hasCertifications: sc(['certifications', 'certificates', 'الشهادات', 'دورات']),
        softwareMentions: cm(DOMAIN_KEYWORDS.software),
        dataMentions: cm(DOMAIN_KEYWORDS.data),
        managementMentions: cm(DOMAIN_KEYWORDS.management),
        financeMentions: cm(DOMAIN_KEYWORDS.finance),
        marketingMentions: cm(DOMAIN_KEYWORDS.marketing),
        academicMentions: cm(DOMAIN_KEYWORDS.academic),
        categoryKeywordScores,
    };
}

// ── Heuristic Predictor (same logic as ml-predictor.ts but with optimizable weights) ──
interface WeightSet {
    // Each category has weights for: [techSkills, softSkills, education, experience, seniority,
    //   hasEdu, hasExp, hasSkills, hasProjects, hasCerts,
    //   softwareMentions, dataMentions, mgmtMentions, financeMentions, marketingMentions,
    //   categoryKeywordBoost]
    [category: string]: number[];
}

// Starting weights (based on original heuristic in ml-predictor.ts)
function getBaselineWeights(): WeightSet {
    return {
        'IT_Software_Developer':     [2.0, 0.5, 0.5, 0.5, 5.0,  0, 0, 2, 1, 0,  3, 1, 0, 0, 0, 0,  8],
        'IT_DevOps_Infrastructure':  [1.5, 0.3, 0.5, 0.8, 4.0,  0, 0, 1, 0, 3,  2, 0, 0, 0, 0, 0,  8],
        'Data_AI':                   [1.5, 0.3, 3.0, 0.5, 2.0,  0, 0, 1, 2, 0,  1, 5, 0, 0, 0, 0,  8],
        'Finance_Accounting':        [0.3, 0.5, 2.0, 0.5, 1.0,  1, 0, 0, 0, 2,  0, 0, 0, 5, 0, 0,  8],
        'Business_Management':       [0.3, 1.5, 1.0, 1.0, 4.0,  0, 0, 0, 0, 0,  0, 0, 5, 0, 0, 0,  8],
        'Engineering_Technical':     [1.2, 0.5, 3.0, 0.7, 2.0,  1, 0, 0, 0, 0,  1, 0, 0, 0, 0, 0,  8],
        'Sales_Marketing':           [0.3, 2.0, 0.5, 0.5, 1.0,  2, 0, 0, 0, 0,  0, 0, 0, 0, 5, 0,  8],
        'Creative_Design':           [0.5, 1.5, 0.5, 0.3, 1.0,  0, 0, 0, 3, 0,  0, 0, 0, 0, 0, 0,  8],
        'Legal':                     [0.1, 0.5, 4.0, 0.5, 3.0,  0, 0, 0, 0, 2,  0, 0, 0, 0, 0, 0,  8],
        'Education':                 [0.3, 1.5, 3.0, 0.5, 1.0,  3, 0, 0, 0, 0,  0, 0, 0, 0, 0, 5,  8],
        'Healthcare_Fitness':        [0.2, 0.5, 3.0, 0.5, 1.0,  0, 0, 0, 0, 3,  0, 0, 0, 0, 0, 0,  8],
        'Automotive_Aviation':       [1.5, 0.5, 1.0, 1.0, 2.0,  0, 0, 0, 0, 2,  0, 0, 0, 0, 0, 0,  8],
        'Food_Beverage':             [0.2, 1.2, 0.5, 0.8, 1.0,  1, 0, 0, 0, 0,  0, 0, 0, 0, 0, 0,  8],
        'IT_General':                [1.0, 0.5, 1.5, 0.5, 1.0,  0, 0, 2, 0, 0,  1, 0, 0, 0, 0, 0,  4],
        // New category baselines
        'Customer_Service':          [0.2, 2.0, 1.0, 0.5, 1.0,  0, 0, 0, 0, 0,  0, 0, 0, 0, 0, 0,  8],
        'Media_Communications':      [0.3, 1.5, 2.0, 0.5, 1.5,  1, 0, 0, 1, 0,  0, 0, 0, 0, 2, 0,  8],
        'Real_Estate':               [0.2, 1.5, 1.5, 0.8, 2.0,  0, 1, 0, 0, 1,  0, 0, 1, 1, 1, 0,  8],
        'Supply_Chain_Logistics':    [0.5, 1.0, 1.5, 0.7, 2.5,  0, 1, 0, 0, 1,  0, 0, 2, 0, 0, 0,  8],
        'Banking_Insurance':         [0.3, 0.8, 2.5, 0.5, 2.0,  0, 1, 0, 0, 2,  0, 0, 0, 4, 0, 0,  8],
        
        // Comprehensive Expansion baselines
        'IT_Cybersecurity':          [2.0, 0.5, 1.0, 1.0, 2.0,  0, 0, 1, 0, 4,  2, 0, 0, 0, 0, 0,  8],
        'IT_Cloud_Computing':        [2.0, 0.5, 1.0, 1.0, 2.0,  0, 0, 1, 0, 3,  2, 0, 0, 0, 0, 0,  8],
        'IT_Mobile_Development':     [2.0, 0.5, 1.0, 1.0, 2.0,  0, 0, 1, 1, 0,  2, 0, 0, 0, 0, 0,  8],
        'IT_QA_Testing':             [1.5, 0.5, 1.0, 1.0, 1.5,  0, 0, 1, 0, 1,  1, 0, 0, 0, 0, 0,  8],
        'IT_Game_Development':       [2.0, 1.0, 1.0, 1.0, 1.5,  0, 0, 1, 2, 0,  2, 0, 0, 0, 0, 0,  8],
        'IT_ERP_SAP':                [1.5, 1.5, 1.5, 1.0, 2.0,  0, 0, 1, 1, 2,  1, 0, 2, 1, 0, 0,  8],
        'Oil_Gas_Energy':            [0.5, 1.0, 2.5, 1.5, 2.0,  1, 0, 0, 0, 1,  0, 0, 1, 0, 0, 0,  8],
        'Telecom_Networks':          [1.5, 0.5, 2.0, 1.5, 2.0,  1, 0, 1, 0, 1,  1, 0, 0, 0, 0, 0,  8],
        'Construction_Architecture': [1.0, 1.0, 2.0, 1.5, 2.0,  1, 0, 0, 1, 0,  0, 0, 1, 0, 0, 0,  8],
        'HR_Recruitment':            [0.0, 2.5, 1.5, 1.0, 2.0,  1, 0, 0, 0, 1,  0, 0, 3, 0, 0, 0,  8],
        'Tourism_Hospitality':       [0.0, 2.5, 1.0, 1.0, 1.5,  0, 0, 0, 0, 0,  0, 0, 1, 0, 1, 0,  8],
        'Pharmacy':                  [0.0, 1.0, 3.5, 1.0, 1.5,  2, 0, 0, 0, 1,  0, 0, 0, 0, 1, 0,  8],
    };
}

function predict(features: Features, weights: WeightSet): string {
    let bestCat = 'IT_General';
    let bestScore = -Infinity;

    for (const [category, w] of Object.entries(weights)) {
        const score =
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

        if (score > bestScore) {
            bestScore = score;
            bestCat = category;
        }
    }
    return bestCat;
}

function evaluateAccuracy(data: Array<{ category: string; features: Features }>, weights: WeightSet): {
    accuracy: number;
    perCategory: Record<string, { correct: number; total: number; accuracy: number }>;
} {
    let correct = 0;
    const perCat: Record<string, { correct: number; total: number }> = {};

    for (const entry of data) {
        if (!perCat[entry.category]) perCat[entry.category] = { correct: 0, total: 0 };
        perCat[entry.category].total++;
        if (predict(entry.features, weights) === entry.category) {
            correct++;
            perCat[entry.category].correct++;
        }
    }

    const perCategory: Record<string, { correct: number; total: number; accuracy: number }> = {};
    for (const [cat, s] of Object.entries(perCat)) {
        perCategory[cat] = { ...s, accuracy: parseFloat((s.correct / s.total * 100).toFixed(1)) };
    }
    return { accuracy: parseFloat((correct / data.length * 100).toFixed(2)), perCategory };
}

// ── Hill-Climbing Optimization ──
function optimizeWeights(
    trainData: Array<{ category: string; features: Features }>,
    initialWeights: WeightSet,
    iterations: number = 2000
): WeightSet {
    let bestWeights = JSON.parse(JSON.stringify(initialWeights)) as WeightSet;
    let bestAccuracy = evaluateAccuracy(trainData, bestWeights).accuracy;

    console.log(`   Starting accuracy: ${bestAccuracy}%`);

    for (let iter = 0; iter < iterations; iter++) {
        // Pick random category and random weight index to mutate
        const categories = Object.keys(bestWeights);
        const cat = categories[Math.floor(Math.random() * categories.length)];
        const idx = Math.floor(Math.random() * bestWeights[cat].length);

        // Try a mutation
        const candidate = JSON.parse(JSON.stringify(bestWeights)) as WeightSet;
        const delta = (Math.random() - 0.5) * 2.0; // range: -1 to +1
        candidate[cat][idx] = Math.max(0, candidate[cat][idx] + delta);

        const candidateAccuracy = evaluateAccuracy(trainData, candidate).accuracy;

        if (candidateAccuracy >= bestAccuracy) {
            bestWeights = candidate;
            bestAccuracy = candidateAccuracy;
        }

        if ((iter + 1) % 200 === 0) {
            console.log(`   Iteration ${iter + 1}/${iterations} — Accuracy: ${bestAccuracy}%`);
        }
    }

    return bestWeights;
}

// ── CSV Parser ──
function parseCSVLine(line: string): { category: string; text: string } | null {
    if (!line || line.startsWith('Category,') || line.startsWith('category,')) return null;
    let inQuotes = false, commaIdx = -1;
    for (let i = 0; i < line.length; i++) {
        if (line[i] === '"') inQuotes = !inQuotes;
        if (line[i] === ',' && !inQuotes) { commaIdx = i; break; }
    }
    if (commaIdx === -1) return null;
    const category = line.substring(0, commaIdx).trim();
    let text = line.substring(commaIdx + 1).trim();
    if (text.startsWith('"') && text.endsWith('"')) text = text.slice(1, -1).replace(/""/g, '"');
    if (!category || text.length < 30) return null;
    return { category, text };
}

// ── Balance dataset ──
function balanceDataset(data: Array<{ category: string; features: Features }>, targetPerClass: number): Array<{ category: string; features: Features }> {
    const byCategory: Record<string, Array<{ category: string; features: Features }>> = {};
    for (const entry of data) {
        if (!byCategory[entry.category]) byCategory[entry.category] = [];
        byCategory[entry.category].push(entry);
    }

    const balanced: Array<{ category: string; features: Features }> = [];
    for (const [, entries] of Object.entries(byCategory)) {
        const shuffled = [...entries].sort(() => Math.random() - 0.5);
        if (shuffled.length >= targetPerClass) {
            balanced.push(...shuffled.slice(0, targetPerClass));
        } else {
            balanced.push(...shuffled);
            // Oversample by repeating
            let idx = 0;
            while (balanced.filter(e => e.category === shuffled[0]?.category).length < targetPerClass) {
                balanced.push(shuffled[idx % shuffled.length]);
                idx++;
            }
        }
    }
    return balanced.sort(() => Math.random() - 0.5);
}

// ── Main ──
function main() {
    console.log('══════════════════════════════════════════════════════════');
    console.log('  🧠 ML Predictor Training v3 (Heuristic Optimization)');
    console.log('══════════════════════════════════════════════════════════\n');

    const csvPath = path.resolve(__dirname, '..', 'datasets', 'training', 'unified_training_data.csv');
    if (!fs.existsSync(csvPath)) {
        console.error('❌ unified_training_data.csv not found!');
        process.exit(1);
    }

    // 1. Load & extract
    console.log('📂 Loading...');
    const lines = fs.readFileSync(csvPath, 'utf-8').split('\n');
    const allData: Array<{ category: string; features: Features }> = [];
    for (const line of lines) {
        const parsed = parseCSVLine(line);
        if (parsed && CATEGORY_GROUPS.includes(parsed.category)) {
            allData.push({ category: parsed.category, features: extractFeatures(parsed.text) });
        }
    }
    console.log(`   ✅ ${allData.length} entries\n`);

    // 2. Balance to ~200 per category for training
    console.log('⚖️ Balancing...');
    const balanced = balanceDataset(allData, 200);
    const shuffled = [...balanced].sort(() => Math.random() - 0.5);
    const splitIdx = Math.floor(shuffled.length * 0.8);
    const trainSet = shuffled.slice(0, splitIdx);
    const testSet = shuffled.slice(splitIdx);
    console.log(`   Train: ${trainSet.length} | Test: ${testSet.length}\n`);

    // 3. Evaluate baseline
    console.log('📊 Baseline (original heuristic weights):');
    const baselineWeights = getBaselineWeights();
    const baselineEval = evaluateAccuracy(testSet, baselineWeights);
    console.log(`   Test Accuracy: ${baselineEval.accuracy}%\n`);

    // 4. Optimize
    console.log('🏋️ Optimizing weights (2000 iterations)...');
    const optimizedWeights = optimizeWeights(trainSet, baselineWeights, 2000);

    // 5. Evaluate optimized
    console.log('\n📈 Optimized Results:');
    const testEval = evaluateAccuracy(testSet, optimizedWeights);
    console.log(`   Test Accuracy: ${testEval.accuracy}%\n`);

    console.log('   Per-Category:');
    const sorted = Object.entries(testEval.perCategory).sort((a, b) => b[1].accuracy - a[1].accuracy);
    for (const [cat, s] of sorted) {
        const bar = '█'.repeat(Math.ceil(s.accuracy / 5));
        console.log(`   ${cat.padEnd(28)} ${String(s.accuracy + '%').padStart(7)} (${s.correct}/${s.total}) ${bar}`);
    }

    // 6. Also test on full (unbalanced) data
    console.log('\n📈 Full (unbalanced) data evaluation:');
    const fullEval = evaluateAccuracy(allData, optimizedWeights);
    console.log(`   Full Accuracy: ${fullEval.accuracy}%\n`);
    const sortedFull = Object.entries(fullEval.perCategory).sort((a, b) => b[1].total - a[1].total);
    for (const [cat, s] of sortedFull) {
        const bar = '█'.repeat(Math.ceil(s.accuracy / 5));
        console.log(`   ${cat.padEnd(28)} ${String(s.accuracy + '%').padStart(7)} (${s.correct}/${s.total}) ${bar}`);
    }

    // 7. Save
    const outputPath = path.resolve(__dirname, '..', 'datasets', 'training', 'learned-weights.json');
    const output = {
        version: 3,
        trainedAt: new Date().toISOString(),
        method: 'heuristic_hill_climbing_with_category_keywords',
        trainSamples: trainSet.length,
        testSamples: testSet.length,
        baselineAccuracy: baselineEval.accuracy,
        optimizedTestAccuracy: testEval.accuracy,
        fullDataAccuracy: fullEval.accuracy,
        featureOrder: [
            'techSkillsCount', 'softSkillsCount', 'educationLevel', 'yearsExperience', 'seniorityLevel',
            'hasEducation', 'hasExperience', 'hasSkills', 'hasProjects', 'hasCertifications',
            'softwareMentions', 'dataMentions', 'managementMentions', 'financeMentions', 'marketingMentions',
            'categoryKeywordBoost'
        ],
        weights: optimizedWeights,
        categoryKeywords: CATEGORY_KEYWORDS,
        perCategoryAccuracy: testEval.perCategory,
    };

    fs.writeFileSync(outputPath, JSON.stringify(output, null, 2), 'utf-8');

    // 8. Generate TypeScript code snippet for ml-predictor.ts
    console.log('\n📝 Optimized weights for ml-predictor.ts:\n');
    console.log('// ── Learned weights (auto-generated) ──');
    for (const [cat, w] of Object.entries(optimizedWeights)) {
        console.log(`// ${cat}: [${w.map(v => v.toFixed(2)).join(', ')}]`);
    }

    console.log(`\n══════════════════════════════════════════════════════════`);
    console.log(`  ✅ Training v3 Complete!`);
    console.log(`══════════════════════════════════════════════════════════`);
    console.log(`  📁 ${outputPath}`);
    console.log(`  🎯 Baseline:  ${baselineEval.accuracy}%`);
    console.log(`  🎯 Optimized: ${testEval.accuracy}%`);
    console.log(`  🎯 Full data: ${fullEval.accuracy}%`);
    console.log(`  📈 Improvement: +${(testEval.accuracy - baselineEval.accuracy).toFixed(1)}%`);
    console.log(`══════════════════════════════════════════════════════════\n`);
}

main();
