/**
 * Advanced Company Extraction Patterns
 * 16+ regex patterns for extracting company names from tech CVs
 * Supports: direct mentions, job titles, date ranges, known tech companies, MENA & Global tech giants
 */

export interface CompanyExtractionResult {
  companies: string[];
  patterns_matched: number;
  confidence: number;
  sources: string[];
}

// Known tech companies dictionary (expandable)
export const TECH_COMPANIES_DICTIONARY: string[] = [
  // Big Tech
  'Google', 'Microsoft', 'Amazon', 'Apple', 'Meta', 'Facebook', 'Netflix',
  'Adobe', 'Oracle', 'IBM', 'Intel', 'Cisco', 'Salesforce', 'SAP', 'NVIDIA',
  
  // Cloud & DevOps
  'AWS', 'Azure', 'GCP', 'Google Cloud', 'Cloudflare', 'DigitalOcean',
  'Heroku', 'Vercel', 'Netlify', 'Linode', 'Vultr', 'Datadog', 'Snowflake',
  
  // Development Tools
  'GitHub', 'GitLab', 'Bitbucket', 'Jenkins', 'CircleCI', 'Travis CI',
  'Docker', 'Kubernetes', 'Terraform', 'Ansible', 'Vagrant', 'Atlassian',
  
  // Languages & Frameworks Foundations / Tech brands
  'Python Software Foundation', 'Node.js Foundation', 'React', 'Vue.js',
  'Angular', 'Spring', 'Django', 'Flask', 'FastAPI',
  
  // Databases
  'MongoDB', 'PostgreSQL', 'MySQL', 'Redis', 'Elasticsearch',
  'Couchbase', 'Cassandra', 'InfluxDB', 'Databricks',
  
  // AI/ML Companies
  'OpenAI', 'Anthropic', 'Hugging Face', 'Weights & Biases',
  'TensorFlow', 'PyTorch', 'Keras',
  
  // Design & Creative
  'Figma', 'Sketch', 'Canva', 'InVision', 'Zeplin',
  
  // Communication & Collaboration
  'Slack', 'Discord', 'Zoom', 'Teams', 'Notion', 'Confluence', 'Jira',
  
  // Cybersecurity
  'Palo Alto Networks', 'Fortinet', 'Check Point', 'CrowdStrike',
  'Symantec', 'McAfee', 'Kaspersky', 'Norton',
  
  // Regional Tech Companies & Telecoms (MENA / Egypt / GCC)
  'ITI', 'Information Technology Institute', 'NTI', 'National Telecommunication Institute',
  'Etisalat', 'STC', 'Saudi Telecom', 'Vodafone Egypt', 'Orange Egypt', 'WE', 'Telecom Egypt',
  'Fawry', 'Valu', 'Paymob', 'Swvl', 'Instabug', 'Careem', 'Noon', 'Talabat',
  'Breadfast', 'Bosta', 'Trella', 'Wuzzuf', 'Siemens', 'Valeo', 'Dell Technologies', 'Dell',
  
  // Startups, Fintech & E-commerce
  'Stripe', 'Square', 'PayPal', 'Shopify', 'WordPress', 'Automattic', 'Uber', 'Airbnb', 'Spotify'
];

// Company suffixes
const COMPANY_SUFFIXES = [
  'Inc\\.', 'LLC', 'Ltd\\.?', 'Corp\\.?', 'Corporation', 'Company',
  'Technologies', 'Solutions', 'Systems', 'Software', 'Labs',
  'Studios', 'Group', 'Holdings', 'Partners', 'Consulting'
];

export const COMPANY_PATTERNS: RegExp[] = [
  // 1. "at [Company]" - Most common (stops at punctuation, newline, conjunctions, or opening parenthesis)
  /(?:at|@)\s+([A-Z][a-zA-Z0-9\s&'-]+?)(?=[,\.\n;•·\(\[\-]|\s+(?:and|&|from|since|to)\s+|\s*$)/g,
  
  // 2. "[Company] - [Title]" format (handles all major tech roles)
  /^([A-Z][a-zA-Z0-9\s&'-]+?)\s*[-–—]\s*(?:Software|Developer|Engineer|Designer|Analyst|Manager|Consultant|Architect|Lead|Senior|Junior|Principal|Staff|Backend|Frontend|Full\s*Stack|DevOps|Data|Cloud|QA|Security|Mobile|Product)/gm,
  
  // 3. "Worked at [Company]"
  /(?:worked\s*at|working\s*at|work\s*at)\s+([A-Z][a-zA-Z0-9\s&'-]+?)(?=[,\.\n;•·\(\[\-]|\s+(?:and|&)\s+|\s*$)/gi,
  
  // 4. "Employed at [Company]"
  /(?:employed\s*at|employment\s*at)\s+([A-Z][a-zA-Z0-9\s&'-]+?)(?=[,\.\n;•·\(\[\-]|\s+(?:and|&)\s+|\s*$)/gi,
  
  // 5. "Joined [Company]"
  /(?:joined|joining)\s+([A-Z][a-zA-Z0-9\s&'-]+?)(?=[,\.\n;•·\(\[\-]|\s+(?:and|&)\s+|\s*$)/gi,
  
  // 6. Company with Inc/LLC/Ltd suffix
  new RegExp(`(?:(?:at|@|for|with)\\s+)?([A-Z][a-zA-Z0-9&'-]+(?:\\s+[A-Z][a-zA-Z0-9&'-]+){0,2})\\s+(${COMPANY_SUFFIXES.join('|')})\\b`, 'g'),
  
  // 7. Company with Technologies/Solutions suffix
  new RegExp(`(?:(?:at|@|for|with)\\s+)?([A-Z][a-zA-Z0-9&'-]+(?:\\s+[A-Z][a-zA-Z0-9&'-]+){0,2})\\s+(Technologies|Solutions|Systems|Software|Labs|Studios)\\b`, 'g'),
  
  // 8. "[Title] at [Company]" - with job titles
  /(?:Engineer|Developer|Designer|Analyst|Manager|Consultant|Architect|Lead|Senior|Junior|Principal|Staff)\s*(?:at|@)\s+([A-Z][a-zA-Z0-9\s&'-]+?)(?=[,\.\n;•·\(\[\-]|\s+(?:and|&)\s+|\s*$)/gi,
  
  // 9. "[Company] (Date Range)" format (captures company right before the opening parenthesis)
  /(?:^|[\n•\-\*]|\bat\s+|\b@\s*)\s*([A-Z][a-zA-Z0-9&'-]+(?:\s+[A-Z][a-zA-Z0-9&'-]+){0,3})\s*\((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|January|February|March|April|May|June|July|August|September|October|November|December|\d{4})/g,
  
  // 10. Internship at [Company]
  /(?:Intern(?:ship)?|Trainee)\s*(?:at|@|in)\s+([A-Z][a-zA-Z0-9\s&'-]+?)(?=[,\.\n;•·\(\[\-]|\s+(?:and|&)\s+|\s*$)/gi,
  
  // 11. Freelance at [Company]
  /(?:Freelance|Contract)\s*(?:at|@|for|with)\s+([A-Z][a-zA-Z0-9\s&'-]+?)(?=[,\.\n;•·\(\[\-]|\s+(?:and|&)\s+|\s*$)/gi,
  
  // 12. "[Company] - Present" format
  /([A-Z][a-zA-Z0-9\s&'-]+?)\s*[-–—]\s*(?:Present|Current|Now)/gi,
  
  // 13. "[Company] - [Date] to [Date]" format
  /([A-Z][a-zA-Z0-9\s&'-]+?)\s*[-–—]\s*(?:\d{4}|\w+\s+\d{4})\s*(?:to|-|–)\s*(?:Present|Current|Now|\d{4}|\w+\s+\d{4})/gi,
  
  // 14. "[Company], [Location]" format
  /([A-Z][a-zA-Z0-9\s&'-]+?),\s*(?:Cairo|Egypt|Dubai|UAE|Saudi Arabia|KSA|Riyadh|Jeddah|Alexandria|Giza|London|USA|UK|Germany|France)/g,
  
  // 15. Bullet point format: "• [Company] - [Title]"
  /[\u2022\-\*]\s*([A-Z][a-zA-Z0-9\s&'-]+?)\s*[-–—]\s*(?:Software|Developer|Engineer|Designer|Analyst|Manager|Backend|Frontend|Full\s*Stack|DevOps|Data|Cloud|QA|Security|Mobile|Product)/g,

  // 16. "[Title] - [Company]" format (e.g. Backend Developer - Microsoft Corporation)
  /(?:Software|Developer|Engineer|Designer|Analyst|Manager|Consultant|Architect|Lead|Senior|Junior|Principal|Staff)[a-zA-Z\s]*\s*[-–—]\s*([A-Z][a-zA-Z0-9\s&'-]+?)(?=\s*\(|\s*[-–—]|\s*,\s*|\n|$)/g,
];

export function isKnownTechCompany(text: string): boolean {
  return TECH_COMPANIES_DICTIONARY.some(company => 
    text.toLowerCase().includes(company.toLowerCase())
  );
}

export function cleanCompanyName(name: string): string {
  return name
    .replace(/^(?:worked\s+at|working\s+at|work\s+at|employed\s+at|joined|at|@)\s+/i, '')
    .replace(/\s*\([^)]*\)?.*$/, '') // Remove dates or comments inside parentheses
    .replace(/\s*[-–—].*$/, '')       // Remove trailing dashes or subtitles
    .trim()
    .replace(/[,.;]+$/, '')
    .replace(/\s+/g, ' ')
    .replace(/^['"]|['"]$/g, '')
    .trim();
}

export function isValidCompanyName(name: string): boolean {
  if (!name || name.length < 2 || name.length > 60) return false;
  
  const lowerName = name.toLowerCase().trim();

  // Allow known tech companies directly (e.g. ITI, Information Technology Institute)
  if (TECH_COMPANIES_DICTIONARY.some(tc => tc.toLowerCase() === lowerName)) {
    return true;
  }

  // Skip common false positives
  const skipPatterns = [
    /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/i,
    /^(january|february|march|april|may|june|july|august|september|october|november|december)\b/i,
    /^(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i,
    /\b(university|college|school|faculty|academy)\b/i,
    /\b(bachelor|master|phd|doctorate|diploma|degree|high school|computer science)\b/i,
    /^(software|web|mobile|data|cloud|devops|frontend|backend|fullstack|full-stack)\b/i,
    /^(senior|junior|lead|principal|staff|intern|trainee|fresher)\b/i,
    /^(project|experience|education|skills|certifications?|summary|profile|languages|work)\b/i,
    /^(professional\s+)?experience\b/i,
    /^(responsibilities|achievements|duties|overview|present|current|now)\b/i,
    /^\d{4}\b/, // Years like 2020
  ];
  
  for (const pattern of skipPatterns) {
    if (pattern.test(lowerName)) return false;
  }
  
  return true;
}

export function extractCompanies(text: string): CompanyExtractionResult {
  const companies: Set<string> = new Set();
  let patterns_matched = 0;
  const sources: string[] = [];
  
  for (const pattern of COMPANY_PATTERNS) {
    const regex = new RegExp(pattern.source, pattern.flags);
    let match;
    
    while ((match = regex.exec(text)) !== null) {
      const company = cleanCompanyName(match[1]);
      
      if (isValidCompanyName(company)) {
        // Add to companies if not already present
        if (!companies.has(company)) {
          companies.add(company);
          sources.push(`Pattern matched: "${match[0]}" → "${company}"`);
        }
        patterns_matched++;
      }
    }
  }
  
  // Also search for known tech companies in the text
  for (const techCompany of TECH_COMPANIES_DICTIONARY) {
    const techRegex = new RegExp(`\\b${techCompany.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
    const techMatch = text.match(techRegex);
    
    if (techMatch && !companies.has(techCompany)) {
      companies.add(techCompany);
      sources.push(`Dictionary match: "${techCompany}"`);
      patterns_matched++;
    }
  }
  
  const confidence = Math.min(patterns_matched / 3, 1.0);
  
  return {
    companies: Array.from(companies),
    patterns_matched,
    confidence,
    sources
  };
}
