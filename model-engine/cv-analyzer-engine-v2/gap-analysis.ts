
import fs from 'node:fs';

export interface Resource {
  title: string;
  url: string;
  provider: string;
  type?: string;
  is_free: boolean;
  language: string;
  notes: string;
}

export interface RoadmapLevel {
  advice: string;
  topics: string[];
  resources: Resource[];
}

export interface TrackData {
  track_name: string;
  recommendation_keywords: string[];
  job_descriptions: { title: string; text: string; seniority_level: string }[];
  roadmaps: {
    beginner: RoadmapLevel[];
    mid_level: RoadmapLevel[];
    senior: RoadmapLevel[];
  };
}

// 1. Load the tracks
const tracksData: TrackData[] = JSON.parse(fs.readFileSync('tracks_data.json', 'utf-8'));

export function generateRecommendationsOffline(
  userSkills: string[], 
  matchedTrackName: string, 
  userLevel: 'beginner' | 'mid_level' | 'senior'
) {
  // Find track
  const track = tracksData.find(t => t.track_name.toLowerCase() === matchedTrackName.toLowerCase());
  if (!track) {
    return { error: 'Track not found' };
  }

  // Normalize user skills for comparison
  const normalizedUserSkills = new Set(userSkills.map(s => s.toLowerCase().trim()));

  // Find missing skills
  const missingSkills = track.recommendation_keywords.filter(
    keyword => !normalizedUserSkills.has(keyword.toLowerCase().trim())
  );

  // Get matching job description for level
  let jd = track.job_descriptions.find(j => 
    j.seniority_level.toLowerCase().includes(userLevel.replace('_level',''))
  );
  if (!jd && track.job_descriptions.length > 0) jd = track.job_descriptions[0];

  // Get roadmap for level
  const roadmaps = track.roadmaps[userLevel] || [];

  return {
    track: track.track_name,
    level: userLevel,
    missing_skills: missingSkills,
    suggested_job_description: jd,
    roadmap: roadmaps
  };
}

// Test Run
const testUserSkills = ['React.js', 'HTML5', 'CSS3', 'JavaScript (ES6+)'];
const result = generateRecommendationsOffline(testUserSkills, 'Frontend Developer', 'beginner');

console.log(JSON.stringify(result, null, 2));

