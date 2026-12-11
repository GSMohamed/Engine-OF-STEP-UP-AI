// ⚡ AI Fallback: Judge-only (cheap, fast)
// We send the PRE-COMPUTED report, not the raw CV text.

export interface AiJudgeResult {
  verdict: 'trust_local' | 'override_local';
  adjustedScore?: number;
  reasoning: string;
}

export async function aiFallbackResolver(
  localReport: any,
  jobDescription: string,
  openaiApiKey: string
): Promise<AiJudgeResult> {
  const system = `You are a senior recruiting analyst. You receive a LOCAL computed report (not raw text). Based on this data, decide if the local score is realistic. Output ONLY JSON: { "verdict": "trust_local"|"override_local", "adjustedScore": number 0-100, "reasoning": "string" }. If local seems accurate, trust it. If local is clearly wrong (e.g., score >80 but 80% skills missing), override it with a realistic score.`;

  const prompt = `
LOCAL REPORT:
- Local Score: ${localReport.score?.totalScore ?? 'N/A'}
- Grade: ${localReport.score?.grade ?? 'N/A'}
- Matched: ${(localReport.keywords?.matched ?? []).slice(0, 10).join(', ')}
- Missing: ${(localReport.keywords?.missing ?? []).slice(0, 10).join(', ')}
- Preferred Matched: ${(localReport.keywords?.preferredMatched ?? []).join(', ')}
- Years Experience: ${localReport.yearsOfExperience ?? 'N/A'}
- Bridge Score: ${localReport.ruleBasedBridge?.score ?? 'N/A'}
- Domain Clarity: ${localReport.domainClarityLabel ?? 'N/A'} (${localReport.domainClarityScore ?? 'N/A'})

JD SNIPPET: ${jobDescription.slice(0, 400)}

Instructions:
1. Trust local if domain is clear and match percent >40%.
2. Override if score seems inflated (e.g. high grade with many critical missing skills).
3. Return only valid JSON.
`;

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${openaiApiKey}`
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini', // cheapest fast model
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: prompt }
        ]
      })
    });
    if (!res.ok) throw new Error('AI API error');
    const data = await res.json();
    const content = JSON.parse(data.choices?.[0]?.message?.content || '{}');
    return {
      verdict: content.verdict === 'override_local' ? 'override_local' : 'trust_local',
      adjustedScore: typeof content.adjustedScore === 'number' ? Math.max(0, Math.min(100, content.adjustedScore)) : undefined,
      reasoning: content.reasoning || 'No reasoning provided'
    };
  } catch (e) {
    return { verdict: 'trust_local', reasoning: 'AI fallback failed; trusting local' };
  }
}
