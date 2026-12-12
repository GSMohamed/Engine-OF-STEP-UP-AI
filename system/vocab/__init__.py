"""Domain vocabulary for the extraction stage (package re-export).

Mirrors Table 4 of asi-09-00154: the seven entity types the paper's NER model
predicts (PROGRAMMING_LANGUAGE, FOREIGN_LANGUAGE, LEVEL, CERTIFICATION,
WORK_EXPERIENCE, EXPERIENCE_YEARS, SOFT_SKILL, EDUCATION).
The paper complements its NER training data with exactly this kind of
"dictionaries + regex rules" resource, so we use the same construction.
"""
import re

# ---------------------------------------------------------------- programming
PROGRAMMING_LANGUAGES = [
    "java", "python", "javascript", "typescript", "c++", "c#", "c", "php", "ruby",
    "golang", "go", "rust", "kotlin", "swift", "scala", "perl", "r", "matlab",
    "bash", "shell", "powershell", "sql", "pl/sql", "t-sql", "html", "css",
    "dart", "objective-c", "vba", "assembly", "groovy", "julia", "elixir",
]
PROGRAMMING_FRAMEWORKS = [
    "spring boot", "spring", "django", "flask", "laravel", "react", "angular",
    "vue", "vue.js", "node.js", "nodejs", "node js", "express", "express.js",
    ".net", "asp.net", "rails", "ruby on rails", "flutter", "react native",
    "next.js", "nuxt.js", "jquery", "bootstrap", "tailwind", "kotlin",
    "pandas", "numpy", "scikit-learn", "sklearn", "tensorflow", "pytorch",
    "keras", "xgboost", "opencv", "spark", "pyspark", "hadoop", "kafka",
    "hibernate", "jpa", "selenium", "cypress", "pytest", "junit", "maven",
    "gradle", "webpack", "graphql", "rest api", "restful api", "microservices",
    "wordpress", "woocommerce", "shopify", "unity", " unreal engine",
]
PROGRAMMING_TOOLS = [
    "docker", "kubernetes", "k8s", "jenkins", "git", "github", "gitlab",
    "terraform", "ansible", "aws", "azure", "gcp", "google cloud",
    "linux", "unix", "centos", "ubuntu", "red hat", "vmware", "ci/cd",
    "gitlab ci", "github actions", "prometheus", "grafana", "elk",
    "elasticsearch", "mongodb", "mysql", "postgresql", "postgres",
    "oracle", "sql server", "sqlite", "redis", "cassandra", "dynamodb",
    "firebase", "mariadb", "db2", "nosql", "hbase", "bigtable", "data lake",
    "ssis", "ssrs", "tableau", "power bi", "qlik", "informatica", "talend",
    "active directory", "exchange", "sharepoint", "network security",
    "firewall", " penetration testing", "burp suite", "metasploit", "wireshark",
]

# ---------------------------------------------------------------- foreign langs
FOREIGN_LANGUAGES = [
    "english", "arabic", "french", "german", "spanish", "italian", "dutch",
    "portuguese", "russian", "chinese", "mandarin", "japanese", "korean",
    "hindi", "urdu", "turkish", "polish", "romanian", "greek", "hebrew",
    "swedish", "norwegian", "danish", "finnish", "czech", "hungarian",
    "bulgarian", "ukrainian", "persian", "bengali", "tamil", "thai",
    "vietnamese", "indonesian", "malay", "cantonese", "afrikaans",
    "croatian", "serbian", "slovak", "slovenian", "lithuanian", "latvian",
    "estonian", "albanian", "amharic", "swahili", "hausa", "yoruba", "kurdish",
]

# ---------------------------------------------------------------- levels
# Paper: beginner 0.25, intermediate 0.50, advanced 0.75, expert 1.00
# CEFR: A1 .17 A2 .33 B1 .50 B2 .67 C1 .83 C2 1.00
LEVEL_MAP = {
    "beginner": 0.25, "basic": 0.25, "novice": 0.25, "elementary": 0.25,
    "intermediate": 0.50, "working": 0.50, "mid": 0.50, "medium": 0.50,
    "advanced": 0.75, "proficient": 0.75, "upper-intermediate": 0.75,
    "expert": 1.00, "native": 1.00, "fluent": 1.00, "professional": 1.00,
    "mastery": 1.00, "master": 1.00, "full professional": 1.00,
}
CEFR_MAP = {"a1": 0.17, "a2": 0.33, "b1": 0.50, "b2": 0.67, "c1": 0.83, "c2": 1.00}

# ---------------------------------------------------------------- certifications
CERTIFICATIONS = [
    "aws certified solutions architect", "aws certified", "aws certification",
    "azure administrator", "azure certifications", "microsoft certified",
    "comptia a+", "comptia security+", "comptia network+", "comptia",
    "cisco certified network associate", "ccna", "ccnp", "ccie",
    "certified kubernetes administrator", "cka", "certified kubernetes security specialist", "cks",
    "red hat certified", "rhcsa", "rhce",
    "oracle certified", "ocp", "ocjp", "java certified", "sun certified",
    "certified scrum master", "csm", "psm", "safe agile", "agile certified",
    "pmp", "project management professional", "prince2",
    "cisa", "cism", "cissp", "cissp", "ceh", "oscp",
    "google cloud certified", "gcp certified", "professional cloud architect",
    "itil", "itil v3", "itil foundation",
    "six sigma", "lean six sigma", "green belt", "black belt",
    "certified information systems security professional",
    "salesforce certified", "scrum master",
    "mcsa", "mcse", "mcitp", "mcp",
    "cma", "cpa", "certified public accountant", "cima", "acca", "ca",
    "cfa", "frm", "cima",
    "certified ethical hacker",
    "tableau certified", "microsoft certified: azure", "power bi certified",
    "certified data scientist", "ibm certified", "sas certified",
    "cloudera certified", "databricks certified", "terraform certified",
    "hashicorp certified", "linux foundation certified",
]

# ---------------------------------------------------------------- soft skills
SOFT_SKILLS = [
    "communication", "teamwork", "team player", "leadership", "leadership skills",
    "problem solving", "problem-solving", "analytical", "analytical skills",
    "critical thinking", "creativity", "adaptability", "flexibility",
    "time management", "self-motivated", "self motivated", "motivated",
    "attention to detail", "detail oriented", "detail-oriented",
    "interpersonal", "interpersonal skills", "presentation", "presentation skills",
    "negotiation", "collaboration", "collaborative", "organizational skills",
    "multitasking", "decision making", "decision-making", "conflict resolution",
    "mentoring", "mentoring skills", "coaching", "public speaking", "writing skills",
    "work under pressure", "hard working", "hardworking", "dedicated",
    "independent", "independent worker", "fast learner", "quick learner",
    "customer service", "customer service skills", "stakeholder management",
    "people skills", "work ethic", "reliable", "reliability", "punctual",
    "proactive", "initiative", "strategic thinking", "innovation",
]

# ---------------------------------------------------------------- education
EDUCATION_TERMS = [
    "bachelor", "bachelor's", "bachelors", "b.sc", "bsc", "b.s", "ba",
    "b.tech", "btech", "b.e", "be degree", "bcom", "b.com", "bba",
    "master", "master's", "masters", "m.sc", "msc", "m.s", "ms degree",
    "m.tech", "mtech", "m.e", "mba", "mca", "m.com", "ma degree",
    "phd", "ph.d", "doctorate", "doctoral", "postdoc", "post-doctorate",
    "diploma", "associate degree", "high school", "secondary school",
    "computer science", "information technology", "information systems",
    "software engineering", "electrical engineering", "electronics",
    "mechanical engineering", "civil engineering", "mathematics",
    "statistics", "physics", "chemistry", "business administration",
    "economics", "finance", "accounting", "commerce",
]

# ---------------------------------------------------------------- job roles
WORK_ROLES = [
    "software engineer", "software developer", "senior developer",
    "junior developer", "web developer", "full stack developer",
    "full-stack developer", "frontend developer", "front-end developer",
    "front end developer", "backend developer", "back-end developer",
    "back end developer", "java developer", "python developer",
    ".net developer", "dotnet developer", "php developer", "node.js developer",
    "nodejs developer", "node js developer", "react developer",
    "angular developer", "vue developer", "flutter developer",
    "ios developer", "android developer", "mobile developer",
    "mobile app developer", "django developer", "laravel developer",
    "wordpress developer", "javascript developer", "typescript developer",
    "data scientist", "data analyst", "data engineer", "data architect",
    "database administrator", "dba", "database developer", "sql developer",
    "database engineer", "etl developer", "bi developer", "business analyst",
    "systems analyst", "system analyst", "business intelligence analyst",
    "devops engineer", "devsecops engineer", "site reliability engineer",
    "sre", "cloud engineer", "cloud architect", "cloud consultant",
    "solutions architect", "solution architect", "technical architect",
    "enterprise architect", "network engineer", "network administrator",
    "network security engineer", "system administrator", "systems administrator",
    "sysadmin", "it administrator", "it support", "it specialist",
    "it engineer", "it manager", "qa engineer", "qa tester", "quality assurance",
    "quality analyst", "test engineer", "automation tester",
    "test automation engineer", "manual tester", "sdet",
    "machine learning engineer", "ml engineer", "ai engineer",
    "artificial intelligence engineer", "deep learning engineer",
    "nlp engineer", "computer vision engineer", "big data engineer",
    "hadoop developer", "spark developer", "data warehouse developer",
    "project manager", "program manager", "product manager", "scrum master",
    "agile coach", "technical lead", "team lead", "tech lead",
    "engineering manager", "cto", "chief technology officer",
    "software architect", "application developer", "programmer",
    "programmer analyst", "application support", "production support",
    "blockchain developer", "blockchain engineer", "game developer",
    "game programmer", "embedded engineer", "embedded systems engineer",
    "firmware engineer", "security engineer", "cybersecurity engineer",
    "penetration tester", "ethical hacker", "security analyst", "soc analyst",
    "unix administrator", "linux administrator", "linux engineer",
    "exchange administrator", "active directory administrator",
    "virtualization engineer", "vmware administrator", "storage administrator",
    "backup administrator", "migration specialist", "erp consultant",
    "sap consultant", "salesforce developer", "salesforce administrator",
    "ui developer", "ux designer", "ui/ux designer", "web designer",
    "graphic designer", "seo specialist", "digital marketer",
    "content writer", "copywriter", "accountant", "financial analyst",
    "hr manager", "human resources manager", "recruiter",
    "operations manager", "supply chain manager", "logistics coordinator",
    "customer support", "help desk", "service desk analyst",
    "graduate engineer trainee", "intern", "internship",
    "jr. software developer", "sr. software engineer",
]

# Paper mentions linking to IT roles: keep the roles used by the paper
IT_ROLE_MAP = {
    "data scientist": "Data Scientist",
    "machine learning engineer": "Machine Learning Engineer",
    "ml engineer": "Machine Learning Engineer",
    "devops engineer": "DevOps Engineer",
    "devsecops engineer": "DevOps Engineer",
    "software developer": "Software Developer",
    "software engineer": "Software Developer",
    "qa engineer": "QA Engineer",
    "quality assurance": "QA Engineer",
    "test engineer": "QA Engineer",
    "project manager": "Project Manager",
    "cloud architect": "Cloud Architect",
    "cloud engineer": "Cloud Architect",
    "solutions architect": "Cloud Architect",
    "solution architect": "Cloud Architect",
    "java developer": "Software Developer",
    "python developer": "Software Developer",
    "full stack developer": "Software Developer",
    "full-stack developer": "Software Developer",
    "frontend developer": "Software Developer",
    "backend developer": "Software Developer",
    ".net developer": "Software Developer",
    "dotnet developer": "Software Developer",
    "php developer": "Software Developer",
    "node.js developer": "Software Developer",
    "nodejs developer": "Software Developer",
    "node js developer": "Software Developer",
    "react developer": "Software Developer",
    "angular developer": "Software Developer",
    "flutter developer": "Software Developer",
    "django developer": "Software Developer",
    "laravel developer": "Software Developer",
    "wordpress developer": "Software Developer",
    "javascript developer": "Software Developer",
    "web developer": "Software Developer",
    "ios developer": "Software Developer",
    "android developer": "Software Developer",
    "mobile developer": "Software Developer",
    "database administrator": "Database Administrator",
    "dba": "Database Administrator",
    "database developer": "Database Administrator",
    "sql developer": "Database Administrator",
    "network administrator": "Network Administrator",
    "network engineer": "Network Administrator",
    "system administrator": "System Administrator",
    "systems administrator": "System Administrator",
    "sysadmin": "System Administrator",
    "linux administrator": "System Administrator",
    "unix administrator": "System Administrator",
    "business analyst": "Business Analyst",
    "systems analyst": "Business Analyst",
    "data analyst": "Data Scientist",
    "data engineer": "Data Scientist",
    "etl developer": "Data Scientist",
    "big data engineer": "Data Scientist",
    "hadoop developer": "Data Scientist",
    "ai engineer": "Machine Learning Engineer",
    "artificial intelligence engineer": "Machine Learning Engineer",
    "deep learning engineer": "Machine Learning Engineer",
    "nlp engineer": "Machine Learning Engineer",
    "security engineer": "Network Administrator",
    "network security engineer": "Network Administrator",
    "cybersecurity engineer": "Network Administrator",
    "scrum master": "Project Manager",
    "product manager": "Project Manager",
    "technical lead": "Project Manager",
    "team lead": "Project Manager",
}

# ---------------------------------------------------------------- regexes
EXPERIENCE_YEARS_RE = re.compile(
    r"(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:experience|work(?:ing)?\s+experience|professional\s+experience|experience\s+in)",
    re.I,
)
# also "experience: 5 years" style
EXPERIENCE_ALT_RE = re.compile(
    r"experience[:\s]+(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)", re.I,
)
# JD style: "total work: 1 year (Preferred)" / "1 year (Preferred)"
EXPERIENCE_JD_RE = re.compile(
    r"(?:total\s+work|work|experience)[^\n]{0,20}?(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)", re.I,
)
# "N+ years" / "N years" bare forms (JD requirements)
EXPERIENCE_BARE_RE = re.compile(
    r"(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)(?!\s*(?:old|age|history))", re.I,
)
CEFR_RE = re.compile(r"\b([A-C][12])\b")

MONTHS_EXP_RE = re.compile(
    r"(\d{1,2})\s*\+?\s*(?:months?)\s+(?:of\s+)?(?:experience|work(?:ing)?\s+experience)", re.I,
)

DEGREE_RE = re.compile(
    r"\b(b\.?sc?|b\.?s\.?|b\.?tech|b\.?e\b|b\.?com|m\.?sc?|m\.?s\.?|m\.?tech|m\.?e\b|mba|mca|ph\.?d|bachelor(?:'s)?|master(?:'s)?|diploma|doctorate)\b",
    re.I,
)
GRAD_YEAR_RE = re.compile(
    r"\b(19\d{2}|20[0-2]\d)\b",
)
