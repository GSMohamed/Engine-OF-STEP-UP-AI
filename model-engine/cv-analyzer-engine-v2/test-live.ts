import fs from 'fs';
import { evaluateLocally, loadDeps } from './decision';

async function test() {
  const deps = await loadDeps({ snapshotPath: 'ontology.snapshot.json', modelPath: 'model.json', semantic: false });
  
  // Example 1: Perfect Match
  const cv1 = {
    id: 'cv_test_1',
    text: "Experienced Java Developer with 5 years of experience. Skills: Java, Spring Boot, Hibernate, SQL, Microservices, Git, REST APIs. I have been working extensively with backend services, optimizing databases, and deploying microservices to the cloud. I love writing clean Java code and building scalable REST APIs for enterprise systems."
  };
  const jd1 = {
    id: 'jd_test_1',
    title: 'Java Software Engineer',
    text: "We need a Java Developer. \nRequired: Java, Spring Boot, REST APIs. \nNice to have: Microservices, Docker, SQL, Git."
  };

  // Example 2: Complete Mismatch
  const cv2 = {
    id: 'cv_test_2',
    text: "HR Manager with 10 years of experience in recruitment, payroll, employee relations, and onboarding. I have successfully managed a team of 5 recruiters, organized company-wide training sessions, and optimized the hiring funnel using various ATS platforms. My expertise lies in talent acquisition, conflict resolution, and labor law compliance."
  };

  console.log('--- TEST 1: JAVA CV vs JAVA JD (Expected: match) ---');
  const res1 = await evaluateLocally(cv1, jd1, deps);
  console.log('Decision:', res1.decision);
  if (res1.prob) console.log('Probability:', res1.prob.toFixed(2));
  console.log('Explain:', JSON.stringify(res1.explain, null, 2));
  
  console.log('\n--- TEST 2: HR CV vs JAVA JD (Expected: abstain or no_match) ---');
  const res2 = await evaluateLocally(cv2, jd1, deps);
  console.log('Decision:', res2.decision);
  if (res2.prob) console.log('Probability:', res2.prob.toFixed(2));
  console.log('Explain:', JSON.stringify(res2.explain, null, 2));
}

test().catch(console.error);
