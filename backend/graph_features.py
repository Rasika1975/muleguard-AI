import pandas as pd
import numpy as np
import networkx as nx

def extract_graph_features(df: pd.DataFrame) -> pd.DataFrame:
    """
    Transaction DataFrame ko directed graph mein convert karke
    Mule Account & Smurfing features extract karta hai.
    """
    df = df.copy()

    # 1. Directed Graph banayein (Sender -> Receiver)
    G = nx.DiGraph()
    for _, row in df.iterrows():
        src, dst, amt = row['nameOrig'], row['nameDest'], row['amount']
        if G.has_edge(src, dst):
            G[src][dst]['weight'] += amt
            G[src][dst]['count'] += 1
        else:
            G.add_edge(src, dst, weight=amt, count=1)

    # 2. Fan-In (in_degree) aur Fan-Out (out_degree) features
    in_deg = dict(G.in_degree())
    out_deg = dict(G.out_degree())

    # Sender aur Receiver ke liye graph degrees map karein
    df['orig_fan_in'] = df['nameOrig'].map(in_deg).fillna(0)
    df['orig_fan_out'] = df['nameOrig'].map(out_deg).fillna(0)
    df['dest_fan_in'] = df['nameDest'].map(in_deg).fillna(0)
    df['dest_fan_out'] = df['nameDest'].map(out_deg).fillna(0)

    # 3. Balance Drain & Error Ratios (PaySim mein Mule accounts ka balance 0 ho jata hai)
    df['orig_balance_diff'] = df['oldbalanceOrg'] - df['newbalanceOrig'] - df['amount']
    df['dest_balance_diff'] = df['oldbalanceDest'] + df['amount'] - df['newbalanceDest']
    df['is_full_drain'] = ((df['oldbalanceOrg'] > 0) & (df['newbalanceOrig'] == 0)).astype(int)

    # 4. Rapid Pass-Through (Ek account mein paisa aane ke turant baad nikalna)
    df_sorted = df.sort_values('step')
    orig_txn_count = df_sorted.groupby('nameOrig')['amount'].transform('count')
    dest_txn_count = df_sorted.groupby('nameDest')['amount'].transform('count')
    df['orig_total_txns'] = orig_txn_count
    df['dest_total_txns'] = dest_txn_count

    # 5. Amount-to-Balance Ratio (Kya user apni poori jama-punji transfer kar raha hai?)
    df['amount_to_balance_ratio'] = df['amount'] / (df['oldbalanceOrg'] + 1.0)

    # 6. Transaction Type Encoding (TRANSFER = 1, CASH_OUT = 0)
    df['type_transfer'] = (df['type'] == 'TRANSFER').astype(int)

    return df, G

if __name__ == "__main__":
    print("Loading sample dataset...")
    df = pd.read_csv('data/sample_transactions.csv')
    print(f"Rows loaded: {len(df)}")

    print("Extracting NetworkX graph features (thoda time lag sakta hai)...")
    featured_df, G = extract_graph_features(df)

    featured_df.to_csv('data/featured_transactions.csv', index=False)
    print(f"Done! Saved data/featured_transactions.csv")
    print(f"Graph Nodes (Accounts): {G.number_of_nodes()}, Edges (Transfers): {G.number_of_edges()}")