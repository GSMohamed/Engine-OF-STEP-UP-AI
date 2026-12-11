import { createAdminSupabaseClient } from '@/lib/supabase-admin';
import { getNvidiaResponse } from '@/lib/nvidia';

export class KnowledgeTracker {
    /**
     * Legacy method: Extracts skills from already parsed JSON.
     * Kept for backwards compatibility or fast fallbacks.
     */
    static async learnFromCV(parsedData: any) {
        const skillsRaw = parsedData?.sections?.skills || parsedData?.skills;
        let rawSkills: string[] = [];

        if (Array.isArray(skillsRaw)) {
            rawSkills = skillsRaw.map(s => String(s).trim()).filter(s => s.length > 1 && s.length < 60);
        } else if (typeof skillsRaw === 'string' && skillsRaw.trim()) {
            rawSkills = skillsRaw
                .split(/[\n,;•|]/)
                .map((s: string) => s.replace(/[-*•]/g, '').trim())
                .filter((s: string) => s.length > 1 && s.length < 60);
        }

        if (rawSkills.length > 0) {
            await this.upsertEntities('skill', rawSkills);
        }
    }

    /**
     * Advanced method: Uses NVIDIA AI to read raw CV text and intelligently categorize entities.
     */
    static async analyzeAndLearnFromText(cvText: string) {
        if (!cvText || cvText.length < 100) return;

        try {
            console.log(`[AI TRAINING] Analyzing ${cvText.length} characters of CV text for knowledge extraction...`);
            
            // Limit text size to save tokens/time (first 4000 chars is usually enough for skills/titles)
            const textToAnalyze = cvText.slice(0, 4000);

            const prompt = `You are an expert HR data extraction AI. 
Analyze the following CV text and extract key professional entities.
Respond ONLY with a valid JSON object matching this exact structure, with no markdown formatting or other text:
{
  "skills": ["List of technical and soft skills"],
  "job_titles": ["List of distinct job titles or roles held"],
  "industries": ["List of industries or business sectors mentioned (e.g., Healthcare, FinTech, Construction)"]
}
Keep entities concise (1-4 words max). Exclude generic words like "worker", "employee", "teamwork".
If you cannot find entities for a category, return an empty array for it.

CV Text to analyze:
${textToAnalyze}`;

            const responseText = await getNvidiaResponse(
                [{ role: 'system', content: prompt }],
                { useCase: 'extraction', temperature: 0.1, maxTokens: 1024 }
            );

            console.log(`[AI TRAINING] NVIDIA Response text:`, responseText);

            // Clean up the response in case the model ignored the "no markdown" rule
            const cleanedJson = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
            
            let extracted: any = { skills: [], job_titles: [], industries: [] };
            try {
                extracted = JSON.parse(cleanedJson);
                console.log(`[AI TRAINING] Extracted Data:`, extracted);
            } catch (p) {
                console.error("[AI TRAINING ERROR] JSON Parse failed for AI response:", cleanedJson);
                return;
            }

            // Upsert each category
            if (Array.isArray(extracted.skills) && extracted.skills.length > 0) {
                console.log(`[AI TRAINING] Found ${extracted.skills.length} skills`);
                await this.upsertEntities('skill', extracted.skills);
            }
            if (Array.isArray(extracted.job_titles) && extracted.job_titles.length > 0) {
                console.log(`[AI TRAINING] Found ${extracted.job_titles.length} job titles`);
                await this.upsertEntities('job_title', extracted.job_titles);
            }
            if (Array.isArray(extracted.industries) && extracted.industries.length > 0) {
                console.log(`[AI TRAINING] Found ${extracted.industries.length} industries`);
                await this.upsertEntities('industry', extracted.industries);
            }

            console.log(`[AI TRAINING] Successfully learned new market data via AI categorization.`);
        } catch (error) {
            console.error("[AI TRAINING ERROR] Failed AI knowledge extraction:", error);
            // We don't throw here because this is a background learning process
        }
    }

    /**
     * Helper method to batch upsert entities into the knowledge base.
     */
    private static async upsertEntities(entityType: 'skill' | 'job_title' | 'industry', rawItems: string[]) {
        // Clean and deduplicate
        const validItems = rawItems
            .map(s => String(s).trim())
            .filter(s => s.length > 1 && s.length < 60);
        
        const uniqueItems = Array.from(new Set(validItems.map(s => s.toLowerCase())));
        
        if (uniqueItems.length === 0) return;

        try {
            const supabase = createAdminSupabaseClient();
            
            for (const item of uniqueItems) {
                const { data: existing } = await supabase
                    .from('ai_knowledge_base')
                    .select('id, frequency')
                    .eq('entity_type', entityType)
                    .eq('entity_name', item)
                    .maybeSingle();

                if (existing) {
                    console.log(`[AI TRAINING] Updating frequency for ${entityType}: ${item} (${existing.frequency} -> ${existing.frequency + 1})`);
                    await supabase
                        .from('ai_knowledge_base')
                        .update({ 
                            frequency: (existing.frequency || 1) + 1,
                            last_seen_at: new Date().toISOString()
                        })
                        .eq('id', existing.id);
                } else {
                    console.log(`[AI TRAINING] Inserting new ${entityType}: ${item}`);
                    await supabase
                        .from('ai_knowledge_base')
                        .insert({
                            entity_type: entityType,
                            entity_name: item,
                            frequency: 1,
                            last_seen_at: new Date().toISOString()
                        });
                }
            }
        } catch (error) {
            console.error(`[AI TRAINING ERROR] DB upsert failed for ${entityType}:`, error);
        }
    }
}
