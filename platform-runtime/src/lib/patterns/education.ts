/**
 * Advanced Education Extraction Patterns
 * 10+ regex patterns for extracting education info from tech CVs
 * Supports: degrees, universities, GPAs, graduation dates
 */

export interface EducationExtractionResult {
  degrees: string[];
  institutions: string[];
  graduation_dates: string[];
  gpas: string[];
  patterns_matched: number;
  confidence: number;
  sources: string[];
}

export const EDUCATION_PATTERNS: RegExp[] = [
  // 1. Degree patterns: "Bachelor of Science in Computer Science"
  /(bachelor|master|phd|doctorate|diploma|certificate|associate|bachelor's|master's)\s+(?:of\s+|in\s+|degree\s+in\s+)?([a-zA-Z\s]+?)(?=\n|\r|,|;|\(|$|\s*-\s*)/gi,

  // 1b. Arabic degree patterns: "بكالوريوس في علوم الحاسب", "ماجستير هندسة البرمجيات"
  /(بكالوريوس|ماجستير|دكتوراه|دبلوم|ليسانس|شهادة)\s+(?:في\s+)?([a-zA-Z\u0600-\u06FF\s]+?)(?=\n|\r|,|;|\(|$|\s*-\s*)/gi,
  
  // 2. Abbreviated degrees: "BSc Computer Science"
  /\b(bsc|bs|m\.?s\.?|ph\.?d\.?|b\.?a\.?|m\.?a\.?|b\.?tech|m\.?tech|b\.?e\.?|m\.?e\.?)\s+(?:in\s+)?([a-zA-Z\s]+?)(?=\n|\r|,|;|\(|$|\s*-\s*)/gi,
  
  // 3. University patterns: "University of Cairo"
  /(university|institute|college|school|academy|faculty)\s+of\s+([a-zA-Z\s]+?)(?=\n|\r|,|;|\(|$)/gi,

  // 3b. Arabic university patterns: "جامعة القاهرة", "كلية الحاسبات"
  /(جامعة|كلية|معهد|أكاديمية)\s+([a-zA-Z\u0600-\u06FF\s]+?)(?=\n|\r|,|;|\(|$)/gi,
  
  // 4. Named institutions: "Cairo University"
  /([A-Z][a-zA-Z\s]+?)\s+(?:University|Institute|College|School|Academy|Faculty)/gi,
  
  // 5. Graduated pattern: "Graduated from University"
  /(?:graduated|graduation)\s+(?:from|at)\s+([A-Z][a-zA-Z\s]+?)(?=\n|\r|,|;|\(|$)/gi,
  
  // 6. Class of pattern: "Class of 2020"
  /class\s+of\s+(\d{4})/gi,
  
  // 7. Expected graduation: "Expected June 2027" or "Expected graduation: June 2027"
  /expected(?:\s+graduation)?\s*:?\s*([a-zA-Z]+\s+\d{4}|\d{4})/gi,
  
  // 8. GPA pattern: "GPA: 3.2/4.0"
  /gpa\s*:?\s*(\d+\.?\d*)\s*(?:\/|out\s+of\s+)?(\d+\.?\d*)?/gi,
  
  // 9. Major pattern: "Major: Computer Science"
  /major\s*:?\s*([a-zA-Z\s]+?)(?=\n|\r|,|;|\(|$)/gi,
  
  // 10. Concentration pattern: "Concentration in Data Science"
  /concentration\s+(?:in|:)\s+([a-zA-Z\s]+?)(?=\n|\r|,|;|\(|$)/gi,
];

function cleanText(text: string): string {
  return text.trim().replace(/\s+/g, ' ').replace(/[,.;]+$/, '');
}

export function extractEducation(text: string): EducationExtractionResult {
  const degrees: Set<string> = new Set();
  const institutions: Set<string> = new Set();
  const graduationDates: Set<string> = new Set();
  const gpas: Set<string> = new Set();
  let patterns_matched = 0;
  const sources: string[] = [];
  
  for (const pattern of EDUCATION_PATTERNS) {
    const regex = new RegExp(pattern.source, pattern.flags);
    let match;
    
    while ((match = regex.exec(text)) !== null) {
      patterns_matched++;
      
      // GPA pattern (8)
      if (match[0] && /gpa/i.test(match[0])) {
        const gpa = match[1];
        const max = match[2] || '4.0';
        gpas.add(`${gpa}/${max}`);
        sources.push(`GPA: "${match[0]}" → "${gpa}/${max}"`);
      }
      // Class of pattern (6)
      else if (match[0] && /class\s+of/i.test(match[0])) {
        const year = match[1];
        graduationDates.add(year);
        sources.push(`Graduation: "${match[0]}" → "${year}"`);
      }
      // Expected graduation (7)
      else if (match[0] && /expected/i.test(match[0])) {
        const date = cleanText(match[1]);
        graduationDates.add(date);
        sources.push(`Expected: "${match[0]}" → "${date}"`);
      }
      // Degree patterns (1 & 2)
      else if (match[1] && match[2] && /^(bachelor|master|phd|doctorate|diploma|certificate|associate|bsc|bs|m\.?s|ph\.?d|b\.?a|m\.?a|b\.?tech|m\.?tech|b\.?e|m\.?e)/i.test(match[1])) {
        const degree = cleanText(match[1]);
        const field = cleanText(match[2]).replace(/\s+(?:from|at)\s+.*$/i, '').trim();
        degrees.add(`${degree} in ${field}`);
        sources.push(`Degree: "${match[0]}" → "${degree} in ${field}"`);
      }
      // Institution patterns (3 & 4 & 5)
      else if (match[0] && /(?:university|institute|college|school|academy|faculty)/i.test(match[0])) {
        const institution = cleanText(match[0]);
        if (institution.length > 2) {
          institutions.add(institution);
          sources.push(`Institution: "${match[0]}" → "${institution}"`);
        }
      }
      // Degree patterns (1 & 2)
      else if (match[1] && match[2]) {
        const degree = cleanText(match[1]);
        const field = cleanText(match[2]);
        degrees.add(`${degree} in ${field}`);
        sources.push(`Degree: "${match[0]}" → "${degree} in ${field}"`);
      }
      // Fallback single capture
      else if (match[1]) {
        const entity = cleanText(match[1]);
        if (/(?:bachelor|master|phd|doctorate|bsc|bs|ms)/i.test(entity)) {
          degrees.add(entity);
          sources.push(`Degree: "${match[0]}" → "${entity}"`);
        } else if (entity.length > 2) {
          institutions.add(entity);
          sources.push(`Institution: "${match[0]}" → "${entity}"`);
        }
      }
    }
  }
  
  const confidence = Math.min(patterns_matched / 3, 1.0);
  
  return {
    degrees: Array.from(degrees),
    institutions: Array.from(institutions),
    graduation_dates: Array.from(graduationDates),
    gpas: Array.from(gpas),
    patterns_matched,
    confidence,
    sources
  };
}
