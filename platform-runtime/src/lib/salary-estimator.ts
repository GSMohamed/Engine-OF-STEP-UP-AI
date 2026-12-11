// src/lib/salary-estimator.ts

export type SeniorityLevel = 'Junior' | 'Mid-Level' | 'Senior';

export interface SalaryEstimateResult {
    seniority: SeniorityLevel;
    progressPercent: number; // 0-100 for the progress bar (e.g. Junior=10%, Mid=50%, Senior=90%)
    salaryRange: string;
    levelUpAdvice: string;
    yearsNumber: number;
}

import egyptSalariesData from '../data/egypt_salaries.json';

const egyptSalaries = egyptSalariesData as Record<string, { min: number, max: number, currency: string }>;

export function estimateMarketValue(
    totalExperienceString: string,
    skillsScore: number,
    missingSkills: Array<{name: string, requiredLevel: string}>,
    jobTitle: string = ''
): SalaryEstimateResult {
    // 1. Parse Experience
    const match = totalExperienceString.match(/(\d+)/);
    const yearsNumber = match ? parseInt(match[1], 10) : 0;

    // 2. Determine Seniority Level based on experience and skills match
    let seniority: SeniorityLevel = 'Junior';
    let progressPercent = 0;
    
    // First, determine raw seniority by years of experience
    let rawSeniority: SeniorityLevel = 'Junior';
    if (yearsNumber >= 7) rawSeniority = 'Senior';
    else if (yearsNumber >= 3) rawSeniority = 'Mid-Level';

    // Second, apply skill penalty for the Arab Market context
    if (skillsScore < 40) {
        seniority = 'Junior';
        progressPercent = Math.min(39, skillsScore);
    } else if (skillsScore >= 40 && skillsScore < 70) {
        if (rawSeniority === 'Senior') {
            seniority = 'Mid-Level';
            progressPercent = 50 + (skillsScore - 40);
        } else {
            seniority = 'Junior';
            progressPercent = 20 + (skillsScore - 40);
        }
    } else {
        seniority = rawSeniority;
        if (seniority === 'Senior') progressPercent = Math.min(100, 80 + (yearsNumber - 6) * 4);
        else if (seniority === 'Mid-Level') progressPercent = Math.min(79, 50 + (yearsNumber - 3) * 10);
        else progressPercent = Math.min(39, 20 + yearsNumber * 10);
    }

    // 3. REAL CACHED DATA (Pulled from JSearch API for EGYPT)
    const titleLower = jobTitle.toLowerCase();
    
    // Find best match in the JSON keys
    let bestMatchKey = "Software Engineer"; // Safe default
    for (const key of Object.keys(egyptSalaries)) {
        if (titleLower.includes(key.toLowerCase())) {
            bestMatchKey = key;
            break;
        }
    }
    
    // Some manual heuristics if strict match fails
    if (bestMatchKey === "Software Engineer") {
        if (titleLower.includes('front')) bestMatchKey = "Frontend Developer";
        else if (titleLower.includes('back')) bestMatchKey = "Backend Developer";
        else if (titleLower.includes('data')) bestMatchKey = "Data Analyst";
        else if (titleLower.includes('ai') || titleLower.includes('machine learning')) bestMatchKey = "AI Engineer";
        else if (titleLower.includes('devops') || titleLower.includes('cloud')) bestMatchKey = "DevOps Engineer";
        else if (titleLower.includes('hr') || titleLower.includes('human')) bestMatchKey = "Human Resources";
        else if (titleLower.includes('sale') || titleLower.includes('market')) bestMatchKey = "Marketing Manager";
        else if (titleLower.includes('medic') || titleLower.includes('doctor')) bestMatchKey = "Doctor";
        else if (titleLower.includes('account') || titleLower.includes('financ')) bestMatchKey = "Accountant";
        else if (titleLower.includes('design') || titleLower.includes('ui')) bestMatchKey = "UI UX Designer";
    }

    const data = egyptSalaries[bestMatchKey] || egyptSalaries["Software Engineer"];

    // The data gives us an absolute min and max for the role. 
    // We break it into Junior, Mid, Senior bands.
    const fullRange = data.max - data.min;
    
    let baseMin = 0;
    let baseMax = 0;

    if (seniority === 'Junior') {
        baseMin = data.min;
        baseMax = data.min + (fullRange * 0.33);
    } else if (seniority === 'Mid-Level') {
        baseMin = data.min + (fullRange * 0.33);
        baseMax = data.min + (fullRange * 0.66);
    } else {
        baseMin = data.min + (fullRange * 0.66);
        baseMax = data.max;
    }

    // Adjust based on skills coverage (fine-tuning within the seniority band)
    const bandDiff = baseMax - baseMin;
    const adjustedMin = Math.round(baseMin + (bandDiff) * (skillsScore / 200)); 
    const adjustedMax = Math.round(baseMax + (bandDiff) * (skillsScore / 100));
    
    // Format money dynamically
    const formatMoney = (val: number) => val >= 1000 ? `${(val/1000).toFixed(1)}k` : val.toString();
    const formattedRange = `${data.currency} ${formatMoney(adjustedMin)} - ${formatMoney(adjustedMax)}`;

    // 4. Level Up Advice
    let advice = "Continue building your experience.";
    if (missingSkills && missingSkills.length > 0) {
        const topSkills = missingSkills.slice(0, 2).map(s => s.name).join(' and ');
        if (seniority === 'Junior') {
            advice = `Mastering ${topSkills} will accelerate your transition to Mid-Level.`;
        } else if (seniority === 'Mid-Level') {
            advice = `Acquiring ${topSkills} is critical to commanding Senior-level compensation.`;
        } else {
            advice = `Addressing gaps in ${topSkills} will solidify your position in the top salary percentiles.`;
        }
    } else {
        if (seniority === 'Junior') advice = "Focus on gaining practical project experience to reach Mid-Level.";
        else if (seniority === 'Mid-Level') advice = "Focus on architectural design and leadership to reach Senior.";
        else advice = "You are at peak market value. Focus on specialized niches or management roles.";
    }

    return {
        seniority,
        progressPercent,
        salaryRange: formattedRange,
        levelUpAdvice: advice,
        yearsNumber
    };
}
