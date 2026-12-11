export interface DateRange { startMonthValue: number; endMonthValue: number; }
export type StudentStatus = 'none' | 'working' | 'fulltime';

export interface ExperienceReport {
  professionalYears: number;
  selfReportedYears: number;
  effectiveYears: number;
  studentStatus: StudentStatus;
  hasDateProof: boolean;
  note: string;
}

// Detect lines describing REAL jobs vs study/education
const JOB_TITLES = /(engineer|developer|manager|physicist|analyst|specialist|coordinator|director|officer|assistant|lecturer|demonstrator|technician|therapist|pharmacist|consultant|supervisor|researcher|scientist|nurse|doctor|financial|accountant|architect|designer|editor|writer|sales|marketing|hr|admin|secretary|receptionist|representative|executive|associate|مهندس|طبيب|صيدلي|ممرض|محاسب|مدير|مشرف|مختص|فني|معيد|مدرس|محاضر|أخصائي|باحث|مطور|محلل)/iu;

const STUDY_MARKERS = /(expected graduation|expected|graduation|thesis|thesis defence|diploma|degree|bachelor|master|phd|student|graduate|graduating|candidate|final year|internship|trainee|training|course|certification|license renewal|scholarship|fellowship|dean'?s list|honor'?s|gpa|cumulative|طالب|دراسات عليا|ماجستير|دكتوراه|بكالوريوس)/iu;

const BULLET_ACHIEVEMENTS = /(improved|increased|reduced|enhanced|achieved|managed|led|developed|implemented|designed|built|created|optimized|by \d+%)/iu;

function isRealJobLine(line: string): boolean {
  if (STUDY_MARKERS.test(line)) return false;
  if (JOB_TITLES.test(line)) return true;
  if (BULLET_ACHIEVEMENTS.test(line)) return true;
  return false;
}

function parseJobDateRanges(text: string): { ranges: DateRange[]; rejectedLines: string[] } {
  const PRESENT = /(present|now|current|till date|to date|الان|الآن|حالي|حاليا)/i;
  const ranges: DateRange[] = [];
  const rejectedLines: string[] = [];
  const now = new Date();
  const currentAbsolute = now.getFullYear() * 12 + now.getMonth();
  const YEAR_RE = /(19|20)\d{2}/g;

  const lines = text.split(/\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (!YEAR_RE.test(line)) {
      continue;
    }
    // reset YEAR_RE lastIndex since we just tested it
    YEAR_RE.lastIndex = 0;

    if (STUDY_MARKERS.test(line)) {
      rejectedLines.push(line);
      continue;
    }

    const years = [...line.matchAll(YEAR_RE)].map(m => parseInt(m[0]));
    const isPresent = PRESENT.test(line);

    let startMonth = 0, endMonth = 11;
    const lower = line.toLowerCase();
    const months: Record<string, number> = { jan:0, feb:1, mar:2, apr:3, may:4, jun:5, jul:6, aug:7, sep:8, oct:9, nov:10, dec:11, january:0, february:1, march:2, april:3, june:5, july:6, august:7, september:8, october:9, november:10, december:11, 'يناير':0, 'فبراير':1, 'مارس':2, 'ابريل':3, 'مايو':4, 'يونيو':5, 'يوليو':6, 'اغسطس':7, 'سبتمبر':8, 'اكتوبر':9, 'نوفمبر':10, 'ديسمبر':11 };
    let foundMonths = Object.entries(months).filter(([name]) => lower.includes(name)).map(([,v]) => v);
    if (foundMonths.length > 0) { startMonth = foundMonths[0]; if (foundMonths.length > 1) endMonth = foundMonths[foundMonths.length - 1]; }

    if (years.length >= 2) {
      const y1 = Math.min(...years), y2 = Math.max(...years);
      ranges.push({ startMonthValue: y1 * 12 + startMonth, endMonthValue: y2 * 12 + endMonth });
    } else if (years.length === 1 && isPresent) {
      const startVal = Math.min(years[0] * 12 + startMonth, currentAbsolute);
      ranges.push({ startMonthValue: startVal, endMonthValue: currentAbsolute });
    } else if (years.length === 1) {
      ranges.push({ startMonthValue: years[0] * 12, endMonthValue: years[0] * 12 + 11 });
    }
  }
  return { ranges, rejectedLines };
}

export function calculateExperienceForHumans(cvText: string, experienceSection?: string): ExperienceReport {
  const text = (cvText || '').trim();
  const expSection = (experienceSection || '').trim();

  const isStudentRegex = /(student|undergraduate|master candidate|phd candidate|phd student|graduate student|currently studying|expected graduation|دراسات عليا|طالب|مشترك في برنامج)/iu;
  
  const currentYear = new Date().getFullYear();
  const futureYearRegex = /(?:bachelor|master|bsc|ba|bs|b\.s|btech|phd|diploma|degree|بكالوريوس|ماجستير|دكتوراه)[\s\S]{0,150}\b(20[2-9][0-9])\b/iu;
  const futureMatch = text.match(futureYearRegex);
  const hasFutureEducation = futureMatch ? parseInt(futureMatch[1]) > currentYear : false;

  const isStudent = isStudentRegex.test(text) || hasFutureEducation;

  const ghostMatch = text.match(/(?:\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b|\b(\d{1,2})\b)(?:\+)?\s*(?:years?|yrs?|سنوات|سنة|سنين)\s*(?:of\s*)?(?:experience|exp|خبرة)/i);
  let selfReportedYears = 0;
  if (ghostMatch) {
    if (ghostMatch[2]) selfReportedYears = parseInt(ghostMatch[2], 10);
    else if (ghostMatch[1]) {
      const map: Record<string, number> = { one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12 };
      selfReportedYears = map[ghostMatch[1].toLowerCase()] || 0;
    }
  }

  let finalRanges: DateRange[] = [];
  let sourceNote = '';
  let hasJobDates = false;

  const sectionResult = expSection ? parseJobDateRanges(expSection) : { ranges: [] as DateRange[], rejectedLines: [] as string[] };
  if (sectionResult.ranges.length > 0) {
    finalRanges = sectionResult.ranges;
    hasJobDates = true;
    sourceNote = `Parsed ${finalRanges.length} verified job periods from Experience section`;
  } else if (text) {
    const rawResult = parseJobDateRanges(text);
    if (rawResult.ranges.length > 0) {
      finalRanges = rawResult.ranges;
      hasJobDates = true;
      sourceNote = `Fallback parsed ${finalRanges.length} periods from raw text`;
    }
  }

  let professionalYears = 0;
  if (finalRanges.length > 0) {
    finalRanges.sort((a, b) => a.startMonthValue - b.startMonthValue);
    const merged: DateRange[] = [finalRanges[0]];
    for (let i = 1; i < finalRanges.length; i++) {
      const curr = finalRanges[i];
      const last = merged[merged.length - 1];
      if (curr.startMonthValue <= last.endMonthValue + 1) {
        last.endMonthValue = Math.max(last.endMonthValue, curr.endMonthValue);
      } else {
        merged.push(curr);
      }
    }
    const totalMonths = merged.reduce((sum, r) => sum + (r.endMonthValue - r.startMonthValue + 1), 0);
    professionalYears = Math.round((totalMonths / 12) * 10) / 10;
  }

  let effectiveYears = 0;
  let finalNote = sourceNote;
  let studentStatus: StudentStatus = 'none';

  if (hasJobDates && !isStudent) {
    effectiveYears = professionalYears;
    studentStatus = 'none';
    finalNote += '; Case-1: Normal Professional';
  } else if (hasJobDates && isStudent) {
    effectiveYears = professionalYears;
    studentStatus = 'working';
    finalNote += '; Case-4/5: Working Student (has verified jobs despite degree)';
  } else if (!hasJobDates && selfReportedYears > 0) {
    effectiveYears = Math.min(selfReportedYears, 1);
    finalNote = `Case-2: Ghost Experience - claims ${selfReportedYears}yr, capped to 1yr (no verified employment)`;
    studentStatus = isStudent ? 'fulltime' : 'none';
  } else if (!hasJobDates && isStudent) {
    effectiveYears = 0;
    studentStatus = 'fulltime';
    finalNote = 'Case-3/6: Full-time student with no verified employment';
  } else if (!hasJobDates && !isStudent && selfReportedYears === 0) {
    effectiveYears = 0;
    finalNote = 'Case-7: No verified dates or claims';
  }

  return {
    professionalYears,
    selfReportedYears,
    effectiveYears,
    studentStatus,
    hasDateProof: hasJobDates,
    note: finalNote.replace(/^; /, ''),
  };
}

export function calculateYearsOfExperience(cvText: string, experienceSection?: string): number {
  return calculateExperienceForHumans(cvText, experienceSection).effectiveYears;
}

export function calculateExperienceDetails(cvText: string, sections?: { experience?: string }): ExperienceReport {
  return calculateExperienceForHumans(cvText, sections?.experience);
}
