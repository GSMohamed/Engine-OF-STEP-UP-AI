/**
 * Track Auto-Detection Module
 * Uses semantic similarity (all-MiniLM-L6-v2) to automatically detect
 * the most relevant career track for a given CV
 */

import { getEmbeddings, cosineSimilarity } from '@/lib/embeddings-local';
import fs from 'fs';
import path from 'path';

export interface TrackDetectionResult {
  trackId: number;
  trackName: string;
  confidence: number; // 0.0 - 1.0
  method: string;
  topMatches: Array<{
    trackId: number;
    trackName: string;
    similarity: number;
  }>;
  fallback_required: boolean;
}

interface TrackInfo {
  track_id: number;
  track_name: string;
  core_skills: string[];
  tools_and_technologies: string[];
  recommendation_keywords?: string[];
  job_descriptions?: any;
}

let tracksData: TrackInfo[] = [];
let trackEmbeddings: Map<number, number[]> = new Map();
let isInitialized = false;
let initPromise: Promise<void> | null = null;

/**
 * Initialize track data and pre-compute embeddings for all tracks
 */
async function initialize(): Promise<void> {
  if (isInitialized) return;
  
  if (initPromise) {
    await initPromise;
    return;
  }
  
  initPromise = (async () => {
    console.log('[TrackDetector] Initializing...');
    
    const dataPath = path.join(process.cwd(), 'src/data/tracks_data.json');
    const rawData = fs.readFileSync(dataPath, 'utf-8');
    const parsed = JSON.parse(rawData);
    
    // Ensure every track has a reliable 1-based track_id matching index + 1
    tracksData = parsed.map((track: any, idx: number) => ({
      ...track,
      track_id: track.track_id !== undefined ? track.track_id : (idx + 1)
    }));
    
    console.log(`[TrackDetector] Loaded ${tracksData.length} tracks`);
    
    // Create embeddings for each track
    console.log('[TrackDetector] Computing track embeddings...');
    for (const track of tracksData) {
      // Give track name and category extra semantic weight
      const trackText = [
        track.track_name,
        track.track_name,
        track.category || '',
        ...(track.core_skills || []),
        ...(track.tools_and_technologies || []),
        ...(track.recommendation_keywords || [])
      ].join(' ');
      
      const embedding = await getEmbeddings(trackText);
      trackEmbeddings.set(track.track_id, embedding);
    }
    
    console.log(`[TrackDetector] Computed embeddings for ${trackEmbeddings.size} tracks`);
    isInitialized = true;
  })();
  
  await initPromise;
}

/**
 * Extract the most relevant text from a CV for track detection
 * Uses first 2000 characters + skills section if found
 */
function extractRelevantCVText(cvText: string): string {
  // Take first 2000 characters (usually contains title, summary, skills)
  const truncated = cvText.substring(0, 2000);
  
  // Try to extract skills section if present
  const skillsMatch = cvText.match(/(?:SKILLS|TECHNICAL SKILLS|CORE COMPETENCIES)\s*\n([^]*?)(?=\n\n|\n[A-Z]|\nEXPERIENCE|\nEDUCATION|\nPROJECTS|$)/i);
  if (skillsMatch && skillsMatch[1]) {
    return truncated + ' ' + skillsMatch[1].substring(0, 1000);
  }
  
  return truncated;
}

/**
 * Detect the most relevant track for a given CV
 * 
 * @param cvText - Raw text extracted from CV
 * @param currentTrackId - Optional: current selected track ID (for comparison)
/**
 * Detect the most relevant track for a given CV
 * 
 * Uses a hybrid approach:
 * 1. Semantic Embedding Similarity (all-MiniLM-L6-v2)
 * 2. Candidate Skills & Data Overlap (Tracks with the most matching skills are prioritized)
 * 3. Exact Title Mention in CV (e.g. "Data Analyst" in resume headline)
 * 
 * @param cvText - Raw text extracted from CV
 * @param candidateSkills - Optional: array of extracted candidate skills
 * @param currentTrackId - Optional: current selected track ID (for comparison)
 * @returns TrackDetectionResult with confidence score
 */
export async function detectTrack(
  cvText: string,
  candidateSkills?: string[],
  currentTrackId?: number
): Promise<TrackDetectionResult> {
  await initialize();
  
  // Extract relevant portion of CV
  const relevantText = extractRelevantCVText(cvText);
  const cvLower = cvText.toLowerCase();
  
  // Get CV embedding
  const cvEmbedding = await getEmbeddings(relevantText);
  
  // Prepare lower-cased candidate skills
  const candSkillsLower = (candidateSkills || []).map(s => s.toLowerCase().trim());
  
  // Calculate similarity with all tracks combining semantic and skill-data overlap
  const similarities: Array<{ 
    trackId: number; 
    trackName: string; 
    similarity: number;
    embeddingSim: number;
    matchedSkillsCount: number;
  }> = [];
  
  // Extract first 5 lines of CV (candidate headline / title / summary opener)
  const first5Lines = cvText
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
    .slice(0, 5)
    .join(' ')
    .toLowerCase();
  
  for (const track of tracksData) {
    const trackEmbedding = trackEmbeddings.get(track.track_id);
    if (trackEmbedding) {
      const embeddingSim = cosineSimilarity(cvEmbedding, trackEmbedding);
      
      // Calculate skill & data overlap (User requirement: prioritize tracks with the most matching skills)
      const trackKeywords = [
        ...(track.core_skills || []),
        ...(track.tools_and_technologies || []),
        ...(track.recommendation_keywords || [])
      ].map(k => k.toLowerCase().trim());
      
      let matchedSkillsCount = 0;
      
      // Check overlap from extracted candidate skills if provided
      if (candSkillsLower.length > 0) {
        matchedSkillsCount = candSkillsLower.filter(cs => 
          trackKeywords.some(tk => tk === cs || tk.includes(cs) || cs.includes(tk))
        ).length;
      } else {
        // Direct scan in cv text for track keywords
        matchedSkillsCount = trackKeywords.filter(tk => 
          cvLower.includes(tk)
        ).length;
      }
      
      // Skill overlap ratio (0.0 to 1.0)
      const denominator = candSkillsLower.length > 0 ? candSkillsLower.length : Math.min(trackKeywords.length, 15);
      const skillOverlapRatio = Math.min(1.0, matchedSkillsCount / Math.max(denominator, 1));
      
      // Direct title mention check (Headline / first 5 lines vs rest of CV)
      const titleLower = track.track_name.toLowerCase();
      const inFirst5Lines = first5Lines.includes(titleLower);
      const hasTitleMention = cvLower.includes(titleLower);
      
      // First 5 lines headline gets a decisive 25% bonus, title elsewhere gets 10%
      const titleBonus = inFirst5Lines ? 0.25 : (hasTitleMention ? 0.10 : 0);
      
      // Combined hybrid score (35% Semantic Embeddings + 45% Skill/Data Overlap + up to 25% Headline/Title Bonus)
      const hybridScore = (embeddingSim * 0.35) + (skillOverlapRatio * 0.45) + titleBonus;
      
      similarities.push({
        trackId: track.track_id,
        trackName: track.track_name,
        similarity: Math.round(hybridScore * 10000) / 10000,
        embeddingSim: Math.round(embeddingSim * 10000) / 10000,
        matchedSkillsCount
      });
    }
  }
  
  // Sort by similarity (highest first)
  similarities.sort((a, b) => b.similarity - a.similarity);
  
  // Get top match
  const bestMatch = similarities[0] || { trackId: 1, trackName: 'Unknown', similarity: 0, embeddingSim: 0, matchedSkillsCount: 0 };
  
  // Calculate confidence (normalized to 0-1)
  const confidence = Math.min(bestMatch.similarity / 0.75, 1.0);
  
  // Determine if fallback is required (low confidence or below threshold)
  const fallback_required = bestMatch.similarity < 0.35;
  
  // Get top 5 matches for debugging/display
  const topMatches = similarities.slice(0, 5).map(m => ({
    trackId: m.trackId,
    trackName: m.trackName,
    similarity: m.similarity
  }));
  
  return {
    trackId: bestMatch.trackId,
    trackName: bestMatch.trackName,
    confidence: Math.round(confidence * 100) / 100,
    method: 'hybrid_semantic_and_skill_overlap',
    topMatches,
    fallback_required
  };
}

/**
 * Get track info by ID
 */
export async function getTrackInfo(trackId: number): Promise<TrackInfo | null> {
  await initialize();
  return tracksData.find(t => t.track_id === trackId) || null;
}

/**
 * Get all tracks (for dropdown population)
 */
export async function getAllTracks(): Promise<TrackInfo[]> {
  await initialize();
  return tracksData;
}

/**
 * Compare CV against a specific track
 */
export async function compareCVToTrack(
  cvText: string,
  trackId: number
): Promise<{ similarity: number; trackName: string }> {
  await initialize();
  
  const relevantText = extractRelevantCVText(cvText);
  const cvEmbedding = await getEmbeddings(relevantText);
  const trackEmbedding = trackEmbeddings.get(trackId);
  
  if (!trackEmbedding) {
    return { similarity: 0, trackName: 'Unknown' };
  }
  
  const track = tracksData.find(t => t.track_id === trackId);
  const similarity = cosineSimilarity(cvEmbedding, trackEmbedding);
  
  return {
    similarity: Math.round(similarity * 10000) / 10000,
    trackName: track?.track_name || 'Unknown'
  };
}
