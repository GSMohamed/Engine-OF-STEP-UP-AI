export interface DateRange {
    startMonthValue: number; // Absolute months e.g. Year * 12 + Month
    endMonthValue: number;
}

const PRESENT_KEYWORDS = /(^|\s|-|–)(present|now|current|till date|to date|الان|الأن|الآن|اليوم|حالي|حاليًا|حاليا|حتي الان|حتى الآن|حتى الان)(?:\s|$|[.,])/i;
// Match numbers between 1970 and 2099
const YEAR_REGEX = /(?:^|[^\d])(19[7-9]\d|20[0-9]\d)(?=[^\d]|$)/g;

// Common month mapping to number (0-11)
const MONTHS: Record<string, number> = {
    jan: 0, january: 0, 'يناير': 0, 'جانفي': 0,
    feb: 1, february: 1, 'فبراير': 1, 'فيفري': 1,
    mar: 2, march: 2, 'مارس': 2,
    apr: 3, april: 3, 'ابريل': 3, 'أبريل': 3, 'افريل': 3,
    may: 4, 'مايو': 4, 'ماي': 4,
    jun: 5, june: 5, 'يونيو': 5, 'جوان': 5,
    jul: 6, july: 6, 'يوليو': 6, 'جويلية': 6,
    aug: 7, august: 7, 'اغسطس': 7, 'أغسطس': 7, 'اوت': 7,
    sep: 8, september: 8, 'سبتمبر': 8, 'شتمبر': 8,
    oct: 9, october: 9, 'اكتوبر': 9, 'أكتوبر': 9,
    nov: 10, november: 10, 'نوفمبر': 10, 'نونبر': 10,
    dec: 11, december: 11, 'ديسمبر': 11, 'دجنبر': 11
};

/**
 * Very fast, pure math parser that looks for dates in a text block, 
 * builds ranges, merges overlaps, and calculates true years of experience.
 */
export function calculateYearsOfExperience(text: string): number {
    if (!text || text.trim().length === 0) return 0;

    // 1. Initial fallback: Check for explicit statements like "5+ years of experience"
    const explicitMentionRe = /(?:\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b|\b(\d{1,2})\b)(?:\+)?\s*(?:years?|yrs?|سنوات|سنة|سنين)\s*(?:of\s*)?(?:experience|exp|خبرة)/i;
    const explicitMatch = text.match(explicitMentionRe);

    let explicitYears = 0;
    if (explicitMatch) {
        const wordMatch = explicitMatch[1];
        const numMatch = explicitMatch[2];
        if (numMatch) explicitYears = parseInt(numMatch, 10);
        else if (wordMatch) {
            const wordMap: Record<string, number> = { 'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10, 'eleven': 11, 'twelve': 12 };
            explicitYears = wordMap[wordMatch.toLowerCase()] || 0;
        }
    }

    const ranges: DateRange[] = [];
    const currentDate = new Date();
    const currentAbsoluteMonth = currentDate.getFullYear() * 12 + currentDate.getMonth();

    // Remove education-related sections to avoid counting degrees as experience
    const EDUCATION_KEYWORDS = /\b(?:university|college|school|bachelor|master|phd|doctorate|degree|diploma|certification|education|educational|الجامعة|كلية|بكالوريوس|ماجستير|دكتوراه|دبلوم|شهادة)\b/i;
    const lines = text.split(/\r?\n/).filter(line => !EDUCATION_KEYWORDS.test(line));
    const filteredText = lines.join('\n');

    // 2. High-Confidence Pattern Matching
    // Pattern: MM/YYYY to MM/YYYY or MM/YYYY to Present
    // Includes 2-digit years (e.g. 05/22 - 08/23)
    const exactRangeRegex = /\b(?:(0?[1-9]|1[0-2]|[A-Za-z]{3,9})\s*[\/\.-]?\s*)?((?:19|20)\d{2}|\d{2})\s*(?:to|-|–|until|till|—|إلى|الي|حتى|حتي)\s*(present|now|current|till date|اليوم|الآن|الان|الأن|حالي|حتى الآن|حتي الان|(?:\b(0?[1-9]|1[0-2]|[A-Za-z]{3,9})\s*[\/\.-]?\s*)?((?:19|20)\d{2}|\d{2})\b)/gi;
    
    let match;
    while ((match = exactRangeRegex.exec(filteredText)) !== null) {
        const startMonthRaw = match[1];
        const startYearRaw = match[2];
        const endRaw = match[3];
        const endMonthRaw = match[4];
        const endYearRaw = match[5];

        const parseYear = (y: string) => {
            const yr = parseInt(y, 10);
            if (yr < 100) return yr + 2000; // Assume 2000s for 2-digit years
            return yr;
        };
        const parseMonth = (m: string | undefined, defaultVal: number) => {
            if (!m) return defaultVal;
            if (/^\d+$/.test(m)) return Math.max(0, Math.min(11, parseInt(m, 10) - 1));
            const l = m.toLowerCase().substring(0, 3);
            return MONTHS[l] !== undefined ? MONTHS[l] : defaultVal;
        };

        const startY = parseYear(startYearRaw);
        const startM = parseMonth(startMonthRaw, 0); // Default to Jan

        let endY, endM;
        if (PRESENT_KEYWORDS.test(endRaw)) {
            endY = currentDate.getFullYear();
            endM = currentDate.getMonth();
        } else {
            endY = parseYear(endYearRaw);
            endM = parseMonth(endMonthRaw, 11); // Default to Dec
        }

        // Sanity check
        if (startY >= 1970 && startY <= currentDate.getFullYear() && endY >= startY && endY <= currentDate.getFullYear() + 1) {
            ranges.push({
                startMonthValue: startY * 12 + startM,
                endMonthValue: Math.min(endY * 12 + endM, currentAbsoluteMonth)
            });
        }
    }

    // 3. Fallback to basic heuristics if exact ranges failed
    if (ranges.length === 0) {
        for (const line of lines) {
            const years = [...line.matchAll(YEAR_REGEX)].map(m => parseInt(m[1], 10));
            const isPresent = PRESENT_KEYWORDS.test(line);

            if (years.length === 0) continue;

            const lowerLine = line.toLowerCase();
            let foundMonths = [];
            for (const [monthName, val] of Object.entries(MONTHS)) {
                if (lowerLine.includes(monthName)) {
                    foundMonths.push({ val, index: lowerLine.indexOf(monthName) });
                }
            }
            foundMonths.sort((a, b) => a.index - b.index);

            let startMonth = 0, endMonth = 11;
            if (years.length >= 2) {
                const y1 = Math.min(years[0], years[1]);
                const y2 = Math.max(years[0], years[1]);
                if (foundMonths.length >= 2) {
                    startMonth = foundMonths[0].val;
                    endMonth = foundMonths[foundMonths.length - 1].val;
                }
                ranges.push({ startMonthValue: y1 * 12 + startMonth, endMonthValue: y2 * 12 + endMonth });
            } else if (years.length === 1 && isPresent) {
                if (foundMonths.length >= 1) startMonth = foundMonths[0].val;
                ranges.push({
                    startMonthValue: Math.min(years[0] * 12 + startMonth, currentAbsoluteMonth),
                    endMonthValue: currentAbsoluteMonth
                });
            } else if (years.length === 1) {
                ranges.push({ startMonthValue: years[0] * 12 + 0, endMonthValue: years[0] * 12 + 11 });
            }
        }
    }

    if (ranges.length === 0) return explicitYears;

    // Merge overlapping ranges
    ranges.sort((a, b) => a.startMonthValue - b.startMonthValue);
    const mergedRanges: DateRange[] = [ranges[0]];

    for (let i = 1; i < ranges.length; i++) {
        const current = ranges[i];
        const lastMerged = mergedRanges[mergedRanges.length - 1];
        if (current.startMonthValue <= lastMerged.endMonthValue + 1) {
            lastMerged.endMonthValue = Math.max(lastMerged.endMonthValue, current.endMonthValue);
        } else {
            mergedRanges.push(current);
        }
    }

    let totalMonths = 0;
    for (const r of mergedRanges) {
        totalMonths += (r.endMonthValue - r.startMonthValue) + 1;
    }

    const calculatedYears = Math.round((totalMonths / 12) * 10) / 10;
    if (calculatedYears > 50) return Math.max(40, explicitYears);
    return Math.max(calculatedYears, explicitYears);
}
