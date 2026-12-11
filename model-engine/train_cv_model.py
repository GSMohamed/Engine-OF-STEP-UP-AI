"""
CV Analyzer ML Training Pipeline
Trains a neural network on ResumeAtlas dataset for CV-job matching
"""

import pandas as pd
import numpy as np
import tensorflow as tf
from tensorflow import keras
from tensorflow.keras import layers, Model
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder, StandardScaler
import pickle
import re
import os

# Set random seeds for reproducibility
np.random.seed(42)
tf.random.set_seed(42)

print("=" * 60)
print("CV Analyzer ML Training Pipeline")
print("=" * 60)

# ============================================
# 1. LOAD DATA
# ============================================
print("\n[1/6] Loading ResumeAtlas data...")

data_path = '../datasets/training/ResumeAtlas_Preprocessed.csv'
if not os.path.exists(data_path):
    data_path = 'datasets/training/ResumeAtlas_Preprocessed.csv'

df = pd.read_csv(data_path)
print(f"✓ Loaded {len(df)} CV records")
print(f"✓ Columns: {list(df.columns)}")
print(f"✓ Categories: {df['Category'].value_counts().head(10).to_dict()}")

# ============================================
# 2. FEATURE EXTRACTION
# ============================================
print("\n[2/6] Extracting features from CVs...")

# Common IT/Software skills
TECH_SKILLS = [
    'python', 'javascript', 'java', 'react', 'angular', 'vue', 'node', 'django',
    'flask', 'express', 'mongodb', 'postgresql', 'mysql', 'sql', 'aws', 'azure',
    'docker', 'kubernetes', 'git', 'ci/cd', 'linux', 'html', 'css', 'typescript',
    'php', 'ruby', 'go', 'rust', 'c++', 'c#', '.net', 'spring', 'hibernate',
    'tensorflow', 'pytorch', 'scikit-learn', 'pandas', 'numpy', 'matplotlib',
    'tableau', 'powerbi', 'excel', 'spark', 'hadoop', 'kafka', 'elasticsearch',
    'redis', 'rabbitmq', 'nginx', 'apache', 'terraform', 'ansible', 'jenkins'
]

# Soft skills
SOFT_SKILLS = [
    'communication', 'leadership', 'teamwork', 'problem solving', 'analytical',
    'creativity', 'time management', 'project management', 'collaboration',
    'presentation', 'negotiation', 'critical thinking', 'adaptability',
    'organization', 'attention to detail', 'multitasking', 'initiative'
]

# Education levels
EDUCATION_KEYWORDS = {
    'phd': ['phd', 'ph.d', 'doctorate', 'doctoral'],
    'master': ['master', 'mba', 'msc', 'ma', 'ms '],
    'bachelor': ['bachelor', 'bsc', 'ba', 'bs ', 'b.tech', 'btech', 'degree'],
    'diploma': ['diploma', 'associate'],
    'high_school': ['high school', 'secondary', 'ged']
}

# Experience patterns
EXPERIENCE_PATTERNS = [
    r'(\d+)\+?\s*years?\s*(?:of\s*)?experience',
    r'(\d+)\+?\s*yrs?\s*(?:of\s*)?exp',
    r'experience\s*:\s*(\d+)\+?\s*years?',
    r'(\d+)\+?\s*years?\s*(?:in\s*)?(?:software|industry|relevant|professional)'
]

def extract_features(text):
    """Extract numerical features from CV text"""
    text_lower = str(text).lower()
    
    # Tech skills count
    tech_count = sum(1 for skill in TECH_SKILLS if skill in text_lower)
    
    # Soft skills count
    soft_count = sum(1 for skill in SOFT_SKILLS if skill in text_lower)
    
    # Education level (0=none, 1=hs, 2=diploma, 3=bachelor, 4=master, 5=phd)
    education_level = 0
    for level, keywords in EDUCATION_KEYWORDS.items():
        for kw in keywords:
            if kw in text_lower:
                education_level = {'high_school': 1, 'diploma': 2, 'bachelor': 3, 'master': 4, 'phd': 5}[level]
                break
        if education_level > 0:
            break
    
    # Years of experience
    years_exp = 0
    for pattern in EXPERIENCE_PATTERNS:
        match = re.search(pattern, text_lower)
        if match:
            years_exp = int(match.group(1))
            break
    
    # Text length (as proxy for CV completeness)
    text_length = len(text)
    word_count = len(text.split())
    
    # Has key sections
    has_education = 'education' in text_lower or 'degree' in text_lower
    has_experience = 'experience' in text_lower or 'work' in text_lower
    has_skills = 'skill' in text_lower or 'technology' in text_lower
    
    # Certifications count (approximate)
    cert_indicators = ['certified', 'certificate', 'certification', 'aws', 'google', 'microsoft', 'cisco']
    cert_count = sum(1 for ind in cert_indicators if ind in text_lower)
    
    return [
        tech_count,           # 0
        soft_count,           # 1
        education_level,      # 2
        years_exp,            # 3
        text_length,          # 4
        word_count,           # 5
        int(has_education),   # 6
        int(has_experience),  # 7
        int(has_skills),      # 8
        cert_count            # 9
    ]

# Extract features for all CVs
print("  Extracting features from all CVs...")
features_list = df['Text'].apply(extract_features).tolist()
X = np.array(features_list)

# Encode categories (job titles)
label_encoder = LabelEncoder()
y = label_encoder.fit_transform(df['Category'])

print(f"✓ Feature matrix shape: {X.shape}")
print(f"✓ Number of classes: {len(np.unique(y))}")
print(f"✓ Feature names: tech_skills, soft_skills, education, experience, text_length, words, has_edu, has_exp, has_skills, certs")

# ============================================
# 3. PREPROCESSING
# ============================================
print("\n[3/6] Preprocessing features...")

# Normalize numerical features
scaler = StandardScaler()
X_scaled = scaler.fit_transform(X)

# Split data
X_train, X_test, y_train, y_test = train_test_split(
    X_scaled, y, test_size=0.2, random_state=42, stratify=y
)

print(f"✓ Training set: {X_train.shape}")
print(f"✓ Test set: {X_test.shape}")

# ============================================
# 4. BUILD MODEL
# ============================================
print("\n[4/6] Building neural network...")

num_classes = len(np.unique(y))
input_dim = X.shape[1]

model = keras.Sequential([
    layers.Input(shape=(input_dim,)),
    layers.Dense(128, activation='relu'),
    layers.Dropout(0.3),
    layers.Dense(64, activation='relu'),
    layers.Dropout(0.2),
    layers.Dense(32, activation='relu'),
    layers.Dense(num_classes, activation='softmax')
])

model.compile(
    optimizer='adam',
    loss='sparse_categorical_crossentropy',
    metrics=['accuracy']
)

print("✓ Model architecture:")
model.summary()

# ============================================
# 5. TRAIN MODEL
# ============================================
print("\n[5/6] Training model...")

early_stopping = keras.callbacks.EarlyStopping(
    monitor='val_loss',
    patience=10,
    restore_best_weights=True
)

history = model.fit(
    X_train, y_train,
    validation_split=0.2,
    epochs=50,
    batch_size=32,
    callbacks=[early_stopping],
    verbose=1
)

# Evaluate
print("\n  Evaluating on test set...")
test_loss, test_acc = model.evaluate(X_test, y_test, verbose=0)
print(f"✓ Test accuracy: {test_acc:.2%}")

# ============================================
# 6. SAVE MODEL & ARTIFACTS
# ============================================
print("\n[6/6] Saving model...")

# Create output directory
output_dir = '../cv-analyzer-engine/ml-model'
if not os.path.exists(output_dir):
    output_dir = 'cv-analyzer-engine/ml-model'
os.makedirs(output_dir, exist_ok=True)

# Save Keras model
model.save(f'{output_dir}/cv_classifier_model.keras')
print(f"✓ Saved model to {output_dir}/cv_classifier_model.keras")

# Save scaler
with open(f'{output_dir}/scaler.pkl', 'wb') as f:
    pickle.dump(scaler, f)
print(f"✓ Saved scaler to {output_dir}/scaler.pkl")

# Save label encoder
with open(f'{output_dir}/label_encoder.pkl', 'wb') as f:
    pickle.dump(label_encoder, f)
print(f"✓ Saved label encoder to {output_dir}/label_encoder.pkl")

# Save feature metadata
feature_metadata = {
    'feature_names': [
        'tech_skills_count', 'soft_skills_count', 'education_level',
        'years_experience', 'text_length', 'word_count',
        'has_education_section', 'has_experience_section', 'has_skills_section',
        'certifications_count'
    ],
    'num_classes': num_classes,
    'classes': label_encoder.classes_.tolist(),
    'tech_skills_list': TECH_SKILLS,
    'soft_skills_list': SOFT_SKILLS,
    'input_dim': input_dim
}

with open(f'{output_dir}/metadata.pkl', 'wb') as f:
    pickle.dump(feature_metadata, f)
print(f"✓ Saved metadata to {output_dir}/metadata.pkl")

print("\n" + "=" * 60)
print("✓ Training completed successfully!")
print("=" * 60)
print(f"\nModel can classify CVs into {num_classes} job categories:")
for i, cls in enumerate(label_encoder.classes_):
    print(f"  {i+1}. {cls}")

# Save training history
import json
history_dict = {k: [float(v) for v in vals] for k, vals in history.history.items()}
with open(f'{output_dir}/training_history.json', 'w') as f:
    json.dump(history_dict, f, indent=2)
print(f"\n✓ Saved training history to {output_dir}/training_history.json")
