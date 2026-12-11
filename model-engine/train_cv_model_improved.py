"""
CV Analyzer ML Training Pipeline - IMPROVED VERSION
Trains an enhanced neural network on ResumeAtlas dataset
"""

import pandas as pd
import numpy as np
import tensorflow as tf
from tensorflow import keras
from tensorflow.keras import layers, Model
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder, StandardScaler
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.decomposition import TruncatedSVD
import pickle
import re
import os
from collections import Counter

# Set random seeds
np.random.seed(42)
tf.random.set_seed(42)

print("=" * 70)
print("CV Analyzer ML Training Pipeline - IMPROVED")
print("=" * 70)

# ============================================
# 1. LOAD DATA
# ============================================
print("\n[1/8] Loading ResumeAtlas data...")

data_path = '../datasets/training/ResumeAtlas_Preprocessed.csv'
if not os.path.exists(data_path):
    data_path = 'datasets/training/ResumeAtlas_Preprocessed.csv'

df = pd.read_csv(data_path)
print(f"✓ Loaded {len(df)} CV records")
print(f"✓ Original categories: {len(df['Category'].unique())}")

# ============================================
# 2. GROUP SIMILAR CLASSES (Reduce from 43 to ~15)
# ============================================
print("\n[2/8] Grouping similar job categories...")

CATEGORY_GROUPS = {
    'IT_Software_Developer': [
        'Java Developer', 'Python Developer', 'React Developer', 
        'DotNet Developer', 'SQL Developer', 'Web Designing',
        'SAP Developer', 'ETL Developer', 'Database'
    ],
    'IT_DevOps_Infrastructure': [
        'DevOps', 'Network Security Engineer', 'Testing'
    ],
    'Data_AI': [
        'Data Science', 'Blockchain'
    ],
    'Finance_Accounting': [
        'Accountant', 'Finance', 'Banking'
    ],
    'Business_Management': [
        'Business Analyst', 'Management', 'Operations Manager', 
        'PMO', 'Consultant', 'Human Resources'
    ],
    'Engineering_Technical': [
        'Civil Engineer', 'Mechanical Engineer', 'Electrical Engineering',
        'Architecture', 'Building and Construction', 'Agriculture'
    ],
    'Sales_Marketing': [
        'Sales', 'Public Relations', 'Digital Media', 'BPO'
    ],
    'Creative_Design': [
        'Arts', 'Designing', 'Apparel', 'Digital Media'
    ],
    'Legal': ['Advocate'],
    'Education': ['Education'],
    'Healthcare_Fitness': ['Health and Fitness'],
    'Automotive_Aviation': ['Automobile', 'Aviation'],
    'Food_Beverage': ['Food and Beverages'],
    'IT_General': ['Information Technology']
}

# Create reverse mapping
def map_to_group(category):
    for group, categories in CATEGORY_GROUPS.items():
        if category in categories:
            return group
    return 'Other'

df['Category_Group'] = df['Category'].apply(map_to_group)

# Check the distribution
print(f"✓ Reduced to {len(df['Category_Group'].unique())} groups:")
for group, count in df['Category_Group'].value_counts().items():
    print(f"   - {group}: {count} CVs")

# ============================================
# 3. IMPROVED FEATURE EXTRACTION
# ============================================
print("\n[3/8] Extracting enhanced features...")

# Extended skill lists
TECH_SKILLS = [
    'python', 'javascript', 'java', 'react', 'angular', 'vue', 'node', 'django',
    'flask', 'express', 'mongodb', 'postgresql', 'mysql', 'sql', 'aws', 'azure',
    'docker', 'kubernetes', 'git', 'ci/cd', 'linux', 'html', 'css', 'typescript',
    'php', 'ruby', 'go', 'rust', 'c++', 'c#', '.net', 'spring', 'hibernate',
    'tensorflow', 'pytorch', 'scikit-learn', 'pandas', 'numpy', 'matplotlib',
    'tableau', 'powerbi', 'excel', 'spark', 'hadoop', 'kafka', 'elasticsearch',
    'redis', 'rabbitmq', 'nginx', 'apache', 'terraform', 'ansible', 'jenkins',
    'jira', 'confluence', 'bitbucket', 'github', 'gitlab', 'vscode', 'intellij',
    'eclipse', 'postman', 'selenium', 'junit', 'maven', 'gradle', 'npm', 'yarn',
    'webpack', 'babel', 'sass', 'less', 'bootstrap', 'tailwind', 'materialui',
    'graphql', 'rest', 'soap', 'api', 'microservices', 'serverless', 'lambda'
]

SOFT_SKILLS = [
    'communication', 'leadership', 'teamwork', 'problem solving', 'analytical',
    'creativity', 'time management', 'project management', 'collaboration',
    'presentation', 'negotiation', 'critical thinking', 'adaptability',
    'organization', 'attention to detail', 'multitasking', 'initiative',
    'decision making', 'conflict resolution', 'mentoring', 'coaching'
]

EDUCATION_KEYWORDS = {
    'phd': ['phd', 'ph.d', 'doctorate', 'doctoral', 'd.phil'],
    'master': ['master', 'mba', 'msc', 'ma', 'ms ', 'm.s', 'm.tech'],
    'bachelor': ['bachelor', 'bsc', 'ba', 'bs ', 'b.s', 'b.tech', 'btech', 'undergraduate'],
    'diploma': ['diploma', 'associate', 'certificate', 'certified'],
    'high_school': ['high school', 'secondary', 'ged']
}

EXPERIENCE_PATTERNS = [
    r'(\d+)\+?\s*years?\s*(?:of\s*)?experience',
    r'(\d+)\+?\s*yrs?\s*(?:of\s*)?exp',
    r'experience\s*:\s*(\d+)\+?\s*years?',
    r'(\d+)\+?\s*years?\s*(?:in\s*)?(?:software|industry|relevant|professional)',
    r'(\d+)\+?\s*yrs?\s*(?:of\s*)?(?:relevant|professional|work)'
]

JOB_LEVEL_INDICATORS = {
    'senior': ['senior', 'sr.', 'lead', 'principal', 'architect', 'staff'],
    'mid': ['mid', 'intermediate', 'associate'],
    'junior': ['junior', 'jr.', 'entry', 'intern', 'trainee', 'fresh']
}

def extract_features_improved(text):
    """Extract enhanced numerical features from CV text"""
    text_lower = str(text).lower()
    
    features = {}
    
    # 1. Tech skills (more detailed)
    features['tech_skills_count'] = sum(1 for skill in TECH_SKILLS if skill in text_lower)
    features['tech_skills_density'] = features['tech_skills_count'] / max(len(text.split()), 1) * 100
    
    # 2. Soft skills
    features['soft_skills_count'] = sum(1 for skill in SOFT_SKILLS if skill in text_lower)
    
    # 3. Education level (0-5)
    education_level = 0
    for level, keywords in EDUCATION_KEYWORDS.items():
        for kw in keywords:
            if kw in text_lower:
                education_level = {'high_school': 1, 'diploma': 2, 'bachelor': 3, 'master': 4, 'phd': 5}[level]
                break
        if education_level > 0:
            break
    features['education_level'] = education_level
    
    # 4. Years of experience
    years_exp = 0
    for pattern in EXPERIENCE_PATTERNS:
        match = re.search(pattern, text_lower)
        if match:
            years_exp = int(match.group(1))
            break
    features['years_experience'] = min(years_exp, 30)  # Cap at 30 years
    
    # 5. Seniority level
    seniority_score = 0
    for level, indicators in JOB_LEVEL_INDICATORS.items():
        for ind in indicators:
            if ind in text_lower:
                seniority_score = {'junior': 1, 'mid': 2, 'senior': 3}[level]
                break
        if seniority_score > 0:
            break
    features['seniority_level'] = seniority_score
    
    # 6. Document metrics
    words = text.split()
    features['word_count'] = len(words)
    features['char_count'] = len(text)
    features['avg_word_length'] = np.mean([len(w) for w in words]) if words else 0
    
    # 7. Section presence
    sections = {
        'has_education': ['education', 'academic', 'degree', 'university', 'college', 'school'],
        'has_experience': ['experience', 'employment', 'work history', 'career', 'professional'],
        'has_skills': ['skills', 'technologies', 'tools', 'expertise', 'competencies'],
        'has_projects': ['projects', 'portfolio', 'github', 'contributions'],
        'has_certifications': ['certifications', 'certificates', 'awards', 'licenses']
    }
    for section_name, keywords in sections.items():
        features[section_name] = int(any(kw in text_lower for kw in keywords))
    
    # 8. Keyword density for domain
    domain_keywords = {
        'software': ['software', 'development', 'programming', 'coding', 'engineering'],
        'data': ['data', 'analytics', 'machine learning', 'ai', 'statistics', 'visualization'],
        'management': ['management', 'leadership', 'strategy', 'planning', 'operations'],
        'finance': ['finance', 'accounting', 'budget', 'financial', 'audit', 'tax'],
        'marketing': ['marketing', 'sales', 'brand', 'customer', 'market research']
    }
    for domain, keywords in domain_keywords.items():
        features[f'{domain}_mentions'] = sum(text_lower.count(kw) for kw in keywords)
    
    return list(features.values())

# Extract features
print("  Extracting features from all CVs...")
features_list = df['Text'].apply(extract_features_improved).tolist()
X_structured = np.array(features_list)

# Add TF-IDF features
print("  Computing TF-IDF features...")
tfidf = TfidfVectorizer(
    max_features=500,  # Reduced from 1000 for faster training
    min_df=2,
    max_df=0.95,
    ngram_range=(1, 2),
    stop_words='english'
)
X_tfidf = tfidf.fit_transform(df['Text'])

# Reduce dimensionality with SVD
print("  Reducing TF-IDF dimensions with SVD...")
svd = TruncatedSVD(n_components=100, random_state=42)
X_tfidf_reduced = svd.fit_transform(X_tfidf)

# Combine structured + TF-IDF features
X = np.hstack([X_structured, X_tfidf_reduced])

# Encode grouped categories
label_encoder = LabelEncoder()
y = label_encoder.fit_transform(df['Category_Group'])

print(f"✓ Feature matrix shape: {X.shape}")
print(f"✓ Number of classes: {len(np.unique(y))}")
print(f"✓ Feature types: {X_structured.shape[1]} structured + {X_tfidf_reduced.shape[1]} TF-IDF")

# ============================================
# 4. PREPROCESSING
# ============================================
print("\n[4/8] Preprocessing features...")

# Normalize
scaler = StandardScaler()
X_scaled = scaler.fit_transform(X)

# Split with stratification
X_train, X_test, y_train, y_test = train_test_split(
    X_scaled, y, test_size=0.2, random_state=42, stratify=y
)

print(f"✓ Training set: {X_train.shape}")
print(f"✓ Test set: {X_test.shape}")

# ============================================
# 5. COMPUTE CLASS WEIGHTS (Handle imbalance)
# ============================================
print("\n[5/8] Computing class weights...")

class_counts = Counter(y_train)
total_samples = len(y_train)
num_classes = len(np.unique(y))

class_weights = {}
for class_idx, count in class_counts.items():
    class_weights[class_idx] = total_samples / (num_classes * count)

print(f"✓ Class weights computed for {num_classes} classes")
max_weight = max(class_weights.values())
min_weight = min(class_weights.values())
print(f"   Min weight: {min_weight:.2f}, Max weight: {max_weight:.2f}")

# ============================================
# 6. BUILD IMPROVED MODEL
# ============================================
print("\n[6/8] Building improved neural network...")

input_dim = X.shape[1]
num_classes = len(np.unique(y))

# Input layer
inputs = layers.Input(shape=(input_dim,))

# First block
x = layers.Dense(256, activation='relu')(inputs)
x = layers.BatchNormalization()(x)
x = layers.Dropout(0.4)(x)

# Second block
x = layers.Dense(128, activation='relu')(x)
x = layers.BatchNormalization()(x)
x = layers.Dropout(0.3)(x)

# Third block
x = layers.Dense(64, activation='relu')(x)
x = layers.BatchNormalization()(x)
x = layers.Dropout(0.2)(x)

# Fourth block
x = layers.Dense(32, activation='relu')(x)
x = layers.Dropout(0.1)(x)

# Output layer
outputs = layers.Dense(num_classes, activation='softmax')(x)

model = Model(inputs, outputs)

# Use Adam with learning rate scheduling
initial_lr = 0.001
optimizer = keras.optimizers.Adam(learning_rate=initial_lr)

model.compile(
    optimizer=optimizer,
    loss='sparse_categorical_crossentropy',
    metrics=['accuracy']
)

print("✓ Model architecture:")
model.summary()

# ============================================
# 7. TRAIN WITH CALLBACKS
# ============================================
print("\n[7/8] Training improved model...")

# Callbacks
early_stopping = keras.callbacks.EarlyStopping(
    monitor='val_accuracy',
    patience=15,
    restore_best_weights=True,
    verbose=1
)

lr_scheduler = keras.callbacks.ReduceLROnPlateau(
    monitor='val_loss',
    factor=0.5,
    patience=5,
    min_lr=1e-6,
    verbose=1
)

history = model.fit(
    X_train, y_train,
    validation_split=0.2,
    epochs=100,
    batch_size=64,
    class_weight=class_weights,
    callbacks=[early_stopping, lr_scheduler],
    verbose=1
)

# Evaluate
print("\n  Evaluating on test set...")
test_loss, test_acc = model.evaluate(X_test, y_test, verbose=0)
print(f"✓ Test accuracy: {test_acc:.2%}")

# ============================================
# 8. SAVE MODEL & ARTIFACTS
# ============================================
print("\n[8/8] Saving improved model...")

output_dir = '../cv-analyzer-engine/ml-model'
if not os.path.exists(output_dir):
    output_dir = 'cv-analyzer-engine/ml-model'
os.makedirs(output_dir, exist_ok=True)

# Save Keras model
model.save(f'{output_dir}/cv_classifier_model_improved.keras')
print(f"✓ Saved model to {output_dir}/cv_classifier_model_improved.keras")

# Save all artifacts
with open(f'{output_dir}/scaler.pkl', 'wb') as f:
    pickle.dump(scaler, f)
    
with open(f'{output_dir}/label_encoder.pkl', 'wb') as f:
    pickle.dump(label_encoder, f)
    
with open(f'{output_dir}/tfidf_vectorizer.pkl', 'wb') as f:
    pickle.dump(tfidf, f)
    
with open(f'{output_dir}/svd_transformer.pkl', 'wb') as f:
    pickle.dump(svd, f)

# Save metadata
feature_names = [
    'tech_skills_count', 'tech_skills_density', 'soft_skills_count', 'education_level',
    'years_experience', 'seniority_level', 'word_count', 'char_count', 'avg_word_length',
    'has_education', 'has_experience', 'has_skills', 'has_projects', 'has_certifications',
    'software_mentions', 'data_mentions', 'management_mentions', 'finance_mentions', 'marketing_mentions'
] + [f'tfidf_{i}' for i in range(100)]

metadata = {
    'feature_names': feature_names,
    'num_classes': num_classes,
    'classes': label_encoder.classes_.tolist(),
    'tech_skills_list': TECH_SKILLS,
    'soft_skills_list': SOFT_SKILLS,
    'input_dim': input_dim,
    'test_accuracy': float(test_acc),
    'category_groups': CATEGORY_GROUPS
}

with open(f'{output_dir}/metadata_improved.pkl', 'wb') as f:
    pickle.dump(metadata, f)

print(f"✓ Saved all artifacts to {output_dir}/")

print("\n" + "=" * 70)
print("✓ Training completed successfully!")
print("=" * 70)
print(f"\n🎯 Improved Model Results:")
print(f"   Classes: {num_classes} (reduced from 43)")
print(f"   Features: {input_dim} (enhanced)")
print(f"   Test Accuracy: {test_acc:.2%}")

print(f"\n📊 Job Categories:")
for i, cls in enumerate(label_encoder.classes_):
    count = sum(y == i)
    print(f"   {i+1:2d}. {cls:30s} ({count} CVs)")

# Save training history
import json
history_dict = {k: [float(v) for v in vals] for k, vals in history.history.items()}
with open(f'{output_dir}/training_history_improved.json', 'w') as f:
    json.dump(history_dict, f, indent=2)

print(f"\n✓ Saved training history")
