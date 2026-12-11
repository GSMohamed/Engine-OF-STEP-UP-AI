import { lookupSkill } from '../src/lib/skill-ontology';

// Simulate the EXACT text from the PDF extraction log
const pdfExtractedText = `ناباش شابان دمحم محمد  
6419 897 101 20+ | رصم مصر ،ةیفونملل للمنوفیة، اامعلأء ءألعماا ااكذ ذكاا يف في صصختم متخصص ت |انایب بیانا للحم محلل | mooshaban24738914@gmail.com
LinkedIn: https://www.linkedin.com/in/mohamed-shaban-b52933368 Portfolio:
https://gsmohamed.github.io/Portfolio/
Python و SQL و Power BI. ﺳﺟل ﺣﺎﻓل ﻓﻲ ﺗﺣﺳﯾن اﻟﻛﻔﺎءة اﻟﺗﺷﻐﯾﻠﯾﺔ
Power BI، Tableau، Looker Studio، Excel، DAX :أدوات اﻟﺗﺣﻠﯾل وذﻛﺎء اﻷﻋﻣﺎل
Python (Pandas، NumPy، Scikit-learn، Matplotlib)، SQL :اﻟﺑرﻣﺟﺔ
EDA :طرق اﻟﺗﺣﻠﯾل`;

console.log("=== Testing skill lookups on raw extracted text ===\n");

// Test direct lookups
const testSkills = ['python', 'sql', 'power bi', 'tableau', 'excel', 'dax', 'pandas', 'numpy', 'scikit-learn', 'matplotlib', 'eda', 'looker studio'];
for (const skill of testSkills) {
    const result = lookupSkill(skill);
    console.log(`  lookupSkill("${skill}") => ${result ?? 'NULL ❌'}`);
}

console.log("\n=== Testing extractVerifiedSkills simulation ===\n");

// Simulate exactly what extractVerifiedSkills does
const cleanText = pdfExtractedText
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF\s+#./_-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const words = cleanText.split(' ').filter((w: string) => w.length > 1);
console.log(`  Total words after cleaning: ${words.length}`);
console.log(`  First 30 words: ${words.slice(0, 30).join(', ')}`);
console.log(`  All English words: ${words.filter((w: string) => /^[a-z0-9+#._-]+$/.test(w)).join(', ')}`);

// Try 1-3 grams
const foundSkills = new Set<string>();
for (let n = 1; n <= 3; n++) {
    for (let i = 0; i <= words.length - n; i++) {
        const ngram = words.slice(i, i + n).join(' ');
        const canonical = lookupSkill(ngram);
        if (canonical) {
            foundSkills.add(canonical);
        }
    }
}

console.log(`\n  ✅ Found skills: ${[...foundSkills].join(', ') || 'NONE ❌'}`);
