import pandas as pd
import numpy as np
import xgboost as xgb
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_squared_error, r2_score
from sklearn.pipeline import Pipeline
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder
import optuna
import onnxmltools
from skl2onnx.common.data_types import FloatTensorType, StringTensorType
import warnings
import json
import os

warnings.filterwarnings('ignore')

OUTPUT_DIR = 'training/cv-analyzer-engine-v2'

# ==========================================
# 1. تحميل البيانات والإعداد (Data Loading)
# ==========================================
def load_data(filepath):
    print("Loading dataset...")
    df = pd.read_csv(filepath)
    
    # التخلص من track_id لتجنب التداخل الخطي (Multicollinearity)
    if 'track_id' in df.columns:
        df = df.drop(columns=['track_id'])
        
    # فصل الـ Target عن الـ Features
    X = df.drop(columns=['match_score'])
    y = df['match_score'].astype(np.float32)
    
    # تحديد الأعمدة النصية والرقمية
    categorical_features = ['track_name', 'seniority_level']
    numeric_features = [col for col in X.columns if col not in categorical_features]
    
    return X, y, categorical_features, numeric_features

# ==========================================
# 2. بناء الـ Preprocessing Pipeline
# ==========================================
def build_preprocessor(categorical_features, numeric_features):
    categorical_transformer = OneHotEncoder(handle_unknown='ignore', sparse_output=False)
    preprocessor = ColumnTransformer(
        transformers=[
            ('cat', categorical_transformer, categorical_features),
            ('num', 'passthrough', numeric_features)
        ]
    )
    return preprocessor

# ==========================================
# 3. تدريب الموديل الأساسي (Baseline Model)
# ==========================================
def train_baseline(X_train, y_train, X_test, y_test, preprocessor):
    print("\n--- Training Baseline Model ---")
    baseline_pipeline = Pipeline(steps=[
        ('preprocessor', preprocessor),
        ('regressor', xgb.XGBRegressor(objective='reg:squarederror', random_state=42))
    ])
    
    baseline_pipeline.fit(X_train, y_train)
    preds = baseline_pipeline.predict(X_test)
    
    rmse = np.sqrt(mean_squared_error(y_test, preds))
    r2 = r2_score(y_test, preds)
    
    print(f"Baseline RMSE: {rmse:.4f}")
    print(f"Baseline R2 Score: {r2:.4f}")
    return baseline_pipeline

# ==========================================
# 4. ضبط الـ Hyperparameters باستخدام Optuna
# ==========================================
def optimize_with_optuna(X_train, y_train, X_test, y_test, preprocessor):
    print("\n--- Starting Optuna Hyperparameter Tuning (20 Trials) ---")
    
    def objective(trial):
        param = {
            'regressor__max_depth': trial.suggest_int('max_depth', 3, 7),
            'regressor__learning_rate': trial.suggest_float('learning_rate', 0.01, 0.3, log=True),
            'regressor__n_estimators': trial.suggest_int('n_estimators', 50, 200),
            'regressor__subsample': trial.suggest_float('subsample', 0.6, 1.0),
            'regressor__colsample_bytree': trial.suggest_float('colsample_bytree', 0.6, 1.0),
            'regressor__gamma': trial.suggest_float('gamma', 0, 5),
            'regressor__alpha': trial.suggest_float('alpha', 0, 5)
        }
        
        pipeline = Pipeline(steps=[
            ('preprocessor', preprocessor),
            ('regressor', xgb.XGBRegressor(objective='reg:squarederror', random_state=42))
        ])
        
        pipeline.set_params(**param)
        pipeline.fit(X_train, y_train)
        preds = pipeline.predict(X_test)
        return np.sqrt(mean_squared_error(y_test, preds))

    study = optuna.create_study(direction='minimize')
    study.optimize(objective, n_trials=20)
    
    print(f"Best RMSE found: {study.best_value:.4f}")
    print("Best parameters:", study.best_params)
    return study.best_params

# ==========================================
# 5. تدريب الموديل النهائي وتصديره كـ ONNX
# ==========================================
def train_final_and_export_onnx(X, y, preprocessor, best_params):
    print("\n--- Training Final Model & Exporting to ONNX ---")
    
    final_pipeline = Pipeline(steps=[
        ('preprocessor', preprocessor),
        ('regressor', xgb.XGBRegressor(objective='reg:squarederror', random_state=42))
    ])
    
    final_params = {f"regressor__{k}": v for k, v in best_params.items()}
    final_pipeline.set_params(**final_params)
    final_pipeline.fit(X, y)
    
    initial_types = []
    for col in X.columns:
        if X[col].dtype == 'object':
            initial_types.append((col, StringTensorType([None, 1])))
        else:
            initial_types.append((col, FloatTensorType([None, 1])))
    
    # تصدير الموديل بالكامل
    onnx_model = onnxmltools.convert_sklearn(
        final_pipeline, 
        initial_types=initial_types,
        target_opset=15
    )
    
    output_filename = os.path.join(OUTPUT_DIR, 'xgboost_cv_scorer.onnx')
    onnxmltools.save_model(onnx_model, output_filename)
    print(f"✅ ONNX Model successfully saved as {output_filename}")
    
    schema = {"input_features": list(X.columns)}
    schema_path = os.path.join(OUTPUT_DIR, 'onnx_schema.json')
    with open(schema_path, 'w') as f:
        json.dump(schema, f, indent=2)
    print(f"✅ ONNX input schema saved as {schema_path}")

# ==========================================
# 6. نقطة البداية (Main Execution)
# ==========================================
if __name__ == "__main__":
    CSV_PATH = os.path.join(OUTPUT_DIR, 'synthetic_cv_dataset.csv')
    
    X, y, cat_features, num_features = load_data(CSV_PATH)
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    preprocessor = build_preprocessor(cat_features, num_features)
    train_baseline(X_train, y_train, X_test, y_test, preprocessor)
    best_params = optimize_with_optuna(X_train, y_train, X_test, y_test, preprocessor)
    train_final_and_export_onnx(X, y, preprocessor, best_params)
    
    print("\n🚀 Pipeline Completed Successfully!")
