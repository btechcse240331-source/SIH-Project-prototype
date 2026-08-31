import { useState, useEffect, useCallback } from 'react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { DependencyGraphVisualization } from '../components/DependencyGraphVisualization';
import { EventStreamTimeline } from '../components/EventStreamTimeline';
import { ConnectorRegistry } from '../components/ConnectorRegistry';
import { ConsentMatrixDashboard } from '../components/ConsentMatrixDashboard';
import { 
  Shield, 
  Activity, 
  Users, 
  Database, 
  Shuffle, 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  Sparkles,
  RefreshCw,
  Gauge,
  Clock,
  Play,
  ScrollText,
  ArrowRight,
  FileText,
  Fingerprint,
  Building,
  Car,
  CreditCard,
  GraduationCap,
  Network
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

interface InteropConnector {
  id: string;
  name: string;
  protocol: string;
  status: string;
  endpoint: string;
  lastSeen: string;
  metadata?: Record<string, any>;
}

interface InteropEvent {
  id: string;
  type: string;
  source: string;
  actor: string;
  payload: Record<string, any>;
  severity: string;
  createdAt: string;
}

interface DependencyGraph {
  nodes: Array<{ id: string; label: string; type: string }>;
  edges: Array<{ source: string; target: string; label: string }>;
}

interface ConsentMatrixSummary {
  total: number;
  granted: number;
  denied: number;
  activeDepartments: string[];
}

interface FailedRequest {
  id: number;
  citizen_id: string;
  payload: any;
  retry_count: number;
  status: string;
  created_at: string;
  updated_at: string;
  citizen_name: string;
  department_name: string;
  department_code: string;
}

export default function Admin() {
  const { token } = useAuth();
  
  // Tabs selector state: 'overview', 'dependencies', 'schema', 'conflicts', 'failed', 'audit'
  const [activeTab, setActiveTab] = useState('overview');

  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [mappings, setMappings] = useState<Record<string, MappingDetails> | null>(null);
  const [connectors, setConnectors] = useState<InteropConnector[]>([]);
  const [events, setEvents] = useState<InteropEvent[]>([]);
  const [dependencyGraph, setDependencyGraph] = useState<DependencyGraph | null>(null);
  const [consentMatrix, setConsentMatrix] = useState<ConsentMatrixSummary | null>(null);
  const [resetting, setResetting] = useState(false);

  // Audit Logs
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(true);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditDepartment, setAuditDepartment] = useState('');

  // Conflicts State
  const [citizenId, setCitizenId] = useState('MH-5521-1994'); // Vishnu Kumar (defaults to Vishnu to show the RTO name typo!)
  const [conflicts, setConflicts] = useState<ConflictItem[] | null>(null);
  const [conflictLoading, setConflictLoading] = useState(false);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [resolvingField, setResolvingField] = useState<string | null>(null);

  // Failed Requests State
  const [failedRequests, setFailedRequests] = useState<FailedRequest[]>([]);
  const [failedLoading, setFailedLoading] = useState(false);
  const [retryingId, setRetryingId] = useState<number | null>(null);

  // Centralized review portal state
  const [applications, setApplications] = useState<any[]>([]);
  const [appLoading, setAppLoading] = useState(false);
  const [selectedDeptFilter, setSelectedDeptFilter] = useState('ALL');
  const [approvingId, setApprovingId] = useState<number | null>(null);
  const [rejectingId, setRejectingId] = useState<number | null>(null);

  const statusStyles: Record<DashboardDepartment['status'], { dot: string; badge: string; text: string }> = {
    green: { dot: 'bg-emerald-500', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200', text: 'Healthy' },
    yellow: { dot: 'bg-amber-500', badge: 'bg-amber-50 text-amber-700 border-amber-200', text: 'Warning' },
    red: { dot: 'bg-rose-500', badge: 'bg-rose-50 text-rose-700 border-rose-200', text: 'Critical' }
  };

  const fetchDashboard = useCallback(async () => {
    try {
      const response = await fetch('http://localhost:3001/api/admin/dashboard', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to fetch admin dashboard metrics');
      setDashboard(data);
    } catch (err: any) {
      setDashboardError(err.message);
    } finally {
      setDashboardLoading(false);
    }
  }, [token]);

  const fetchInteropFabric = useCallback(async () => {
    if (!token) return;
    try {
      const [connectorsRes, eventsRes, graphRes, consentRes] = await Promise.all([
        fetch('http://localhost:3001/api/interop/connectors', {
          headers: { Authorization: `Bearer ${token}` }
        }),
        fetch('http://localhost:3001/api/interop/events', {
          headers: { Authorization: `Bearer ${token}` }
        }),
        fetch('http://localhost:3001/api/interop/dependency-graph', {
          headers: { Authorization: `Bearer ${token}` }
        }),
        fetch('http://localhost:3001/api/interop/consent-matrix', {
          headers: { Authorization: `Bearer ${token}` }
        })
      ]);

      const connectorsData = await connectorsRes.json();
      const eventsData = await eventsRes.json();
      const graphData = await graphRes.json();
      const consentData = await consentRes.json();

      setConnectors(connectorsData || []);
      setEvents(eventsData || []);
      setDependencyGraph(graphData || { nodes: [], edges: [] });
      setConsentMatrix(consentData || { total: 0, granted: 0, denied: 0, activeDepartments: [] });
    } catch (err: any) {
      console.error('Interop fabric fetch failed:', err.message);
    }
  }, [token]);

  const fetchFailedRequests = useCallback(async () => {
    if (!token) return;
    setFailedLoading(true);
    try {
      const res = await fetch('http://localhost:3001/api/admin/failed-requests', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setFailedRequests(data);
      }
    } catch (err) {
      console.error('Failed requests fetch failed:', err);
    } finally {
      setFailedLoading(false);
    }
  }, [token]);

  const fetchAuditTrail = useCallback(async () => {
    setAuditLoading(true);
    try {
      const params = new URLSearchParams();
      if (auditDepartment) params.set('department', auditDepartment);
      if (auditSearch) params.set('citizenId', auditSearch);

      const response = await fetch(`http://localhost:3001/api/admin/audit?${params.toString()}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();
      if (response.ok) {
        setAuditEntries(Array.isArray(data) ? data : []);
      }
    } catch (err: any) {
      console.error('Audit fetch error:', err.message);
    } finally {
      setAuditLoading(false);
    }
  }, [token, auditDepartment, auditSearch]);

  const fetchConflicts = useCallback(async (idToSearch = citizenId) => {
    if (!idToSearch.trim()) return;
    setConflictLoading(true);
    setConflictError(null);
    try {
      const response = await fetch(`http://localhost:3001/api/conflicts/${idToSearch}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to load citizen conflicts');
      setConflicts(data.conflicts || []);
    } catch (err: any) {
      setConflictError(err.message);
      setConflicts([]);
    } finally {
      setConflictLoading(false);
    }
  }, [token, citizenId]);

  const fetchApplications = useCallback(async () => {
    if (!token) return;
    setAppLoading(true);
    try {
      const response = await fetch('http://localhost:3001/api/department/requests', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        const data = await response.json();
        setApplications(Array.isArray(data) ? data : []);
      }
    } catch (error) {
      console.error('Error fetching applications:', error);
    } finally {
      setAppLoading(false);
    }
  }, [token]);

  const handleApproveRequest = async (id: number) => {
    setApprovingId(id);
    try {
      const response = await fetch(`http://localhost:3001/api/department/requests/${id}/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ remarks: 'Approved by system administrator via centralized console' })
      });
      if (response.ok) {
        alert('Filing approved! Target registry updated and SetuSync propagation triggered.');
        await fetchApplications();
        await fetchDashboard();
        await fetchAuditTrail();
      } else {
        const d = await response.json();
        alert('Approval failed: ' + d.error);
      }
    } catch (err) {
      console.error(err);
      alert('Error approving application.');
    } finally {
      setApprovingId(null);
    }
  };

  const handleRejectRequest = async (id: number) => {
    const reason = window.prompt('Enter rejection remarks:');
    if (reason === null) return;
    setRejectingId(id);
    try {
      const response = await fetch(`http://localhost:3001/api/department/requests/${id}/reject`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ remarks: reason || 'Rejected by administrator' })
      });
      if (response.ok) {
        alert('Filing rejected.');
        await fetchApplications();
        await fetchDashboard();
        await fetchAuditTrail();
      } else {
        const d = await response.json();
        alert('Rejection failed: ' + d.error);
      }
    } catch (err) {
      console.error(err);
      alert('Error rejecting application.');
    } finally {
      setRejectingId(null);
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
      if (!response.ok) throw new Error(data.error || 'Failed to resolve conflict');
      
      alert(`Conflict successfully resolved. Authoritative value "${val}" applied across registries.`);
      await fetchConflicts();
      await fetchDashboard();
      await fetchAuditTrail();
    } catch (err: any) {
      alert(`Error resolving conflict: ${err.message}`);
    } finally {
      setResolvingField(null);
    }
  };

  const handleRetryFailedRequest = async (id: number) => {
    setRetryingId(id);
    try {
      const response = await fetch(`http://localhost:3001/api/admin/failed-requests/${id}/retry`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        alert('Transaction retried and successfully synchronized to target registry node!');
        fetchFailedRequests();
        fetchDashboard();
        fetchAuditTrail();
      } else {
        const d = await response.json();
        alert('Retry failed: ' + d.error);
      }
    } catch (err) {
      console.error(err);
      alert('Error retrying request.');
    } finally {
      setRetryingId(null);
    }
  };

  const handleResetDemo = async () => {
    if (!window.confirm('Reset the database to seeding baseline? All custom updates will be cleared.')) return;
    setResetting(true);
    try {
      const res = await fetch('http://localhost:3001/api/admin/reset-demo', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reset database');
      
      alert('Demo data successfully re-seeded!');
      await fetchDashboard();
      await fetchFailedRequests();
      await fetchApplications();
      await fetchConflicts();
      await fetchAuditTrail();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setResetting(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchDashboard();
      fetchInteropFabric();
      fetchFailedRequests();
      fetchApplications();
      fetchAuditTrail();
      
      // Load mapping
      fetch('http://localhost:3001/api/profile/canonical-mapping', {
        headers: { 'Authorization': `Bearer ${token}` }
      })
      .then(res => res.json())
      .then(data => setMappings(data))
      .catch(err => console.error(err));
    }
  }, [token, fetchDashboard, fetchInteropFabric, fetchFailedRequests, fetchApplications, fetchAuditTrail]);

  // Execute search filter when input changes
  useEffect(() => {
    if (token) fetchAuditTrail();
  }, [auditDepartment, auditSearch, token, fetchAuditTrail]);

  return (
    <Layout>
      <div className="space-y-6">
        
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3">
          <div>
            <h2 className="text-xl font-extrabold text-slate-800 flex items-center gap-2">
              <Shield className="text-blue-900" /> Gateway Operation Console
            </h2>
            <p className="text-xs text-slate-450 mt-0.5">Control interop gateways, translation schemas, spelling conflicts, and retry queues.</p>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={handleResetDemo}
              disabled={resetting}
              className="bg-red-950/40 text-red-500 border border-red-900/50 hover:bg-red-950/60 font-bold text-xs px-3.5 py-2 rounded-lg transition-colors flex items-center space-x-1.5"
            >
              <RefreshCw size={12} className={resetting ? 'animate-spin' : ''} />
              <span>Reset Ecosystem Seeding</span>
            </button>
          </div>
        </div>

        {/* Tab Controls Selector */}
        <div className="flex bg-slate-100 p-1 border border-slate-200 rounded-xl overflow-x-auto select-none gap-1 scrollbar-hide">
          {[
            { id: 'overview', name: 'Dashboard Overview', icon: Gauge },
            { id: 'applications', name: 'Centralized Review Portal', icon: FileText },
            { id: 'dependencies', name: 'Dependency Rules', icon: Shuffle },
            { id: 'schema', name: 'Schema Translators', icon: Database },
            { id: 'conflicts', name: 'Conflicts Center', icon: AlertTriangle },
            { id: 'failed', name: 'Failed Retry Queue', icon: Clock },
            { id: 'audit', name: 'Platform Audit Logs', icon: ScrollText }
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center space-x-2 px-4 py-2 text-xs font-bold rounded-lg transition-all whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-blue-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon size={14} />
                <span>{tab.name}</span>
              </button>
            );
          })}
        </div>

        {/* ==================== TAB 1: SYSTEM OVERVIEW DASHBOARD ==================== */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            
            {dashboardError && (
              <div className="bg-red-50 border border-red-200 p-3 rounded-lg text-red-800 text-xs flex items-center gap-2">
                <XCircle size={16} className="text-red-650" />
                <span>Dashboard load error: {dashboardError}</span>
              </div>
            )}

            {dashboardLoading ? (
              <p className="text-xs text-slate-450 py-10 italic text-center">Loading dashboard metrics...</p>
            ) : dashboard ? (
              <div className="space-y-6">
                
                {/* Stats widget grid */}
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                  
                  <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Connected Nodes</span>
                    <div className="flex items-center justify-between mt-2.5">
                      <p className="text-2xl font-extrabold text-slate-800">{dashboard.connectedSystems}</p>
                      <Database className="text-blue-900" size={18} />
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Transaction Health</span>
                    <div className="flex items-center justify-between mt-2.5">
                      <p className="text-2xl font-extrabold text-emerald-600">{dashboard.overallApiHealthPercent}%</p>
                      <Activity className="text-emerald-500" size={18} />
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Calls Today</span>
                    <div className="flex items-center justify-between mt-2.5">
                      <p className="text-2xl font-extrabold text-slate-800">{dashboard.requestsToday}</p>
                      <Users className="text-slate-500" size={18} />
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Completed Syncs</span>
                    <div className="flex items-center justify-between mt-2.5">
                      <p className="text-2xl font-extrabold text-green-600">{dashboard.successCount}</p>
                      <CheckCircle2 className="text-green-500" size={18} />
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Failed Queries</span>
                    <div className="flex items-center justify-between mt-2.5">
                      <p className="text-2xl font-extrabold text-red-600">{dashboard.failCount}</p>
                      <XCircle className="text-red-500" size={18} />
                    </div>
                  </div>

                  <div className={`border rounded-xl p-4 shadow-sm ${dashboard.slaBreachedCount > 0 ? 'bg-red-50/50 border-red-200' : 'bg-white border-slate-200'}`}>
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">SLA Breaches</span>
                    <div className="flex items-center justify-between mt-2.5">
                      <p className={`text-2xl font-extrabold ${dashboard.slaBreachedCount > 0 ? 'text-red-700' : 'text-slate-800'}`}>{dashboard.slaBreachedCount}</p>
                      <AlertTriangle className={dashboard.slaBreachedCount > 0 ? 'text-red-650' : 'text-slate-450'} size={18} />
                    </div>
                  </div>

                </div>

                {/* SLA Breaches list */}
                {dashboard.slaBreachedCount > 0 && (
                  <div className="border border-red-200 bg-red-50/40 rounded-xl p-4 space-y-3">
                    <div className="flex items-center space-x-2 text-red-800">
                      <AlertTriangle size={15} />
                      <h4 className="font-extrabold text-xs uppercase tracking-wider">Active SLA Breaches (Action Required)</h4>
                    </div>
                    <div className="space-y-2">
                      {dashboard.breachedItems.map((item) => (
                        <div key={`${item.type}-${item.id}`} className="bg-white border border-red-150 rounded-lg p-3 text-xs flex justify-between items-center shadow-sm">
                          <div>
                            <p className="font-bold text-slate-800">{item.serviceName} ({item.departmentCode})</p>
                            <p className="text-[9.5px] text-slate-400 font-mono">Filing ID: {item.id} • Entity Type: {item.type}</p>
                          </div>
                          <div className="text-right">
                            <span className="bg-red-100 text-red-800 font-bold px-2 py-0.5 rounded text-[8px] tracking-wider uppercase">SLA Breached</span>
                            <p className="text-[10px] text-slate-400 mt-1 font-mono">{new Date(item.createdAt).toLocaleTimeString()}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Department Node Latency Health */}
                <div className="border border-slate-200 rounded-xl bg-white p-5 space-y-4">
                  <h3 className="font-extrabold text-slate-800 text-xs uppercase tracking-wider border-b border-slate-100 pb-2.5">
                    Department Node Gateways Health
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {dashboard.departments.map((dept) => {
                      const style = statusStyles[dept.status];
                      return (
                        <div key={dept.code} className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2 text-xs">
                          <div className="flex justify-between items-start">
                            <div className="space-y-0.5">
                              <h4 className="font-extrabold text-slate-850">{dept.name}</h4>
                              <span className="font-mono text-[10px] text-slate-400">{dept.code}</span>
                            </div>
                            <span className={`text-[8.5px] font-bold px-2 py-0.5 rounded-full border ${style.badge}`}>
                              {style.text}
                            </span>
                          </div>
                          <div className="border-t border-slate-200 pt-2 grid grid-cols-3 gap-1.5 text-center text-[10.5px]">
                            <div>
                              <span className="text-[9px] text-slate-400 block uppercase">Requests</span>
                              <span className="font-bold text-slate-800">{dept.requests}</span>
                            </div>
                            <div>
                              <span className="text-[9px] text-slate-400 block uppercase">Success</span>
                              <span className="font-bold text-green-700">{dept.success}</span>
                            </div>
                            <div>
                              <span className="text-[9px] text-slate-400 block uppercase">Failed</span>
                              <span className="font-bold text-red-700">{dept.failed}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Connectors and Consents Summary Widgets */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  
                  <div className="border border-slate-200 bg-white rounded-xl p-5 shadow-sm space-y-3">
                    <div className="flex items-center space-x-2 text-blue-900 border-b border-slate-100 pb-2">
                      <Database size={15} />
                      <h4 className="font-extrabold text-xs uppercase tracking-wider">Exposed Connectors Registry</h4>
                    </div>
                    <ConnectorRegistry connectors={connectors} />
                  </div>

                  <div className="border border-slate-200 bg-white rounded-xl p-5 shadow-sm space-y-3">
                    <div className="flex items-center space-x-2 text-emerald-900 border-b border-slate-100 pb-2">
                      <Users size={15} />
                      <h4 className="font-extrabold text-xs uppercase tracking-wider">Granular Consents Matrix</h4>
                    </div>
                    <ConsentMatrixDashboard data={consentMatrix} />
                  </div>
                </div>

                {/* Event Stream */}
                <div className="border border-slate-200 rounded-xl bg-white p-5 shadow-sm space-y-4 mt-6">
                  <div className="flex items-center space-x-2 text-amber-900 border-b border-slate-100 pb-2">
                    <Activity size={15} />
                    <h4 className="font-extrabold text-xs uppercase tracking-wider">Interoperability Event Stream</h4>
                  </div>
                  <EventStreamTimeline events={events} maxDisplay={10} />
                </div>

              </div>
            ) : null}

          </div>
        )}

        {/* ==================== TAB 2: DEPENDENCIES MAPPING ==================== */}
        {activeTab === 'dependencies' && (
          <div className="border border-slate-200 rounded-xl bg-white p-5 shadow-sm space-y-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Dependency Engine</p>
              <h3 className="mt-0.5 text-base font-extrabold text-slate-800">Dynamic Service Overlap Map</h3>
              <p className="text-xs text-slate-450 mt-1">Shows which departments depend on which canonical citizen attributes.</p>
            </div>
            
            <DependencyGraphVisualization nodes={dependencyGraph?.nodes} edges={dependencyGraph?.edges} />
          </div>
        )}

        {/* ==================== TAB 3: SCHEMA TRANSLATION MATRIX ==================== */}
        {activeTab === 'schema' && (
          <div className="border border-slate-200 rounded-xl bg-white p-5 shadow-sm space-y-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Canonical Adapter Mappings</p>
              <h3 className="mt-0.5 text-base font-extrabold text-slate-800">Field Translation Matrix Configuration</h3>
              <p className="text-xs text-slate-450 mt-1">Translates MahaSetu's canonical fields to native department column names.</p>
            </div>

            {mappings ? (
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/50">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs sm:text-sm">
                  <thead className="bg-slate-150 text-slate-500 uppercase tracking-wider text-[10px] font-bold">
                    <tr>
                      <th className="px-4 py-3 border-r border-slate-200">Department</th>
                      <th className="px-4 py-3">name</th>
                      <th className="px-4 py-3">dob</th>
                      <th className="px-4 py-3">mobile</th>
                      <th className="px-4 py-3">address</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white text-slate-700 font-medium font-mono text-[11px]">
                    {Object.keys(mappings).map((dept) => (
                      <tr key={dept} className="hover:bg-slate-50/50">
                        <td className="px-4 py-3.5 font-bold text-slate-800 border-r border-slate-200 font-sans text-xs">{dept}</td>
                        <td className="px-4 py-3.5 text-blue-900">{mappings[dept].name}</td>
                        <td className="px-4 py-3.5 text-blue-900">{mappings[dept].dob}</td>
                        <td className="px-4 py-3.5 text-blue-900">{mappings[dept].mobile}</td>
                        <td className="px-4 py-3.5 text-blue-900">{mappings[dept].address}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-slate-450 py-4 italic text-center">Loading mappings matrix...</p>
            )}
          </div>
        )}

        {/* ==================== TAB 4: CONSISTENCY RESOLUTION (SCENE 4) ==================== */}
        {activeTab === 'conflicts' && (
          <div className="border border-slate-200 rounded-xl bg-white p-5 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-100 pb-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Consistency Scanner</p>
                <h3 className="mt-0.5 text-base font-extrabold text-slate-800">Fuzzy Data Conflict Resolution</h3>
                <p className="text-xs text-slate-450 mt-1">Identifies typo errors using fuzzy Levenshtein comparison across registries.</p>
              </div>

              <div className="flex w-full sm:w-auto gap-2">
                <input
                  type="text"
                  placeholder="Citizen ID (e.g. MH-5521-1994)"
                  value={citizenId}
                  onChange={(e) => setCitizenId(e.target.value)}
                  className="px-3 py-1.5 border border-slate-250 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  onClick={() => fetchConflicts()}
                  disabled={conflictLoading}
                  className="bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs px-4 py-1.5 rounded-lg flex items-center space-x-1.5 shadow-sm disabled:opacity-50"
                >
                  <RefreshCw size={12} className={conflictLoading ? 'animate-spin' : ''} />
                  <span>Scan Citizen</span>
                </button>
              </div>
            </div>

            {conflictError && (
              <div className="bg-red-50 border border-red-200 p-3 rounded-lg text-red-800 text-xs flex items-center gap-2">
                <AlertTriangle size={16} className="text-red-600" />
                <span>Failed to scan: {conflictError}</span>
              </div>
            )}

            {conflicts !== null && conflicts.length > 0 ? (
              <div className="space-y-5">
                {conflicts.map((conflict, cIdx) => (
                  <div key={cIdx} className="border border-slate-200 bg-slate-50/50 rounded-xl p-4 space-y-4">
                    <div className="flex justify-between items-center border-b border-slate-100 pb-2.5">
                      <div className="flex items-center space-x-2">
                        <span className="bg-slate-200 text-slate-700 px-2.5 py-0.5 rounded text-[9px] font-bold uppercase font-mono">
                          Attribute: {conflict.field}
                        </span>
                        {conflict.isFuzzyMatch && (
                          <span className="bg-purple-100 text-purple-800 border border-purple-200 px-2 py-0.5 rounded text-[8.5px] font-bold uppercase tracking-wider">
                            Typo Mismatch Detected
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-450 italic font-medium">{conflict.reason}</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {conflict.departments.map((dept, dIdx) => (
                        <div key={dIdx} className="bg-white border border-slate-150 rounded-lg p-3 text-xs">
                          <p className="font-bold text-slate-450 uppercase text-[9px]">{dept.department_name}</p>
                          <p className="font-extrabold text-slate-800 text-[11px] font-mono mt-1 leading-snug">{dept.value}</p>
                          <p className="text-[9px] text-slate-400 mt-0.5">Field: {dept.native_field}</p>
                        </div>
                      ))}
                    </div>

                    <div className="bg-blue-50 border border-blue-150 rounded-lg p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 text-xs font-semibold">
                      <div className="space-y-1">
                        <div className="flex items-center space-x-2 text-blue-900">
                          <Sparkles size={14} />
                          <span>Authoritative Resolution recommendation</span>
                        </div>
                        <p className="text-slate-800 leading-relaxed font-medium">
                          Suggested overwrite value: <strong className="font-extrabold font-mono text-[12.5px] text-blue-950">"{conflict.suggestedValue}"</strong>
                        </p>
                      </div>

                      <button
                        onClick={() => resolveConflict(conflict.field, conflict.suggestedValue)}
                        disabled={resolvingField === conflict.field}
                        className="bg-blue-900 hover:bg-blue-800 text-white font-bold text-[10px] px-4 py-2 rounded-lg transition-colors flex items-center space-x-1.5 self-end sm:self-auto"
                      >
                        {resolvingField === conflict.field ? (
                          <>
                            <RefreshCw size={12} className="animate-spin" />
                            <span>Overwriting...</span>
                          </>
                        ) : (
                          <>
                            <span>Resolve Mismatch</span>
                            <ArrowRight size={12} />
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : conflicts !== null ? (
              <div className="bg-green-50 border border-green-200 p-4 rounded-xl flex items-start space-x-3 text-xs">
                <CheckCircle2 className="text-green-600 flex-shrink-0 mt-0.5" size={18} />
                <div className="space-y-1">
                  <h4 className="font-bold text-green-950">All registries are consistent for this citizen</h4>
                  <p className="text-slate-500 font-medium">No divergent values found across Identity, PAN, RTO, Revenue, Municipal databases.</p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-450 text-center py-6">Enter a citizen ID and click Scan.</p>
            )}
          </div>
        )}

        {/* ==================== TAB 5: FAILED REQUESTS RETRY QUEUE ==================== */}
        {activeTab === 'failed' && (
          <div className="border border-slate-200 rounded-xl bg-white p-5 shadow-sm space-y-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Failed Transactions Locker</p>
              <h3 className="mt-0.5 text-base font-extrabold text-slate-800">Platform Failed update requests Retry queue</h3>
              <p className="text-xs text-slate-450 mt-1">Lists updates that failed delivery during offline state networks. retry manually.</p>
            </div>

            {failedLoading ? (
              <p className="text-xs text-slate-450 text-center py-6">Loading failed update requests queue...</p>
            ) : failedRequests.length === 0 ? (
              <div className="bg-green-50 border border-green-200 p-4 rounded-xl flex items-start space-x-3 text-xs">
                <CheckCircle2 className="text-green-600 flex-shrink-0 mt-0.5" size={18} />
                <div className="space-y-1">
                  <h4 className="font-bold text-green-950">Ecosystem synchronization queue is clean</h4>
                  <p className="text-slate-500 font-medium">All cross-registry update propagation tasks completed successfully with no failed transactions.</p>
                </div>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-sm">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold">
                    <tr>
                      <th className="px-6 py-3">ID</th>
                      <th className="px-6 py-3">Citizen ID</th>
                      <th className="px-6 py-3">Registry Node</th>
                      <th className="px-6 py-3">Payload Details</th>
                      <th className="px-6 py-3">Retries</th>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white font-medium text-slate-650 text-xs">
                    {failedRequests.map((req) => (
                      <tr key={req.id} className="hover:bg-slate-50/50">
                        <td className="px-6 py-4 font-mono font-bold text-slate-700">FL-#{req.id}</td>
                        <td className="px-6 py-4 font-bold text-slate-800">
                          {req.citizen_name}<br />
                          <span className="font-mono text-[10px] text-slate-400">{req.citizen_id}</span>
                        </td>
                        <td className="px-6 py-4 font-bold text-slate-700">{req.department_name} ({req.department_code})</td>
                        <td className="px-6 py-4 font-mono text-[10px] max-w-xs break-all bg-slate-50 p-2 rounded">
                          {JSON.stringify(req.payload)}
                        </td>
                        <td className="px-6 py-4 font-mono font-bold text-slate-800">{req.retry_count}</td>
                        <td className="px-6 py-4">
                          <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                            req.status === 'completed' 
                              ? 'bg-green-50 text-green-700 border-green-200' 
                              : req.status === 'retrying'
                              ? 'bg-blue-50 text-blue-750 border-blue-200 animate-pulse'
                              : 'bg-red-50 text-red-700 border-red-200'
                          }`}>
                            {req.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button
                            onClick={() => handleRetryFailedRequest(req.id)}
                            disabled={retryingId === req.id || req.status === 'completed'}
                            className="bg-blue-900 hover:bg-blue-800 text-white font-bold text-[10px] px-3.5 py-1.5 rounded-lg transition-colors flex items-center space-x-1 inline-flex disabled:opacity-50"
                          >
                            <Play size={10} className={retryingId === req.id ? 'animate-spin' : ''} />
                            <span>{retryingId === req.id ? 'Retrying...' : req.status === 'completed' ? 'Synced' : 'Retry'}</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 6: PLATFORM AUDIT TIMELINE ==================== */}
        {activeTab === 'audit' && (
          <div className="border border-slate-200 rounded-xl bg-white p-5 shadow-sm space-y-4">
            
            {/* Filter inputs */}
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Platform Ledger</p>
                <h3 className="mt-0.5 text-base font-extrabold text-slate-800">Immutable Audit Trail Logs</h3>
              </div>
              
              <div className="flex w-full sm:w-auto gap-2">
                <input
                  type="text"
                  placeholder="Filter by Citizen ID..."
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  className="px-3 py-1.5 border border-slate-250 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/50"
                />
                <input
                  type="text"
                  placeholder="Filter by Dept (e.g. PAN)"
                  value={auditDepartment}
                  onChange={(e) => setAuditDepartment(e.target.value)}
                  className="px-3 py-1.5 border border-slate-250 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/50"
                />
              </div>
            </div>

            {/* List */}
            {auditLoading ? (
              <p className="text-xs text-slate-450 text-center py-6">Loading audit trails...</p>
            ) : auditEntries.length === 0 ? (
              <p className="text-xs text-slate-450 text-center py-6 italic">No audit records matched filters.</p>
            ) : (
              <div className="space-y-3">
                {auditEntries.map((entry) => (
                  <div key={entry.id} className="border border-slate-150 bg-slate-50 rounded-lg p-3 flex flex-col sm:flex-row justify-between sm:items-center gap-2 text-xs font-semibold">
                    <div className="space-y-1">
                      <p className="font-extrabold text-slate-800 leading-tight">{entry.message}</p>
                      <p className="text-[10.5px] text-slate-450 font-medium font-mono">
                        Actor: {entry.actor} • Entity: {entry.entity_type} ({entry.entity_id})
                      </p>
                    </div>
                    <span className="text-[10.5px] text-slate-450 bg-white border border-slate-200 rounded-full px-2 py-0.5 font-mono whitespace-nowrap self-start sm:self-auto">
                      {new Date(entry.timestamp).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}

          </div>
        )}

        {/* ==================== TAB: CENTRALIZED REVIEW PORTAL ==================== */}
        {activeTab === 'applications' && (
          <div className="border border-slate-200 rounded-xl bg-white p-5 shadow-sm space-y-6">
            
            {/* Header info */}
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Orchestration Center</p>
              <h3 className="mt-0.5 text-base font-extrabold text-slate-800">Centralized Ecosystem Review Queue</h3>
              <p className="text-xs text-slate-450 mt-1">
                Super-admin override to review, verify, and approve/reject spelling correction and sync filings across regional departments.
              </p>
            </div>

            {/* Separate Portals Quick Stats & Filters */}
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-slate-455 uppercase tracking-wider block">Filter by Mapped Department Registry</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                
                {/* ALL */}
                <button
                  onClick={() => setSelectedDeptFilter('ALL')}
                  className={`p-3 rounded-xl border transition-all text-left flex flex-col justify-between h-20 ${
                    selectedDeptFilter === 'ALL'
                      ? 'bg-blue-900 text-white border-blue-900 shadow-sm'
                      : 'bg-white text-slate-705 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Network size={16} />
                  <div>
                    <span className="text-[9px] uppercase font-bold block opacity-60 font-sans">All Portals</span>
                    <span className="text-xs font-extrabold">{applications.length} Files</span>
                  </div>
                </button>

                {/* Identity */}
                <button
                  onClick={() => setSelectedDeptFilter('IDENTITY')}
                  className={`p-3 rounded-xl border transition-all text-left flex flex-col justify-between h-20 ${
                    selectedDeptFilter === 'IDENTITY'
                      ? 'bg-blue-900 text-white border-blue-900 shadow-sm'
                      : 'bg-white text-slate-705 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Fingerprint size={16} />
                  <div>
                    <span className="text-[9px] uppercase font-bold block opacity-60 font-sans">Aadhaar</span>
                    <span className="text-xs font-extrabold">
                      {applications.filter(a => a.department_code === 'IDENTITY').length} Files
                    </span>
                  </div>
                </button>

                {/* Municipal */}
                <button
                  onClick={() => setSelectedDeptFilter('MUNICIPAL')}
                  className={`p-3 rounded-xl border transition-all text-left flex flex-col justify-between h-20 ${
                    selectedDeptFilter === 'MUNICIPAL'
                      ? 'bg-blue-900 text-white border-blue-900 shadow-sm'
                      : 'bg-white text-slate-705 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Building size={16} />
                  <div>
                    <span className="text-[9px] uppercase font-bold block opacity-60 font-sans">Municipal</span>
                    <span className="text-xs font-extrabold">
                      {applications.filter(a => a.department_code === 'MUNICIPAL').length} Files
                    </span>
                  </div>
                </button>

                {/* Transport */}
                <button
                  onClick={() => setSelectedDeptFilter('TRANSPORT')}
                  className={`p-3 rounded-xl border transition-all text-left flex flex-col justify-between h-20 ${
                    selectedDeptFilter === 'TRANSPORT'
                      ? 'bg-blue-900 text-white border-blue-900 shadow-sm'
                      : 'bg-white text-slate-705 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Car size={16} />
                  <div>
                    <span className="text-[9px] uppercase font-bold block opacity-60 font-sans">Transport</span>
                    <span className="text-xs font-extrabold">
                      {applications.filter(a => a.department_code === 'TRANSPORT').length} Files
                    </span>
                  </div>
                </button>

                {/* PAN */}
                <button
                  onClick={() => setSelectedDeptFilter('PAN')}
                  className={`p-3 rounded-xl border transition-all text-left flex flex-col justify-between h-20 ${
                    selectedDeptFilter === 'PAN'
                      ? 'bg-blue-900 text-white border-blue-900 shadow-sm'
                      : 'bg-white text-slate-705 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <CreditCard size={16} />
                  <div>
                    <span className="text-[9px] uppercase font-bold block opacity-60 font-sans font-medium">PAN Card</span>
                    <span className="text-xs font-extrabold">
                      {applications.filter(a => a.department_code === 'PAN').length} Files
                    </span>
                  </div>
                </button>

                {/* Revenue */}
                <button
                  onClick={() => setSelectedDeptFilter('REVENUE')}
                  className={`p-3 rounded-xl border transition-all text-left flex flex-col justify-between h-20 ${
                    selectedDeptFilter === 'REVENUE'
                      ? 'bg-blue-900 text-white border-blue-900 shadow-sm'
                      : 'bg-white text-slate-705 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <FileText size={16} />
                  <div>
                    <span className="text-[9px] uppercase font-bold block opacity-60 font-sans">Revenue</span>
                    <span className="text-xs font-extrabold">
                      {applications.filter(a => a.department_code === 'REVENUE').length} Files
                    </span>
                  </div>
                </button>

                {/* Welfare */}
                <button
                  onClick={() => setSelectedDeptFilter('WELFARE')}
                  className={`p-3 rounded-xl border transition-all text-left flex flex-col justify-between h-20 ${
                    selectedDeptFilter === 'WELFARE'
                      ? 'bg-blue-900 text-white border-blue-900 shadow-sm'
                      : 'bg-white text-slate-705 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <GraduationCap size={16} />
                  <div>
                    <span className="text-[9px] uppercase font-bold block opacity-60 font-sans font-medium">Welfare</span>
                    <span className="text-xs font-extrabold">
                      {applications.filter(a => a.department_code === 'WELFARE').length} Files
                    </span>
                  </div>
                </button>

              </div>
            </div>

            {/* List of filtered applications */}
            {appLoading ? (
              <p className="text-xs text-slate-450 text-center py-8">Loading review files...</p>
            ) : applications.length === 0 ? (
              <p className="text-xs text-slate-450 text-center py-8 italic">No citizen filings found.</p>
            ) : (
              <div className="space-y-4">
                {applications
                  .filter(a => selectedDeptFilter === 'ALL' || a.department_code === selectedDeptFilter)
                  .map((app) => {
                    const parsedPayload = typeof app.payload === 'string' ? JSON.parse(app.payload) : app.payload;
                    return (
                      <div key={app.application_id} className="border border-slate-200 bg-slate-50/20 hover:bg-slate-50/40 p-4 rounded-xl space-y-4 transition-all">
                        
                        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 border-b border-slate-100 pb-2.5">
                          <div className="flex items-center space-x-2">
                            <span className="bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded text-[10px] font-mono font-bold">
                              Filing ID: #{app.application_id}
                            </span>
                            <span className="text-xs font-bold text-slate-800">
                              {app.citizen_name} <span className="text-[10px] text-slate-400 font-mono font-normal">({app.citizen_id})</span>
                            </span>
                          </div>
                          
                          <div className="flex items-center space-x-2">
                            <span className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded border ${
                              app.status === 'approved' || app.status === 'completed'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : app.status === 'rejected'
                                ? 'bg-red-50 text-red-700 border-red-200'
                                : 'bg-blue-50 text-blue-750 border-blue-200'
                            }`}>
                              {app.status}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {new Date(app.created_at).toLocaleString()}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
                          <div>
                            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Service Category</span>
                            <span className="text-xs font-bold text-slate-700">{app.service_name}</span>
                            <span className="text-[10px] text-slate-450 block uppercase font-bold mt-0.5">{app.department_name}</span>
                          </div>

                          <div className="md:col-span-2 space-y-1">
                            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Filing Payload & Sync Targets</span>
                            <div className="space-y-1 text-[11px] font-mono text-slate-700 bg-white p-2.5 rounded border border-slate-150 shadow-sm">
                              {parsedPayload ? (
                                <>
                                  {parsedPayload.new_name && (
                                    <div>
                                      <span className="text-slate-400 font-sans">New Name:</span>{" "}
                                      <strong className="font-extrabold text-slate-850">{parsedPayload.new_name}</strong>
                                    </div>
                                  )}
                                  {parsedPayload.new_dob && (
                                    <div>
                                      <span className="text-slate-400 font-sans">New DOB:</span>{" "}
                                      <strong className="font-extrabold text-slate-850">{parsedPayload.new_dob}</strong>
                                    </div>
                                  )}
                                  {parsedPayload.new_address && (
                                    <div>
                                      <span className="text-slate-400 font-sans">New Address:</span>{" "}
                                      <strong className="font-extrabold text-slate-855">{parsedPayload.new_address}</strong>
                                    </div>
                                  )}
                                  {parsedPayload.new_income && (
                                    <div>
                                      <span className="text-slate-400 font-sans">Declared Income:</span>{" "}
                                      <strong className="font-extrabold text-slate-850">₹{Number(parsedPayload.new_income).toLocaleString()}</strong>
                                    </div>
                                  )}
                                  {parsedPayload.reason && (
                                    <div className="text-slate-500 italic mt-1 font-sans">
                                      "{parsedPayload.reason}"
                                    </div>
                                  )}
                                  {parsedPayload.consents && (
                                    <div className="pt-1.5 border-t border-slate-100 mt-1.5 flex flex-wrap gap-1 items-center">
                                      <span className="text-slate-400 font-sans block mr-1 text-[9.5px]">Sync Approvals:</span>
                                      {Object.entries(parsedPayload.consents).map(([key, val]) => (
                                        <span key={key} className={`text-[8.5px] font-sans font-bold px-2 py-0.5 rounded ${val ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-red-50 text-red-650'}`}>
                                          {key}: {val ? 'YES' : 'NO'}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </>
                              ) : (
                                <span className="text-slate-400 italic">No parameters declared</span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Action buttons (only for pending statuses: submitted, processing, verification) */}
                        {['submitted', 'processing', 'verification'].includes(app.status) && (
                          <div className="flex justify-end gap-3 border-t border-slate-100 pt-3">
                            <button
                              onClick={() => handleRejectRequest(app.application_id)}
                              disabled={rejectingId === app.application_id || approvingId === app.application_id}
                              className="px-4 py-1.5 border border-red-200 hover:bg-red-50 text-red-700 font-bold text-xs rounded-lg transition-colors flex items-center space-x-1"
                            >
                              <span>Reject Filing</span>
                            </button>
                            
                            <button
                              onClick={() => handleApproveRequest(app.application_id)}
                              disabled={approvingId === app.application_id || rejectingId === app.application_id}
                              className="bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs px-4 py-1.5 rounded-lg transition-colors flex items-center space-x-1.5 shadow-sm"
                            >
                              {approvingId === app.application_id ? (
                                <>
                                  <RefreshCw size={12} className="animate-spin" />
                                  <span>Approving Sync...</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 size={13} />
                                  <span>Verify & Approve Sync</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}

                      </div>
                    );
                  })}
              </div>
            )}

          </div>
        )}

      </div>
    </Layout>
  );
}
