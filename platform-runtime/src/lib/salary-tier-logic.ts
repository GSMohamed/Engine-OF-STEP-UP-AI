import egyptSalariesData from '@/data/egypt_salaries.json';
import { GoogleGenerativeAI } from '@google/generative-ai';

const egyptSalaries = egyptSalariesData as Record<string, { min: number, max: number, currency: string }>;

function getLocalSalary(jobTitle: string) {
    const titleLower = jobTitle.toLowerCase();
    
    // Exact or partial match
    for (const [key, data] of Object.entries(egyptSalaries)) {
        if (titleLower.includes(key.toLowerCase()) || key.toLowerCase().includes(titleLower)) {
            return {
                min_salary: data.min,
                max_salary: data.max,
                median_salary: (data.min + data.max) / 2,
                salary_period: 'YEAR',
                salary_currency: 'EGP',
                source: 'local_database'
            };
        }
    }
    return null;
}

export async function getTieredSalaryEstimate(jobTitle: string, location: string) {
    const rapidApiKey = process.env.RAPIDAPI_KEY;
    const isEgypt = location.toLowerCase().includes('egypt') || location.toLowerCase().includes('مصر');
    const currencyTarget = isEgypt ? 'EGP' : 'USD';

    // TIER 1: JSearch API
    if (rapidApiKey) {
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 4000); 
            
            const response = await fetch(`https://jsearch.p.rapidapi.com/estimated-salary?job_title=${encodeURIComponent(jobTitle)}&location=${encodeURIComponent(location)}`, {
                method: 'GET',
                headers: {
                    'X-RapidAPI-Key': rapidApiKey,
                    'X-RapidAPI-Host': 'jsearch.p.rapidapi.com'
                },
                next: { revalidate: 86400 },
                signal: controller.signal
            });
            clearTimeout(timeoutId);

            if (response.ok) {
                const data = await response.json();
                if (data && data.data && data.data.length > 0) {
                    const salaryData = data.data[0];
                    let min = salaryData.min_salary || salaryData.median_salary * 0.8;
                    let max = salaryData.max_salary || salaryData.median_salary * 1.2;
                    let med = salaryData.median_salary;
                    
                    if (salaryData.salary_currency === 'USD' && isEgypt) {
                        min *= 50; max *= 50; med *= 50;
                    } else if (salaryData.salary_currency === 'EGP' && !isEgypt) {
                        min /= 50; max /= 50; med /= 50;
                    }

                    return {
                        min_salary: min,
                        max_salary: max,
                        median_salary: med,
                        salary_period: salaryData.salary_period || 'YEAR',
                        salary_currency: currencyTarget,
                        source: 'jsearch'
                    };
                }
            }
        } catch (error) {
            console.warn('JSearch failed or timed out, falling back to local database...');
        }
    }

    // TIER 2: Local Database (Offline Fallback - ONLY IF EGYPT)
    if (isEgypt) {
        const localMatch = getLocalSalary(jobTitle);
        if (localMatch) {
            return localMatch;
        }
    }

    // TIER 3: Basic Local Fallback (No External AI)
    let min_salary = isEgypt ? 180000 : (currencyTarget === 'USD' ? 60000 : 75000);
    let max_salary = isEgypt ? 360000 : (currencyTarget === 'USD' ? 120000 : 160000);
    
    return {
        min_salary,
        max_salary,
        median_salary: (min_salary + max_salary) / 2,
        salary_period: 'YEAR',
        currency: currencyTarget,
        confidence_score: 50,
        source: 'local_heuristic_fallback',
        is_estimated: true
    };
}
