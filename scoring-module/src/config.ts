import type {
    ScoreModuleConfig,
    ScorePreset,
    ScoreWeights,
    ScoringThresholds,
} from './types';

const DEFAULT_WEIGHTS: ScoreWeights = {
    ats: {
        structure: 0.15,
        formatting: 0.10,
        keywordRelevance: 0.45,
        quantifiedAchievements: 0.20,
        clarity: 0.10,
    },
    jobMatch: {
        skillsMatch: 0.35,
        experienceFit: 0.25,
        roleNormalization: 0.15,
        educationCert: 0.10,
        contextFit: 0.10,
        profileQuality: 0.05,
    },
    smartScreening: {
        jobMatch: 0.45,
        ats: 0.25,
        experienceDepth: 0.15,
        evidenceProjects: 0.10,
        freshness: 0.05,
    },
    jobPostQuality: {
        roleClarity: 0.30,
        requirementsQuality: 0.30,
        salaryLevelClarity: 0.20,
        biasNoiseChecks: 0.20,
    },
};

const DEFAULT_ROLE_ALIASES: Record<string, string[]> = {
    'frontend_engineer': ['frontend developer', 'front-end engineer', 'ui developer', 'react developer', 'vue developer'],
    'backend_engineer': ['backend developer', 'back-end engineer', 'server-side developer', 'api developer'],
    'fullstack_engineer': ['full stack developer', 'full-stack engineer', 'software engineer'],
    'mobile_engineer': ['android developer', 'ios developer', 'mobile developer', 'flutter developer', 'react native developer'],
    'data_analyst': ['business intelligence analyst', 'bi analyst', 'reporting analyst', 'analytics specialist'],
    'bi_engineer': ['business intelligence engineer', 'bi engineer', 'data visualization engineer'],
    'data_engineer': ['etl engineer', 'data platform engineer', 'analytics engineer'],
    'data_scientist': ['ml scientist', 'machine learning scientist', 'applied scientist'],
    'ml_engineer': ['machine learning engineer', 'ai engineer', 'genai engineer', 'llm engineer'],
    'devops_engineer': ['site reliability engineer', 'sre', 'platform engineer', 'cloud engineer'],
    'qa_engineer': ['test engineer', 'software tester', 'quality assurance engineer', 'automation tester'],
    'product_manager': ['product owner', 'product lead'],
    'project_manager': ['program manager', 'delivery manager'],
    'sales_specialist': ['sales representative', 'account executive', 'business development specialist'],
    'hr_specialist': ['human resources specialist', 'talent acquisition specialist', 'recruiter'],
    'marketing_specialist': ['growth marketer', 'digital marketing specialist', 'performance marketer'],
    'finance_analyst': ['financial analyst', 'fp&a analyst', 'budget analyst'],
    'researcher': ['research scientist', 'research associate', 'research analyst'],
    'healthcare_specialist': ['clinical specialist', 'medical specialist', 'health informatics specialist'],
    'education_specialist': ['instructional designer', 'teacher', 'education consultant'],
};

const DEFAULT_SKILL_ALIASES: Record<string, string[]> = {
    // ── Programming Languages ─────────────────────────────────────────
    javascript: ['js', 'ecmascript', 'node js', 'es6', 'es2015'],
    typescript: ['ts'],
    python: ['py', 'python3', 'cpython'],
    java: ['jdk', 'jvm', 'spring boot', 'spring framework'],
    csharp: ['c#', '.net', 'dotnet', 'asp.net'],
    go: ['golang'],
    ruby: ['ruby on rails', 'rails', 'ror'],
    php: ['laravel', 'symfony', 'wordpress'],
    rust: ['cargo'],
    swift: ['swiftui', 'uikit'],
    kotlin: ['android kotlin'],
    r: ['r language', 'r programming', 'rstudio', 'tidyverse'],

    // ── Frontend ──────────────────────────────────────────────────────
    react: ['reactjs', 'react.js', 'next.js', 'nextjs', 'react native'],
    vue: ['vuejs', 'vue.js', 'nuxt', 'nuxtjs'],
    angular: ['angularjs', 'angular.js'],
    html: ['html5', 'semantic html'],
    css: ['css3', 'sass', 'scss', 'less', 'styled-components'],
    tailwind: ['tailwindcss', 'tailwind css'],

    // ── Backend / Runtime ─────────────────────────────────────────────
    node: ['nodejs', 'node.js', 'nestjs', 'express', 'express.js', 'fastify'],
    api_design: ['rest api', 'graphql', 'api development', 'restful', 'openapi', 'swagger'],

    // ── Databases ─────────────────────────────────────────────────────
    sql: ['postgresql', 'mysql', 'mssql', 't-sql', 'sqlite', 'mariadb', 'oracle db', 'relational database'],
    nosql: ['mongodb', 'cassandra', 'dynamodb', 'couchdb', 'firebase', 'firestore'],
    redis: ['memcached', 'caching'],

    // ── Cloud & DevOps ────────────────────────────────────────────────
    aws: ['amazon web services', 'ec2', 's3', 'lambda', 'cloudwatch', 'sagemaker', 'rds'],
    azure: ['microsoft azure', 'azure devops', 'azure functions'],
    gcp: ['google cloud platform', 'bigquery', 'cloud run', 'cloud functions', 'vertex ai'],
    docker: ['containers', 'containerization', 'docker compose'],
    kubernetes: ['k8s', 'helm', 'eks', 'aks', 'gke'],
    ci_cd: ['github actions', 'gitlab ci', 'jenkins', 'circleci', 'travis ci', 'azure pipelines'],
    terraform: ['infrastructure as code', 'iac', 'pulumi', 'cloudformation'],
    linux: ['unix', 'bash', 'shell scripting', 'ubuntu', 'centos'],

    // ── Data & Analytics ──────────────────────────────────────────────
    power_bi: ['powerbi', 'dax', 'power query', 'microsoft power bi'],
    tableau: ['tableau desktop', 'tableau server', 'tableau online'],
    looker: ['looker studio', 'google data studio', 'data studio'],
    excel: ['advanced excel', 'spreadsheets', 'google sheets', 'vlookup', 'pivot tables'],
    pandas: ['dataframes', 'data wrangling'],
    numpy: ['numerical computing'],
    matplotlib: ['seaborn', 'plotly', 'data visualization library'],
    spark: ['apache spark', 'pyspark', 'databricks'],
    etl: ['data pipeline', 'data ingestion', 'data integration', 'airflow', 'apache airflow'],
    data_warehouse: ['snowflake', 'redshift', 'data lake', 'data lakehouse'],
    eda: ['exploratory data analysis', 'data exploration'],
    data_modeling: ['dimensional modeling', 'star schema', 'data architecture'],
    data_cleaning: ['data wrangling', 'data preprocessing', 'data quality'],

    // ── AI & ML ───────────────────────────────────────────────────────
    machine_learning: ['ml', 'supervised learning', 'model training', 'classification', 'regression', 'clustering'],
    deep_learning: ['neural networks', 'pytorch', 'tensorflow', 'keras', 'cnn', 'rnn', 'transformer'],
    nlp: ['natural language processing', 'text mining', 'text analytics', 'sentiment analysis'],
    scikit_learn: ['sklearn', 'scikit learn'],
    prompt_engineering: ['llm prompting', 'prompt design', 'chatgpt', 'generative ai', 'genai'],
    computer_vision: ['image recognition', 'object detection', 'opencv'],
    forecasting: ['time series', 'predictive modeling', 'predictive analytics'],

    // ── Statistics ────────────────────────────────────────────────────
    statistics: ['statistical analysis', 'statistical modeling', 'hypothesis testing', 'inferential statistics'],
    ab_testing: ['a/b testing', 'experiment design', 'split testing', 'multivariate testing'],

    // ── Design & UX ───────────────────────────────────────────────────
    figma: ['sketch', 'adobe xd', 'invision'],
    ui_design: ['user interface design', 'visual design', 'interaction design', 'responsive design'],
    ux_research: ['user research', 'usability testing', 'user experience research', 'wireframing', 'prototyping'],

    // ── Marketing ─────────────────────────────────────────────────────
    seo: ['search engine optimization', 'on-page seo', 'technical seo'],
    sem: ['search engine marketing', 'google ads', 'ppc', 'paid search'],
    google_analytics: ['ga4', 'google analytics 4', 'web analytics', 'site analytics'],
    content_marketing: ['copywriting', 'blog writing', 'content strategy', 'content creation'],
    social_media: ['social media marketing', 'smm', 'community management'],
    email_marketing: ['mailchimp', 'hubspot', 'marketing automation', 'crm marketing'],

    // ── Finance & Accounting ──────────────────────────────────────────
    financial_modeling: ['financial analysis', 'financial planning', 'fp&a', 'budgeting'],
    accounting: ['bookkeeping', 'general ledger', 'accounts payable', 'accounts receivable'],
    sap: ['sap erp', 'sap hana', 'oracle erp'],
    quickbooks: ['xero', 'freshbooks'],

    // ── Project Management ────────────────────────────────────────────
    agile: ['scrum', 'kanban', 'sprint planning', 'agile methodology'],
    jira: ['confluence', 'trello', 'asana', 'monday.com', 'linear'],
    project_management: ['program management', 'delivery management', 'pmp', 'prince2'],

    // ── Soft Skills ───────────────────────────────────────────────────
    communication: ['stakeholder communication', 'presentation', 'public speaking', 'written communication'],
    leadership: ['team leadership', 'people management', 'mentoring', 'coaching'],
    problem_solving: ['analytical thinking', 'critical thinking', 'troubleshooting'],
    collaboration: ['teamwork', 'cross-functional collaboration', 'cross functional'],

    // ── Testing & QA ──────────────────────────────────────────────────
    testing: ['unit testing', 'integration testing', 'e2e testing', 'test automation'],
    selenium: ['cypress', 'playwright', 'puppeteer'],
    postman: ['api testing', 'insomnia'],

    // ── Security ──────────────────────────────────────────────────────
    security: ['cybersecurity', 'information security', 'owasp', 'penetration testing', 'network security'],

    // ── BI & KPI ──────────────────────────────────────────────────────
    kpi: ['key performance indicators', 'kpi framework', 'performance metrics', 'okr', 'okrs'],
    business_intelligence: ['bi', 'executive reporting', 'dashboard architecture', 'report automation'],
};

const DEFAULT_ROLE_RELATIONS: Record<string, Record<string, number>> = {
    data_analyst: {
        bi_engineer: 0.82,
        data_scientist: 0.70,
        data_engineer: 0.66,
    },
    bi_engineer: {
        data_analyst: 0.82,
        data_engineer: 0.74,
        analytics_engineer: 0.80,
    },
    data_engineer: {
        bi_engineer: 0.74,
        data_analyst: 0.66,
        ml_engineer: 0.62,
    },
    ml_engineer: {
        data_scientist: 0.84,
        ai_engineer: 0.88,
        data_engineer: 0.62,
    },
    data_scientist: {
        ml_engineer: 0.84,
        data_analyst: 0.70,
    },
    frontend_engineer: {
        fullstack_engineer: 0.78,
        backend_engineer: 0.52,
    },
    backend_engineer: {
        fullstack_engineer: 0.78,
        frontend_engineer: 0.52,
        devops_engineer: 0.64,
    },
    fullstack_engineer: {
        frontend_engineer: 0.78,
        backend_engineer: 0.78,
    },
    qa_engineer: {
        backend_engineer: 0.50,
        frontend_engineer: 0.50,
    },
};

const DEFAULT_SKILL_FAMILIES: Record<string, string[]> = {
    frontend: ['javascript', 'typescript', 'react', 'vue', 'angular', 'html', 'css', 'tailwind', 'svelte'],
    backend: ['node', 'python', 'java', 'go', 'php', 'ruby', 'rust', 'csharp', 'api_design', 'sql', 'nosql', 'redis'],
    data: ['sql', 'python', 'power_bi', 'tableau', 'excel', 'data_modeling', 'etl', 'data_warehouse', 'data_cleaning', 'eda', 'looker'],
    analytics: ['pandas', 'numpy', 'matplotlib', 'statistics', 'ab_testing', 'forecasting', 'kpi', 'business_intelligence', 'google_analytics', 'r'],
    ai_ml: ['machine_learning', 'deep_learning', 'nlp', 'prompt_engineering', 'python', 'scikit_learn', 'computer_vision', 'forecasting', 'spark'],
    mobile: ['flutter', 'react native', 'android', 'ios', 'swift', 'kotlin', 'react'],
    devops: ['aws', 'azure', 'gcp', 'docker', 'kubernetes', 'ci_cd', 'linux', 'terraform'],
    cloud: ['aws', 'azure', 'gcp', 'docker', 'kubernetes', 'terraform', 'linux', 'data_warehouse'],
    qa: ['testing', 'automation', 'selenium', 'postman', 'cypress'],
    product: ['roadmapping', 'prioritization', 'user_research', 'communication', 'agile', 'jira'],
    business: ['sales', 'negotiation', 'crm', 'communication', 'leadership', 'collaboration'],
    design: ['figma', 'ui_design', 'ux_research', 'css', 'html', 'tailwind'],
    marketing: ['seo', 'sem', 'google_analytics', 'content_marketing', 'social_media', 'email_marketing'],
    finance: ['financial_modeling', 'accounting', 'sap', 'quickbooks', 'excel', 'forecasting'],
    project_management: ['agile', 'jira', 'project_management', 'communication', 'leadership', 'collaboration'],
};

const DEFAULT_BANNED_JOB_TERMS = [
    'rockstar',
    'ninja',
    'young and energetic',
    'native speaker only',
    'male only',
    'female only',
    'single only',
    'must be under',
];

const DEFAULT_VAGUE_JOB_TERMS = [
    'various tasks',
    'other duties as assigned',
    'fast-paced environment',
    'self-starter',
    'hard worker',
    'good personality',
    'team player',
    'dynamic',
    'world-class',
];

const DEFAULT_SCORING_THRESHOLDS: ScoringThresholds = {
    atsWordCountIdeal: [250, 950],
    atsWordCountAcceptable: [160, 1200],
    shortCvCap: 72,
    moderateShortCvCap: 82,
    lowKeywordCap: 72,
    experienceDepthBands: [
        { months: 84, score: 92 },
        { months: 48, score: 82 },
        { months: 24, score: 72 },
        { months: 12, score: 62 },
        { months: 0, score: 48 },
    ],
    lowJobSignalPenalty: 8,
    lowCandidateSignalPenalty: 5,
};

export const DEFAULT_CONFIG: ScoreModuleConfig = {
    preset: 'balanced',
    weights: DEFAULT_WEIGHTS,
    calibration: {
        optimisticLift: 0.08,
        uncertaintyPenalty: 0.06,
        confidenceFloor: 0.30,
        confidenceCeiling: 0.98,
        strictPenaltyBoost: 0.10,
        growthLiftBoost: 0.25,
    },
    thresholds: {
        minimumSections: 5,
        minimumAts: 55,
    },
    scoringThresholds: DEFAULT_SCORING_THRESHOLDS,
    roleAliases: DEFAULT_ROLE_ALIASES,
    roleRelations: DEFAULT_ROLE_RELATIONS,
    skillAliases: DEFAULT_SKILL_ALIASES,
    skillFamilies: DEFAULT_SKILL_FAMILIES,
    bannedJobPostTerms: DEFAULT_BANNED_JOB_TERMS,
    vagueJobPostTerms: DEFAULT_VAGUE_JOB_TERMS,
};

export type DeepPartial<T> = {
    [K in keyof T]?: T[K] extends Array<infer U>
    ? Array<DeepPartial<U>>
    : T[K] extends object
    ? DeepPartial<T[K]>
    : T[K];
};

function cloneDeep<T>(value: T): T {
    if (Array.isArray(value)) {
        return value.map((item) => cloneDeep(item)) as unknown as T;
    }

    if (value && typeof value === 'object') {
        const output: Record<string, unknown> = {};
        for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
            output[key] = cloneDeep(item);
        }
        return output as T;
    }

    return value;
}

export function cloneConfigValue<T>(value: T): T {
    return cloneDeep(value);
}

function mergeDeep<T>(base: T, override?: DeepPartial<T>): T {
    const output = cloneDeep(base) as unknown as Record<string, unknown>;
    if (!override) return output as T;

    for (const [key, value] of Object.entries(override as object)) {
        if (value === undefined) continue;
        const baseValue = output[key];
        if (
            value
            && typeof value === 'object'
            && !Array.isArray(value)
            && baseValue
            && typeof baseValue === 'object'
            && !Array.isArray(baseValue)
        ) {
            output[key] = mergeDeep(baseValue as Record<string, unknown>, value as DeepPartial<Record<string, unknown>>);
        } else {
            output[key] = cloneDeep(value);
        }
    }
    return output as T;
}

export function createConfig(preset: ScorePreset = 'balanced', overrides?: DeepPartial<ScoreModuleConfig>): ScoreModuleConfig {
    let config = cloneDeep(DEFAULT_CONFIG);
    config.preset = preset;

    if (preset === 'strict') {
        config = mergeDeep(config, {
            calibration: {
                optimisticLift: 0.04,
                uncertaintyPenalty: 0.14,
            },
            thresholds: {
                minimumAts: 60,
            },
        });
    }

    if (preset === 'growth') {
        config = mergeDeep(config, {
            calibration: {
                optimisticLift: 0.12,
                uncertaintyPenalty: 0.08,
            },
        });
    }

    if (overrides) {
        config = mergeDeep(config, overrides);
    }

    return config;
}
