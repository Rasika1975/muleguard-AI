import { useState, useEffect } from "react";
import axios from "axios";
import {
  ShieldAlert,
  Activity,
  Upload,
  Network,
  X,
  Lock,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import MoneyFlowGraph from "./MoneyFlowGraph";

const API_BASE = "https://muleguard-ai-98cb.onrender.com/api";

export default function App() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedAlert, setSelectedAlert] = useState(null);
  const [shapData, setShapData] = useState(null);
  const [shapLoading, setShapLoading] = useState(false);
  const [frozenIds, setFrozenIds] = useState([]);
  const [toast, setToast] = useState("");

  // Sample data automatically load karein
  const loadSample = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API_BASE}/sample`);
      setData(res.data);
      setFrozenIds([]);
    } catch (err) {
      alert("Flask backend se connect nahi ho paya. Check karein ki app.py chal raha hai!");
    }
    setLoading(false);
  };

  useEffect(() => {
    loadSample();
  }, []);

  // CSV Upload handler
  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file);
    setLoading(true);
    try {
      const res = await axios.post(`${API_BASE}/analyze`, formData);
      setData(res.data);
      setFrozenIds([]);
      showToast(`Analyzed ${file.name} successfully!`);
    } catch (err) {
      alert("CSV analyze karne mein error aaya.");
    }
    setLoading(false);
  };

  // Kisi bhi Alert/Node par click karne se SHAP Explainability fetch karein
  const openExplainDrawer = async (alertItem) => {
    setSelectedAlert(alertItem);
    setShapLoading(true);
    setShapData(null);
    try {
      const res = await axios.get(`${API_BASE}/explain/${alertItem.id}`);
      setShapData(res.data);
    } catch (err) {
      console.error(err);
    }
    setShapLoading(false);
  };

  // Freeze Account Action
  const handleFreeze = (accountId) => {
    if (!frozenIds.includes(accountId)) {
      setFrozenIds([...frozenIds, accountId]);
      showToast(`Account ${accountId} Frozen & Logged!`);
    }
    setSelectedAlert(null);
  };

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 p-6 font-sans">
      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-5 right-5 z-50 flex items-center gap-2 bg-emerald-600 text-white px-4 py-3 rounded-xl shadow-xl">
          <CheckCircle2 size={18} />
          <span className="text-sm font-medium">{toast}</span>
        </div>
      )}

      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 mb-8 border-b border-slate-800 pb-5">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-red-500/10 border border-red-500/30 rounded-xl">
            <ShieldAlert className="text-red-400" size={26} />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">MuleGuard AI</h1>
            <p className="text-xs text-slate-400">
              Graph Network & SHAP Mule Account Fraud Detector
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={loadSample}
            className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-sm transition"
          >
            <Activity size={16} />
            Reload Sample
          </button>

          <label className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-sm font-medium cursor-pointer transition">
            <Upload size={16} />
            Upload CSV
            <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>
      </header>

      {loading && (
        <div className="text-center py-20 text-blue-400 animate-pulse text-lg">
          Building Transaction Graph & Running XGBoost + SHAP Model...
        </div>
      )}

      {!loading && data && (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <KpiCard title="Total Scanned Txns" value={data.kpis.total_scanned.toLocaleString()} color="text-blue-400" />
            <KpiCard
              title="Active Alerts"
              value={Math.max(0, data.kpis.active_alerts - frozenIds.length)}
              color="text-red-400"
            />
            <KpiCard title="Unique Accounts" value={data.kpis.unique_accounts.toLocaleString()} color="text-emerald-400" />
            <KpiCard
              title="Total Risk Exposure"
              value={`₹${data.kpis.total_risk_exposure.toLocaleString("en-IN")}`}
              color="text-amber-400"
            />
          </div>

          {/* Interactive Money Flow Network Graph */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 mb-8">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Network className="text-blue-400" size={20} />
                <h2 className="text-lg font-semibold">Money Flow Network</h2>
              </div>
              <span className="text-xs text-slate-400">
                Click any node to view SHAP Explanation
              </span>
            </div>

            <MoneyFlowGraph
              nodes={data.graph.nodes}
              edges={data.graph.edges}
              frozenIds={frozenIds}
              onNodeClick={(node) => {
                const match = data.alerts.find(
                  (a) => a.receiver === node.id || a.sender === node.id
                );
                if (match) openExplainDrawer(match);
              }}
            />
          </div>

          {/* Flagged Accounts Table */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-800 flex items-center gap-2">
              <AlertTriangle className="text-red-400" size={20} />
              <h2 className="text-lg font-semibold">Flagged Mule Account Alerts</h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-950/60 text-slate-400 text-xs uppercase">
                  <tr>
                    <th className="px-5 py-3">Sender</th>
                    <th className="px-5 py-3">Receiver (Mule)</th>
                    <th className="px-5 py-3">Amount</th>
                    <th className="px-5 py-3">Fan-In</th>
                    <th className="px-5 py-3">Risk Score</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {data.alerts.map((item) => {
                    const isFrozen = frozenIds.includes(item.receiver);
                    return (
                      <tr key={item.id} className="hover:bg-slate-800/40 transition">
                        <td className="px-5 py-3 font-mono text-xs text-slate-300">{item.sender}</td>
                        <td className="px-5 py-3 font-mono text-xs text-red-300">{item.receiver}</td>
                        <td className="px-5 py-3">₹{item.amount.toLocaleString("en-IN")}</td>
                        <td className="px-5 py-3">{item.dest_fan_in}</td>
                        <td className="px-5 py-3">
                          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-red-500/20 text-red-400">
                            {item.risk_score}%
                          </span>
                        </td>
                        <td className="px-5 py-3">
                          {isFrozen ? (
                            <span className="flex items-center gap-1 text-xs text-amber-400 font-medium">
                              <Lock size={13} /> Frozen
                            </span>
                          ) : (
                            <span className="text-xs text-red-400 font-medium">Flagged</span>
                          )}
                        </td>
                        <td className="px-5 py-3">
                          <button
                            onClick={() => openExplainDrawer(item)}
                            className="px-3 py-1.5 bg-blue-600/20 hover:bg-blue-600/40 text-blue-300 border border-blue-500/30 rounded-lg text-xs font-medium transition"
                          >
                            View SHAP
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* SHAP Explainability Slide-Over Drawer */}
      {selectedAlert && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 flex justify-end">
          <div className="w-full max-w-md bg-[#0f172a] border-l border-slate-800 h-full p-6 flex flex-col justify-between overflow-y-auto">
            <div>
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-bold">SHAP Risk Explanation</h3>
                <button onClick={() => setSelectedAlert(null)} className="text-slate-400 hover:text-white">
                  <X size={20} />
                </button>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 mb-6">
                <p className="text-xs text-slate-400">Target Mule Account</p>
                <p className="font-mono text-sm text-red-300 font-semibold mt-1">{selectedAlert.receiver}</p>
                <div className="flex justify-between items-center mt-4 pt-3 border-t border-slate-800">
                  <div>
                    <p className="text-xs text-slate-400">Amount</p>
                    <p className="text-base font-bold">₹{selectedAlert.amount.toLocaleString("en-IN")}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-400">Risk Score</p>
                    <p className="text-2xl font-bold text-red-400">{selectedAlert.risk_score}%</p>
                  </div>
                </div>
              </div>

              <h4 className="text-sm font-semibold text-slate-300 mb-3">
                Top Feature Contributions (Why Flagged?)
              </h4>

              {shapLoading && <p className="text-xs text-blue-400">Calculating SHAP values...</p>}

              {!shapLoading && shapData && (
                <div className="space-y-3">
                  {shapData.reasons.map((r, i) => {
                    const isPositive = r.impact >= 0;
                    const barWidth = Math.min(100, Math.abs(r.impact) * 35);
                    return (
                      <div key={i} className="bg-slate-900/70 p-3 rounded-lg border border-slate-800">
                        <div className="flex justify-between text-xs mb-1.5">
                          <span className="text-slate-200 font-medium">{r.feature}</span>
                          <span className={isPositive ? "text-red-400 font-bold" : "text-emerald-400 font-bold"}>
                            {isPositive ? "+" : ""}{r.impact}
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${isPositive ? "bg-red-500" : "bg-emerald-500"}`}
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1">Observed value: {r.value}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              onClick={() => handleFreeze(selectedAlert.receiver)}
              className="mt-6 w-full py-3 bg-red-600 hover:bg-red-500 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition"
            >
              <Lock size={16} />
              Freeze Account & Log Alert
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function KpiCard({ title, value, color }) {
  return (
    <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5">
      <p className="text-xs text-slate-400 mb-1">{title}</p>
      <p className={`text-2xl font-bold ${color}`}>{value}</p>
    </div>
  );
}