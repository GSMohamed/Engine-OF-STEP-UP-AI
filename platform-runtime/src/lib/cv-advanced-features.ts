import { callNvidiaChatCompletion } from '@/lib/nvidia';
import { computeLocalMarketBenchmark, blendWithExternalSignal } from '@/lib/hr-market-benchmark';
import { fetchExternalMarketSignal } from '@/lib/external-market-api';

export interface CourseData {
    name: string;
    platform: string;
    url: string;
}

export interface RoadmapMilestone {
    title: string;
    description: string;
    freeCourses: CourseData[];
    paidCourses: CourseData[];
}

export interface AdvancedFeaturesOutput {
    jobTitleRecommendations: string[];
    revisedRecommendations: string[];
    developmentRoadMap: {
        timelineMonths: number;
        milestones: RoadmapMilestone[];
    };
    salaryScales: Array<{
        location: string;
        min: number;
        max: number;
        currency: string;
        formattedMin: string;
        formattedMax: string;
    }>;
}

export async function generateAdvancedFeatures(cvText: string, jobTitle: string, location: string, skills: string[]): Promise<AdvancedFeaturesOutput> {
const aiPrompt = `You are an expert career coach and HR analyst.
Review this CV data:
Role: ${jobTitle}
Location: ${location || 'Unknown'}
CV Text: ${cvText.substring(0, 3000)}

Please return a JSON response with the following strictly formatted fields:
{
  "jobTitleRecommendations": ["title 1", "title 2", "title 3"],
  "revisedRecommendations": [
    "Critique a specific line or section from the CV and offer an exact rewrite.",
    "Identify a missing key metric based on their specific experience and explain how to add it.",
    "Provide a highly tailored recommendation based on the actual CV text, NOT generic advice."
  ],
  "developmentRoadMap": {
    "timelineMonths": 6,
    "milestones": [
      {
        "title": "Phase 1: Foundation",
        "description": "Learn X and Y",
        "freeCourses": [{"name": "Course Name", "platform": "YouTube", "url": "https://www.youtube.com/results?search_query=Course+Name"}],
        "paidCourses": [{"name": "Course Name", "platform": "Udemy", "url": "https://www.udemy.com/courses/search/?q=Course+Name"}]
      }
    ]
  }
}
CRITICAL INSTRUCTIONS:
1. For 'revisedRecommendations', DO NOT use generic phrases (like "improve formatting" or "add metrics"). You MUST be hyper-specific. Quote parts of their actual CV and tell them EXACTLY what to write instead.
2. For all course 'url's, DO NOT hallucinate fake direct links! You MUST use valid search query URLs for the respective platforms (e.g., https://www.udemy.com/courses/search/?q=Your+Topic, https://www.coursera.org/search?query=Your+Topic, https://www.youtube.com/results?search_query=Your+Topic).
3. Generate at least 3 job titles, 3 hyper-specific revised recommendations, and 3 roadmap milestones.
Output valid JSON only. No markdown formatting or extra text.`;

    let aiData: any = {
        jobTitleRecommendations: [],
        revisedRecommendations: [],
        developmentRoadMap: { timelineMonths: 6, milestones: [] }
    };

    // TIER 3: Replaced NVIDIA AI with Local Heuristics
    try {
        const primaryTrack = jobTitle || 'Professional';
        
        aiData = {
            jobTitleRecommendations: [
                `Senior ${primaryTrack}`,
                `${primaryTrack} Lead`,
                `Specialist in ${primaryTrack}`
            ],
            revisedRecommendations: [
                "Quantify your achievements using specific metrics and numbers.",
                "Ensure your skill section contains relevant Tech keywords.",
                "Use strong action verbs like 'Engineered', 'Developed', 'Architected'."
            ],
            developmentRoadMap: {
                timelineMonths: 6,
                milestones: [
                    {
                        title: "Phase 1: Foundation",
                        description: `Master core principles and best practices in ${primaryTrack}.`,
                        skills: ["Core Concepts", "Problem Solving"]
                    },
                    {
                        title: "Phase 2: Advanced Concepts",
                        description: `Dive deep into advanced architectures in ${primaryTrack}.`,
                        skills: ["Architecture", "System Design"]
                    }
                ]
            }
        };
    } catch (e) {
        console.error('Advanced features local heuristic failed', e);
    }

    const targets = [location || 'Egypt', 'United States', 'United Arab Emirates', 'Saudi Arabia'];
    const uniqueTargets = Array.from(new Set(targets));
    
    const { getTieredSalaryEstimate } = await import('@/lib/salary-tier-logic');
    
    const salaryScales = await Promise.all(uniqueTargets.map(async targetLoc => {
        const tiered = await getTieredSalaryEstimate(jobTitle || 'General Professional', targetLoc);
        
        return {
            location: targetLoc,
            min: tiered.min_salary,
            max: tiered.max_salary,
        };
    }));
    
    const salaryScalesLocal = salaryScales.map(s => {
        let rate = 1;
        let currency = 'USD';
        
        const locLower = s.location.toLowerCase();
        if (locLower.includes('egypt') || locLower.includes('مصر')) { rate = 1; currency = 'EGP'; } // getTieredSalaryEstimate natively returns EGP for Egypt
        else if (locLower.includes('saudi') || locLower.includes('السعودية')) { rate = 3.75; currency = 'SAR'; } // Assuming base is USD
        else if (locLower.includes('emirates') || locLower.includes('uae') || locLower.includes('الامارات')) { rate = 3.67; currency = 'AED'; } // Assuming base is USD
        
        const localMin = Math.round(s.min * rate);
        const localMax = Math.round(s.max * rate);

        return {
            location: s.location,
            min: localMin,
            max: localMax,
            currency,
            formattedMin: new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0, notation: "compact" }).format(localMin),
            formattedMax: new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0, notation: "compact" }).format(localMax)
        };
    });

    return {
        jobTitleRecommendations: aiData.jobTitleRecommendations || [],
        revisedRecommendations: aiData.revisedRecommendations || [],
        developmentRoadMap: aiData.developmentRoadMap || { timelineMonths: 6, milestones: [] },
        salaryScales: salaryScalesLocal
    };
}
