import { lookupSkill } from './skill-ontology';

/**
 * Simple CV Parser to extract structured data from resume text.
 * In a real-world scenario, this would use more advanced NLP or LLM calls.
 */
export interface ParsedCV {
    fullName?: string;
    email?: string;
    phone?: string;
    linkedin?: string;
    github?: string;
    portfolio?: string;
    links?: string[];
    skills: string[];
    experience: string[];
    education: string[];
    projects?: string[];
    certifications?: string[];
    summary?: string;
    location?: string;
}

/**
 * Collapse spaced-out section headers like "S U M M E R Y" → "SUMMERY"
 * Common in academic CVs where headers use letter-spacing for visual style.
 */
function collapseSpacedHeaders(text: string): string {
    // Match lines where most characters are single letters separated by spaces
    // e.g. "S U M M E R Y", "E X P E R I E N C E", "S K I L L S"
    return text.replace(/^([A-Z](\s+[A-Z]){2,}[A-Z]?)\s*$/gm, (match) => {
        return match.replace(/\s+/g, '');
    });
}

function fixSpacedWords(text: string): string {
    // Matches words spread out due to pdf.js font kerning issues, e.g. "A s s o c i a t e" -> "Associate"
    return text.replace(/\b([A-Za-z])(?:\s+([a-z])){3,}\b/g, (match) => {
        return match.replace(/\s+/g, '');
    });
}

export function cleanExtractedText(input: string): string {
    let cleaned = String(input || '')
        .replace(/\u0000/g, ' ')
        .replace(/\r/g, '\n')
        .replace(/[^\S\n]+/g, ' ')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    
    // Fix pdf.js spacing bugs before returning
    cleaned = fixSpacedWords(cleaned);
    
    // NOTE: We do NOT collapse spaced-out headers here anymore (e.g. S U M M E R Y),
    // because we want the RawText returned by the API to perfectly match the original
    // structural layout of the user's uploaded document for perfect ATS strict export.
    return cleaned;
}

function isGarbageLine(value: string): boolean {
    const line = String(value || '').trim();
    if (!line) return true;
    // Page markers
    if (/^page\s+\d+\s+of\s+\d+$/i.test(line)) return true;
    // Pure numbers (phone-like)
    if (/^\+?\d[\d\s().\-]{5,}$/.test(line)) return true;
    // Emails
    if (/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(line)) return true;
    // URLs / links
    if (/^(https?:\/\/|www\.|http\s*\/\/)/i.test(line)) return true;
    // Very short nonsense (1-2 chars)
    if (line.length < 3) return true;
    // Lines that are just section labels leaking through
    if (/^(technical skills|research skills|leadership|consulting skills|soft skills|leadership & consulting skills):?$/i.test(line)) return false; // These are sub-headers, keep them but as category labels
    // Reference block patterns (names with phone numbers)
    if (/^\d{3,}/.test(line) && line.length < 20) return true;
    return false;
}

function normalizeSectionHeader(value: string): string {
    return String(value || '')
        .replace(/^[-*\u2022\d.)\s]+/, '')
        .replace(/[:|]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}

function isSectionHeader(line: string, headers: string[]): boolean {
    const normalized = normalizeSectionHeader(line);
    if (!normalized) return false;
    // Short lines are more likely to be actual section headers
    const isShortLine = normalized.length < 60;
    // Match exact header, startsWith, endsWith, or contains the header
    // This handles OCR noise and compound headers
    return headers.some((header) =>
        normalized === header
        || normalized.startsWith(`${header} `)
        || normalized.startsWith(`${header}:`)
        || normalized.startsWith(`${header}-`)
        || normalized.endsWith(` ${header}`)
        || (isShortLine && normalized.includes(header))
    );
}

function cleanSectionContentLine(value: string): string {
    return String(value || '')
        .replace(/^[-*\u2022]\s*/, '')
        .replace(/\s+/g, ' ')
        .trim();
}

function isLikelyNameLine(value: string): boolean {
    const line = String(value || '').trim();
    if (!line || line.length < 3 || line.length > 70) return false;
    if (line.includes('@') || /\d/.test(line)) return false;
    // Skip "Page X of Y" lines
    if (/^page\s+\d+\s+of\s+\d+$/i.test(line)) return false;
    // Exclude known English + Arabic section headers (including collapsed spaced headers)
    if (/^(personal information|contact information|professional summary|summery|summary|skills|experience|education|projects|certifications?|associate professor|assistant professor|lecturer|professor|director|coordinator|postdoctoral|demonstrator|الملخص|الخبرة|التعليم|المهارات|المشاريع|الشهادات|الهدف الوظيفي|نبذة عني|معلومات شخصية|بيانات الاتصال)$/i.test(line)) return false;
    // Exclude lines that are just academic titles
    if (/^(associate|assistant|full)?\s*professor$/i.test(line)) return false;

    const words = line
        .replace(/[\-|_]+/g, ' ')
        .split(/\s+/)
        .filter(Boolean);
    if (words.length < 2 || words.length > 5) return false;

    // Accept Latin names OR Arabic names
    return words.every((word) => /^[\p{L}.]+$/u.test(word));
}

export function parseCVText(text: string): ParsedCV {
    // Collapse fully uppercase spaced-out headers just for parsing purposes,
    // so our regex can detect them as 'SUMMARY' instead of 'S U M M E R Y'
    const collapsedText = collapseSpacedHeaders(text);
    const lines = collapsedText.split('\n');
    const result: ParsedCV = {
        skills: [],
        experience: [],
        education: [],
    };

    // Extraction: Full Name (usually first line or near it)
    // Support Latin names AND Arabic names
    // First, filter out noise lines (Page X of Y, empty lines, etc.)
    const candidateNameLines = lines
        .map((line) => line.trim())
        .slice(0, 15)
        .filter((line) => {
            if (!line || line.length < 3 || line.length > 70) return false;
            if (/^page\s+\d+\s+of\s+\d+$/i.test(line)) return false;
            if (/^\d+$/.test(line)) return false;
            return true;
        });

    // Try regex on cleaned candidate lines
    const nameMatch = candidateNameLines
        .map(line => line.match(/^([A-Z][a-zA-Z.]+(?:\s+[A-Z][a-zA-Z.]+){1,3})$/))
        .find(Boolean)
        || candidateNameLines
            .map(line => line.match(/^([\u0600-\u06FF]+(?:\s+[\u0600-\u06FF]+){1,4})$/))
            .find(Boolean);

    if (nameMatch) {
        result.fullName = nameMatch[1].trim();
    } else {
        const firstLikelyName = candidateNameLines.find((line) => isLikelyNameLine(line));
        if (firstLikelyName) {
            result.fullName = firstLikelyName;
        }
    }
    // Safety: if fullName still contains newlines, take only the first line
    if (result.fullName && result.fullName.includes('\n')) {
        result.fullName = result.fullName.split('\n')[0].trim();
    }

    // Extraction: Email
    const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    if (emailMatch) result.email = emailMatch[0];

    // Extraction: Phone (supports international formats)
    // Must look like a real phone number: 8+ digits, not a date range
    const phonePatterns = [
        // Egyptian mobile: 01XXXXXXXXX or +201XXXXXXXXX
        /(?:\+?20)?\s*0?1[0-9]\s*\d{4}\s*\d{4}/,
        // International with +: +1 555-123-4567
        /\+\d{1,3}[\s.-]?\(?\d{2,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}/,
        // Standard formats: (555) 123-4567 or 555-123-4567
        /\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/,
        // Generic: 8+ consecutive digits with optional separators but NOT date ranges
        /(?<!\d[\s\/.-])\b(\+?\d[\d\s()]{8,}\d)\b(?![\s\/.-]\d{4})/,
    ];
    for (const phonePattern of phonePatterns) {
        const match = text.match(phonePattern);
        if (match) {
            const candidate = match[0].trim();
            // Reject if it looks like a date range (YYYY - MM or MM/YYYY)
            if (/^\d{2,4}\s*[-\/]\s*\d{2,4}$/.test(candidate)) continue;
            // Reject if fewer than 8 actual digits
            const digitCount = (candidate.match(/\d/g) || []).length;
            if (digitCount < 8) continue;
            result.phone = candidate;
            break;
        }
    }

    // Extraction: LinkedIn, GitHub, Portfolio URLs
    // Broader regex to catch domains even without protocol
    const urlPattern = /(?:https?:\/\/|www\.)[^\s,;)>"']+|[a-zA-Z0-9.-]+\.(?:com|io|dev|me|org|net|co|app|xyz)\/[^\s,;)>"']+|[a-zA-Z0-9.-]+\.(?:com|io|dev|me|org|net|co|app|xyz)\b/gi;
    const allUrls = text.match(urlPattern) || [];
    const collectedLinks: string[] = [];

    for (const url of allUrls) {
        let clean = url.replace(/[.,:;!?)]+$/, ''); // strip trailing punctuation

        // Ensure protocol
        if (!/^https?:\/\//i.test(clean)) {
            // Check if it's a domain-only or www
            if (/^www\./i.test(clean) || /\//.test(clean)) {
                clean = `https://${clean}`;
            } else {
                continue; // Skip dubious tokens
            }
        }

        if (/linkedin\.com/i.test(clean) && !result.linkedin) {
            result.linkedin = clean;
        } else if (/github\.com/i.test(clean) && !result.github) {
            result.github = clean;
        } else if (!result.portfolio && !/linkedin|github|twitter|facebook|instagram/i.test(clean)) {
            result.portfolio = clean;
        }

        if (!collectedLinks.includes(clean)) {
            collectedLinks.push(clean);
        }
    }
    if (collectedLinks.length > 0) result.links = collectedLinks;

    // Extraction: Location — scan full CV for location-like patterns
    const egyptianCities = [
        'Cairo', 'Giza', 'Alexandria', 'Luxor', 'Aswan', 'Hurghada',
        'Sharm El Sheikh', 'Suez', 'Ismailia', 'Port Said', 'Damietta',
        'Mansoura', 'Tanta', 'Zagazig', 'Beni Suef', 'Fayoum', 'Minya',
        'Asyut', 'Sohag', 'Qena', 'Assiut',
        'Menoufia', 'Menofia', 'Monofia', 'Monufia',
        'Shbeen El Koom', 'Shebin El Kom', 'Shibin El Kom',
        'Kafr El Sheikh', 'Beheira', 'Gharbia', 'Dakahlia', 'Sharqia',
        'Qalyubia', 'Helwan', 'Nasr City', 'Maadi', 'October',
        // Gulf
        'Dubai', 'Abu Dhabi', 'Sharjah', 'Riyadh', 'Jeddah', 'Dammam',
        'Doha', 'Muscat', 'Kuwait City', 'Manama',
        // International
        'London', 'New York', 'Berlin', 'Paris', 'Toronto', 'Sydney',
        'Harbin', 'Beijing', 'Shanghai',
    ];
    const locationKeywords = [...egyptianCities, 'Egypt', 'UAE', 'Saudi Arabia', 'UK', 'USA', 'China', 'Germany'];

    // Strategy 1: Explicit label
    const locationLabelMatch = text.match(/\b(?:Location|Address|City|Resident of|المدينة|العنوان|الموقع)[:\s-]+([^\n]{3,50})/i);
    if (locationLabelMatch) {
        result.location = locationLabelMatch[1].trim();
    }

    // Strategy 2: Scan all lines for city names (often near contact info)
    if (!result.location) {
        for (const line of lines) {
            const trimmed = line.trim();
            // Skip very long lines or obvious section content
            if (!trimmed || trimmed.length > 60 || trimmed.length < 3) continue;
            // Check if the line contains a known city AND is short enough to be a location line
            for (const city of egyptianCities) {
                if (trimmed.toLowerCase().includes(city.toLowerCase()) && trimmed.split(/\s+/).length <= 8) {
                    result.location = trimmed.replace(/^[,\s-]+|[,\s-]+$/g, '').trim();
                    break;
                }
            }
            if (result.location) break;
        }
    }

    // Strategy 3: Line containing comma + known country/region
    if (!result.location) {
        const locationLines = lines.filter(l => {
            const t = l.trim();
            return t.includes(',') && t.length < 50 && locationKeywords.some(k => t.toLowerCase().includes(k.toLowerCase()));
        });
        if (locationLines.length > 0) {
            result.location = locationLines[0].replace(/^[,\s-]+|[,\s-]+$/g, '').trim();
        }
    }

    // Extraction: Skills (look for common keywords)
    const skillsKeywords = [
        // -- Frontend / UI --
        'React', 'Next.js', 'TypeScript', 'JavaScript', 'Node.js', 'Vue', 'Angular',
        'Svelte', 'Tailwind', 'CSS', 'HTML', 'Redux', 'jQuery', 'Bootstrap',
        // -- Backend / Systems --
        'Python', 'Java', 'C++', 'C#', 'Go', 'Rust', 'PHP', 'Laravel', 'Django',
        'Flask', 'Spring Boot', 'Express', 'FastAPI', '.NET',
        // -- Data / Analytics / BI --
        'Data Analysis', 'Data Visualization', 'Data Modeling', 'Data Cleaning',
        'Data Wrangling', 'Business Intelligence', 'Power BI', 'Tableau',
        'Looker Studio', 'Excel', 'DAX', 'SPSS', 'SAS', 'Looker',
        'A/B Testing', 'Statistical Analysis', 'Statistical Modeling',
        'EDA', 'Forecasting', 'KPI',
        // -- ML / AI --
        'Machine Learning', 'Deep Learning', 'NLP', 'Computer Vision',
        'Scikit-learn', 'TensorFlow', 'PyTorch', 'Keras', 'LLM',
        'Pandas', 'NumPy', 'Matplotlib', 'Seaborn',
        // -- Database --
        'SQL', 'NoSQL', 'MongoDB', 'PostgreSQL', 'MySQL', 'Redis',
        'Elasticsearch', 'Cassandra', 'DynamoDB', 'SQLite', 'Oracle',
        'ETL', 'Data Warehouse', 'Data Pipeline',
        // -- Cloud / DevOps --
        'Docker', 'Kubernetes', 'AWS', 'Azure', 'GCP', 'CI/CD',
        'Git', 'GitHub', 'GitLab', 'Jenkins', 'Terraform',
        // -- Design / PM --
        'UI/UX', 'Figma', 'Adobe XD', 'Sketch',
        'Agile', 'Scrum', 'Kanban', 'Project Management', 'JIRA',
        'DevOps', 'API', 'REST', 'GraphQL', 'Microservices',
        // -- Mobile --
        'React Native', 'Flutter', 'Swift', 'SwiftUI', 'Kotlin',
        'iOS', 'Android', 'Xcode',
    ];

    skillsKeywords.forEach((skill) => {
        if (text.toLowerCase().includes(skill.toLowerCase())) {
            result.skills.push(skill);
        }
    });

    // Extraction: Experience, Education, Projects, Certifications, Summary, Skills content
    let currentSection: 'summary' | 'experience' | 'education' | 'projects' | 'certifications' | 'skills_content' | 'none' = 'none';

    const summaryHeaders = [
        'summary', 'summery', 'professional summary', 'objective', 'profile', 'about me',
        'executive profile', 'executive summary', 'career summary', 'career objective',
        'personal statement', 'professional profile', 'career profile',
        // Arabic
        'الملخص', 'نبذة عني', 'الهدف الوظيفي', 'نبذة مهنية', 'الملخص المهني',
        'هدف وظيفي', 'نبذة شخصية',
    ];
    const experienceHeaders = [
        'experience', 'work experience', 'professional experience', 'employment',
        'work history', 'career history', 'relevant experience',
        'employment history', 'career experience', 'professional background',
        'work summary', 'professional history',
        // Arabic
        'الخبرة', 'الخبرات', 'الخبرة العملية', 'الخبرات المهنية',
        'خبرة العمل', 'التاريخ الوظيفي', 'الخبرة المهنية',
    ];
    const educationHeaders = [
        'education', 'education and training', 'academic background', 'university education',
        'academic qualifications', 'qualifications',
        // Arabic
        'التعليم', 'المؤهلات', 'المؤهلات الأكاديمية', 'الدراسة',
        'المؤهل الدراسي', 'الخلفية الأكاديمية',
    ];
    const projectsHeaders = [
        'projects', 'project', 'portfolio', 'selected projects',
        'project impact', 'selected project impact', 'key projects',
        'project experience', 'notable projects',
        'impactmatrixselected', 'impactmatrix',
        // Arabic
        'المشاريع', 'مشاريع', 'أعمال سابقة', 'مشاريع مختارة',
    ];
    const certificationsHeaders = [
        'certifications', 'certification', 'certificates', 'courses', 'courceses',
        'professional certifications', 'licenses and certifications',
        'training', 'professional development', 'professional training',
        'training and certifications',
        // Arabic
        'الشهادات', 'الدورات', 'الشهادات المهنية', 'التدريب',
        'الدورات التدريبية', 'شهادات مهنية',
    ];
    const skillsSectionHeaders = [
        'skills', 'technical skills', 'core technical skills',
        'core competencies', 'competencies', 'technical expertise',
        'technical proficiencies', 'areas of expertise', 'key skills',
        'tools and technologies', 'technologies',
        // Arabic
        'المهارات', 'مهارات', 'المهارات التقنية', 'الكفاءات',
        'مهارات تقنية', 'القدرات',
    ];
    const stopHeaders = [
        'contact', 'contact information', 'personal information',
        'languages', 'language', 'references', 'refrences', 'hobbies', 'interests',
        'volunteer', 'volunteering', 'awards', 'honors', 'honours',
        'publications', 'per-reviewerd papers', 'per–rewiverd papers',
        'books', 'conference papers', 'conferencepapers',
        'activities', 'additional information',
        'media news', 'medianews', 'impactmatrix',
        // Arabic
        'اللغات', 'المراجع', 'الهوايات', 'معلومات شخصية', 'بيانات الاتصال',
        'معلومات الاتصال', 'الجوائز', 'الأنشطة', 'معلومات إضافية',
    ];

    const allHeaders = new Set([
        ...summaryHeaders,
        ...experienceHeaders,
        ...educationHeaders,
        ...projectsHeaders,
        ...certificationsHeaders,
        ...skillsSectionHeaders,
        ...stopHeaders,
    ]);

    lines.forEach((line) => {
        const header = normalizeSectionHeader(line);

        if (isSectionHeader(header, summaryHeaders)) {
            currentSection = 'summary';
            return;
        }
        if (isSectionHeader(header, experienceHeaders)) {
            currentSection = 'experience';
            return;
        }
        if (isSectionHeader(header, educationHeaders)) {
            currentSection = 'education';
            return;
        }
        if (isSectionHeader(header, projectsHeaders)) {
            currentSection = 'projects';
            return;
        }
        if (isSectionHeader(header, certificationsHeaders)) {
            currentSection = 'certifications';
            return;
        }

        if (isSectionHeader(header, skillsSectionHeaders)) {
            currentSection = 'skills_content';
            return;
        }

        // stop collecting if this is another section heading
        if (allHeaders.has(header)) {
            currentSection = 'none';
            return;
        }

        const normalizedLine = cleanSectionContentLine(line);
        if (normalizedLine.length <= 2) return;

        switch (currentSection) {
            case 'summary':
                if (!result.summary) {
                    result.summary = normalizedLine;
                } else if (result.summary.length < 320) {
                    result.summary = `${result.summary} ${normalizedLine}`.trim();
                }
                break;
            case 'experience': {
                if (!result.experience) result.experience = [];
                const isBullet = /^[-*\u2022]/.test(line.trim());
                if (!isBullet && result.experience.length > 0 && normalizedLine.length > 10 && !/\b(20\d{2}|19\d{2}|present|now)\b/i.test(normalizedLine)) {
                    result.experience[result.experience.length - 1] += '\n' + normalizedLine;
                } else if (result.experience.length < 10) {
                    result.experience.push(normalizedLine);
                }
                break;
            }
            case 'education':
                if (result.education.length < 8) result.education.push(normalizedLine);
                break;
            case 'projects': {
                if (!result.projects) result.projects = [];
                const trimmed = line.trim();
                const isBullet = /^[-*•·▪►]|\b\d+[\.\)]/.test(trimmed) || /^(Project|Title|مشروع)\s*\d*[:\-]/i.test(trimmed);
                const isTitleLike = trimmed.length <= 65 && !trimmed.endsWith('.') && !trimmed.endsWith(',') && !/^(Result|Engineered|Designed|Built|Developed|Performed|Consolidated|Achieved|Created|Led|Managed|Implemented)[:\s]/i.test(trimmed);

                if ((isBullet || isTitleLike || result.projects.length === 0) && result.projects.length < 15) {
                    result.projects.push(normalizedLine);
                } else if (result.projects.length > 0) {
                    // Append continuation description text to the current project
                    result.projects[result.projects.length - 1] += '\n' + normalizedLine;
                }
                break;
            }
            case 'certifications':
                if (!result.certifications) result.certifications = [];
                if (result.certifications.length < 10) {
                    const isBullet = /^[-*\u2022]/.test(line.trim());
                    const hasYear = /\b(20\d{2}|19\d{2})\b/.test(normalizedLine);
                    const isShortTitle = normalizedLine.length < 100;
                    // Only count as a distinct certification if it looks like a title or bullet, not just a continuation sentence
                    if (isBullet || hasYear || isShortTitle) {
                        result.certifications.push(normalizedLine);
                    }
                }
                break;
            case 'skills_content': {
                // Parse skills listed as bullets or comma-separated under a skills heading
                const skillTokens = normalizedLine
                    .split(/[,|•·]+|\s+[-–—]\s+/)
                    .map((token) => token.trim())
                    .filter((token) => token.length >= 2 && token.length <= 60)
                    .filter((token) => !isGarbageLine(token));
                for (const token of skillTokens) {
                    const verifiedSkill = lookupSkill(token);
                    if (verifiedSkill && !result.skills.includes(verifiedSkill) && result.skills.length < 40) {
                        result.skills.push(verifiedSkill);
                    }
                }
                break;
            }
            default:
                break;
        }
    });

    // FALLBACK 1: If no experience was captured, try to detect experience lines
    // using date patterns (common in CVs: "2022 - Present", "Jan 2023 - Dec 2024", etc.)
    if (result.experience.length === 0) {
        const datePattern = /\b(20\d{2}|19\d{2})\b.*(-|–|—|to|present)/i;
        const roleDatePattern = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4}/i;
        let capturingExperience = false;
        for (const line of lines) {
            const cleaned = cleanSectionContentLine(line);
            if (cleaned.length <= 5) continue;
            // If line contains a date range, start capturing
            if (datePattern.test(cleaned) || roleDatePattern.test(cleaned)) {
                capturingExperience = true;
                if (result.experience.length < 10) result.experience.push(cleaned);
            } else if (capturingExperience && result.experience.length < 10) {
                // Continue capturing until we hit another section header
                const header = normalizeSectionHeader(line);
                if (allHeaders.has(header) || isSectionHeader(header, [...educationHeaders, ...projectsHeaders, ...certificationsHeaders, ...skillsSectionHeaders, ...stopHeaders])) {
                    capturingExperience = false;
                } else {
                    result.experience.push(cleaned);
                }
            }
        }
    }

    // FALLBACK 2: If still no experience, use project achievements as experience proxy
    // Many project-based CVs list work achievements under "Projects" or "Selected Project Impact"
    if (result.experience.length === 0 && result.projects && result.projects.length > 0) {
        // Copy project entries as experience entries (they represent professional achievements)
        result.experience = result.projects.slice(0, 6);
    }

    // FALLBACK 3: If no summary was captured, look for the first long paragraph near the top
    if (!result.summary) {
        const firstLongParagraph = lines
            .slice(0, 25)
            .map(l => l.trim())
            .find(l => l.length > 80 && !/^[-*\u2022]/.test(l) && !isGarbageLine(l) && !allHeaders.has(normalizeSectionHeader(l)));
        if (firstLongParagraph) {
            result.summary = firstLongParagraph;
        }
    }

    result.skills = Array.from(new Set(result.skills));
    result.experience = Array.from(new Set(result.experience));
    result.education = Array.from(new Set(result.education));
    if (result.projects) result.projects = Array.from(new Set(result.projects));
    if (result.certifications) result.certifications = Array.from(new Set(result.certifications));
    if (result.summary) result.summary = result.summary.slice(0, 320);

    return result;
}

/**
 * Extract text from DOCX file (ZIP containing XML)
 */
