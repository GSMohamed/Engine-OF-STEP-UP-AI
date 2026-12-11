import json
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.metrics import confusion_matrix
import xgboost as xgb

lines = [json.loads(x) for x in open('features.jsonl', encoding='utf8')]
y = np.array([x['label'] for x in lines])
ids = [x['cv_id'] for x in lines]
baseline_scores = np.array([x['features']['req_cov'] * 0.7 + (x['features']['cv_tech_ratio'] or 0) * 0.3 for x in lines])

X = []
for row in lines:
    f = row['features']
    X.append([f.get(k, 0) for k in ['req_cov', 'req_direct_cov', 'req_missing_count', 'cv_skill_count', 'years_gap', 'years_req']])
X = np.array(X)

X_train, X_test, y_train, y_test, id_train, id_test, b_train, b_test = train_test_split(X, y, ids, baseline_scores, test_size=0.05, random_state=42)

clf = xgb.XGBClassifier(n_estimators=50, max_depth=3, learning_rate=0.1, random_state=42)
clf.fit(X_train, y_train)
y_pred_proba = clf.predict_proba(X_test)[:, 1]

print('Test IDs:', id_test)

b_pred = (b_test >= 0.5).astype(int)
tn, fp, fn, tp = confusion_matrix(y_test, b_pred, labels=[0,1]).ravel()
print(f'Baseline @0.5 -> TP:{tp} FP:{fp} FN:{fn} TN:{tn}')

x_pred = (y_pred_proba >= 0.5).astype(int)
tn, fp, fn, tp = confusion_matrix(y_test, x_pred, labels=[0,1]).ravel()
print(f'XGBoost  @0.5 -> TP:{tp} FP:{fp} FN:{fn} TN:{tn}')
