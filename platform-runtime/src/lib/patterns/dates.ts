/**
 * Advanced Date Extraction Patterns
 * 12+ regex patterns for extracting dates from tech CVs
 * Supports: month/year, ISO, MM/YYYY, date ranges
 */

export interface DateExtractionResult {
  dates: string[];
  date_ranges: Array<{ start: string; end: string }>;
  patterns_matched: number;
  confidence: number;
  sources: string[];
}

export const DATE_PATTERNS: RegExp[] = [
  // 1. Full month names with year: "August 2020"
  /(\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4})/gi,
  
  // 2. Abbreviated months with year: "Aug 2020"
  /(\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\s+\d{4})/gi,
  
  // 3. ISO format: "2020-08"
  /(\d{4}-\d{2})/g,
  
  // 4. MM/YYYY format: "08/2020"
  /(\d{1,2}\/\d{4})/g,
  
  // 5. MM/DD/YYYY format: "08/15/2020"
  /(\d{1,2}\/\d{1,2}\/\d{4})/g,
  
  // 6. Date ranges with Present: "Aug 2020 - Present"
  /(\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4})\s*[-–—]\s*(present|current|now)/gi,
  
  // 7. ISO date ranges: "2020-08 - Present"
  /(\d{4}-\d{2})\s*[-–—]\s*(present|current|now)/gi,
  
  // 8. Since pattern: "Since 2020"
  /since\s+(\d{4})/gi,
  
  // 9. From pattern: "From 2020"
  /from\s+(\d{4})/gi,
  
  // 10. Year range: "2020-2023"
  /(\d{4})\s*[-–—]\s*(\d{4})/g,
  
  // 11. Full date range: "August 2020 - January 2023"
  /(\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4})\s*[-–—]\s*(\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4})/gi,
  
  // 12. Abbreviated month range: "Aug 2020 - Jan 2023"
  /(\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\s+\d{4})\s*[-–—]\s*(\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\s+\d{4})/gi,
];

const MONTH_NAMES: { [key: string]: number } = {
  'jan': 0, 'feb': 1, 'mar': 2, 'apr': 3, 'may': 4, 'jun': 5,
  'jul': 6, 'aug': 7, 'sep': 8, 'oct': 9, 'nov': 10, 'dec': 11,
  'january': 0, 'february': 1, 'march': 2, 'april': 3, 'may': 4, 'june': 5,
  'july': 6, 'august': 7, 'september': 8, 'october': 9, 'november': 10, 'december': 11
};

export function parseDate(dateStr: string): Date | null {
  if (!dateStr) return null;
  const lower = dateStr.toLowerCase().trim();
  
  // Try "Month Year" format
  const match1 = lower.match(/(\w+)\s+(\d{4})/);
  if (match1 && match1[1]) {
    const monthKey = match1[1].substring(0, 3).toLowerCase();
    if (MONTH_NAMES[monthKey] !== undefined) {
      return new Date(parseInt(match1[2]), MONTH_NAMES[monthKey], 1);
    }
  }
  
  // Try "YYYY-MM" format
  const match2 = lower.match(/(\d{4})-(\d{1,2})/);
  if (match2) {
    return new Date(parseInt(match2[1]), parseInt(match2[2]) - 1, 1);
  }
  
  // Try "MM/YYYY" format
  const match3 = lower.match(/(\d{1,2})\/(\d{4})/);
  if (match3) {
    return new Date(parseInt(match3[2]), parseInt(match3[1]) - 1, 1);
  }
  
  // Try "YYYY" format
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

export function extractDates(text: string): DateExtractionResult {
  const dates: Set<string> = new Set();
  const dateRanges: Array<{ start: string; end: string }> = [];
  let patterns_matched = 0;
  const sources: string[] = [];
  
  for (const pattern of DATE_PATTERNS) {
    const regex = new RegExp(pattern.source, pattern.flags);
    let match;
    
    while ((match = regex.exec(text)) !== null) {
      const dateStr = match[1] || match[0];
      
      if (dateStr && dateStr.length >= 4) {
        dates.add(dateStr.trim());
        patterns_matched++;
        sources.push(`Pattern matched: "${match[0]}"`);
        
        // Add full match text if it contains range or special keyword
        if (match[0] && match[0] !== dateStr) {
          dates.add(match[0].trim());
        }

        // Check for date ranges
        if (match.length >= 3 && match[2]) {
          dates.add(match[2].trim());
          dateRanges.push({
            start: match[1].trim(),
            end: match[2].trim()
          });
        }
      }
    }
  }
  
  const confidence = Math.min(patterns_matched / 3, 1.0);
  
  return {
    dates: Array.from(dates),
    date_ranges: dateRanges,
    patterns_matched,
    confidence,
    sources
  };
}
