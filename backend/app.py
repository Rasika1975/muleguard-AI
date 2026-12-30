from flask import Flask, request, jsonify
from flask_cors import CORS
import pandas as pd
import numpy as np
import joblib
import os
from graph_features import extract_graph_features

app = Flask(__name__)
CORS(app)  # React frontend se API calls allow karne ke liye

# Saved Model, SHAP Explainer aur Feature list load karein
MODEL_PATH = 'models/mule_xgb_model.pkl'
EXPLAINER_PATH = 'models/shap_explainer.pkl'
FEATURES_PATH = 'models/feature_cols.pkl'

model = joblib.load(MODEL_PATH)
explainer = joblib.load(EXPLAINER_PATH)
FEATURE_COLS = joblib.load(FEATURES_PATH)

# Human-readable labels frontend mein dikhane ke liye
FEATURE_LABELS = {
    'amount': 'Transaction Amount',
    'type_transfer': 'Transfer Type (High Risk)',
    'orig_fan_in': 'Sender Fan-In (Unique Senders)',
    'orig_fan_out': 'Sender Fan-Out (Unique Receivers)',
    'dest_fan_in': 'Receiver Fan-In (Smurfing Signal)',
    'dest_fan_out': 'Receiver Fan-Out (Rapid Exit)',
    'orig_balance_diff': 'Sender Balance Mismatch',
    'dest_balance_diff': 'Receiver Balance Mismatch',
    'is_full_drain': 'Full Account Drain (Balance → 0)',
    'orig_total_txns': 'Sender Transaction Velocity',
    'dest_total_txns': 'Receiver Transaction Velocity',
    'amount_to_balance_ratio': 'Amount-to-Balance Ratio'
}

# Latest analyzed dataframe ko memory mein cache karne ke liye
LATEST_DF = None


def run_pipeline(df: pd.DataFrame):
    global LATEST_DF
    # 1. Graph features extract karein
    featured_df, G = extract_graph_features(df)

    # 2. XGBoost se Risk Probability (0–100%) calculate karein
    X = featured_df[FEATURE_COLS].fillna(0)
    probs = model.predict_proba(X)[:, 1]
    featured_df['risk_score'] = np.round(probs * 100, 2)
    featured_df['is_flagged'] = (featured_df['risk_score'] >= 50).astype(int)

    LATEST_DF = featured_df.copy()

    # 3. KPI Metrics
    flagged_df = featured_df[featured_df['is_flagged'] == 1].sort_values('risk_score', ascending=False)
    total_exposure = float(flagged_df['amount'].sum())

    # 4. Top 30 Flagged Alerts table ke liye
    alerts = []
    for idx, row in flagged_df.head(30).iterrows():
        alerts.append({
            'id': int(idx),
            'step': int(row['step']),
            'type': str(row['type']),
            'sender': str(row['nameOrig']),
            'receiver': str(row['nameDest']),
            'amount': round(float(row['amount']), 2),
            'risk_score': float(row['risk_score']),
            'dest_fan_in': int(row['dest_fan_in']),
            'is_full_drain': int(row['is_full_drain'])
        })

    # 5. Network Graph data (UI fast rakhne ke liye top 25 risky edges)
    top_edges = flagged_df.head(25)
    nodes_map = {}
    edges = []

    for _, row in top_edges.iterrows():
        src, dst = str(row['nameOrig']), str(row['nameDest'])
        risk = float(row['risk_score'])

        if src not in nodes_map:
            nodes_map[src] = {'id': src, 'role': 'sender', 'risk': risk}
        else:
            nodes_map[src]['risk'] = max(nodes_map[src]['risk'], risk)

        if dst not in nodes_map:
            nodes_map[dst] = {'id': dst, 'role': 'mule', 'risk': risk}
        else:
            nodes_map[dst]['risk'] = max(nodes_map[dst]['risk'], risk)

        edges.append({
            'source': src,
            'target': dst,
            'amount': round(float(row['amount']), 2),
            'risk': risk,
            'type': str(row['type'])
        })

    return {
        'kpis': {
            'total_scanned': int(len(featured_df)),
            'active_alerts': int(len(flagged_df)),
            'unique_accounts': int(G.number_of_nodes()),
            'total_risk_exposure': round(total_exposure, 2)
        },
        'alerts': alerts,
        'graph': {
            'nodes': list(nodes_map.values()),
            'edges': edges
        }
    }


@app.route('/api/health', methods=['GET'])
def health():
    return jsonify({'status': 'ok', 'message': 'MuleGuard AI Engine Active'})


@app.route('/api/sample', methods=['GET'])
def analyze_sample():
    sample_path = 'data/sample_transactions.csv'
    if not os.path.exists(sample_path):
        return jsonify({'error': 'sample_transactions.csv not found'}), 404

    df = pd.read_csv(sample_path).head(5000)  # Fast response ke liye first 5,000 rows
    result = run_pipeline(df)
    return jsonify(result)


@app.route('/api/analyze', methods=['POST'])
def analyze_csv():
    if 'file' not in request.files:
        return jsonify({'error': 'No CSV file uploaded'}), 400

    file = request.files['file']
    df = pd.read_csv(file)
    result = run_pipeline(df)
    return jsonify(result)


@app.route('/api/explain/<int:row_id>', methods=['GET'])
def explain_transaction(row_id):
    global LATEST_DF
    if LATEST_DF is None or row_id not in LATEST_DF.index:
        return jsonify({'error': 'Transaction not found. Run /api/sample or /api/analyze first.'}), 404

    row = LATEST_DF.loc[[row_id]]
    X_row = row[FEATURE_COLS].fillna(0)

    # SHAP values calculate karein
    shap_values = explainer.shap_values(X_row)
    vals = shap_values[0] if isinstance(shap_values, np.ndarray) else shap_values[1][0]

    contributions = []
    for col, val, feat_val in zip(FEATURE_COLS, vals, X_row.iloc[0].values):
        contributions.append({
            'feature': FEATURE_LABELS.get(col, col),
            'value': round(float(feat_val), 2),
            'impact': round(float(val), 4)
        })

    # Sabse zyada impact wale top 5 reasons sort karein
    contributions = sorted(contributions, key=lambda x: abs(x['impact']), reverse=True)[:5]

    return jsonify({
        'id': row_id,
        'sender': str(row['nameOrig'].values[0]),
        'receiver': str(row['nameDest'].values[0]),
        'amount': round(float(row['amount'].values[0]), 2),
        'risk_score': float(row['risk_score'].values[0]),
        'reasons': contributions
    })


if __name__ == '__main__':
    print("Starting MuleGuard AI Flask Server on http://127.0.0.1:5000")
    app.run(debug=True, port=5000)