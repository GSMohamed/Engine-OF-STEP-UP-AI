/**
 * Advanced Job Title Extraction Patterns
 * 25+ regex patterns for extracting job titles from tech CVs
 * Supports: headlines, experience sections, seniority levels, tech-specific, Arabic titles
 */

export interface JobTitleExtractionResult {
  titles: string[];
  primary_title: string | null;
  seniority: string | null;
  patterns_matched: number;
  confidence: number;
  sources: string[];
}

// Known tech job titles dictionary
export const TECH_JOB_TITLES: string[] = [
  // Engineering
  'Software Engineer', 'Software Developer', 'Full Stack Developer', 'Full Stack Engineer',
  'Frontend Developer', 'Frontend Engineer', 'Backend Developer', 'Backend Engineer',
  'Web Developer', 'Web Engineer', 'Mobile Developer', 'Mobile Engineer',
  'iOS Developer', 'Android Developer', 'React Developer', 'Angular Developer',
  'Vue Developer', 'Node.js Developer', 'Python Developer', 'Java Developer',
  'C# Developer', '.NET Developer', 'PHP Developer', 'Ruby Developer',
  'Go Developer', 'Rust Developer', 'TypeScript Developer', 'JavaScript Developer',
  
  // Data
  'Data Analyst', 'Data Scientist', 'Data Engineer', 'Data Architect',
  'Business Intelligence Analyst', 'BI Developer', 'BI Analyst',
  'Machine Learning Engineer', 'ML Engineer', 'AI Engineer', 'Deep Learning Engineer',
  'Computer Vision Engineer', 'NLP Engineer', 'Statistical Analyst',
  'Database Administrator', 'DBA', 'Data Warehouse Developer',
  
  // DevOps & Cloud
  'DevOps Engineer', 'Site Reliability Engineer', 'SRE', 'Cloud Engineer',
  'Cloud Architect', 'AWS Engineer', 'Azure Engineer', 'GCP Engineer',
  'Infrastructure Engineer', 'Platform Engineer', 'Release Engineer',
  'Automation Engineer', 'Build Engineer', 'Deployment Engineer',
  
  // Security
  'Security Engineer', 'Cybersecurity Engineer', 'Cybersecurity Analyst',
  'Information Security Analyst', 'Penetration Tester', 'Security Analyst',
  'SOC Analyst', 'Security Architect', 'Cryptographer',
  
  // QA & Testing
  'QA Engineer', 'Quality Assurance Engineer', 'Test Engineer',
  'Automation Engineer', 'Test Automation Engineer', 'QA Automation Engineer',
  'Software Tester', 'QA Analyst', 'Test Analyst',
  
  // Design
  'UX Designer', 'UI Designer', 'UX/UI Designer', 'Product Designer',
  'Graphic Designer', 'Visual Designer', 'Interaction Designer',
  'UX Researcher', 'Design Lead', 'Creative Director',
  
  // Management & Leadership
  'Tech Lead', 'Technical Lead', 'Engineering Manager', 'Engineering Director',
  'CTO', 'Chief Technology Officer', 'VP of Engineering',
  'Product Manager', 'Project Manager', 'Scrum Master',
  'Team Lead', 'Senior Developer', 'Principal Engineer', 'Staff Engineer',
  
  // Other Tech Roles
  'Solutions Architect', 'Enterprise Architect', 'System Analyst',
  'Business Analyst', 'Systems Engineer', 'Network Engineer',
  'System Administrator', 'IT Support Engineer', 'Help Desk Technician',
  'Technical Writer', 'Developer Advocate', 'Program Manager',
];

// Seniority levels
export const SENIORITY_LEVELS: string[] = [
  'Junior', 'Senior', 'Lead', 'Principal', 'Staff',
  'Chief', 'Head', 'Director', 'VP', 'Intern', 'Trainee',
  'Entry', 'Associate', 'Mid', 'Mid-Level'
];

// Arabic Seniority mapping
export const ARABIC_SENIORITY_MAP: Record<string, string> = {
  'أول': 'Senior',
  'أولى': 'Senior',
  'كبير': 'Senior',
  'أقدم': 'Senior',
  'سينيور': 'Senior',
  'قائد': 'Lead',
  'ليد': 'Lead',
  'رئيس': 'Lead',
  'رئيسي': 'Principal',
  'مبتدئ': 'Junior',
  'جونيور': 'Junior',
  'حديث تخرج': 'Junior',
  'متدرب': 'Intern',
  'متوسط': 'Mid-Level',
  'مدير': 'Director',
};

// Arabic job titles
export const ARABIC_JOB_TITLES: string[] = [
  'مهندس برمجيات', 'مطور برمجيات', 'مطورة برمجيات',
  'مطور واجهات', 'مطورة واجهات',
  'مطور خلفية', 'مطورة خلفية',
  'محلل بيانات', 'محللة بيانات',
  'عالم بيانات', 'عالمة بيانات',
  'مهندس بيانات', 'مهندسة بيانات',
  'مهندس ديفوبس', 'مهندس سحابة', 'مهندس سحابي',
  'مهندس أمن', 'محلل أمن سيبراني', 'مهندس أمن سيبراني',
  'مهندس اختبار', 'مهندس جودة', 'محلل جودة',
  'مصمم واجهات', 'مصممة واجهات',
  'مهندس ذكاء اصطناعي', 'مهندس تعلم آلي',
  'مدير مشاريع تقنية', 'قائد فريق تقني',
];

// Common role keywords to validate title candidates
const ROLE_KEYWORDS = [
  'engineer', 'developer', 'analyst', 'scientist', 'architect', 'specialist',
  'designer', 'manager', 'lead', 'director', 'administrator', 'consultant',
  'officer', 'tester', 'programmer', 'technician', 'auditor', 'writer',
  'intern', 'trainee', 'fellow', 'head', 'vp', 'cto', 'cio', 'ciso', 'sre',
  'devops', 'sysadmin', 'dba', 'qa', 'soc'
];

export const JOB_TITLE_PATTERNS: RegExp[] = [
  // 1. Headline pipe format: "Full Stack Developer | Cairo, Egypt"
  /(?:^|\n)\s*([A-Z][a-zA-Z\s\/\&\-]+?)\s*[\|•·]/gm,
  
  // 2. "I am a [Title]"
  /(?:I\s+am\s+a|I'm\s+a)\s+([A-Z][a-zA-Z\s\/\&\-]+?)(?:\.|,|\n|with)/gi,
  
  // 3. "[Title] with X years"
  /([A-Z][a-zA-Z\s\/\&\-]+?)\s+with\s+\d+\+?\s*(?:years?|yrs?)/gi,
  
  // 4. "Working as [Title]"
  /(?:working\s+as|work\s+as)\s+(?:a\s+)?([A-Z][a-zA-Z\s\/\&\-]+?)(?:\.|,|\n|at|with|$)/gi,
  
  // 5. "Currently [Title]"
  /(?:currently|current)\s+(?:a\s+)?([A-Z][a-zA-Z\s\/\&\-]+?)(?:\.|,|\n|at|with)/gi,
  
  // 6. "Experienced [Title]"
  /(?:experienced|professional)\s+([A-Z][a-zA-Z\s\/\&\-]+?)(?:\.|,|\n|with|seeking)/gi,
  
  // 7. "[Title] at [Company]"
  /([A-Z][a-zA-Z\s\/\&\-]+?)\s+(?:at|@)\s+[A-Z]/g,
  
  // 8. "[Seniority] [Title]"
  new RegExp(`(?:${SENIORITY_LEVELS.join('|')})\\s+([A-Z][a-zA-Z\\/\\&\\-\\s]+?)(?:\\.|,|\\n|at|with|seeking)`, 'gi'),
  
  // 9. Email/Contact header: "Title | Email | Phone"
  /^([A-Z][a-zA-Z\s\/\&\-]+?)\s*[\|]\s*[\w\.-]+@/gm,
  
  // 10. LinkedIn format: "Title • Company • Location"
  /^([A-Z][a-zA-Z\s\/\&\-]+?)\s*[•·]\s*[A-Z]/gm,
  
  // 11. Standalone header title on early lines
  /^([A-Z][a-zA-Z\s\/\&\-]+?)$/gm,
  
  // 12. "[Title] | [Specialization]"
  /^([A-Z][a-zA-Z\s\/\&\-]+?)\s*\|\s*[A-Z]/gm,
  
  // 13. "Seeking [Title] position"
  /seeking\s+(?:a\s+)?([A-Z][a-zA-Z\s\/\&\-]+?)\s+position/gi,
  
  // 14. "Looking for [Title] role"
  /looking\s+for\s+(?:a\s+)?([A-Z][a-zA-Z\s\/\&\-]+?)\s+role/gi,
  
  // 15. "[Title] - [Company]"
  /([A-Z][a-zA-Z\s\/\&\-]+?)\s*[-–—]\s*[A-Z][a-zA-Z]+/g,
  
  // 16. Bullet point: "• [Title] at [Company]"
  /[\u2022\-\*]\s*([A-Z][a-zA-Z\s\/\&\-]+?)\s+(?:at|@)\s+/g,
  
  // 17. "[Title] (Remote)" or "[Title] (On-site)"
  /([A-Z][a-zA-Z\s\/\&\-]+?)\s*\((?:remote|on-site|onsite|hybrid)/gi,
  
  // 18. "[Title] with expertise in"
  /([A-Z][a-zA-Z\s\/\&\-]+?)\s+with\s+expertise/gi,
  
  // 19. "[Title] specialized in"
  /([A-Z][a-zA-Z\s\/\&\-]+?)\s+specialized\s+in/gi,
  
  // 20. "[Title] focused on"
  /([A-Z][a-zA-Z\s\/\&\-]+?)\s+focused\s+on/gi,
  
  // 21. "Position: [Title]"
  /(?:position|title|role)\s*:\s*([A-Z][a-zA-Z\s\/\&\-]+?)(?:\.|\n|$)/gi,
  
  // 22. "Job Title: [Title]"
  /(?:job\s+title|job)\s*:\s*([A-Z][a-zA-Z\s\/\&\-]+?)(?:\.|\n|$)/gi,
  
  // 23. Multiple titles: "[Title] / [Title]"
  /([A-Z][a-zA-Z\s\/\&\-]+?)\s*\/\s*[A-Z][a-zA-Z\s\/\&\-]+/g,
  
  // 24. "As a [Title]"
  /as\s+a\s+([A-Z][a-zA-Z\s\/\&\-]+?)(?:\.|,|\n|I|my)/gi,
  
  // 25. "Hired as [Title]"
  /(?:hired|employed|appointed)\s+as\s+(?:a\s+)?([A-Z][a-zA-Z\s\/\&\-]+?)(?:\.|\n|$)/gi,
];

export function cleanTitle(title: string): string {
  let cleaned = title
    .trim()
    .replace(/[,.;:|]+$/, '')
    .replace(/\s+/g, ' ')
    .replace(/^['"]|['"]$/g, '')
    .trim();
  
  // Remove leading seniority prefix if present so we can compare root title
  for (const level of SENIORITY_LEVELS) {
    const rx = new RegExp(`^${level}\\s+`, 'i');
    cleaned = cleaned.replace(rx, '').trim();
  }
  
  return cleaned;
}

export function isValidTitle(title: string): boolean {
  if (!title || title.length < 3 || title.length > 50) return false;
  
  const lower = title.toLowerCase();
  
  // Skip common false positives
  const skipPatterns = [
    /^(january|february|march|april|may|june|july|august|september|october|november|december)/,
    /^(monday|tuesday|wednesday|thursday|friday|saturday|sunday)/,
    /^(university|institute|college|school|faculty)/,
    /^(bachelor|master|phd|doctorate|diploma|degree|gpa)/,
    /^(project|experience|education|skills|certifications?)/,
    /^(summary|profile|objective|about|professional summary)/,
    /^(contact|email|phone|address|linkedin|github)/,
    /^(work|employment|professional|career)/,
    /^(interests|hobbies|references)/,
    /^(languages|activities|achievements)/,
    /^(highlights|strengths|qualifications)/,
    /^(career|history|background)/,
  ];
  
  for (const pattern of skipPatterns) {
    if (pattern.test(lower)) return false;
  }
  
  // Check against known tech titles or Arabic titles
  const isKnown = TECH_JOB_TITLES.some(t => t.toLowerCase() === lower) ||
                  ARABIC_JOB_TITLES.some(t => t.includes(title) || title.includes(t));
  if (isKnown) return true;

  // Check if title contains any role keyword
  const hasRoleKeyword = ROLE_KEYWORDS.some(kw => {
    const kwRegex = new RegExp(`\\b${kw}\\b`, 'i');
    return kwRegex.test(lower);
  });

  return hasRoleKeyword;
}

export function extractSeniority(text: string): string | null {
  // Check English seniority levels
  for (const level of SENIORITY_LEVELS) {
    const regex = new RegExp(`\\b${level}\\b`, 'i');
    if (regex.test(text)) {
      return level;
    }
  }

  // Check Arabic seniority keywords
  for (const [arKey, enLevel] of Object.entries(ARABIC_SENIORITY_MAP)) {
    if (text.includes(arKey)) {
      return enLevel;
    }
  }

  return null;
}

function findKnownTitles(text: string): string[] {
  const found: string[] = [];
  
  for (const title of TECH_JOB_TITLES) {
    const titleRegex = new RegExp(`\\b${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
    if (titleRegex.test(text)) {
      found.push(title);
    }
  }
  
  for (const title of ARABIC_JOB_TITLES) {
    if (text.includes(title)) {
      found.push(title);
    }
  }
  
  return found;
}

export function extractJobTitles(text: string): JobTitleExtractionResult {
  const titlesMap: Map<string, { title: string; firstIndex: number; source: string }> = new Map();
  let patterns_matched = 0;
  const sources: string[] = [];
  
  // Top text prioritization (first 1000 characters: headline / summary / first lines)
  const topText = text.substring(0, 1000);
  const firstLines = text.split('\n').slice(0, 6).join('\n');

  // 1. Pattern-based extraction
  for (const pattern of JOB_TITLE_PATTERNS) {
    const regex = new RegExp(pattern.source, pattern.flags);
    let match;
    let limit = 25;
    
    while ((match = regex.exec(text)) !== null && limit-- > 0) {
      if (!match[1]) continue;
      const rawTitle = match[1];
      const cleaned = cleanTitle(rawTitle);
      
      if (isValidTitle(cleaned)) {
        const matchIndex = match.index;
        if (!titlesMap.has(cleaned)) {
          titlesMap.set(cleaned, {
            title: cleaned,
            firstIndex: matchIndex,
            source: `Pattern: "${match[0].trim()}" → "${cleaned}"`
          });
          sources.push(`Pattern: "${match[0].trim()}" → "${cleaned}"`);
        } else {
          // Update to earlier index if found earlier
          const current = titlesMap.get(cleaned)!;
          if (matchIndex < current.firstIndex) {
            current.firstIndex = matchIndex;
          }
        }
        patterns_matched++;
      }
      if (regex.lastIndex === 0) break;
    }
  }
  
  // 2. Dictionary-based extraction
  const knownTitles = findKnownTitles(text);
  for (const title of knownTitles) {
    const idx = text.indexOf(title);
    if (!titlesMap.has(title)) {
      titlesMap.set(title, {
        title,
        firstIndex: idx >= 0 ? idx : 9999,
        source: `Dictionary: "${title}"`
      });
      sources.push(`Dictionary: "${title}"`);
      patterns_matched++;
    } else {
      const current = titlesMap.get(title)!;
      if (idx >= 0 && idx < current.firstIndex) {
        current.firstIndex = idx;
      }
    }
  }

  const allFoundTitles = Array.from(titlesMap.values());

  // 3. Determine primary title:
  // User insight: The job title appears in the first lines/headline of the CV.
  let primaryTitle: string | null = null;

  if (allFoundTitles.length > 0) {
    // Separate titles into headline/top-lines vs later sections
    const topFound = allFoundTitles.filter(t => t.firstIndex < 400 || firstLines.includes(t.title));
    const pool = topFound.length > 0 ? topFound : allFoundTitles;

    // Sort by:
    // 1. Earliest appearance in text (ascending firstIndex)
    // 2. If close/overlapping, prefer longer title (e.g. "QA Automation Engineer" > "Automation Engineer")
    pool.sort((a, b) => {
      const indexDiff = a.firstIndex - b.firstIndex;
      if (Math.abs(indexDiff) > 30) {
        return indexDiff; // Noticeable difference in appearance line/offset
      }
      return b.title.length - a.title.length; // Overlapping or same line: pick the longer title
    });

    primaryTitle = pool[0].title;
  }

  // 4. Extract seniority
  // Check the primary title and the first lines/top text for seniority markers
  let seniority = primaryTitle ? extractSeniority(primaryTitle) : null;
  if (!seniority) {
    seniority = extractSeniority(firstLines) || extractSeniority(topText);
  }
  
  // 5. Calculate confidence score
  const confidence = Math.min(Math.max(patterns_matched / 2, 0.4), 1.0);
  
  return {
    titles: allFoundTitles.map(t => t.title),
    primary_title: primaryTitle,
    seniority,
    patterns_matched,
    confidence,
    sources
  };
}
