
export type JobVisibility = 'public' | 'private';
export type PrivateAudienceMode = 'one_to_one' | 'one_to_many';

export interface SectorSelectionInput {
    sectorCategory?: unknown;
    sectorSubcategory?: unknown;
    sectorSpecialization?: unknown;
}

export interface SectorSpecialization {
    key: string;
    label: string;
    trackHints: string[];
    skills: string[];
}

export interface SectorSubcategory {
    key: string;
    label: string;
    trackHints?: string[];
    specializations: SectorSpecialization[];
}

export interface SectorCategory {
    key: string;
    label: string;
    trackHints?: string[];
    subcategories: SectorSubcategory[];
}

export interface NormalizedSectorSelection {
    category: string | null;
    subcategory: string | null;
    specialization: string | null;
}

export interface CandidateSkillItem {
    key: string;
    label: string;
    relatedTracks: string[];
}

export interface CandidateSkillCategory {
    key: string;
    label: string;
    items: CandidateSkillItem[];
}

export const TRACK_OPTIONS: Array<{ value: string; label: string }> = [
    { value: 'frontend', label: 'Frontend Developer' },
    { value: 'backend', label: 'Backend Developer' },
    { value: 'fullstack', label: 'Full Stack Developer' },
    { value: 'mobile', label: 'Mobile Developer' },
    { value: 'datascience', label: 'Data Scientist' },
    { value: 'dataengineering', label: 'Data Engineer' },
    { value: 'ai', label: 'AI Engineer' },
    { value: 'uiux', label: 'UI/UX Designer' },
    { value: 'pm', label: 'Product Manager' },
    { value: 'qa', label: 'QA Engineer' },
    { value: 'devops', label: 'DevOps Engineer' },
    { value: 'security', label: 'Security Engineer' },
    { value: 'finance', label: 'Finance Specialist' },
    { value: 'legal', label: 'Legal Specialist' },
    { value: 'hr', label: 'HR Specialist' },
    { value: 'marketing', label: 'Marketing Specialist' },
    { value: 'sales', label: 'Sales Specialist' },
    { value: 'operations', label: 'Operations Specialist' },
    { value: 'support', label: 'Support Specialist' },
    { value: 'education', label: 'Education Specialist' },
    { value: 'healthcare', label: 'Healthcare Specialist' },
    { value: 'research', label: 'Research Specialist' },
    { value: 'retail', label: 'Retail Specialist' },
    { value: 'logistics', label: 'Logistics Specialist' },
    { value: 'manufacturing', label: 'Manufacturing Specialist' },
    { value: 'construction', label: 'Construction Specialist' },
    { value: 'energy', label: 'Energy Specialist' },
    { value: 'publicsector', label: 'Public Sector Specialist' },
    { value: 'agriculture', label: 'Agriculture Specialist' },
    { value: 'telecom', label: 'Telecom Specialist' },
    { value: 'business', label: 'Business Specialist' },
];

const TRACK_SET = new Set(TRACK_OPTIONS.map((track) => track.value));
const TRACK_LABELS = new Map(TRACK_OPTIONS.map((track) => [track.value, track.label]));

const TRACK_ALIASES: Record<string, string> = {
    frontend: 'frontend',
    'front end': 'frontend',
    react: 'frontend',
    'ui developer': 'frontend',

    backend: 'backend',
    'back end': 'backend',
    api: 'backend',
    node: 'backend',
    java: 'backend',

    fullstack: 'fullstack',
    'full stack': 'fullstack',
    'software engineer': 'fullstack',

    mobile: 'mobile',
    ios: 'mobile',
    android: 'mobile',
    flutter: 'mobile',
    'react native': 'mobile',

    datascience: 'datascience',
    'data science': 'datascience',
    'data scientist': 'datascience',
    'data analyst': 'datascience',
    'analytics analyst': 'datascience',
    'business intelligence': 'datascience',
    'bi analyst': 'datascience',
    'bi engineer': 'datascience',
    'bi developer': 'datascience',

    dataengineering: 'dataengineering',
    'data engineer': 'dataengineering',
    etl: 'dataengineering',
    warehouse: 'dataengineering',
    dbt: 'dataengineering',

    ai: 'ai',
    'ai engineer': 'ai',
    'machine learning': 'ai',
    ml: 'ai',
    nlp: 'ai',
    llm: 'ai',
    genai: 'ai',

    uiux: 'uiux',
    ux: 'uiux',
    ui: 'uiux',
    figma: 'uiux',
    designer: 'uiux',

    pm: 'pm',
    'product manager': 'pm',
    'project manager': 'pm',

    qa: 'qa',
    'quality assurance': 'qa',
    testing: 'qa',

    devops: 'devops',
    sre: 'devops',
    platform: 'devops',

    security: 'security',
    cybersecurity: 'security',
    soc: 'security',

    finance: 'finance',
    accounting: 'finance',
    audit: 'finance',
    fpanda: 'finance',
    'financial analyst': 'finance',

    legal: 'legal',
    lawyer: 'legal',
    compliance: 'legal',

    hr: 'hr',
    recruiter: 'hr',
    talent: 'hr',

    marketing: 'marketing',
    growth: 'marketing',
    seo: 'marketing',
    sem: 'marketing',

    sales: 'sales',
    'business development': 'sales',
    account: 'sales',

    operations: 'operations',
    ops: 'operations',
    coordinator: 'operations',

    support: 'support',
    helpdesk: 'support',
    'customer support': 'support',
    'customer success': 'support',

    education: 'education',
    teaching: 'education',
    tutoring: 'education',

    healthcare: 'healthcare',
    medical: 'healthcare',
    clinical: 'healthcare',
    nursing: 'healthcare',

    research: 'research',
    scientist: 'research',
    laboratory: 'research',

    retail: 'retail',
    ecommerce: 'retail',
    merchant: 'retail',

    logistics: 'logistics',
    'supply chain': 'logistics',
    shipping: 'logistics',
    freight: 'logistics',

    manufacturing: 'manufacturing',
    production: 'manufacturing',
    factory: 'manufacturing',

    construction: 'construction',
    civil: 'construction',
    architecture: 'construction',

    energy: 'energy',
    renewable: 'energy',
    solar: 'energy',

    publicsector: 'publicsector',
    government: 'publicsector',
    ngo: 'publicsector',

    agriculture: 'agriculture',
    agronomy: 'agriculture',
    farming: 'agriculture',

    telecom: 'telecom',
    network: 'telecom',
    fiber: 'telecom',
    noc: 'telecom',

    business: 'business',
    analyst: 'business',
    strategy: 'business',
};

const TRACK_KEYWORDS: Record<string, string[]> = {
    frontend: ['react', 'next', 'typescript', 'javascript', 'frontend', 'css', 'web ui'],
    backend: ['backend', 'api', 'microservice', 'database', 'server', 'node', 'java', 'golang'],
    fullstack: ['full stack', 'fullstack', 'frontend and backend', 'software engineer'],
    mobile: ['mobile', 'ios', 'android', 'flutter', 'react native', 'swift', 'kotlin'],
    datascience: ['data analyst', 'analytics', 'business intelligence', 'power bi', 'tableau', 'statistics', 'sql'],
    dataengineering: ['data engineer', 'etl', 'data warehouse', 'pipeline', 'dbt', 'spark', 'airflow'],
    ai: ['machine learning', 'ml', 'ai', 'llm', 'nlp', 'deep learning', 'prompt'],
    uiux: ['ux', 'ui', 'figma', 'prototype', 'wireframe', 'design system'],
    pm: ['product manager', 'roadmap', 'stakeholder', 'product strategy', 'kpi'],
    qa: ['qa', 'quality assurance', 'test automation', 'selenium', 'playwright', 'regression'],
    devops: ['devops', 'kubernetes', 'docker', 'terraform', 'ci/cd', 'sre'],
    security: ['security', 'cybersecurity', 'soc', 'siem', 'penetration testing', 'iso 27001'],
    finance: ['finance', 'accounting', 'audit', 'budget', 'p and l', 'financial modeling'],
    legal: ['legal', 'contract', 'compliance', 'regulatory', 'governance'],
    hr: ['hr', 'human resources', 'recruitment', 'talent acquisition', 'onboarding'],
    marketing: ['marketing', 'seo', 'sem', 'campaign', 'growth', 'content'],
    sales: ['sales', 'business development', 'lead generation', 'crm', 'account executive'],
    operations: ['operations', 'process', 'planning', 'coordination', 'execution'],
    support: ['support', 'customer success', 'ticketing', 'help desk', 'service desk'],
    education: ['education', 'teaching', 'tutoring', 'curriculum', 'training'],
    healthcare: ['healthcare', 'medical', 'clinical', 'patient', 'nursing'],
    research: ['research', 'experiment', 'laboratory', 'scientific', 'publication'],
    retail: ['retail', 'ecommerce', 'store', 'merchandising', 'marketplace'],
    logistics: ['logistics', 'supply chain', 'warehouse', 'shipping', 'freight'],
    manufacturing: ['manufacturing', 'production', 'factory', 'lean', 'quality control'],
    construction: ['construction', 'civil', 'site', 'architecture', 'project engineer'],
    energy: ['energy', 'renewable', 'solar', 'utilities', 'power systems'],
    publicsector: ['public sector', 'government', 'policy', 'municipality', 'ngo'],
    agriculture: ['agriculture', 'farm', 'agronomy', 'food production'],
    telecom: ['telecom', 'network operations', 'rf', 'fiber', '5g'],
    business: ['business analyst', 'strategy', 'consulting', 'operations analyst'],
};

const RELATED_TRACKS: Record<string, string[]> = {
    frontend: ['fullstack', 'uiux', 'qa'],
    backend: ['fullstack', 'devops', 'dataengineering'],
    fullstack: ['frontend', 'backend', 'devops'],
    mobile: ['frontend', 'qa'],
    datascience: ['dataengineering', 'ai', 'business', 'finance'],
    dataengineering: ['backend', 'datascience', 'devops'],
    ai: ['datascience', 'backend', 'research'],
    uiux: ['frontend', 'pm', 'marketing'],
    pm: ['operations', 'business', 'uiux'],
    qa: ['frontend', 'backend', 'operations'],
    devops: ['backend', 'security', 'operations'],
    security: ['devops', 'backend', 'legal'],
    finance: ['business', 'operations', 'legal'],
    legal: ['finance', 'publicsector', 'operations'],
    hr: ['operations', 'support', 'business'],
    marketing: ['sales', 'uiux', 'business'],
    sales: ['marketing', 'operations', 'support'],
    operations: ['business', 'pm', 'logistics'],
    support: ['operations', 'sales', 'hr'],
    education: ['research', 'support', 'publicsector'],
    healthcare: ['research', 'operations', 'support'],
    research: ['datascience', 'ai', 'education'],
    retail: ['sales', 'marketing', 'operations'],
    logistics: ['operations', 'retail', 'manufacturing'],
    manufacturing: ['operations', 'logistics', 'qa'],
    construction: ['operations', 'pm', 'logistics'],
    energy: ['operations', 'research', 'construction'],
    publicsector: ['operations', 'legal', 'education'],
    agriculture: ['operations', 'logistics', 'research'],
    telecom: ['backend', 'devops', 'operations'],
    business: ['operations', 'finance', 'pm'],
};

const spec = (key: string, label: string, trackHints: string[], skills: string[]): SectorSpecialization => ({
    key,
    label,
    trackHints,
    skills,
});

export const SECTOR_CATALOG: SectorCategory[] = [
    {
        key: 'technology_it_software',
        label: 'Technology, IT & Software',
        trackHints: ['frontend', 'backend', 'fullstack', 'dataengineering', 'datascience', 'ai', 'devops', 'security'],
        subcategories: [
            {
                key: 'application_engineering',
                label: 'Application Engineering',
                specializations: [
                    spec('frontend_engineering', 'Frontend Engineering', ['frontend', 'uiux'], ['React', 'TypeScript', 'Next.js', 'CSS']),
                    spec('backend_engineering', 'Backend Engineering', ['backend'], ['Node.js', 'APIs', 'SQL', 'System Design']),
                    spec('fullstack_engineering', 'Full Stack Engineering', ['fullstack'], ['React', 'Node.js', 'PostgreSQL', 'Cloud']),
                ],
            },
            {
                key: 'data_and_ai',
                label: 'Data & AI',
                specializations: [
                    spec('bi_analytics', 'BI & Analytics', ['datascience', 'business'], ['SQL', 'Power BI', 'Tableau', 'KPI Design']),
                    spec('data_platform', 'Data Platform', ['dataengineering'], ['ETL', 'Airflow', 'dbt', 'Data Warehouse']),
                    spec('ml_genai', 'ML & GenAI', ['ai', 'research'], ['Python', 'Machine Learning', 'LLM', 'MLOps']),
                ],
            },
            {
                key: 'platform_security',
                label: 'Platform, Security & Reliability',
                specializations: [
                    spec('devops_platform', 'DevOps & Platform', ['devops'], ['Kubernetes', 'Docker', 'Terraform', 'CI/CD']),
                    spec('cybersecurity', 'Cybersecurity', ['security'], ['Threat Modeling', 'SIEM', 'Vulnerability Management']),
                    spec('qa_automation', 'QA Automation', ['qa'], ['Playwright', 'Selenium', 'API Testing']),
                ],
            },
        ],
    },
    {
        key: 'business_finance_hr_legal',
        label: 'Business, Finance, HR & Legal',
        trackHints: ['business', 'finance', 'hr', 'legal', 'operations'],
        subcategories: [
            {
                key: 'finance_and_accounting',
                label: 'Finance & Accounting',
                specializations: [
                    spec('financial_analysis', 'Financial Analysis', ['finance'], ['Financial Modeling', 'Budgeting', 'Forecasting']),
                    spec('accounting_controls', 'Accounting & Controls', ['finance'], ['General Ledger', 'Audit', 'IFRS']),
                    spec('treasury_fpanda', 'Treasury & FP&A', ['finance', 'business'], ['Cashflow', 'P&L', 'Variance Analysis']),
                ],
            },
            {
                key: 'human_resources',
                label: 'Human Resources',
                specializations: [
                    spec('talent_acquisition', 'Talent Acquisition', ['hr'], ['Sourcing', 'Interviewing', 'ATS']),
                    spec('hr_operations', 'HR Operations', ['hr', 'operations'], ['Payroll', 'Policies', 'Employee Relations']),
                    spec('learning_development', 'Learning & Development', ['hr', 'education'], ['Training Programs', 'Capability Building']),
                ],
            },
            {
                key: 'legal_and_compliance',
                label: 'Legal & Compliance',
                specializations: [
                    spec('corporate_legal', 'Corporate Legal', ['legal'], ['Contracts', 'Corporate Governance']),
                    spec('compliance_risk', 'Compliance & Risk', ['legal', 'finance'], ['Compliance Monitoring', 'Risk Registers']),
                    spec('policy_regulatory', 'Policy & Regulatory', ['legal', 'publicsector'], ['Policy Drafting', 'Regulatory Affairs']),
                ],
            },
        ],
    },
    {
        key: 'sales_marketing_customer',
        label: 'Sales, Marketing & Customer',
        trackHints: ['sales', 'marketing', 'support', 'business'],
        subcategories: [
            {
                key: 'growth_marketing',
                label: 'Growth Marketing',
                specializations: [
                    spec('digital_marketing', 'Digital Marketing', ['marketing'], ['SEO', 'SEM', 'Performance Marketing']),
                    spec('content_brand', 'Content & Brand', ['marketing'], ['Content Strategy', 'Copywriting', 'Brand Management']),
                    spec('crm_automation', 'CRM & Automation', ['marketing', 'operations'], ['HubSpot', 'Email Automation']),
                ],
            },
            {
                key: 'commercial_sales',
                label: 'Commercial Sales',
                specializations: [
                    spec('b2b_sales', 'B2B Sales', ['sales'], ['Prospecting', 'Negotiation', 'Pipeline Management']),
                    spec('account_management', 'Account Management', ['sales', 'support'], ['Retention', 'Upsell', 'QBR']),
                    spec('partnerships', 'Partnerships', ['sales', 'business'], ['Strategic Alliances', 'Channel Sales']),
                ],
            },
            {
                key: 'customer_success',
                label: 'Customer Success & Support',
                specializations: [
                    spec('customer_success_management', 'Customer Success Management', ['support'], ['Onboarding', 'Success Planning', 'NPS']),
                    spec('technical_support', 'Technical Support', ['support', 'backend'], ['Ticketing', 'Troubleshooting']),
                    spec('service_operations', 'Service Operations', ['support', 'operations'], ['SLA Management', 'Escalation Handling']),
                ],
            },
        ],
    },
    {
        key: 'education_training',
        label: 'Education & Training',
        trackHints: ['education', 'support', 'research'],
        subcategories: [
            {
                key: 'school_education',
                label: 'School Education',
                specializations: [
                    spec('language_tutoring', 'Language Tutoring', ['education'], ['Language Teaching', 'Lesson Planning']),
                    spec('stem_teaching', 'STEM Teaching', ['education', 'research'], ['Math', 'Science', 'Lab Instruction']),
                    spec('special_education', 'Special Education', ['education', 'support'], ['Individual Learning Plans', 'Inclusion']),
                ],
            },
            {
                key: 'higher_education',
                label: 'Higher Education',
                specializations: [
                    spec('lecturing', 'University Lecturing', ['education', 'research'], ['Course Design', 'Academic Supervision']),
                    spec('academic_advising', 'Academic Advising', ['education', 'support'], ['Advising', 'Student Success']),
                    spec('quality_assurance_education', 'Education Quality Assurance', ['education', 'qa'], ['Assessment', 'Accreditation']),
                ],
            },
            {
                key: 'corporate_training',
                label: 'Corporate Training & L&D',
                specializations: [
                    spec('lnd_facilitation', 'L&D Facilitation', ['education', 'hr'], ['Training Delivery', 'Workshop Design']),
                    spec('instructional_design', 'Instructional Design', ['education', 'uiux'], ['Learning Design', 'Storyboarding']),
                    spec('elearning_operations', 'E-learning Operations', ['education', 'operations'], ['LMS', 'Content Publishing']),
                ],
            },
        ],
    },
    {
        key: 'healthcare_medicine',
        label: 'Healthcare & Medicine',
        trackHints: ['healthcare', 'support', 'research', 'operations'],
        subcategories: [
            {
                key: 'clinical_care',
                label: 'Clinical Care',
                specializations: [
                    spec('physician_services', 'Physician Services', ['healthcare'], ['Diagnosis', 'Patient Care']),
                    spec('nursing_services', 'Nursing Services', ['healthcare', 'support'], ['Nursing', 'Triage', 'Care Planning']),
                    spec('allied_health', 'Allied Health', ['healthcare'], ['Radiology', 'Pharmacy', 'Therapy']),
                ],
            },
            {
                key: 'medical_labs',
                label: 'Laboratory & Diagnostics',
                specializations: [
                    spec('lab_operations', 'Lab Operations', ['healthcare', 'research'], ['Lab Safety', 'Diagnostics']),
                    spec('pathology', 'Clinical Pathology', ['healthcare', 'research'], ['Pathology', 'Histology']),
                    spec('molecular_diagnostics', 'Molecular Diagnostics', ['healthcare', 'research', 'datascience'], ['PCR', 'Genetics', 'Data Interpretation']),
                ],
            },
            {
                key: 'healthcare_admin',
                label: 'Healthcare Administration',
                specializations: [
                    spec('hospital_operations', 'Hospital Operations', ['operations', 'healthcare'], ['Capacity Planning', 'Service Quality']),
                    spec('medical_billing', 'Medical Billing', ['healthcare', 'finance'], ['Claims', 'Revenue Cycle']),
                    spec('health_informatics', 'Health Informatics', ['healthcare', 'datascience'], ['EHR', 'Clinical Analytics']),
                ],
            },
        ],
    },
    {
        key: 'research_science',
        label: 'Research & Science',
        trackHints: ['research', 'datascience', 'ai', 'education'],
        subcategories: [
            {
                key: 'academic_research',
                label: 'Academic Research',
                specializations: [
                    spec('social_science_research', 'Social Science Research', ['research'], ['Research Design', 'Survey Analysis']),
                    spec('scientific_research', 'Scientific Research', ['research'], ['Experimental Design', 'Data Collection']),
                    spec('publication_support', 'Publication Support', ['research', 'education'], ['Academic Writing', 'Peer Review']),
                ],
            },
            {
                key: 'industrial_research',
                label: 'Industrial R&D',
                specializations: [
                    spec('rnd_engineering', 'R&D Engineering', ['research', 'dataengineering'], ['Prototype Development', 'Testing']),
                    spec('innovation_programs', 'Innovation Programs', ['research', 'business'], ['Innovation Management', 'Validation']),
                    spec('applied_ai_research', 'Applied AI Research', ['ai', 'research'], ['Model Evaluation', 'Benchmarking']),
                ],
            },
            {
                key: 'clinical_research',
                label: 'Clinical & Medical Research',
                specializations: [
                    spec('clinical_trials', 'Clinical Trials', ['research', 'healthcare'], ['Clinical Protocols', 'GCP']),
                    spec('biostatistics', 'Biostatistics', ['research', 'datascience'], ['Biostatistics', 'R', 'Clinical Analytics']),
                    spec('regulatory_research', 'Regulatory Research', ['research', 'legal'], ['Ethics Review', 'Regulatory Submissions']),
                ],
            },
        ],
    },
    {
        key: 'manufacturing_industry',
        label: 'Manufacturing & Industry',
        trackHints: ['manufacturing', 'operations', 'qa', 'logistics'],
        subcategories: [
            {
                key: 'production_operations',
                label: 'Production Operations',
                specializations: [
                    spec('plant_operations', 'Plant Operations', ['manufacturing', 'operations'], ['Production Planning', 'Shift Management']),
                    spec('process_engineering', 'Process Engineering', ['manufacturing'], ['Lean', 'Six Sigma', 'Process Optimization']),
                    spec('quality_control', 'Quality Control', ['qa', 'manufacturing'], ['Inspection', 'Root Cause Analysis']),
                ],
            },
            {
                key: 'maintenance_reliability',
                label: 'Maintenance & Reliability',
                specializations: [
                    spec('maintenance_planning', 'Maintenance Planning', ['operations'], ['Preventive Maintenance', 'CMMS']),
                    spec('reliability_engineering', 'Reliability Engineering', ['qa', 'operations'], ['Reliability Analysis', 'Failure Modes']),
                    spec('industrial_safety', 'Industrial Safety', ['operations', 'legal'], ['EHS', 'Safety Compliance']),
                ],
            },
            {
                key: 'supply_and_procurement',
                label: 'Supply & Procurement',
                specializations: [
                    spec('procurement', 'Procurement', ['operations', 'business'], ['Vendor Management', 'Sourcing']),
                    spec('inventory_control', 'Inventory Control', ['logistics', 'operations'], ['Stock Control', 'Forecasting']),
                    spec('manufacturing_logistics', 'Manufacturing Logistics', ['logistics', 'manufacturing'], ['Inbound Logistics', 'Distribution']),
                ],
            },
        ],
    },
    {
        key: 'logistics_transport',
        label: 'Logistics, Transport & Supply Chain',
        trackHints: ['logistics', 'operations', 'business'],
        subcategories: [
            {
                key: 'freight_shipping',
                label: 'Freight & Shipping',
                specializations: [
                    spec('freight_forwarding', 'Freight Forwarding', ['logistics'], ['Incoterms', 'Shipment Coordination']),
                    spec('customs_clearance', 'Customs Clearance', ['logistics', 'legal'], ['Customs Documentation', 'Trade Compliance']),
                    spec('last_mile_delivery', 'Last Mile Delivery', ['logistics', 'operations'], ['Routing', 'Dispatch']),
                ],
            },
            {
                key: 'warehouse_fulfillment',
                label: 'Warehouse & Fulfillment',
                specializations: [
                    spec('warehouse_operations', 'Warehouse Operations', ['logistics', 'operations'], ['WMS', 'Picking and Packing']),
                    spec('demand_planning', 'Demand Planning', ['logistics', 'business'], ['Forecasting', 'S&OP']),
                    spec('fulfillment_analytics', 'Fulfillment Analytics', ['logistics', 'datascience'], ['Operational KPIs', 'Optimization']),
                ],
            },
            {
                key: 'transport_network',
                label: 'Transport Network',
                specializations: [
                    spec('fleet_management', 'Fleet Management', ['logistics', 'operations'], ['Fleet Scheduling', 'Utilization']),
                    spec('route_optimization', 'Route Optimization', ['logistics', 'datascience'], ['Routing Algorithms', 'GIS']),
                    spec('supply_chain_strategy', 'Supply Chain Strategy', ['logistics', 'business'], ['Network Design', 'Cost Optimization']),
                ],
            },
        ],
    },
    {
        key: 'construction_real_estate',
        label: 'Construction & Real Estate',
        trackHints: ['construction', 'operations', 'pm'],
        subcategories: [
            {
                key: 'construction_delivery',
                label: 'Construction Delivery',
                specializations: [
                    spec('site_engineering', 'Site Engineering', ['construction'], ['Site Supervision', 'Drawings']),
                    spec('project_controls', 'Project Controls', ['pm', 'construction'], ['Scheduling', 'Cost Control']),
                    spec('hse_management', 'HSE Management', ['operations', 'construction'], ['Site Safety', 'Compliance']),
                ],
            },
            {
                key: 'design_planning',
                label: 'Design & Planning',
                specializations: [
                    spec('architectural_design', 'Architectural Design', ['construction', 'uiux'], ['CAD', 'BIM', 'Design Review']),
                    spec('urban_planning', 'Urban Planning', ['construction', 'publicsector'], ['Master Planning', 'Zoning']),
                    spec('interior_design_execution', 'Interior Design Execution', ['construction', 'operations'], ['Materials', 'Space Planning']),
                ],
            },
            {
                key: 'real_estate_ops',
                label: 'Real Estate Operations',
                specializations: [
                    spec('property_management', 'Property Management', ['operations'], ['Tenant Management', 'Facilities']),
                    spec('real_estate_sales', 'Real Estate Sales', ['sales'], ['Leasing', 'Property Sales']),
                    spec('asset_management', 'Asset Management', ['finance', 'operations'], ['ROI Analysis', 'Portfolio Management']),
                ],
            },
        ],
    },
    {
        key: 'energy_environment',
        label: 'Energy, Environment & Sustainability',
        trackHints: ['energy', 'operations', 'research', 'construction'],
        subcategories: [
            {
                key: 'power_generation',
                label: 'Power Generation',
                specializations: [
                    spec('renewables', 'Renewables', ['energy'], ['Solar', 'Wind', 'Energy Storage']),
                    spec('utilities_operations', 'Utilities Operations', ['energy', 'operations'], ['Grid Operations', 'Maintenance']),
                    spec('energy_efficiency', 'Energy Efficiency', ['energy', 'research'], ['Efficiency Audits', 'Optimization']),
                ],
            },
            {
                key: 'sustainability',
                label: 'Sustainability',
                specializations: [
                    spec('esg_programs', 'ESG Programs', ['business', 'energy'], ['ESG Reporting', 'Impact Measurement']),
                    spec('environmental_compliance', 'Environmental Compliance', ['legal', 'energy'], ['Environmental Regulations', 'Audits']),
                    spec('carbon_management', 'Carbon Management', ['energy', 'research'], ['Carbon Accounting', 'Reduction Plans']),
                ],
            },
            {
                key: 'energy_projects',
                label: 'Energy Projects',
                specializations: [
                    spec('energy_project_management', 'Energy Project Management', ['pm', 'energy'], ['Project Delivery', 'Risk Management']),
                    spec('grid_digitalization', 'Grid Digitalization', ['energy', 'dataengineering'], ['SCADA', 'Data Monitoring']),
                    spec('field_operations', 'Field Operations', ['operations', 'energy'], ['Field Service', 'Asset Inspection']),
                ],
            },
        ],
    },
    {
        key: 'public_nonprofit',
        label: 'Public Sector, NGO & Development',
        trackHints: ['publicsector', 'operations', 'legal', 'education', 'healthcare'],
        subcategories: [
            {
                key: 'public_administration',
                label: 'Public Administration',
                specializations: [
                    spec('policy_administration', 'Policy Administration', ['publicsector', 'legal'], ['Policy Execution', 'Public Programs']),
                    spec('service_delivery', 'Public Service Delivery', ['publicsector', 'operations'], ['Citizen Services', 'Service Quality']),
                    spec('government_digital', 'Government Digital Services', ['publicsector', 'backend'], ['GovTech', 'Digital Platforms']),
                ],
            },
            {
                key: 'ngo_programs',
                label: 'NGO Programs',
                specializations: [
                    spec('program_management', 'Program Management', ['publicsector', 'operations'], ['Program Design', 'Monitoring']),
                    spec('grant_management', 'Grant Management', ['publicsector', 'finance'], ['Grant Writing', 'Donor Reporting']),
                    spec('community_engagement', 'Community Engagement', ['publicsector', 'support'], ['Stakeholder Engagement', 'Field Coordination']),
                ],
            },
            {
                key: 'development_projects',
                label: 'Development Projects',
                specializations: [
                    spec('education_programs', 'Education Programs', ['education', 'publicsector'], ['Program Curriculum', 'Field Delivery']),
                    spec('health_programs', 'Health Programs', ['healthcare', 'publicsector'], ['Community Health', 'Interventions']),
                    spec('research_and_mel', 'Research & M&E', ['research', 'datascience'], ['Impact Evaluation', 'M&E Frameworks']),
                ],
            },
        ],
    },
];

const CATEGORY_BY_KEY = new Map(SECTOR_CATALOG.map((category) => [category.key, category]));
export const JOB_ROLE_CATALOG: SectorCategory[] = [
    {
        key: 'software_development',
        label: 'Software Development',
        trackHints: ['frontend', 'backend', 'fullstack', 'mobile'],
        subcategories: [
            {
                key: 'web_development',
                label: 'Web Development',
                specializations: [
                    spec('react_developer', 'React Developer', ['frontend'], ['React', 'TypeScript', 'Next.js']),
                    spec('angular_developer', 'Angular Developer', ['frontend'], ['Angular', 'TypeScript', 'RxJS']),
                    spec('vue_developer', 'Vue Developer', ['frontend'], ['Vue.js', 'JavaScript', 'Pinia']),
                    spec('backend_node_developer', 'Node.js Backend Developer', ['backend'], ['Node.js', 'Express', 'APIs']),
                ],
            },
            {
                key: 'mobile_development',
                label: 'Mobile Development',
                specializations: [
                    spec('flutter_developer', 'Flutter Developer', ['mobile'], ['Flutter', 'Dart', 'Firebase']),
                    spec('react_native_developer', 'React Native Developer', ['mobile'], ['React Native', 'JavaScript', 'Expo']),
                    spec('ios_developer', 'iOS Developer', ['mobile'], ['Swift', 'iOS', 'Xcode']),
                    spec('android_developer', 'Android Developer', ['mobile'], ['Kotlin', 'Android', 'Jetpack']),
                ],
            },
            {
                key: 'fullstack_development',
                label: 'Full Stack Development',
                specializations: [
                    spec('mern_fullstack', 'MERN Full Stack Developer', ['fullstack'], ['MongoDB', 'Express', 'React', 'Node.js']),
                    spec('dotnet_fullstack', '.NET Full Stack Developer', ['fullstack', 'backend'], ['C#', '.NET', 'SQL Server']),
                    spec('laravel_fullstack', 'Laravel Full Stack Developer', ['fullstack', 'backend'], ['Laravel', 'PHP', 'MySQL']),
                ],
            },
        ],
    },
    {
        key: 'data_ai',
        label: 'Data & AI',
        trackHints: ['datascience', 'dataengineering', 'ai'],
        subcategories: [
            {
                key: 'data_analysis',
                label: 'Data Analysis',
                specializations: [
                    spec('bi_analyst', 'BI Analyst', ['datascience'], ['Power BI', 'SQL', 'Dashboarding']),
                    spec('data_analyst', 'Data Analyst', ['datascience'], ['SQL', 'Excel', 'Statistics']),
                    spec('tableau_analyst', 'Tableau Analyst', ['datascience'], ['Tableau', 'Data Modeling', 'KPI Design']),
                ],
            },
            {
                key: 'data_engineering',
                label: 'Data Engineering',
                specializations: [
                    spec('etl_engineer', 'ETL Engineer', ['dataengineering'], ['ETL', 'Airflow', 'Pipelines']),
                    spec('analytics_engineer', 'Analytics Engineer', ['dataengineering', 'datascience'], ['dbt', 'SQL', 'Data Warehouse']),
                    spec('big_data_engineer', 'Big Data Engineer', ['dataengineering'], ['Spark', 'Kafka', 'Distributed Systems']),
                ],
            },
            {
                key: 'ai_ml',
                label: 'AI & Machine Learning',
                specializations: [
                    spec('ml_engineer', 'Machine Learning Engineer', ['ai'], ['Python', 'ML', 'Model Deployment']),
                    spec('nlp_engineer', 'NLP Engineer', ['ai'], ['NLP', 'Transformers', 'LLMs']),
                    spec('genai_engineer', 'GenAI Engineer', ['ai'], ['RAG', 'Prompt Engineering', 'LLM Ops']),
                ],
            },
        ],
    },
    {
        key: 'design_product',
        label: 'Design & Product',
        trackHints: ['uiux', 'pm'],
        subcategories: [
            {
                key: 'uiux_design',
                label: 'UI/UX Design',
                specializations: [
                    spec('ui_designer', 'UI Designer', ['uiux'], ['Figma', 'Design Systems', 'Visual Design']),
                    spec('ux_designer', 'UX Designer', ['uiux'], ['User Research', 'Wireframes', 'Prototyping']),
                    spec('product_designer', 'Product Designer', ['uiux'], ['Figma', 'UX', 'Interaction Design']),
                ],
            },
            {
                key: 'product_management',
                label: 'Product Management',
                specializations: [
                    spec('product_manager', 'Product Manager', ['pm'], ['Roadmap', 'Prioritization', 'KPIs']),
                    spec('technical_product_manager', 'Technical Product Manager', ['pm', 'backend'], ['APIs', 'System Thinking', 'Delivery']),
                    spec('business_analyst', 'Business Analyst', ['business', 'pm'], ['Requirements', 'Process Mapping', 'Stakeholders']),
                ],
            },
        ],
    },
    {
        key: 'qa_devops_security',
        label: 'QA, DevOps & Security',
        trackHints: ['qa', 'devops', 'security'],
        subcategories: [
            {
                key: 'quality_assurance',
                label: 'Quality Assurance',
                specializations: [
                    spec('manual_qa', 'Manual QA Engineer', ['qa'], ['Test Cases', 'Bug Reporting', 'Regression']),
                    spec('automation_qa', 'Automation QA Engineer', ['qa'], ['Selenium', 'Playwright', 'API Testing']),
                    spec('performance_qa', 'Performance QA Engineer', ['qa'], ['JMeter', 'Load Testing', 'Monitoring']),
                ],
            },
            {
                key: 'devops_platform',
                label: 'DevOps & Platform',
                specializations: [
                    spec('cloud_devops', 'Cloud DevOps Engineer', ['devops'], ['AWS', 'Kubernetes', 'Terraform']),
                    spec('sre_engineer', 'Site Reliability Engineer', ['devops'], ['Observability', 'SRE', 'Incident Response']),
                    spec('platform_engineer', 'Platform Engineer', ['devops', 'backend'], ['CI/CD', 'Internal Platforms', 'Automation']),
                ],
            },
            {
                key: 'security',
                label: 'Security',
                specializations: [
                    spec('security_engineer', 'Security Engineer', ['security'], ['Security Controls', 'Threat Modeling']),
                    spec('soc_analyst', 'SOC Analyst', ['security'], ['SIEM', 'SOC', 'Incident Handling']),
                    spec('penetration_tester', 'Penetration Tester', ['security'], ['Pentesting', 'OWASP', 'Vulnerability Assessment']),
                ],
            },
        ],
    },
    {
        key: 'business_functions',
        label: 'Business Functions',
        trackHints: ['sales', 'marketing', 'hr', 'finance', 'operations'],
        subcategories: [
            {
                key: 'marketing',
                label: 'Marketing',
                specializations: [
                    spec('digital_marketer', 'Digital Marketer', ['marketing'], ['SEO', 'SEM', 'Campaigns']),
                    spec('content_marketer', 'Content Marketer', ['marketing'], ['Content Strategy', 'Copywriting']),
                    spec('social_media_specialist', 'Social Media Specialist', ['marketing'], ['Social Media', 'Community Management']),
                ],
            },
            {
                key: 'sales',
                label: 'Sales',
                specializations: [
                    spec('account_executive', 'Account Executive', ['sales'], ['CRM', 'Negotiation', 'Pipeline']),
                    spec('business_development', 'Business Development Specialist', ['sales'], ['Lead Generation', 'Partnerships']),
                    spec('account_manager', 'Account Manager', ['sales', 'support'], ['Customer Retention', 'Upsell']),
                ],
            },
            {
                key: 'hr',
                label: 'Human Resources',
                specializations: [
                    spec('technical_recruiter', 'Technical Recruiter', ['hr'], ['Sourcing', 'Screening', 'Hiring']),
                    spec('talent_partner', 'Talent Acquisition Partner', ['hr'], ['Recruitment Strategy', 'Interviews']),
                    spec('hr_generalist', 'HR Generalist', ['hr', 'operations'], ['HR Ops', 'Policies', 'People Operations']),
                ],
            },
            {
                key: 'finance',
                label: 'Finance',
                specializations: [
                    spec('financial_analyst', 'Financial Analyst', ['finance'], ['Financial Analysis', 'Forecasting']),
                    spec('accountant', 'Accountant', ['finance'], ['Accounting', 'Reconciliation']),
                    spec('auditor', 'Auditor', ['finance'], ['Audit', 'Controls', 'Compliance']),
                ],
            },
        ],
    },
];
const JOB_ROLE_BY_KEY = new Map(JOB_ROLE_CATALOG.map((category) => [category.key, category]));

function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeText(value: unknown): string {
    return String(value || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function normalizeComparable(value: unknown): string {
    return normalizeText(value).replace(/\s+/g, '');
}

function toString(value: unknown): string {
    return String(value || '').trim();
}

function unique(values: string[]): string[] {
    return Array.from(new Set(values.filter(Boolean)));
}

function hasWholeWord(text: string, phrase: string): boolean {
    if (!text || !phrase) return false;
    const normText = normalizeText(text);
    const normPhrase = normalizeText(phrase);
    if (!normText || !normPhrase) return false;
    const regex = new RegExp(`\\b${escapeRegExp(normPhrase)}\\b`, 'i');
    return regex.test(normText);
}

function humanizeKey(key: string): string {
    return key
        .replace(/[_-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\b\w/g, (char) => char.toUpperCase());
}

function cleanupArray(values: unknown[]): string[] {
    return values
        .map((value) => toString(value))
        .map((value) => value.trim())
        .filter(Boolean);
}

function addScore(scoreMap: Map<string, number>, track: string, points: number): void {
    if (!TRACK_SET.has(track) || points <= 0) return;
    scoreMap.set(track, (scoreMap.get(track) || 0) + points);
}

function trackScoresFromText(text: string, scoreMap: Map<string, number>, titleWeight: number, bodyWeight: number): void {
    if (!text) return;
    const normText = normalizeText(text);

    for (const track of TRACK_OPTIONS.map((entry) => entry.value)) {
        const keywords = TRACK_KEYWORDS[track] || [];
        for (const keyword of keywords) {
            if (hasWholeWord(normText, keyword)) {
                addScore(scoreMap, track, keyword.length > 4 ? titleWeight : bodyWeight);
            }
        }

        const label = getTrackLabel(track);
        if (hasWholeWord(normText, label)) {
            addScore(scoreMap, track, titleWeight + 2);
        }
    }

    for (const [alias, track] of Object.entries(TRACK_ALIASES)) {
        if (hasWholeWord(normText, alias)) {
            addScore(scoreMap, track, alias.length > 4 ? titleWeight : bodyWeight);
        }
    }
}

export function normalizeStringArray(value: unknown): string[] {
    if (Array.isArray(value)) {
        return unique(cleanupArray(value));
    }

    if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!trimmed) return [];

        if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
            try {
                const parsed = JSON.parse(trimmed);
                if (Array.isArray(parsed)) {
                    return unique(cleanupArray(parsed));
                }
            } catch {
                // Fall through to comma split.
            }
        }

        return unique(
            trimmed
                .split(',')
                .map((entry) => entry.trim())
                .filter(Boolean)
        );
    }

    return [];
}
export function normalizeTrackKey(value: unknown): string | null {
    const raw = toString(value);
    if (!raw) return null;

    const normalizedText = normalizeText(raw);
    const comparable = normalizeComparable(raw);

    if (TRACK_SET.has(comparable)) return comparable;
    if (TRACK_ALIASES[normalizedText]) return TRACK_ALIASES[normalizedText];
    if (TRACK_ALIASES[comparable]) return TRACK_ALIASES[comparable];

    for (const [alias, track] of Object.entries(TRACK_ALIASES)) {
        if (alias.includes(' ') && hasWholeWord(normalizedText, alias)) {
            return track;
        }
    }

    for (const option of TRACK_OPTIONS) {
        if (hasWholeWord(normalizedText, option.label)) {
            return option.value;
        }
    }

    return null;
}

export function normalizeTrackList(value: unknown): string[] {
    if (Array.isArray(value)) {
        return unique(
            value
                .map((entry) => normalizeTrackKey(entry))
                .filter((entry): entry is string => Boolean(entry))
        );
    }

    return unique(
        normalizeStringArray(value)
            .map((entry) => normalizeTrackKey(entry))
            .filter((entry): entry is string => Boolean(entry))
    );
}

export function getTrackLabel(trackKey: unknown): string {
    const normalized = normalizeTrackKey(trackKey);
    if (!normalized) {
        const fallback = toString(trackKey);
        return fallback ? humanizeKey(fallback) : 'General';
    }
    return TRACK_LABELS.get(normalized) || humanizeKey(normalized);
}

export function normalizeJobVisibility(value: unknown): JobVisibility {
    const normalized = normalizeText(value);
    return normalized === 'private' ? 'private' : 'public';
}

export function normalizePrivateAudienceMode(value: unknown): PrivateAudienceMode | null {
    const normalized = normalizeText(value);
    if (normalized === 'one_to_one' || normalized === '11' || normalized === '1_1' || normalized === 'one to one') {
        return 'one_to_one';
    }
    if (normalized === 'one_to_many' || normalized === '1m' || normalized === 'one to many' || normalized === '1_m') {
        return 'one_to_many';
    }
    return null;
}

export function getSectorSubcategories(categoryKey: unknown): SectorSubcategory[] {
    const normalizedKey = toString(categoryKey);
    const category = CATEGORY_BY_KEY.get(normalizedKey) || JOB_ROLE_BY_KEY.get(normalizedKey);
    return category?.subcategories || [];
}

export function getSectorSpecializations(categoryKey: unknown, subcategoryKey: unknown): SectorSpecialization[] {
    const subcategory = getSectorSubcategories(categoryKey)
        .find((entry) => entry.key === toString(subcategoryKey));
    return subcategory?.specializations || [];
}

export function normalizeSectorSelection(input: SectorSelectionInput): NormalizedSectorSelection {
    const categoryKey = toString(input.sectorCategory);
    const subcategoryKey = toString(input.sectorSubcategory);
    const specializationKey = toString(input.sectorSpecialization);

    const category = CATEGORY_BY_KEY.get(categoryKey) || JOB_ROLE_BY_KEY.get(categoryKey);
    if (!category) {
        return { category: null, subcategory: null, specialization: null };
    }

    const subcategory = category.subcategories.find((entry) => entry.key === subcategoryKey);
    if (!subcategory) {
        return { category: category.key, subcategory: null, specialization: null };
    }

    const specialization = subcategory.specializations.find((entry) => entry.key === specializationKey);
    if (!specialization) {
        return { category: category.key, subcategory: subcategory.key, specialization: null };
    }

    return {
        category: category.key,
        subcategory: subcategory.key,
        specialization: specialization.key,
    };
}

export function getSectorTrackHints(input: SectorSelectionInput): string[] {
    const selection = normalizeSectorSelection(input);
    if (!selection.category) return [];

    const category = CATEGORY_BY_KEY.get(selection.category) || JOB_ROLE_BY_KEY.get(selection.category);
    if (!category) return [];

    const tracks: string[] = [];
    if (Array.isArray(category.trackHints)) {
        tracks.push(...category.trackHints);
    }

    if (selection.subcategory) {
        const sub = category.subcategories.find((entry) => entry.key === selection.subcategory);
        if (sub?.trackHints) {
            tracks.push(...sub.trackHints);
        }
        if (selection.specialization) {
            const specEntry = sub?.specializations.find((entry) => entry.key === selection.specialization);
            if (specEntry) {
                tracks.push(...specEntry.trackHints);
            }
        }
    }

    return normalizeTrackList(tracks);
}

export function getSectorSkillHints(input: SectorSelectionInput): string[] {
    const selection = normalizeSectorSelection(input);
    if (!selection.category || !selection.subcategory || !selection.specialization) {
        return [];
    }

    const specialization = getSectorSpecializations(selection.category, selection.subcategory)
        .find((entry) => entry.key === selection.specialization);

    if (!specialization) return [];
    return unique(specialization.skills.map((skill) => toString(skill)).filter(Boolean));
}

export function getSectorSelectionLabel(input: SectorSelectionInput): string {
    const selection = normalizeSectorSelection(input);
    if (!selection.category) return '';

    const category = CATEGORY_BY_KEY.get(selection.category) || JOB_ROLE_BY_KEY.get(selection.category);
    if (!category) return '';

    const labels = [category.label];

    if (selection.subcategory) {
        const sub = category.subcategories.find((entry) => entry.key === selection.subcategory);
        if (sub) {
            labels.push(sub.label);
            if (selection.specialization) {
                const specEntry = sub.specializations.find((entry) => entry.key === selection.specialization);
                if (specEntry) {
                    labels.push(specEntry.label);
                }
            }
        }
    }

    return labels.join(' > ');
}

export function getSuggestedTracks(
    trackInput: unknown,
    requirementsInput: unknown,
    titleInput: unknown = '',
    sectorInput: SectorSelectionInput = {}
): string[] {
    const requirements = normalizeStringArray(requirementsInput);
    const title = toString(titleInput);
    const explicitTrack = normalizeTrackKey(trackInput);
    const scoreMap = new Map<string, number>();

    if (explicitTrack) {
        addScore(scoreMap, explicitTrack, 100);
    }

    const combinedTitleText = `${toString(trackInput)} ${title}`.trim();
    trackScoresFromText(combinedTitleText, scoreMap, 28, 8);

    const requirementsText = requirements.join(' ');
    trackScoresFromText(requirementsText, scoreMap, 12, 6);

    const sectorTracks = getSectorTrackHints(sectorInput);
    for (const sectorTrack of sectorTracks) {
        addScore(scoreMap, sectorTrack, 24);
    }

    const sectorSkills = getSectorSkillHints(sectorInput);
    if (sectorSkills.length > 0) {
        const contextText = normalizeText(`${combinedTitleText} ${requirementsText}`);
        for (const skill of sectorSkills) {
            if (hasWholeWord(contextText, skill)) {
                for (const sectorTrack of sectorTracks) {
                    addScore(scoreMap, sectorTrack, 6);
                }
            }
        }
    }

    const scoredTracks = Array.from(scoreMap.entries())
        .filter(([, score]) => score >= 12)
        .sort((left, right) => right[1] - left[1])
        .map(([track]) => track);

    const expanded: string[] = [];
    for (const track of scoredTracks) {
        expanded.push(track);
        const related = RELATED_TRACKS[track] || [];
        for (const relatedTrack of related) {
            if ((scoreMap.get(track) || 0) >= 28) {
                expanded.push(relatedTrack);
            }
        }
    }

    if (!explicitTrack && expanded.length === 0) {
        const fallback = normalizeTrackKey(title) || normalizeTrackKey(requirements[0] || '');
        if (fallback) {
            expanded.push(fallback);
        }
    }

    return normalizeTrackList(expanded).slice(0, 8);
}

export function extractCandidateTracks(candidate: {
    track?: unknown;
    headline?: unknown;
    skills?: unknown;
    tags?: unknown;
}): string[] {
    const explicit = normalizeTrackList([candidate.track, candidate.headline]);
    const skills = normalizeStringArray(candidate.skills);
    const tags = normalizeStringArray(candidate.tags);
    const inferred = getSuggestedTracks(
        candidate.headline || candidate.track || '',
        [...skills, ...tags],
        candidate.headline || ''
    );

    return unique([...explicit, ...inferred]).slice(0, 8);
}

export function canCandidateAccessJob(
    job: {
        visibility?: unknown;
        private_mode?: unknown;
        privateMode?: unknown;
        allowed_candidate_ids?: unknown;
        allowedCandidateIds?: unknown;
        target_tracks?: unknown;
        targetTracks?: unknown;
    },
    candidate: {
        id?: unknown;
        track?: unknown;
        headline?: unknown;
        skills?: unknown;
        tags?: unknown;
    }
): boolean {
    const visibility = normalizeJobVisibility(job.visibility);
    if (visibility === 'public') return true;

    const privateMode = normalizePrivateAudienceMode(job.private_mode || job.privateMode);
    if (!privateMode) return false;

    if (privateMode === 'one_to_one') {
        const allowedCandidateIds = normalizeStringArray(job.allowed_candidate_ids ?? job.allowedCandidateIds);
        const candidateId = toString(candidate.id);
        if (!candidateId || allowedCandidateIds.length === 0) {
            return false;
        }
        return allowedCandidateIds.includes(candidateId);
    }

    const targetTracks = normalizeTrackList(job.target_tracks ?? job.targetTracks);
    if (targetTracks.length === 0) return false;

    const candidateTracks = extractCandidateTracks({
        track: candidate.track,
        headline: candidate.headline,
        skills: candidate.skills,
        tags: candidate.tags,
    });
    if (candidateTracks.length === 0) return false;

    const set = new Set(targetTracks);
    return candidateTracks.some((track) => set.has(track));
}

function toSkillKey(value: string): string {
    return normalizeText(value).replace(/\s+/g, '_');
}

function buildCandidateSkillsByCategory(category: SectorCategory): CandidateSkillCategory {
    const itemMap = new Map<string, CandidateSkillItem>();

    for (const subcategory of category.subcategories) {
        for (const specialization of subcategory.specializations) {
            for (const skill of specialization.skills) {
                const label = toString(skill);
                if (!label) continue;
                const key = toSkillKey(label);
                if (!key) continue;

                const existing = itemMap.get(key);
                if (existing) {
                    existing.relatedTracks = normalizeTrackList([
                        ...existing.relatedTracks,
                        ...specialization.trackHints,
                        ...(subcategory.trackHints || []),
                        ...(category.trackHints || []),
                    ]);
                    continue;
                }

                itemMap.set(key, {
                    key,
                    label,
                    relatedTracks: normalizeTrackList([
                        ...specialization.trackHints,
                        ...(subcategory.trackHints || []),
                        ...(category.trackHints || []),
                    ]),
                });
            }
        }
    }

    const items = Array.from(itemMap.values()).sort((left, right) => left.label.localeCompare(right.label));
    return {
        key: category.key,
        label: category.label,
        items,
    };
}

export const CANDIDATE_SKILL_CATEGORIES: CandidateSkillCategory[] = SECTOR_CATALOG
    .map((category) => buildCandidateSkillsByCategory(category))
    .filter((category) => category.items.length > 0);

export function getCandidateSkillCategories(): CandidateSkillCategory[] {
    return CANDIDATE_SKILL_CATEGORIES;
}

export function suggestCandidateSkills(input: {
    title?: unknown;
    track?: unknown;
    requirements?: unknown;
    sector?: SectorSelectionInput;
}): string[] {
    const requirements = normalizeStringArray(input.requirements);
    const sectorSelection = input.sector || {};
    const suggestedTracks = getSuggestedTracks(
        input.track,
        requirements,
        input.title,
        sectorSelection
    );

    const suggestions: string[] = [];
    const lowerRequirements = normalizeText(requirements.join(' '));

    for (const track of suggestedTracks) {
        const keywords = TRACK_KEYWORDS[track] || [];
        for (const keyword of keywords) {
            if (keyword.length < 3) continue;
            if (hasWholeWord(lowerRequirements, keyword)) {
                suggestions.push(humanizeKey(keyword));
            }
        }
    }

    suggestions.push(...getSectorSkillHints(sectorSelection));
    suggestions.push(...requirements);

    return unique(
        suggestions
            .map((skill) => skill.trim())
            .filter((skill) => skill.length >= 2)
    ).slice(0, 20);
}
