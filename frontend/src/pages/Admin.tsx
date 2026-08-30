import { useState, useEffect } from 'react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { 
  Shield, 
  Activity, 
  Users, 
  Database, 
  Shuffle, 
  AlertTriangle, 
  Search, 
  CheckCircle2, 
  XCircle, 
  Sparkles,
  RefreshCw,
  Gauge,
  ArrowUpRight
} from 'lucide-react';

interface DashboardDepartment {
  code: string;
  name: string;
  status: 'green' | 'yellow' | 'red';
  requests: number;
  success: number;
  failed: number;
  averageLatencyMs: number;
}

interface AdminDashboardData {
  connectedSystems: number;
  overallApiHealthPercent: number;
  requestsToday: number;
  successCount: number;
  failCount: number;
  departments: DashboardDepartment[];
  slaBreachedCount: number;
  breachedItems: Array<{
    id: number;
    type: string;
    serviceName: string;
    departmentName: string;
    departmentCode: string;
    createdAt: string;
  }>;
}

interface AuditEntry {
  id: number;
  actor: string;
  action: string;
  entity_type: string;
  entity_id: string;
  timestamp: string;
  details: Record<string, any>;
  message: string;
}

interface MappingDetails {
  name: string;
  dob: string;
  mobile: string;
  email: string;
  address: string;
}

interface ConflictDeptRecord {
  department_code: string;
  department_name: string;
  native_field: string;
  value: string;
}

interface ConflictItem {
  field: string;
  baseValue: string;
  isFuzzyMatch: boolean;
  suggestedValue: string;
  reason: string;
  departments: ConflictDeptRecord[];
}

export default function Admin() {
  const { token } = useAuth();
  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [mappings, setMappings] = useState<Record<string, MappingDetails> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(true);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditDepartment, setAuditDepartment] = useState('');
  const [auditFrom, setAuditFrom] = useState('');
  const [auditTo, setAuditTo] = useState('');

  // Conflicts State
  const [citizenId, setCitizenId] = useState('MH-9187-1997');
  const [conflicts, setConflicts] = useState<ConflictItem[] | null>(null);
  const [conflictLoading, setConflictLoading] = useState(false);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [resolvingField, setResolvingField] = useState<string | null>(null);

  const statusStyles: Record<DashboardDepartment['status'], { dot: string; badge: string; text: string }> = {
    green: { dot: 'bg-emerald-500', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200', text: 'Healthy' },
    yellow: { dot: 'bg-amber-500', badge: 'bg-amber-50 text-amber-700 border-amber-200', text: 'Warning' },
    red: { dot: 'bg-rose-500', badge: 'bg-rose-50 text-rose-700 border-rose-200', text: 'Critical' }
  };

  const fetchDashboard = async () => {
    try {
      const response = await fetch('http://localhost:3001/api/admin/dashboard', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch admin dashboard metrics');
      }

      setDashboard(data);
    } catch (err: any) {
      setDashboardError(err.message);
    } finally {
      setDashboardLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchDashboard();
    }
  }, [token]);

  const handleResetDemo = async () => {
    if (!window.confirm('Are you sure you want to reset the database and seed fresh demo data? This will clear all existing operational logs.')) return;
    setResetting(true);
    try {
      const res = await fetch('http://localhost:3001/api/admin/reset-demo', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reset database');
      alert(data.message);
      // Refresh page metrics and audits
      await fetchDashboard();
      await fetchConflicts();
      await fetchAuditTrail();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setResetting(false);
    }
  };

  const fetchAuditTrail = async () => {
    setAuditLoading(true);
    try {
      const params = new URLSearchParams();
      if (auditDepartment) params.set('department', auditDepartment);
      if (auditFrom) params.set('from', auditFrom);
      if (auditTo) params.set('to', auditTo);
      if (auditSearch) params.set('citizenId', auditSearch);

      const response = await fetch(`http://localhost:3001/api/admin/audit?${params.toString()}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to load audit trail');
      }

      setAuditEntries(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setAuditEntries([]);
      console.error('Audit fetch error:', err.message);
    } finally {
      setAuditLoading(false);
    }
  };

  const fetchConflicts = async (idToSearch = citizenId) => {
    if (!idToSearch.trim()) return;
    setConflictLoading(true);
    setConflictError(null);
    try {
      const response = await fetch(`http://localhost:3001/api/conflicts/${idToSearch}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to load citizen conflicts');
      }

      setConflicts(data.conflicts || []);
    } catch (err: any) {
      setConflictError(err.message);
      setConflicts([]);
    } finally {
      setConflictLoading(false);
    }
  };

  const resolveConflict = async (field: string, val: string) => {
    setResolvingField(field);
    try {
      const response = await fetch(`http://localhost:3001/api/conflicts/${citizenId}/resolve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          fieldName: field,
          authoritativeValue: val
        })
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to resolve conflict');
      }

      // Re-fetch mapping and conflicts
      await fetchConflicts();
    } catch (err: any) {
      alert(`Error resolving conflict: ${err.message}`);
    } finally {
      setResolvingField(null);
    }
  };

  useEffect(() => {
    const fetchMappings = async () => {
      try {
        const response = await fetch('http://localhost:3001/api/profile/canonical-mapping', {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Failed to fetch mapping configurations');
        }

        setMappings(data);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchMappings();
    fetchConflicts();
    fetchAuditTrail();
  }, [token]);

  useEffect(() => {
    if (token) {
      fetchAuditTrail();
    }
  }, [auditDepartment, auditFrom, auditTo, auditSearch, token]);

  return (
    <Layout>
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Shield className="text-blue-900" /> Admin Control Panel
          </h2>
          <p className="text-sm text-slate-500">MahaSetu interoperability gateway metrics and activity logs</p>
        </div>

        {/* Interoperability Dashboard */}
        <div className="border border-slate-200 rounded-xl bg-white shadow-sm p-6 space-y-6">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Interoperability Dashboard</p>
              <h2 className="mt-1 text-2xl font-bold text-slate-900 flex items-center gap-2">
                <Gauge className="text-blue-900" size={24} /> Government Admin Overview
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleResetDemo}
                disabled={resetting}
                className="bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs px-3 py-1.5 rounded-lg transition-all duration-350 disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
              >
                <RefreshCw size={12} className={resetting ? 'animate-spin' : ''} />
                {resetting ? 'Resetting...' : 'Reset Demo Data'}
              </button>
              <div className="flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">
                <ArrowUpRight size={14} className="text-emerald-600" /> Live sync status
              </div>
            </div>
          </div>

          {dashboardError ? (
            <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded text-red-800 text-sm flex items-center gap-2">
              <XCircle size={18} className="text-red-500" />
              <span>{dashboardError}</span>
            </div>
          ) : null}

          {dashboardLoading ? (
            <div className="py-8 text-center text-sm text-slate-500">Loading dashboard metrics...</div>
          ) : dashboard ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Connected Systems</p>
                  <div className="mt-3 flex items-end justify-between gap-3">
                    <span className="text-3xl font-bold text-slate-900">{dashboard.connectedSystems}/{dashboard.connectedSystems}</span>
                    <Database className="text-emerald-600" size={22} />
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">API Health</p>
                  <div className="mt-3 flex items-end justify-between gap-3">
                    <span className="text-3xl font-bold text-slate-900">{dashboard.overallApiHealthPercent}%</span>
                    <Activity className="text-blue-600" size={22} />
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Requests Today</p>
                  <div className="mt-3 flex items-end justify-between gap-3">
                    <span className="text-3xl font-bold text-slate-900">{dashboard.requestsToday}</span>
                    <Users className="text-violet-600" size={22} />
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Successful</p>
                  <div className="mt-3 flex items-end justify-between gap-3">
                    <span className="text-3xl font-bold text-slate-900">{dashboard.successCount}</span>
                    <CheckCircle2 className="text-emerald-600" size={22} />
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Failed</p>
                  <div className="mt-3 flex items-end justify-between gap-3">
                    <span className="text-3xl font-bold text-slate-900">{dashboard.failCount}</span>
                    <XCircle className="text-rose-600" size={22} />
                  </div>
                </div>

                <div className={`rounded-xl border p-4 transition-all duration-350 ${dashboard.slaBreachedCount > 0 ? 'bg-red-50 border-red-200 text-red-900' : 'bg-slate-50 border-slate-200 text-slate-700'}`}>
                  <p className="text-xs font-semibold uppercase tracking-wide">SLA Breaches</p>
                  <div className="mt-3 flex items-end justify-between gap-3">
                    <span className="text-3xl font-bold">{dashboard.slaBreachedCount}</span>
                    <AlertTriangle className={dashboard.slaBreachedCount > 0 ? 'text-red-650 animate-bounce' : 'text-slate-400'} size={22} />
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                  <h3 className="text-lg font-semibold text-slate-900">Department Health</h3>
                  <span className="text-xs text-slate-500">Recent failure rate</span>
                </div>

                <div className="mt-4 space-y-3">
                  {dashboard.departments.map((department) => (
                    <div key={department.code} className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-4 py-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className={`inline-block h-3 w-3 rounded-full ${statusStyles[department.status].dot}`} aria-label={`${department.name} status`} />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-800">{department.name}</p>
                          <p className="text-xs text-slate-500">{department.code}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 flex-wrap justify-end">
                        <span className={`rounded-full border px-2 py-1 text-[10px] font-semibold uppercase tracking-wide ${statusStyles[department.status].badge}`}>
                          {statusStyles[department.status].text}
                        </span>
                        <span className="text-xs text-slate-500">{department.requests} req</span>
                        <span className="text-xs text-slate-500">{department.averageLatencyMs} ms</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {dashboard.breachedItems && dashboard.breachedItems.length > 0 && (
                <div className="rounded-xl border border-rose-200 bg-rose-50/20 p-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-rose-100 text-rose-900">
                    <AlertTriangle size={16} />
                    <h3 className="font-bold text-xs uppercase tracking-wider">Active SLA Breaches (Supervisor Attention Required)</h3>
                  </div>
                  <div className="mt-3 space-y-2">
                    {dashboard.breachedItems.map((item) => (
                      <div key={`${item.type}-${item.id}`} className="bg-white border border-rose-150 rounded-lg p-3 text-xs flex justify-between items-center shadow-sm">
                        <div>
                          <p className="font-bold text-slate-800">{item.serviceName} ({item.departmentCode})</p>
                          <p className="text-[10px] text-slate-400 font-mono">ID: {item.id} | Event Source: {item.type}</p>
                        </div>
                        <div className="text-right">
                          <span className="bg-rose-100 text-rose-800 font-bold px-2 py-0.5 rounded text-[8px] tracking-wider uppercase">SLA BREACHED</span>
                          <p className="text-[10px] text-slate-400 mt-1 font-semibold">Started: {new Date(item.createdAt).toLocaleTimeString()}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Dynamic Conflict Detection Module */}
        <div className="border border-slate-200 rounded-lg p-6 bg-white shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-100 pb-4">
            <div>
              <h3 className="font-semibold text-slate-900 text-lg flex items-center gap-2">
                <AlertTriangle size={20} className="text-amber-500 animate-pulse" /> Data Consistency Analyzer
              </h3>
              <p className="text-xs text-slate-400">Scan cross-department registries for conflicts using fuzzy string comparison</p>
            </div>
            
            <div className="flex w-full sm:w-auto gap-2">
              <div className="relative flex-grow sm:flex-none sm:w-64">
                <input
                  type="text"
                  placeholder="Enter Citizen ID..."
                  value={citizenId}
                  onChange={(e) => setCitizenId(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-blue-900"
                />
                <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
              </div>
              <button
                onClick={() => fetchConflicts()}
                disabled={conflictLoading}
                className="bg-blue-900 hover:bg-blue-800 text-white px-4 py-1.5 rounded-lg text-sm font-semibold flex items-center gap-2 shadow-sm disabled:opacity-50"
              >
                {conflictLoading ? <RefreshCw size={14} className="animate-spin" /> : 'Scan Integrity'}
              </button>
            </div>
          </div>

          {/* Results Container */}
          {conflictError && (
            <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded text-red-800 text-sm flex items-center gap-2">
              <XCircle size={18} className="text-red-500" />
              <span>Failed to scan database: {conflictError}</span>
            </div>
          )}

          {conflicts !== null && conflicts.length > 0 && (
            <div className="space-y-6">
              {/* Conflict Header Alert */}
              <div className="bg-amber-50 border border-amber-200 p-4 rounded-lg flex items-start gap-3">
                <AlertTriangle size={20} className="text-amber-600 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="font-bold text-amber-900 text-sm">⚠ Inconsistent citizen information detected</h4>
                  <p className="text-xs text-amber-700">
                    We found {conflicts.length} field(s) with divergent values across the database registries. See detailed breakdown below.
                  </p>
                </div>
              </div>

              {/* Conflict Breakdowns */}
              <div className="grid grid-cols-1 gap-6">
                {conflicts.map((conflict) => (
                  <div key={conflict.field} className="border border-slate-200 rounded-lg p-5 bg-slate-50/50 space-y-4">
                    <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                      <div>
                        <span className="bg-slate-200 text-slate-700 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider font-mono">
                          Field: {conflict.field}
                        </span>
                        {conflict.isFuzzyMatch && (
                          <span className="ml-2 bg-purple-100 text-purple-700 px-2 py-0.5 rounded text-[10px] font-bold">
                            Fuzzy Near-Match Mismatch
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-400 font-semibold font-mono">
                        Base Profile: "{conflict.baseValue}"
                      </span>
                    </div>

                    {/* Department Values List */}
                    <div className="space-y-2">
                      {conflict.departments.map((dept) => {
                        const isMatchingSuggested = dept.value.toLowerCase().trim() === conflict.suggestedValue.toLowerCase().trim();
                        return (
                          <div key={dept.department_code} className="flex items-center justify-between bg-white border border-slate-100 p-3 rounded-lg shadow-sm">
                            <div className="space-y-0.5">
                              <p className="font-bold text-xs text-slate-800">{dept.department_name}</p>
                              <p className="text-[10px] text-slate-400 font-mono">Field Key: {dept.native_field}</p>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-mono text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-100 px-2 py-1 rounded">
                                "{dept.value}"
                              </span>
                              {isMatchingSuggested ? (
                                <CheckCircle2 size={16} className="text-green-600" />
                              ) : (
                                <AlertTriangle size={16} className="text-amber-500" />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* AI Suggested Resolution Box */}
                    <div className="bg-blue-50 border border-blue-150 rounded-lg p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <Sparkles size={16} className="text-blue-900" />
                          <h5 className="font-bold text-blue-950 text-xs">Authoritative Source Recommendation</h5>
                        </div>
                        <p className="text-sm font-semibold text-slate-800">
                          Suggested Authoritative Value: <span className="underline decoration-blue-500">"{conflict.suggestedValue}"</span>
                        </p>
                        <p className="text-[11px] text-slate-500">{conflict.reason}</p>
                      </div>

                      <button
                        onClick={() => resolveConflict(conflict.field, conflict.suggestedValue)}
                        disabled={resolvingField === conflict.field}
                        className="bg-blue-900 hover:bg-blue-800 text-white px-4 py-2 rounded-lg text-xs font-semibold shadow-sm flex items-center gap-2 disabled:opacity-50 whitespace-nowrap self-stretch md:self-auto justify-center"
                      >
                        {resolvingField === conflict.field ? (
                          <>
                            <RefreshCw size={12} className="animate-spin" /> Resolving...
                          </>
                        ) : (
                          'Accept AI Suggestion'
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {conflicts !== null && conflicts.length === 0 && (
            <div className="bg-green-50 border border-green-200 p-4 rounded-lg flex items-start gap-3">
              <CheckCircle2 size={20} className="text-green-600 mt-0.5" />
              <div className="space-y-1">
                <h4 className="font-bold text-green-900 text-sm">✓ All records are synchronized and canonical</h4>
                <p className="text-xs text-green-700">
                  No data inconsistencies or attribute discrepancies were detected across any of the connected mock departments for citizen ID <strong>{citizenId}</strong>.
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Live System Logs (1/3 column) */}
          <div className="lg:col-span-1 border border-slate-200 rounded-lg p-6 bg-white shadow-sm space-y-4">
            <h3 className="font-semibold text-slate-900 text-lg border-b border-slate-100 pb-3 flex items-center gap-2">
              <Activity size={18} className="text-slate-400" /> Live Audit Log
            </h3>
            <div className="space-y-4">
              {auditLoading ? (
                <p className="text-xs text-slate-500">Loading audit entries...</p>
              ) : auditEntries.length > 0 ? (
                auditEntries.slice(0, 6).map((entry) => (
                  <div key={entry.id} className="flex flex-col text-sm border-l-2 border-blue-900 pl-3 py-0.5 space-y-1">
                    <div className="flex justify-between items-center gap-2">
                      <span className="font-bold text-blue-900 text-xs">{entry.actor}</span>
                      <span className="text-[10px] text-slate-400 font-semibold">
                        {new Date(entry.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-xs text-slate-650 leading-relaxed">
                      <span className="bg-slate-100 font-mono text-[10px] px-1.5 py-0.5 rounded text-slate-800 font-bold">{entry.action}</span>: {entry.message}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-500">No audit entries available.</p>
              )}
            </div>
          </div>

          {/* Canonical Mapping Matrix (2/3 column) */}
          <div className="lg:col-span-2 border border-slate-200 rounded-lg p-6 bg-white shadow-sm space-y-4">
            <h3 className="font-semibold text-slate-900 text-lg border-b border-slate-100 pb-3 flex items-center gap-2">
              <Shuffle size={18} className="text-blue-900" /> Canonical Schema Mapping Matrix
            </h3>

            {error && (
              <div className="bg-red-50 border-l-4 border-red-500 p-3 rounded text-red-800 text-xs flex items-center gap-2">
                <AlertTriangle size={16} />
                <span>Error loading adapter mappings: {error}</span>
              </div>
            )}

            {loading ? (
              <p className="text-center text-slate-400 text-xs py-8">Fetching schema translation mappings...</p>
            ) : mappings ? (
              <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50/50">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs sm:text-sm">
                  <thead className="bg-slate-100 text-slate-500 uppercase tracking-wider text-[10px] font-bold">
                    <tr>
                      <th className="px-4 py-3">Registry</th>
                      <th className="px-4 py-3">name</th>
                      <th className="px-4 py-3">dob</th>
                      <th className="px-4 py-3">mobile</th>
                      <th className="px-4 py-3">address</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white text-slate-700">
                    {Object.keys(mappings).map((dept) => (
                      <tr key={dept} className="hover:bg-slate-50/50">
                        <td className="px-4 py-3.5 font-bold text-slate-800 border-r border-slate-100">{dept}</td>
                        <td className="px-4 py-3.5 font-mono text-xs text-blue-900 font-medium">{mappings[dept].name}</td>
                        <td className="px-4 py-3.5 font-mono text-xs text-blue-900 font-medium">{mappings[dept].dob}</td>
                        <td className="px-4 py-3.5 font-mono text-xs text-blue-900 font-medium">{mappings[dept].mobile}</td>
                        <td className="px-4 py-3.5 font-mono text-xs text-blue-900 font-medium">{mappings[dept].address}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            <p className="text-[10px] text-slate-400 italic">
              * The adapter intercepts SQL calls dynamically, allowing mock department systems to retain different databases names while MahaSetu enforces canonical standardization.
            </p>
          </div>
        </div>

        {/* Audit Trail Viewer */}
        <div id="audit-log" className="border border-slate-200 rounded-xl bg-white shadow-sm p-6 space-y-5">
          <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Audit Trail</p>
              <h3 className="mt-1 text-2xl font-bold text-slate-900">Government Activity Timeline</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full xl:max-w-2xl">
              <input
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Citizen ID"
                className="px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <input
                value={auditDepartment}
                onChange={(e) => setAuditDepartment(e.target.value)}
                placeholder="Department code"
                className="px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={auditFrom}
                  onChange={(e) => setAuditFrom(e.target.value)}
                  className="px-2 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <input
                  type="date"
                  value={auditTo}
                  onChange={(e) => setAuditTo(e.target.value)}
                  className="px-2 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          {auditLoading ? (
            <p className="text-sm text-slate-500 py-2">Loading audit history...</p>
          ) : auditEntries.length === 0 ? (
            <p className="text-sm text-slate-500 py-2">No matching audit events found.</p>
          ) : (
            <div className="space-y-4">
              {auditEntries.map((entry) => (
                <div key={entry.id} className="border border-slate-200 rounded-lg p-4 bg-slate-50/60">
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{entry.message}</p>
                      <p className="text-xs text-slate-500 mt-1">{entry.actor} • {entry.entity_type} • {entry.entity_id}</p>
                    </div>
                    <span className="text-[11px] text-slate-500 bg-white border border-slate-200 rounded-full px-2 py-1">
                      {new Date(entry.timestamp).toLocaleString()}
                    </span>
                  </div>
                  {Object.keys(entry.details || {}).length > 0 && (
                    <pre className="mt-3 overflow-x-auto rounded-md bg-slate-900 text-slate-100 p-3 text-[11px] whitespace-pre-wrap">
                      {JSON.stringify(entry.details, null, 2)}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
