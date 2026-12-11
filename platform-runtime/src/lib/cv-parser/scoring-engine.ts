import { KeywordMatchResult } from './keyword-extractor';

export interface ScoringInput {
    /** Result from keyword-extractor: matched/missing skills between CV & JD */
    keywordMatch: KeywordMatchResult;
    /** Total years of experience calculated by date-parser */
    calculatedYearsOfExperience: number;
    /** Required years of experience from the Job Description (0 if not specified) */
    requiredYearsOfExperience: number;
    /** Does the CV have an education section? */
    hasEducation: boolean;
    /** Does the CV have a summary/objective section? */
    hasSummary: boolean;
    /** Optional semantic boost from Layer 2 embeddings (0-15) */
    semanticBoost?: number;
    /** Preferred skills match percentage from keyword-extractor (0-100) */
    preferredSkillsMatchPercent?: number;
    /** Is the candidate currently a student? */
    isStudent?: boolean;
}

export interface ScoringResult {
    /** Final overall score out of 100 */
    totalScore: number;
    /** Breakdown of each dimension */
    breakdown: {
        skillsScore: number;       // out of 50
        experienceScore: number;   // out of 20
        keywordScore: number;      // out of 20
        structureScore: number;    // out of 10
        semanticBoost: number;     // out of 15 (from Layer 2)
    };
    /** Flag indicating if experience was exempted because of student status */
    studentExperienceExempt?: boolean;
    /** Human-readable grade */
    grade: 'A+' | 'A' | 'B+' | 'B' | 'C' | 'D' | 'F';
}

// ══════════════════════════════════════════════════════════════
//  WEIGHTS — Adjusted ±5 (Low impact on final score)
// ══════════════════════════════════════════════════════════════
const WEIGHTS = {
    skills: 50,       // +5: skills matter most
    experience: 20,   // -5: less penalty for years, balanced by skills boost
    keywords: 20,     // Same
    structure: 10,    // Same
};

/**
 * Pure mathematical scoring engine.
 * Takes structured data from all previous parsers and calculates a score
 * using a weighted formula — zero AI, instant results.
 */
export function calculateScore(input: ScoringInput): ScoringResult {
    // ── 1. Skills Score (out of 50) ─────────────────────────────────

    // Based on matched skills percentage from the ontology matcher
    const skillsRatio = input.keywordMatch.matchPercent / 100;
    const skillsScore = Math.round(skillsRatio * WEIGHTS.skills);

    // ── 2. Experience Score (out of 20) ─────────────────────────────
    let experienceScore = 0;
    if (input.requiredYearsOfExperience <= 0) {
        // No experience requirement specified → full marks
        experienceScore = WEIGHTS.experience;
    } else if (input.isStudent) {
        // Student exemption: Full marks for experience so it doesn't hurt their score
        experienceScore = WEIGHTS.experience;
    } else {
        // Cap ratio at 1.5x: overqualified candidates shouldn't score higher
        const rawRatio = input.calculatedYearsOfExperience / input.requiredYearsOfExperience;
        const experienceRatio = Math.min(rawRatio, 1.5);
        
        if (experienceRatio >= 1.0) {
            experienceScore = WEIGHTS.experience; // Full marks
        } else if (experienceRatio >= 0.8) {
            experienceScore = Math.round(WEIGHTS.experience * 0.9); // 90%
        } else if (experienceRatio >= 0.6) {
            experienceScore = Math.round(WEIGHTS.experience * 0.70); // 70%
        } else if (experienceRatio >= 0.4) {
            experienceScore = Math.round(WEIGHTS.experience * 0.40); // 40%
        } else if (experienceRatio >= 0.2) {
            experienceScore = Math.round(WEIGHTS.experience * 0.15); // 15%
        } else {
            experienceScore = 0; // 0%
        }
        
        // Over-qualification penalty (tiered):
        if (rawRatio >= 3.0) {
            experienceScore = Math.round(experienceScore * 0.85);
        } else if (rawRatio >= 2.0) {
            experienceScore = Math.round(experienceScore * 0.92);
        }
    }

    // ── 3. Keyword Match Score (out of 20) ──────────────────────────
    // This is different from skills: it counts raw keyword hits including
    // non-skill terms (like company names, tools mentioned in JD).
    const totalKeywords = input.keywordMatch.matched.length + input.keywordMatch.missing.length;
    const keywordRatio = totalKeywords > 0
        ? input.keywordMatch.matched.length / totalKeywords
        : 0;
    const keywordScore = Math.round(keywordRatio * WEIGHTS.keywords);

    // ── 4. Structure Score (out of 10) ──────────────────────────────
    // Rewards well-structured CVs that have all important sections
    let structureScore = 0;
    if (input.hasSummary) structureScore += 4;      // Has a summary/objective
    if (input.hasEducation) structureScore += 4;     // Has education section
    if (input.calculatedYearsOfExperience > 0) structureScore += 2; // Has parseable dates (well formatted)

    structureScore = Math.min(structureScore, WEIGHTS.structure);

    // ── 5. Semantic Boost (from Layer 2, optional) ────────────────
    const boost = Math.min(input.semanticBoost ?? 0, 15);

    // ── 6. Preferred Skills Bonus (+5 to +10, low impact) ───────────
    const preferredRatio = (input.preferredSkillsMatchPercent ?? 0) / 100;
    const preferredBonus = Math.round(preferredRatio * 10); // +0 to +10 based on preferred match

    // ── TOTAL ───────────────────────────────────────────────────────
    const totalScore = Math.min(
        skillsScore + experienceScore + keywordScore + structureScore + boost + preferredBonus,
        100
    );

    // ── GRADE ───────────────────────────────────────────────────────
    // More lenient grading scale
    let grade: ScoringResult['grade'];
    if (totalScore >= 92) grade = 'A+';
    else if (totalScore >= 85) grade = 'A';
    else if (totalScore >= 78) grade = 'B+';
    else if (totalScore >= 68) grade = 'B';
    else if (totalScore >= 55) grade = 'C';
    else if (totalScore >= 40) grade = 'D';
    else grade = 'F';

    return {
        totalScore,
        breakdown: {
            skillsScore,
            experienceScore,
            keywordScore,
            structureScore,
            semanticBoost: boost,
        },
        studentExperienceExempt: input.isStudent,
        grade,
    };
}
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
    'medical physics', 'radiation therapy', 'dosimetry', 'brachytherapy', 'mosaiq', 'flexitron', 'oncology',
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

// Job category groups (matches training)
const CATEGORY_GROUPS = [
    'IT_Software_Developer', 'IT_DevOps_Infrastructure', 'Data_AI',
    'Finance_Accounting', 'Business_Management', 'Engineering_Technical',
    'Sales_Marketing', 'Creative_Design', 'Legal', 'Education',
    'Healthcare_Fitness', 'Automotive_Aviation', 'Food_Beverage', 'IT_General',
    // New MENA categories
    'Customer_Service', 'Media_Communications', 'Real_Estate',
    'Supply_Chain_Logistics', 'Banking_Insurance',
    // Comprehensive Expansion
    'IT_Cybersecurity', 'IT_Cloud_Computing', 'IT_Mobile_Development',
    'IT_QA_Testing', 'IT_Game_Development', 'IT_ERP_SAP',
    'Oil_Gas_Energy', 'Telecom_Networks', 'Construction_Architecture',
    'HR_Recruitment', 'Tourism_Hospitality', 'Pharmacy',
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

// Category-specific keywords for direct matching (strongest signal)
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
    'Healthcare_Fitness': ['doctor', 'nurse', 'pharmacist', 'medical', 'healthcare', 'hospital', 'clinical', 'patient', 'physiotherapy', 'dentist', 'صيدلي', 'طبيب', 'ممرض', 'أخصائي تغذية', 'medical physicist', 'oncology', 'radiotherapy', 'surgeon', 'pediatrician', 'cardiologist', 'radiologist', 'dermatologist', 'psychiatrist', 'طب أسنان', 'علاج طبيعي', 'جراح', 'أخصائي أشعة'],
    'Automotive_Aviation': ['automotive', 'automobile', 'aviation', 'aircraft', 'mechanic', 'vehicle', 'pilot', 'flight', 'car', 'motor', 'transport', 'logistics'],
    'Food_Beverage': ['chef', 'restaurant', 'food', 'beverage', 'culinary', 'kitchen', 'cooking', 'hospitality', 'hotel', 'catering', 'bakery', 'agriculture', 'farming'],
    'IT_General': ['it support', 'help desk', 'technical support', 'qa tester', 'quality assurance', 'testing', 'support specialist', 'troubleshooting', 'دعم فني', 'مختبر جودة'],
    // New MENA categories
    'Customer_Service': ['customer service', 'call center', 'customer support', 'contact center', 'bpo', 'customer success', 'client relations', 'customer experience', 'zendesk', 'freshdesk', 'خدمة عملاء', 'مركز اتصال'],
    'Media_Communications': ['journalist', 'journalism', 'public relations', 'pr manager', 'media', 'broadcast', 'press release', 'communications', 'news reporter', 'content strategist', 'صحفي', 'إعلام', 'علاقات عامة'],
    'Real_Estate': ['real estate', 'property manager', 'leasing', 'real estate agent', 'property valuation', 'facilities manager', 'real estate consultant', 'عقارات', 'إدارة عقارات', 'إدارة ممتلكات'],
    'Supply_Chain_Logistics': ['supply chain', 'logistics', 'procurement', 'warehouse', 'inventory', 'import export', 'shipping', 'customs', 'fleet manager', 'distribution', 'لوجستيات', 'مشتريات', 'سلسلة توريد'],
    'Banking_Insurance': ['banking', 'bank teller', 'credit analyst', 'branch manager', 'insurance', 'underwriter', 'loan officer', 'investment banker', 'wealth management', 'kyc', 'بنك', 'تأمين', 'ائتمان', 'مصرفي'],
    
    // NEW IT & Specialized Categories (Comprehensive Update)
    'IT_Cybersecurity': ['cybersecurity', 'security engineer', 'penetration tester', 'soc analyst', 'information security', 'ethical hacker', 'vulnerability', 'firewall', 'siem', 'أمن سيبراني', 'مهندس أمن'],
    'IT_Cloud_Computing': ['cloud architect', 'cloud engineer', 'aws', 'azure', 'gcp', 'cloud migration', 'serverless', 'iaas', 'حوسبة سحابية', 'مهندس سحابي'],
    'IT_Mobile_Development': ['mobile developer', 'ios developer', 'android developer', 'flutter', 'react native', 'swift', 'kotlin', 'مطور تطبيقات', 'مطور اندرويد', 'مطور ايفون'],
    'IT_QA_Testing': ['qa engineer', 'software tester', 'automation test', 'quality assurance', 'sdet', 'selenium', 'cypress', 'اختبار برمجيات', 'مهندس جودة'],
    'IT_Game_Development': ['game developer', 'unity', 'unreal engine', 'game designer', '3d modeling', 'مطور ألعاب', 'تصميم ألعاب'],
    'IT_ERP_SAP': ['sap consultant', 'erp manager', 'oracle ebs', 'odoo', 'dynamics 365', 'abap', 'system integration', 'مستشار ساب', 'نظام تخطيط موارد المؤسسات'],
    'Oil_Gas_Energy': ['petroleum engineer', 'reservoir engineer', 'drilling engineer', 'solar energy', 'renewable energy', 'petrel', 'oil and gas', 'مهندس بترول', 'مهندس طاقة شمسية', 'طاقة متجددة'],
    'Telecom_Networks': ['telecom engineer', 'network architect', 'core network', 'transmission engineer', 'fiber optics', 'rf planning', 'مهندس اتصالات', 'شبكات ألياف ضوئية'],
    'Construction_Architecture': ['site manager', 'architect', 'civil engineer', 'construction manager', 'quantity surveyor', 'autocad', 'revit', 'مهندس موقع', 'معماري', 'حاسب كميات'],
    'HR_Recruitment': ['hr manager', 'talent acquisition', 'recruitment', 'hr generalist', 'compensation and benefits', 'workday', 'موارد بشرية', 'توظيف', 'مسؤول تعيينات'],
    'Tourism_Hospitality': ['travel consultant', 'tour guide', 'hotel manager', 'events manager', 'guest relations', 'ticketing', 'amadeus', 'مدير فندق', 'مرشد سياحي', 'سياحة وفنادق'],
    'Pharmacy': ['clinical pharmacist', 'retail pharmacist', 'medical representative', 'regulatory affairs', 'pharmacology', 'صيدلي', 'مندوب مبيعات طبية'],
};
