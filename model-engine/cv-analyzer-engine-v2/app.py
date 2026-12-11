from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse
import onnxruntime as ort
import numpy as np
import json
import time

app = FastAPI()

# ==========================================
# 1. تحميل الموديل والـ Schema (عشان نجرب الـ ONNX في بايثون الأول)
# ==========================================
print("Loading ONNX Model for testing...")
SESSION = ort.InferenceSession("xgboost_cv_scorer.onnx")
INPUT_NAME = SESSION.get_inputs()[0].name

with open("onnx_schema.json", "r") as f:
    SCHEMA = json.load(f)["input_features"]

# ==========================================
# 2. واجهة HTML بسيطة (عشان تختبر بالعيون)
# ==========================================
HTML_UI = """
<!DOCTYPE html>
<html>
<head>
    <title>ATS Model Testing UI</title>
    <style>
        body { font-family: Arial; padding: 20px; max-width: 600px; margin: auto; background: #f4f7f6; }
        input, select, button { width: 100%; padding: 10px; margin: 10px 0; border-radius: 5px; border: 1px solid #ccc; }
        button { background: #007bff; color: white; border: none; cursor: pointer; font-size: 16px; }
        .result { background: #d4edda; padding: 20px; border-radius: 5px; font-size: 24px; font-weight: bold; text-align: center; }
    </style>
</head>
<body>
    <h2>XGBoost ONNX Model Tester</h2>
    <form id="cvForm">
        <label>Track ID (1 to 49):</label>
        <input type="number" id="track_id" value="2" required>
        
        <label>Seniority Level (1=Junior, 2=Mid, 3=Senior, 4=Lead):</label>
        <input type="number" id="seniority" value="3" required>
        
        <label>Required Years of Experience:</label>
        <input type="number" id="req_exp" value="5" step="0.1" required>
        
        <label>CV Years of Experience:</label>
        <input type="number" id="cv_exp" value="6" step="0.1" required>
        
        <label>Core Skills Match (0.0 to 1.0):</label>
        <input type="number" id="core_skills" value="0.85" step="0.01" required>
        
        <label>Tools Match (0.0 to 1.0):</label>
        <input type="number" id="tools_match" value="0.90" step="0.01" required>
        
        <button type="button" onclick="predictScore()">Evaluate CV</button>
    </form>
    
    <div id="result" style="margin-top: 20px;"></div>

    <script>
        async function predictScore() {
            const data = {
                track_id: parseInt(document.getElementById('track_id').value),
                seniority: parseInt(document.getElementById('seniority').value),
                req_exp: parseFloat(document.getElementById('req_exp').value),
                cv_exp: parseFloat(document.getElementById('cv_exp').value),
                core_skills: parseFloat(document.getElementById('core_skills').value),
                tools_match: parseFloat(document.getElementById('tools_match').value)
            };
            
            const response = await fetch('/predict', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            const result = await response.json();
            document.getElementById('result').innerHTML = 
                `<div class="result">Match Score: ${result.score.toFixed(2)}%<br><small style="font-size: 14px; color: #555;">Inference Time: ${result.time_ms} ms</small></div>`;
        }
    </script>
</body>
</html>
"""

# ==========================================
# 3. الـ API Endpoints
# ==========================================
@app.get("/", response_class=HTMLResponse)
async def home():
    return HTML_UI

@app.post("/predict")
async def predict(data: dict):
    # 1. بناء الـ Array بنفس ترتيب الـ Schema
    input_array = []
    for feature in SCHEMA:
        if feature.startswith("track_id_"):
            track_num = int(feature.split("_")[2])
            input_array.append(1.0 if data.get("track_id") == track_num else 0.0)
        elif feature == "seniority_level":
            input_array.append(float(data.get("seniority", 1)))
        elif feature == "required_years_of_experience":
            input_array.append(float(data.get("req_exp", 0)))
        elif feature == "cv_years_of_experience":
            input_array.append(float(data.get("cv_exp", 0)))
        elif feature == "experience_gap":
            input_array.append(float(data.get("cv_exp", 0)) - float(data.get("req_exp", 0)))
        elif feature == "core_skills_match_ratio":
            input_array.append(float(data.get("core_skills", 0)))
        elif feature == "tools_match_ratio":
            input_array.append(float(data.get("tools_match", 0)))
        elif feature == "exp_x_track":
            input_array.append(float(data.get("cv_exp", 0)) * float(data.get("track_id", 1)))
        elif feature == "skills_x_track":
            input_array.append(float(data.get("core_skills", 0)) * float(data.get("track_id", 1)))
        elif feature == "tools_x_track":
            input_array.append(float(data.get("tools_match", 0)) * float(data.get("track_id", 1)))
        else:
            # الـ Features اللي مش متوفرة في الـ UI (زي exaggeration_flag, resume_word_count)
            input_array.append(0.0)

    # 2. تحويل لـ Numpy Array
    float32_data = np.array(input_array, dtype=np.float32).reshape(1, -1)

    # 3. الـ Inference
    start_time = time.time()
    outputs = SESSION.run(None, {INPUT_NAME: float32_data})
    inference_time = (time.time() - start_time) * 1000

    score = outputs[0].item()
    
    # 4. التأكد إن السكور بين 0 و 100
    final_score = max(0, min(100, float(score)))

    return {
        "score": final_score,
        "time_ms": round(inference_time, 2)
    }
