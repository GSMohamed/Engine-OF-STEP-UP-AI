"""
LightGBM Training Script
Trains a LightGBM regression model on the synthetic CV dataset
and exports it to ONNX format for Node.js inference.
"""

import os
import sys
import json

# Ensure utf-8 output encoding on Windows console
if sys.platform == 'win32' and hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
import lightgbm as lgb
import onnxmltools
from onnxmltools.convert.lightgbm import convert as convert_lightgbm
from onnxmltools.convert.common.data_types import FloatTensorType

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ENGINE_DIR = os.path.join(SCRIPT_DIR, 'cv-analyzer-engine-v2')

CSV_DATA_PATH = os.path.join(ENGINE_DIR, 'synthetic_cv_dataset.csv')
JSON_DATA_PATH = os.path.join(ENGINE_DIR, 'training_data.json')
OUTPUT_MODEL_PATH = os.path.join(ENGINE_DIR, 'lightgbm_cv_scorer.onnx')
SCHEMA_PATH = os.path.join(ENGINE_DIR, 'onnx_schema.json')

def load_schema():
    with open(SCHEMA_PATH, 'r', encoding='utf-8') as f:
        schema = json.load(f)
    return schema['input_features']

def load_data():
    if os.path.exists(CSV_DATA_PATH):
        print(f"[Training] Loading dataset from CSV: {CSV_DATA_PATH}")
        df = pd.read_csv(CSV_DATA_PATH)
    elif os.path.exists(JSON_DATA_PATH):
        print(f"[Training] Loading dataset from JSON: {JSON_DATA_PATH}")
        with open(JSON_DATA_PATH, 'r', encoding='utf-8') as f:
            data = json.load(f)
        df = pd.DataFrame(data)
    else:
        raise FileNotFoundError(f"Neither CSV nor JSON dataset found in {ENGINE_DIR}")
    
    print(f"[Training] Loaded {len(df)} samples")
    return df

def prepare_features(df, feature_names):
    seniority_map = {'Junior': 1.0, 'Mid': 2.0, 'Senior': 3.0, 'Lead': 4.0}
    if 'seniority_level' in df.columns:
        df['seniority_level'] = df['seniority_level'].astype(str).map(seniority_map).fillna(1.0)

    # Populate one-hot track_id columns if not present
    for feat in feature_names:
        if feat.startswith('track_id_') and feat not in df.columns:
            track_num = int(feat.split('_')[2])
            df[feat] = (df['track_id'] == track_num).astype(float)

    # Verify all feature_names exist
    for feat in feature_names:
        if feat not in df.columns:
            df[feat] = 0.0

    X = df[feature_names].astype(np.float32).values
    
    # Target score
    target_col = 'match_score' if 'match_score' in df.columns else 'score'
    y = df[target_col].astype(np.float32).values

    return X, y

def main():
    print("=" * 60)
    print("[Training] LightGBM Model Training & ONNX Export")
    print("=" * 60)

    feature_names = load_schema()
    print(f"[Training] Loaded schema with {len(feature_names)} features")

    df = load_data()
    X, y = prepare_features(df, feature_names)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.15, random_state=42
    )
    print(f"[Training] Train set: {X_train.shape[0]} samples, Test set: {X_test.shape[0]} samples")

    params = {
        'objective': 'regression',
        'metric': 'rmse',
        'boosting_type': 'gbdt',
        'num_leaves': 31,
        'learning_rate': 0.05,
        'feature_fraction': 0.9,
        'bagging_fraction': 0.8,
        'bagging_freq': 5,
        'verbose': -1,
        'min_data_in_leaf': 20,
        'max_depth': 6,
        'lambda_l1': 0.1,
        'lambda_l2': 0.1,
        'seed': 42
    }

    train_data = lgb.Dataset(X_train, label=y_train, feature_name=feature_names)
    test_data = lgb.Dataset(X_test, label=y_test, reference=train_data, feature_name=feature_names)

    print("[Training] Fitting LightGBM model...")
    model = lgb.train(
        params,
        train_data,
        num_boost_round=200,
        valid_sets=[test_data],
        callbacks=[lgb.early_stopping(stopping_rounds=15), lgb.log_evaluation(period=50)]
    )

    y_pred = model.predict(X_test)
    rmse = np.sqrt(np.mean((y_test - y_pred) ** 2))
    mae = np.mean(np.abs(y_test - y_pred))
    print(f"[Training] Validation RMSE: {rmse:.4f}")
    print(f"[Training] Validation MAE:  {mae:.4f}")

    print("[Training] Exporting LightGBM to ONNX format...")
    initial_type = [('input', FloatTensorType([None, len(feature_names)]))]
    onnx_model = convert_lightgbm(
        model,
        initial_types=initial_type,
        target_opset=15
    )

    os.makedirs(os.path.dirname(OUTPUT_MODEL_PATH), exist_ok=True)
    onnxmltools.utils.save_model(onnx_model, OUTPUT_MODEL_PATH)
    file_size_kb = os.path.getsize(OUTPUT_MODEL_PATH) / 1024
    print(f"[Training] Model saved: {OUTPUT_MODEL_PATH} ({file_size_kb:.1f} KB)")
    print("=" * 60)
    print("[Training] LightGBM Training & ONNX Export Complete!")
    print("=" * 60)

if __name__ == '__main__':
    main()
