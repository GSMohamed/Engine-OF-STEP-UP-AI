/**
 * Semantic Skill Matcher
 * Uses all-MiniLM-L6-v2 for semantic similarity between CV skills and job requirements
 */

import { getEmbeddings, cosineSimilarity } from '@/lib/embeddings-local';
import { lookupTechSkill } from '@/lib/semantic/tech-ontology';

export interface SkillMatchResult {
  matched: Array<{ cv: string; required: string; similarity: number }>;
  missing: string[];
  match_ratio: number;
  confidence: number;
}

const SIMILARITY_THRESHOLD = 0.68;

// Cache for skill embeddings
const skillEmbeddingCache = new Map<string, number[]>();

export async function getSkillEmbedding(skill: string): Promise<number[]> {
  const normalized = skill.toLowerCase().trim();
  if (skillEmbeddingCache.has(normalized)) {
    return skillEmbeddingCache.get(normalized)!;
  }
  
  const embedding = await getEmbeddings(skill);
  skillEmbeddingCache.set(normalized, embedding);
  return embedding;
}

// Tech concepts & tool synonyms dictionary for realistic industry mapping
const CONCEPT_MAPPINGS: Record<string, string[]> = {
  'data visualization & dashboarding': ['power bi', 'tableau', 'looker', 'data visualization', 'dashboards', 'dashboarding', 'metabase', 'matplotlib', 'seaborn'],
  'python for data analysis': ['python', 'pandas', 'numpy', 'scipy', 'jupyter', 'python3'],
  'excel advanced functions': ['excel', 'advanced excel', 'spreadsheets', 'vlookup', 'pivot tables', 'google sheets'],
  'sql querying & optimization': ['sql', 'mysql', 'postgresql', 'postgres', 'tsql', 'plsql', 'sqlite', 'sql querying'],
  'descriptive & inferential statistics': ['statistics', 'statistical analysis', 'probability', 'hypothesis testing', 'eda', 'inferential statistics'],
  'etl basics': ['etl', 'etl pipelines', 'data pipelines', 'ssis', 'data extraction', 'data warehousing', 'data modeling'],
  'data cleaning & preparation': ['data cleaning', 'data preparation', 'data wrangling', 'data preprocessing', 'pandas'],
  'exploratory data analysis': ['exploratory data analysis', 'eda', 'data exploration'],
  'a/b test analysis': ['a/b testing', 'ab testing', 'a/b test', 'experimentation'],
  'containerization': ['docker', 'containers', 'containerized', 'podman'],
  'ci/cd for machine learning': ['ci/cd', 'github actions', 'jenkins', 'gitlab ci', 'mlops'],
  'model deployment': ['fastapi', 'flask', 'triton', 'torchserve', 'model serving', 'deployment'],
  'cloud computing': ['aws', 'azure', 'gcp', 'google cloud', 'cloud architecture'],
  'api development': ['rest api', 'fastapi', 'express', 'django', 'graphql', 'api design']
};

function checkDirectMatch(cvSkill: string, reqSkill: string): number | null {
  const cv = cvSkill.toLowerCase().trim();
  const req = reqSkill.toLowerCase().trim();

  // Exact match
  if (cv === req) return 1.0;

  // Tech Ontology canonical resolution (English-only)
  const cvCanonical = lookupTechSkill(cv);
  const reqCanonical = lookupTechSkill(req);
  if (cvCanonical && reqCanonical && cvCanonical === reqCanonical) {
    return 0.98;
  }
  if (cvCanonical && (req === cvCanonical || req.includes(cvCanonical))) {
    return 0.96;
  }
  if (reqCanonical && (cv === reqCanonical || cv.includes(reqCanonical))) {
    return 0.96;
  }

  // Concept mapping check
  for (const [concept, keywords] of Object.entries(CONCEPT_MAPPINGS)) {
    if (req.includes(concept) || concept.includes(req)) {
      if (keywords.some(k => cv === k || cv.includes(k) || k.includes(cv))) {
        return 0.95;
      }
    }
  }

  // Substring or token overlap (e.g. 'python' in 'python for data analysis')
  const reqWords = req.split(/[\s,&/]+/).filter(w => w.length >= 3 && !['for', 'and', 'the', 'with', 'basics'].includes(w));
  const cvWords = cv.split(/[\s,&/]+/).filter(w => w.length >= 3 && !['for', 'and', 'the', 'with', 'basics'].includes(w));

  const hasWordOverlap = cvWords.some(cw => reqWords.includes(cw));
  if (hasWordOverlap) return 0.90;

  return null;
}

export async function matchSkillsSemantically(
  cvSkills: string[],
  requiredSkills: string[],
  threshold: number = SIMILARITY_THRESHOLD
): Promise<SkillMatchResult> {
  const matched: Array<{ cv: string; required: string; similarity: number }> = [];
  const missing: string[] = [];
  
  for (const reqSkill of requiredSkills) {
    let bestMatch: { cv: string; similarity: number } | null = null;
    
    // 1. First check direct / concept / token overlap match
    for (const cvSkill of cvSkills) {
      const directSim = checkDirectMatch(cvSkill, reqSkill);
      if (directSim !== null) {
        if (!bestMatch || directSim > bestMatch.similarity) {
          bestMatch = { cv: cvSkill, similarity: directSim };
        }
      }
    }
    
    // 2. If not matched, fallback to semantic embeddings
    if (!bestMatch) {
      for (const cvSkill of cvSkills) {
        try {
          const cvEmbed = await getSkillEmbedding(cvSkill);
          const reqEmbed = await getSkillEmbedding(reqSkill);
          
          const similarity = cosineSimilarity(cvEmbed, reqEmbed);
          
          if (!bestMatch || similarity > bestMatch.similarity) {
            bestMatch = { cv: cvSkill, similarity };
          }
        } catch (error) {
          console.error(`Error matching ${cvSkill} with ${reqSkill}:`, error);
        }
      }
    }
    
    if (bestMatch && bestMatch.similarity >= threshold) {
      matched.push({
        cv: bestMatch.cv,
        required: reqSkill,
        similarity: Math.round(bestMatch.similarity * 10000) / 10000
      });
    } else {
      missing.push(reqSkill);
    }
  }
  
  const match_ratio = requiredSkills.length > 0 
    ? matched.length / requiredSkills.length 
    : 0;
  
  const confidence = Math.min(matched.length / 3, 1.0);
  
  return {
    matched,
    missing,
    match_ratio: Math.round(match_ratio * 100) / 100,
    confidence
  };
}

export async function findSimilarSkills(
  querySkill: string,
  allSkills: string[],
  topK: number = 5
): Promise<Array<{ skill: string; similarity: number }>> {
  const queryEmbed = await getSkillEmbedding(querySkill);
  
  const similarities = await Promise.all(
    allSkills.map(async (skill) => {
      const skillEmbed = await getSkillEmbedding(skill);
      const similarity = cosineSimilarity(queryEmbed, skillEmbed);
      return { skill, similarity: Math.round(similarity * 10000) / 10000 };
    })
  );
  
  similarities.sort((a, b) => b.similarity - a.similarity);
  
  return similarities.slice(0, topK);
}

export function clearSkillCache(): void {
  skillEmbeddingCache.clear();
}
