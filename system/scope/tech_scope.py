"""Tech-Only Scope Contract (v1) — the engine specializes in TECH hiring only.

Decision by the project owner (2026-12): every corpus, benchmark and runtime
decision of the GSM Engine is TECH-domain only. Non-tech documents are routed
OUT with an explicit `out_of_tech_scope` abstain reason instead of being
forced into a match/no_match verdict.

Design (anti-hallucination preserving):
  * Scope classification is a ROUTING decision, not an asserted skill claim.
    Evidence terms are matched literally (word-boundary regex) against the
    source text — nothing is generated, nothing is fuzzily inferred. Every
    evidence term is verifiably present in the document.
  * Where a term also exists in the P0 anchor universe, its anchor id is
    attached to the evidence (nice-to-have traceability, not a requirement:
    scope terms need not be ESCO concepts to justify routing).
  * A transparent, auditable lexicon (below) decides which terms are tech
    signals and which are anti-tech signals. No ML magic in the gate itself.

The lexicon is calibrated and reported on the resume_atlas labeled corpus
(13,389 resumes, 24 categories) — see calibrate_atlas.py for the measured
precision/recall. Do not trust this classifier beyond its measured numbers.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

# --------------------------------------------------------------------------
# 1. The lexicon — transparent, auditable, grouped by tech family
# --------------------------------------------------------------------------

SOFTWARE_DEV = [
    # languages
    "java", "python", "javascript", "typescript", "c++", "c#", "c language",
    "golang", "rust", "ruby", "php", "swift", "kotlin", "scala", "perl",
    "objective-c", "vba", "matlab", "r language", "pl/sql", "t-sql",
    # frameworks / libraries
    "spring boot", "spring", "hibernate", "django", "flask", "fastapi",
    "react", "angular", "vue", "next.js", "nuxt.js", "node.js", "express",
    "laravel", "codeigniter", ".net", "asp.net", "entity framework", "linq",
    "wpf", "windows forms", "ruby on rails", "jquery", "bootstrap",
    "tailwind", "redux",
    # blockchain / web3
    "blockchain", "solidity", "ethereum", "smart contracts", "cryptocurrency",
    "bitcoin", "web3", "defi", "dapps", "crypto", "hardhat", "web3.js",
    "cryptographer", "cryptography",
    # roles
    "software developer", "software engineer", "full stack", "fullstack",
    "backend developer", "back-end developer", "frontend developer",
    "front-end developer", "web developer", "programmer", "coder",
    "mobile developer", "android developer", "ios developer", "flutter",
    "react native", "embedded engineer", "embedded systems", "firmware",
    "software architect", "technical architect", "solutions architect",
    "machine learning engineer", "ai engineer", "deep learning", "nlp",
    "computer vision", "mlops", "software development",
]

DATA = [
    "sql", "mysql", "postgresql", "oracle", "mongodb", "nosql", "redis",
    "sql server", "data warehouse", "data warehousing", "etl",
    "informatica", "talend", "ssis", "ssrs", "ssas", "power bi", "tableau",
    "looker", "qlik", "hadoop", "hive", "spark", "pyspark", "databricks",
    "snowflake", "teradata", "cassandra", "elasticsearch", "kafka",
    "airflow", "data pipeline", "data modeling", "data modelling",
    "data scientist", "data science", "data engineer", "data analyst",
    "data analytics", "data analysis", "analytics", "business intelligence",
    "bi developer", "bi analyst", "statistical analysis", "statistics",
    "statistical", "pandas", "numpy", "scikit-learn", "tensorflow",
    "pytorch", "keras", "machine learning", "artificial intelligence",
    "big data", "data mining", "data visualization", "sas", "spss",
    "regression analysis", "hypothesis testing", "forecasting", "r programming",
    "data interpretation", "data reporting", "data governance",
]

INFRA_DEVOPS = [
    "aws", "amazon web services", "azure", "google cloud", "gcp",
    "docker", "kubernetes", "openshift", "jenkins", "gitlab", "github",
    "terraform", "ansible", "puppet", "chef", "ci/cd", "continuous integration",
    "continuous deployment", "devops", "sre", "site reliability",
    "linux", "unix", "ubuntu", "red hat", "centos", "bash scripting",
    "shell scripting", "vmware", "virtualization", "microservices",
    "api gateway", "nginx", "apache", "prometheus", "grafana", "nagios",
    "cloud engineer", "cloud architect", "system administrator",
    "systems administrator", "sysadmin", "infrastructure engineer",
    "build engineer", "release engineer", "git", "jira", "confluence",
]

SECURITY = [
    "cyber security", "cybersecurity", "information security",
    "network security", "security engineer", "security analyst",
    "penetration testing", "penetration tester", "ethical hacking",
    "ethical hacker", "vulnerability assessment", "owasp", "siem",
    "splunk", "burp suite", "kali linux", "nessus", "incident response",
    "firewall", "vpn", "encryption", "iso 27001", "soc 2",
    "cissp", "ceh", "comptia security", "oscp", "cisa", "cism",
    "threat analysis", "malware analysis", "digital forensics",
    "information assurance",
]

QA_TESTING = [
    "quality assurance", "qa engineer", "qa analyst", "software tester",
    "test automation", "automation testing", "manual testing", "testing",
    "software testing", "test engineer", "testing engineer", "testing specialist",
    "system testing", "web testing", "mobile testing", "test scripts",
    "test strategy", "test cases", "test plans", "selenium", "testng",
    "junit", "cypress", "appium", "postman", "soapui", "loadrunner",
    "jmeter", "qtp", "cucumber", "bdd", "istqb", "bugzilla", "alm",
    "quality center", "defect management", "defect tracking", "bug tracking",
    "regression testing", "api testing", "performance testing", "stlc",
    "validation testing", "test environment", "test data",
]

SAP_ENTERPRISE = [
    "sap", "abap", "sap bw", "sap hana", "s/4hana", "sap fico", "sap mm",
    "sap sd", "sap basis", "sap bobj", "sapui5", "fiori", "sap certified",
    "salesforce", "apex", "lightning web components", "servicenow",
    "microsoft dynamics", "dynamics 365", "sharepoint", "erp systems",
    "pega", "workday", "tibco", "sap consultant", "idoc", "bapi",
]

DATABASE_ADMIN = [
    "database", "database management", "database administrator",
    "database developer", "database manager", "database engineer",
    "database analyst", "database design", "database administration",
    "dbms", "db2", "sybase", "sql queries", "stored procedures",
]

WEB_FRONTEND = [
    "html", "css", "html5", "css3", "javascript", "web design",
    "web designer", "ui developer", "ux developer", "wordpress",
    "photoshop",  # web-design track uses it; alone it is design -> see anti
    "figma", "responsive design", "bootstrap", "tailwind", "web development",
]

IT_SUPPORT_NETWORK = [
    "information technology", "it support", "it specialist", "help desk",
    "helpdesk", "service desk", "it technician", "desktop support",
    "technical support", "computer hardware", "troubleshooting",
    "hardware and software", "networking", "software installation",
    "os installation", "network engineer", "network administrator", "ccna",
    "ccnp", "tcp/ip", "dns", "dhcp",
    "active directory", "exchange server", "windows server", "lan", "wan",
    "it infrastructure", "it operations", "mcsa", "mcse", "rhcsa", "rhce",
    "itil", "system administration", "systems administration", "routing",
]

FAMILIES = {
    "software_dev": SOFTWARE_DEV,
    "data": DATA,
    "infra_devops": INFRA_DEVOPS,
    "security": SECURITY,
    "qa_testing": QA_TESTING,
    "sap_enterprise": SAP_ENTERPRISE,
    "web_frontend": WEB_FRONTEND,
    "it_support_network": IT_SUPPORT_NETWORK,
    "database_admin": DATABASE_ADMIN,
}

# Explicitly WEAK signals — present in many office jobs, NOT a tech-career
# signal by themselves (office tools, generic collaboration, soft skills).
WEAK_TERMS = {
    "excel", "microsoft word", "microsoft office", "microsoft excel",
    "powerpoint", "microsoft powerpoint", "outlook", "microsoft outlook",
    "google sheets", "google docs", "windows", "microsoft windows",
    "trello", "asana", "slack", "zoom", "microsoft teams",
    "google analytics", "erp", "crm", "hris", "data entry",
    "computer literacy", "ms office", "email", "internet",
    "communication skills", "leadership", "teamwork", "microsoft",
    "seo", "digital marketing", "social media",
}

# ANTI-tech signals — strong indicators of NON-tech careers.
ANTI_TERMS = [
    # accounting / finance ops
    "accountant", "accounting", "accounts payable", "accounts receivable",
    "general ledger", "gaap", "ifrs", "bookkeeping", "payroll",
    "quickbooks", "tally", "taxation", "tax returns", "auditor",
    "financial statements", "acca", "cpa", "cima", "cma", "credit control",
    # physical / civil / mechanical / electrical engineering
    "autocad", "solidworks", "catia", "revit", "primavera", "simulink",
    "hvac", "electrical engineer", "mechanical engineer", "civil engineer",
    "structural engineer", "welding", "plc", "instrumentation", "piping",
    "construction site", "site engineer", "surveying", "blueprint",
    "maintenance technician", "air conditioning", "fire alarm",
    "fire fighting", "spare parts", "preventive maintenance",
    "transformer", "switchgear", "circuit breakers", "wiring", "voltage",
    "electrical systems", "power distribution", "motor controls", "relay",
    "control panel", "electrical maintenance", "generator", "load calculations",
    "electrical drawings", "electrical installation", "ohm", "electrical testing",
    # healthcare
    "patient care", "nurse", "nursing", "clinical", "pharmacy",
    "pharmacist", "dental", "medical records", "physiotherapy",
    # hr / recruitment / training
    "human resources", "recruiter", "recruitment", "onboarding",
    "payroll administration", "hr manager", "talent acquisition",
    # sales / marketing / retail
    "sales target", "sales representative", "sales manager", "retail sales",
    "marketing campaign", "brand management", "merchandising", "cashier",
    # legal / compliance
    "attorney", "lawyer", "paralegal", "legal counsel", "litigation",
    # education
    "lesson plans", "classroom", "curriculum development", "teaching",
    "school teacher", "lecturer",
    # hospitality / food / aviation ops / driving
    "food and beverage", "banquet", "housekeeping", "flight attendant",
    "cabin crew", "aircraft maintenance", "driver", "culinary",
    "chef", "kitchen",
    # supply chain / logistics / manufacturing ops
    "supply chain", "logistics", "procurement", "warehouse operations",
    "inventory control", "forklift", "production line", "quality control",
    "textile", "apparel", "garment",
    # other clear non-tech
    "customer service representative", "receptionist", "administrative",
    "real estate", "insurance agent", "bank teller", "advocate",
    "public relations", "journalist", "graphic designer",
]

# --------------------------------------------------------------------------
# 2. Compiled matchers
# --------------------------------------------------------------------------

def _compile(terms):
    out = []
    for t in terms:
        t = t.strip().lower()
        # word-boundary-ish, tolerant of . / + # inside the term
        pat = re.escape(t).replace(r"\ ", r"[\s\-]+")
        out.append((t, re.compile(rf"(?<![a-z0-9]){pat}(?![a-z0-9])", re.I)))
    return out

_FAMILY_MATCHERS = {fam: _compile(terms) for fam, terms in FAMILIES.items()}
_ANTI_MATCHERS = _compile(ANTI_TERMS)
_WEAK_MATCHERS = _compile(sorted(WEAK_TERMS))
_SAP_SET = set(SAP_ENTERPRISE)


# --------------------------------------------------------------------------
# 3. The classifier
# --------------------------------------------------------------------------

@dataclass
class ScopeDecision:
    in_scope: bool
    tech_score: int
    anti_score: int
    weak_score: int
    family: str                      # primary tech family ('' if out of scope)
    family_scores: dict = field(default_factory=dict)
    tech_evidence: list = field(default_factory=list)   # distinct tech terms found
    anti_evidence: list = field(default_factory=list)   # distinct anti terms found

    def as_dict(self):
        return {
            "in_scope": self.in_scope,
            "tech_score": self.tech_score,
            "anti_score": self.anti_score,
            "weak_score": self.weak_score,
            "family": self.family or None,
            "family_scores": self.family_scores,
            "tech_evidence": self.tech_evidence,
            "anti_evidence": self.anti_evidence,
        }


class TechScope:
    """Tech-domain scope gate. Pure, stateless, deterministic.

    Rule (calibrated on resume_atlas, see calibrate_atlas.py):
      in_scope  <=>  tech_score >= 2  AND  tech_score > anti_score
    tech_score   = number of DISTINCT strong tech terms found (capped at 12)
    anti_score   = number of DISTINCT anti-tech terms found (capped at 12)
    Weak/office terms never contribute to tech_score — an Excel-only resume
    is office-literate, not a tech professional.
    """

    def __init__(self, min_tech: int = 2, cap: int = 12):
        self.min_tech = min_tech
        self.cap = cap

    def classify(self, text: str, lenient: bool = False) -> ScopeDecision:
        """lenient=True is for JOB DESCRIPTIONS: a JD is ~5x shorter than a
        CV and lists requirements tersely, so ONE strong tech term with zero
        anti-tech signal is accepted (a JD mentioning 'software engineer'
        once and nothing non-tech is a tech JD). CVs keep the strict rule —
        a real tech professional leaves more than one trace."""
        fam_hits: dict[str, list] = {}
        for fam, matchers in _FAMILY_MATCHERS.items():
            hits = [t for t, rx in matchers if rx.search(text)]
            if hits:
                fam_hits[fam] = hits
        anti_hits = [t for t, rx in _ANTI_MATCHERS if rx.search(text)][:self.cap]
        weak_hits = [t for t, rx in _WEAK_MATCHERS if rx.search(text)]

        # distinct tech terms across families (a term may live in 2 families)
        tech_terms = sorted({t for hits in fam_hits.values() for t in hits})
        tech_score = min(len(tech_terms), self.cap)
        anti_score = min(len(anti_hits), self.cap)

        # ERP-module rule: SAP/Salesforce consultants legitimately mention
        # finance/supply-chain vocabulary (their modules ARE finance/SCM).
        # Two or more distinct enterprise-software hits => the anti signal
        # from those domain words is ignored (they describe the MODULE, not
        # a non-tech career).
        erp_hits = [t for t in tech_terms if t in _SAP_SET]
        erp_dominant = len(erp_hits) >= 2
        anti_effective = 0 if erp_dominant else anti_score

        fam_scores = {f: len(h) for f, h in fam_hits.items()}
        family = max(fam_scores, key=fam_scores.get) if fam_scores else ""

        threshold = 1 if lenient else self.min_tech
        in_scope = tech_score >= threshold and tech_score > anti_effective
        return ScopeDecision(
            in_scope=in_scope,
            tech_score=tech_score,
            anti_score=anti_score,
            weak_score=len(weak_hits),
            family=family if in_scope else "",
            family_scores=fam_scores,
            tech_evidence=tech_terms[:25],
            anti_evidence=anti_hits[:25],
        )
