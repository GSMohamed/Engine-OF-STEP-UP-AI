import fs from 'fs';
import path from 'path';

// 30 Tech roadmaps specified by the user
const TECH_ROADMAPS = [
  'frontend', 'backend', 'devops', 'fullstack',
  'data-analyst', 'data-scientist', 'ai-engineer',
  'python', 'javascript', 'typescript', 'java',
  'go', 'rust', 'csharp', 'php',
  'react', 'angular', 'vue', 'nodejs',
  'cyber-security', 'qa', 'software-architect',
  'software-design-architecture', 'design-system',
  'ux-design', 'sql', 'postgresql', 'mongodb',
  'redis', 'blockchain'
];

// Curated 2024 tech skill dictionary for guaranteed offline resilience
const CURATED_TECH_SKILLS: Record<string, string[]> = {
  'frontend': ['HTML5', 'CSS3', 'JavaScript ES6+', 'TypeScript', 'React', 'Next.js', 'Tailwind CSS', 'Redux Toolkit', 'Webpack', 'Vite', 'Web Performance', 'Accessibility (a11y)'],
  'backend': ['REST APIs', 'GraphQL', 'Node.js', 'Python', 'Go', 'Microservices', 'PostgreSQL', 'Redis', 'Message Queues (RabbitMQ/Kafka)', 'Docker', 'Authentication (OAuth/JWT)'],
  'devops': ['CI/CD Pipelines', 'Docker', 'Kubernetes', 'Terraform', 'Ansible', 'AWS Cloud', 'Linux Administration', 'Prometheus', 'Grafana', 'GitOps', 'Helm'],
  'fullstack': ['React', 'Next.js', 'Node.js', 'Express', 'TypeScript', 'PostgreSQL', 'MongoDB', 'REST APIs', 'Docker', 'Tailwind CSS', 'Prisma ORM'],
  'data-analyst': ['SQL', 'Python (Pandas, NumPy)', 'Data Visualization (Tableau/Power BI)', 'Excel Advanced', 'Statistical Analysis', 'A/B Testing', 'ETL Pipelines', 'Data Cleansing'],
  'data-scientist': ['Machine Learning (Scikit-Learn)', 'Deep Learning (PyTorch, TensorFlow)', 'Python', 'Feature Engineering', 'NLP', 'Data Preprocessing', 'Model Evaluation', 'Statistical Modeling'],
  'ai-engineer': ['Large Language Models (LLMs)', 'RAG Pipelines', 'Vector Databases (Chroma/Pinecone)', 'LangChain', 'LlamaIndex', 'Fine-Tuning', 'Hugging Face', 'Prompt Engineering'],
  'python': ['OOP in Python', 'FastAPI', 'Flask', 'Django', 'Asyncio', 'PyTest', 'NumPy', 'Pandas', 'Pydantic', 'Packaging & Poetry'],
  'javascript': ['Closures & Scopes', 'Event Loop', 'Promises & Async/Await', 'ES Modules', 'DOM Manipulation', 'Design Patterns', 'Unit Testing (Jest/Vitest)'],
  'typescript': ['Generics', 'Utility Types', 'Strict Typing', 'Type Narrowing', 'Decorators', 'TSConfig Optimization', 'Declaration Files'],
  'java': ['Core Java (Streams, Lambdas)', 'Spring Boot', 'Spring Security', 'Hibernate/JPA', 'Maven/Gradle', 'JVM Internals', 'JUnit 5'],
  'go': ['Goroutines & Channels', 'Gin/Echo Web Framework', 'GORM', 'Concurrency Patterns', 'Microservices in Go', 'Go Modules', 'gRPC'],
  'rust': ['Ownership & Borrowing', 'Lifetimes', 'Cargo', 'Tokio Async', 'Actix Web', 'Error Handling (Result/Option)', 'Memory Safety'],
  'csharp': ['.NET Core 8+', 'ASP.NET Core Web API', 'Entity Framework Core', 'LINQ', 'Dependency Injection', 'Clean Architecture', 'C# Modern Features'],
  'php': ['PHP 8.2+', 'Laravel', 'Composer', 'Eloquent ORM', 'Blade Templates', 'PHPUnit', 'RESTful API Design'],
  'react': ['React Hooks', 'Custom Hooks', 'Server Components (RSC)', 'State Management (Zustand/Redux)', 'React Router', 'Performance Profiling', 'React Query / TanStack'],
  'angular': ['Angular 17+ Signals', 'RxJS', 'NgRx', 'Standalone Components', 'Angular Routing', 'Dependency Injection', 'Jasmine / Karma'],
  'vue': ['Vue 3 Composition API', 'Pinia', 'Vue Router', 'Vite', 'Nuxt.js', 'Reactivity Fundamentals', 'Vue Testing Library'],
  'nodejs': ['Node.js Runtime Architecture', 'Event Loop & Libuv', 'Streams & Buffers', 'Express / NestJS', 'Cluster Module', 'Worker Threads', 'Security Best Practices'],
  'cyber-security': ['Network Security', 'Penetration Testing (Kali Linux)', 'SIEM (Splunk)', 'OWASP Top 10', 'Cryptography', 'Vulnerability Assessment', 'Incident Response'],
  'qa': ['Manual Testing Strategies', 'Test Automation (Playwright/Cypress)', 'Selenium WebDriver', 'API Testing (Postman/RestAssured)', 'Load Testing (k6/JMeter)', 'CI/CD QA Integration'],
  'software-architect': ['System Design & Scalability', 'Domain-Driven Design (DDD)', 'Microservices Architecture', 'Event-Driven Architecture', 'Cloud Infrastructure Design', 'High Availability & Fault Tolerance'],
  'software-design-architecture': ['SOLID Principles', 'Design Patterns (Gang of Four)', 'Clean Architecture', 'CQRS', 'Hexagonal Architecture', 'Refactoring & Code Quality'],
  'design-system': ['Design Tokens', 'Component Libraries (Storybook)', 'Accessibility Standards', 'Figma to Code', 'CSS Architecture (BEM/CSS Modules)', 'Responsive Design'],
  'ux-design': ['User Research', 'Wireframing & Prototyping', 'Figma', 'Usability Testing', 'Information Architecture', 'Design Thinking', 'Interaction Design'],
  'sql': ['Complex Queries & Joins', 'Window Functions', 'Indexing & Query Optimization', 'Transactions (ACID)', 'Database Normalization', 'Stored Procedures & Triggers'],
  'postgresql': ['PostgreSQL JSONB Queries', 'Vacuuming & Performance Tuning', 'EXPLAIN ANALYZE', 'Full-Text Search', 'Partitioning', 'pgvector for Embeddings'],
  'mongodb': ['Aggregation Pipeline', 'Schema Design', 'Mongoose ODM', 'Indexing Strategies', 'Replica Sets & Sharding', 'MongoDB Atlas'],
  'redis': ['In-Memory Caching', 'Pub/Sub Messaging', 'Redis Data Structures (Hashes, Sorted Sets)', 'Cache Invalidation Strategies', 'Redis Streams'],
  'blockchain': ['Solidity', 'Smart Contracts', 'Web3.js / Ethers.js', 'Ethereum Virtual Machine (EVM)', 'Hardhat / Foundry', 'DeFi Protocols', 'Security Auditing']
};

const GITHUB_BASE = 'https://raw.githubusercontent.com/kamranahmedse/developer-roadmap/master/src';

async function fetchWithTimeout(url: string, timeoutMs: number = 3000): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);
    return res;
  } catch (err) {
    clearTimeout(timeoutId);
    throw err;
  }
}

async function fetchTechRoadmaps() {
  const allData: Record<string, any> = {};
  let successCount = 0;
  let offlineFallbackCount = 0;

  console.log(`====================================================`);
  console.log(`🚀 Fetching & Curating ${TECH_ROADMAPS.length} Tech Roadmaps...`);
  console.log(`====================================================\n`);

  for (const track of TECH_ROADMAPS) {
    let skills: string[] = [];
    let source = 'curated_offline';

    try {
      // 1. Try GitHub Raw Content
      const contentUrl = `${GITHUB_BASE}/${track}/${track}-content.md`;
      const response = await fetchWithTimeout(contentUrl, 2500);

      if (response.ok) {
        const markdown = await response.text();
        const extracted = extractSkillsFromMarkdown(markdown);
        if (extracted.length >= 5) {
          skills = extracted;
          source = 'github';
          successCount++;
          console.log(`   ✅ ${track}: ${skills.length} skills (from GitHub Raw)`);
        }
      }
    } catch {
      // Ignore network failures and fall through to API or Curated
    }

    if (skills.length === 0) {
      try {
        // 2. Try roadmap.sh API
        const apiUrl = `https://roadmap.sh/api/v1/${track}-roadmap.json`;
        const apiResponse = await fetchWithTimeout(apiUrl, 2500);
        if (apiResponse.ok) {
          const data = await apiResponse.json();
          const extracted = extractSkillsFromJson(data);
          if (extracted.length >= 5) {
            skills = extracted;
            source = 'api';
            successCount++;
            console.log(`   ✅ ${track}: ${skills.length} skills (from Roadmap API)`);
          }
        }
      } catch {
        // Fall through to curated
      }
    }

    // 3. Resilient fallback to curated 2024 skills
    if (skills.length === 0) {
      skills = CURATED_TECH_SKILLS[track] || ['Core Principles', 'Architecture', 'Best Practices'];
      source = 'curated_2024';
      offlineFallbackCount++;
      console.log(`   🛡️ ${track}: ${skills.length} skills (Curated 2024 standard)`);
    }

    allData[track] = {
      track_name: track,
      skills,
      skill_count: skills.length,
      source
    };

    // Small delay to be polite
    await new Promise(r => setTimeout(r, 100));
  }

  // Save standalone roadmaps data
  const roadmapsPath = path.join(process.cwd(), 'src/data/roadmaps_data.json');
  fs.writeFileSync(roadmapsPath, JSON.stringify(allData, null, 2), 'utf-8');

  // Enrich existing tracks_data.json
  const tracksPath = path.join(process.cwd(), 'src/data/tracks_data.json');
  let existingTracks: any[] = [];
  if (fs.existsSync(tracksPath)) {
    existingTracks = JSON.parse(fs.readFileSync(tracksPath, 'utf-8'));
  }

  let enrichedTracksCount = 0;
  let totalNewSkillsAdded = 0;

  for (const track of existingTracks) {
    const rawTrackName = (track.track_name || '').toLowerCase();
    
    // Find matching roadmap key
    const matchKey = TECH_ROADMAPS.find(r => 
      rawTrackName.includes(r.replace('-', ' ')) ||
      r.replace('-', ' ').includes(rawTrackName) ||
      rawTrackName.includes(r)
    );

    if (matchKey && allData[matchKey]) {
      const roadmapSkills: string[] = allData[matchKey].skills;
      const existingSkillSet = new Set([
        ...(track.core_skills || []).map((s: string) => s.toLowerCase()),
        ...(track.tools_and_technologies || []).map((t: string) => t.toLowerCase())
      ]);

      const newSkills = roadmapSkills.filter(s => !existingSkillSet.has(s.toLowerCase()));

      if (newSkills.length > 0) {
        // Add top new skills into core and tools
        const coreAdditions = newSkills.slice(0, 4);
        const toolsAdditions = newSkills.slice(4, 10);

        track.core_skills = [...(track.core_skills || []), ...coreAdditions];
        track.tools_and_technologies = [...(track.tools_and_technologies || []), ...toolsAdditions];
        
        totalNewSkillsAdded += (coreAdditions.length + toolsAdditions.length);
        enrichedTracksCount++;
      }
    }
  }

  // Save updated tracks_data.json and tracks_data_updated.json
  fs.writeFileSync(tracksPath, JSON.stringify(existingTracks, null, 2), 'utf-8');
  fs.writeFileSync(
    path.join(process.cwd(), 'src/data/tracks_data_updated.json'),
    JSON.stringify(existingTracks, null, 2),
    'utf-8'
  );

  console.log(`\n====================================================`);
  console.log(`📊 Roadmap Data Extraction Summary:`);
  console.log(`   ✅ Total Tech Roadmaps Processed: ${TECH_ROADMAPS.length}`);
  console.log(`   🌐 Online Fetches: ${successCount} | 🛡️ Curated Resilience: ${offlineFallbackCount}`);
  console.log(`   💾 Saved Standalone Roadmaps: src/data/roadmaps_data.json`);
  console.log(`   🎯 Tracks Enriched in tracks_data.json: ${enrichedTracksCount}`);
  console.log(`   📈 Total New Skills Added: ${totalNewSkillsAdded}`);
  console.log(`====================================================\n`);
}

function extractSkillsFromMarkdown(markdown: string): string[] {
  const skills: Set<string> = new Set();
  const patterns = [
    /^#{2,3}\s+([A-Z][a-zA-Z0-9\s\-\.\&]{2,40})$/gm,
    /^[-•]\s+([A-Z][a-zA-Z0-9\s\-\.\&]{2,40})$/gm,
    /\[([A-Z][a-zA-Z0-9\s\-\.\&]{2,40})\]\(/g,
    /\*\*([A-Z][a-zA-Z0-9\s\-\.\&]{2,40})\*\*/g,
  ];

  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(markdown)) !== null) {
      const skill = match[1].trim();
      if (!skill.toLowerCase().match(/^(note|tip|warning|info|example|resource|link|learn|visit)/)) {
        skills.add(skill);
      }
    }
  }
  return Array.from(skills);
}

function extractSkillsFromJson(data: any): string[] {
  const skills: Set<string> = new Set();
  if (data?.nodes) {
    for (const node of Object.values(data.nodes) as any[]) {
      if (node.label && typeof node.label === 'string' && node.label.length >= 3 && node.label.length <= 40) {
        skills.add(node.label);
      }
      if (node.title && typeof node.title === 'string' && node.title.length >= 3 && node.title.length <= 40) {
        skills.add(node.title);
      }
    }
  }
  return Array.from(skills);
}

fetchTechRoadmaps().catch(console.error);
