#!/usr/bin/env python3
"""P8 — 20 cross-track live tests against serve-p7 /evaluate + my human-style
hiring judgement, written BEFORE seeing the engine's decisions.

Each case: a realistic CV (strong/medium/weak variant) x an official-track JD.
My judgement ('would I advance this candidate to a tech interview for THIS role?')
is recorded here first, from the CV text alone vs the JD requirements. The
engine's decision is then fetched LIVE and compared.
"""
import json, urllib.request, sys

BASE = "http://127.0.0.1:8787/evaluate"

def evaluate(cv_text, jd_text, jd_title=None, mult=None):
    body = {"cvText": cv_text, "jdText": jd_text}
    if jd_title: body["jdTitle"] = jd_title
    if mult is not None: body["mult"] = mult
    req = urllib.request.Request(BASE, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=180) as r:
        return json.loads(r.read())

def cv(name, title, summary, skills, exp, edu="B.Sc. Computer Science, Cairo University (2015 - 2019)"):
    return (f"{name}\n{title}\n\nSUMMARY:\n{summary}\n\nTECHNICAL SKILLS\n{skills}\n\n"
            f"EXPERIENCE\n{exp}\n\nEDUCATION\n{edu}")

CASES = []

def case(track, jd, jd_title, cv_text, human, note=""):
    CASES.append({"track": track, "jd": jd, "jdTitle": jd_title,
                  "cv": cv_text, "human": human, "note": note})

# ===================== 20 CASES, 20 DIFFERENT TRACKS =====================
# 1) Frontend — STRONG match (React expert vs React JD)
case("Frontend Developer",
  "Job Title: Frontend Developer\nWe build a design-heavy SaaS product.\n\nRequirements:\n- 4+ years React and TypeScript\n- State management (Redux or Zustand)\n- CSS architectures and responsive design\n- Testing with Jest\n\nNice to have:\nNext.js",
  "Frontend Developer",
  cv("Mona Adel", "Senior Frontend Developer",
     "Frontend engineer with 6 years building large React apps.",
     "React, TypeScript, JavaScript, Redux, Zustand, HTML5, CSS3, Sass, Jest, Webpack, Next.js, Storybook, Git",
     "- Senior Frontend Developer at Talabat (2021 - Present): led the checkout rewrite in React + TypeScript, cut load time 40%\n- Frontend Developer at eltVRE (2019 - 2021): built design-system components in Storybook"),
  "hire", "exact stack, seniority and domain fit — obvious interview")

# 2) Backend — MEDIUM (Java dev vs Node JD — transferable but stack mismatch)
case("Backend Developer",
  "Job Title: Backend Developer (Node.js)\nRequirements:\n- 4+ years Node.js and Express\n- PostgreSQL, REST API design\n- Docker, CI/CD\nNice to have: GraphQL",
  "Backend Developer",
  cv("Karim Fouad", "Java Backend Developer",
     "Backend engineer, 5 years, Java shop moving toward polyglot.",
     "Java, Spring Boot, PostgreSQL, MongoDB, Docker, Kubernetes, Kafka, REST APIs, Git, Linux",
     "- Backend Developer at IBM Egypt (2020 - Present): Spring Boot microservices\n- Junior Developer at Giza Systems (2018 - 2020)"),
  "borderline", "strong engineer but zero Node in CV — needs screening call, not auto-advance")

# 3) DevOps — STRONG
case("DevOps Engineer",
  "Job Title: DevOps Engineer\nRequirements:\n- 5+ years in DevOps/SRE\n- Kubernetes, Terraform, Helm\n- AWS (EKS, RDS, CloudFront)\n- Jenkins or GitLab CI\nNice to have: Python scripting",
  "DevOps Engineer",
  cv("Hassan Mostafa", "DevOps Engineer",
     "DevOps engineer automating everything since 2019.",
     "Kubernetes, Terraform, Helm, AWS, EKS, RDS, Jenkins, GitLab CI, Docker, Python, Bash, Prometheus, Grafana, Linux",
     "- DevOps Engineer at Careem (2021 - Present): EKS clusters for 12 services, Terraform modules org-wide\n- Systems Engineer at Vodafone (2019 - 2021)"),
  "hire", "exact JD mirror")

# 4) Data Scientist — MEDIUM ( analyst with ML exposure)
case("Data Scientist",
  "Job Title: Data Scientist\nRequirements:\n- 3+ years Python, pandas, scikit-learn\n- SQL and experiment design\n- ML model deployment (FastAPI or Flask)\nNice to have: NLP",
  "Data Scientist",
  cv("Salma Nabil", "Data Analyst",
     "Data analyst with strong SQL and growing ML skills.",
     "SQL, Excel, Tableau, Power BI, Python, pandas, scikit-learn, statistics, A/B testing",
     "- Data Analyst at Jumia (2021 - Present): dashboards, A/B tests, churn analysis with pandas and scikit-learn"),
  "borderline", "right direction, lighter on deployment — interview to probe")

# 5) Data Engineer — WEAK (BI dev vs data engineering JD)
case("Data Engineer",
  "Job Title: Data Engineer\nRequirements:\n- 4+ years Spark, Airflow\n- Data modeling and ETL at scale\n- Snowflake or BigQuery\nNice to have: dbt",
  "Data Engineer",
  cv("Nour Hassan", "BI Developer",
     "BI developer, mostly reports.",
     "SQL, Power BI, SSRS, Excel, basic Python",
     "- BI Developer at Orange (2020 - Present): monthly SSRS reports and dashboards"),
  "reject", "no Spark/Airflow/cloud — not this role")

# 6) Mobile Developer — STRONG (Flutter)
case("Mobile Developer",
  "Job Title: Mobile Developer (Flutter)\nRequirements:\n- 3+ years Flutter and Dart\n- REST integration, state management (Bloc/Riverpod)\n- App Store and Play Store releases\nNice to have: native Android",
  "Mobile Developer",
  cv("Youssef Emad", "Flutter Developer",
     "Mobile developer shipping Flutter apps since 2020.",
     "Flutter, Dart, Bloc, Riverpod, REST APIs, Firebase, Android, Kotlin, Git, CI/CD (Fastlane)",
     "- Flutter Developer at Instabug-adjacent startup (2021 - Present): 6 store releases, 200k MAU app\n- Android Developer at ITI project (2019 - 2021)"),
  "hire", "exact match incl. releases")

# 7) AI / ML Engineer — STRONG
case("AI / Generative AI Engineer",
  "Job Title: Machine Learning Engineer\nRequirements:\n- 4+ years Python ML production\n- PyTorch or TensorFlow\n- LLM fine-tuning or RAG pipelines\n- Docker, Kubernetes\nNice to have: vector databases",
  "AI / Generative AI Engineer",
  cv("Mariam Ashraf", "ML Engineer",
     "ML engineer shipping NLP and LLM systems.",
     "Python, PyTorch, TensorFlow, Hugging Face Transformers, LangChain, RAG, vector databases, Docker, Kubernetes, AWS, FastAPI, MLflow",
     "- ML Engineer at Twilio-offset (2021 - Present): RAG support bot, fine-tuned Llama for classification\n- Data Scientist at bayanat (2019 - 2021)"),
  "hire", "exact stack")

# 8) QA — MEDIUM (manual QA wanting automation role)
case("QA Engineer",
  "Job Title: QA Automation Engineer\nRequirements:\n- 3+ years Selenium or Playwright\n- Java or Python test frameworks\n- CI integration\nNice to have: performance testing",
  "QA Engineer",
  cv("Dina Reda", "QA Engineer",
     "QA with automation experience growing.",
     "Selenium, Python, pytest, Jira, SQL, Postman, basic Java, Jenkins",
     "- QA Engineer at Ghabry offset (2021 - Present): Selenium regression suites in pytest, 60% automation coverage\n- Manual QA at e-finance (2019 - 2021)"),
  "borderline", "automation exists but light; interview to verify depth")

# 9) Cyber Security — WEAK (sysadmin vs security JD)
case("Cyber Security Engineer",
  "Job Title: Security Engineer\nRequirements:\n- 4+ years in SOC or AppSec\n- SIEM tools, incident response\n- OWASP, pentesting basics\nNice to have: cloud security certs",
  "Cyber Security Engineer",
  cv("Tarek Selim", "System Administrator",
     "Sysadmin handling servers and some firewalls.",
     "Linux, Windows Server, VMware, firewall administration, basic networking",
     "- System Administrator at Raya (2020 - Present)"),
  "reject", "infra admin, not security engineering")

# 10) Full Stack — STRONG
case("Full Stack Developer",
  "Job Title: Full Stack Developer\nRequirements:\n- 4+ years JavaScript both ends\n- React and Node.js/Express\n- PostgreSQL, REST\n- Docker\nNice to have: TypeScript",
  "Full Stack Developer",
  cv("Amr Khaled", "Full Stack Developer",
     "Full stack dev, product-minded.",
     "JavaScript, TypeScript, React, Node.js, Express, PostgreSQL, MongoDB, Docker, AWS, REST APIs, GraphQL, Git",
     "- Full Stack Developer at Sprints-adjacent (2021 - Present): React+Node SaaS, owned payments module\n- Web Developer at agency (2019 - 2021)"),
  "hire", "exact stack both ends")

# 11) Embedded — STRONG
case("Embedded Engineer",
  "Job Title: Embedded Software Engineer\nRequirements:\n- 3+ years C/C++ on MCUs\n- RTOS, device drivers, UART/I2C/SPI\n- Debugging with oscilloscopes\nNice to have: ARM Cortex-M",
  "Embedded Engineer",
  cv("Omar Sherif", "Embedded Software Engineer",
     "Embedded engineer in automotive/IoT.",
     "C, C++, FreeRTOS, ARM Cortex-M, STM32, UART, I2C, SPI, JTAG, Git, Python for tooling",
     "- Embedded Engineer at Valeo offset (2021 - Present): CAN drivers on STM32, RTOS migration\n- Electronics engineer at startup (2019 - 2021)"),
  "hire", "exact embedded stack")

# 12) Game Developer — MEDIUM (web dev with Unity hobby)
case("Game Developer",
  "Job Title: Unity Game Developer\nRequirements:\n- 2+ years Unity and C#\n- Shipped or serious hobby projects\n- 3D math basics\nNice to have: multiplayer (Photon)",
  "Game Developer",
  cv("Ziad Nader", "Web Developer",
     "Web dev with serious Unity side projects.",
     "JavaScript, React, Node.js, Unity, C#, basic Blender",
     "- Web Developer at e-commerce shop (2021 - Present)\n- Shipped 2 indie jam games on itch.io (Unity, C#)"),
  "borderline", "passion + basics, professional gamedev experience absent")

# 13) Blockchain — WEAK (bootcamp grad vs senior JD)
case("Blockchain Developer",
  "Job Title: Blockchain Developer (Solidity)\nRequirements:\n- 3+ years Solidity, audited contracts\n- Web3 integration (ethers.js)\n- Security patterns\nNice to have: DeFi protocol work",
  "Blockchain Developer",
  cv("Mahmoud Ezz", "Junior Developer",
     "Bootcamp graduate in web3.",
     "Solidity (basics), JavaScript, React, ethers.js",
     "- 3-month bootcamp projects; no production contracts"),
  "reject", "no production or audit experience for a senior-sounding JD")

# 14) Product Manager (tech) — MEDIUM
case("Product Manager",
  "Job Title: Technical Product Manager\nRequirements:\n- 4+ years PM in SaaS\n- Data-driven: SQL, A/B tests\n- Worked with engineering on APIs\nNice to have: CS background",
  "Product Manager",
  cv("Heba Fathy", "Product Manager",
     "PM in B2B SaaS, ex-developer.",
     "SQL, A/B testing, Jira, roadmapping, analytics (Amplitude), basic Python, API design review",
     "- PM at SaaS scaleup (2021 - Present): led payments API product; ex-fullstack developer 2018-2021"),
  "hire", "ex-developer PM with data skills — advance")

# 15) Database Administrator — STRONG
case("Database Administrator",
  "Job Title: Database Administrator (PostgreSQL)\nRequirements:\n- 5+ years PostgreSQL administration\n- Replication, backup/recovery, tuning\n- Monitoring\nNice to have: migration projects",
  "Database Administrator",
  cv("Sameh Wagdy", "Database Administrator",
     "DBA keeping large Postgres fleets alive.",
     "PostgreSQL, replication, PgBouncer, backup/recovery (pgBackRest), query tuning, monitoring (pganalyze), Linux, basic Python, SQL",
     "- Senior DBA at teleco (2020 - Present): 40-node replication, cut p95 35%\n- DBA at bank (2017 - 2020)"),
  "hire", "exact JD mirror")

# 16) UI/UX Designer — MEDIUM (graphic designer pivoting)
case("UI/UX Designer",
  "Job Title: Product Designer (UI/UX)\nRequirements:\n- 3+ years product design\n- Figma mastery, design systems\n- User research and usability testing\nNice to have: HTML/CSS basics",
  "UI/UX Designer",
  cv("Nada Yasser", "Graphic Designer",
     "Graphic designer moving into product design.",
     "Figma, Adobe Suite, branding, some UX research, basic HTML/CSS",
     "- Graphic Designer at agency (2020 - Present): 2 app-redesign freelance gigs in Figma"),
  "borderline", "portfolio-adjacent but no in-house product design experience")

# 17) Cloud Architect — STRONG
case("Cloud Architect",
  "Job Title: Cloud Solutions Architect\nRequirements:\n- 7+ years cloud (AWS)\n- Architecture for high availability\n- Cost optimization, IaC (Terraform)\n- Certifications preferred",
  "Cloud Architect",
  cv("Waleed Fikry", "Cloud Architect",
     "AWS architect since 2016.",
     "AWS (ECS, EKS, Lambda, RDS, S3, VPC), Terraform, Python, Kubernetes, monitoring, cost optimization, HA design, AWS Solutions Architect Professional",
     "- Cloud Architect at integrator (2020 - Present): 30+ client architectures\n- SysOps at hosting (2016 - 2020)"),
  "hire", "seniority, certs and exact stack")

# 18) Computer Vision Engineer — MEDIUM
case("Computer Vision Engineer",
  "Job Title: Computer Vision Engineer\nRequirements:\n- 3+ years OpenCV and PyTorch\n- Model optimization for edge\n- C++ nice for deployment\nNice to have: ONNX/TensorRT",
  "Computer Vision Engineer",
  cv("Ahmed Bassem", "ML Engineer",
     "ML generalist with several CV projects.",
     "Python, PyTorch, OpenCV, scikit-learn, Docker, basic C++, ONNX exports",
     "- ML Engineer at retail-tech (2021 - Present): shelf-detection YOLO models, ONNX deployment to Jetson"),
  "borderline", "real CV work but edge-optimization depth unclear")

# 19) Prompt Engineer / LLM Ops — WEAK vs MEDIUM
case("Prompt Engineer",
  "Job Title: Prompt Engineer / LLM Ops\nRequirements:\n- 2+ years building on LLM APIs\n- Prompt evaluation, guardrails, RAG\n- Python\nNice to have: fine-tuning",
  "Prompt Engineer",
  cv("Rana Magdy", "Content Writer",
     "Content writer using ChatGPT daily.",
     "ChatGPT prompts, copywriting, social media, basic Google Sheets automation",
     "- Content writer (2021 - Present)"),
  "reject", "AI consumer, not AI builder — fails the engineering bar")

# 20) AR/VR Developer — STRONG
case("AR/VR Developer",
  "Job Title: XR Developer (Unity)\nRequirements:\n- 2+ years Unity XR\n- Interaction systems, performance on mobile XR\n- C#\nNice to have: shipped to Quest",
  "AR/VR Developer",
  cv("Khaled Sobhy", "XR Developer",
     "XR developer with a shipped Quest title.",
     "Unity, C#, OpenXR, Oculus Integration, AR Foundation, shaders basics, Blender, performance profiling",
     "- XR Developer at agency (2022 - Present): training app shipped to Quest store\n- Unity dev (2020 - 2022)"),
  "hire", "shipped Quest title = strong signal")

HUMAN_MAP = {"hire": 1, "borderline": 0, "reject": -1}  # -1 = do NOT advance; 0 = needs human screen

def main():
    results = []
    print(f"running {len(CASES)} live cases against {BASE} ...\n")
    agree = partial = disagree = 0
    for i, c in enumerate(CASES, 1):
        out = evaluate(c["cv"], c["jd"], c["jdTitle"])
        d = out["decision"]["decision"]
        p = out["decision"]["probability"]
        track = out["jd"]["track"]
        lat = out["latencyMs"]
        results.append({"case": i, "track": c["track"], "jd_track_detected": track,
                        "human": c["human"], "engine": d, "probability": round(p, 4),
                        "latencyMs": lat, "note": c["note"]})
        print(f"[{i:02d}] {c['track']:28s} detected={track or 'none':28s} "
              f"engine={d:9s} p={p:.3f} human={c['human']:10s} ({lat:.0f}ms)")

    # agreement analysis: engine 'match' should align with human 'hire';
    # 'no_match' with 'reject'; 'abstain' with 'borderline' (or uncertainty)
    print("\n--- agreement ---")
    for r in results:
        if r["engine"] == "match" and r["human"] == "hire": r["verdict"] = "AGREE"; agree += 1
        elif r["engine"] == "no_match" and r["human"] == "reject": r["verdict"] = "AGREE"; agree += 1
        elif r["engine"] == "abstain" and r["human"] == "borderline": r["verdict"] = "AGREE(abstain=uncertain)"; agree += 1
        elif r["engine"] == "abstain": r["verdict"] = "PARTIAL(abstain on clear case)"; partial += 1
        elif r["engine"] == "match" and r["human"] == "borderline": r["verdict"] = "PARTIAL(lean-in on borderline)"; partial += 1
        elif r["engine"] == "no_match" and r["human"] == "borderline": r["verdict"] = "PARTIAL(lean-out on borderline)"; partial += 1
        else: r["verdict"] = "DISAGREE"; disagree += 1
    n = len(results)
    print(f"AGREE {agree}/{n}  PARTIAL {partial}/{n}  DISAGREE {disagree}/{n}")
    json.dump({"base": BASE, "cases": results,
               "summary": {"agree": agree, "partial": partial, "disagree": disagree, "n": n}},
              open("/home/z/my-project/data/results/p8_live20.json", "w"), indent=1)
    print("saved -> data/results/p8_live20.json")

if __name__ == "__main__":
    main()
