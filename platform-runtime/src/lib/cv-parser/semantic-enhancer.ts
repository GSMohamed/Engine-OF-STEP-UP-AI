// ══════════════════════════════════════════════════════════════════════════════
//  LAYER 2 ENHANCEMENTS — Semantic Intelligence Upgrade
//  Purpose: Extend the existing semantic matcher with THREE new capabilities:
//    1. Contextual Role Router — detect seniority & management from CV context
//    2. Concept Taxonomy Mapper — group individual skills into "meta-categories"
//    3. Micro-Summarizer — generate a 1-2 sentence candidate summary WITHOUT LLM
// ══════════════════════════════════════════════════════════════════════════════

// ── Types ─────────────────────────────────────────────────────────────────────

export interface RoleContext {
    /** Detected seniority level */
    seniorityLevel: 'intern' | 'junior' | 'mid' | 'senior' | 'lead' | 'principal' | 'manager' | 'director' | 'executive';
    /** Numeric seniority (1-9) for comparison */
    seniorityScore: number;
    /** Is the candidate in a management/leadership role? */
    isManager: boolean;
    /** Is the candidate a technical individual contributor? */
    isIC: boolean;
    /** Primary domain detected from context */
    primaryDomain: string;
    /** All domains detected */
    detectedDomains: string[];
    /** Evidence snippets that led to the detection */
    evidence: string[];
    /** Confidence in the detection (0-100) */
    confidence: number;
}

export interface ConceptCategory {
    /** Human-readable category name */
    name: string;
    /** Skills that belong to this category */
    skills: string[];
    /** Match ratio: how many skills in this category does the CV have? */
    matchRatio: number;
    /** How important is this category to the JD? */
    jdRelevance: 'critical' | 'important' | 'nice_to_have' | 'irrelevant';
}

export interface ConceptTaxonomyResult {
    /** All detected categories and their coverage */
    categories: ConceptCategory[];
    /** Category-level match score (0-100) */
    categoryMatchScore: number;
    /** Missing critical categories */
    missingCritical: string[];
    /** Strong categories (80%+ coverage) */
    strongCategories: string[];
}

export interface MicroSummary {
    /** 1-2 sentence summary of the candidate */
    summary: string;
    /** Key strengths (top 3) */
    topStrengths: string[];
    /** Biggest gap */
    primaryGap: string | null;
    /** Overall fit assessment */
    fitLabel: 'excellent_fit' | 'good_fit' | 'partial_fit' | 'weak_fit' | 'poor_fit';
}

export interface Layer2EnhancedResult {
    roleContext: RoleContext;
    conceptTaxonomy: ConceptTaxonomyResult;
    microSummary: MicroSummary;
}

// ══════════════════════════════════════════════════════════════════════════════
//  1. CONTEXTUAL ROLE ROUTER
//  Detects seniority, management status, and primary domain from CV TEXT,
//  not from a field or title. This catches candidates who don't explicitly
//  list their level but describe senior-level work.
// ══════════════════════════════════════════════════════════════════════════════

interface SenioritySignal {
    pattern: RegExp;
    level: RoleContext['seniorityLevel'];
    score: number;
    isManager: boolean;
}

const SENIORITY_SIGNALS: SenioritySignal[] = [
    // ── Executive ─────────────────────────────
    { pattern: /\b(?:c[eto]o|chief\s+(?:executive|technology|operating|financial|marketing)|vp\s+of|vice\s+president)\b/i, level: 'executive', score: 9, isManager: true },
    { pattern: /\b(?:مدير\s+(?:عام|تنفيذي)|نائب\s+(?:رئيس|المدير))\b/i, level: 'executive', score: 9, isManager: true },

    // ── Director ──────────────────────────────
    { pattern: /\b(?:director\s+of|head\s+of|رئيس\s+قسم|مدير\s+إدارة)\b/i, level: 'director', score: 8, isManager: true },

    // ── Manager ──────────────────────────────
    { pattern: /\b(?:engineering\s+manager|product\s+manager|project\s+manager|team\s+manager|development\s+manager)\b/i, level: 'manager', score: 7, isManager: true },
    { pattern: /\b(?:managed\s+(?:a\s+)?team\s+of\s+\d+|supervised\s+\d+\s+(?:developer|engineer|member|people))/i, level: 'manager', score: 7, isManager: true },
    { pattern: /\b(?:مدير\s+(?:مشروع|فريق|منتج|تطوير)|أدرت\s+فريق\s+من)\b/i, level: 'manager', score: 7, isManager: true },

    // ── Lead / Principal ─────────────────────
    { pattern: /\b(?:tech\s+lead|team\s+lead|lead\s+(?:developer|engineer|designer|architect)|principal\s+(?:engineer|developer|architect))\b/i, level: 'lead', score: 6, isManager: false },
    { pattern: /\b(?:staff\s+(?:engineer|developer)|distinguished\s+engineer)\b/i, level: 'principal', score: 7, isManager: false },
    { pattern: /\b(?:قائد\s+(?:فريق|تقني)|مهندس\s+(?:رئيسي|أول))\b/i, level: 'lead', score: 6, isManager: false },

    // ── Senior ────────────────────────────────
    { pattern: /\b(?:senior\s+(?:developer|engineer|designer|analyst|consultant|specialist)|sr\.?\s+(?:developer|engineer))\b/i, level: 'senior', score: 5, isManager: false },
    { pattern: /\b(?:أخصائي\s+أول|مطور\s+(?:أول|خبير)|مهندس\s+أقدم)\b/i, level: 'senior', score: 5, isManager: false },

    // ── Mid ───────────────────────────────────
    { pattern: /\b(?:mid[- ]?(?:level|senior)|intermediate)\b/i, level: 'mid', score: 4, isManager: false },

    // ── Junior ────────────────────────────────
    { pattern: /\b(?:junior\s+|jr\.?\s+|entry[- ]?level)\b/i, level: 'junior', score: 2, isManager: false },
    { pattern: /\b(?:مبتدئ|حديث\s+التخرج|تحت\s+التدريب)\b/i, level: 'junior', score: 2, isManager: false },

    // ── Intern ────────────────────────────────
    { pattern: /\b(?:intern(?:ship)?|trainee|متدرب|تدريب\s+صيفي)\b/i, level: 'intern', score: 1, isManager: false },
];

// Contextual seniority signals (not from titles, but from ACTIONS described)
const CONTEXTUAL_SENIORITY: Array<{ pattern: RegExp; scoreBoost: number; managerBoost: boolean }> = [
    // Mentoring = at least senior
    { pattern: /\b(?:mentor(?:ed|ing)|coached|trained\s+(?:junior|new|team)|onboard(?:ed|ing))\b/i, scoreBoost: 1, managerBoost: false },
    // Architecture decisions = senior/lead
    { pattern: /\b(?:architect(?:ed|ure)|design(?:ed)?\s+(?:the\s+)?(?:system|platform|infrastructure|solution))\b/i, scoreBoost: 2, managerBoost: false },
    // Hiring = manager
    { pattern: /\b(?:hired|hiring|recruited|interviewing\s+candidates|conducted\s+(?:technical\s+)?interviews)\b/i, scoreBoost: 2, managerBoost: true },
    // Budget/revenue = director+
    { pattern: /\b(?:budget|p&l|revenue|profit|cost\s+reduction|roi)\b/i, scoreBoost: 3, managerBoost: true },
    // Strategy = executive
    { pattern: /\b(?:strategy|roadmap|vision|transformation|company[- ]wide|organization[- ]wide)\b/i, scoreBoost: 2, managerBoost: true },
    // Code review = mid+
    { pattern: /\b(?:code\s+review|pull\s+request|pr\s+review|peer\s+review)\b/i, scoreBoost: 1, managerBoost: false },
    // Arabic context
    { pattern: /\b(?:وضعت\s+(?:خطة|استراتيجية)|درّبت|أجريت\s+مقابلات|تصميم\s+(?:النظام|البنية))\b/i, scoreBoost: 2, managerBoost: true },
];

const DOMAIN_PATTERNS: Array<{ pattern: RegExp; domain: string }> = [
    { pattern: /\b(?:react|angular|vue|next\.?js|nuxt|svelte|frontend|front[- ]end|html|css|tailwind|bootstrap|ui\s+developer)\b/i, domain: 'Frontend Development' },
    { pattern: /\b(?:node\.?js|express|nest\.?js|django|flask|spring\s+boot|laravel|fastapi|backend|back[- ]end|api\s+development|server[- ]side)\b/i, domain: 'Backend Development' },
    { pattern: /\b(?:fullstack|full[- ]stack|mern|mean|lamp)\b/i, domain: 'Full-Stack Development' },
    { pattern: /\b(?:flutter|react\s+native|swift|kotlin|ios|android|mobile\s+(?:app|development|developer))\b/i, domain: 'Mobile Development' },
    { pattern: /\b(?:data\s+(?:scien|analy|engineer)|machine\s+learning|ml\s+engineer|deep\s+learning|ai\s+engineer|nlp|computer\s+vision|tensorflow|pytorch|pandas|scikit)\b/i, domain: 'Data Science & AI' },
    { pattern: /\b(?:devops|sre|site\s+reliability|ci\/?cd|docker|kubernetes|terraform|ansible|infrastructure|cloud\s+engineer)\b/i, domain: 'DevOps & Cloud' },
    { pattern: /\b(?:aws|azure|gcp|google\s+cloud|amazon\s+web\s+services|cloud\s+(?:architect|computing))\b/i, domain: 'Cloud Computing' },
    { pattern: /\b(?:cyber\s*security|information\s+security|penetration\s+test|ethical\s+hack|soc\s+analyst|security\s+engineer)\b/i, domain: 'Cybersecurity' },
    { pattern: /\b(?:ui\/?ux|user\s+(?:experience|interface)|figma|sketch|adobe\s+xd|product\s+design|interaction\s+design)\b/i, domain: 'UI/UX Design' },
    { pattern: /\b(?:qa|quality\s+assurance|test(?:ing|er)|selenium|cypress|automation\s+test|manual\s+test)\b/i, domain: 'Quality Assurance' },
    { pattern: /\b(?:project\s+manag|scrum\s+master|agile\s+coach|pmp|product\s+owner)\b/i, domain: 'Project Management' },
    { pattern: /\b(?:marketing|seo|sem|social\s+media|content\s+(?:creat|market|strate)|digital\s+marketing|growth\s+hack)\b/i, domain: 'Digital Marketing' },
    { pattern: /\b(?:graphic\s+design|photoshop|illustrator|branding|visual\s+design|motion\s+(?:graphic|design))\b/i, domain: 'Graphic Design' },
    { pattern: /\b(?:database\s+admin|dba|sql\s+server|oracle\s+db|mysql\s+admin|database\s+engineer)\b/i, domain: 'Database Administration' },
    { pattern: /\b(?:blockchain|web3|smart\s+contract|solidity|ethereum|defi|nft)\b/i, domain: 'Blockchain' },
    { pattern: /\b(?:game\s+dev|unity|unreal\s+engine|godot|game\s+design|3d\s+model)\b/i, domain: 'Game Development' },
    { pattern: /\b(?:embedded|firmware|iot|microcontroller|arduino|raspberry|rtos|plc)\b/i, domain: 'Embedded Systems & IoT' },

    // ── New Domains (MENA expansion) ─────────
    { pattern: /\b(?:customer\s+(?:service|support|success|experience)|call\s+center|help\s+desk|contact\s+center|bpo|crm|zendesk|freshdesk|خدمة\s+عملاء|دعم\s+فني)\b/i, domain: 'Customer Service' },
    { pattern: /\b(?:journalist|journalism|public\s+relations|pr\s+(?:manager|specialist)|media\s+(?:producer|planner)|broadcast|press\s+release|communications|صحفي|إعلام|علاقات\s+عامة)\b/i, domain: 'Media & Communications' },
    { pattern: /\b(?:real\s+estate|property\s+(?:manager|valuation|management)|leasing|facilities\s+manag|عقارات|إدارة\s+(?:عقارات|ممتلكات|مرافق))\b/i, domain: 'Real Estate' },
    { pattern: /\b(?:supply\s+chain|logistics|procurement|warehouse|inventory|import|export|shipping|customs|freight|سلسلة\s+(?:الإمداد|التوريد)|لوجستيات|مشتريات|مستودعات)\b/i, domain: 'Supply Chain & Logistics' },
    { pattern: /\b(?:bank(?:ing|er)?|insurance|underwrit|credit\s+(?:analyst|officer)|loan|kyc|anti[- ]money|wealth\s+management|بنوك|تأمين|ائتمان|مصرفي)\b/i, domain: 'Banking & Insurance' },
    { pattern: /\b(?:chef|restaurant|hotel|hospitality|catering|food\s+(?:safety|service)|kitchen|culinary|f&b|beverage|فندق|مطعم|ضيافة|شيف|طاهي)\b/i, domain: 'Hospitality & F&B' },
    { pattern: /\b(?:lawyer|legal|attorney|compliance|litigation|arbitration|contract\s+(?:draft|law)|محامي|قانوني|محاماة|امتثال)\b/i, domain: 'Legal' },
    { pattern: /\b(?:accountant|accounting|auditor|bookkeep|tax\s+(?:specialist|advisor)|payroll|ifrs|محاسب|محاسبة|مراجع|ضرائب)\b/i, domain: 'Accounting & Finance' },

    // ── NEW Comprehensive Expansion Domains ─────────
    { pattern: /\b(?:telecom|core\s+network|rf\s+planning|fiber\s+optics|transmission\s+engineer|microwave|bss|oss|huawei\s+equipment|ericsson|nokia|اتصالات|شبكات\s+ألياف)\b/i, domain: 'Telecommunications' },
    { pattern: /\b(?:petroleum|reservoir|drilling|oil\s*(&|and)?\s*gas|solar\s+energy|renewable|wind\s+energy|petrel|eclipse|طاقة|بترول|طاقة\s+شمسية)\b/i, domain: 'Oil, Gas & Energy' },
    { pattern: /\b(?:architect|civil\s+engineer|construction|site\s+manager|quantity\s+surveyor|autocad|revit|bim|interior\s+design|urban\s+planning|معماري|مدني|مقاولات)\b/i, domain: 'Construction & Architecture' },
    { pattern: /\b(?:hr|human\s+resources|talent\s+acquisition|recruitment|compensation|benefits|workday|employee\s+relations|موارد\s+بشرية|توظيف)\b/i, domain: 'HR & Recruitment' },
    { pattern: /\b(?:tourism|travel|tour\s+guide|hotel\s+manager|events\s+manager|ticketing|amadeus|galileo|سياحة|فنادق|مرشد\s+سياحي)\b/i, domain: 'Tourism & Travel' },
    { pattern: /\b(?:pharmacist|pharmacy|pharmacology|medical\s+representative|clinical\s+research|regulatory\s+affairs|صيدلي|مندوب\s+طبي|أدوية)\b/i, domain: 'Pharmacy' },
    { pattern: /\b(?:erp|sap|oracle\s+ebs|odoo|dynamics\s+365|abap|system\s+integration|ساب|أودو|تخطيط\s+موارد)\b/i, domain: 'ERP & Business Systems' },
];

export function detectRoleContext(cvText: string, yearsOfExperience: number): RoleContext {
    const evidence: string[] = [];
    let bestLevel: RoleContext['seniorityLevel'] = 'mid';
    let bestScore = 3; // Default to mid
    let isManager = false;

    // Check explicit title/seniority signals
    for (const signal of SENIORITY_SIGNALS) {
        const match = cvText.match(signal.pattern);
        if (match) {
            if (signal.score > bestScore) {
                bestScore = signal.score;
                bestLevel = signal.level;
                evidence.push(`Title match: "${match[0].trim()}"`);
            }
            if (signal.isManager) isManager = true;
        }
    }

    // Check contextual seniority signals
    for (const ctx of CONTEXTUAL_SENIORITY) {
        const match = cvText.match(ctx.pattern);
        if (match) {
            bestScore = Math.min(bestScore + ctx.scoreBoost, 9);
            evidence.push(`Context: "${match[0].trim()}"`);
            if (ctx.managerBoost) isManager = true;
        }
    }

    // Experience-based seniority inference
    if (yearsOfExperience >= 10 && bestScore < 5) {
        bestScore = 5;
        bestLevel = 'senior';
        evidence.push(`Inferred from ${yearsOfExperience}y experience`);
    } else if (yearsOfExperience >= 6 && bestScore < 4) {
        bestScore = 4;
        bestLevel = 'mid';
        evidence.push(`Inferred from ${yearsOfExperience}y experience`);
    } else if (yearsOfExperience >= 2 && yearsOfExperience < 4 && bestScore >= 3) {
        // Keep mid level
    } else if (yearsOfExperience < 2 && bestScore >= 3) {
        bestScore = 2;
        bestLevel = 'junior';
        evidence.push(`Inferred from ${yearsOfExperience}y experience (entry level)`);
    }

    // Recalculate level from score
    if (bestScore >= 9) bestLevel = 'executive';
    else if (bestScore >= 8) bestLevel = 'director';
    else if (bestScore >= 7) bestLevel = isManager ? 'manager' : 'principal';
    else if (bestScore >= 6) bestLevel = 'lead';
    else if (bestScore >= 5) bestLevel = 'senior';
    else if (bestScore >= 4) bestLevel = 'mid';
    else if (bestScore >= 2) bestLevel = 'junior';
    else bestLevel = 'intern';

    // Detect domains
    const detectedDomains: string[] = [];
    for (const dp of DOMAIN_PATTERNS) {
        if (dp.pattern.test(cvText)) {
            detectedDomains.push(dp.domain);
        }
    }

    const primaryDomain = detectedDomains[0] || 'General';

    // Confidence
    const confidence = Math.min(
        40 + (evidence.length * 15) + (detectedDomains.length * 5),
        100
    );

    return {
        seniorityLevel: bestLevel,
        seniorityScore: bestScore,
        isManager,
        isIC: !isManager,
        primaryDomain,
        detectedDomains,
        evidence,
        confidence,
    };
}

// ══════════════════════════════════════════════════════════════════════════════
//  2. CONCEPT TAXONOMY MAPPER
//  Groups individual skills into "meta-categories" for a higher-level view.
//  E.g.: React + Angular + Vue → "Frontend Frameworks" (3/3 = 100% coverage!)
// ══════════════════════════════════════════════════════════════════════════════

interface TaxonomyCategory {
    name: string;
    skills: string[];
    importance: 'critical' | 'important' | 'nice_to_have';
}

const SKILL_TAXONOMY: TaxonomyCategory[] = [
    // ── Frontend ─────────────────────────────
    { name: 'Frontend Frameworks', skills: ['react', 'angular', 'vue', 'svelte', 'next.js', 'nuxt', 'gatsby'], importance: 'critical' },
    { name: 'Frontend Core', skills: ['html', 'css', 'javascript', 'typescript', 'dom', 'responsive design'], importance: 'critical' },
    { name: 'CSS Frameworks', skills: ['tailwindcss', 'bootstrap', 'material ui', 'chakra ui', 'styled-components', 'sass', 'less'], importance: 'nice_to_have' },
    { name: 'State Management', skills: ['redux', 'mobx', 'zustand', 'recoil', 'vuex', 'pinia', 'ngrx', 'context api'], importance: 'important' },

    // ── Backend ──────────────────────────────
    { name: 'Backend Frameworks', skills: ['node.js', 'express', 'nest.js', 'django', 'flask', 'fastapi', 'spring boot', 'laravel', 'ruby on rails', 'asp.net'], importance: 'critical' },
    { name: 'API Design', skills: ['rest', 'graphql', 'grpc', 'websocket', 'api design', 'openapi', 'swagger'], importance: 'important' },
    { name: 'Authentication', skills: ['oauth', 'jwt', 'auth0', 'firebase auth', 'passport.js', 'session management'], importance: 'important' },

    // ── Database ─────────────────────────────
    { name: 'SQL Databases', skills: ['postgresql', 'mysql', 'sql server', 'oracle', 'sqlite', 'mariadb', 'sql'], importance: 'critical' },
    { name: 'NoSQL Databases', skills: ['mongodb', 'redis', 'cassandra', 'dynamodb', 'firebase', 'couchdb', 'elasticsearch'], importance: 'important' },
    { name: 'ORM & Data Layer', skills: ['prisma', 'typeorm', 'sequelize', 'mongoose', 'sqlalchemy', 'hibernate', 'drizzle'], importance: 'nice_to_have' },

    // ── DevOps & Cloud ──────────────────────
    { name: 'Containerization', skills: ['docker', 'kubernetes', 'podman', 'docker compose', 'helm'], importance: 'important' },
    { name: 'Cloud Platforms', skills: ['aws', 'azure', 'gcp', 'google cloud', 'digital ocean', 'heroku', 'vercel', 'netlify'], importance: 'important' },
    { name: 'CI/CD', skills: ['github actions', 'gitlab ci', 'jenkins', 'circleci', 'travis ci', 'bitbucket pipelines', 'ci/cd'], importance: 'important' },
    { name: 'Infrastructure as Code', skills: ['terraform', 'ansible', 'cloudformation', 'pulumi'], importance: 'nice_to_have' },

    // ── Data Science & AI ───────────────────
    { name: 'ML Frameworks', skills: ['tensorflow', 'pytorch', 'scikit-learn', 'keras', 'xgboost', 'lightgbm', 'hugging face'], importance: 'critical' },
    { name: 'Data Processing', skills: ['pandas', 'numpy', 'spark', 'hadoop', 'airflow', 'dbt', 'data pipelines'], importance: 'important' },
    { name: 'Data Visualization', skills: ['matplotlib', 'seaborn', 'plotly', 'tableau', 'power bi', 'd3.js', 'grafana'], importance: 'nice_to_have' },

    // ── Mobile ───────────────────────────────
    { name: 'Cross-Platform Mobile', skills: ['flutter', 'react native', 'ionic', 'xamarin', 'kotlin multiplatform'], importance: 'critical' },
    { name: 'Native Mobile', skills: ['swift', 'kotlin', 'objective-c', 'java android', 'swiftui', 'jetpack compose'], importance: 'critical' },

    // ── Testing ──────────────────────────────
    { name: 'Testing Frameworks', skills: ['jest', 'mocha', 'cypress', 'selenium', 'playwright', 'pytest', 'junit', 'vitest', 'testing library'], importance: 'important' },

    // ── Version Control ─────────────────────
    { name: 'Version Control', skills: ['git', 'github', 'gitlab', 'bitbucket', 'svn'], importance: 'critical' },

    // ── Soft Skills ─────────────────────────
    { name: 'Leadership Skills', skills: ['leadership', 'team management', 'mentoring', 'coaching', 'delegation', 'decision making'], importance: 'important' },
    { name: 'Communication', skills: ['communication', 'presentation', 'writing', 'public speaking', 'stakeholder management', 'documentation'], importance: 'nice_to_have' },
    { name: 'Project Management', skills: ['agile', 'scrum', 'kanban', 'jira', 'trello', 'asana', 'project planning', 'sprint planning'], importance: 'important' },

    // ── Customer Service ────────────────────
    { name: 'Customer Service Tools', skills: ['zendesk', 'freshdesk', 'intercom', 'salesforce service cloud', 'helpscout', 'live chat', 'ticketing'], importance: 'critical' },
    { name: 'Customer Service Skills', skills: ['customer service', 'conflict resolution', 'active listening', 'empathy', 'upselling', 'retention', 'complaint handling'], importance: 'important' },

    // ── Media & Communications ──────────────
    { name: 'Media & PR', skills: ['press release', 'media relations', 'crisis communication', 'public relations', 'journalism', 'editing', 'copywriting', 'storytelling'], importance: 'critical' },
    { name: 'Media Production', skills: ['video production', 'photography', 'adobe premiere', 'final cut', 'podcast', 'broadcast', 'content management'], importance: 'important' },

    // ── Real Estate ─────────────────────────
    { name: 'Real Estate', skills: ['property valuation', 'property management', 'leasing', 'real estate law', 'market analysis', 'facilities management', 'autocad', 'negotiation'], importance: 'critical' },

    // ── Supply Chain & Logistics ────────────
    { name: 'Supply Chain Management', skills: ['supply chain', 'logistics', 'procurement', 'warehousing', 'inventory management', 'demand planning', 'vendor management', 'sap'], importance: 'critical' },
    { name: 'Trade & Customs', skills: ['import', 'export', 'customs', 'freight forwarding', 'shipping', 'incoterms', 'trade compliance'], importance: 'important' },

    // ── Banking & Insurance ─────────────────
    { name: 'Banking Operations', skills: ['core banking', 'credit analysis', 'risk management', 'kyc', 'anti-money laundering', 'compliance', 'loan processing'], importance: 'critical' },
    { name: 'Insurance & Investment', skills: ['underwriting', 'insurance products', 'claims processing', 'investment advisory', 'wealth management', 'cfa', 'portfolio management'], importance: 'important' },

    // ── Hospitality & F&B ──────────────────
    { name: 'Hospitality Management', skills: ['hotel management', 'front office', 'housekeeping', 'event planning', 'guest relations', 'reservation systems', 'opera pms'], importance: 'critical' },
    { name: 'Culinary & Food Service', skills: ['menu planning', 'food safety', 'haccp', 'kitchen management', 'food costing', 'pos systems', 'beverage management'], importance: 'important' },

    // ── Legal ───────────────────────────────
    { name: 'Legal Practice', skills: ['legal research', 'contract drafting', 'litigation', 'arbitration', 'compliance', 'corporate law', 'labor law', 'intellectual property'], importance: 'critical' },

    // ── Accounting & Finance ────────────────
    { name: 'Accounting', skills: ['financial reporting', 'budgeting', 'tax', 'auditing', 'ifrs', 'cost accounting', 'payroll', 'accounts payable', 'accounts receivable'], importance: 'critical' },
    { name: 'Finance Tools', skills: ['sap', 'quickbooks', 'oracle financials', 'erp', 'excel', 'financial modeling', 'power bi'], importance: 'important' },

    // ── Sales ───────────────────────────────
    { name: 'Sales & CRM', skills: ['salesforce', 'hubspot', 'pipedrive', 'crm', 'lead generation', 'cold calling', 'b2b sales', 'account management', 'negotiation'], importance: 'critical' },
    { name: 'Digital Marketing', skills: ['seo', 'google ads', 'facebook ads', 'google analytics', 'email marketing', 'content marketing', 'social media marketing', 'a/b testing'], importance: 'important' },

    // ── HR & Recruitment ────────────────────
    { name: 'HR Management', skills: ['talent acquisition', 'onboarding', 'performance management', 'compensation', 'employee relations', 'workday', 'bamboohr', 'hris', 'payroll'], importance: 'critical' },

    // ── NEW Comprehensive Expansion ─────────
    { name: 'Telecommunications', skills: ['rf planning', 'core network', 'fiber optics', 'microwave transmission', 'bss', 'oss', 'drive testing', 'network optimization', '5g', '4g'], importance: 'critical' },
    { name: 'Oil, Gas & Energy', skills: ['drilling operations', 'reservoir simulation', 'petrel', 'eclipse', 'hse', 'solar panels', 'renewable energy systems', 'piping design'], importance: 'critical' },
    { name: 'Construction & Architecture', skills: ['autocad', 'revit architecture', 'bim', '3ds max', 'v-ray', 'structural analysis', 'boq', 'estimation', 'site supervision'], importance: 'critical' },
    { name: 'Tourism & Travel', skills: ['amadeus', 'galileo', 'opera pms', 'tour planning', 'event organizing', 'ticketing', 'hospitality management', 'guest relations'], importance: 'important' },
    { name: 'Pharmacy & Medical Sales', skills: ['pharmacology', 'patient counseling', 'drug interactions', 'medical sales', 'regulatory compliance', 'fda guidelines', 'clinical trials'], importance: 'critical' },
    { name: 'ERP Systems', skills: ['sap erp', 'oracle apps', 'odoo', 'microsoft dynamics', 'erp implementation', 'abap', 'system integration', 'data migration'], importance: 'critical' },

    // ── Education & Training ─────────────────
    { name: 'Education & Pedagogy', skills: ['curriculum design', 'lesson planning', 'assessment', 'e-learning', 'lms', 'moodle', 'blackboard', 'instructional design', 'pedagogy', 'differentiated instruction'], importance: 'critical' },
    { name: 'Training & Development', skills: ['training needs analysis', 'workshop facilitation', 'coaching', 'mentoring', 'competency mapping', 'learning management', 'talent development'], importance: 'important' },

    // ── Healthcare & Medical ────────────────
    { name: 'Clinical Practice', skills: ['patient care', 'clinical assessment', 'medical diagnosis', 'treatment planning', 'electronic health records', 'emr', 'epic', 'cerner', 'patient safety'], importance: 'critical' },
    { name: 'Nursing & Allied Health', skills: ['nursing care', 'vital signs', 'medication administration', 'wound care', 'infection control', 'patient education', 'bls', 'acls'], importance: 'critical' },
    { name: 'Medical Laboratory', skills: ['lab techniques', 'specimen collection', 'microbiology', 'hematology', 'clinical chemistry', 'quality control', 'lab information systems'], importance: 'important' },

    // ── Automotive & Aviation ───────────────
    { name: 'Automotive Engineering', skills: ['vehicle dynamics', 'engine design', 'cad', 'fea', 'cfd', 'automotive testing', 'emission control', 'hybrid systems', 'ev technology'], importance: 'critical' },
    { name: 'Aviation & Aerospace', skills: ['flight operations', 'air traffic control', 'aircraft maintenance', 'avionics', 'safety management', 'icao', 'faa regulations', 'pilot license'], importance: 'critical' },

    // ── Embedded Systems & IoT ──────────────
    { name: 'Embedded Development', skills: ['c', 'c++', 'embedded c', 'rtos', 'arm', 'stm32', 'esp32', 'arduino', 'raspberry pi', 'firmware', 'pcb design', 'verilog', 'vhdl'], importance: 'critical' },
    { name: 'IoT Platforms', skills: ['mqtt', 'coap', 'aws iot', 'azure iot', 'google iot', 'edge computing', 'sensor networks', 'zigbee', 'bluetooth le', 'lorawan'], importance: 'important' },

    // ── Blockchain & Web3 ───────────────────
    { name: 'Blockchain Core', skills: ['solidity', 'ethereum', 'smart contracts', 'web3.js', 'ethers.js', 'hardhat', 'truffle', 'defi', 'nft', 'dao', 'layer 2'], importance: 'critical' },
    { name: 'Blockchain Platforms', skills: ['hyperledger', 'polygon', 'avalanche', 'solana', 'cardano', 'ipfs', 'the graph', 'chainlink'], importance: 'important' },

    // ── Game Development ────────────────────
    { name: 'Game Engines', skills: ['unity', 'unreal engine', 'godot', 'cocos2d', 'phaser', 'cryengine'], importance: 'critical' },
    { name: 'Game Design', skills: ['3d modeling', 'animation', 'level design', 'game physics', 'shader programming', 'ai pathfinding', 'multiplayer networking', 'vr', 'ar'], importance: 'important' },

    // ── Cybersecurity ──────────────────────
    { name: 'Security Operations', skills: ['siem', 'soc', 'incident response', 'threat hunting', 'vulnerability assessment', 'penetration testing', 'owasp', 'nist', 'iso 27001'], importance: 'critical' },
    { name: 'Security Tools', skills: ['burp suite', 'nessus', 'metasploit', 'wireshark', 'snort', 'kali linux', 'crowdstrike', 'splunk'], importance: 'important' },

    // ── Arabic-Specific Business Domains ────
    { name: 'Arabic Content & Localization', skills: ['arabic localization', 'rtl design', 'arabic nlp', 'translation', 'transcreation', 'arabic seo', 'content moderation'], importance: 'important' },
    { name: 'GCC Business Systems', skills: ['mofa attestation', 'gosi', 'zatca', 'saudization', 'emiratization', 'wps', 'labour law', 'iqama', 'gcc vat'], importance: 'nice_to_have' },

    // ── Networking & Telecom ────────────────
    { name: 'Network Engineering', skills: ['cisco', 'juniper', 'routing', 'switching', 'firewall', 'vpn', 'dns', 'dhcp', 'ospf', 'bgp', 'mpls', 'sd-wan'], importance: 'critical' },
    { name: 'Telecom Systems', skills: ['5g', '4g lte', 'voip', 'sip', 'fiber optics', 'microwave', 'rf planning', 'drive testing', 'ran', 'core network'], importance: 'critical' },

    // ── Manufacturing & Industrial ──────────
    { name: 'Industrial Automation', skills: ['plc', 'scada', 'hmi', 'mes', 'dcs', 'pid control', 'motor control', 'pneumatics', 'hydraulics'], importance: 'critical' },
    { name: 'Quality & Safety', skills: ['six sigma', 'lean manufacturing', 'iso 9001', 'iso 14001', 'root cause analysis', 'fmea', 'spc', 'kaizen', '5s'], importance: 'important' },
];

export function mapConceptTaxonomy(
    cvSkills: string[],
    jdSkills: string[],
): ConceptTaxonomyResult {
    const cvSkillsLower = new Set(cvSkills.map(s => s.toLowerCase()));
    const jdSkillsLower = new Set(jdSkills.map(s => s.toLowerCase()));

    const categories: ConceptCategory[] = [];
    const missingCritical: string[] = [];
    const strongCategories: string[] = [];

    for (const taxonomy of SKILL_TAXONOMY) {
        // Check how many skills from this category are in the JD
        const jdCategorySkills = taxonomy.skills.filter(s => jdSkillsLower.has(s));

        // Determine JD relevance
        let jdRelevance: ConceptCategory['jdRelevance'] = 'irrelevant';
        if (jdCategorySkills.length >= 2) {
            jdRelevance = taxonomy.importance;
        } else if (jdCategorySkills.length === 1) {
            jdRelevance = taxonomy.importance === 'critical' ? 'important' : 'nice_to_have';
        }

        // Check CV coverage of this category
        const cvCategorySkills = taxonomy.skills.filter(s => cvSkillsLower.has(s));
        const matchRatio = taxonomy.skills.length > 0
            ? cvCategorySkills.length / Math.max(jdCategorySkills.length, 1)
            : 0;

        // Only include categories relevant to the JD or strongly present in CV
        if (jdRelevance !== 'irrelevant' || cvCategorySkills.length >= 2) {
            categories.push({
                name: taxonomy.name,
                skills: cvCategorySkills,
                matchRatio: Math.min(matchRatio, 1),
                jdRelevance,
            });

            if (jdRelevance === 'critical' && matchRatio < 0.3) {
                missingCritical.push(taxonomy.name);
            }
            if (matchRatio >= 0.8) {
                strongCategories.push(taxonomy.name);
            }
        }
    }

    // Sort by relevance then coverage
    const relevanceOrder = { critical: 0, important: 1, nice_to_have: 2, irrelevant: 3 };
    categories.sort((a, b) =>
        relevanceOrder[a.jdRelevance] - relevanceOrder[b.jdRelevance] || b.matchRatio - a.matchRatio
    );

    // Category-level match score
    const criticalCategories = categories.filter(c => c.jdRelevance === 'critical');
    const importantCategories = categories.filter(c => c.jdRelevance === 'important');

    const criticalScore = criticalCategories.length > 0
        ? criticalCategories.reduce((sum, c) => sum + c.matchRatio, 0) / criticalCategories.length
        : 0.5;
    const importantScore = importantCategories.length > 0
        ? importantCategories.reduce((sum, c) => sum + c.matchRatio, 0) / importantCategories.length
        : 0.5;

    const categoryMatchScore = Math.round(
        (criticalScore * 0.7 + importantScore * 0.3) * 100
    );

    return {
        categories,
        categoryMatchScore,
        missingCritical,
        strongCategories,
    };
}

// ══════════════════════════════════════════════════════════════════════════════
//  3. MICRO-SUMMARIZER
//  Generates a 1-2 sentence candidate summary WITHOUT calling any LLM.
//  Uses structured data from Layers 1, 2, and 4 to compose the summary.
// ══════════════════════════════════════════════════════════════════════════════

export function generateMicroSummary(
    roleContext: RoleContext,
    conceptTaxonomy: ConceptTaxonomyResult,
    yearsOfExperience: number,
    matchedSkills: string[],
    missingSkills: string[],
    matchPercent: number,
    candidateName?: string,
): MicroSummary {
    // ── Determine fit label ──────────────────────────────────────────
    let fitLabel: MicroSummary['fitLabel'];
    if (matchPercent >= 85 && conceptTaxonomy.missingCritical.length === 0) {
        fitLabel = 'excellent_fit';
    } else if (matchPercent >= 65) {
        fitLabel = 'good_fit';
    } else if (matchPercent >= 45) {
        fitLabel = 'partial_fit';
    } else if (matchPercent >= 25) {
        fitLabel = 'weak_fit';
    } else {
        fitLabel = 'poor_fit';
    }

    // ── Build top strengths ──────────────────────────────────────────
    const topStrengths: string[] = [];

    // Add strong categories
    for (const cat of conceptTaxonomy.strongCategories.slice(0, 2)) {
        topStrengths.push(cat);
    }

    // Add top matched skills
    for (const skill of matchedSkills.slice(0, 3 - topStrengths.length)) {
        topStrengths.push(skill);
    }

    // ── Identify primary gap ─────────────────────────────────────────
    const primaryGap = conceptTaxonomy.missingCritical[0]
        || (missingSkills.length > 0 ? missingSkills[0] : null);

    // ── Build summary sentence ───────────────────────────────────────
    const namePrefix = candidateName ? `${candidateName} is a` : 'This candidate is a';
    const levelLabel = roleContext.seniorityLevel.charAt(0).toUpperCase() + roleContext.seniorityLevel.slice(1);
    const managerLabel = roleContext.isManager ? ' and manager' : '';
    const expLabel = yearsOfExperience > 0 ? ` with ${yearsOfExperience} years of experience` : '';
    const domainLabel = roleContext.primaryDomain !== 'General' ? ` in ${roleContext.primaryDomain}` : '';

    let fitDescription = '';
    switch (fitLabel) {
        case 'excellent_fit':
            fitDescription = `Covers ${matchPercent}% of required skills with strong alignment across ${conceptTaxonomy.strongCategories.length} key areas.`;
            break;
        case 'good_fit':
            fitDescription = `Matches ${matchPercent}% of required skills. ${primaryGap ? `Main gap: ${primaryGap}.` : 'Well-rounded profile.'}`;
            break;
        case 'partial_fit':
            fitDescription = `Partial match at ${matchPercent}%. ${primaryGap ? `Missing critical: ${primaryGap}.` : 'Some skill gaps present.'}`;
            break;
        case 'weak_fit':
            fitDescription = `Weak match at ${matchPercent}%. Significant skill gaps in ${conceptTaxonomy.missingCritical.slice(0, 2).join(' and ') || 'multiple areas'}.`;
            break;
        case 'poor_fit':
            fitDescription = `Poor match at ${matchPercent}%. Fundamental mismatch with job requirements.`;
            break;
    }

    const summary = `${namePrefix} ${levelLabel}-level${managerLabel} professional${expLabel}${domainLabel}. ${fitDescription}`;

    return {
        summary,
        topStrengths,
        primaryGap,
        fitLabel,
    };
}

// ══════════════════════════════════════════════════════════════════════════════
//  MAIN EXPORT: Run All Layer 2 Enhancements
// ══════════════════════════════════════════════════════════════════════════════

export function runLayer2Enhancements(
    cvText: string,
    cvSkills: string[],
    jdSkills: string[],
    matchedSkills: string[],
    missingSkills: string[],
    matchPercent: number,
    yearsOfExperience: number,
    candidateName?: string,
): Layer2EnhancedResult {
    // 1. Contextual Role Detection
    const roleContext = detectRoleContext(cvText, yearsOfExperience);

    // 2. Concept Taxonomy Mapping
    const conceptTaxonomy = mapConceptTaxonomy(cvSkills, jdSkills);

    // 3. Micro-Summary Generation
    const microSummary = generateMicroSummary(
        roleContext,
        conceptTaxonomy,
        yearsOfExperience,
        matchedSkills,
        missingSkills,
        matchPercent,
        candidateName,
    );

    return {
        roleContext,
        conceptTaxonomy,
        microSummary,
    };
}
