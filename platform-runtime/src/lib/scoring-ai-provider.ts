import type { AIEvaluationResponse, AIEngineProvider } from 'matchhire-scoring-module';
import { callNvidiaChatCompletion } from '@/lib/nvidia';

function normalizeSeniority(value: string): AIEvaluationResponse['seniority_level'] {
    const normalized = String(value || '').toLowerCase().trim();
    if (normalized === 'junior' || normalized === 'mid' || normalized === 'senior' || normalized === 'expert') {
        return normalized;
    }
    return 'mid';
}

function toStringArray(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    return value
        .map((item) => String(item || '').trim())
        .filter(Boolean)
        .slice(0, 5);
}

function parseResponse(text: string): AIEvaluationResponse {
    const cleanText = String(text || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    const jsonMatch = cleanText.match(/\{[\s\S]*\}/);
    const sanitizedJson = jsonMatch ? jsonMatch[0].replace(/[\n\r\t]/g, ' ') : '{}';
    const parsed = jsonMatch ? JSON.parse(sanitizedJson) as Record<string, unknown> : {};

    const aiScore = Number(parsed.ai_score);
    return {
        ai_score: Number.isFinite(aiScore) ? Math.max(0, Math.min(100, Math.round(aiScore))) : 50,
        implicit_skills: toStringArray(parsed.implicit_skills),
        seniority_level: normalizeSeniority(String(parsed.seniority_level || 'mid')),
        impact_analysis: String(parsed.impact_analysis || '').trim() || 'No impact analysis provided.',
        executive_summary: String(parsed.executive_summary || '').trim() || 'No executive summary provided.',
        rewrite_suggestions: Array.isArray(parsed.rewrite_suggestions) ? parsed.rewrite_suggestions as any : [],
    };
}

export class NvidiaReasoningAIProvider implements AIEngineProvider {
    async evaluate(prompt: string, systemInstruction: string): Promise<AIEvaluationResponse> {
        const text = await callNvidiaChatCompletion(
            [
                { role: 'system', content: systemInstruction },
                { role: 'user', content: prompt },
            ],
            {
                // Best-fit route for deep evaluation; uses NVIDIA_API_KEY_REASONING if set,
                // otherwise falls back to NVIDIA_API_KEY from .env.local.
                useCase: 'reasoning',
                temperature: 0.2,
                topP: 0.85,
                maxTokens: 900,
                timeoutMs: Math.max(2500, Number(process.env.JOB_MATCH_AI_TIMEOUT_MS || 30000)),
            },
        );

        return parseResponse(text);
    }
}
