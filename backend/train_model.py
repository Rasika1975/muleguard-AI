import pandas as pd
import numpy as np
import joblib
import os
import shap
from xgboost import XGBClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, roc_auc_score

# 1. Featured dataset load karein
print("Loading featured dataset...")
df = pd.read_csv('data/featured_transactions.csv')

# 2. Features select karein (Graph + Behavioral + Transaction features)
FEATURE_COLS = [
    'amount',
    'type_transfer',
    'orig_fan_in',
    'orig_fan_out',
    'dest_fan_in',
    'dest_fan_out',
    'orig_balance_diff',
    'dest_balance_diff',
    'is_full_drain',
    'orig_total_txns',
    'dest_total_txns',
    'amount_to_balance_ratio'
]

X = df[FEATURE_COLS].fillna(0)
y = df['isFraud']

# 3. Train/Test Split (stratify zaroori hai taaki fraud ratio dono mein same rahe)
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42, stratify=y
)

# 4. Imbalanced data handle karne ke liye scale_pos_weight calculate karein
neg_count = (y_train == 0).sum()
pos_count = (y_train == 1).sum()
scale_pos_weight = neg_count / max(pos_count, 1)
print(f"Training rows: {len(X_train)} | Frauds: {pos_count} | scale_pos_weight: {scale_pos_weight:.2f}")

# 5. XGBoost Model train karein
print("Training XGBoost model...")
model = XGBClassifier(
    n_estimators=200,
    max_depth=5,
    learning_rate=0.05,
    scale_pos_weight=scale_pos_weight,
    eval_metric='logloss',
    random_state=42,
    n_jobs=-1
)
model.fit(X_train, y_train)

# 6. Model evaluate karein
y_pred = model.predict(X_test)
y_prob = model.predict_proba(X_test)[:, 1]

print("\n--- Classification Report ---")
print(classification_report(y_test, y_pred, digits=4))
print(f"ROC-AUC Score: {roc_auc_score(y_test, y_prob):.4f}")

# 7. SHAP Explainer banayein
print("\nBuilding SHAP TreeExplainer...")
explainer = shap.TreeExplainer(model)

# 8. Model, Explainer aur Feature list save karein
os.makedirs('models', exist_ok=True)
joblib.dump(model, 'models/mule_xgb_model.pkl')
joblib.dump(explainer, 'models/shap_explainer.pkl')
joblib.dump(FEATURE_COLS, 'models/feature_cols.pkl')

print("\nDone! Saved:")
print(" - models/mule_xgb_model.pkl")
print(" - models/shap_explainer.pkl")
print(" - models/feature_cols.pkl")