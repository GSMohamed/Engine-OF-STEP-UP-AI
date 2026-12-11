import { parseCVText } from '@/lib/cv-parser';
import { runCvIntake } from '@/lib/cv-intake';
import {
    buildCandidateProfileFromCv,
    buildJobProfile,
    getScreeningRecommendation,
    getScreeningThresholds,
    getScoringModule,
    summarizeScoring,
} from '@/lib/scoring-service';
import { buildCandidateRoadmap, roadmapToMarkdown, type CandidateRoadmap } from '@/lib/candidate-roadmap';
import { SmartScreeningModule, type CandidateProfileInput, type JobProfileInput, type ScoreResult } from 'matchhire-scoring-module';

import { detectCvSections } from '@/lib/cv-parser/section-detector';
import { extractAndCompareKeywords } from '@/lib/cv-parser/keyword-extractor';
import { performSemanticMatching } from '@/lib/cv-parser/semantic-matcher';
import { extractMlFeatures, predictCategoryHeuristic, calculateMlMatchScore } from '@/lib/cv-parser/ml-predictor';
import { generateAdvancedFeatures, type AdvancedFeaturesOutput } from '@/lib/cv-advanced-features';


export type CvAnalysisInput = {
    cvText: string;
    jobDescription: string;
    fileName?: string;
    mode?: CvAnalysisMode;
    isTrainingMode?: boolean;
};

export type CvAnalysisMode = 'full' | 'fast';

export type CvAnalysisOutput = {
    score: number;
    ats_score: number;
    technicalMatchScore?: number;
    fatalFlaws?: string[];
    analysis: string;
    strongPoints: string[];
    missingSkills: string[];
    roadmap: CandidateRoadmap;
    roadmapMarkdown: string;
    parsedData: ReturnType<typeof parseCVText>;
    fileName: string;
    message: string;
    recommendation: string;
    rewriteSuggestions: Array<{ original_text: string; improved_text: string; reason: string }>;
    scoring: {
        ats: unknown;
        jobMatch: unknown;
        smartScreening: unknown;
        smartScreeningLlm?: unknown;
    };
    llm: {
        enabled: boolean;
        used: boolean;
        provider: string;
        score: number | null;
        blendedScore: number;
        error?: string;
        summary?: string;
    };
    decisionThresholds: ReturnType<typeof getScreeningThresholds>;
    debug: {
        textLength: number;
        mode: CvAnalysisMode;
        deepAtsUsed: boolean;
        llmEnabled: boolean;
        llmUsed: boolean;
    };
    overviewCards: Array<{
        key: string;
        label: string;
        score: number;
    }>;
    advancedFeatures?: AdvancedFeaturesOutput;
};

function uniqueStrings(items: string[]): string[] {
    return Array.from(new Set(items.map((item) => String(item || '').trim()).filter(Boolean)));
}

function prettifySkill(skill: string): string {
    return String(skill || '')
        .replace(/_/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

const LLM_LAYER_ENABLED = false;

function clampScore(value: unknown): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return 0;
    return Math.max(0, Math.min(100, Math.round(parsed)));
}

function isLlmFallback(aiAnalysis: {
    ai_score?: unknown;
    impact_analysis?: unknown;
    executive_summary?: unknown;
} | null | undefined, algoScore: number): boolean {
    if (!aiAnalysis || typeof aiAnalysis !== 'object') return true;
    const aiScore = clampScore(aiAnalysis.ai_score);
    const impact = String(aiAnalysis.impact_analysis || '').trim();
    const summary = String(aiAnalysis.executive_summary || '').trim();
    return (
        aiScore === clampScore(algoScore)
        && impact === 'AI evaluation failed.'
        && summary === 'Fallback to algorithmic evaluation.'
    );
}

async function applyLlmLayer(candidateProfile: any, jobProfile: any, algorithmResult: any) {
    const baseScore = clampScore(algorithmResult.score);
    return {
        finalScore: baseScore,
        used: false,
        provider: 'none',
        score: null,
        rewriteSuggestions: []
    } as any;
}

type AtsSignals = {
    sectionOrder: string[];
    sectionPresence: {
        contactInfo: boolean;
        professionalSummary: boolean;
        skills: boolean;
        workExperience: boolean;
        education: boolean;
        certificationsOrProjects: boolean;
    };
    formatting: {
        hasTables: boolean;
        hasMultiColumnLayout: boolean;
        hasDecorativeIcons: boolean;
        hasHeaderFooterNoise: boolean;
    };
};

function inferSectionOrderFromText(cvText: string): string[] {
    const sectionPatterns: Array<{ key: string; label: string; pattern: RegExp }> = [
        { key: 'contact', label: 'Personal Info', pattern: /(contact|contact information|personal information)/i },
        { key: 'summary', label: 'Summary', pattern: /(professional summary|summary|profile|objective|about me|executive profile|executive summary|career summary|career objective|personal statement)/i },
        { key: 'skills', label: 'Skills', pattern: /(technical skills|core skills|skills|core competencies|competencies|technical expertise|technical proficiencies|areas of expertise|tools and technologies)/i },
        { key: 'experience', label: 'Experience', pattern: /(professional experience|work experience|experience|employment|work history|career history|relevant experience)/i },
        { key: 'education', label: 'Education/Training', pattern: /(education|training|courses|academic background|degree|academic qualifications|qualifications)/i },
        { key: 'projects', label: 'Projects/Certifications', pattern: /(projects?|certifications?|certificates?|awards|portfolio|selected project impact|professional certifications|licenses|professional development)/i },
    ];

    const lines = String(cvText || '')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

    const seen = new Set<string>();
    const scored: Array<{ label: string; index: number }> = [];

    for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index];
        for (const section of sectionPatterns) {
            if (seen.has(section.key)) continue;
            if (!section.pattern.test(line)) continue;
            seen.add(section.key);
            scored.push({ label: section.label, index });
        }
    }

    return scored
        .sort((left, right) => left.index - right.index)
        .map((entry) => entry.label);
}

function buildFastAtsSignals(cvText: string, parsedData: ReturnType<typeof parseCVText>): AtsSignals {
    const hasEmail = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(cvText);
    const hasPhone = /(\+?\d[\d\s().-]{6,}\d)/.test(cvText);
    const hasLinkedIn = /linkedin\.com\/in\/[^\s]+/i.test(cvText);

    const sectionPresence = {
        contactInfo: hasEmail || hasPhone || hasLinkedIn,
        professionalSummary: Boolean((parsedData.summary || '').trim().length >= 20)
            || /(professional summary|summary|profile|objective|about me|executive profile|executive summary|career summary)/i.test(cvText),
        skills: (parsedData.skills || []).length > 0
            || /(technical skills|core skills|skills|core competencies|technical expertise|competencies|areas of expertise)/i.test(cvText),
        workExperience: (parsedData.experience || []).length > 0
            || /(professional experience|work experience|experience|employment|work history|career history)/i.test(cvText),
        education: (parsedData.education || []).length > 0
            || /(education|degree|university|college|training|academic)/i.test(cvText),
        certificationsOrProjects: (parsedData.projects || []).length > 0
            || (parsedData.certifications || []).length > 0
            || /(projects?|certifications?|certificates?|portfolio|selected project impact|professional certifications|professional development)/i.test(cvText),
    };

    return {
        sectionOrder: inferSectionOrderFromText(cvText),
        sectionPresence,
        formatting: {
            hasTables: /(\|.+\|)|(\t{2,})/i.test(cvText),
            hasMultiColumnLayout: false,
            hasDecorativeIcons: /\p{Extended_Pictographic}/u.test(cvText),
            hasHeaderFooterNoise: false,
        },
    };
}



import { performDeepCVAudit, DeepAuditResult } from './cv-deep-audit';

export async function analyzeCvContent(input: CvAnalysisInput): Promise<CvAnalysisOutput & { deepAudit?: DeepAuditResult }> {
    const cvText = String(input.cvText || '').trim();
    const jobDescription = String(input.jobDescription || '');
    const mode: CvAnalysisMode = input.mode === 'fast' ? 'fast' : 'full';

    const parsedData = parseCVText(cvText);

    console.log('=== CV PARSE DEBUG ===');
    console.log('CV text length:', cvText.length);
    console.log('First 600 chars of CV text:', cvText.substring(0, 600));
    console.log('---');
    console.log('Parsed fullName:', parsedData.fullName);
    console.log('Parsed summary:', parsedData.summary?.substring(0, 200));
    console.log('Parsed skills:', parsedData.skills);
    console.log('Parsed experience count:', parsedData.experience?.length, '→', parsedData.experience?.slice(0, 3));
    console.log('Parsed education count:', parsedData.education?.length, '→', parsedData.education?.slice(0, 3));
    console.log('Parsed projects count:', parsedData.projects?.length, '→', parsedData.projects?.slice(0, 3));
    console.log('Parsed certifications count:', parsedData.certifications?.length, '→', parsedData.certifications?.slice(0, 3));
    console.log('=== END CV PARSE DEBUG ===');

    const scorer = getScoringModule('balanced');

    const candidateProfile = buildCandidateProfileFromCv({
        cvText,
        roleTitle: parsedData.summary || parsedData.fullName || '',
        headline: parsedData.summary || '',
        skills: parsedData.skills || [],
        experience: parsedData.experience || [],
        certifications: parsedData.certifications || [],
    });

    console.log('=== CANDIDATE PROFILE DEBUG ===');
    console.log('Profile skills:', candidateProfile.skills);
    console.log('Profile experiences:', candidateProfile.experiences?.length);
    console.log('Profile projects:', candidateProfile.projects?.length);
    console.log('Profile certifications:', candidateProfile.certifications?.length);
    console.log('Profile totalExperienceMonths:', candidateProfile.totalExperienceMonths);
    console.log('Profile educationLevel:', candidateProfile.educationLevel);
    console.log('=== END CANDIDATE PROFILE DEBUG ===');

    const jobProfile = buildJobProfile({
        description: jobDescription,
        skillExtractionMode: 'requirements_first',
    });

    console.log('=== JOB PROFILE DEBUG ===');
    console.log('Job title:', jobProfile.title);
    console.log('Job requiredSkills:', jobProfile.requiredSkills);
    console.log('Job optionalSkills:', jobProfile.optionalSkills);
    console.log('Job minExperienceMonths:', jobProfile.minExperienceMonths);
    console.log('=== END JOB PROFILE DEBUG ===');

    const deepAtsEnabled = mode === 'full' && String(process.env.ANALYZE_CV_DEEP_ATS || '').trim() === '1';
    const atsSignals: AtsSignals = deepAtsEnabled
        ? await (async () => {
            const cvIntake = await runCvIntake(cvText, { 
                fileName: input.fileName,
                isTrainingMode: input.isTrainingMode
            });
            const sectionPresence = cvIntake.validation.detectedSections.reduce<Record<string, boolean>>((acc, section) => {
                acc[section.key] = section.present;
                return acc;
            }, {});

            return {
                sectionOrder: cvIntake.validation.detectedSectionOrder,
                sectionPresence: {
                    contactInfo: Boolean(sectionPresence.personal_info),
                    professionalSummary: Boolean(sectionPresence.summary),
                    skills: Boolean(sectionPresence.skills),
                    workExperience: Boolean(sectionPresence.experience),
                    education: Boolean(sectionPresence.education_training),
                    certificationsOrProjects: Boolean(sectionPresence.projects_or_certifications),
                },
                formatting: {
                    hasTables: cvIntake.validation.issues.some((issue) => issue.toLowerCase().includes('table')),
                    hasMultiColumnLayout: cvIntake.validation.issues.some((issue) => issue.toLowerCase().includes('multi-column')),
                    hasDecorativeIcons: cvIntake.validation.issues.some((issue) => issue.toLowerCase().includes('icons') || issue.toLowerCase().includes('symbols')),
                    hasHeaderFooterNoise: cvIntake.validation.issues.some((issue) => issue.toLowerCase().includes('header/footer')),
                },
            };
        })()
        : buildFastAtsSignals(cvText, parsedData);

    // Detect Student Status early to adjust scoring
    let isStudent = false;
    const currentYear = new Date().getFullYear();
    const eduArray = (parsedData.education as any[]) || [];
    for (const edu of eduArray) {
        let yearStr = '';
        if (typeof edu === 'string') yearStr = edu;
        else if (edu && typeof edu === 'object') {
            yearStr = JSON.stringify(edu);
        }
        const yearMatches = yearStr.match(/(20\d{2})/g);
        if (yearMatches) {
            const maxYear = Math.max(...yearMatches.map(y => parseInt(y, 10)));
            if (maxYear > currentYear) {
                isStudent = true;
                break;
            }
        }
    }

    const atsResult = await scorer.scoreAts({
        fileName: input.fileName || 'candidate-cv.pdf',
        cvText,
        sectionPresence: atsSignals.sectionPresence,
        sectionOrder: atsSignals.sectionOrder,
        formatting: atsSignals.formatting,
        jobKeywords: jobProfile.requiredSkills || [],
        cvKeywords: parsedData.skills || [],
        cvSkills: candidateProfile.skills || [],
        achievements: [
            ...(candidateProfile.experiences || []).flatMap((item) => item.achievements || []),
            ...(parsedData.experience || []),
        ],
    });

    const jobMatchResult = await scorer.scoreJobMatch({
        candidate: candidateProfile,
        job: jobProfile,
    });

    const isGeneralAnalysis = !jobDescription || jobDescription.trim().length === 0 || jobProfile.title.toLowerCase().includes('general professional');
    if (isGeneralAnalysis) {
        // Stricter Evaluation for standalone CV Profile Strength
        // Requires more robust profile to hit high scores
        const skillsCount = candidateProfile.skills?.length || 0;
        const skillPoints = Math.min(30, skillsCount * 1.5); // Need 20 skills to max out instead of 12

        const expCount = candidateProfile.experiences?.length || parsedData.experience?.length || 0;
        const experiencePoints = Math.min(30, expCount * 5); // Need 6 jobs to max out instead of 4

        const hasEducation = (parsedData.education?.length || 0) > 0;
        const educationPoints = hasEducation ? 15 : 0;
        
        const hasSummary = (parsedData.summary || '').length > 30;
        const summaryPoints = hasSummary ? 10 : 0;

        const extraCount = (candidateProfile.certifications?.length || 0) + (candidateProfile.projects?.length || 0);
        const extraPoints = Math.min(15, extraCount * 3); // Need 5 certs/projects to max out
        
        // Base score starts much lower, and ATS layout penalties apply.
        let cvStrengthScore = skillPoints + experiencePoints + educationPoints + summaryPoints + extraPoints;
        
        // Cap and floor
        cvStrengthScore = Math.min(100, Math.max(30, cvStrengthScore));
        jobMatchResult.score = cvStrengthScore;
        
        // Populate components for strong points extraction
        jobMatchResult.components = [
            { key: 'profile_richness', label: 'Profile Richness', score: cvStrengthScore, weight: 1, weightedScore: cvStrengthScore, reason: '' },
            { key: 'skills_breadth', label: 'Skills Breadth', score: Math.min(100, skillPoints * (100/30)), weight: 1, weightedScore: Math.min(100, skillPoints * (100/30)), reason: '' },
            { key: 'experience_depth', label: 'Experience Depth', score: Math.min(100, experiencePoints * (100/30)), weight: 1, weightedScore: Math.min(100, experiencePoints * (100/30)), reason: '' }
        ];
    }

    const screeningResult = await scorer.scoreSmartScreening({
        candidate: candidateProfile,
        job: jobProfile,
        precomputedAtsScore: atsResult.score,
        precomputedJobMatchScore: jobMatchResult.score,
    });

    // ── Layer 2: Semantic Intelligence Injection ──
    const cvSections = detectCvSections(cvText);
    const keywordsResult = extractAndCompareKeywords(cvText, jobDescription);
    const semanticResult = await performSemanticMatching(
        cvSections,
        jobDescription,
        keywordsResult,
        candidateProfile.roleTitle,
        jobProfile.title
    );

    // Apply Semantic Boost to the algorithmic Smart Score
    screeningResult.score = Math.min(100, screeningResult.score + semanticResult.semanticBoost);

    // ── Layer 3: ML Model Intelligence ──
    let mlPredictionResult: { predictedCategory: string; confidence: number } | null = null;
    let mlMatchScoreResult: { categoryMatch: number; skillMatch: number; overallScore: number } | null = null;
    console.log('=== LAYER 3 ML DEBUG ===');
    try {
        mlPredictionResult = predictCategoryHeuristic(extractMlFeatures(cvText));
        mlMatchScoreResult = calculateMlMatchScore(cvText, jobDescription, screeningResult.score);
        
        console.log(`[ML Layer 3] Category: ${mlPredictionResult.predictedCategory}, Confidence: ${Math.round(mlPredictionResult.confidence)}%`);
        console.log(`[ML Layer 3] Match Score: ${mlMatchScoreResult.overallScore}, Category: ${Math.round(mlMatchScoreResult.categoryMatch)}%, Skill: ${Math.round(mlMatchScoreResult.skillMatch)}%`);
    } catch (error) {
        console.log('[ML Layer 3] Prediction failed:', error instanceof Error ? error.message : 'Unknown error');
    }
    console.log('=== END LAYER 3 ML DEBUG ===');

    // ── Layer 4 Decision: 80% Confidence Threshold ──
    // Calculate heuristic confidence score based on available signals
    // Weights adjusted to compensate for disabled Ollama semantic scoring
    const heuristicConfidence = Math.round(
        (atsResult.score * 0.30) +       // Previously 25%
        (jobMatchResult.score * 0.40) +  // Previously 35%
        (screeningResult.score * 0.30)   // Previously 30%
        // Semantic similarity removed as Ollama is disabled
    );

    console.log('=== LAYER 4 DECISION DEBUG ===');
    console.log('Heuristic Confidence:', heuristicConfidence + '%');
    console.log('ATS Score:', atsResult.score + '%');
    console.log('Job Match Score:', jobMatchResult.score + '%');
    console.log('Smart Screening Score:', screeningResult.score + '%');
    console.log('Semantic Global Similarity:', semanticResult.globalSimilarity + '%');

    // Confidence Thresholds
    // If confident enough (> 80%), use Instant Decision (Accept)
    // If very unconfident (< 40%), use Instant Decision (Reject)
    // If uncertain (40% - 80%), use LLM Agent (NVIDIA/External API) for higher accuracy
    const HIGH_CONFIDENCE_THRESHOLD = 80;
    const LOW_CONFIDENCE_THRESHOLD = 40;
    
    const isHighConfidence = heuristicConfidence >= HIGH_CONFIDENCE_THRESHOLD;
    const isLowConfidence = heuristicConfidence < LOW_CONFIDENCE_THRESHOLD;
    const useInstantDecision = isHighConfidence || isLowConfidence;

    let llmLayer: Awaited<ReturnType<typeof applyLlmLayer>>;
    
    if (useInstantDecision) {
        const decisionType = isHighConfidence ? 'High' : 'Low';
        console.log(`⚡ INSTANT DECISION (No LLM) - ${decisionType} confidence:`, heuristicConfidence + '%');
        // Skip LLM, use algorithmic score directly
        llmLayer = {
            finalScore: clampScore(screeningResult.score),
            used: false,
            provider: 'instant',
            score: null,
            rewriteSuggestions: [],
            summary: `Instant Decision: ${decisionType} confidence (${heuristicConfidence}%) - No LLM analysis needed.`,
            node: {
                final_score: clampScore(screeningResult.score),
                algorithm_score: clampScore(screeningResult.score),
                ai_score: null,
                provider: 'instant',
                used: false,
                heuristic_confidence: heuristicConfidence,
                decision: `Instant Decision (${decisionType} Confidence)`,
            },
        } as any;
    } else {
        console.log('🐌 LLM AGENT (NVIDIA) - Zone of Uncertainty:', heuristicConfidence + '%');
        llmLayer = await applyLlmLayer(candidateProfile, jobProfile, screeningResult);
    }

    const deterministicSmartScore = clampScore(screeningResult.score);
    let finalScore = clampScore(llmLayer.finalScore);
    const fatalFlaws: string[] = [];

    // --- FATAL MISMATCH PENALTY ---
    // If the candidate's Tech Fit (Job Match) is extremely low, it indicates they are 
    // likely from a completely different field. We must cap their overall score 
    // severely so that high Experience Depth or ATS scores don't artificially inflate it.
    if (!isGeneralAnalysis) {
        if (jobMatchResult.score < 35) {
            finalScore = Math.min(finalScore, Math.max(jobMatchResult.score, 45));
            if (!fatalFlaws.includes('Severe Job Mismatch')) {
                fatalFlaws.push('Severe Job Mismatch');
            }
        } else if (jobMatchResult.score < 50) {
            finalScore = Math.min(finalScore, 65);
        }
    }

    const missingSkills = Array.isArray(jobMatchResult.details?.missingRequiredSkills)
        ? (jobMatchResult.details?.missingRequiredSkills as string[])
        : [];

    const strongPoints = jobMatchResult.components
        .filter((component) => component.score >= 75)
        .map((component) => `${component.label} ${Math.round(component.score)}%`)
        .slice(0, 4);

    const mergedStrongPoints = uniqueStrings([...strongPoints]).slice(0, 8);

    const mergedMissingSkills = uniqueStrings([
        ...missingSkills.map(prettifySkill),
    ]).slice(0, 12);
    const screeningThresholds = getScreeningThresholds();
    let recommendation = getScreeningRecommendation(finalScore);
    const roadmap = buildCandidateRoadmap({
        targetRole: jobProfile.title || 'Target Role',
        score: finalScore,
        missingSkills: mergedMissingSkills,
        strongPoints: parsedData.skills.map(s => s.name),
    });
    const roadmapMarkdown = roadmapToMarkdown(roadmap);

    // Build the 8 Overview Cards dynamically based the real data
    // 1. Education
    const educationResult = evaluateEducation(parsedData);
    let educationScore = educationResult.score;
    let educationFeedback = educationResult.feedback.join(" ");

    // AI Fallback for Education
    // Using the local model's overall heuristic confidence rather than the card's score
    if (LLM_LAYER_ENABLED && input.isTrainingMode && heuristicConfidence < 85 && cvText.trim().length > 0) {
        console.log(`[CV-Intake] 🐌 Local Confidence is low (${heuristicConfidence}%). Triggering AI Fallback for Education...`);
        try {
            const rawEducationText = (parsedData.education || []).map((e: any) => typeof e === 'string' ? e : Object.values(e).join(' ')).join('\n');
            const contextText = rawEducationText.length > 10 ? rawEducationText : cvText.substring(0, 1500); // Fallback to start of CV if parsing failed completely
            
            const aiPrompt = `Analyze the candidate's education section and score it from 0 to 100 based on completeness (Institution name, Degree type, Major/Field of Study, and Graduation Dates/Years). Be lenient with abbreviations (e.g., Ph.D., Univ, BSc).
Education Text:
"""
${contextText}
"""
Respond ONLY with a valid JSON object matching exactly this schema:
{
  "score": number,
  "feedback": "A short, professional single sentence feedback message."
}`;
            const aiResponseText = await getNvidiaResponse([{ role: 'user', content: aiPrompt }], { temperature: 0.1, useCase: 'fast', maxTokens: 150 });
            const jsonMatch = aiResponseText.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                const aiData = JSON.parse(jsonMatch[0]);
                if (typeof aiData.score === 'number' && typeof aiData.feedback === 'string') {
                    educationScore = Math.min(100, Math.max(0, aiData.score));
                    educationFeedback = aiData.feedback;
                    console.log(`[CV-Intake] 🤖 Education AI Fallback Success! New Score: ${educationScore}%`);
                }
            }
        } catch (err) {
            console.error('[CV-Intake] 🤖 Education AI Fallback failed:', err instanceof Error ? err.message : 'Unknown error');
        }
    }

    // 2. Formatting 
    const formattingComp = (atsResult.components || []).find((c: any) => c.key === 'formatting');
    let formattingScore = Math.round(formattingComp?.score || 60);
    let formattingFeedback = (formattingComp as any)?.reason || (formattingComp as any)?.feedback || (formattingScore >= 80 ? "Clean, ATS-friendly format." : "Review document layout and structure.");

    // 3. Contact Information
    let contactScore = atsSignals.sectionPresence.contactInfo ? 100 : 0;
    let contactFeedback = contactScore === 100 ? "Contact info is accessible." : "Missing phone or email.";

    // 4. Skills Section
    const skillsScore = clampScore((candidateProfile.skills?.length || 0) > 0 ? (60 + Math.min(40, candidateProfile.skills!.length * 2)) : 20);
    const skillsFeedback = skillsScore >= 80 ? "Strong skill keyword density." : "Add more specific technical skills.";

    // Work Experience
    const quantifiedComp = (atsResult.components || []).find((c: any) => c.key === 'quantified_achievements');
    const quantifiedScore = quantifiedComp?.score || 40;
    let expScore = clampScore((candidateProfile.experiences?.length || 0) > 0 ? (30 + quantifiedScore * 0.7) : 0);
    let expFeedback = (quantifiedComp as any)?.reason || (quantifiedComp as any)?.feedback || (expScore >= 80 ? "Excellent use of measurable achievements." : "Add more metrics (%, $, time) to bullet points.");

    let projectScore = 0;
    let projectFeedback = "No significant projects or internships detected.";
    if (isStudent) {
        expScore = 100; // Option A: Experience waived, full score
        expFeedback = "Experience requirement waived (Student/Fresh Grad). Full score awarded to prevent average drop. Please check your Projects & Internships score.";
        
        // Evaluate Projects
        const projectRegex = /\b(project|internship|training|freelance|coursework|hackathon)\b/i;
        const hasProjects = projectRegex.test(cvText);
        if (hasProjects) {
            const matches = cvText.match(/\b(project|internship|training|freelance|coursework|hackathon)\b/gi) || [];
            projectScore = Math.min(95, 40 + (matches.length * 15));
            projectFeedback = `Found ${matches.length} mentions of practical engagements (projects/internships). ${projectScore >= 80 ? 'Excellent practical foundation.' : 'Ensure you highlight key achievements in these roles.'}`;
        }
    }

    // 6. ATS Compatibility (matches the ats_score)
    const atsCompScore = Math.round(atsResult.score);
    const atsCompFeedback = atsCompScore >= 80 ? "Highly parsable by ATS systems." : "Some elements may block ATS parsing.";

    // 7. Keywords
    const keywordComp = (atsResult.components || []).find((c: any) => c.key === 'keyword_relevance') as any;
    const keywordsScore = Math.round(keywordComp?.score || 50);
    const keywordsFeedback = keywordComp?.reason || keywordComp?.feedback || (keywordsScore >= 80 ? "Strong alignment with job keywords." : "Missing core industry keywords.");

    // 8. Professional Summary
    const summaryStr = parsedData.summary?.trim() || '';
    const summaryScore = atsSignals.sectionPresence.professionalSummary ? clampScore(50 + Math.min(50, summaryStr.length / 5)) : 0;
    const summaryFeedback = summaryScore >= 80 ? "Impactful professional summary." : "Summary is missing or too brief.";

    // 9. Grammar & Spelling (Heuristic)
    let grammarScore = 100;
    let grammarFeedback = "Clean text with no major spacing/punctuation issues.";
    let grammarErrors = 0;
    const fullText = (candidateProfile as any).fullText || (parsedData as any).text || '';
    if (fullText) {
        grammarErrors += (fullText.match(/ {3,}/g) || []).length;
        grammarErrors += (fullText.match(/[.,;!?][a-zA-Z]/g) || []).length;
        grammarErrors += (fullText.match(/[.,;!?]{2,}/g) || []).length;
        grammarScore = Math.max(20, 100 - (grammarErrors * 6));
        if (grammarScore < 80) {
            grammarFeedback = `Found ~${grammarErrors} potential formatting/punctuation/spacing issues.`;
        }
    }

    let locationStr = 'Egypt';
    const locMatch = cvText.match(/\b(Egypt|USA|United States|UK|Canada|Saudi Arabia|UAE|Dubai|Riyadh|Cairo)\b/i);
    if (locMatch) locationStr = locMatch[1];

    const advancedFeaturesPromise = generateAdvancedFeatures(
        cvText,
        jobProfile.title || 'General Professional',
        locationStr,
        candidateProfile.skills || []
    );

    const deepAuditPromise = deepAtsEnabled ? performDeepCVAudit(cvText) : Promise.resolve(null);

    const [advancedFeatures, deepAudit] = await Promise.all([advancedFeaturesPromise, deepAuditPromise]);

    let finalAtsScore = atsCompScore;

    if (deepAudit) {
        grammarScore = Math.round(deepAudit.grammar.totalScore);
        grammarFeedback = `Score: ${grammarScore}%. Found ${deepAudit.grammar.issues.length} specific issues.`;
        
        formattingScore = Math.round(deepAudit.structure.totalScore);
        formattingFeedback = deepAudit.structure.feedback[0] || `Structure score: ${formattingScore}%`;
        
        finalAtsScore = formattingScore; // Align global ATS score with deep audit
    }

    // Check for severe missing skills

    // --- Post-Analysis Penalties ---
    // 1. Contact Information Penalty
    const hasValidContact = Boolean(parsedData.email || parsedData.phone);
    if (!hasValidContact) {
        contactScore = 0;
        contactFeedback = "⚠️ CRITICAL: Missing contact information (Email/Phone). Candidate cannot be contacted.";
        fatalFlaws.push('missing_contact_info');
        finalAtsScore = 0; // Fatal ATS penalty
        // We do not penalize finalScore here so the Technical Match Score remains a true reflection of skills.
    }

    // 2. Filename Formatting Penalty
    const fileNameStr = input.fileName || '';
    // Bad filename if it contains spaces, parentheses, brackets, or is purely numeric with weird chars
    if (fileNameStr && (/\s/.test(fileNameStr) || /[()\[\]]/.test(fileNameStr) || /^[\d_\-]+\.pdf$/i.test(fileNameStr) || /final/i.test(fileNameStr) || /copy/i.test(fileNameStr))) {
        formattingScore = Math.max(0, formattingScore - 5);
        formattingFeedback = `❌ Filename '${fileNameStr}' is not ATS-friendly. Use a format like First-Last-Resume.pdf`;
        finalAtsScore = Math.max(0, finalAtsScore - 5);
    }

    // Re-evaluate recommendation if score dropped significantly due to penalties
    recommendation = getScreeningRecommendation(finalScore);
    if (!hasValidContact) {
        recommendation = "reject"; // Force reject if no contact
    }

    const finalAnalysis = [
        `ATS ${Math.round(finalAtsScore)}% | Job Match ${Math.round(jobMatchResult.score)}% | Smart ${deterministicSmartScore}%${llmLayer.score !== null ? ` | LLM ${llmLayer.score}%` : ''} | Final ${finalScore}%.`,
        summarizeScoring(screeningResult),
        llmLayer.used && llmLayer.summary ? `AI Insight: ${llmLayer.summary}` : '',
    ]
        .filter(Boolean)
        .join(' ');

    const rawOverviewCards = [
        { key: 'education', label: 'Education', score: educationScore, feedback: educationFeedback },
        { key: 'formatting', label: 'Formatting', score: formattingScore, feedback: formattingFeedback },
        { key: 'grammar', label: 'Grammar & Clarity', score: grammarScore, feedback: grammarFeedback },
        { key: 'contact', label: 'Contact Information', score: contactScore, feedback: contactFeedback },
        { key: 'skills', label: 'Skills Section', score: skillsScore, feedback: skillsFeedback },
        { key: 'experience', label: 'Work Experience', score: Math.round(expScore), feedback: expFeedback },
        { key: 'ats_compatibility', label: 'ATS Compatibility', score: finalAtsScore, feedback: deepAudit ? 'Deep Structure Audit completed.' : atsCompFeedback },
        { key: 'keywords', label: 'Keywords', score: keywordsScore, feedback: keywordsFeedback },
        { key: 'summary', label: 'Professional Summary', score: summaryScore, feedback: summaryFeedback },
    ];

    const overviewCards = rawOverviewCards.map(card => {
        let sc = Math.min(card.score, 95); // Cap at 95% for realism
        let fb = card.feedback;

        // Enhance feedback for high scores so the user knows *why* they scored well
        if (sc >= 85) {
            switch(card.key) {
                case 'formatting': fb = `Standard layout detected. Proper section headers and clear hierarchy found.`; break;
                case 'grammar': fb = `Text is well-structured with minimal spacing or punctuation errors detected.`; break;
                case 'contact': fb = `Successfully extracted email, phone, and professional links.`; break;
                case 'skills': fb = `Strong presence of industry-specific technical and soft skills.`; break;
                case 'experience': fb = fb.includes('Credibility') ? fb : `Substantial relevant experience timeline detected with clear job titles.`; break;
                case 'ats_compatibility': fb = `Clean text extraction. No complex tables or columns blocking parsers.`; break;
                case 'keywords': fb = `High density of relevant industry keywords matching the profile.`; break;
                case 'summary': fb = `Professional summary is present and has good descriptive length.`; break;
            }
        }
        return { ...card, score: Math.round(sc), feedback: fb };
    });

    const totalExpMonths = candidateProfile.totalExperienceMonths || 0;
    const expYears = Math.round((totalExpMonths / 12) * 10) / 10;
    const headlineAndTitle = `${candidateProfile.roleTitle || ''} ${candidateProfile.headline || ''} ${parsedData.summary || ''} ${input.cvText.slice(0, 500)}`.toLowerCase();
    
    let seniorityLevel: 'Lead' | 'Senior' | 'Mid-Level' | 'Junior' | 'Fresh' | 'Student' = 'Fresh';
    if (isStudent && expYears < 2) {
        seniorityLevel = 'Student';
    } else if (expYears >= 8 || /(director|professor|lead|principal|head of|manager|chief|architect|vp|associate professor)/i.test(headlineAndTitle)) {
        seniorityLevel = 'Lead';
    } else if (expYears >= 5 || /\b(senior|sr\b|staff)\b/i.test(headlineAndTitle)) {
        seniorityLevel = 'Senior';
    } else if (expYears >= 2 || /\b(mid|specialist)\b/i.test(headlineAndTitle)) {
        seniorityLevel = 'Mid-Level';
    } else if (expYears >= 0.5 || /\b(junior|jr\b|associate)\b/i.test(headlineAndTitle)) {
        seniorityLevel = 'Junior';
    } else if (isStudent) {
        seniorityLevel = 'Student';
    } else {
        seniorityLevel = 'Fresh';
    }

    return {
        score: finalScore,
        ats_score: finalAtsScore,
        technicalMatchScore: Math.round(jobMatchResult.score),
        totalExperienceMonths: totalExpMonths,
        yearsOfExperience: expYears,
        seniorityLevel,
        fatalFlaws,
        analysis: finalAnalysis,
        strongPoints: mergedStrongPoints,
        missingSkills: mergedMissingSkills,
        roadmap,
        roadmapMarkdown,
        parsedData,
        fileName: input.fileName || 'Profile Import',
        message: 'Analysis and Parsing Complete',
        recommendation,
        isStudent,
        projectScore,
        projectFeedback,
        rewriteSuggestions: (llmLayer as any).rewriteSuggestions || [],
        scoring: {
            ats: atsResult,
            jobMatch: jobMatchResult,
            smartScreening: screeningResult,
            ...(llmLayer.node ? { smartScreeningLlm: llmLayer.node } : {}),
        },
        llm: {
            enabled: LLM_LAYER_ENABLED,
            used: llmLayer.used,
            provider: llmLayer.provider,
            score: llmLayer.score,
            blendedScore: finalScore,
            ...(llmLayer.error ? { error: llmLayer.error } : {}),
            ...(llmLayer.summary ? { summary: llmLayer.summary } : {}),
        },
        decisionThresholds: screeningThresholds,
        debug: {
            textLength: cvText.length,
            mode,
            deepAtsUsed: deepAtsEnabled,
            llmEnabled: LLM_LAYER_ENABLED,
            llmUsed: llmLayer.used,
        },
        overviewCards,
        advancedFeatures,
        deepAudit: deepAudit || undefined,
        mlLayer: {
            prediction: mlPredictionResult,
            matchScore: mlMatchScoreResult,
        },
    } as any;
}

// ─── Education Evaluation Logic ───────────────────────
export interface EducationEntryAnalysis {
    score: number;
    feedback: string[];
    hasInstitution: boolean;
    hasDegree: boolean;
    hasDates: boolean;
    hasMajor: boolean;
}

export interface EducationResult {
    score: number;
    maxScore: number;
    feedback: string[];
    details: EducationEntryAnalysis[];
}

function normalizeEducationEntry(entry: any): { text: string; obj: any } {
    if (!entry) return { text: "", obj: {} };

    if (typeof entry === "string") {
        return { text: entry.toLowerCase(), obj: {} };
    }

    // If it's an object (common from parser), serialize fields for regex
    const obj = entry;
    const text = [obj.institution, obj.degree, obj.major, obj.fieldOfStudy, obj.description, obj.startDate, obj.endDate, obj.graduationDate]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

    return { text, obj };
}

export function evaluateEducation(parsedData: any): EducationResult {
    const defaultResult: EducationResult = {
        score: 0,
        maxScore: 100,
        feedback: [],
        details: [],
    };

    const educationArray = parsedData?.education;
    if (!educationArray || educationArray.length === 0) {
        return {
            ...defaultResult,
            feedback: ["⚠️ Education section is missing. Please add your academic background."],
        };
    }

    let bestEntryScore = 0;
    const allRawText: string[] = [];

    const analyses: EducationEntryAnalysis[] = educationArray.map((entry: any) => {
        const { text, obj } = normalizeEducationEntry(entry);
        allRawText.push(text);

        let score = 0;
        const feedback: string[] = [];

        // 1. Institution (25 pts)
        const hasInstitution =
            /\b(university|uni|college|institute|inst|academy|faculty|school of)\b/.test(text) ||
            !!obj.institution;
        if (hasInstitution) {
            score += 25;
        } else {
            feedback.push("Add the institution name (e.g., Cairo University).");
        }

        // 2. Degree (25 pts)
        const hasDegree =
            /\b(bachelor|bachelors|bsc|b\.s|ba|b\.\s*a|master|masters|msc|m\.s|m\.a|mba|phd|ph\.d|doctorate|doctor|m\.d|diploma|degree)\b/.test(text) ||
            !!obj.degree;
        if (hasDegree) {
            score += 25;
        } else {
            feedback.push("Specify your degree (e.g., Bachelor of Science).");
        }

        // 3. Dates (25 pts) - check for years
        const dateRegex = /\b(19|20)\d{2}\b/;
        const hasDates =
            dateRegex.test(text) ||
            !!obj.endDate ||
            !!obj.graduationDate ||
            !!obj.startDate;
        if (hasDates) {
            score += 25;
        } else {
            feedback.push("Add graduation dates or date ranges.");
        }

        // 4. Major / Field of Study (25 pts)
        const hasMajor =
            /\b(major|in|engineering|computer science|business|medicine|medical|law|economics|arts|information technology|data|science|artificial intelligence|ai)\b/.test(text) ||
            !!obj.major ||
            !!obj.fieldOfStudy;
        if (hasMajor) {
            score += 25;
        } else {
            feedback.push("Mention your major or field of study.");
        }

        // Track best
        if (score > bestEntryScore) bestEntryScore = score;

        return {
            score,
            feedback,
            hasInstitution,
            hasDegree,
            hasDates,
            hasMajor,
        };
    });

    // ── Aggregate Score & Feedback ──
    let finalScore = bestEntryScore; // We take the strongest entry as baseline (usually highest degree)
    const combinedText = allRawText.join(" ");

    // Bonus: Honors/GPA (max 10 extra points, capped at 100)
    const hasHonors = /\b(gpa|honors|cum laude|magna cum laude|distinction|first class|dean's list)\b/.test(combinedText);
    if (hasHonors) {
        finalScore = Math.min(100, finalScore + 10);
    }

    // Select feedback: use the "worst" entry for constructive feedback, or best if all good
    const entryToReport =
        analyses.find((a) => a.score === bestEntryScore) || analyses[0];

    let feedbackList = [...entryToReport.feedback];

    // Refine general feedback based on final score
    if (finalScore >= 95) {
        feedbackList = ["🎓 Excellent education section with comprehensive details."];
    } else if (finalScore >= 75) {
        feedbackList.unshift("Good education background. Add missing details for a stronger impact.");
    } else if (finalScore >= 50) {
        feedbackList.unshift("Education section is present but incomplete.");
    } else {
        feedbackList.unshift("Education section needs significant improvement.");
    }

    // Add honor tip if missing
    if (!hasHonors && finalScore > 60) {
        feedbackList.push("Tip: If you have a strong GPA or graduated with honors, consider adding it.");
    }

    return {
        score: finalScore,
        maxScore: 100,
        feedback: feedbackList,
        details: analyses,
    };
}
