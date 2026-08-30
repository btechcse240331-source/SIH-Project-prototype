import { useState, useEffect } from 'react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { 
  BarChart3, 
  Activity, 
  Clock, 
  CheckCircle2, 
  AlertTriangle,
  Award,
  TrendingUp
} from 'lucide-react';

interface ScorecardItem {
  id: number;
  name: string;
  code: string;
  syncSuccessRate: number;
  uptime: number;
  averageResolutionMs: number;
  requests: number;
}

export default function Scorecard() {
  const { token } = useAuth();
  const [scorecard, setScorecard] = useState<ScorecardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchScorecard = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('http://localhost:3001/api/public/scorecard', {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to fetch scorecard');
      setScorecard(data);
    } catch (err: any) {
      console.error(err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchScorecard();
  }, [token]);

  const getRankBadgeColor = (rank: number) => {
    if (rank === 0) return 'bg-amber-500 text-white';
    if (rank === 1) return 'bg-slate-400 text-white';
    if (rank === 2) return 'bg-amber-700 text-white';
    return 'bg-slate-100 text-slate-700';
  };

  return (
    <Layout>
      <div className="space-y-6 max-w-4xl mx-auto">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
              <Award className="text-blue-900" /> Interoperability Health Scorecard
            </h2>
            <p className="text-sm text-slate-500">Public transparency ranking of state departments by API uptime and sync success rates</p>
          </div>
          <button 
            onClick={fetchScorecard}
            className="text-xs bg-slate-100 hover:bg-slate-200 border border-slate-250 text-slate-700 font-bold px-3 py-1.5 rounded transition-colors"
          >
            Refresh Leaderboard
          </button>
        </div>

        {error && (
          <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded text-red-800 text-sm flex items-center gap-2">
            <AlertTriangle size={18} className="text-red-500" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="py-12 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-900"></div>
            <span>Calculating metrics, parsing SLA performance...</span>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Top Stats Banner */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex items-center justify-between">
                <div className="space-y-1">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Top Performing Node</span>
                  <p className="text-lg font-bold text-slate-800">{scorecard[0]?.name || 'N/A'}</p>
                </div>
                <Award className="text-amber-500" size={32} />
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex items-center justify-between">
                <div className="space-y-1">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Average Sync Rate</span>
                  <p className="text-lg font-bold text-slate-800">
                    {scorecard.length > 0 
                      ? (scorecard.reduce((acc, curr) => acc + curr.syncSuccessRate, 0) / scorecard.length).toFixed(1)
                      : '0.0'}%
                  </p>
                </div>
                <TrendingUp className="text-emerald-500" size={32} />
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex items-center justify-between">
                <div className="space-y-1">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Overall API Uptime</span>
                  <p className="text-lg font-bold text-slate-800">
                    {scorecard.length > 0
                      ? (scorecard.reduce((acc, curr) => acc + curr.uptime, 0) / scorecard.length).toFixed(2)
                      : '0.00'}%
                  </p>
                </div>
                <Activity className="text-blue-500" size={32} />
              </div>
            </div>

            {/* Scorecard Table */}
            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/50">
                <h3 className="font-bold text-slate-800 text-sm">Department Performance Ranking</h3>
              </div>

              <div className="divide-y divide-slate-150">
                {scorecard.map((item, index) => {
                  return (
                    <div key={item.code} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span className={`h-7 w-7 rounded-full flex items-center justify-center font-bold text-xs shadow-sm shrink-0 ${getRankBadgeColor(index)}`}>
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-slate-800 truncate">{item.name}</p>
                          <p className="text-xs font-mono text-slate-500">{item.code}</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-8 items-center text-right shrink-0">
                        <div className="space-y-0.5">
                          <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Sync Success</span>
                          <span className={`text-xs font-bold ${item.syncSuccessRate >= 98 ? 'text-emerald-600' : 'text-amber-600'} flex items-center gap-1 justify-end`}>
                            <CheckCircle2 size={12} /> {item.syncSuccessRate}%
                          </span>
                        </div>

                        <div className="space-y-0.5">
                          <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Uptime</span>
                          <span className="text-xs font-bold text-blue-600 flex items-center gap-1 justify-end">
                            <Activity size={12} /> {item.uptime}%
                          </span>
                        </div>

                        <div className="space-y-0.5">
                          <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Avg Latency</span>
                          <span className="text-xs font-bold text-slate-700 flex items-center gap-1 justify-end">
                            <Clock size={12} /> {item.averageResolutionMs}ms
                          </span>
                        </div>

                        <div className="space-y-0.5">
                          <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Requests</span>
                          <span className="text-xs font-bold text-slate-700 flex items-center gap-1 justify-end">
                            <BarChart3 size={12} /> {item.requests}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}

