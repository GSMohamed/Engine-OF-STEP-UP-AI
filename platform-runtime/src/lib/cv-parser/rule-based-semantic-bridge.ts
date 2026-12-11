// ══════════════════════════════════════════════════════════════════════════════
//  RULE-BASED SEMANTIC BRIDGE
//  Purpose: Connect CV and JD using pure rule-based logic — zero embeddings,
//  zero LLM, zero API cost. Provides a semantic-like score using:
//    1. Domain overlap detection
//    2. Seniority alignment scoring
//    3. Title-implied skills expansion
//    4. Skill taxonomy / concept overlap
//    5. Keyword semantic expansion (synonyms & related terms)
//    6. Section-level semantic matching
// ══════════════════════════════════════════════════════════════════════════════

import type { ParsedJobDescription } from './jd-parser';

export interface RuleBasedBridgeResult {
    /** Overall semantic-like score (0-100) */
    score: number;
    /** Detailed breakdown */
    breakdown: {
        domainMatch: number;      // 0-25
        seniorityMatch: number;   // 0-20
        skillOverlap: number;     // 0-30
        keywordExpansion: number; // 0-15
        sectionMatch: number;     // 0-10
    };
    /** Human-readable notes */
    notes: string[];
    /** Matched expanded keywords */
    expandedMatches: string[];
    /** Detected domain overlap */
    domainOverlap: string[];
    /** Skill expansion metadata (explicit vs implied with/without evidence) */
    skillExpansion: SkillExpansion;
}

// ── 1. Domain Patterns ──────────────────────────────────────────────────────

interface DomainBridge {
    name: string;
    keywords: string[];
    relatedDomains: string[];
}

// Tech/CS domains only — non-tech domains removed for speed and accuracy
const DOMAINS: DomainBridge[] = [
    // ── Core Software Engineering ─────────────────────────────────────────────
    { name: 'Frontend Development',    keywords: ['react', 'angular', 'vue', 'next.js', 'nuxt', 'html', 'css', 'javascript', 'typescript', 'ui', 'frontend', 'web developer', 'tailwind', 'webpack', 'vite'],            relatedDomains: ['Full-Stack Development', 'UI/UX Design', 'Mobile Development'] },
    { name: 'Backend Development',     keywords: ['node.js', 'express', 'django', 'flask', 'fastapi', 'spring', 'java', 'python', 'api', 'microservices', 'database', 'server', 'backend', 'nestjs', 'grpc'],            relatedDomains: ['Full-Stack Development', 'DevOps & Cloud', 'Database Administration'] },
    { name: 'Full-Stack Development',  keywords: ['fullstack', 'full-stack', 'full stack', 'mern', 'mean', 'lamp', 'react', 'node.js', 'frontend', 'backend'],                                                               relatedDomains: ['Frontend Development', 'Backend Development', 'DevOps & Cloud'] },
    { name: 'Mobile Development',      keywords: ['flutter', 'react native', 'swift', 'swiftui', 'kotlin', 'ios', 'android', 'mobile developer', 'expo', 'xcode'],                                                          relatedDomains: ['Frontend Development', 'UI/UX Design'] },
    { name: 'UI/UX Design',           keywords: ['figma', 'sketch', 'adobe xd', 'ui', 'ux', 'design', 'prototype', 'wireframe', 'user research', 'user experience', 'interaction design'],                                 relatedDomains: ['Frontend Development', 'Mobile Development'] },
    // ── Data & AI ────────────────────────────────────────────────────────────
    { name: 'Data Science & AI',      keywords: ['python', 'pandas', 'tensorflow', 'pytorch', 'machine learning', 'ml', 'ai', 'deep learning', 'nlp', 'computer vision', 'statistics', 'llm', 'rag'],                     relatedDomains: ['Data Engineering', 'Backend Development', 'MLOps'] },
    { name: 'Data Engineering',       keywords: ['etl', 'data pipeline', 'apache spark', 'hadoop', 'kafka', 'airflow', 'dbt', 'data warehouse', 'big data', 'spark', 'snowflake', 'databricks'],                            relatedDomains: ['Data Science & AI', 'Backend Development', 'DevOps & Cloud'] },
    { name: 'Business Intelligence',  keywords: ['power bi', 'tableau', 'looker', 'qlik', 'business intelligence', 'bi developer', 'dax', 'reporting', 'dashboard', 'data visualization', 'sql analytics'],                relatedDomains: ['Data Science & AI', 'Data Engineering'] },
    { name: 'MLOps',                  keywords: ['mlops', 'model deployment', 'feature store', 'kubeflow', 'mlflow', 'model monitoring', 'vertex ai', 'sagemaker'],                                                         relatedDomains: ['DevOps & Cloud', 'Data Science & AI', 'Backend Development'] },
    // ── Infrastructure & Cloud ────────────────────────────────────────────────
    { name: 'DevOps & Cloud',         keywords: ['docker', 'kubernetes', 'aws', 'azure', 'ci/cd', 'terraform', 'devops', 'cloud', 'infrastructure', 'jenkins', 'ansible', 'helm', 'gcp', 'github actions'],               relatedDomains: ['Backend Development', 'Site Reliability', 'Cybersecurity'] },
    { name: 'Site Reliability',       keywords: ['sre', 'observability', 'monitoring', 'grafana', 'prometheus', 'incident response', 'reliability', 'uptime', 'datadog', 'on-call'],                                       relatedDomains: ['DevOps & Cloud', 'Backend Development', 'Cybersecurity'] },
    { name: 'Cloud Engineering',      keywords: ['cloud', 'aws', 'azure', 'gcp', 'terraform', 'cloudformation', 'serverless', 'lambda', 'eks', 'ecs', 'cloud architect'],                                                  relatedDomains: ['DevOps & Cloud', 'Backend Development', 'Cybersecurity'] },
    // ── Security ─────────────────────────────────────────────────────────────
    { name: 'Cybersecurity',          keywords: ['security', 'penetration testing', 'soc', 'ethical hacking', 'cryptography', 'firewall', 'compliance', 'siem', 'owasp', 'devsecops', 'cissp', 'ceh'],                    relatedDomains: ['DevOps & Cloud', 'Network Engineering', 'Site Reliability'] },
    { name: 'Network Engineering',    keywords: ['networking', 'cisco', 'ccna', 'ccnp', 'routing', 'switching', 'firewall', 'tcp/ip', 'vpn', 'dns', 'dhcp', 'sd-wan', 'bgp', 'ospf'],                                      relatedDomains: ['Cybersecurity', 'DevOps & Cloud', 'Database Administration'] },
    // ── QA & Testing ─────────────────────────────────────────────────────────
    { name: 'QA & Testing',           keywords: ['selenium', 'cypress', 'playwright', 'jest', 'junit', 'pytest', 'qa', 'quality assurance', 'automation test', 'tdd', 'bdd', 'sdet', 'performance testing'],               relatedDomains: ['Frontend Development', 'Backend Development', 'Full-Stack Development'] },
    // ── Databases ────────────────────────────────────────────────────────────
    { name: 'Database Administration', keywords: ['database', 'sql', 'postgresql', 'mysql', 'mongodb', 'redis', 'oracle', 'db2', 'dba', 'database administration', 'nosql', 'cassandra'],                                  relatedDomains: ['Backend Development', 'DevOps & Cloud', 'Data Engineering'] },
    // ── Specialized IT ────────────────────────────────────────────────────────
    { name: 'Embedded Systems & IoT', keywords: ['embedded', 'iot', 'arduino', 'raspberry pi', 'firmware', 'rtos', 'microcontroller', 'c/c++', 'hardware', 'stm32', 'fpga', 'plc', 'scada'],                              relatedDomains: ['Backend Development', 'Network Engineering', 'Cybersecurity'] },
    { name: 'Game Development',       keywords: ['unity', 'unreal engine', 'game', 'gameplay', '3d', 'blender', 'c#', 'lua', 'godot', 'game developer'],                                                                    relatedDomains: ['Frontend Development', 'UI/UX Design'] },
    { name: 'ERP & Enterprise Systems', keywords: ['sap', 'oracle ebs', 'odoo', 'dynamics 365', 'abap', 'erp', 'workday', 'netsuite', 'sap hana'],                                                                        relatedDomains: ['Backend Development', 'Data Engineering'] },
    { name: 'Telecom Engineering',    keywords: ['telecom', 'rf planning', 'fiber optics', 'core network', 'transmission', 'lte', '5g', 'ccna', 'ccnp'],                                                                   relatedDomains: ['Network Engineering', 'Embedded Systems & IoT'] },
];

function detectDomains(text: string): string[] {
    const lower = text.toLowerCase();
    const found = new Set<string>();
    for (const d of DOMAINS) {
        for (const kw of d.keywords) {
            if (lower.includes(kw)) {
                found.add(d.name);
                break;
            }
        }
    }
    return Array.from(found);
}

function computeDomainMatch(cvDomains: string[], jdDomains: string[]): number {
    if (cvDomains.length === 0 || jdDomains.length === 0) return 10;

    let score = 0;
    for (const cvd of cvDomains) {
        const domain = DOMAINS.find(d => d.name === cvd);
        for (const jdd of jdDomains) {
            if (cvd === jdd) {
                score += 25;
            } else if (domain?.relatedDomains.includes(jdd)) {
                score += 12;
            }
        }
    }

    // Normalize: max possible is cvDomains.length * jdDomains.length * 25
    const maxPossible = Math.max(cvDomains.length * jdDomains.length * 25, 25);
    return Math.min(25, Math.round((score / maxPossible) * 25));
}

// ── 2. Seniority Alignment ────────────────────────────────────────────────────

const SENIORITY_ORDER = ['intern', 'junior', 'mid', 'senior', 'lead', 'manager', 'director', 'executive'];

function seniorityIndex(level: string): number {
    return SENIORITY_ORDER.indexOf(level.toLowerCase());
}

function computeSeniorityMatch(cvSeniority: string, jdSeniority: string): number {
    const cvIdx = seniorityIndex(cvSeniority);
    const jdIdx = seniorityIndex(jdSeniority);
    if (cvIdx === -1 || jdIdx === -1) return 10; // unknown = neutral

    const gap = Math.abs(cvIdx - jdIdx);
    if (gap === 0) return 20;
    if (gap === 1) return 15;
    if (gap === 2) return 8;
    if (gap === 3) return 3;
    return 0;
}

// ── 3. Skill Taxonomy Overlap ────────────────────────────────────────────────

interface SkillCluster {
    name: string;
    skills: string[];
    weight: number;
}

const SKILL_CLUSTERS: SkillCluster[] = [
    { name: 'Web Frontend', skills: ['react', 'angular', 'vue', 'next.js', 'nuxt', 'svelte', 'html', 'css', 'tailwindcss', 'bootstrap', 'javascript', 'typescript', 'dom', 'responsive design'], weight: 1.0 },
    { name: 'Web Backend', skills: ['node.js', 'express', 'nest.js', 'django', 'flask', 'fastapi', 'spring boot', 'laravel', 'ruby on rails', 'asp.net', 'php', 'java', 'python', 'go'], weight: 1.0 },
    { name: 'Database', skills: ['postgresql', 'mysql', 'mongodb', 'redis', 'sqlite', 'mariadb', 'sql', 'nosql', 'elasticsearch', 'cassandra', 'dynamodb'], weight: 1.0 },
    { name: 'DevOps', skills: ['docker', 'kubernetes', 'terraform', 'ansible', 'jenkins', 'github actions', 'gitlab ci', 'ci/cd', 'aws', 'azure', 'gcp', 'nginx'], weight: 1.0 },
    { name: 'Data Science', skills: ['python', 'pandas', 'numpy', 'tensorflow', 'pytorch', 'scikit-learn', 'keras', 'matplotlib', 'seaborn', 'jupyter', 'r'], weight: 1.0 },
    { name: 'Mobile', skills: ['flutter', 'react native', 'swift', 'kotlin', 'ios', 'android', 'xamarin', 'ionic'], weight: 1.0 },
    { name: 'Testing', skills: ['jest', 'mocha', 'cypress', 'selenium', 'playwright', 'pytest', 'junit', 'vitest', 'manual testing', 'automation testing'], weight: 0.9 },
    { name: 'Cloud', skills: ['aws', 'azure', 'gcp', 'serverless', 'lambda', 'ec2', 's3', 'cloudformation', 'pulumi'], weight: 1.0 },
    { name: 'Security', skills: ['cybersecurity', 'penetration testing', 'owasp', 'ssl', 'oauth', 'jwt', 'encryption', 'firewall', 'soc'], weight: 1.0 },
    { name: 'AI/ML', skills: ['machine learning', 'deep learning', 'nlp', 'computer vision', 'reinforcement learning', 'llm', 'generative ai', 'openai', 'hugging face'], weight: 1.0 },
    { name: 'MLOps', skills: ['mlops', 'kubeflow', 'mlflow', 'feature store', 'model deployment', 'model monitoring', 'airflow', 'docker', 'kubernetes', 'terraform'], weight: 1.0 },
    { name: 'Data Engineering', skills: ['etl', 'data pipeline', 'apache spark', 'hadoop', 'kafka', 'airflow', 'dbt', 'snowflake', 'redshift', 'bigquery', 'data warehouse', 'data lake'], weight: 1.0 },
    { name: 'Embedded/IoT', skills: ['embedded', 'iot', 'arduino', 'raspberry pi', 'firmware', 'rtos', 'microcontroller', 'c++', 'c', 'hardware'], weight: 1.0 },
    { name: 'Game Development', skills: ['unity', 'unreal engine', 'c#', 'lua', 'godot', '3d modeling', 'gameplay programming', 'physics', 'shaders'], weight: 1.0 },
    { name: 'SRE & Observability', skills: ['observability', 'monitoring', 'grafana', 'prometheus', 'incident response', 'datadog', 'new relic', 'splunk', 'elastic'], weight: 1.0 },
    { name: 'Cloud Engineering', skills: ['cloud', 'aws', 'azure', 'gcp', 'terraform', 'cloudformation', 'serverless', 'lambda'], weight: 1.0 },
    { name: 'Network Engineering', skills: ['networking', 'cisco', 'ccna', 'ccnp', 'routing', 'switching', 'firewall', 'tcp/ip', 'vpn', 'dns', 'dhcp'], weight: 1.0 },
    { name: 'Database Administration', skills: ['database', 'sql', 'postgresql', 'mysql', 'mongodb', 'redis', 'oracle', 'db2', 'database administration'], weight: 1.0 },
    { name: 'Artificial Intelligence', skills: ['ai', 'machine learning', 'deep learning', 'nlp', 'computer vision', 'robotics', 'natural language processing'], weight: 1.0 },
    { name: 'Internet of Things', skills: ['iot', 'embedded', 'arduino', 'raspberry pi', 'firmware', 'rtos', 'microcontroller', 'c/c++', 'hardware'], weight: 1.0 },
    { name: 'Cybersecurity Engineering', skills: ['cybersecurity', 'penetration testing', 'soc', 'ethical hacking', 'cryptography', 'firewall', 'compliance'], weight: 1.0 },
    { name: 'Data Analysis', skills: ['data analysis', 'statistics', 'data visualization', 'data mining', 'data science', 'machine learning', 'python', 'r', 'sql'], weight: 1.0 },
    { name: 'Business Intelligence', skills: ['business intelligence', 'bi', 'data visualization', 'data mining', 'data science', 'machine learning', 'python', 'r', 'sql'], weight: 1.0 },
    { name: 'Marketing Automation', skills: ['marketing automation', 'marketing', 'automation', 'crm', 'salesforce', 'hubspot', 'marketo'], weight: 1.0 },
    { name: 'E-commerce Development', skills: ['e-commerce', 'ecommerce', 'shopify', 'magento', 'woocommerce', 'bigcommerce', 'online store'], weight: 1.0 },
    { name: 'Content Creation', skills: ['content creation', 'content', 'writing', 'video production', 'photography', 'graphic design'], weight: 1.0 },
    { name: 'User Experience Design', skills: ['user experience', 'ux', 'user research', 'user testing', 'wireframing', 'prototyping'], weight: 1.0 },
    { name: 'Human-Computer Interaction', skills: ['human-computer interaction', 'hci', 'user experience', 'ux', 'user research', 'user testing'], weight: 1.0 },
];

function clusterOverlap(cvSkills: string[], jdSkills: string[]): { score: number; notes: string[] } {
    const cvLower = new Set(cvSkills.map(s => s.toLowerCase()));
    const jdLower = new Set(jdSkills.map(s => s.toLowerCase()));

    let totalScore = 0;
    const notes: string[] = [];

    for (const cluster of SKILL_CLUSTERS) {
        const cvInCluster = cluster.skills.filter(s => cvLower.has(s));
        const jdInCluster = cluster.skills.filter(s => jdLower.has(s));

        if (jdInCluster.length === 0) continue;

        const overlap = cvInCluster.filter(s => jdInCluster.includes(s)).length;
        const cvOnly = cvInCluster.length - overlap;
        const jdOnly = jdInCluster.length - overlap;

        // Score based on overlap ratio
        const maxInCluster = Math.max(jdInCluster.length, 1);
        const clusterScore = (overlap / maxInCluster) * cluster.weight * 3; // max ~3 per cluster

        totalScore += clusterScore;

        if (overlap >= jdInCluster.length && jdInCluster.length > 0) {
            notes.push(`Full cluster match: ${cluster.name}`);
        } else if (overlap > 0) {
            notes.push(`Partial cluster match: ${cluster.name} (${overlap}/${jdInCluster.length})`);
        } else if (cvOnly > 0 && jdOnly > 0) {
            notes.push(`Cluster mismatch: ${cluster.name} — CV has ${cvInCluster.join(', ')}, JD wants ${jdInCluster.join(', ')}`);
        }
    }

    return { score: Math.min(30, Math.round(totalScore * 10)), notes };
}

// ── 4. Keyword Semantic Expansion ───────────────────────────────────────────

interface SynonymGroup {
    terms: string[];
}

const SEMANTIC_GROUPS: SynonymGroup[] = [
    { terms: ['react', 'next.js', 'react native', 'jsx'] },
    { terms: ['angular', 'typescript', 'rxjs'] },
    { terms: ['vue', 'nuxt', 'composition api'] },
    { terms: ['node.js', 'express', 'nest.js', 'javascript'] },
    { terms: ['python', 'django', 'flask', 'fastapi'] },
    { terms: ['java', 'spring boot', 'spring', 'jvm'] },
    { terms: ['docker', 'containerization', 'container'] },
    { terms: ['kubernetes', 'k8s', 'orchestration', 'helm'] },
    { terms: ['aws', 'amazon web services', 'ec2', 's3', 'lambda'] },
    { terms: ['azure', 'microsoft cloud', 'entra'] },
    { terms: ['gcp', 'google cloud', 'google cloud platform'] },
    { terms: ['postgresql', 'postgres', 'psql', 'sql'] },
    { terms: ['mongodb', 'nosql', 'document database'] },
    { terms: ['redis', 'caching', 'in-memory'] },
    { terms: ['ci/cd', 'continuous integration', 'continuous deployment', 'github actions', 'gitlab ci', 'jenkins'] },
    { terms: ['terraform', 'infrastructure as code', 'iac'] },
    { terms: ['machine learning', 'ml', 'artificial intelligence', 'ai'] },
    { terms: ['deep learning', 'neural network', 'tensorflow', 'pytorch'] },
    { terms: ['data analysis', 'analytics', 'business intelligence', 'bi'] },
    { terms: ['agile', 'scrum', 'kanban', 'sprint'] },
    { terms: ['git', 'version control', 'github', 'gitlab'] },
    { terms: ['rest', 'api', 'web service', 'http'] },
    { terms: ['graphql', 'apollo', 'query language'] },
    { terms: ['microservices', 'soa', 'service oriented'] },
    { terms: ['seo', 'search engine optimization', 'organic growth'] },
    { terms: ['google ads', 'ppc', 'paid search', 'sem'] },
    { terms: ['social media', 'facebook', 'instagram', 'linkedin marketing'] },
    { terms: ['content marketing', 'copywriting', 'blogging'] },
    { terms: ['ui', 'user interface', 'interface design'] },
    { terms: ['ux', 'user experience', 'usability', 'user research'] },
    { terms: ['figma', 'sketch', 'adobe xd', 'prototype'] },
    { terms: ['photoshop', 'illustrator', 'adobe creative suite'] },
    { terms: ['jira', 'project management', 'issue tracking'] },
    { terms: ['confluence', 'documentation', 'wiki'] },
    { terms: ['excel', 'spreadsheet', 'pivot table', 'vlookup'] },
    { terms: ['power bi', 'tableau', 'data visualization', 'dashboard'] },
    { terms: ['sap', 'erp', 'enterprise resource planning'] },
    { terms: ['salesforce', 'crm', 'customer relationship management'] },
    { terms: ['swift', 'ios', 'apple', 'xcode'] },
    { terms: ['kotlin', 'android', 'java android'] },
    { terms: ['flutter', 'dart', 'cross-platform'] },
    { terms: ['react native', 'expo', 'mobile app'] },
    { terms: ['penetration testing', 'ethical hacking', 'security audit'] },
    { terms: ['compliance', 'gdpr', 'hipaa', 'regulatory'] },
    { terms: ['risk management', 'risk assessment', 'audit'] },
    { terms: ['blockchain', 'web3', 'smart contract', 'ethereum', 'solidity'] },
    { terms: ['c++', 'c', 'embedded', 'firmware', 'microcontroller'] },
    { terms: ['unity', 'unreal engine', 'c#', 'game development', '3d'] },
    { terms: ['etl', 'data pipeline', 'apache spark', 'hadoop', 'kafka', 'data warehouse'] },
    { terms: ['snowflake', 'redshift', 'bigquery', 'data warehouse', 'cloud data'] },
    { terms: ['dbt', 'data build tool', 'data transformation', 'analytics engineering'] },
    { terms: ['mlops', 'kubeflow', 'mlflow', 'model deployment', 'feature store'] },
    { terms: ['grafana', 'prometheus', 'observability', 'monitoring', 'datadog'] },
    { terms: ['data lake', 'delta lake', 'lakehouse', 'apache iceberg'] },
    // ── Language / Framework Ecosystems ──
    { terms: ['java', 'spring', 'spring boot', 'jvm', 'hibernate', 'maven', 'gradle'] },
    { terms: ['php', 'laravel', 'symfony', 'codeigniter', 'wordpress'] },
    { terms: ['c#', '.net', 'asp.net', 'entity framework', 'visual studio'] },
    { terms: ['ruby', 'ruby on rails', 'sinatra', 'rspec'] },
    { terms: ['go', 'golang', 'gin', 'echo', 'grpc', 'goroutines'] },
    { terms: ['rust', 'cargo', 'tokio', 'webassembly', 'memory safety'] },
    { terms: ['scala', 'akka', 'sbt', 'functional programming'] },
    // ── Enterprise / CRM / ERP ──
    { terms: ['salesforce', 'apex', 'soql', 'lightning', 'crm'] },
    { terms: ['sap', 'abap', 'hana', 'fiori', 'erp'] },
    { terms: ['hubspot', 'zoho', 'crm', 'customer relationship'] },
    // ── Big Data / NLP / Computer Vision ──
    { terms: ['hadoop', 'hive', 'pig', 'hbase', 'big data'] },
    { terms: ['opencv', 'image processing', 'cnn', 'computer vision'] },
    { terms: ['transformers', 'bert', 'gpt', 'spacy', 'nltk', 'hugging face', 'langchain', 'rag', 'prompt engineering'] },
    // ── Robotics / Hardware / Networking ──
    { terms: ['ros', 'kinematics', 'sensors', 'robotics'] },
    { terms: ['cisco', 'ccna', 'ccnp', 'routing', 'switching', 'networking'] },
    { terms: ['active directory', 'dns', 'dhcp', 'virtualization', 'vmware', 'windows server'] },
    // ── AR/VR / 3D ──
    { terms: ['ar', 'vr', 'spatial computing', 'oculus', 'metaverse'] },
    { terms: ['blender', 'maya', '3ds max', 'zbrush', '3d modeling'] },
    // ── Testing / Performance ──
    { terms: ['jmeter', 'gatling', 'load testing', 'profiling', 'stress testing'] },
    // ── Marketing / E-commerce ──
    { terms: ['google analytics', 'semrush', 'ahrefs', 'keyword research', 'technical seo'] },
    { terms: ['mailchimp', 'klaviyo', 'email marketing', 'campaign management'] },
    { terms: ['woocommerce', 'magento', 'bigcommerce', 'ecommerce platform'] },
    // ── Finance / Healthcare ──
    { terms: ['financial analysis', 'valuation', 'modeling', 'investment', 'portfolio'] },
    { terms: ['epic', 'cerner', 'clinical', 'medical records', 'healthcare it'] },
    // ── Education / Research ──
    { terms: ['matlab', 'r', 'statistics', 'experiment design', 'academic writing', 'latex'] },
    { terms: ['scorm', 'lms', 'instructional design', 'adult learning'] },
];

// ── 4b. Title → Implied Skills Expansion ────────────────────────────────────
// When a CV has a broad title (e.g. "AI Engineer") but doesn't list every
// underlying skill explicitly, we infer those skills so the bridge score
// doesn't unfairly penalise the candidate.

interface TitleImplicitRule {
    titleKeywords: string[];
    impliedSkills: string[];
}

const TITLE_IMPLICIT_SKILLS: TitleImplicitRule[] = [
    // ── AI / Data ──
    { titleKeywords: ['ai engineer', 'artificial intelligence engineer', 'ml engineer', 'machine learning engineer'], impliedSkills: ['machine learning', 'deep learning', 'nlp', 'computer vision', 'neural network', 'tensorflow', 'pytorch', 'scikit-learn', 'python', 'pandas', 'numpy'] },
    { titleKeywords: ['data scientist'], impliedSkills: ['statistics', 'machine learning', 'python', 'pandas', 'numpy', 'tensorflow', 'pytorch', 'data analysis', 'sql'] },
    { titleKeywords: ['data engineer'], impliedSkills: ['python', 'sql', 'etl', 'apache spark', 'hadoop', 'kafka', 'airflow', 'data warehouse', 'postgresql', 'mongodb', 'redis'] },
    { titleKeywords: ['bi developer', 'business intelligence developer'], impliedSkills: ['sql', 'etl', 'power bi', 'tableau', 'data warehouse', 'data visualization'] },
    { titleKeywords: ['big data engineer'], impliedSkills: ['hadoop', 'spark', 'kafka', 'hive', 'pig', 'hbase', 'airflow', 'scala', 'python', 'java', 'data lake'] },
    { titleKeywords: ['data analyst', 'business data analyst'], impliedSkills: ['sql', 'excel', 'python', 'r', 'statistics', 'data visualization', 'tableau', 'power bi', 'data analysis'] },
    { titleKeywords: ['computer vision engineer', 'cv engineer'], impliedSkills: ['opencv', 'tensorflow', 'pytorch', 'image processing', 'deep learning', 'cnn', 'python', 'c++'] },
    { titleKeywords: ['nlp engineer', 'natural language processing engineer'], impliedSkills: ['nlp', 'transformers', 'bert', 'gpt', 'spacy', 'nltk', 'hugging face', 'tensorflow', 'pytorch', 'python'] },
    { titleKeywords: ['deep learning engineer'], impliedSkills: ['deep learning', 'neural networks', 'tensorflow', 'pytorch', 'keras', 'cuda', 'gpu', 'python'] },
    { titleKeywords: ['generative ai engineer', 'llm engineer'], impliedSkills: ['llm', 'generative ai', 'prompt engineering', 'langchain', 'openai', 'hugging face', 'rag', 'fine tuning', 'python'] },
    { titleKeywords: ['prompt engineer', 'ai prompt engineer'], impliedSkills: ['prompt engineering', 'llm', 'chatgpt', 'claude', 'openai', 'langchain', 'rag', 'nlp'] },
    { titleKeywords: ['mlops engineer'], impliedSkills: ['mlops', 'kubeflow', 'mlflow', 'feature store', 'model deployment', 'docker', 'kubernetes', 'terraform', 'python'] },
    // ── Frontend / Web ──
    { titleKeywords: ['frontend developer', 'front-end developer', 'frontend engineer'], impliedSkills: ['html', 'css', 'javascript', 'typescript', 'react', 'angular', 'vue', 'next.js', 'tailwindcss', 'bootstrap'] },
    { titleKeywords: ['web developer'], impliedSkills: ['html', 'css', 'javascript', 'typescript', 'react', 'angular', 'vue', 'node.js', 'php', 'python', 'sql'] },
    { titleKeywords: ['wordpress developer'], impliedSkills: ['wordpress', 'php', 'javascript', 'css', 'html', 'mysql', 'woocommerce', 'elementor'] },
    { titleKeywords: ['shopify developer'], impliedSkills: ['shopify', 'liquid', 'javascript', 'html', 'css', 'ecommerce', 'api'] },
    // ── Backend / Languages ──
    { titleKeywords: ['backend developer', 'back-end developer', 'backend engineer'], impliedSkills: ['node.js', 'express', 'django', 'flask', 'fastapi', 'spring boot', 'java', 'python', 'go', 'sql', 'postgresql', 'mongodb', 'redis', 'api', 'rest', 'graphql'] },
    { titleKeywords: ['java developer', 'java software engineer'], impliedSkills: ['java', 'spring', 'spring boot', 'jvm', 'hibernate', 'maven', 'gradle', 'junit', 'sql', 'rest api'] },
    { titleKeywords: ['python developer', 'python software engineer'], impliedSkills: ['python', 'django', 'flask', 'fastapi', 'pandas', 'numpy', 'pytest', 'celery', 'sql', 'rest api'] },
    { titleKeywords: ['php developer', 'php software engineer'], impliedSkills: ['php', 'laravel', 'symfony', 'codeigniter', 'mysql', 'apache', 'nginx', 'rest api'] },
    { titleKeywords: ['.net developer', 'c# developer', 'dotnet developer'], impliedSkills: ['c#', '.net', 'asp.net', 'entity framework', 'sql server', 'azure', 'visual studio', 'rest api'] },
    { titleKeywords: ['ruby developer', 'ruby on rails developer'], impliedSkills: ['ruby', 'ruby on rails', 'sinatra', 'rspec', 'postgresql', 'sidekiq', 'erb'] },
    { titleKeywords: ['go developer', 'golang developer'], impliedSkills: ['go', 'golang', 'gin', 'echo', 'grpc', 'microservices', 'concurrency', 'docker', 'kubernetes'] },
    { titleKeywords: ['rust developer', 'rust software engineer'], impliedSkills: ['rust', 'cargo', 'tokio', 'webassembly', 'systems programming', 'memory safety', 'concurrency'] },
    { titleKeywords: ['scala developer'], impliedSkills: ['scala', 'akka', 'spark', 'kafka', 'functional programming', 'jvm', 'sbt'] },
    // ── Full-Stack / Mobile ──
    { titleKeywords: ['fullstack developer', 'full-stack developer'], impliedSkills: ['html', 'css', 'javascript', 'typescript', 'react', 'angular', 'vue', 'node.js', 'express', 'django', 'sql', 'mongodb', 'api'] },
    { titleKeywords: ['software engineer', 'software developer', 'application developer'], impliedSkills: ['programming', 'algorithms', 'data structures', 'git', 'debugging', 'object oriented programming', 'agile', 'unit testing'] },
    { titleKeywords: ['mobile developer', 'android developer', 'ios developer'], impliedSkills: ['flutter', 'react native', 'swift', 'kotlin', 'ios', 'android', 'dart', 'xamarin'] },
    // ── DevOps / Cloud / Infra ──
    { titleKeywords: ['devops engineer', 'devops', 'sre', 'site reliability engineer'], impliedSkills: ['docker', 'kubernetes', 'terraform', 'ansible', 'jenkins', 'github actions', 'gitlab ci', 'ci/cd', 'aws', 'azure', 'gcp', 'nginx', 'linux'] },
    { titleKeywords: ['cloud engineer', 'cloud architect'], impliedSkills: ['aws', 'azure', 'gcp', 'terraform', 'cloudformation', 'docker', 'kubernetes', 'serverless', 'lambda'] },
    { titleKeywords: ['platform engineer'], impliedSkills: ['platform engineering', 'internal tools', 'ci/cd', 'kubernetes', 'terraform', 'developer experience', 'docker', 'automation'] },
    { titleKeywords: ['release engineer'], impliedSkills: ['release management', 'ci/cd', 'jenkins', 'git', 'branching', 'versioning', 'automation', 'bash', 'python'] },
    { titleKeywords: ['build engineer'], impliedSkills: ['build systems', 'cmake', 'make', 'bazel', 'ci/cd', 'automation', 'scripting', 'python', 'bash'] },
    { titleKeywords: ['observability engineer'], impliedSkills: ['observability', 'monitoring', 'grafana', 'prometheus', 'datadog', 'splunk', 'logging', 'tracing', 'elastic'] },
    { titleKeywords: ['network engineer'], impliedSkills: ['networking', 'cisco', 'ccna', 'ccnp', 'routing', 'switching', 'firewall', 'tcp/ip', 'vpn', 'dns', 'dhcp'] },
    { titleKeywords: ['systems administrator', 'sysadmin'], impliedSkills: ['linux', 'windows server', 'bash', 'powershell', 'active directory', 'dns', 'dhcp', 'virtualization', 'vmware'] },
    // ── Security ──
    { titleKeywords: ['security engineer', 'cybersecurity', 'penetration tester'], impliedSkills: ['cybersecurity', 'penetration testing', 'owasp', 'ssl', 'oauth', 'jwt', 'encryption', 'firewall', 'soc'] },
    // ── QA / Testing ──
    { titleKeywords: ['qa engineer', 'test engineer', 'automation engineer'], impliedSkills: ['selenium', 'cypress', 'playwright', 'jest', 'pytest', 'automation testing', 'manual testing', 'junit', 'vitest'] },
    { titleKeywords: ['performance engineer', 'performance tester'], impliedSkills: ['performance testing', 'load testing', 'jmeter', 'gatling', 'profiling', 'optimization', 'stress testing'] },
    { titleKeywords: ['manual qa tester', 'manual tester', 'qa analyst'], impliedSkills: ['manual testing', 'test cases', 'bug tracking', 'jira', 'regression testing', 'black box testing', 'functional testing'] },
    // ── Embedded / Hardware / Robotics ──
    { titleKeywords: ['firmware engineer', 'firmware developer'], impliedSkills: ['firmware', 'c', 'c++', 'embedded', 'rtos', 'microcontroller', 'arm', 'i2c', 'spi', 'uart'] },
    { titleKeywords: ['robotics engineer', 'robotics software engineer'], impliedSkills: ['robotics', 'ros', 'c++', 'python', 'computer vision', 'kinematics', 'sensors', 'embedded', 'slam'] },
    { titleKeywords: ['hardware engineer', 'hardware designer'], impliedSkills: ['hardware', 'pcb', 'circuit design', 'verilog', 'vhdl', 'fpga', 'embedded', 'oscilloscope', 'signal processing'] },
    { titleKeywords: ['embedded systems engineer', 'embedded developer'], impliedSkills: ['embedded', 'c', 'c++', 'rtos', 'microcontroller', 'arm', 'iot', 'spi', 'i2c', 'firmware'] },
    // ── Blockchain ──
    { titleKeywords: ['blockchain developer', 'web3 developer'], impliedSkills: ['blockchain', 'web3', 'smart contract', 'ethereum', 'solidity', 'rust', 'go'] },
    // ── Design / Product ──
    { titleKeywords: ['ui/ux designer', 'ui designer', 'ux designer'], impliedSkills: ['figma', 'sketch', 'adobe xd', 'ui', 'ux', 'prototype', 'wireframe', 'user research'] },
    { titleKeywords: ['product designer'], impliedSkills: ['figma', 'sketch', 'adobe xd', 'ui', 'ux', 'design thinking', 'prototyping', 'user research', 'interaction design'] },
    { titleKeywords: ['graphic designer'], impliedSkills: ['photoshop', 'illustrator', 'indesign', 'branding', 'visual design', 'adobe creative suite'] },
    { titleKeywords: ['3d artist', '3d modeler'], impliedSkills: ['3d modeling', 'blender', 'maya', '3ds max', 'zbrush', 'texturing', 'rendering', 'substance painter'] },
    { titleKeywords: ['ar/vr developer', 'augmented reality developer', 'virtual reality developer'], impliedSkills: ['ar', 'vr', 'unity', 'unreal engine', 'c#', 'c++', '3d modeling', 'spatial computing', 'oculus'] },
    // ── Management / Agile ──
    { titleKeywords: ['product manager', 'pm'], impliedSkills: ['agile', 'scrum', 'kanban', 'jira', 'product strategy', 'roadmap', 'user research'] },
    { titleKeywords: ['project manager'], impliedSkills: ['agile', 'scrum', 'kanban', 'jira', 'pmp', 'project planning', 'risk management'] },
    { titleKeywords: ['scrum master'], impliedSkills: ['scrum', 'agile', 'kanban', 'jira', 'facilitation', 'coaching', 'sprint planning', 'retrospectives'] },
    { titleKeywords: ['agile coach'], impliedSkills: ['agile', 'scrum', 'kanban', 'coaching', 'facilitation', 'team leadership', 'jira', 'continuous improvement'] },
    { titleKeywords: ['engineering manager', 'development manager'], impliedSkills: ['engineering management', 'leadership', 'agile', 'hiring', 'mentoring', 'jira', 'confluence', 'code review'] },
    { titleKeywords: ['tech lead', 'technical lead'], impliedSkills: ['leadership', 'architecture', 'system design', 'mentoring', 'code review', 'agile', 'git', 'best practices'] },
    { titleKeywords: ['solution architect', 'solutions architect'], impliedSkills: ['architecture', 'system design', 'cloud', 'aws', 'azure', 'microservices', 'api design', 'enterprise architecture'] },
    { titleKeywords: ['enterprise architect'], impliedSkills: ['enterprise architecture', 'togaf', 'cloud', 'soa', 'integration', 'governance', 'system design'] },
    // ── Marketing / Content ──
    { titleKeywords: ['seo specialist', 'seo manager'], impliedSkills: ['seo', 'google analytics', 'semrush', 'ahrefs', 'content strategy', 'keyword research', 'technical seo', 'link building'] },
    { titleKeywords: ['digital marketing manager', 'digital marketer'], impliedSkills: ['digital marketing', 'seo', 'sem', 'social media', 'content marketing', 'google ads', 'analytics', 'email marketing'] },
    { titleKeywords: ['content writer', 'copywriter', 'content creator'], impliedSkills: ['content writing', 'copywriting', 'seo', 'blogging', 'social media', 'marketing', 'content strategy', 'editing'] },
    { titleKeywords: ['social media manager', 'social media specialist'], impliedSkills: ['social media', 'facebook', 'instagram', 'linkedin', 'twitter', 'content strategy', 'analytics', 'hootsuite', 'buffer', 'community management'] },
    { titleKeywords: ['growth hacker', 'growth marketer'], impliedSkills: ['growth marketing', 'a/b testing', 'analytics', 'funnel optimization', 'viral marketing', 'seo', 'sem', 'product led growth'] },
    { titleKeywords: ['email marketing specialist'], impliedSkills: ['email marketing', 'mailchimp', 'klaviyo', 'automation', 'segmentation', 'crm', 'campaign management', 'copywriting'] },
    { titleKeywords: ['crm specialist', 'crm manager'], impliedSkills: ['salesforce', 'hubspot', 'zoho', 'crm', 'automation', 'email marketing', 'customer journey', 'data analysis'] },
    { titleKeywords: ['ecommerce specialist', 'ecommerce manager'], impliedSkills: ['ecommerce', 'shopify', 'woocommerce', 'magento', 'bigcommerce', 'conversion rate optimization', 'analytics', 'product management'] },
    // ── Business / Sales ──
    { titleKeywords: ['business analyst', 'ba'], impliedSkills: ['business analysis', 'requirements gathering', 'sql', 'excel', 'power bi', 'tableau', 'process modeling', 'stakeholder management', 'jira'] },
    { titleKeywords: ['business development manager', 'bdm', 'business developer'], impliedSkills: ['business development', 'sales', 'crm', 'lead generation', 'negotiation', 'market research', 'partnerships'] },
    { titleKeywords: ['sales engineer', 'pre-sales engineer'], impliedSkills: ['sales', 'technical sales', 'product demonstration', 'solution design', 'crm', 'presentation', 'rfp'] },
    { titleKeywords: ['customer success manager', 'csm'], impliedSkills: ['customer success', 'crm', 'account management', 'onboarding', 'retention', 'saas', 'zendesk', 'intercom'] },
    { titleKeywords: ['account manager'], impliedSkills: ['account management', 'crm', 'sales', 'client relations', 'negotiation', 'contract management', 'upselling'] },
    // ── Finance / Accounting ──
    { titleKeywords: ['financial analyst'], impliedSkills: ['financial analysis', 'excel', 'valuation', 'modeling', ' forecasting', 'power bi', 'tableau', 'accounting', 'investment analysis'] },
    { titleKeywords: ['accountant'], impliedSkills: ['accounting', 'bookkeeping', 'quickbooks', 'sap', 'ifrs', 'tax', 'audit', 'financial reporting', 'excel'] },
    { titleKeywords: ['auditor'], impliedSkills: ['audit', 'accounting', 'ifrs', 'gaap', 'internal audit', 'compliance', 'risk assessment', 'excel'] },
    { titleKeywords: ['tax specialist', 'tax consultant'], impliedSkills: ['tax', 'accounting', 'ifrs', 'vat', 'gst', 'compliance', 'financial reporting', 'excel'] },
    // ── Admin / Operations ──
    { titleKeywords: ['operations manager', 'operations specialist'], impliedSkills: ['operations management', 'process improvement', 'lean', 'six sigma', 'supply chain', 'logistics', 'project management'] },
    { titleKeywords: ['supply chain manager', 'logistics manager'], impliedSkills: ['supply chain', 'logistics', 'procurement', 'inventory', 'warehouse', 'erp', 'sap', 'lean', 'six sigma'] },
    // ── Writing / Support ──
    { titleKeywords: ['technical writer', 'technical author'], impliedSkills: ['technical writing', 'documentation', 'markdown', 'confluence', 'api documentation', 'git', 'swagger', 'postman'] },
    { titleKeywords: ['it support', 'helpdesk', 'technical support'], impliedSkills: ['it support', 'troubleshooting', 'windows', 'linux', 'ticketing', 'helpdesk', 'hardware', 'networking', 'active directory'] },
    // ── Healthcare ──
    { titleKeywords: ['doctor', 'physician', 'medical doctor'], impliedSkills: ['medicine', 'clinical', 'diagnosis', 'treatment', 'patient care', 'medical records', 'epic', 'cerner'] },
    { titleKeywords: ['nurse', 'registered nurse'], impliedSkills: ['nursing', 'patient care', 'clinical', 'medication administration', 'epic', 'cerner', 'vital signs', 'cpr'] },
    { titleKeywords: ['pharmacist'], impliedSkills: ['pharmacy', 'pharmacology', 'medication', 'clinical', 'patient counseling', 'drug interactions', 'inventory'] },
    // ── Education / Research ──
    { titleKeywords: ['teacher', 'instructor', 'educator'], impliedSkills: ['teaching', 'curriculum', 'lesson planning', 'assessment', 'classroom management', 'e-learning', 'pedagogy', 'microsoft office'] },
    { titleKeywords: ['trainer', 'corporate trainer', 'learning specialist'], impliedSkills: ['training', 'instructional design', 'adult learning', 'e-learning', 'scorm', 'lms', 'presentation', 'microsoft office'] },
    { titleKeywords: ['research scientist', 'research engineer'], impliedSkills: ['research', 'experiment design', 'data analysis', 'python', 'r', 'matlab', 'statistics', 'latex', 'academic writing'] },
];

export interface SkillExpansion {
    allSkills: string[];
    explicitSkills: string[];
    impliedProven: string[];
    impliedUnproven: string[];
}

function hasEvidence(cvText: string, skill: string): boolean {
    const lowerText = cvText.toLowerCase();
    const skillLower = skill.toLowerCase();

    // Direct mention of the skill itself
    if (lowerText.includes(skillLower)) return true;

    // Check related terms from SEMANTIC_GROUPS
    for (const group of SEMANTIC_GROUPS) {
        if (group.terms.includes(skillLower)) {
            for (const term of group.terms) {
                if (term !== skillLower && lowerText.includes(term)) {
                    return true;
                }
            }
        }
    }

    return false;
}

function expandCvSkillsWithTitle(cvText: string, cvSkills: string[]): SkillExpansion {
    const lowerText = cvText.toLowerCase();
    const explicitSkills = cvSkills.map(s => s.toLowerCase());
    const explicitSet = new Set(explicitSkills);
    const impliedProven: string[] = [];
    const impliedUnproven: string[] = [];

    for (const rule of TITLE_IMPLICIT_SKILLS) {
        const hasTitle = rule.titleKeywords.some(kw => lowerText.includes(kw));
        if (hasTitle) {
            for (const skill of rule.impliedSkills) {
                const skillLower = skill.toLowerCase();
                if (explicitSet.has(skillLower)) continue;

                if (hasEvidence(cvText, skillLower)) {
                    impliedProven.push(skillLower);
                } else {
                    impliedUnproven.push(skillLower);
                }
            }
        }
    }

    return {
        allSkills: [...explicitSkills, ...impliedProven, ...impliedUnproven],
        explicitSkills,
        impliedProven,
        impliedUnproven,
    };
}

function expandSemanticMatches(cvSkills: string[], jdSkills: string[]): { matches: string[]; score: number } {
    const cvLower = new Set(cvSkills.map(s => s.toLowerCase()));
    const jdLower = new Set(jdSkills.map(s => s.toLowerCase()));

    const matched = new Set<string>();
    let matchCount = 0;

    for (const group of SEMANTIC_GROUPS) {
        const groupLower = group.terms.map(t => t.toLowerCase());
        const cvHas = groupLower.some(t => cvLower.has(t));
        const jdHas = groupLower.some(t => jdLower.has(t));

        if (cvHas && jdHas) {
            matchCount++;
            const cvTerms = groupLower.filter(t => cvLower.has(t));
            const jdTerms = groupLower.filter(t => jdLower.has(t));
            matched.add(`${cvTerms[0]}↔${jdTerms[0]}`);
        }
    }

    // Normalize score: max ~15 points
    const score = Math.min(15, Math.round((matchCount / Math.max(jdLower.size * 0.3, 3)) * 15));
    return { matches: Array.from(matched), score };
}

// ── 5. Section-Level Semantic Matching ───────────────────────────────────────

function computeSectionMatch(
    cvSummary: string,
    cvExperience: string,
    cvSkills: string,
    jdTitle: string,
    jdResponsibilities: string[],
    jdRequiredSkills: string[],
): number {
    let score = 0;

    // Summary vs Job Title match
    const summaryLower = cvSummary.toLowerCase();
    const titleWords = jdTitle.toLowerCase().split(/\s+/).filter(w => w.length > 2);
    let titleHits = 0;
    for (const w of titleWords) {
        if (summaryLower.includes(w)) titleHits++;
    }
    score += Math.min(4, Math.round((titleHits / Math.max(titleWords.length, 1)) * 4));

    // Experience vs Responsibilities overlap
    const expLower = cvExperience.toLowerCase();
    let respHits = 0;
    for (const resp of jdResponsibilities) {
        const respWords = resp.toLowerCase().split(/\s+/).filter(w => w.length > 3);
        const hits = respWords.filter(w => expLower.includes(w)).length;
        if (hits >= respWords.length * 0.3) respHits++;
    }
    score += Math.min(4, Math.round((respHits / Math.max(jdResponsibilities.length, 1)) * 4));

    // Skills vs Required Skills direct overlap
    const skillsLower = cvSkills.toLowerCase();
    let skillHits = 0;
    for (const s of jdRequiredSkills) {
        if (skillsLower.includes(s.toLowerCase())) skillHits++;
    }
    score += Math.min(2, Math.round((skillHits / Math.max(jdRequiredSkills.length, 1)) * 2));

    return score;
}

// ── Main Bridge Function ────────────────────────────────────────────────────

export function runRuleBasedSemanticBridge(
    cvText: string,
    cvSkills: string[],
    parsedJD: ParsedJobDescription,
): RuleBasedBridgeResult {
    const notes: string[] = [];

    // 1. Domain overlap
    const cvDomains = detectDomains(cvText + ' ' + cvSkills.join(' '));
    const jdDomains = detectDomains(
        parsedJD.jobTitle + ' ' +
        parsedJD.requiredSkills.join(' ') + ' ' +
        parsedJD.responsibilities.join(' ') +
        parsedJD.niceToHaveSkills.join(' ')
    );
    const domainMatch = computeDomainMatch(cvDomains, jdDomains);
    if (cvDomains.length > 0 && jdDomains.length > 0) {
        const overlap = cvDomains.filter(d => jdDomains.includes(d) || DOMAINS.find(x => x.name === d)?.relatedDomains.some(r => jdDomains.includes(r)));
        notes.push(`Domain overlap: ${overlap.join(', ') || 'none'} (CV: ${cvDomains.join(', ')}, JD: ${jdDomains.join(', ')})`);
    } else {
        notes.push('Domain detection: insufficient signals for clear domain matching.');
    }

    // 2. Seniority alignment
    // Extract seniority from CV text using simple patterns
    const cvSeniorityMatch = cvText.match(/\b(intern|junior|jr\.?|mid|senior|sr\.?|lead|principal|manager|director|executive)\b/gi);
    const cvSeniority = cvSeniorityMatch ? cvSeniorityMatch[0].toLowerCase().replace(/\.?$/, '').replace('jr', 'junior').replace('sr', 'senior') : '';
    const seniorityMatch = computeSeniorityMatch(cvSeniority, parsedJD.seniorityLevel);
    if (cvSeniority && parsedJD.seniorityLevel !== 'unspecified') {
        notes.push(`Seniority alignment: CV=${cvSeniority} vs JD=${parsedJD.seniorityLevel} → ${seniorityMatch}/20`);
    }

    // 3. Title-implied skills expansion (with evidence-based confidence)
    const skillExpansion = expandCvSkillsWithTitle(cvText, cvSkills);
    const allJdSkills = [...parsedJD.requiredSkills, ...parsedJD.niceToHaveSkills];

    // 4. Skill taxonomy overlap — weighted by confidence
    // explicit = 100%, impliedProven = 70%, impliedUnproven = 30%
    const explicitCluster = clusterOverlap(skillExpansion.explicitSkills, allJdSkills);
    const provenCluster   = clusterOverlap([...skillExpansion.explicitSkills, ...skillExpansion.impliedProven], allJdSkills);
    const fullCluster     = clusterOverlap(skillExpansion.allSkills, allJdSkills);

    const weightedClusterScore =
        explicitCluster.score +
        0.70 * (provenCluster.score - explicitCluster.score) +
        0.30 * (fullCluster.score - provenCluster.score);

    notes.push(...explicitCluster.notes.slice(0, 4));
    if (skillExpansion.impliedProven.length > 0 || skillExpansion.impliedUnproven.length > 0) {
        const provenN = skillExpansion.impliedProven.slice(0, 3);
        const unprovenN = skillExpansion.impliedUnproven.slice(0, 3);
        notes.push(`Title-implied proven (70%): ${provenN.join(', ') || 'none'} | unproven (30%): ${unprovenN.join(', ') || 'none'}`);
    }

    // 5. Semantic expansion — weighted by confidence
    const explicitSemantic = expandSemanticMatches(skillExpansion.explicitSkills, allJdSkills);
    const provenSemantic   = expandSemanticMatches([...skillExpansion.explicitSkills, ...skillExpansion.impliedProven], allJdSkills);
    const fullSemantic     = expandSemanticMatches(skillExpansion.allSkills, allJdSkills);

    const weightedSemanticScore =
        explicitSemantic.score +
        0.70 * (provenSemantic.score - explicitSemantic.score) +
        0.30 * (fullSemantic.score - provenSemantic.score);

    if (fullSemantic.matches.length > 0) {
        notes.push(`Semantic expansions matched: ${fullSemantic.matches.slice(0, 6).join(', ')}`);
    }

    // 6. Section-level match — weighted by confidence
    const cvSummary = cvText.slice(0, 800);
    const cvExperience = cvText.slice(800, 3000);
    const explicitSection = computeSectionMatch(cvSummary, cvExperience, skillExpansion.explicitSkills.join(' '), parsedJD.jobTitle, parsedJD.responsibilities, parsedJD.requiredSkills);
    const provenSection   = computeSectionMatch(cvSummary, cvExperience, [...skillExpansion.explicitSkills, ...skillExpansion.impliedProven].join(' '), parsedJD.jobTitle, parsedJD.responsibilities, parsedJD.requiredSkills);
    const fullSection     = computeSectionMatch(cvSummary, cvExperience, skillExpansion.allSkills.join(' '), parsedJD.jobTitle, parsedJD.responsibilities, parsedJD.requiredSkills);

    const weightedSectionScore =
        explicitSection +
        0.70 * (provenSection - explicitSection) +
        0.30 * (fullSection - provenSection);

    const totalScore = Math.min(100, domainMatch + seniorityMatch + weightedClusterScore + weightedSemanticScore + weightedSectionScore);

    return {
        score: totalScore,
        breakdown: {
            domainMatch,
            seniorityMatch,
            skillOverlap: weightedClusterScore,
            keywordExpansion: weightedSemanticScore,
            sectionMatch: weightedSectionScore,
        },
        notes,
        expandedMatches: fullSemantic.matches,
        domainOverlap: cvDomains.filter(d => jdDomains.includes(d)),
        skillExpansion,
    };
}