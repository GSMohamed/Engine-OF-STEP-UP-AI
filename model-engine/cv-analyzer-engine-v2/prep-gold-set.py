import csv
import json
import random
from pathlib import Path

csv_path = r"E:\HR Consultant\match-hire-main\docs\project\ابحاث التطوير\Data\4\UpdatedResumeDataSet.csv"
output_path = r"E:\HR Consultant\match-hire-main\training\cv-analyzer-engine-v2\gold-sample.json"

JDS = {
    "Data Science": """
Job Title: Data Scientist
We are looking for a Data Scientist to analyze large amounts of raw information to find patterns that will help improve our company. 
We will rely on you to build data products to extract valuable business insights.
Skills required: Python, R, SQL, Machine Learning, scikit-learn, Pandas, Data Visualization, Tableau.
Experience: 3+ years in a data role.
""",
    "Java Developer": """
Job Title: Java Software Engineer
We are seeking a Java Developer to manage Java/Java EE application development while providing expertise in the full software development lifecycle, from concept and design to testing.
Skills required: Java, Spring Boot, Hibernate, REST APIs, Microservices, SQL, Git, Maven.
Experience: 4+ years of Java development.
""",
    "DevOps Engineer": """
Job Title: DevOps Engineer
We are looking for a DevOps Engineer to help us build functional systems that improve customer experience.
Responsibilities include deploying product updates, identifying production issues and implementing integrations that meet customer needs.
Skills required: Linux, AWS, Docker, Kubernetes, CI/CD, Jenkins, Terraform, Python/Bash scripting.
Experience: 3+ years in DevOps or SRE.
""",
    "Python Developer": """
Job Title: Python Backend Developer
We are looking for a Python Developer to join our engineering team and help us develop and maintain various software products.
Skills required: Python, Django, FastAPI, PostgreSQL, REST API, Docker, Git.
Experience: 2+ years of backend development.
"""
}

TECH_ROLES = list(JDS.keys())
NON_TECH_ROLES = ["HR", "Sales", "Arts", "Health and fitness", "Advocate"]

gold_set = []

with open(csv_path, 'r', encoding='utf-8', errors='ignore') as f:
    reader = csv.DictReader(f)
    for row in reader:
        cat = row['Category'].strip()
        cv_text = row['Resume'].strip()
        
        # 1. Tech exact match
        if cat in TECH_ROLES:
            # 50% chance to be a match
            if random.random() < 0.5:
                gold_set.append({
                    "cv": cv_text,
                    "jd": JDS[cat],
                    "label": "match"
                })
            else:
                # Pair with a DIFFERENT tech role (Partial or No match)
                other_role = random.choice([r for r in TECH_ROLES if r != cat])
                label = "partial" if random.random() < 0.5 else "no_match"
                gold_set.append({
                    "cv": cv_text,
                    "jd": JDS[other_role],
                    "label": label
                })
                
        # 2. Non-tech role matched against a tech JD (Strict No Match)
        elif cat in NON_TECH_ROLES:
            # Only take a subset of non-tech to balance the dataset
            if random.random() < 0.3:
                gold_set.append({
                    "cv": cv_text,
                    "jd": random.choice(list(JDS.values())),
                    "label": "no_match"
                })

# Shuffle the dataset
random.shuffle(gold_set)

# Limit to 300 samples for fast training/testing
gold_set = gold_set[:300]

with open(output_path, 'w', encoding='utf-8') as f:
    json.dump(gold_set, f, indent=2, ensure_ascii=False)

print(f"Generated {len(gold_set)} CV-JD pairs successfully!")
