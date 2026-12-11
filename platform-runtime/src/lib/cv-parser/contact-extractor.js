"use strict";
// ──────────────────────────────────────────────────────────────────────────────
// Contact Extractor — Regex-based extraction of contact info from CV text.
// Extracts: Name, Email, Phone, LinkedIn, GitHub, Portfolio, Location.
// ──────────────────────────────────────────────────────────────────────────────
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractContactInfo = extractContactInfo;
// ── Regex Patterns ──────────────────────────────────────────────────────────
var EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.]+/i;
var PHONE_RE = /(?:\+?\d{1,4}[\s-]?)?\(?\d{2,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,5}/;
var LINKEDIN_RE = /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[\w-]+\/?/i;
var GITHUB_RE = /(?:https?:\/\/)?(?:www\.)?github\.com\/[\w-]+\/?/i;
var PORTFOLIO_RE = /(?:https?:\/\/)?(?:www\.)?(?!linkedin\.com|github\.com|facebook\.com|twitter\.com|t\.me)[\w-]+\.(?:com|io|dev|me|net|org|co|app|site|tech|xyz|design|portfolio|vercel\.app|netlify\.app|pages\.dev|github\.io)(?:\/[\w-]*)?/i;
var egydata_1 = require("egydata");
// Dynamically build Egyptian locations regex based on the egydata package
var allGovs = egydata_1.governorates.getAll();
var egyCitiesAny = egydata_1.cities;
var allCities = egyCitiesAny.getAll ? egyCitiesAny.getAll() : [];
// If getAll() is not directly available for cities, we map through govs to get cities
var flatCities = allCities.length > 0 ? allCities : allGovs.flatMap(function (gov) { return egydata_1.cities.getByGovernorate(gov.code); });
var egyGovNames = allGovs.map(function (g) { return g.nameEn.toLowerCase(); }).concat(allGovs.map(function (g) { return g.name; })).join('|');
var egyCityNames = flatCities.map(function (c) { return c.nameEn.toLowerCase(); }).concat(flatCities.map(function (c) { return c.name; })).join('|');
var DYNAMIC_EGYPT_PATTERN = new RegExp("\\b(".concat(egyGovNames, "|").concat(egyCityNames, ")\\b"), 'i');
var LOCATION_PATTERNS = [
    // English patterns pointing to explicit indicators
    /\b(?:location|address|city|country|based in|residing in|lives? in)\b[:\s]*([^\n,|]+)/i,
    // Arabic explicit patterns
    /(?:العنوان|المدينة|المحافظة|البلد|الموقع|المكان|مقيم في|يقيم في)[:\s]*([^\n,|]+)/i,
    // Common format (City, Country) or lines with country names
    /([^|\n]*\b(?:egypt|مصر|ksa|uae|uk|usa|united states|saudi arabia|emirates|qatar|kuwait|oman|bahrain|jordan|lebanon)\b[^|\n]*)/i,
    // Dynamic extremely comprehensive Egyptian standalone detection
    DYNAMIC_EGYPT_PATTERN,
    // Gulf/MENA cities (fallback for non-Egyptian users)
    /\b(riyadh|jeddah|dammam|mecca|medina|dubai|abu dhabi|sharjah|doha|muscat|manama|kuwait city|amman|beirut|tunis|casablanca|rabat|algiers)\b/i,
    /\b(الرياض|جدة|الدمام|مكة|المدينة|دبي|ابوظبي|الشارقة|الدوحة|مسقط|المنامة|الكويت|عمان|بيروت|تونس|الدار البيضاء|الرباط|الجزائر)\b/i,
];
// ── Name Extraction ──────────────────────────────────────────────────────────
function extractName(text) {
    var lines = text.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    // The name is almost always the very first non-empty line of a CV
    if (lines.length > 0) {
        var firstLine = lines[0]
            .replace(EMAIL_RE, '')
            .replace(PHONE_RE, '')
            .replace(/[|•·,]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        // Validate: should look like a name (2-5 words, no URLs/numbers)
        var words = firstLine.split(' ').filter(function (w) { return w.length > 1; });
        if (words.length >= 1 && words.length <= 5 && !/\d{3}/.test(firstLine) && !firstLine.includes('@') && !firstLine.includes('http')) {
            return firstLine;
        }
    }
    return '';
}
// ── Location Extraction ──────────────────────────────────────────────────────
function extractLocation(text) {
    for (var _i = 0, LOCATION_PATTERNS_1 = LOCATION_PATTERNS; _i < LOCATION_PATTERNS_1.length; _i++) {
        var pattern = LOCATION_PATTERNS_1[_i];
        var match = text.match(pattern);
        if (match) {
            // match[1] holds the actual captured city (e.g. "Menoufia, Egypt")
            // Avoid taking match[0] if match[1] is present because match[0] includes "Location: "
            var rawVal = match[1] ? match[1] : match[0];
            var cleanVal = rawVal.replace(/[|•]/g, '').trim();
            // Ensure we don't return crazy long sentences if regex failed
            if (cleanVal.length < 50 && cleanVal.length > 2 && !cleanVal.toLowerCase().includes('efficiency')) {
                return cleanVal;
            }
        }
    }
    return '';
}
// ── Main Export ──────────────────────────────────────────────────────────────
function extractContactInfo(cvText) {
    var text = cvText || '';
    return {
        name: extractName(text),
        email: (text.match(EMAIL_RE) || [''])[0],
        phone: (text.match(PHONE_RE) || [''])[0].trim(),
        linkedin: (text.match(LINKEDIN_RE) || [''])[0],
        github: (text.match(GITHUB_RE) || [''])[0],
        portfolio: (text.match(PORTFOLIO_RE) || [''])[0],
        location: extractLocation(text),
    };
}
