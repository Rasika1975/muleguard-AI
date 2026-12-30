import pandas as pd

# Raw dataset load karein (sirf zaroori columns taaki RAM kam use ho)
use_cols = ['step', 'type', 'amount', 'nameOrig', 'oldbalanceOrg', 'newbalanceOrig', 
            'nameDest', 'oldbalanceDest', 'newbalanceDest', 'isFraud']

print("Loading raw dataset...")
df = pd.read_csv('data/paysim_raw.csv', usecols=use_cols)

# Sirf TRANSFER aur CASH_OUT transactions rakhein (PaySim mein frauds inhi mein hote hain)
df_filtered = df[df['type'].isin(['TRANSFER', 'CASH_OUT'])]

# Saare frauds + 90,000 normal transactions le lein
frauds = df_filtered[df_filtered['isFraud'] == 1]
normals = df_filtered[df_filtered['isFraud'] == 0].sample(n=90000, random_state=42)

sample_df = pd.concat([frauds, normals]).sort_values('step').reset_index(drop=True)
sample_df.to_csv('data/sample_transactions.csv', index=False)

print(f"Sample saved! Total rows: {len(sample_df)}, Fraud rows: {len(frauds)}")