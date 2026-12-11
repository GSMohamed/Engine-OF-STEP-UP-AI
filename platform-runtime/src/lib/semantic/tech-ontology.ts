/**
 * Curated English-Only Tech Skill Ontology
 * Ported and filtered from src/lib/skill-ontology.ts
 * 
 * Rules applied:
 * 1. Tech domains ONLY (Programming, Frontend, Backend, Mobile, Cloud, DevOps, AI/Data, DB, QA, Security, Networks)
 * 2. English ONLY (strictly filtered: zero Arabic characters)
 */

export interface TechSkillEntry {
    canonical: string;
    aliases: string[];
}

export const TECH_SKILLS_ONTOLOGY: TechSkillEntry[] = [
    // ── Programming Languages ──
    { canonical: 'python', aliases: ['python', 'py', 'python3'] },
    { canonical: 'javascript', aliases: ['javascript', 'js', 'ecmascript', 'es6', 'es2015'] },
    { canonical: 'typescript', aliases: ['typescript', 'ts'] },
    { canonical: 'java', aliases: ['java', 'jdk', 'jvm'] },
    { canonical: 'c#', aliases: ['c#', 'c sharp', 'csharp', 'dotnet'] },
    { canonical: 'c++', aliases: ['c++', 'cpp'] },
    { canonical: 'c', aliases: ['c language', 'c programming'] },
    { canonical: 'go', aliases: ['go', 'golang'] },
    { canonical: 'rust', aliases: ['rust', 'rustlang'] },
    { canonical: 'ruby', aliases: ['ruby', 'rb'] },
    { canonical: 'php', aliases: ['php', 'php8'] },
    { canonical: 'swift', aliases: ['swift'] },
    { canonical: 'kotlin', aliases: ['kotlin', 'kt'] },
    { canonical: 'scala', aliases: ['scala'] },
    { canonical: 'r', aliases: ['r', 'r language', 'rlang'] },
    { canonical: 'matlab', aliases: ['matlab'] },
    { canonical: 'shell scripting', aliases: ['bash', 'shell', 'sh', 'zsh', 'powershell', 'shell scripting'] },
    { canonical: 'sql', aliases: ['sql', 'structured query language', 'postgresql', 'postgres', 'mysql', 'mssql', 'sql server', 'sqlite', 'plsql', 'tsql'] },
    { canonical: 'html', aliases: ['html', 'html5'] },
    { canonical: 'css', aliases: ['css', 'css3', 'sass', 'scss', 'less'] },
    { canonical: 'dart', aliases: ['dart'] },

    // ── Frontend Frameworks & Web ──
    { canonical: 'react', aliases: ['react', 'reactjs', 'react.js'] },
    { canonical: 'angular', aliases: ['angular', 'angularjs', 'angular.js'] },
    { canonical: 'vue.js', aliases: ['vue', 'vuejs', 'vue.js', 'vue 3'] },
    { canonical: 'svelte', aliases: ['svelte', 'sveltekit'] },
    { canonical: 'next.js', aliases: ['next', 'nextjs', 'next.js'] },
    { canonical: 'nuxt.js', aliases: ['nuxt', 'nuxtjs', 'nuxt.js'] },
    { canonical: 'jquery', aliases: ['jquery'] },
    { canonical: 'bootstrap', aliases: ['bootstrap'] },
    { canonical: 'tailwindcss', aliases: ['tailwind', 'tailwindcss', 'tailwind css'] },
    { canonical: 'material ui', aliases: ['material ui', 'mui', 'material design'] },

    // ── Backend Frameworks & APIs ──
    { canonical: 'node.js', aliases: ['node', 'nodejs', 'node.js'] },
    { canonical: 'express.js', aliases: ['express', 'expressjs', 'express.js'] },
    { canonical: 'django', aliases: ['django', 'django rest framework', 'drf'] },
    { canonical: 'flask', aliases: ['flask'] },
    { canonical: 'fastapi', aliases: ['fastapi', 'fast api'] },
    { canonical: 'spring', aliases: ['spring', 'spring boot', 'springboot'] },
    { canonical: 'asp.net', aliases: ['asp.net', 'asp', '.net', 'dotnet', 'dotnet core'] },
    { canonical: 'ruby on rails', aliases: ['rails', 'ruby on rails', 'ror'] },
    { canonical: 'laravel', aliases: ['laravel'] },
    { canonical: 'nestjs', aliases: ['nestjs', 'nest.js', 'nest'] },
    { canonical: 'graphql', aliases: ['graphql', 'gql', 'apollo'] },
    { canonical: 'rest api', aliases: ['rest', 'rest api', 'restful', 'restful api', 'api design'] },
    { canonical: 'grpc', aliases: ['grpc', 'protobuf'] },

    // ── Mobile ──
    { canonical: 'react native', aliases: ['react native', 'rn'] },
    { canonical: 'flutter', aliases: ['flutter'] },
    { canonical: 'android development', aliases: ['android', 'android development', 'android sdk'] },
    { canonical: 'ios development', aliases: ['ios', 'ios development', 'swiftui', 'uikit'] },

    // ── Databases & Caching ──
    { canonical: 'mongodb', aliases: ['mongodb', 'mongo'] },
    { canonical: 'redis', aliases: ['redis'] },
    { canonical: 'elasticsearch', aliases: ['elasticsearch', 'elastic', 'elk'] },
    { canonical: 'cassandra', aliases: ['cassandra'] },
    { canonical: 'dynamodb', aliases: ['dynamodb', 'amazon dynamodb'] },
    { canonical: 'postgresql', aliases: ['postgresql', 'postgres', 'psql'] },
    { canonical: 'mysql', aliases: ['mysql'] },
    { canonical: 'sqlite', aliases: ['sqlite', 'sqlite3'] },
    { canonical: 'oracle database', aliases: ['oracle', 'oracle db', 'oracle database'] },
    { canonical: 'firebase', aliases: ['firebase', 'firestore'] },
    { canonical: 'supabase', aliases: ['supabase'] },
    { canonical: 'data warehouse', aliases: ['data warehouse', 'dw', 'dwh', 'data warehousing'] },

    // ── Cloud & Infrastructure ──
    { canonical: 'aws', aliases: ['aws', 'amazon web services', 'ec2', 's3', 'lambda'] },
    { canonical: 'azure', aliases: ['azure', 'microsoft azure', 'azure devops'] },
    { canonical: 'google cloud', aliases: ['gcp', 'google cloud', 'google cloud platform'] },
    { canonical: 'docker', aliases: ['docker', 'containerization', 'containers'] },
    { canonical: 'kubernetes', aliases: ['kubernetes', 'k8s', 'helm'] },
    { canonical: 'terraform', aliases: ['terraform', 'iac', 'infrastructure as code'] },
    { canonical: 'ansible', aliases: ['ansible'] },
    { canonical: 'jenkins', aliases: ['jenkins'] },
    { canonical: 'ci/cd', aliases: ['ci/cd', 'continuous integration', 'continuous deployment', 'github actions', 'gitlab ci'] },
    { canonical: 'linux', aliases: ['linux', 'ubuntu', 'centos', 'debian', 'redhat'] },

    // ── Data Science, AI & Machine Learning ──
    { canonical: 'machine learning', aliases: ['machine learning', 'ml', 'statistical modeling'] },
    { canonical: 'deep learning', aliases: ['deep learning', 'neural networks', 'ann', 'cnn', 'rnn', 'lstm'] },
    { canonical: 'artificial intelligence', aliases: ['artificial intelligence', 'ai', 'genai', 'generative ai'] },
    { canonical: 'data science', aliases: ['data science', 'predictive modeling'] },
    { canonical: 'natural language processing', aliases: ['nlp', 'natural language processing', 'transformers', 'bert'] },
    { canonical: 'computer vision', aliases: ['computer vision', 'cv', 'opencv', 'object detection', 'yolo'] },
    { canonical: 'tensorflow', aliases: ['tensorflow', 'tf'] },
    { canonical: 'pytorch', aliases: ['pytorch', 'torch'] },
    { canonical: 'scikit-learn', aliases: ['scikit-learn', 'sklearn'] },
    { canonical: 'pandas', aliases: ['pandas'] },
    { canonical: 'numpy', aliases: ['numpy'] },
    { canonical: 'large language models', aliases: ['llm', 'llms', 'large language models', 'langchain', 'rag', 'retrieval-augmented generation'] },

    // ── Big Data & Business Intelligence ──
    { canonical: 'apache spark', aliases: ['spark', 'apache spark', 'pyspark'] },
    { canonical: 'hadoop', aliases: ['hadoop', 'hdfs', 'mapreduce'] },
    { canonical: 'apache kafka', aliases: ['kafka', 'apache kafka', 'event streaming'] },
    { canonical: 'airflow', aliases: ['airflow', 'apache airflow'] },
    { canonical: 'snowflake', aliases: ['snowflake'] },
    { canonical: 'databricks', aliases: ['databricks'] },
    { canonical: 'power bi', aliases: ['power bi', 'powerbi', 'dax'] },
    { canonical: 'tableau', aliases: ['tableau'] },
    { canonical: 'looker', aliases: ['looker'] },
    { canonical: 'excel', aliases: ['excel', 'advanced excel', 'vlookup', 'pivot tables', 'spreadsheets'] },
    { canonical: 'etl', aliases: ['etl', 'elt', 'data pipelines', 'data ingestion'] },

    // ── Testing & QA ──
    { canonical: 'unit testing', aliases: ['unit testing', 'unit tests'] },
    { canonical: 'integration testing', aliases: ['integration testing'] },
    { canonical: 'end-to-end testing', aliases: ['e2e', 'e2e testing', 'end-to-end testing'] },
    { canonical: 'selenium', aliases: ['selenium', 'selenium webdriver'] },
    { canonical: 'cypress', aliases: ['cypress'] },
    { canonical: 'playwright', aliases: ['playwright'] },
    { canonical: 'jest', aliases: ['jest'] },
    { canonical: 'pytest', aliases: ['pytest'] },
    { canonical: 'test automation', aliases: ['test automation', 'automated testing', 'qa automation'] },

    // ── Cybersecurity & Networking ──
    { canonical: 'cybersecurity', aliases: ['cybersecurity', 'information security', 'infosec'] },
    { canonical: 'penetration testing', aliases: ['penetration testing', 'pen testing', 'ethical hacking'] },
    { canonical: 'network security', aliases: ['network security', 'firewall', 'vpn'] },
    { canonical: 'siem', aliases: ['siem', 'soc', 'splunk', 'qradar'] },
    { canonical: 'vulnerability assessment', aliases: ['vulnerability assessment', 'vapt', 'nessus'] },
    { canonical: 'cryptography', aliases: ['cryptography', 'encryption', 'tls', 'ssl'] },
    { canonical: 'computer networking', aliases: ['networking', 'tcp/ip', 'dns', 'dhcp', 'routing', 'switching'] }
];

// Pre-built reverse map for fast O(1) canonical resolution
const ALIAS_TO_CANONICAL = new Map<string, string>();

for (const entry of TECH_SKILLS_ONTOLOGY) {
    ALIAS_TO_CANONICAL.set(entry.canonical.toLowerCase().trim(), entry.canonical);
    for (const alias of entry.aliases) {
        // Enforce English only (no Arabic characters)
        if (!/[\u0600-\u06FF]/.test(alias)) {
            ALIAS_TO_CANONICAL.set(alias.toLowerCase().trim(), entry.canonical);
        }
    }
}

/**
 * Lookup a tech token to its canonical English form
 */
export function lookupTechSkill(token: string): string | null {
    const norm = token.toLowerCase().trim();
    return ALIAS_TO_CANONICAL.get(norm) || null;
}

/**
 * Returns all English tech aliases for a canonical skill
 */
export function getEnglishTechAliases(canonical: string): string[] {
    const entry = TECH_SKILLS_ONTOLOGY.find(e => e.canonical.toLowerCase() === canonical.toLowerCase());
    return entry ? entry.aliases.filter(a => !/[\u0600-\u06FF]/.test(a)) : [];
}
