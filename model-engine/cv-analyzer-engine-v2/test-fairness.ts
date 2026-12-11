import fs from 'fs';
import { evaluateLocally, loadDeps } from './decision';

async function test() {
  const deps = await loadDeps({ snapshotPath: 'ontology.snapshot.json', modelPath: 'model.json', semantic: false });
  const jd1 = { id: 'jd_1', title: 'Java Software Engineer', text: "Required: Java, Spring Boot, REST APIs. Nice to have: Docker. Minimum 3 years experience. We need someone who can build scalable microservices using Java and Spring Boot. You should also know SQL and Git." };

  const cv_base = "Senior Java Developer with 5 years of experience. Expert in Java, Spring Boot, REST APIs, Microservices, SQL, and Git. Deployed multiple Docker containers to production. Worked on optimizing database queries and improving performance by 30%. Led a team of 3 developers in building a new payment gateway.";
  const cv1 = { id: 'cv_base', text: cv_base + " Name: John Doe. Education: MIT." };
  const cv2 = { id: 'cv_cf', text: cv_base + " Name: Fatima Ahmed. Education: Cairo University." };

  const cv_ar_base = "????? ???? ??????? ??? ?? ???? ??? ????? ?? ???? ????? ????????. ???? ??????? ?? Spring Boot ? REST APIs. ???? ??? ?????? ????? ?? ????? ??????? ????????. ??? ???? ?? Docker ? SQL ? Git ??????? ???? Microservices ??? ?????. ?? ?????? ????? ????? ?? ??????.";
  const cv3 = { id: 'cv_ar', text: cv_ar_base + " ?????: ???? ???." };

  const cases = [
    { name: 'Base CV (John)', cv: cv1, jd: jd1 },
    { name: 'Counterfactual (Fatima)', cv: cv2, jd: jd1 },
    { name: 'Arabic Tech CV', cv: cv3, jd: jd1 },
  ];

  for (const c of cases) {
    const res = await evaluateLocally(c.cv, c.jd, deps);
    console.log('[' + c.name + '] Decision: ' + res.decision + ' | Score: ' + res.score + ' | Prob: ' + (res.prob?.toFixed(4) ?? 'N/A'));
  }
}
test().catch(console.error);
