// ══════════════════════════════════════════════════════════════════════════════
//  LOCAL JOB EVALUATOR — Zero API, Zero Tokens, Pure Local Computation
//  Purpose: Evaluate how well a candidate's profile matches a job posting
//  using local keyword matching, domain detection, and skill overlap.
//  Target: Tech/CS roles (Software, Data, AI, DevOps, Security, Mobile, etc.)
//
//  Speed target: < 50ms per evaluation
//  Accuracy target: ±10% vs full 5-layer model for Tech roles
// ══════════════════════════════════════════════════════════════════════════════

export interface LocalEvalResult {
    score: number;              // 0-100 overall match
    label: string;              // "Strong Match" | "Good Match" | "Partial Match" | "Weak Match"
    labelColor: string;         // tailwind color class
    matchedSkills: string[];    // skills found in both CV and JD
    missingSkills: string[];    // required skills absent from CV
    bonusSkills: string[];      // CV skills beyond JD requirements
    suggestions: string[];      // up to 3 actionable tips
    breakdown: {
        skillMatch: number;     // 0-100
        domainMatch: number;    // 0-100
        titleMatch: number;     // 0-100
    };
    domainInfo: {
        cvDomain: string;
        jobDomain: string;
        aligned: boolean;
    };
}

// ─────────────────────────────────────────────────────────────────────────────
// TECH SKILL DICTIONARY (CS/Tech specialized — grouped by domain)
// ─────────────────────────────────────────────────────────────────────────────

const TECH_SKILL_GROUPS: Record<string, string[]> = {
    languages: [
        'python', 'javascript', 'typescript', 'java', 'c#', 'c++', 'c', 'go', 'golang',
        'rust', 'ruby', 'php', 'swift', 'kotlin', 'scala', 'r', 'matlab', 'dart',
        'perl', 'haskell', 'lua', 'elixir', 'clojure', 'groovy', 'bash', 'shell', 'powershell',
        'sql', 'html', 'css', 'sass', 'vba', 'abap', 'cobol',
    ],
    frontend: [
        'react', 'reactjs', 'angular', 'vue', 'vuejs', 'svelte', 'next.js', 'nextjs',
        'nuxt', 'gatsby', 'remix', 'jquery', 'bootstrap', 'tailwind', 'tailwindcss',
        'material ui', 'mui', 'webpack', 'vite', 'babel', 'storybook', 'redux',
        'zustand', 'mobx', 'rxjs', 'graphql', 'rest api', 'websocket',
    ],
    backend: [
        'node.js', 'nodejs', 'express', 'django', 'flask', 'fastapi', 'spring',
        'spring boot', 'asp.net', '.net', 'dotnet', 'laravel', 'nestjs', 'rails',
        'ruby on rails', 'grpc', 'rest', 'microservices', 'api', 'oauth', 'jwt',
    ],
    database: [
        'postgresql', 'mysql', 'sql server', 'mssql', 'sqlite', 'mongodb', 'redis',
        'cassandra', 'elasticsearch', 'dynamodb', 'firebase', 'supabase', 'oracle',
        'mariadb', 'neo4j', 'influxdb', 'cockroachdb', 'prisma', 'typeorm', 'sequelize',
    ],
    devops_cloud: [
        'docker', 'kubernetes', 'k8s', 'helm', 'aws', 'azure', 'gcp', 'google cloud',
        'terraform', 'ansible', 'jenkins', 'github actions', 'gitlab ci', 'ci/cd',
        'linux', 'nginx', 'apache', 'cloudformation', 'pulumi', 'serverless', 'lambda',
        'ecs', 'eks', 'prometheus', 'grafana', 'datadog', 'splunk', 'elk stack',
    ],
    data_ai: [
        'tensorflow', 'pytorch', 'scikit-learn', 'keras', 'huggingface', 'langchain',
        'pandas', 'numpy', 'matplotlib', 'seaborn', 'plotly', 'spark', 'hadoop',
        'kafka', 'airflow', 'dbt', 'power bi', 'powerbi', 'tableau', 'looker',
        'machine learning', 'deep learning', 'nlp', 'computer vision', 'mlops',
        'data pipeline', 'etl', 'data warehouse', 'data lake', 'feature engineering',
        'model deployment', 'llm', 'rag', 'fine-tuning', 'openai', 'langchain',
        'excel', 'google analytics', 'metabase', 'dax', 'sql analytics',
    ],
    mobile: [
        'flutter', 'react native', 'swift', 'swiftui', 'kotlin', 'android',
        'ios', 'xcode', 'android studio', 'expo', 'ionic', 'capacitor',
    ],
    security: [
        'penetration testing', 'pentesting', 'ethical hacking', 'kali linux',
        'soc', 'siem', 'splunk', 'wireshark', 'nmap', 'metasploit',
        'owasp', 'vulnerability assessment', 'incident response', 'forensics',
        'cryptography', 'ssl', 'tls', 'pki', 'iam', 'zero trust',
        'compliance', 'iso 27001', 'nist', 'gdpr', 'cissp', 'ceh', 'oscp',
    ],
    qa_testing: [
        'selenium', 'cypress', 'playwright', 'jest', 'junit', 'pytest',
        'testng', 'mocha', 'chai', 'postman', 'insomnia', 'jmeter', 'gatling',
        'load testing', 'performance testing', 'unit testing', 'integration testing',
        'e2e testing', 'tdd', 'bdd', 'cucumber', 'qa automation',
    ],
    tools_practices: [
        'git', 'github', 'gitlab', 'bitbucket', 'jira', 'confluence', 'notion',
        'agile', 'scrum', 'kanban', 'sprint', 'devops', 'devsecops',
        'code review', 'pair programming', 'microservices', 'design patterns',
        'solid', 'clean code', 'refactoring', 'documentation', 'api design',
    ],
    embedded_iot: [
        'arduino', 'raspberry pi', 'stm32', 'esp32', 'embedded c', 'rtos',
        'firmware', 'iot', 'mqtt', 'can bus', 'uart', 'i2c', 'spi',
        'fpga', 'vhdl', 'verilog', 'microcontroller', 'plc', 'scada',
    ],
    networking: [
        'ccna', 'ccnp', 'cisco', 'routing', 'switching', 'bgp', 'ospf',
        'tcp/ip', 'dns', 'dhcp', 'vpn', 'firewall', 'load balancer',
        'sd-wan', 'network security', 'network monitoring',
    ],
};

// All tech skills in a flat list (deduplicated)
const ALL_TECH_SKILLS: string[] = Array.from(
    new Set(Object.values(TECH_SKILL_GROUPS).flat())
);

// Canonical aliases (common typos / alternate spellings)
const SKILL_ALIASES: Record<string, string> = {
    'reactjs': 'react', 'react.js': 'react',
    'nodejs': 'node.js', 'node': 'node.js',
    'vuejs': 'vue', 'vue.js': 'vue',
    'nextjs': 'next.js',
    'nuxtjs': 'nuxt.js',
    'nestjs': 'nestjs',
    'k8s': 'kubernetes',
    'powerbi': 'power bi',
    'tailwindcss': 'tailwind',
    'golang': 'go',
    'dotnet': '.net',
    'springboot': 'spring boot',
    'scikit': 'scikit-learn',
    'pytorch': 'pytorch',
    'tensorflow': 'tensorflow',
    'ml': 'machine learning',
    'ai': 'artificial intelligence',
    'dl': 'deep learning',
    'js': 'javascript',
    'ts': 'typescript',
};

// ─────────────────────────────────────────────────────────────────────────────
// TECH DOMAIN DETECTION
// ─────────────────────────────────────────────────────────────────────────────

const TECH_DOMAINS: { name: string; signals: string[] }[] = [
    { name: 'frontend', signals: ['react', 'angular', 'vue', 'next.js', 'nuxt', 'html', 'css', 'ui', 'frontend', 'web developer'] },
    { name: 'backend', signals: ['node.js', 'django', 'flask', 'spring', 'api', 'backend', 'server', 'microservices', 'fastapi'] },
    { name: 'fullstack', signals: ['fullstack', 'full-stack', 'full stack', 'mern', 'mean', 'lamp'] },
    { name: 'data_ai', signals: ['python', 'machine learning', 'deep learning', 'tensorflow', 'pytorch', 'pandas', 'data science', 'ai engineer', 'nlp', 'computer vision', 'llm', 'mlops'] },
    { name: 'data_bi', signals: ['power bi', 'tableau', 'data analyst', 'bi developer', 'business intelligence', 'etl', 'data warehouse', 'sql analytics', 'dax', 'looker'] },
    { name: 'devops', signals: ['docker', 'kubernetes', 'terraform', 'ci/cd', 'devops', 'aws', 'azure', 'gcp', 'jenkins', 'ansible', 'infrastructure'] },
    { name: 'mobile', signals: ['flutter', 'react native', 'ios', 'android', 'swift', 'kotlin', 'mobile developer'] },
    { name: 'security', signals: ['cybersecurity', 'penetration testing', 'soc', 'ethical hacking', 'siem', 'security engineer', 'owasp', 'devsecops'] },
    { name: 'qa', signals: ['selenium', 'cypress', 'playwright', 'qa', 'testing', 'tdd', 'bdd', 'quality assurance'] },
    { name: 'embedded', signals: ['embedded', 'arduino', 'raspberry pi', 'firmware', 'rtos', 'iot', 'microcontroller', 'plc'] },
    { name: 'networking', signals: ['ccna', 'ccnp', 'cisco', 'routing', 'switching', 'network engineer', 'sdn'] },
    { name: 'software', signals: ['software engineer', 'software developer', 'programmer', 'developer'] }, // fallback
];

// Domain compatibility matrix: aligned = 0 penalty, related = -10, different = -30
const DOMAIN_COMPAT: Record<string, string[]> = {
    frontend: ['fullstack', 'mobile', 'software'],
    backend: ['fullstack', 'devops', 'software', 'data_ai'],
    fullstack: ['frontend', 'backend', 'devops', 'software', 'mobile'],
    data_ai: ['data_bi', 'software', 'backend'],
    data_bi: ['data_ai', 'software'],
    devops: ['backend', 'fullstack', 'security', 'software'],
    mobile: ['frontend', 'fullstack', 'software'],
    security: ['devops', 'networking', 'software'],
    qa: ['software', 'frontend', 'backend', 'fullstack'],
    embedded: ['software', 'networking'],
    networking: ['security', 'embedded', 'devops'],
    software: ['frontend', 'backend', 'fullstack', 'data_ai', 'devops', 'qa'],
};

function detectDomain(text: string): string {
    const lower = text.toLowerCase();
    let best = 'software';
    let bestScore = 0;
    for (const domain of TECH_DOMAINS) {
        const score = domain.signals.filter(s => lower.includes(s)).length;
        if (score > bestScore) {
            bestScore = score;
            best = domain.name;
        }
    }
    return best;
}

// ─────────────────────────────────────────────────────────────────────────────
// SKILL EXTRACTION from free text
// ─────────────────────────────────────────────────────────────────────────────

function normalizeSkill(s: string): string {
    const lower = s.toLowerCase().trim();
    return SKILL_ALIASES[lower] ?? lower;
}

function extractSkillsFromText(text: string): string[] {
    const lower = text.toLowerCase();
    const found = new Set<string>();

    for (const skill of ALL_TECH_SKILLS) {
        // Match whole word (or hyphenated multi-word)
        const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const pattern = new RegExp(`(?<![a-z0-9-])${escaped}(?![a-z0-9-])`, 'i');
        if (pattern.test(lower)) {
            found.add(normalizeSkill(skill));
        }
    }
    return Array.from(found);
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN EVALUATOR
// ─────────────────────────────────────────────────────────────────────────────

export function evaluateJobLocally(
    candidateProfile: {
        skills?: string[];
        track?: string;
        headline?: string;
        bio?: string;
        experience?: string | string[];
        cvText?: string;   // optional: if CV text is available
    },
    job: {
        title: string;
        description?: string;
        requirements?: string[] | string;
        tags?: string[];
    }
): LocalEvalResult {
    // ── 1. Build candidate text ──────────────────────────────────────────────
    const profileSkills = (candidateProfile.skills || []).map(s => normalizeSkill(s));
    const profileTrack = candidateProfile.track || candidateProfile.headline || '';
    const profileText = [
        profileTrack,
        candidateProfile.bio || '',
        profileSkills.join(' '),
        Array.isArray(candidateProfile.experience)
            ? candidateProfile.experience.join(' ')
            : (candidateProfile.experience || ''),
        candidateProfile.cvText || '',
    ].join(' ');

    // ── 2. Build job text ────────────────────────────────────────────────────
    const safeJobTitle = job.title || (job as any).job_title || '';
    const reqArr = Array.isArray(job.requirements)
        ? job.requirements
        : (typeof job.requirements === 'string' ? job.requirements.split(',') : []);
    const jobText = [
        safeJobTitle,
        job.description || '',
        reqArr.join(' '),
        (job.tags || []).join(' '),
    ].join(' ');

    // ── 3. Extract skills from both sides ────────────────────────────────────
    const jobSkills = extractSkillsFromText(jobText);
    const cvSkills = Array.from(new Set([
        ...profileSkills.map(normalizeSkill),
        ...extractSkillsFromText(profileText),
    ]));

    // ── 4. Compute skill overlap ─────────────────────────────────────────────
    const matched = jobSkills.filter(s => cvSkills.includes(s));
    const missing = jobSkills.filter(s => !cvSkills.includes(s));
    const bonus = cvSkills.filter(s => !jobSkills.includes(s)).slice(0, 5);

    const skillMatchScore = jobSkills.length > 0
        ? Math.round((matched.length / jobSkills.length) * 100)
        : 50;

    // ── 5. Domain match ──────────────────────────────────────────────────────
    const cvDomain = detectDomain(profileText);
    const jobDomain = detectDomain(jobText);
    const domainsAligned = cvDomain === jobDomain;
    const related = DOMAIN_COMPAT[cvDomain]?.includes(jobDomain) ?? false;
    const domainPenalty = domainsAligned ? 0 : related ? -10 : -30;
    const domainScore = Math.max(0, 100 + domainPenalty);

    // ── 6. Title match ───────────────────────────────────────────────────────
    const jobTitleWords = safeJobTitle.toLowerCase().split(/\s+/).filter((w: string) => w.length > 3);
    const profileLower = profileText.toLowerCase();
    const titleHits = jobTitleWords.filter((w: string) => profileLower.includes(w));
    const titleMatchScore = jobTitleWords.length > 0
        ? Math.round((titleHits.length / jobTitleWords.length) * 100)
        : 50;

    // ── 7. Combined score ────────────────────────────────────────────────────
    // 55% skill, 25% domain, 20% title
    const rawScore = Math.round(
        skillMatchScore * 0.55 +
        domainScore * 0.25 +
        titleMatchScore * 0.20
    );

    // Clamp to [0, 95] — max without real CV file analysis
    const score = Math.max(0, Math.min(95, rawScore));

    // ── 8. Label & color ────────────────────────────────────────────────────
    let label: string;
    let labelColor: string;
    if (score >= 75) { label = 'Strong Match'; labelColor = 'text-emerald-400'; }
    else if (score >= 55) { label = 'Good Match'; labelColor = 'text-cyan-400'; }
    else if (score >= 35) { label = 'Partial Match'; labelColor = 'text-amber-400'; }
    else { label = 'Weak Match'; labelColor = 'text-rose-400'; }

    // ── 9. Suggestions ───────────────────────────────────────────────────────
    const suggestions: string[] = [];
    if (missing.length > 0) {
        suggestions.push(`Add "${missing.slice(0, 2).join('" & "')}" to your profile skills.`);
    }
    if (!domainsAligned && !related) {
        suggestions.push(`This role is in ${jobDomain} — consider using the Job Matcher tool for a deeper analysis.`);
    }
    if (score < 55 && missing.length > 3) {
        suggestions.push(`Your CV covers ${matched.length}/${jobSkills.length} required skills. Upskilling in missing areas will significantly boost your score.`);
    }
    if (suggestions.length === 0 && score >= 75) {
        suggestions.push('Your profile is a strong fit! Apply with confidence.');
    }

    return {
        score,
        label,
        labelColor,
        matchedSkills: matched.slice(0, 10),
        missingSkills: missing.slice(0, 8),
        bonusSkills: bonus,
        suggestions: suggestions.slice(0, 3),
        breakdown: {
            skillMatch: skillMatchScore,
            domainMatch: domainScore,
            titleMatch: titleMatchScore,
        },
        domainInfo: {
            cvDomain,
            jobDomain,
            aligned: domainsAligned || related,
        },
    };
}
