/**
 * Skills Database - Populates ChromaDB with tech skills from tracks_data.json
 */

import fs from 'fs';
import path from 'path';
import { addSkillsBulk, clearSkillsDatabase, getDatabaseStats } from './chroma-client';

interface TrackData {
  track_id: number;
  track_name: string;
  core_skills: string[];
  tools_and_technologies: string[];
  recommendation_keywords?: string[];
  soft_skills?: string[];
}

export async function populateSkillsDatabase(): Promise<void> {
  console.log('[SkillsDB] Starting population...');
  
  // Clear existing data
  await clearSkillsDatabase();
  
  // Read tracks data and ensure 1-based track_ids
  const dataPath = path.join(process.cwd(), 'src/data/tracks_data.json');
  const rawData: any[] = JSON.parse(fs.readFileSync(dataPath, 'utf-8'));
  const tracksData: TrackData[] = rawData.map((t, idx) => ({
    ...t,
    track_id: t.track_id !== undefined ? t.track_id : (idx + 1)
  }));
  
  const allSkills: Array<{ skill: string; trackId: number; trackName: string; category: string }> = [];
  
  // Extract all skills from all tracks
  for (const track of tracksData) {
    // Core skills
    if (track.core_skills) {
      for (const skill of track.core_skills) {
        allSkills.push({
          skill,
          trackId: track.track_id,
          trackName: track.track_name,
          category: 'core'
        });
      }
    }
    
    // Tools and technologies
    if (track.tools_and_technologies) {
      for (const tool of track.tools_and_technologies) {
        allSkills.push({
          skill: tool,
          trackId: track.track_id,
          trackName: track.track_name,
          category: 'tool'
        });
      }
    }
    
    // Recommendation keywords
    if (track.recommendation_keywords) {
      for (const keyword of track.recommendation_keywords) {
        allSkills.push({
          skill: keyword,
          trackId: track.track_id,
          trackName: track.track_name,
          category: 'core'
        });
      }
    }
    
    // Soft skills
    if (track.soft_skills) {
      for (const skill of track.soft_skills) {
        allSkills.push({
          skill,
          trackId: track.track_id,
          trackName: track.track_name,
          category: 'soft'
        });
      }
    }
  }
  
  // Remove duplicates (keep first occurrence)
  const seen = new Set<string>();
  const uniqueSkills = allSkills.filter(item => {
    const key = `${item.trackId}_${item.skill.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  
  console.log(`[SkillsDB] Found ${uniqueSkills.length} unique skills from ${tracksData.length} tracks`);
  
  // Add to Vector DB in bulk
  await addSkillsBulk(uniqueSkills);
  
  const stats = await getDatabaseStats();
  console.log(`[SkillsDB] Population complete!`);
  console.log(`[SkillsDB] Total skills: ${stats.total_skills}`);
  console.log(`[SkillsDB] Tracks: ${stats.tracks_count}`);
}

export async function getSkillsForTrack(trackId: number): Promise<{
  core_skills: string[];
  tools: string[];
  soft_skills: string[];
}> {
  const { getSkillsByTrack } = await import('./chroma-client');
  const skills = await getSkillsByTrack(trackId);
  
  return {
    core_skills: skills.slice(0, 10),
    tools: skills.slice(10, 20),
    soft_skills: skills.slice(20)
  };
}
