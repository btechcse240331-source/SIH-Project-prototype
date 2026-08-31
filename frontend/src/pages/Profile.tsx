import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import SyncDashboard from '../components/SyncDashboard';
import { 
  Phone, 
  Mail, 
  MapPin, 
  Calendar, 
  Key, 
  CheckCircle2, 
  AlertTriangle, 
  HelpCircle,
  Database,
  Edit2,
  ArrowRight,
  RefreshCw,
  Info,
  Folder,
  FileText,
  User,
  ExternalLink,
  ShieldAlert
} from 'lucide-react';

interface Verification {
  department_code: string;
  department_name: string;
  verified: boolean;
  value: string;
}

interface FieldVerification {
  value: string;
  verifications: Verification[];
}

interface ProfileData {
  citizen_id: string;
  name: string;
  dob: string;
  mobile: string;
  email: string;
  address: string;
  income?: string;
  verified_fields: Record<string, FieldVerification>;
  department_verifications: {
    department_id: number;
    name: string;
    code: string;
    linked: boolean;
  }[];
}

interface ConflictDetail {
  field: string;
  baseValue: string;
  isFuzzyMatch: boolean;
  suggestedValue: string;
  reason: string;
  departments: Array<{
    department_code: string;
    department_name: string;
    native_field: string;
    value: string;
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

interface VaultedDocument {
  id: number;
  citizen_id: string;
  doc_type: string;
  file_url_or_blob_ref: string;
  uploaded_at: string;
  verified: boolean;
  access_granted_to: Array<{ code: string; name: string }>;
}

export default function Profile() {
  const { user, token, login } = useAuth();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [conflicts, setConflicts] = useState<ConflictDetail[]>([]);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [documents, setDocuments] = useState<VaultedDocument[]>([]);
  
  const [auditLoading, setAuditLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [docsLoading, setDocsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Profile Update Form States
  const [activeTab, setActiveTab] = useState<'name' | 'address' | 'income'>('name');
  const [newName, setNewName] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newIncome, setNewIncome] = useState('');
  const [updateLoading, setUpdateLoading] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [queueNotice, setQueueNotice] = useState<string | null>(null);
  const [activeTrigger, setActiveTrigger] = useState(0);

  // Service Dependencies & Suggestions States
  const [dependencies, setDependencies] = useState<Record<string, any[]>>({
    name: [],
    address: [],
    income: []
  });
  const [suggestions, setSuggestions] = useState<Record<string, any[]>>({
    name: [],
    address: [],
    income: []
  });

  const fetchProfile = useCallback(async () => {
    if (!user) return;
    try {
      const response = await fetch(`http://localhost:3001/api/profile/${user.citizen_id}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to load profile data');
      }
      setProfile(data);
      
      if (user.name !== data.name) {
        login(token || '', {
          ...user,
          name: data.name
        });
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [user, token, login]);

  const fetchConflicts = useCallback(async () => {
    if (!user?.citizen_id || !token) return;
    try {
      const response = await fetch(`http://localhost:3001/api/conflicts/${user.citizen_id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        const data = await response.json();
        setConflicts(data.conflicts || []);
      }
    } catch (err) {
      console.error('Error fetching conflicts:', err);
    }
  }, [user, token]);

  const fetchAuditEntries = useCallback(async () => {
    if (!user?.citizen_id || !token) return;
    setAuditLoading(true);
    try {
      const response = await fetch(`http://localhost:3001/api/audit/${user.citizen_id}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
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
  }, [user, token]);

  const fetchDocuments = useCallback(async () => {
    if (!user?.citizen_id || !token) return;
    setDocsLoading(true);
    try {
      const response = await fetch(`http://localhost:3001/api/documents/${user.citizen_id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        const data = await response.json();
        setDocuments(data || []);
      }
    } catch (err) {
      console.error('Error loading documents:', err);
    } finally {
      setDocsLoading(false);
    }
  }, [user, token]);

  const fetchDependenciesAndSuggestions = useCallback(async () => {
    if (!token) return;
    try {
      const attrs = ['name', 'address', 'income'];
      const fetchedDeps: Record<string, any[]> = {};
      const fetchedSugs: Record<string, any[]> = {};

      for (const attr of attrs) {
        const depRes = await fetch(`http://localhost:3001/api/dependencies/${attr}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (depRes.ok) fetchedDeps[attr] = await depRes.json();
        else fetchedDeps[attr] = [];

        const sugRes = await fetch(`http://localhost:3001/api/workflows/suggest/${attr}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (sugRes.ok) fetchedSugs[attr] = await sugRes.json();
        else fetchedSugs[attr] = [];
      }
      setDependencies(fetchedDeps);
      setSuggestions(fetchedSugs);
    } catch (err) {
      console.error('Error fetching dependencies:', err);
    }
  }, [token]);

  useEffect(() => {
    fetchProfile();
    fetchConflicts();
    fetchAuditEntries();
    fetchDependenciesAndSuggestions();
    fetchDocuments();
  }, [fetchProfile, fetchConflicts, fetchAuditEntries, fetchDependenciesAndSuggestions, fetchDocuments]);

  const handleUpdateName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName || newName.trim() === '') return;
    setUpdateLoading(true);
    setUpdateError(null);
    try {
      const response = await fetch('http://localhost:3001/api/identity/update-name', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ newName })
      });
      const data = await response.json();
      if (response.status === 202 && data?.queued) {
        setQueueNotice(data.message || 'Request queued — will be processed automatically');
        setNewName('');
        setActiveTrigger(prev => prev + 1);
        return;
      }
      if (!response.ok) throw new Error(data.error || 'Failed to initiate name update');
      setActiveTrigger(prev => prev + 1);
      setQueueNotice(null);
      setNewName('');
    } catch (err: any) {
      setUpdateError(err.message);
    } finally {
      setUpdateLoading(false);
    }
  };

  const handleUpdateAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAddress || newAddress.trim() === '') return;
    setUpdateLoading(true);
    setUpdateError(null);
    try {
      const response = await fetch('http://localhost:3001/api/identity/update-address', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ newAddress })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to initiate address update');
      setActiveTrigger(prev => prev + 1);
      setQueueNotice(null);
      setNewAddress('');
    } catch (err: any) {
      setUpdateError(err.message);
    } finally {
      setUpdateLoading(false);
    }
  };

  const handleUpdateIncome = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIncome || newIncome.trim() === '') return;
    setUpdateLoading(true);
    setUpdateError(null);
    try {
      const response = await fetch('http://localhost:3001/api/identity/update-income', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ newIncome })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to initiate income update');
      setActiveTrigger(prev => prev + 1);
      setQueueNotice(null);
      setNewIncome('');
    } catch (err: any) {
      setUpdateError(err.message);
    } finally {
      setUpdateLoading(false);
    }
  };

  const handleAlignRecord = async (field: string, targetValue: string) => {
    if (!window.confirm(`Force synchronization of the verified value "${targetValue}" for "${field}" across all mismatched databases?`)) return;
    try {
      setUpdateLoading(true);
      const response = await fetch(`http://localhost:3001/api/department/IDENTITY/records/update`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          fieldName: field,
          newValue: targetValue
        })
      });
      if (response.ok) {
        alert(`Registry synchronization triggered successfully for attribute "${field}"!`);
        setActiveTrigger(prev => prev + 1);
        fetchConflicts();
      } else {
        const d = await response.json();
        alert('Alignment Failed: ' + d.error);
      }
    } catch (err) {
      console.error(err);
      alert('Error triggering synchronization.');
    } finally {
      setUpdateLoading(false);
    }
  };

  const handleSyncComplete = () => {
    fetchProfile();
    fetchConflicts();
    fetchAuditEntries();
    fetchDocuments();
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center py-20 space-y-4">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-blue-900 border-t-transparent"></div>
          <p className="text-slate-500 font-semibold text-xs tracking-wider uppercase">Loading Unified Profile...</p>
        </div>
      </Layout>
    );
  }

  if (error || !profile) {
    return (
      <Layout>
        <div className="bg-red-50 border border-red-200 p-4 rounded-xl text-red-800 text-xs flex items-start space-x-3">
          <AlertTriangle size={18} className="flex-shrink-0 text-red-600" />
          <span>Error loading profile: {error || 'Citizen data not available.'}</span>
        </div>
      </Layout>
    );
  }

  const getFieldStatus = (fieldName: string) => {
    const field = profile.verified_fields[fieldName.toLowerCase()];
    if (!field || field.verifications.length === 0) {
      return { status: 'unlinked', text: 'Unlinked', color: 'text-slate-400 bg-slate-100 border-slate-200', icon: HelpCircle };
    }
    const allVerified = field.verifications.every(v => v.verified);
    const hasConflicts = conflicts.some(c => c.field.toLowerCase() === fieldName.toLowerCase());

    if (hasConflicts) {
      return { status: 'mismatched', text: 'Mismatch Detected', color: 'text-red-700 bg-red-50 border-red-200', icon: ShieldAlert };
    } else if (allVerified) {
      return { status: 'verified', text: 'Verified Sync', color: 'text-emerald-700 bg-emerald-50 border-emerald-200', icon: CheckCircle2 };
    }
    return { status: 'unlinked', text: 'Verification Pending', color: 'text-amber-700 bg-amber-50 border-amber-200', icon: HelpCircle };
  };

  return (
    <Layout>
      <div className="space-y-6">
        
        {/* Profile Card Header */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row justify-between items-center gap-6 relative overflow-hidden">
          <div className="absolute right-0 top-0 bottom-0 w-24 bg-gradient-to-l from-slate-50 to-transparent pointer-events-none" />
          
          <div className="flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left z-10 w-full sm:w-auto">
            <div className="h-20 w-20 rounded-2xl bg-blue-900 text-teal-350 flex items-center justify-center font-black text-3xl shadow-md border border-blue-800 flex-shrink-0">
              {profile.name.split(' ').map(n => n[0]).slice(0, 2).join('')}
            </div>
            <div className="space-y-2">
              <h3 className="text-xl font-extrabold text-slate-850 tracking-tight leading-none">{profile.name}</h3>
              
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 mt-1.5">
                <span className="text-[10px] text-slate-450 font-mono flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded border border-slate-200/60">
                  <Key size={11} /> ID: {profile.citizen_id}
                </span>
                <span className="text-[10px] text-slate-500 font-bold flex items-center gap-1">
                  <Mail size={12} className="text-slate-400" /> {profile.email}
                </span>
                <span className="text-[10px] text-slate-500 font-bold flex items-center gap-1">
                  <Phone size={12} className="text-slate-400" /> {profile.mobile}
                </span>
              </div>
            </div>
          </div>
          
          <div className="flex flex-col items-center md:items-end gap-2 z-10 shrink-0">
            <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-150 rounded-xl px-4 py-2 text-[10px] text-emerald-800 font-extrabold uppercase shadow-sm">
              <CheckCircle2 size={14} className="text-emerald-600" />
              <span>MahaSetu Linkage Active</span>
            </div>
            <span className="text-[9.5px] text-slate-400 font-medium">Last registry handshake: Today</span>
          </div>
        </div>

        {/* TWO-COLUMN PROFILE CONTENT GRID */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* LEFT COLUMN: Profile attributes & update console */}
          <div className="lg:col-span-2 space-y-6">
            
            {/* 1. Mismatch Discrepancy Warnings */}
            {conflicts.length > 0 && (
              <div className="border border-red-200 bg-red-50/30 rounded-2xl p-5 shadow-sm space-y-4 animate-fade-in">
                <div className="flex items-start space-x-3">
                  <ShieldAlert className="text-red-600 flex-shrink-0 mt-0.5" size={20} />
                  <div className="space-y-0.5">
                    <h4 className="text-sm font-extrabold text-red-950">Active Registry Discrepancy Warnings</h4>
                    <p className="text-xs text-slate-500 font-medium">
                      MahaSetu has flagged spelling or data mismatch parameters inside regional department databases.
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  {conflicts.map((conflict, idx) => (
                    <div key={idx} className="bg-white border border-red-100 rounded-xl p-4 space-y-3 shadow-sm">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-2 gap-2">
                        <span className="text-[10px] font-bold bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 rounded-md uppercase font-mono">
                          Mismatch: {conflict.field}
                        </span>
                        <span className="text-[10.5px] text-slate-450 italic font-medium">{conflict.reason}</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {conflict.departments.map((dept, dIdx) => (
                          <div key={dIdx} className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-xs">
                            <span className="font-extrabold text-slate-450 uppercase text-[9px] block leading-none">{dept.department_name}</span>
                            <span className="text-slate-800 font-extrabold mt-1.5 block text-[11px] font-mono break-all leading-tight">{dept.value}</span>
                            <span className="text-[9px] text-slate-400 mt-1 block">Column: {dept.native_field}</span>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-col sm:flex-row items-center justify-between bg-emerald-50 border border-emerald-100/70 rounded-xl p-3.5 gap-3">
                        <div className="flex items-center space-x-2 text-xs">
                          <Info size={14} className="text-emerald-700 flex-shrink-0" />
                          <span className="text-emerald-950 font-semibold leading-relaxed">
                            Recommended overwrite value: <strong className="font-extrabold font-mono text-emerald-800">"{conflict.suggestedValue}"</strong>
                          </span>
                        </div>
                        <button
                          onClick={() => handleAlignRecord(conflict.field, conflict.suggestedValue)}
                          disabled={updateLoading}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] px-4 py-1.5 rounded-lg transition-colors shadow-sm flex items-center space-x-1.5 whitespace-nowrap self-end sm:self-auto"
                        >
                          <RefreshCw size={12} className={updateLoading ? 'animate-spin' : ''} />
                          <span>Sync Registries</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 2. Attribute Update Console */}
            <div className="border border-slate-200 rounded-2xl p-5 bg-white shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row justify-between sm:items-center border-b border-slate-100 pb-3 gap-3">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-1.5">
                    <Edit2 size={15} className="text-blue-900" /> Attribute Update Console
                  </h3>
                  <p className="text-[10.5px] text-slate-400 font-medium">
                    Initiate corrections. MahaSetu will scan dependencies and request downstream consents automatically.
                  </p>
                </div>
                
                <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 self-start sm:self-auto">
                  {(['name', 'address', 'income'] as const).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => {
                        setActiveTab(tab);
                        setUpdateError(null);
                        setQueueNotice(null);
                      }}
                      className={`px-3.5 py-1 text-[10px] font-bold uppercase rounded-md transition-all ${
                        activeTab === tab
                          ? 'bg-white text-blue-900 shadow-sm'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              {queueNotice && (
                <div className="bg-emerald-50 border border-emerald-250 text-emerald-700 text-xs rounded-xl p-3 flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-600 flex-shrink-0" />
                  <span>{queueNotice}</span>
                </div>
              )}

              {updateError && (
                <div className="bg-red-50 border border-red-200 p-3 rounded-xl text-red-800 text-xs flex items-center gap-2">
                  <AlertTriangle size={16} className="text-red-600 flex-shrink-0" />
                  <span>{updateError}</span>
                </div>
              )}

              {/* Tab Forms */}
              {activeTab === 'name' && (
                <form onSubmit={handleUpdateName} className="flex gap-3">
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="flex-1 px-3.5 py-2 border border-slate-250 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/50"
                    placeholder="Enter corrected name spelling (e.g. VISHNU KUMAR)"
                    disabled={updateLoading}
                  />
                  <button
                    type="submit"
                    disabled={updateLoading || !newName.trim()}
                    className="bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs px-4 py-2 rounded-lg transition-all flex items-center space-x-1.5 disabled:opacity-50"
                  >
                    <span>Trigger Sync</span>
                    <ArrowRight size={14} />
                  </button>
                </form>
              )}

              {activeTab === 'address' && (
                <form onSubmit={handleUpdateAddress} className="flex gap-3">
                  <input
                    type="text"
                    required
                    value={newAddress}
                    onChange={(e) => setNewAddress(e.target.value)}
                    className="flex-1 px-3.5 py-2 border border-slate-250 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/50"
                    placeholder="Enter corrected address details"
                    disabled={updateLoading}
                  />
                  <button
                    type="submit"
                    disabled={updateLoading || !newAddress.trim()}
                    className="bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs px-4 py-2 rounded-lg transition-all flex items-center space-x-1.5 disabled:opacity-50"
                  >
                    <span>Trigger Sync</span>
                    <ArrowRight size={14} />
                  </button>
                </form>
              )}

              {activeTab === 'income' && (
                <form onSubmit={handleUpdateIncome} className="flex gap-3">
                  <input
                    type="text"
                    required
                    value={newIncome}
                    onChange={(e) => setNewIncome(e.target.value)}
                    className="flex-1 px-3.5 py-2 border border-slate-250 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/50"
                    placeholder="Enter corrected income amount (e.g. 750000)"
                    disabled={updateLoading}
                  />
                  <button
                    type="submit"
                    disabled={updateLoading || !newIncome.trim()}
                    className="bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs px-4 py-2 rounded-lg transition-all flex items-center space-x-1.5 disabled:opacity-50"
                  >
                    <span>Trigger Sync</span>
                    <ArrowRight size={14} />
                  </button>
                </form>
              )}

              {/* Scope Preview */}
              <div className="bg-slate-50 border border-slate-150 p-4 rounded-xl space-y-3.5 text-xs">
                <div>
                  <span className="font-bold text-slate-700">Platform Sync Engine Propagation Scope:</span>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {dependencies[activeTab] && dependencies[activeTab].length > 0 ? (
                      dependencies[activeTab].map((d: any) => (
                        <span key={d.id} className="bg-white border border-slate-200 text-slate-700 text-[10px] font-bold px-2.5 py-0.5 rounded shadow-sm">
                          {d.service_name} ({d.department_code})
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-400 italic">No dependencies linked to this attribute.</span>
                    )}
                  </div>
                </div>

                {suggestions[activeTab] && suggestions[activeTab].length > 0 && (
                  <div className="border-t border-slate-200 pt-2.5">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">💡 Composite Welfare Suggestions</span>
                    <div className="space-y-1.5 mt-1.5">
                      {suggestions[activeTab].map((wf: any) => (
                        <div key={wf.name} className="flex items-center justify-between bg-white border border-slate-150 p-2 rounded-lg text-xs shadow-sm">
                          <div>
                            <p className="font-bold text-slate-800 text-[11px]">{wf.name}</p>
                            <p className="text-[9.5px] text-slate-450 mt-0.5">{wf.description}</p>
                          </div>
                          <Link to="/workflows" className="text-blue-900 hover:underline font-bold text-[10.5px] whitespace-nowrap ml-4 flex items-center space-x-0.5">
                            <span>Initialize</span>
                            <ArrowRight size={10} />
                          </Link>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 3. Federated Attribute Credentials Grid */}
            <div className="space-y-3.5">
              <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider border-b border-slate-100 pb-2">Federated Attribute Credentials</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { label: 'Full Name', key: 'name', value: profile.name, icon: User },
                  { label: 'Date of Birth', key: 'dob', value: new Date(profile.dob).toLocaleDateString(), icon: Calendar },
                  { label: 'Mobile Number', key: 'mobile', value: profile.mobile, icon: Phone },
                  { label: 'Email Address', key: 'email', value: profile.email, icon: Mail },
                  { label: 'Registered Address', key: 'address', value: profile.address, icon: MapPin },
                  { label: 'Annual Income', key: 'income', value: profile.income || 'Not Specified', icon: Database },
                ].map((field) => {
                  const statusInfo = getFieldStatus(field.key);
                  const fieldData = profile.verified_fields[field.key];
                  const Icon = statusInfo.icon;
                  return (
                    <div key={field.key} className="border border-slate-200 rounded-xl p-4 bg-white shadow-sm flex flex-col justify-between space-y-3.5">
                      <div className="space-y-1">
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{field.label}</span>
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-sm font-bold text-slate-800 leading-snug break-all font-mono">{field.value}</p>
                          <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider flex-shrink-0 flex items-center space-x-1 border ${statusInfo.color}`}>
                            <Icon size={10} />
                            <span>{statusInfo.text}</span>
                          </span>
                        </div>
                      </div>

                      {fieldData && fieldData.verifications.length > 0 && (
                        <div className="flex flex-wrap gap-1 border-t border-slate-100 pt-2.5">
                          {fieldData.verifications.map((v) => (
                            <span 
                              key={v.department_code} 
                              className={`text-[9px] px-2 py-0.5 rounded font-bold border ${
                                v.verified 
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-150' 
                                  : 'bg-red-50 text-red-700 border-red-150'
                              }`}
                            >
                              {v.department_name}: {v.value}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

          </div>

          {/* RIGHT COLUMN: Vaulted documents & activities list */}
          <div className="space-y-6">
            
            {/* 1. Vaulted Digital Credentials (NEW SECTION) */}
            <div className="border border-slate-200 rounded-2xl bg-white shadow-sm p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center space-x-2">
                  <Folder className="text-blue-900" size={18} />
                  <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">Vaulted Credentials</h3>
                </div>
                <Link to="/documents" className="text-[10px] font-bold text-blue-900 hover:underline flex items-center space-x-0.5">
                  <span>Manage Wallet</span>
                  <ExternalLink size={10} />
                </Link>
              </div>

              {docsLoading ? (
                <p className="text-xs text-slate-450 italic text-center py-6">Loading credentials folder...</p>
              ) : documents.length === 0 ? (
                <div className="text-center py-6 bg-slate-50 border border-dashed border-slate-200 rounded-xl space-y-2">
                  <FileText className="mx-auto text-slate-350" size={24} />
                  <p className="text-xs text-slate-450 font-semibold">Wallet is empty</p>
                  <p className="text-[10px] text-slate-400 px-3">Upload your supporting certificates in the documents locker.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {documents.map((doc) => (
                    <div key={doc.id} className="border border-slate-150 hover:border-blue-200 bg-slate-50/50 rounded-xl p-3.5 space-y-3.5 shadow-sm transition-all">
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center space-x-2.5">
                          <div className="p-2 bg-blue-900 text-white rounded-lg">
                            <FileText size={14} />
                          </div>
                          <div>
                            <span className="font-extrabold text-slate-800 text-[11px] leading-tight block">
                              {doc.doc_type}
                            </span>
                            <span className="text-[9.5px] text-slate-400 font-mono mt-0.5 block">
                              Uploaded: {new Date(doc.uploaded_at).toLocaleDateString()}
                            </span>
                          </div>
                        </div>

                        <span className={`text-[8.5px] font-bold px-2 py-0.5 rounded border ${
                          doc.verified 
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-150'
                            : 'bg-amber-50 text-amber-700 border-amber-150'
                        }`}>
                          {doc.verified ? 'VERIFIED' : 'AWAITING AUDIT'}
                        </span>
                      </div>

                      {/* Share logs */}
                      <div className="border-t border-slate-200/60 pt-2 text-[10px] text-slate-500 font-medium">
                        {doc.access_granted_to.length > 0 ? (
                          <div className="flex flex-wrap gap-1 items-center">
                            <span className="text-[9px] text-slate-400 mr-1 block">Shared with:</span>
                            {doc.access_granted_to.map(s => (
                              <span key={s.code} className="bg-white border border-slate-200 text-slate-650 px-1.5 py-0.5 rounded text-[8.5px] font-bold">
                                {s.code}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[9px] text-slate-400 italic">🔒 Private (Vaulted)</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 2. Consent-Gated Audit Trails */}
            <div id="audit-log" className="border border-slate-200 rounded-2xl bg-white shadow-sm p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="space-y-0.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Consent-Gated Audit Trails</p>
                  <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">Activity Timeline</h3>
                </div>
              </div>

              {auditLoading ? (
                <p className="text-xs text-slate-500 py-4 italic text-center">Loading audit logs...</p>
              ) : auditEntries.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 italic text-center">No activity recorded yet.</p>
              ) : (
                <div className="space-y-3">
                  {auditEntries.slice(0, 5).map((entry) => (
                    <div key={entry.id} className="relative pl-5 before:absolute before:left-1.5 before:top-1.5 before:bottom-0 before:w-px before:bg-slate-200 last:before:hidden">
                      <div className="absolute left-0 top-1.5 h-3.5 w-3.5 rounded-full border border-white bg-blue-900 shadow-sm" />
                      <div className="rounded-xl border border-slate-150 bg-slate-50/50 p-3 flex flex-col gap-2 text-xs font-semibold shadow-inner">
                        <div className="space-y-0.5">
                          <p className="font-bold text-slate-800 leading-tight">{entry.message}</p>
                          <p className="text-[9.5px] text-slate-400 font-mono">
                            Actor: {entry.actor} • Entity: {entry.entity_type} ({entry.entity_id})
                          </p>
                        </div>
                        <span className="text-[9px] text-slate-450 bg-white border border-slate-150 rounded-full px-2 py-0.5 w-fit font-mono">
                          {new Date(entry.timestamp).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>

        </div>

        {/* Sync Dashboard Overlay (Rendered when trigger > 0) */}
        <SyncDashboard 
          citizenId={profile.citizen_id} 
          activeTrigger={activeTrigger} 
          onComplete={handleSyncComplete} 
        />

      </div>
    </Layout>
  );
}
