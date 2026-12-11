// ──────────────────────────────────────────────────────────────────────────────
// Contact Extractor — Regex-based extraction of contact info from CV text.
// Extracts: Name, Email, Phone, LinkedIn, GitHub, Portfolio, Location.
// ──────────────────────────────────────────────────────────────────────────────

export interface ContactInfo {
    name: string;
    email: string;
    phone: string;
    linkedin: string;
    github: string;
    portfolio: string;
    location: string;
}

// ── Regex Patterns ──────────────────────────────────────────────────────────

const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.]+/i;

const PHONE_RE = /(?:\+?\d{1,4}[\s-]?)?\(?\d{2,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,5}/;

const LINKEDIN_RE = /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[\w-]+\/?/i;

const GITHUB_RE = /(?:https?:\/\/)?(?:www\.)?github\.com\/[\w-]+\/?/i;

const PORTFOLIO_RE = /(?:https?:\/\/)?(?:www\.)?(?!linkedin\.com|github\.com|facebook\.com|twitter\.com|t\.me)[\w-]+\.(?:com|io|dev|me|net|org|co|app|site|tech|xyz|design|portfolio|vercel\.app|netlify\.app|pages\.dev|github\.io)(?:\/[\w-]*)?/i;

import { governorates, cities as egyCities } from 'egydata';

// Dynamically build Egyptian locations regex based on the egydata package
const allGovs = governorates.getAll();
const egyCitiesAny = egyCities as any;
const allCities: any[] = egyCitiesAny.getAll ? egyCitiesAny.getAll() : [];
// If getAll() is not directly available for cities, we map through govs to get cities
const flatCities: any[] = allCities.length > 0 ? allCities : allGovs.flatMap(gov => egyCities.getByGovernorate(gov.code));

const egyGovNames = allGovs.map(g => g.nameEn.toLowerCase()).concat(allGovs.map(g => g.name)).join('|');
const egyCityNames = flatCities.map((c: any) => c.nameEn.toLowerCase()).concat(flatCities.map((c: any) => c.name)).join('|');

const DYNAMIC_EGYPT_PATTERN = new RegExp(`\\b(${egyGovNames}|${egyCityNames})\\b`, 'i');

const LOCATION_PATTERNS = [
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

function extractName(text: string): string {
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);

    // The name is almost always the very first non-empty line of a CV
    if (lines.length > 0) {
        const firstLine = lines[0]
            .replace(EMAIL_RE, '')
            .replace(PHONE_RE, '')
            .replace(/[|•·,]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();

        // Validate: should look like a name (2-5 words, no URLs/numbers)
        const words = firstLine.split(' ').filter(w => w.length > 1);
        if (words.length >= 1 && words.length <= 5 && !/\d{3}/.test(firstLine) && !firstLine.includes('@') && !firstLine.includes('http')) {
            return firstLine;
        }
    }

    return '';
}

// ── Location Extraction ──────────────────────────────────────────────────────

function extractLocation(text: string): string {
    for (const pattern of LOCATION_PATTERNS) {
        const match = text.match(pattern);
        if (match) {
            // match[1] holds the actual captured city (e.g. "Menoufia, Egypt")
            // Avoid taking match[0] if match[1] is present because match[0] includes "Location: "
            const rawVal = match[1] ? match[1] : match[0];
            const cleanVal = rawVal.replace(/[|•]/g, '').trim();
            // Ensure we don't return crazy long sentences if regex failed
            if (cleanVal.length < 50 && cleanVal.length > 2 && !cleanVal.toLowerCase().includes('efficiency')) {
                return cleanVal;
            }
        }
    }
    return '';
}

// ── Main Export ──────────────────────────────────────────────────────────────

export function extractContactInfo(cvText: string): ContactInfo {
    const text = cvText || '';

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
