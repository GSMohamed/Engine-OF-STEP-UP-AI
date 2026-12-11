/**
 * ──────────────────────────────────────────────────────────────────────
 *  Merge All Training Datasets into One Unified CSV
 *  Combines: ResumeAtlas + NVIDIA Synthetic + RapidAPI Real Jobs
 *  Output: unified_training_data.csv (Category,Text)
 * ──────────────────────────────────────────────────────────────────────
 *
 *  Usage:
 *    npx tsx scripts/merge-training-datasets.ts
 * ──────────────────────────────────────────────────────────────────────
 */

import * as fs from 'fs';
import * as path from 'path';

const TRAINING_DIR = path.resolve(__dirname, '..', 'datasets', 'training');
const OUTPUT_FILE = path.join(TRAINING_DIR, 'unified_training_data.csv');

// ── Category Normalization (map various names → our 14 categories) ──
const CATEGORY_MAP: Record<string, string> = {
    // Direct matches
    'IT_Software_Developer': 'IT_Software_Developer',
    'IT_DevOps_Infrastructure': 'IT_DevOps_Infrastructure',
    'Data_AI': 'Data_AI',
    'Finance_Accounting': 'Finance_Accounting',
    'Business_Management': 'Business_Management',
    'Engineering_Technical': 'Engineering_Technical',
    'Sales_Marketing': 'Sales_Marketing',
    'Creative_Design': 'Creative_Design',
    'Legal': 'Legal',
    'Education': 'Education',
    'Healthcare_Fitness': 'Healthcare_Fitness',
    'Automotive_Aviation': 'Automotive_Aviation',
    'Food_Beverage': 'Food_Beverage',
    'IT_General': 'IT_General',

    // ResumeAtlas categories → our categories
    'accountant': 'Finance_Accounting',
    'finance': 'Finance_Accounting',
    'banking': 'Finance_Accounting',
    'hr': 'Business_Management',
    'business-development': 'Business_Management',
    'consultant': 'Business_Management',
    'public-relations': 'Business_Management',
    'bpo': 'Business_Management',
    'sales': 'Sales_Marketing',
    'digital-media': 'Sales_Marketing',
    'designer': 'Creative_Design',
    'arts': 'Creative_Design',
    'apparel': 'Creative_Design',
    'information-technology': 'IT_Software_Developer',
    'engineering': 'Engineering_Technical',
    'construction': 'Engineering_Technical',
    'teacher': 'Education',
    'healthcare': 'Healthcare_Fitness',
    'fitness': 'Healthcare_Fitness',
    'advocate': 'Legal',
    'chef': 'Food_Beverage',
    'agriculture': 'Food_Beverage',
    'automobile': 'Automotive_Aviation',
    'aviation': 'Automotive_Aviation',

    // More aliases
    'Accountant': 'Finance_Accounting',
    'Finance': 'Finance_Accounting',
    'Banking': 'Finance_Accounting',
    'HR': 'Business_Management',
    'Business-Development': 'Business_Management',
    'Consultant': 'Business_Management',
    'Public-Relations': 'Business_Management',
    'BPO': 'Business_Management',
    'Sales': 'Sales_Marketing',
    'Digital-Media': 'Sales_Marketing',
    'Designer': 'Creative_Design',
    'Arts': 'Creative_Design',
    'Apparel': 'Creative_Design',
    'Information-Technology': 'IT_Software_Developer',
    'Engineering': 'Engineering_Technical',
    'Construction': 'Engineering_Technical',
    'Teacher': 'Education',
    'Healthcare': 'Healthcare_Fitness',
    'Fitness': 'Healthcare_Fitness',
    'Advocate': 'Legal',
    'Chef': 'Food_Beverage',
    'Agriculture': 'Food_Beverage',
    'Automobile': 'Automotive_Aviation',
    'Aviation': 'Automotive_Aviation',

    // New MENA categories (direct matches)
    'Customer_Service': 'Customer_Service',
    'Media_Communications': 'Media_Communications',
    'Real_Estate': 'Real_Estate',
    'Supply_Chain_Logistics': 'Supply_Chain_Logistics',
    'Banking_Insurance': 'Banking_Insurance',
    
    // Comprehensive Expansion Fields (direct matches)
    'IT_Cybersecurity': 'IT_Cybersecurity',
    'IT_Cloud_Computing': 'IT_Cloud_Computing',
    'IT_Mobile_Development': 'IT_Mobile_Development',
    'IT_QA_Testing': 'IT_QA_Testing',
    'IT_Game_Development': 'IT_Game_Development',
    'IT_ERP_SAP': 'IT_ERP_SAP',
    'Oil_Gas_Energy': 'Oil_Gas_Energy',
    'Telecom_Networks': 'Telecom_Networks',
    'Construction_Architecture': 'Construction_Architecture',
    'HR_Recruitment': 'HR_Recruitment',
    'Tourism_Hospitality': 'Tourism_Hospitality',
    'Pharmacy': 'Pharmacy',
};

function normalizeCategory(raw: string): string {
    const trimmed = raw.trim();
    return CATEGORY_MAP[trimmed] || CATEGORY_MAP[trimmed.toLowerCase()] || 'IT_General';
}

// ── Parse CSV (simple — handles quoted fields) ──
function parseCSVLine(line: string): { category: string; text: string } | null {
    if (!line || line.startsWith('Category,') || line.startsWith('category,')) return null;

    // Find first comma that's not inside quotes
    let inQuotes = false;
    let commaIdx = -1;
    for (let i = 0; i < line.length; i++) {
        if (line[i] === '"') inQuotes = !inQuotes;
        if (line[i] === ',' && !inQuotes) {
            commaIdx = i;
            break;
        }
    }

    if (commaIdx === -1) return null;

    const category = line.substring(0, commaIdx).trim();
    let text = line.substring(commaIdx + 1).trim();

    // Remove surrounding quotes
    if (text.startsWith('"') && text.endsWith('"')) {
        text = text.slice(1, -1).replace(/""/g, '"');
    }

    if (!category || text.length < 30) return null;

    return { category: normalizeCategory(category), text };
}

// ── Load CSV file ──
function loadCSV(filePath: string, label: string): Array<{ category: string; text: string }> {
    if (!fs.existsSync(filePath)) {
        console.log(`   ⚠️ ${label}: File not found — ${filePath}`);
        return [];
    }

    const content = fs.readFileSync(filePath, 'utf-8');
    const lines = content.split('\n');
    const entries: Array<{ category: string; text: string }> = [];

    for (const line of lines) {
        const parsed = parseCSVLine(line);
        if (parsed) entries.push(parsed);
    }

    console.log(`   ✅ ${label}: ${entries.length} entries loaded`);
    return entries;
}

// ── Main ──
function main() {
    console.log('══════════════════════════════════════════════════════════');
    console.log('  🔀 Training Data Merger');
    console.log('══════════════════════════════════════════════════════════\n');
    console.log('📂 Loading datasets...\n');

    // Load all datasets
    const resumeAtlas = loadCSV(
        path.join(TRAINING_DIR, 'ResumeAtlas_Preprocessed.csv'),
        'ResumeAtlas (Original)'
    );

    const nvidiaData = loadCSV(
        path.join(TRAINING_DIR, 'MENA_Synthetic_Training.csv'),
        'NVIDIA Synthetic (MENA)'
    );

    const rapidApiData = loadCSV(
        path.join(TRAINING_DIR, 'MENA_RapidAPI_Jobs.csv'),
        'RapidAPI Real Jobs (MENA)'
    );

    const expandedData = loadCSV(
        path.join(TRAINING_DIR, 'Expanded_Training_Data.csv'),
        'Expanded (Weak + MENA Stats)'
    );

    const comprehensiveData = loadCSV(
        path.join(TRAINING_DIR, 'Comprehensive_Training_Data.csv'),
        'Comprehensive Expansion Data (NVIDIA Llama)'
    );

    // Merge all
    const allData = [...resumeAtlas, ...nvidiaData, ...rapidApiData, ...expandedData, ...comprehensiveData];

    // Deduplicate by text similarity (exact match on first 100 chars)
    const seen = new Set<string>();
    const unique = allData.filter(entry => {
        const key = entry.text.substring(0, 100).toLowerCase().trim();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });

    console.log(`\n📊 Merge Summary:`);
    console.log(`   Total entries:      ${allData.length}`);
    console.log(`   After dedup:        ${unique.length}`);
    console.log(`   Duplicates removed: ${allData.length - unique.length}`);

    // Category distribution
    const catCounts: Record<string, number> = {};
    for (const entry of unique) {
        catCounts[entry.category] = (catCounts[entry.category] || 0) + 1;
    }

    console.log(`\n📋 Category Distribution:`);
    const sorted = Object.entries(catCounts).sort((a, b) => b[1] - a[1]);
    for (const [cat, count] of sorted) {
        const bar = '█'.repeat(Math.ceil(count / 10));
        console.log(`   ${cat.padEnd(28)} ${String(count).padStart(5)} ${bar}`);
    }

    // Write unified CSV
    const csvLines = ['Category,Text'];
    for (const entry of unique) {
        const cleanText = entry.text
            .replace(/[\r\n]+/g, ' ')
            .replace(/\s+/g, ' ')
            .replace(/"/g, '""')
            .trim();
        csvLines.push(`${entry.category},"${cleanText}"`);
    }

    fs.writeFileSync(OUTPUT_FILE, csvLines.join('\n'), 'utf-8');

    const fileSize = fs.statSync(OUTPUT_FILE).size;
    console.log(`\n══════════════════════════════════════════════════════════`);
    console.log(`  ✅ Unified dataset saved!`);
    console.log(`══════════════════════════════════════════════════════════`);
    console.log(`  📁 Output:     ${OUTPUT_FILE}`);
    console.log(`  📏 File size:  ${(fileSize / 1024).toFixed(1)} KB`);
    console.log(`  📊 Total:      ${unique.length} entries`);
    console.log(`  🏷️  Categories: ${Object.keys(catCounts).length}`);
    console.log(`══════════════════════════════════════════════════════════\n`);
}

main();
