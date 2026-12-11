/**
 * Advanced Experience Extraction Patterns
 * 19+ regex patterns for extracting years of experience from tech & non-tech CVs
 * Supports: direct, action-based, date ranges, tech-specific patterns, trainee/intern weighting
 */

export interface ExperienceExtractionResult {
  years: number;
  patterns_matched: number;
  confidence: number;
  sources: string[];
  is_trainee: boolean;
  is_internship: boolean;
  weighted_years: number;
}

export const EXPERIENCE_PATTERNS: RegExp[] = [
  // 1. Direct patterns: "5 years experience", "3+ years of professional experience"
  /(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)\s*(?:of\s*)?(?:professional|industry|software|tech|clinical|academic)?\s*experience/gi,
  
  // 2. Direct standalone: "3+ years", "5+ yrs"
  /(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)\b/gi,
  
  // 2b. Arabic direct experience: "خبرة أكثر من 4 سنوات", "بخبرة 5 سنوات"
  /(?:خبرة\s*(?:أكثر\s+من\s*)?|بخبرة\s*(?:أكثر\s+من\s*)?)(\d+(?:\.\d+)?)\+?\s*(?:سنوات|سنة|عام|أعوام)/gi,
  
  // 2c. Arabic standalone years: "4 سنوات من الخبرة"
  /(\d+(?:\.\d+)?)\+?\s*(?:سنوات|سنة|عام|أعوام)\s*(?:من\s+)?(?:الخبرة|خبرة)?/gi,

  // 2d. Pure Year-to-Year Range (English & Arabic): "2020 - 2024", "2018 - Present", "2020 - حالياً"
  /(\b(?:19|20)\d{2})\s*[-–—toإلىحتى]\s*(present|current|now|حالياً|الآن|\b(?:19|20)\d{2})/gi,
  
  // 3. Action-based: "Developing for 5 years", "Building web applications for 5 years"
  /(?:developing|coding|programming|building|working|teaching)(?:\s+[a-z]{1,20}){0,3}\s+(?:for\s+)?(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)/gi,
  
  // 4. Since pattern: "Since 2020"
  /since\s+(\d{4})/gi,
  
  // 5. From date: "From 2020 to present"
  /from\s+(\d{4})\s*(?:to\s*present|to\s*now)/gi,
  
  // 6. Domain-specific: "5+ years in software development"
  /(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)\s*(?:in|with)\s*(?:software|web|mobile|data|cloud|devops|frontend|backend|physics|oncology)\s*(?:development|engineering|research)?/gi,
  
  // 7. Date ranges (Full months): "August 2020 - Present" or "August 2019 - June 2023"
  /(\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4})\s*[-–—]\s*(present|current|now|\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4})/gi,
  
  // 8. Date ranges (Abbreviated months): "Aug 2020 - Present" or "Aug 2019 - Jun 2023"
  /(\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\s+\d{4})\s*[-–—]\s*(present|current|now|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\s+\d{4})/gi,
  
  // 9. ISO dates: "2020-08 - Present" or "2020-08 - 2023-06"
  /(\d{4}-\d{1,2})\s*[-–—]\s*(present|current|now|\d{4}-\d{1,2})/gi,
  
  // 10. MM/YYYY dates: "08/2020 - Present" or "08/2020 - 06/2023"
  /(\d{1,2}\/\d{4})\s*[-–—]\s*(present|current|now|\d{1,2}\/\d{4})/gi,
  
  // 11. Abbreviation: "5+ yrs"
  /(\d+(?:\.\d+)?)\+?\s*yrs?\b/gi,
  
  // 12. Estimated: "over 5 years"
  /over\s+(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)/gi,
  
  // 13. Tech action: "5+ years building software"
  /(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)\s*(?:building|developing|creating|designing)\s*(?:software|applications|systems|products)/gi,
  
  // 14. Role-specific: "3+ years as Senior Developer"
  /(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)\s*as\s*(?:senior|junior|lead|principal|staff|assistant|demonstrator|specialist)\s*(?:developer|engineer|architect|manager|lecturer|physicist)?/gi,
  
  // 15. Tech-specific: "5+ years experience with React"
  /(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)\s*(?:experience\s*)?(?:with|in|using)\s*(?:react|angular|vue|node|python|java|go|rust|typescript|javascript|sql|power\s*bi)/gi,
  
  // 16. Background: "5+ years professional background"
  /(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)\s*(?:professional\s*)?background/gi,
  
  // 17. In the field: "5+ years in the field"
  /(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)\s*(?:in\s*the\s*field)/gi,
  
  // 18. Trainee/Internship: "Trainee for 1 year" or "Internship 6 months"
  /(?:trainee|intern(?:ship)?)\s*(?:for\s*)?(\d+(?:\.\d+)?)\+?\s*(years?|yrs?|months?)/gi,
  
  // 19. Months: "6 months experience"
  /(\d+(?:\.\d+)?)\+?\s*months?\s*(?:of\s*)?experience/gi,

  // 20. Worked on projects: "Worked on projects for 3 years"
  /(?:worked\s+on\s+projects\s+for|on\s+projects\s+for)\s+(\d+(?:\.\d+)?)\s*(?:years?|yrs?)/gi,

  // 21. Multiple roles: "5+ years in various roles"
  /(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)\s*(?:in|across)\s+various\s+(?:roles|positions|capacities)/gi,

  // 22. Coding/Programming: "Programming for 4 years"
  /(?:programming|coding|developing)\s+(?:for\s*)?(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)/gi,
];

const MONTH_NAMES: { [key: string]: number } = {
  'jan': 0, 'feb': 1, 'mar': 2, 'apr': 3, 'may': 4, 'jun': 5,
  'jul': 6, 'aug': 7, 'sep': 8, 'oct': 9, 'nov': 10, 'dec': 11,
  'january': 0, 'february': 1, 'march': 2, 'april': 3, 'june': 5,
  'july': 6, 'august': 7, 'september': 8, 'october': 9, 'november': 10, 'december': 11
};

export function parseDate(dateStr: string): Date | null {
  if (!dateStr) return null;
  const lower = dateStr.toLowerCase().trim();

  // Arabic and English present keywords
  if (lower === 'حالياً' || lower === 'الآن' || lower === 'الحالي' || lower === 'present' || lower === 'current' || lower === 'now') {
    return new Date();
  }
  
  // Try "Month Year" format: "August 2020" or "Aug 2020"
  const match1 = lower.match(/([a-z]+)\s+(\d{4})/i);
  if (match1 && match1[1]) {
    const monthKey = match1[1].substring(0, 3).toLowerCase();
    if (MONTH_NAMES[monthKey] !== undefined) {
      return new Date(parseInt(match1[2]), MONTH_NAMES[monthKey], 1);
    }
  }
  
  // Try "YYYY-MM" format: "2020-08"
  const match2 = lower.match(/(\d{4})-(\d{1,2})/);
  if (match2) {
    return new Date(parseInt(match2[1]), parseInt(match2[2]) - 1, 1);
  }
  
  // Try "MM/YYYY" format: "08/2020"
  const match3 = lower.match(/(\d{1,2})\/(\d{4})/);
  if (match3) {
    return new Date(parseInt(match3[2]), parseInt(match3[1]) - 1, 1);
  }
  
  // Try "YYYY" format: "2020"
  const match4 = lower.match(/^\d{4}$/);
  if (match4) {
    return new Date(parseInt(match4[0]), 0, 1);
  }
  
  return null;
}

export function calculateMonthsBetween(start: Date, end: Date): number {
  const months = (end.getFullYear() - start.getFullYear()) * 12 + 
                 (end.getMonth() - start.getMonth());
  return Math.max(0, months);
}

export function checkTraineeOrIntern(text: string): { is_trainee: boolean; is_internship: boolean } {
  const lowerText = text.toLowerCase();
  return {
    is_trainee: /\btrainee\b|\btraining\b/i.test(lowerText) || /متدرب|تدريب/i.test(lowerText),
    is_internship: /\bintern(?:ship)?\b/i.test(lowerText) || /تدريب صيفي/i.test(lowerText)
  };
}

export function extractExperience(text: string): ExperienceExtractionResult {
  let maxYears = 0;
  let patterns_matched = 0;
  const sources: string[] = [];
  
  const { is_trainee, is_internship } = checkTraineeOrIntern(text);
  
  for (const pattern of EXPERIENCE_PATTERNS) {
    const regex = new RegExp(pattern.source, pattern.flags);
    let match: RegExpExecArray | null;
    
    while ((match = regex.exec(text)) !== null) {
      const src = pattern.source;
      const isDateRange = src.includes('january|february') || 
                          src.includes('jan|feb|mar') ||
                          src.includes('\\d{4}-\\d{1,2}') ||
                          src.includes('\\d{1,2}\\/\\d{4}') ||
                          src.includes('(?:19|20)');

      let calculatedYears = 0;
      let sourceDescription = match[0];

      if (isDateRange) {
        // Date range patterns: match[1] is start date, match[2] is end date
        const startStr = match[1];
        const endStr = match[2] || 'present';
        
        const startDate = parseDate(startStr);
        const isPresent = endStr.toLowerCase().includes('present') || 
                          endStr.toLowerCase().includes('current') || 
                          endStr.toLowerCase().includes('now') ||
                          endStr.includes('حالياً') ||
                          endStr.includes('الآن');
        const endDate = isPresent ? new Date() : parseDate(endStr);
        
        if (startDate && endDate) {
          const months = calculateMonthsBetween(startDate, endDate);
          calculatedYears = months / 12;
          sourceDescription = `${match[0]} → ${months} months → ${calculatedYears.toFixed(1)} years`;
        }
      } else {
        const rawValue = parseFloat(match[1]);
        if (isNaN(rawValue)) continue;
        
        calculatedYears = rawValue;

        // Handle "Since YYYY" pattern
        if (src.includes('since') || src.includes('from')) {
          const currentYear = new Date().getFullYear();
          calculatedYears = currentYear - rawValue;
          sourceDescription = `${match[0]} → Calculated: ${calculatedYears} years`;
        }
        // Handle Trainee/Intern pattern: "Trainee for 1 year" or "Internship 6 months"
        else if (src.includes('trainee|intern')) {
          const unit = (match[2] || '').toLowerCase();
          if (unit.startsWith('month')) {
            calculatedYears = (rawValue / 12) * 0.75;
          } else {
            calculatedYears = rawValue * 0.75;
          }
          sourceDescription = `${match[0]} → Trainee weighted: ${calculatedYears.toFixed(2)} years`;
        }
        // Handle months pattern: "6 months experience"
        else if (src.includes('months')) {
          calculatedYears = rawValue / 12;
          sourceDescription = `${match[0]} → ${calculatedYears.toFixed(1)} years`;
        }
      }

      if (calculatedYears > 0 && calculatedYears < 50) {
        if (calculatedYears > maxYears) {
          maxYears = calculatedYears;
        }
        patterns_matched++;
        sources.push(sourceDescription);
      }
    }
  }
  
  // Fallback date-range scan across the entire text if maxYears is still 0
  let weightedYears = maxYears;
  if (maxYears === 0) {
    const fullDateRangeRegex = /(\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4})\s*[-–—]\s*(present|current|now|(?:\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4}))/gi;
    let dateMatch: RegExpExecArray | null;
    let totalMonths = 0;
    
    while ((dateMatch = fullDateRangeRegex.exec(text)) !== null) {
      const startDate = parseDate(dateMatch[1]);
      const endStr = dateMatch[2] || 'present';
      const endDate = (endStr.toLowerCase().includes('present') || 
                      endStr.toLowerCase().includes('current') || 
                      endStr.toLowerCase().includes('now'))
                      ? new Date()
                      : parseDate(endStr);
      
      if (startDate && endDate) {
        const m = calculateMonthsBetween(startDate, endDate);
        if (m > totalMonths) totalMonths = m;
        patterns_matched++;
        sources.push(`${dateMatch[0]} → ${m} months`);
      }
    }
    
    if (totalMonths > 0) {
      const rawYrs = totalMonths / 12;
      maxYears = rawYrs;
      weightedYears = (is_trainee || is_internship) ? rawYrs * 0.75 : rawYrs;
    }
  } else if (is_trainee || is_internship) {
    weightedYears = maxYears * 0.75;
  }
  
  const confidence = Math.min(patterns_matched / 3, 1.0);
  
  return {
    years: Math.round(maxYears * 10) / 10,
    patterns_matched,
    confidence,
    sources,
    is_trainee,
    is_internship,
    weighted_years: Math.round(weightedYears * 10) / 10
  };
}
