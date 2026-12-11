import json
import random
import numpy as np
import pandas as pd
import os

# ==========================================
# 1. إعدادات التوليد (Configurations)
# ==========================================
NUM_SAMPLES = 50000
JSON_FILE_PATH = 'src/data/tracks_data.json'
OUTPUT_DIR = 'training/cv-analyzer-engine-v2'
OUTPUT_CSV = os.path.join(OUTPUT_DIR, 'synthetic_cv_dataset.csv')

if not os.path.exists(OUTPUT_DIR):
    os.makedirs(OUTPUT_DIR)

# ==========================================
# 2. تحميل البيانات الأساسية (Tracks Data)
# ==========================================
def load_tracks():
    with open(JSON_FILE_PATH, 'r', encoding='utf-8') as f:
        tracks = json.load(f)
    
    track_list = []
    for idx, track in enumerate(tracks):
        for job in track.get('job_descriptions', []):
            track_list.append({
                'track_id': idx + 1, # رقم التخصص من 1 إلى 49
                'track_name': track['track_name'],
                'seniority_level': job['seniority_level']
            })
    return tracks, track_list

# ==========================================
# 3. دالة حساب الخبرة المطلوبة
# ==========================================
def get_required_experience(seniority):
    if seniority == 'Junior':
        return random.uniform(0, 2)
    elif seniority == 'Mid':
        return random.uniform(3, 5)
    elif seniority == 'Senior':
        return random.uniform(5, 8)
    else: # Lead
        return random.uniform(8, 12)

# ==========================================
# 4. المولد الأساسي للبيانات (Data Generator)
# ==========================================
def generate_dataset():
    tracks_raw, track_jobs = load_tracks()
    data = []
    
    for _ in range(NUM_SAMPLES):
        # اختيار تخصص عشوائي
        job = random.choice(track_jobs)
        track_id = job['track_id']
        track_name = job['track_name']
        seniority = job['seniority_level']
        
        required_exp = get_required_experience(seniority)
        
        # توليد خصائص المرشح (Candidate Features)
        # 20% من العينات ستكون سلبية (Negative Samples) لإجبار الموديل على تعلم الرفض
        is_negative_sample = random.random() < 0.20
        
        if is_negative_sample:
            # مرشح ضعيف: خبرة قليلة أو مهارات ضعيفة جداً
            cv_exp = max(0, required_exp - random.uniform(2, 6))
            core_skills_match = random.uniform(0.0, 0.3)
            secondary_skills_match = random.uniform(0.0, 0.2)
            tools_match = random.uniform(0.0, 0.2)
            education_weight = random.choice([0.0, 0.5, 1.0])
        else:
            # مرشح طبيعي: تباين في المهارات والخبرة
            cv_exp = max(0, required_exp + random.uniform(-3, 5))
            core_skills_match = random.uniform(0.3, 1.0)
            secondary_skills_match = random.uniform(0.2, 0.9)
            tools_match = random.uniform(0.2, 1.0)
            education_weight = random.choice([0.5, 1.0, 1.5, 2.0]) # محاكاة أوزان الشهادات
        
        # حساب الفجوة في الخبرة
        experience_gap = cv_exp - required_exp
        
        # كشف التزييف (Exaggeration Flag)
        # مرشح لديه خبرة سنة واحدة لكنه طابق 90% من المهارات
        exaggeration_flag = 1 if (cv_exp < 2 and core_skills_match > 0.85) else 0
        
        # ميزات الضوضاء (Noise Features) - لا علاقة لها بالنتيجة
        resume_word_count = random.randint(150, 1200)
        
        # ميزات التفاعل (Interaction Features) - السر في الأوزان الديناميكية
        exp_x_track = cv_exp * track_id
        skills_x_track = core_skills_match * track_id
        tools_x_track = tools_match * track_id
        
        # ==========================================
        # 5. حساب الـ Match Score (المنطق والـ Heuristic)
        # ==========================================
        # الحساب الأساسي (Base Score)
        # المهارات هي الأهم (40%)، ثم الخبرة (30%)، الأدوات (20%)، التعليم (10%)
        skill_score = (core_skills_match * 40) + (secondary_skills_match * 10)
        exp_score = 0
        if experience_gap >= 0:
            exp_score = min(30, 20 + experience_gap * 2) # مكافأة للخبرة الزيادة بسقف
        else:
            exp_score = max(0, 20 - abs(experience_gap) * 5) # خصم للخبرة الناقصة
            
        tools_score = tools_match * 20
        edu_score = education_weight * 10
        
        base_score = skill_score + exp_score + tools_score + edu_score
        
        # تطبيق الأوزان الديناميكية (Dynamic Weights) بناءً على نوع التخصص
        # لاحظ: هذا يجعل الموديل يتعلم أن track_id معين يغير من أهمية الخبرة/الأدوات
        if track_id % 2 == 0:  # محاكاة تخصصات الإدارة أو الـ Backend (الخبرة أهم)
            base_score = base_score + (exp_score * 0.1) + (tools_score * -0.1)
        else:  # محاكاة تخصصات الـ AI أو الـ Frontend (الأدوات والمهارات أهم)
            base_score = base_score + (tools_score * 0.1) + (exp_score * -0.1)
            
        # عقوبة التزييف
        if exaggeration_flag:
            base_score -= 25
            
        # ضوضاء جاوسية (Gaussian Noise) لمحاكاة التقييم البشري (Human Variance)
        # هذا يمنع الموديل من حفظ القواعد الرياضية الصارمة
        human_variance = np.random.normal(0, 3.5) # متوسط 0 وانحراف 3.5
        final_score = base_score + human_variance
        
        # ضمان أن السكور بين 0 و 100
        final_score = np.clip(final_score, 0, 100)
        
        # تخزين الصف
        data.append({
            'track_id': track_id,
            'track_name': track_name,
            'seniority_level': seniority,
            'required_years_of_experience': required_exp,
            'cv_years_of_experience': cv_exp,
            'experience_gap': experience_gap,
            'core_skills_match_ratio': core_skills_match,
            'secondary_skills_match_ratio': secondary_skills_match,
            'tools_match_ratio': tools_match,
            'education_weight': education_weight,
            'exaggeration_flag': exaggeration_flag,
            'exp_x_track': exp_x_track,
            'skills_x_track': skills_x_track,
            'tools_x_track': tools_x_track,
            'resume_word_count': resume_word_count, # Noise
            'match_score': round(final_score, 2) # Target
        })
        
    return pd.DataFrame(data)

# ==========================================
# 6. تشغيل السكريبت وحفظ الملفات
# ==========================================
if __name__ == "__main__":
    print(f"Starting Synthetic Data Generation for {NUM_SAMPLES} samples...")
    df = generate_dataset()
    
    # حفظ البيانات في CSV
    df.to_csv(OUTPUT_CSV, index=False)
    print(f"Dataset successfully saved to {OUTPUT_CSV}")
    
    # عرض ملخص سريع للبيانات للتأكد من صحتها
    print("\n--- Dataset Summary ---")
    print(df.describe())
    print("\n--- Sample Rows ---")
    print(df.head())
