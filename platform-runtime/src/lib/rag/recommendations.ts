/**
 * RAG Recommendations - Dynamic skill gap recommendations
 * Uses ChromaDB to find missing skills and generate suggestions
 */

import { searchSimilarSkills, getSkillsByTrack } from './chroma-client';
import { matchSkillsSemantically } from '@/lib/semantic/skill-matcher';

export interface Recommendation {
  type: 'skill_gap' | 'missing_keyword' | 'experience_gap' | 'education_gap';
  skill?: string;
  importance: 'high' | 'medium' | 'low';
  suggestion: string;
  sample_sentence: string;
  similar_skills?: Array<{ skill: string; similarity: number }>;
}

export async function generateRecommendations(
  cvSkills: string[],
  targetTrackId: number,
  cvExperience: number = 0
): Promise<Recommendation[]> {
  const recommendations: Recommendation[] = [];
  
  // 1. Get required skills for the target track
  const requiredSkills = await getSkillsByTrack(targetTrackId);
  
  if (requiredSkills.length === 0) {
    console.log('[Recommendations] No required skills found for track:', targetTrackId);
    return recommendations;
  }
  
  // 2. Find missing skills using semantic matching
  const matchResult = await matchSkillsSemantically(cvSkills, requiredSkills);
  
  // 3. Generate recommendations for missing skills with deduplication and seniority-awareness
  const seenSkills = new Set<string>();
  
  for (const missingSkill of matchResult.missing) {
    const norm = missingSkill.toLowerCase().trim();
    if (seenSkills.has(norm)) continue;
    seenSkills.add(norm);

    if (recommendations.length >= 5) break;

    // Find similar skills in the database
    const similarSkills = await searchSimilarSkills(missingSkill, 3);
    
    const suggestionText = cvExperience < 2
      ? `Strengthen your foundational profile by learning "${missingSkill}"`
      : `Consider incorporating "${missingSkill}" to demonstrate advanced technical depth`;

    recommendations.push({
      type: 'skill_gap',
      skill: missingSkill,
      importance: 'high',
      suggestion: suggestionText,
      sample_sentence: generateSampleSentence(missingSkill, cvExperience),
      similar_skills: similarSkills.map(s => ({ skill: s.skill, similarity: s.similarity }))
    });
  }
  
  // 4. Experience gap recommendations
  if (cvExperience < 2) {
    recommendations.push({
      type: 'experience_gap',
      importance: 'medium',
      suggestion: 'Highlight more practical projects or internships to demonstrate hands-on experience',
      sample_sentence: 'Developed and deployed [project] using [technologies], achieving [specific outcome]'
    });
  }
  
  // 5. Sort by importance
  recommendations.sort((a, b) => {
    const importanceOrder = { high: 0, medium: 1, low: 2 };
    return importanceOrder[a.importance] - importanceOrder[b.importance];
  });
  
  return recommendations.slice(0, 5); // Return top 5 recommendations
}

function generateSampleSentence(skill: string, experienceYears: number = 0): string {
  if (experienceYears >= 5) {
    return `Architected and scaled solutions with ${skill}, driving architectural reliability and boosting engineering throughput.`;
  }

  const templates: { [key: string]: string } = {
    'Python': 'Developed Python applications using Pandas and NumPy for data analysis, processing 1M+ records daily',
    'SQL': 'Optimized SQL queries reducing execution time by 40% and improving database performance',
    'React': 'Built responsive React components with TypeScript and hooks, improving UI performance by 25%',
    'Node.js': 'Developed scalable Node.js microservices handling 10K+ concurrent requests',
    'Power BI': 'Created interactive Power BI dashboards for executive reporting, reducing report generation time by 60%',
    'Docker': 'Containerized applications using Docker, improving deployment consistency and reducing setup time by 50%',
    'Kubernetes': 'Deployed and maintained containerized workloads on Kubernetes with high availability',
    'AWS': 'Utilized AWS cloud services for deploying scalable web applications with automated monitoring'
  };
  
  return templates[skill] || `Utilized ${skill} in multiple projects to deliver measurable business value and improve team efficiency`;
}

export async function getSkillGapAnalysis(
  cvSkills: string[],
  targetTrackId: number
): Promise<{
  matched_skills: Array<{ cv: string; required: string; similarity: number }>;
  missing_skills: string[];
  match_percentage: number;
  recommendations: Recommendation[];
}> {
  const requiredSkills = await getSkillsByTrack(targetTrackId);
  
  const matchResult = await matchSkillsSemantically(cvSkills, requiredSkills);
  const recommendations = await generateRecommendations(cvSkills, targetTrackId);
  
  return {
    matched_skills: matchResult.matched,
    missing_skills: matchResult.missing,
    match_percentage: matchResult.match_ratio * 100,
    recommendations
  };
}
