"use strict";
var __spreadArray = (this && this.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.calculateYearsOfExperience = calculateYearsOfExperience;
var PRESENT_KEYWORDS = /(^|\s|-|–)(present|now|current|till date|to date|الان|الأن|الآن|اليوم|حالي|حاليًا|حاليا|حتي الان|حتى الآن|حتى الان)(?:\s|$|[.,])/i;
// Match numbers between 1970 and 2099
var YEAR_REGEX = /(?:^|[^\d])(19[7-9]\d|20[0-9]\d)(?=[^\d]|$)/g;
// Common month mapping to number (0-11)
var MONTHS = {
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
function calculateYearsOfExperience(text) {
    if (!text || text.trim().length === 0)
        return 0;
    // 1. Initial fallback: Check for explicit statements like "5+ years of experience", "2+ years", "Two years"
    var explicitMentionRe = /(?:\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b|\b(\d{1,2})\b)(?:\+)?\s*(?:years?|yrs?|سنوات|سنة|سنين)\s*(?:of\s*)?(?:experience|exp|خبرة)/i;
    var explicitMatch = text.match(explicitMentionRe);
    var explicitYears = 0;
    if (explicitMatch) {
        var wordMatch = explicitMatch[1];
        var numMatch = explicitMatch[2];
        if (numMatch) {
            explicitYears = parseInt(numMatch, 10);
        }
        else if (wordMatch) {
            var wordMap = { 'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10, 'eleven': 11, 'twelve': 12 };
            explicitYears = wordMap[wordMatch.toLowerCase()] || 0;
        }
    }
    var ranges = [];
    var lines = text.split(/\r?\n/);
    var currentDate = new Date();
    var currentAbsoluteMonth = currentDate.getFullYear() * 12 + currentDate.getMonth();
    for (var _i = 0, lines_1 = lines; _i < lines_1.length; _i++) {
        var line = lines_1[_i];
        // Quickly scan line for years
        var years = __spreadArray([], line.matchAll(YEAR_REGEX), true).map(function (m) { return parseInt(m[0], 10); });
        var isPresent = PRESENT_KEYWORDS.test(line);
        if (years.length === 0)
            continue;
        // Try extracting specific months if available
        var startMonth = 0; // Default to Jan
        var endMonth = 11; // Default to Dec if no specific end month given
        // Simple heuristic: search the line for month words near the years
        var lowerLine = line.toLowerCase();
        var foundMonths = [];
        for (var _a = 0, _b = Object.entries(MONTHS); _a < _b.length; _a++) {
            var _c = _b[_a], monthName = _c[0], val = _c[1];
            if (lowerLine.includes(monthName)) {
                foundMonths.push({ name: monthName, val: val, index: lowerLine.indexOf(monthName) });
            }
        }
        // Sort found months exactly by appearance order
        foundMonths.sort(function (a, b) { return a.index - b.index; });
        if (years.length >= 2) {
            // e.g. "2018 - 2021"
            var y1 = Math.min(years[0], years[1]);
            var y2 = Math.max(years[0], years[1]);
            if (foundMonths.length >= 2) {
                startMonth = foundMonths[0].val;
                endMonth = foundMonths[foundMonths.length - 1].val;
            }
            else if (foundMonths.length === 1) {
                startMonth = foundMonths[0].val;
                endMonth = startMonth; // Approximation if only one month exists
            }
            ranges.push({
                startMonthValue: y1 * 12 + startMonth,
                endMonthValue: y2 * 12 + endMonth
            });
        }
        else if (years.length === 1 && isPresent) {
            // e.g. "Jan 2020 - Present"
            var y1 = years[0];
            if (foundMonths.length >= 1) {
                startMonth = foundMonths[0].val;
            }
            // Cannot start in the future relative to current date 
            var startVal = Math.min(y1 * 12 + startMonth, currentAbsoluteMonth);
            ranges.push({
                startMonthValue: startVal,
                endMonthValue: currentAbsoluteMonth
            });
        }
        else if (years.length === 1) {
            // e.g. just "2019" found on a line describing a 1-year role or project
            var y1 = years[0];
            ranges.push({
                startMonthValue: y1 * 12 + 0, // Jan
                endMonthValue: y1 * 12 + 11 // Dec
            });
        }
    }
    if (ranges.length === 0)
        return 0;
    // ─────────────────────────────────────────────────────────────────
    // Merge overlapping ranges to prevent double counting
    // e.g. Job A: Jan 2020 -> Dec 2022 | Job B: Jun 2021 -> Present
    // Total should just be Jan 2020 -> Present.
    // ─────────────────────────────────────────────────────────────────
    ranges.sort(function (a, b) { return a.startMonthValue - b.startMonthValue; });
    var mergedRanges = [ranges[0]];
    for (var i = 1; i < ranges.length; i++) {
        var current = ranges[i];
        var lastMerged = mergedRanges[mergedRanges.length - 1];
        // If current start is before or exactly at the last end, they overlap/touch
        if (current.startMonthValue <= lastMerged.endMonthValue + 1) {
            // Extend the end if needed
            lastMerged.endMonthValue = Math.max(lastMerged.endMonthValue, current.endMonthValue);
        }
        else {
            // No overlap, push as new distinct range
            mergedRanges.push(current);
        }
    }
    // Sum the merged ranges
    var totalMonths = 0;
    for (var _d = 0, mergedRanges_1 = mergedRanges; _d < mergedRanges_1.length; _d++) {
        var r = mergedRanges_1[_d];
        // e.g. start Jan (0), end Jan (0) is 1 month experience.
        totalMonths += (r.endMonthValue - r.startMonthValue) + 1;
    }
    // Convert to years, round to 1 decimal place.
    var rawYears = totalMonths / 12;
    var calculatedYears = Math.round(rawYears * 10) / 10;
    // Cap at reasonable max to avoid insane numbers from bad parsing (e.g. max 50 years)
    if (calculatedYears > 50)
        return Math.max(40, explicitYears);
    // Return the maximum of calculating by dates or the explicitly mentioned years
    return Math.max(calculatedYears, explicitYears);
}
