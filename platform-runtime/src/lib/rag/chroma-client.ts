/**
 * ChromaDB Client - Vector Database for RAG
 * Stores tech skills with embeddings for semantic search
 * Dual-Mode: Uses external ChromaDB server if available, or high-performance local embedded vector store
 */

import { ChromaClient, Collection } from 'chromadb';
import { getEmbeddings, cosineSimilarity } from '@/lib/embeddings-local';
import fs from 'fs';
import path from 'path';

let chromaClient: ChromaClient | null = null;
let skillsCollection: any = null;

const COLLECTION_NAME = 'tech_skills';
const DB_PATH = 'data/vector_db/skills.json';

interface VectorRecord {
  id: string;
  embedding: number[];
  metadata: { skill: string; trackId: number; trackName: string; category: string };
  document: string;
}

/**
 * High-performance embedded local vector store implementation for standalone/offline execution
 */
class LocalVectorCollection {
  private records: Map<string, VectorRecord> = new Map();
  private filePath: string;

  constructor() {
    this.filePath = path.join(process.cwd(), DB_PATH);
    this.loadFromDisk();
  }

  private loadFromDisk() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const list: VectorRecord[] = JSON.parse(raw);
        for (const item of list) {
          this.records.set(item.id, item);
        }
      }
    } catch {
      // ignore
    }
  }

  private saveToDisk() {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.filePath, JSON.stringify(Array.from(this.records.values())), 'utf-8');
    } catch {
      // ignore
    }
  }

  async add(params: {
    ids: string[];
    embeddings: number[][];
    metadatas: any[];
    documents: string[];
  }) {
    for (let i = 0; i < params.ids.length; i++) {
      this.records.set(params.ids[i], {
        id: params.ids[i],
        embedding: params.embeddings[i],
        metadata: params.metadatas[i],
        document: params.documents[i]
      });
    }
    this.saveToDisk();
  }

  async query(params: {
    queryEmbeddings: number[][];
    nResults?: number;
  }) {
    const queryEmb = params.queryEmbeddings[0];
    const nResults = params.nResults || 5;

    const scored: Array<{ record: VectorRecord; similarity: number }> = [];
    for (const record of this.records.values()) {
      const sim = cosineSimilarity(queryEmb, record.embedding);
      scored.push({ record, similarity: sim });
    }

    scored.sort((a, b) => b.similarity - a.similarity);
    const top = scored.slice(0, nResults);

    return {
      ids: [top.map(t => t.record.id)],
      metadatas: [top.map(t => t.record.metadata)],
      documents: [top.map(t => t.record.document)],
      distances: [top.map(t => 1 - t.similarity)]
    };
  }

  async get(params?: { where?: any }) {
    let result = Array.from(this.records.values());
    if (params?.where?.trackId !== undefined) {
      result = result.filter(r => r.metadata.trackId === params.where.trackId);
    }
    return {
      ids: result.map(r => r.id),
      metadatas: result.map(r => r.metadata),
      documents: result.map(r => r.document)
    };
  }

  async count(): Promise<number> {
    return this.records.size;
  }

  async delete(): Promise<void> {
    this.records.clear();
    this.saveToDisk();
  }
}

export async function initializeChroma(): Promise<void> {
  if (skillsCollection) return;
  
  console.log('[ChromaDB] Initializing...');
  
  try {
    chromaClient = new ChromaClient({
      path: 'http://localhost:8000'
    });
    // Check if real Chroma server is running
    await chromaClient.heartbeat();
    skillsCollection = await chromaClient.getOrCreateCollection({
      name: COLLECTION_NAME,
      metadata: { 
        'description': 'Tech skills database with embeddings',
        'version': '1.0'
      }
    });
    console.log('[ChromaDB] Connected to ChromaDB server on localhost:8000');
  } catch {
    console.log('[ChromaDB] Standalone server not detected. Using Local Embedded Vector Store.');
    skillsCollection = new LocalVectorCollection();
  }
}

export async function getSkillsCollection(): Promise<any> {
  if (!skillsCollection) {
    await initializeChroma();
  }
  return skillsCollection!;
}

export async function addSkill(
  skill: string,
  trackId: number,
  trackName: string,
  category: 'core' | 'tool' | 'soft'
): Promise<void> {
  const collection = await getSkillsCollection();
  const embedding = await getEmbeddings(skill);
  
  await collection.add({
    ids: [`${trackId}_${category}_${skill.toLowerCase().replace(/\s+/g, '_')}`],
    embeddings: [embedding],
    metadatas: [{ skill, trackId, trackName, category }],
    documents: [skill]
  });
}

export async function addSkillsBulk(
  skills: Array<{ skill: string; trackId: number; trackName: string; category: string }>
): Promise<void> {
  const collection = await getSkillsCollection();
  
  const batchSize = 50;
  for (let i = 0; i < skills.length; i += batchSize) {
    const batch = skills.slice(i, i + batchSize);
    
    const embeddings = await Promise.all(
      batch.map(item => getEmbeddings(item.skill))
    );
    
    await collection.add({
      ids: batch.map(item => 
        `${item.trackId}_${item.category}_${item.skill.toLowerCase().replace(/\s+/g, '_')}`
      ),
      embeddings,
      metadatas: batch.map(item => ({
        skill: item.skill,
        trackId: item.trackId,
        trackName: item.trackName,
        category: item.category
      })),
      documents: batch.map(item => item.skill)
    });
  }
}

export async function searchSimilarSkills(
  querySkill: string,
  topK: number = 5
): Promise<Array<{ skill: string; trackName: string; similarity: number }>> {
  const collection = await getSkillsCollection();
  const queryEmbedding = await getEmbeddings(querySkill);
  
  const results = await collection.query({
    queryEmbeddings: [queryEmbedding],
    nResults: topK
  });
  
  const similarSkills: Array<{ skill: string; trackName: string; similarity: number }> = [];
  
  if (results.metadatas && results.metadatas[0]) {
    results.metadatas[0].forEach((meta: any, index: number) => {
      similarSkills.push({
        skill: meta.skill,
        trackName: meta.trackName,
        similarity: results.distances ? 1 - results.distances[0][index] : 0
      });
    });
  }
  
  return similarSkills;
}

export async function getSkillsByTrack(trackId: number): Promise<string[]> {
  const collection = await getSkillsCollection();
  
  const results = await collection.get({
    where: { trackId }
  });
  
  return results.metadatas?.map((meta: any) => meta.skill) || [];
}

export async function clearSkillsDatabase(): Promise<void> {
  const collection = await getSkillsCollection();
  await collection.delete();
  console.log('[ChromaDB] Database cleared');
}

export async function getDatabaseStats(): Promise<{
  total_skills: number;
  tracks_count: number;
}> {
  const collection = await getSkillsCollection();
  const count = await collection.count();
  
  return {
    total_skills: count,
    tracks_count: 51 // From tracks_data.json
  };
}
