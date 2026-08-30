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
  Building,
  ShieldCheck,
  Edit2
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

export default function Profile() {
  const { user, token, login } = useAuth();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(true);
  const [loading, setLoading] = useState(true);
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
      
      // Sync the updated name back into the context user state so navbar updates immediately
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
      if (!response.ok) {
        throw new Error(data.error || 'Failed to load audit history');
      }

      setAuditEntries(Array.isArray(data) ? data : []);
    } catch (err: any) {
      console.error('Audit fetch error:', err.message);
      setAuditEntries([]);
    } finally {
      setAuditLoading(false);
    }
  }, [user, token]);

  const fetchDependenciesAndSuggestions = useCallback(async () => {
    if (!token) return;
    try {
      const attrs = ['name', 'address', 'income'];
      const fetchedDeps: Record<string, any[]> = {};
      const fetchedSugs: Record<string, any[]> = {};

      for (const attr of attrs) {
        // Fetch Service Dependencies
        const depRes = await fetch(`http://localhost:3001/api/dependencies/${attr}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (depRes.ok) {
          fetchedDeps[attr] = await depRes.json();
        } else {
          fetchedDeps[attr] = [];
        }

        // Fetch Workflow Suggestions
        const sugRes = await fetch(`http://localhost:3001/api/workflows/suggest/${attr}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (sugRes.ok) {
          fetchedSugs[attr] = await sugRes.json();
        } else {
          fetchedSugs[attr] = [];
        }
      }

      setDependencies(fetchedDeps);
      setSuggestions(fetchedSugs);
    } catch (err) {
      console.error('Error fetching dependencies and suggestions:', err);
    }
  }, [token]);

  useEffect(() => {
    fetchProfile();
    fetchAuditEntries();
    fetchDependenciesAndSuggestions();
  }, [fetchProfile, fetchAuditEntries, fetchDependenciesAndSuggestions]);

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
        setUpdateError(null);
        setNewName('');
        setActiveTrigger(prev => prev + 1);
        return;
      }

      if (!response.ok) {
        throw new Error(data.error || 'Failed to initiate name update');
      }

      // Increment activeTrigger to kick-off the SyncDashboard polling
      setActiveTrigger(prev => prev + 1);
      setQueueNotice(null);
      setNewName('');
    } catch (err: any) {
      setQueueNotice(null);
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

      if (!response.ok) {
        throw new Error(data.error || 'Failed to initiate address update');
      }

      setActiveTrigger(prev => prev + 1);
      setQueueNotice(null);
      setNewAddress('');
    } catch (err: any) {
      setQueueNotice(null);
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

      if (!response.ok) {
        throw new Error(data.error || 'Failed to initiate income update');
      }

      setActiveTrigger(prev => prev + 1);
      setQueueNotice(null);
      setNewIncome('');
    } catch (err: any) {
      setQueueNotice(null);
      setUpdateError(err.message);
    } finally {
      setUpdateLoading(false);
    }
  };

  const handleSyncComplete = () => {
    console.log('[Profile] Synchronization complete. Refreshing profile fields...');
    fetchProfile();
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center py-12 space-y-4">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-900"></div>
          <p className="text-slate-500 font-medium text-sm">Loading Unified Profile...</p>
        </div>
      </Layout>
    );
  }

  if (error || !profile) {
    return (
      <Layout>
        <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded text-red-800 text-sm flex items-start space-x-3">
          <AlertTriangle size={20} className="flex-shrink-0 mt-0.5" />
          <span>Error loading profile: {error || 'Citizen data not available.'}</span>
        </div>
      </Layout>
    );
  }

  // Helper to determine field verification status
  const getFieldStatus = (fieldName: string) => {
    const field = profile.verified_fields[fieldName.toLowerCase()];
    if (!field || field.verifications.length === 0) {
      return { status: 'unlinked', text: 'Not Linked', color: 'text-slate-400', bg: 'bg-slate-100', icon: HelpCircle };
    }

    const allVerified = field.verifications.every(v => v.verified);
    const hasMismatches = field.verifications.some(v => v.value !== field.value);

    if (allVerified && !hasMismatches) {
      return { status: 'verified', text: 'Verified', color: 'text-green-600 bg-green-50', border: 'border-green-200', icon: CheckCircle2 };
    } else {
      return { status: 'mismatched', text: 'Mismatch Detected', color: 'text-amber-600 bg-amber-50', border: 'border-amber-200', icon: AlertTriangle };
    }
  };

  const getStatusIcon = (fieldName: string) => {
    const info = getFieldStatus(fieldName);
    const Icon = info.icon;
    
    if (info.status === 'verified') {
      return <Icon className="text-green-600 flex-shrink-0" size={20} />;
    } else if (info.status === 'mismatched') {
      return <Icon className="text-amber-600 flex-shrink-0" size={20} />;
    }
    return <Icon className="text-slate-300 flex-shrink-0" size={20} />;
  };

  return (
    <Layout>
      <div className="space-y-8">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="text-blue-900" /> My Digital Profile
          </h2>
          <p className="text-sm text-slate-500">Cross-department verified credentials and synchronization status</p>
        </div>

        {/* Profile Card */}
        <div className="border border-slate-200 rounded-lg p-6 bg-slate-50/50 flex flex-col md:flex-row gap-6 items-center justify-between">
          <div className="flex flex-col md:flex-row gap-6 items-center">
            <div className="bg-blue-900 text-white rounded-full p-6 flex items-center justify-center font-bold text-3xl h-20 w-20 flex-shrink-0">
              {profile.name.split(' ').map(n => n[0]).join('')}
            </div>
            <div className="space-y-1 text-center md:text-left">
              <h3 className="text-xl font-bold text-slate-900">{profile.name}</h3>
              <p className="text-sm text-slate-500 font-mono flex items-center justify-center md:justify-start gap-1.5">
                <Key size={14} className="text-slate-400" /> ID: {profile.citizen_id}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-400 font-medium uppercase tracking-wider">MahaSetu Linkage</p>
            <p className="text-lg font-bold text-green-600">Active</p>
          </div>
        </div>

        {/* Profile Update Console (Consent-Gated Propagation) */}
        <div className="border border-slate-200 rounded-lg p-6 bg-white shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-3 gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Edit2 size={16} className="text-blue-900" /> Attribute Update Console
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Submit updates to the Core Identity registry. The Service Dependency Engine governs where changes propagate.
              </p>
            </div>
            
            {/* Tabs selector */}
            <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200">
              {(['name', 'address', 'income'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => {
                    setActiveTab(tab);
                    setUpdateError(null);
                    setQueueNotice(null);
                  }}
                  className={`px-3 py-1 text-xs font-bold uppercase rounded-md transition-all ${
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
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs rounded-md p-3 flex items-center gap-2">
              <CheckCircle2 size={16} className="text-emerald-600" />
              <span>{queueNotice}</span>
            </div>
          )}

          {updateError && (
            <div className="bg-red-50 border-l-4 border-red-500 p-3 rounded text-red-800 text-xs flex items-center gap-2">
              <AlertTriangle size={16} />
              <span>{updateError}</span>
            </div>
          )}

          {/* Active Tab Form */}
          {activeTab === 'name' && (
            <form onSubmit={handleUpdateName} className="space-y-4">
              <div className="flex gap-4">
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="flex-1 px-3 py-1.5 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                  placeholder="Enter new full name"
                  disabled={updateLoading}
                />
                <button
                  type="submit"
                  disabled={updateLoading || !newName.trim()}
                  className="bg-blue-900 hover:bg-blue-800 text-white font-semibold text-xs px-4 py-2 rounded-md transition-colors disabled:opacity-50"
                >
                  {updateLoading ? 'Submitting...' : 'Submit Update'}
                </button>
              </div>
            </form>
          )}

          {activeTab === 'address' && (
            <form onSubmit={handleUpdateAddress} className="space-y-4">
              <div className="flex gap-4">
                <input
                  type="text"
                  required
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  className="flex-1 px-3 py-1.5 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                  placeholder="Enter new residential address"
                  disabled={updateLoading}
                />
                <button
                  type="submit"
                  disabled={updateLoading || !newAddress.trim()}
                  className="bg-blue-900 hover:bg-blue-800 text-white font-semibold text-xs px-4 py-2 rounded-md transition-colors disabled:opacity-50"
                >
                  {updateLoading ? 'Submitting...' : 'Submit Update'}
                </button>
              </div>
            </form>
          )}

          {activeTab === 'income' && (
            <form onSubmit={handleUpdateIncome} className="space-y-4">
              <div className="flex gap-4">
                <input
                  type="text"
                  required
                  value={newIncome}
                  onChange={(e) => setNewIncome(e.target.value)}
                  className="flex-1 px-3 py-1.5 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                  placeholder="Enter new annual income (e.g. 550000)"
                  disabled={updateLoading}
                />
                <button
                  type="submit"
                  disabled={updateLoading || !newIncome.trim()}
                  className="bg-blue-900 hover:bg-blue-800 text-white font-semibold text-xs px-4 py-2 rounded-md transition-colors disabled:opacity-50"
                >
                  {updateLoading ? 'Submitting...' : 'Submit Update'}
                </button>
              </div>
            </form>
          )}

          {/* Dependency preview and suggestions console */}
          <div className="bg-slate-50 border border-slate-150 p-4 rounded-lg space-y-3">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Service Dependency Engine Preview</span>
              
              {/* Notified services preview */}
              <div className="mt-1">
                <p className="text-xs font-semibold text-slate-700">
                  This change will notify (via dependency filtering):
                </p>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {dependencies[activeTab] && dependencies[activeTab].length > 0 ? (
                    dependencies[activeTab].map((d: any) => (
                      <span key={d.id} className="bg-blue-50 text-blue-900 border border-blue-150 text-[10px] font-bold px-2 py-0.5 rounded">
                        {d.service_name} ({d.department_code})
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-450 italic">No dependent services linked to this attribute.</span>
                  )}
                </div>
              </div>
            </div>

            {/* Workflow Suggestions */}
            {suggestions[activeTab] && suggestions[activeTab].length > 0 && (
              <div className="border-t border-slate-200/60 pt-2.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">💡 Suggested Composite Workflows</span>
                <div className="space-y-1.5 mt-1">
                  {suggestions[activeTab].map((wf: any) => (
                    <div key={wf.name} className="flex items-center justify-between bg-white border border-slate-100 p-2 rounded text-xs animate-fade-in">
                      <div>
                        <p className="font-bold text-slate-800">{wf.name}</p>
                        <p className="text-[10px] text-slate-400">{wf.description}</p>
                      </div>
                      <Link to="/workflows" className="text-blue-900 hover:underline font-semibold text-[10px] whitespace-nowrap ml-4">
                        Start Workflow →
                      </Link>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sync Dashboard (Rendered when trigger > 0) */}
        <SyncDashboard 
          citizenId={profile.citizen_id} 
          activeTrigger={activeTrigger} 
          onComplete={handleSyncComplete} 
        />

        {/* Fields list */}
        <div className="space-y-4">
          <h3 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-2">Verified Attributes</h3>
          <div className="grid grid-cols-1 gap-4">
            {[
              { label: 'Full Name', key: 'name', value: profile.name, icon: Building },
              { label: 'Date of Birth', key: 'dob', value: new Date(profile.dob).toLocaleDateString(), icon: Calendar },
              { label: 'Mobile Number', key: 'mobile', value: profile.mobile, icon: Phone },
              { label: 'Email Address', key: 'email', value: profile.email, icon: Mail },
              { label: 'Registered Address', key: 'address', value: profile.address, icon: MapPin },
              { label: 'Annual Income', key: 'income', value: profile.income || 'Not Specified', icon: Database },
            ].map((field) => {
              const fieldStatus = getFieldStatus(field.key);
              const fieldData = profile.verified_fields[field.key];
              return (
                <div 
                  key={field.key} 
                  className={`border rounded-lg p-5 bg-white shadow-sm flex flex-col md:flex-row justify-between md:items-center gap-4 border-slate-200`}
                >
                  <div className="space-y-1.5 flex-1">
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{field.label}</span>
                    <div className="flex items-center space-x-2">
                      <p className="text-base font-bold text-slate-800 leading-snug">{field.value}</p>
                      {getStatusIcon(field.key)}
                    </div>
                    {/* Verifying agencies */}
                    {fieldData && fieldData.verifications.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-1 pt-1">
                        <span className="text-[10px] text-slate-400 mr-1 self-center">Verified by:</span>
                        {fieldData.verifications.map((v) => (
                          <span 
                            key={v.department_code} 
                            className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                              v.verified ? 'bg-green-50 text-green-700 border border-green-150' : 'bg-amber-50 text-amber-700 border border-amber-150'
                            }`}
                          >
                            {v.department_name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex-shrink-0 self-start md:self-center">
                    <span className={`text-xs px-2.5 py-1 rounded-full font-bold uppercase tracking-wider ${fieldStatus.color}`}>
                      {fieldStatus.text}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Connected Registries Section */}
        <div className="space-y-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Connected Registries & Databases</h3>
            <p className="text-sm text-slate-500">Live linkage status of your profile attributes with regional databases.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {profile.department_verifications.map((dept) => (
              <div 
                key={dept.code} 
                className="border border-slate-200 rounded-lg p-5 bg-white shadow-sm flex items-center justify-between"
              >
                <div className="flex items-center space-x-3">
                  <div className={`p-2 rounded-lg ${dept.linked ? 'bg-blue-50 text-blue-900 border border-blue-100' : 'bg-slate-50 text-slate-400 border border-slate-100'}`}>
                    <Database size={18} />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-800 text-sm">{dept.name}</h4>
                    <p className="text-xs text-slate-400 font-mono">{dept.code}</p>
                  </div>
                </div>
                <div>
                  {dept.linked ? (
                    <span className="bg-green-100 text-green-800 text-xs px-2.5 py-1 rounded-full font-bold uppercase tracking-wider">
                      Linked
                    </span>
                  ) : (
                    <span className="bg-slate-100 text-slate-400 text-xs px-2.5 py-1 rounded-full font-bold uppercase tracking-wider">
                      Not Linked
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Citizen Audit Log Timeline */}
        <div id="audit-log" className="border border-slate-200 rounded-xl bg-white shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Audit Log</p>
              <h3 className="mt-1 text-xl font-bold text-slate-900">Your Activity Timeline</h3>
            </div>
            <span className="rounded-full bg-blue-50 text-blue-700 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide">
              Personal history
            </span>
          </div>

          {auditLoading ? (
            <p className="text-sm text-slate-500 py-2">Loading your audit history...</p>
          ) : auditEntries.length === 0 ? (
            <p className="text-sm text-slate-500 py-2">No personal activity recorded yet.</p>
          ) : (
            <div className="space-y-4">
              {auditEntries.map((entry) => (
                <div key={entry.id} className="relative pl-6 before:absolute before:left-2 before:top-0 before:bottom-0 before:w-px before:bg-blue-200 last:before:hidden">
                  <div className="absolute left-0 top-2 h-4 w-4 rounded-full border-2 border-white bg-blue-900" />
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{entry.message}</p>
                        <p className="text-[11px] text-slate-500 mt-1">
                          {entry.actor} • {entry.entity_type} • {entry.entity_id}
                        </p>
                      </div>
                      <span className="text-[10px] text-slate-500 bg-white border border-slate-200 rounded-full px-2 py-1">
                        {new Date(entry.timestamp).toLocaleString()}
                      </span>
                    </div>

                    {Object.keys(entry.details || {}).length > 0 && (
                      <pre className="mt-3 overflow-x-auto rounded-md bg-slate-900 text-slate-100 p-3 text-[11px] whitespace-pre-wrap">
                        {JSON.stringify(entry.details, null, 2)}
                      </pre>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
