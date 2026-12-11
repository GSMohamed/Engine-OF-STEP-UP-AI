import fs from 'fs';
import { evaluateLocally, loadDeps } from './decision';

async function test() {
  const deps = await loadDeps({ snapshotPath: 'ontology.snapshot.json', modelPath: 'model.json', semantic: false });
  const jd = { id: 'jd', title: 'Java Developer', text: 'Required: Java, Spring Boot, SQL, Docker. 5+ years experience. Nice to have: AWS, Kubernetes. We are building the next generation of scalable cloud solutions.' };

  const padding = " I am a very hard working individual and I always deliver projects on time. I have excellent communication skills and I am a great team player. I am looking for a new challenge in a dynamic environment.";

  const cv_en = "Senior Java Developer with 6 years of experience. Expert in Java, Spring Boot, SQL, Docker, microservices." + padding;
  const cv_ar = "مبرمج جافا وسبرينج بوت. خبرة 6 سنوات. أتقن بايثون وجافاسكريبت والرياكت واس كيو ال ودوكر. أنا شخص مجتهد جداً في عملي وأسلم المشاريع دائماً في موعدها. أتمتع بمهارات تواصل ممتازة وأحب العمل في فريق وأبحث عن تحدٍ جديد في بيئة ديناميكية ومتطورة.";
  const cv_mix = "انا شغال Java Developer بقالي 6 سنين وبستخدم Spring Boot و SQL و Docker." + padding;
  const cv_junior = "Junior Java Developer with 1 year of experience. Knows Java, Spring Boot, SQL, Docker." + padding;
  const cv_senior = cv_en;
  const cv_no_java = "Senior Python Developer with 6 years of experience. Expert in Python, Django, SQL, Docker." + padding;
  const cv_accountant = "Accountant with 6 years experience in Excel, Bookkeeping, ERP. I can handle ledgers and corporate tax returns." + padding;

  const cases = [
    { name: 'English', cv: cv_en },
    { name: 'Arabic', cv: cv_ar },
    { name: 'Mixed', cv: cv_mix },
    { name: 'Junior', cv: cv_junior },
    { name: 'Senior', cv: cv_senior },
    { name: 'No Java', cv: cv_no_java },
    { name: 'Accountant', cv: cv_accountant },
  ];

  for (const c of cases) {
    const res = await evaluateLocally({ id: 'test', text: c.cv }, jd, deps);
    console.log(`[${c.name}] Decision: ${res.decision} | Score: ${res.score} | Abstain: ${res.abstainReasons.join(',') || 'None'}`);
  }
}
test().catch(console.error);
