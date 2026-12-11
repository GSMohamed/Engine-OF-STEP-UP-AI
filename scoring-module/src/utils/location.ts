/**
 * Location Intelligence — Arabic/English city normalization + proximity groups.
 */

// ── Arabic ↔ English City Mapping ────────────────────────────────────

const CITY_ALIASES: Record<string, string[]> = {
    cairo: ['القاهرة', 'al qahira', 'el qahera', 'alqahira'],
    giza: ['الجيزة', 'al giza', 'el giza', 'algiza'],
    alexandria: ['الإسكندرية', 'الاسكندرية', 'iskandariya', 'alex'],
    luxor: ['الأقصر', 'الاقصر', 'al aqsor'],
    aswan: ['أسوان', 'اسوان'],
    mansoura: ['المنصورة', 'el mansoura'],
    tanta: ['طنطا'],
    zagazig: ['الزقازيق', 'el zagazig'],
    ismailia: ['الإسماعيلية', 'الاسماعيلية'],
    suez: ['السويس', 'el suez'],
    port_said: ['بورسعيد', 'port said', 'portsaid'],
    damietta: ['دمياط'],
    fayoum: ['الفيوم', 'el fayoum'],
    minya: ['المنيا', 'el minya'],
    asyut: ['أسيوط', 'اسيوط'],
    sohag: ['سوهاج'],
    beni_suef: ['بني سويف', 'beni suef'],
    hurghada: ['الغردقة', 'ghardaqa'],
    sharm: ['شرم الشيخ', 'sharm el sheikh', 'sharm elsheikh'],
    '6th_october': ['6 أكتوبر', 'sixth of october', '6th of october', '6 october', 'السادس من أكتوبر'],
    'new_cairo': ['القاهرة الجديدة', 'new cairo', 'التجمع', 'tagamoa', 'el tagamoa'],
    helwan: ['حلوان'],
    obour: ['العبور', 'el obour'],
    '10th_ramadan': ['العاشر من رمضان', '10th of ramadan', '10th ramadan', 'العاشر'],
    nasr_city: ['مدينة نصر', 'nasr city'],
    maadi: ['المعادى', 'المعادي'],
    dokki: ['الدقى', 'الدقي'],
    mohandessin: ['المهندسين'],
    heliopolis: ['مصر الجديدة', 'heliopolis'],
    // Gulf & international
    dubai: ['دبي', 'دبى'],
    abu_dhabi: ['أبوظبي', 'ابوظبي', 'abu dhabi'],
    riyadh: ['الرياض', 'el riyadh'],
    jeddah: ['جدة', 'جده'],
    doha: ['الدوحة'],
    kuwait_city: ['الكويت', 'kuwait city', 'kuwait'],
    muscat: ['مسقط'],
    amman: ['عمان', 'عمّان'],
    beirut: ['بيروت'],
    london: ['لندن'],
    new_york: ['نيويورك', 'nyc'],
};

// ── Proximity Groups ─────────────────────────────────────────────────
// Cities in the same group are considered "nearby" (same metro area)

const PROXIMITY_GROUPS: string[][] = [
    ['cairo', 'giza', '6th_october', 'new_cairo', 'helwan', 'obour', '10th_ramadan', 'nasr_city', 'maadi', 'dokki', 'mohandessin', 'heliopolis'],
    ['alexandria'],
    ['suez', 'ismailia'],
    ['luxor', 'aswan'],
    ['riyadh'],
    ['jeddah'],
    ['dubai', 'abu_dhabi'],
    ['doha'],
    ['amman'],
];

// ── Lookup Caches ────────────────────────────────────────────────────

let _aliasMap: Map<string, string> | null = null;
let _proximityMap: Map<string, number> | null = null;

function getAliasMap(): Map<string, string> {
    if (_aliasMap) return _aliasMap;
    _aliasMap = new Map<string, string>();
    for (const [canonical, aliases] of Object.entries(CITY_ALIASES)) {
        _aliasMap.set(canonical, canonical);
        for (const alias of aliases) {
            _aliasMap.set(alias.toLowerCase().trim(), canonical);
        }
    }
    return _aliasMap;
}

function getProximityMap(): Map<string, number> {
    if (_proximityMap) return _proximityMap;
    _proximityMap = new Map<string, number>();
    for (let i = 0; i < PROXIMITY_GROUPS.length; i++) {
        for (const city of PROXIMITY_GROUPS[i]) {
            _proximityMap.set(city, i);
        }
    }
    return _proximityMap;
}

// ── Public API ───────────────────────────────────────────────────────

/**
 * Normalize a location string to a canonical English city key.
 * e.g. "القاهرة" → "cairo", "6th of October" → "6th_october"
 */
export function normalizeLocation(value: string | undefined): string {
    if (!value) return '';
    const cleaned = value
        .toLowerCase()
        .replace(/[,،.؟?!]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const aliasMap = getAliasMap();

    // Direct lookup
    const direct = aliasMap.get(cleaned);
    if (direct) return direct;

    // Try each token
    const tokens = cleaned.split(' ');
    for (const token of tokens) {
        const match = aliasMap.get(token);
        if (match) return match;
    }

    // Try substring contains
    for (const [alias, canonical] of aliasMap) {
        if (cleaned.includes(alias) || alias.includes(cleaned)) {
            return canonical;
        }
    }

    // Return cleaned original if no match
    return cleaned;
}

/**
 * Calculate location similarity between two location strings.
 * Returns 0-100 score.
 */
export function locationSimilarity(
    location1: string | undefined,
    location2: string | undefined,
    workMode?: string,
): number {
    const loc1 = normalizeLocation(location1);
    const loc2 = normalizeLocation(location2);

    // Both missing → neutral
    if (!loc1 || !loc2) return 65;

    // Exact match
    if (loc1 === loc2) return 98;

    // Proximity group match (same metro area)
    const proximityMap = getProximityMap();
    const group1 = proximityMap.get(loc1);
    const group2 = proximityMap.get(loc2);
    if (group1 !== undefined && group2 !== undefined && group1 === group2) {
        return 92;
    }

    // Remote work mode is lenient
    if (workMode === 'remote') return 82;

    // Same country heuristic (both resolve to known Egyptian cities)
    const egyptianCities = new Set(PROXIMITY_GROUPS.flat());
    if (egyptianCities.has(loc1) && egyptianCities.has(loc2)) {
        return 60; // Same country but different region
    }

    // Hybrid work mode is somewhat lenient
    if (workMode === 'hybrid') return 55;

    // Complete mismatch
    return 40;
}
