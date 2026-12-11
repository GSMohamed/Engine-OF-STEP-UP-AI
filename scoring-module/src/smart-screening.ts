import type {
    AIEvaluationResponse,
    AIEngineProvider,
    CandidateProfileInput,
    JobProfileInput,
    ScoreResult,
    SmartScreeningResult,
} from './types';
import { clamp, round } from './utils/math';

export class SmartScreeningModule {
    private readonly aiProvider: AIEngineProvider;

    constructor(aiProvider: AIEngineProvider) {
        this.aiProvider = aiProvider;
    }

    async evaluateCandidate(
        candidate: CandidateProfileInput,
        job: JobProfileInput,
        algoResult: ScoreResult,
    ): Promise<SmartScreeningResult> {
        const candidateContext = {
            role: candidate.roleTitle || candidate.headline,
            experience_years: Math.round((candidate.totalExperienceMonths || 0) / 12),
            achievements: candidate.experiences?.flatMap((exp) => exp.achievements || []) || [],
            projects: candidate.projects?.map((project) => project.name).filter(Boolean) || [],
        };

        const jobContext = {
            title: job.title,
            description: job.description,
            core_requirements: job.requiredSkills,
        };

        const systemInstruction = `
You are an elite, hyper-intelligent Technical Recruiter AI for top companies.
Your task is to analyze candidate achievements against job requirements.
DO NOT perform basic keyword matching (this is already done).

[MULTILINGUAL/ARABIC RULES]
- Evaluate Arabic CVs and Job Descriptions as naturally as English.
- If Arabic text has RTL PDF extraction artifacts (reversed word sequences), mentally reconstruct the meaning silently without penalizing the candidate.
- Ensure all final JSON output values (skills, summaries) are translated to strictly English.

FOCUS ONLY on:
1. Contextual Impact: Are the achievements quantitative, highly complex, or routine?
2. Implicit Knowledge: What advanced skills did they use to achieve this, even if not listed?
3. Real Seniority: Does the phrasing and scope reflect a junior or an expert?

OUTPUT STRICT JSON ONLY MATCHING THIS SCHEMA:
{
  "ai_score": number (0-100, purely based on achievement quality and depth),
  "implicit_skills": string[] (max 5 hidden skills inferred from work - IN ENGLISH),
  "seniority_level": "junior" | "mid" | "senior" | "expert",
  "impact_analysis": string (1 concise sentence explaining the score - IN ENGLISH),
  "executive_summary": string (2 sentences: why hire or reject - IN ENGLISH),
  "rewrite_suggestions": [
     { "original_text": "string", "improved_text": "string (add dummy metric if needed or improve clarity)", "reason": "string" }
  ] (ALWAYS return 3-5 suggestions, pick the weakest candidate sentences/achievements and heavily improve them to sound professional and quantified in English)
}`;

        const userPrompt = `
JOB CONTEXT:
Title: ${jobContext.title}
Core Requirements: ${jobContext.core_requirements?.join(', ')}

CANDIDATE EVIDENCE:
Role: ${candidateContext.role}
Years: ${candidateContext.experience_years}
Achievements: ${JSON.stringify(candidateContext.achievements)}
Projects: ${JSON.stringify(candidateContext.projects)}

Analyze the true depth of the evidence and return the JSON.
`;

        let aiAnalysis: AIEvaluationResponse;
        try {
            aiAnalysis = await this.aiProvider.evaluate(userPrompt, systemInstruction);
        } catch {
            aiAnalysis = {
                ai_score: algoResult.score,
                implicit_skills: [],
                seniority_level: 'mid',
                impact_analysis: 'AI evaluation failed.',
                executive_summary: 'Fallback to algorithmic evaluation.',
            };
        }

        const final_score = round(clamp((algoResult.score * 0.60) + (aiAnalysis.ai_score * 0.40), 0, 100));

        return {
            final_score,
            algorithm_result: algoResult,
            ai_analysis: aiAnalysis,
        };
    }
}
