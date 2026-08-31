import { useState, useEffect, useCallback } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { 
  Search, 
  FileText, 
  ArrowRight, 
  AlertTriangle, 
  Building, 
  Car, 
  CreditCard, 
  FileText as DocIcon, 
  Fingerprint, 
  ShieldAlert,
  X,
  CheckCircle,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  Activity
} from 'lucide-react';

interface Application {
  application_id: number;
  service_name: string;
  department_name: string;
  department_code: string;
  status: string;
  payload?: any;
}

interface ConflictDetail {
  field: string;
  baseValue: string;
  suggestedValue: string;
  departments: Array<{
    department_code: string;
    department_name: string;
  }>;
}

interface ProfileData {
  name: string;
  dob: string;
  mobile: string;
  email: string;
  address: string;
  income: string;
}

export default function Dashboard() {
  const { token, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [searchQuery, setSearchQuery] = useState('');
  const [applications, setApplications] = useState<Application[]>([]);
  const [conflicts, setConflicts] = useState<ConflictDetail[]>([]);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);

  // Active micro-portal drawer state: null or department code
  const [activeDrawer, setActiveDrawer] = useState<string | null>(null);
  const [drawerSubmitting, setDrawerSubmitting] = useState(false);
  const [drawerSuccessMsg, setDrawerSuccessMsg] = useState<string | null>(null);
  
  // Quick form input in Aadhaar / Profile drawer
  const [tempName, setTempName] = useState('');
  const [tempAddress, setTempAddress] = useState('');

  // Track Application in Homepage state
  const [trackingAppId, setTrackingAppId] = useState<number | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const trackParam = params.get('track');
    if (trackParam) {
      setTrackingAppId(parseInt(trackParam, 10));
    }
  }, [location.search]);

  const fetchDashboardData = useCallback(async () => {
    if (!token || !user?.citizen_id) return;
    setLoading(true);
    try {
      // 1. Fetch applications
      const appsRes = await fetch(`http://localhost:3001/api/applications/${user.citizen_id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (appsRes.ok) {
        const appsData = await appsRes.json();
        setApplications(Array.isArray(appsData) ? appsData : []);
        if (Array.isArray(appsData) && appsData.length > 0) {
          setTrackingAppId(prev => prev || appsData[0].application_id);
        }
      }

      // 2. Fetch conflicts for recommendation warning
      const conflictsRes = await fetch(`http://localhost:3001/api/conflicts/${user.citizen_id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (conflictsRes.ok) {
        const conflictsData = await conflictsRes.json();
        setConflicts(conflictsData.conflicts || []);
      }

      // 3. Fetch current profile values
      const profileRes = await fetch(`http://localhost:3001/api/profile/${user.citizen_id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (profileRes.ok) {
        const profileData = await profileRes.json();
        setProfile(profileData);
        setTempName(profileData.name || '');
        setTempAddress(profileData.address || '');
      }
    } catch (err) {
      console.error('Failed to load dashboard parameters:', err);
    } finally {
      setLoading(false);
    }
  }, [token, user]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const query = searchQuery.toLowerCase();
    if (query.includes('birth') || query.includes('municipal')) {
      setActiveDrawer('MUNICIPAL');
    } else if (query.includes('licence') || query.includes('driving') || query.includes('transport')) {
      setActiveDrawer('TRANSPORT');
    } else if (query.includes('aadhaar') || query.includes('identity')) {
      setActiveDrawer('IDENTITY');
    } else if (query.includes('pan') || query.includes('tax')) {
      setActiveDrawer('PAN');
    } else {
      navigate('/services');
    }
  };

  // Handle updates directly inside drawers
  const submitIdentityCorrection = async (field: 'name' | 'address') => {
    setDrawerSubmitting(true);
    setDrawerSuccessMsg(null);
    try {
      const endpoint = field === 'name' ? 'update-name' : 'update-address';
      const bodyVal = field === 'name' ? { newName: tempName } : { newAddress: tempAddress };
      
      const response = await fetch(`http://localhost:3001/api/identity/${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(bodyVal)
      });
      
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to submit correction.');
      
      setDrawerSuccessMsg(data.message || 'Correction request filed successfully.');
      fetchDashboardData();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setDrawerSubmitting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status.toLowerCase()) {
      case 'completed': 
        return { text: '✓ Completed', color: 'bg-green-50 text-green-700 border-green-200' };
      case 'rejected': 
        return { text: '✕ Rejected', color: 'bg-red-50 text-red-700 border-red-200' };
      case 'submitted': 
        return { text: '🟡 Pending Review', color: 'bg-amber-50 text-amber-700 border-amber-200' };
      case 'processing': 
        return { text: '🔵 Processing', color: 'bg-blue-50 text-blue-700 border-blue-200' };
      default: 
        return { text: status, color: 'bg-slate-50 text-slate-700 border-slate-200' };
    }
  };

  const servicesGrid = [
    { name: 'Identity (Aadhaar)', code: 'IDENTITY', icon: Fingerprint, desc: 'Aadhaar Demographic core', bg: 'hover:border-blue-300' },
    { name: 'Municipal Corp', code: 'MUNICIPAL', icon: Building, desc: 'Birth Certs, local records', bg: 'hover:border-sky-300' },
    { name: 'Transport Dept', code: 'TRANSPORT', icon: Car, desc: 'Driving Licence, vehicle RTO', bg: 'hover:border-amber-300' },
    { name: 'PAN Registry', code: 'PAN', icon: CreditCard, desc: 'Permanent Account tax card', bg: 'hover:border-emerald-300' },
    { name: 'Revenue Land', code: 'REVENUE', icon: DocIcon, desc: 'Deeds, mutation certificates', bg: 'hover:border-purple-300' },
    { name: 'Social Welfare', code: 'WELFARE', icon: ShieldAlert, desc: 'Pensions and benefit cards', bg: 'hover:border-rose-300' }
  ];

  return (
    <Layout>
      <div className="space-y-8 max-w-5xl mx-auto relative">
        
        {/* HERO BANNER SECTION */}
        <div className="bg-gradient-to-r from-blue-900 to-indigo-950 text-white rounded-2xl p-6 sm:p-8 shadow-lg relative overflow-hidden">
          <div className="absolute right-0 bottom-0 opacity-10 flex items-center justify-center transform translate-x-12 translate-y-12">
            <Fingerprint size={320} className="text-white" />
          </div>
          <div className="relative z-10 space-y-4 max-w-xl">
            <span className="bg-blue-800/80 text-teal-350 text-[10px] font-extrabold uppercase tracking-[0.2em] px-3 py-1 rounded-full border border-blue-700">
              Government of Maharashtra
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
              One Login. Multiple Government Services.<br />
              <span className="text-teal-400">One Connected Journey.</span>
            </h2>
            <p className="text-xs text-blue-200 leading-relaxed font-medium">
              Unified digital access point. Click on any department portal below to access card credentials, review spelling discrepancies, or file updates.
            </p>
          </div>
        </div>

        {/* SEARCH BOX & SUGGESTIONS */}
        <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-5 space-y-3">
          <form onSubmit={handleSearchSubmit} className="relative w-full">
            <Search className="absolute left-4 top-3.5 text-slate-400" size={18} />
            <input
              type="text"
              placeholder="Search or enter a portal: 'Correct my birth certificate', 'Aadhaar Portal'..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-11 pr-32 py-3 border border-slate-250 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/50 font-medium"
            />
            <button
              type="submit"
              className="absolute right-2 top-2 bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs px-4 py-1.5 rounded-lg transition-colors shadow-sm"
            >
              Search
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-450 font-bold uppercase text-[9px] tracking-wider mr-1">Quick Links:</span>
            <button 
              onClick={() => setActiveDrawer('MUNICIPAL')} 
              className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1 rounded-full font-semibold transition-colors text-[10.5px]"
            >
              "Birth Certificate Portal"
            </button>
            <button 
              onClick={() => setActiveDrawer('TRANSPORT')} 
              className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1 rounded-full font-semibold transition-colors text-[10.5px]"
            >
              "Driving Licence Portal"
            </button>
            <button 
              onClick={() => setActiveDrawer('IDENTITY')} 
              className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1 rounded-full font-semibold transition-colors text-[10.5px]"
            >
              "Aadhaar Identity Portal"
            </button>
          </div>
        </div>

        {/* ACTIVE DATA CONFLICT RECOMMENDATIONS */}
        {!loading && conflicts.length > 0 && (
          <div className="border border-amber-200 bg-amber-50/40 rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex items-start space-x-3">
              <AlertTriangle className="text-amber-600 flex-shrink-0 mt-0.5" size={18} />
              <div className="space-y-1">
                <h4 className="text-xs font-bold text-amber-955 uppercase tracking-wider">Recommended Actions</h4>
                <p className="text-xs text-slate-650 leading-relaxed font-medium">
                  Spelling differences detected. Your verified Aadhaar name correction may affect <strong className="font-bold text-amber-800">{conflicts.length} connected records</strong>. Align records inside portals.
                </p>
              </div>
            </div>

            <div className="bg-white border border-amber-150 rounded-lg divide-y divide-slate-100">
              {conflicts.map((conflict, idx) => (
                <div key={idx} className="p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 uppercase">Authoritative Value: </span>
                    <strong className="font-bold font-mono text-emerald-800">"{conflict.suggestedValue}"</strong>
                    <div className="flex flex-wrap gap-1.5 mt-1.5 text-[10px]">
                      <span className="text-slate-400 font-semibold self-center">Mismatches:</span>
                      {conflict.departments.map((d, dIdx) => (
                        <span key={dIdx} className="bg-red-50 text-red-800 border border-red-100 px-1.5 py-0.5 rounded font-bold">
                          {d.department_name}
                        </span>
                      ))}
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      // Navigate to corresponding mismatch portal drawer!
                      const firstDeptCode = conflict.departments[0]?.department_code;
                      setActiveDrawer(firstDeptCode || 'IDENTITY');
                    }}
                    className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-[10px] px-3.5 py-1.5 rounded-lg transition-colors shadow-sm flex items-center space-x-1"
                  >
                    <span>Open Portal and Align</span>
                    <ArrowRight size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* UNIFIED DEPARTMENT PORTALS SECTION */}
        <div className="space-y-4">
          <div>
            <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">Unified Department Portals</h3>
            <p className="text-xs text-slate-400">Launch separate official portals to verify credentials and request dynamic synchronization.</p>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {servicesGrid.map((srv) => {
              const Icon = srv.icon;
              return (
                <div 
                  key={srv.code}
                  onClick={() => setActiveDrawer(srv.code)}
                  className={`border border-slate-200 rounded-xl p-5 bg-white shadow-sm hover:shadow-md cursor-pointer transition-all flex flex-col justify-between space-y-4 group ${srv.bg}`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="p-2.5 bg-blue-50 text-blue-900 rounded-lg group-hover:bg-blue-900 group-hover:text-white transition-colors border border-blue-105">
                        <Icon size={20} />
                      </div>
                      <span className="text-[9px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-150 flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 animate-pulse"></span>
                        SSO Linked
                      </span>
                    </div>
                    <div>
                      <h4 className="font-extrabold text-slate-800 text-sm group-hover:text-blue-900 transition-colors leading-tight">
                        {srv.name}
                      </h4>
                      <p className="text-[10.5px] text-slate-450 mt-1 leading-snug font-medium">{srv.desc}</p>
                    </div>
                  </div>
                  <div className="w-full border-t border-slate-100 pt-3 flex items-center justify-between text-[10px] font-bold text-blue-900">
                    <span>LAUNCH PORTAL</span>
                    <ExternalLink size={12} className="opacity-60 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ACTIVE SERVICE APPLICATIONS TRACKER */}
        <div className="border border-slate-200 rounded-xl bg-white shadow-sm p-5 space-y-5">
          <div className="flex justify-between items-center border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-extrabold text-slate-800 text-sm uppercase tracking-wider">Active Service Request Status</h3>
              <p className="text-[10px] text-slate-400 mt-0.5">Select any active application below to track dynamic synchronization on your homepage.</p>
            </div>
            <Link to="/applications" className="text-xs text-blue-900 hover:underline font-bold flex items-center space-x-1">
              <span>Applications Tracker</span>
              <ArrowRight size={12} />
            </Link>
          </div>

          {loading ? (
            <p className="text-xs text-slate-450 py-4 italic text-center">Loading applications...</p>
          ) : applications.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-450 space-y-2 flex flex-col items-center">
              <FileText size={24} className="text-slate-300" />
              <p>No active service requests recorded.</p>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Horizontal List Selector */}
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl bg-slate-50/30 px-4">
                {applications.slice(0, 3).map((app) => {
                  const badge = getStatusBadge(app.status);
                  const isCurrentlyTracking = trackingAppId === app.application_id;
                  return (
                    <div key={app.application_id} className="py-3.5 flex flex-col sm:flex-row justify-between sm:items-center gap-3">
                      <div className="space-y-1 text-xs">
                        <p className="font-extrabold text-slate-800">{app.service_name}</p>
                        <p className="text-[10.5px] text-slate-455 font-medium">
                          Registry: {app.department_name} • File ID: <span className="font-mono text-slate-705">MS-2026-00{app.application_id}</span>
                        </p>
                      </div>
                      <div className="flex items-center space-x-3 self-end sm:self-auto">
                        <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${badge.color}`}>
                          {badge.text}
                        </span>
                        <button 
                          onClick={() => setTrackingAppId(app.application_id)}
                          className={`font-bold text-[10px] px-3.5 py-1 rounded-md transition-colors ${
                            isCurrentlyTracking 
                              ? 'bg-blue-900 text-white shadow-sm'
                              : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                          }`}
                        >
                          {isCurrentlyTracking ? 'Tracking ✓' : 'Track on Home'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* DYNAMIC HOMEPAGE INTEROP TRACKING GRAPH & STATUS */}
              {trackingAppId && (() => {
                const trackingApp = applications.find(a => a.application_id === trackingAppId);
                if (!trackingApp) return null;
                const trackingPayload = trackingApp.payload 
                  ? (typeof trackingApp.payload === 'string' ? JSON.parse(trackingApp.payload) : trackingApp.payload)
                  : {};
                const tConsentPAN = trackingPayload.consents?.PAN ?? true;
                const tConsentTransport = trackingPayload.consents?.TRANSPORT ?? true;
                
                // Get dynamic display text for trackingApp.status
                const getStatusStyle = (status: string) => {
                  switch (status.toLowerCase()) {
                    case 'completed': 
                    case 'approved':
                      return { text: 'Approved & Syncing', color: 'text-green-700 bg-green-50 border-green-200' };
                    case 'rejected': 
                      return { text: 'Rejected', color: 'text-red-700 bg-red-50 border-red-200' };
                    case 'submitted': 
                      return { text: 'Awaiting Officer Verification', color: 'text-amber-700 bg-amber-50 border-amber-200' };
                    case 'processing': 
                    case 'verification':
                      return { text: 'Processing Sync', color: 'text-blue-700 bg-blue-50 border-blue-200' };
                    default: 
                      return { text: status, color: 'text-slate-700 bg-slate-50 border-slate-200' };
                  }
                };
                const statusStyle = getStatusStyle(trackingApp.status);

                return (
                  <div className="border border-slate-200 rounded-xl bg-slate-50/50 p-4 sm:p-5 space-y-5 animate-fade-in">
                    
                    {/* Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
                      <div>
                        <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block">Live Application Interop Tracker</span>
                        <h4 className="font-extrabold text-slate-800 text-xs sm:text-sm mt-0.5">
                          {trackingApp.service_name} (<span className="font-mono text-blue-900 text-[11px]">MS-2026-00{trackingApp.application_id}</span>)
                        </h4>
                      </div>
                      <div className="flex items-center space-x-2">
                        <span className="text-[10px] text-slate-450 font-bold">Status:</span>
                        <span className={`text-[9.5px] font-bold px-2 py-0.5 rounded border ${statusStyle.color}`}>
                          {statusStyle.text}
                        </span>
                      </div>
                    </div>

                    {/* INTEROPERABILITY GRAPH VISUALIZATION */}
                    <div className="space-y-3">
                      <div className="flex justify-between items-center">
                        <p className="text-[9.5px] font-bold uppercase tracking-wider text-slate-400">Interoperability Sync Architecture Map</p>
                        <span className="text-[9.5px] bg-blue-105 text-blue-800 px-2 py-0.5 rounded-full font-bold uppercase">Dynamic Routing Flow</span>
                      </div>

                      {/* FLOWCHART GRAPH */}
                      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row items-center justify-between gap-5 relative overflow-x-auto select-none">
                        
                        {/* Node 1: Source */}
                        <div className="bg-slate-50 border border-blue-900/60 rounded-xl p-3 w-40 text-center shadow-sm space-y-1.5 flex-shrink-0">
                          <span className="bg-blue-50 text-blue-900 border border-blue-200 text-[8.5px] font-bold px-1.5 py-0.5 rounded uppercase">Source Node</span>
                          <h5 className="font-extrabold text-slate-800 text-[10px] leading-tight">{trackingApp.department_name}</h5>
                          <span className={`inline-block text-[8.5px] font-bold px-1.5 py-0.5 rounded-full mt-1 border ${
                            trackingApp.status === 'completed' || trackingApp.status === 'approved'
                              ? 'bg-green-50 text-green-700 border-green-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}>
                            {trackingApp.status === 'completed' || trackingApp.status === 'approved' ? '✓ Approved' : '⏳ Awaiting review'}
                          </span>
                        </div>

                        {/* Arrow */}
                        <div className="hidden md:flex flex-col items-center text-slate-400">
                          <ArrowRight size={16} className="text-slate-400 animate-pulse" />
                          <span className="text-[8px] font-bold mt-0.5 text-slate-400 font-mono">SetuConnect API</span>
                        </div>

                        {/* Node 2: MahaSetu Orchestrator */}
                        <div className="bg-blue-900 text-white rounded-xl p-3 w-40 text-center shadow-md space-y-1.5 flex-shrink-0">
                          <span className="bg-blue-800 text-teal-350 text-[8.5px] font-bold px-1.5 py-0.5 rounded uppercase">MahaSetu Hub</span>
                          <h5 className="font-extrabold text-teal-400 text-[10px] leading-tight">Policy & Consent Fabric</h5>
                          <span className={`inline-block text-[8.5px] font-bold px-1.5 py-0.5 rounded-full border border-blue-700 ${
                            trackingApp.status === 'completed' || trackingApp.status === 'approved'
                              ? 'bg-emerald-950/60 text-emerald-400'
                              : 'bg-amber-950/60 text-amber-400'
                          }`}>
                            {trackingApp.status === 'completed' || trackingApp.status === 'approved' ? '✓ Executed' : '⏳ Pending Source'}
                          </span>
                        </div>

                        {/* Arrow */}
                        <div className="hidden md:flex flex-col items-center text-slate-400">
                          <ArrowRight size={16} className="text-slate-400" />
                          <span className="text-[8px] font-bold mt-0.5 text-slate-400 font-mono">Mapped Sync</span>
                        </div>

                        {/* Node 3: Downstream Output */}
                        <div className="space-y-1.5 flex-shrink-0">
                          
                          {/* PAN */}
                          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 w-44 shadow-sm flex justify-between items-center gap-1.5 text-[10px]">
                            <div className="leading-tight">
                              <h6 className="font-bold text-slate-800">PAN Card Registry</h6>
                              <p className="text-[8.5px] text-slate-400">Spelling update</p>
                            </div>
                            <div>
                              {trackingApp.status === 'completed' || trackingApp.status === 'approved' ? (
                                tConsentPAN ? (
                                  <span className="bg-green-50 text-green-700 border border-green-150 px-1.5 py-0.5 rounded text-[8px] font-bold">✓ Synced</span>
                                ) : (
                                  <span className="bg-red-50 text-red-700 border border-red-150 px-1.5 py-0.5 rounded text-[8px] font-bold">✕ Denied</span>
                                )
                              ) : (
                                <span className="bg-slate-100 text-slate-400 border border-slate-150 px-1.5 py-0.5 rounded text-[8px] font-bold">⏳ Awaiting</span>
                              )}
                            </div>
                          </div>

                          {/* Transport */}
                          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 w-44 shadow-sm flex justify-between items-center gap-1.5 text-[10px]">
                            <div className="leading-tight">
                              <h6 className="font-bold text-slate-800">Transport Registry</h6>
                              <p className="text-[8.5px] text-slate-400">Licence typo align</p>
                            </div>
                            <div>
                              {trackingApp.status === 'completed' || trackingApp.status === 'approved' ? (
                                tConsentTransport ? (
                                  <span className="bg-green-50 text-green-700 border border-green-150 px-1.5 py-0.5 rounded text-[8px] font-bold">✓ Synced</span>
                                ) : (
                                  <span className="bg-red-50 text-red-700 border border-red-150 px-1.5 py-0.5 rounded text-[8px] font-bold">✕ Denied</span>
                                )
                              ) : (
                                <span className="bg-slate-100 text-slate-400 border border-slate-150 px-1.5 py-0.5 rounded text-[8px] font-bold">⏳ Awaiting</span>
                              )}
                            </div>
                          </div>

                          {/* Revenue */}
                          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 w-44 shadow-sm flex justify-between items-center gap-1.5 text-[10px] opacity-40">
                            <div className="leading-tight">
                              <h6 className="font-bold text-slate-800">Revenue Registry</h6>
                              <p className="text-[8.5px] text-slate-400">Deed mutation</p>
                            </div>
                            <span className="bg-slate-100 text-slate-500 border border-slate-200 px-1.5 py-0.5 rounded text-[8px] font-bold">✓ No Action</span>
                          </div>

                        </div>

                      </div>
                    </div>

                    {/* Checklists Timeline */}
                    <div className="border-t border-slate-200 pt-4 space-y-3">
                      <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider block">Unified Status Stepper Roadmap</span>
                      
                      <div className="space-y-3 text-[11px] font-semibold text-slate-650">
                        <div className="flex items-start space-x-2">
                          <CheckCircle2 className="text-green-600 mt-0.5" size={14} />
                          <div>
                            <p className="text-slate-850 font-bold">Spelling correction filing received</p>
                            <p className="text-[10px] text-slate-400 font-medium">Logged to immutable system audit trail at time of filing.</p>
                          </div>
                        </div>

                        <div className="flex items-start space-x-2">
                          <CheckCircle2 className="text-green-600 mt-0.5" size={14} />
                          <div>
                            <p className="text-slate-850 font-bold">Downstream Consent configuration verified</p>
                            <p className="text-[10px] text-slate-400 font-medium">Platform recorded consent overrides: PAN ({tConsentPAN ? 'Yes' : 'No'}), Licence ({tConsentTransport ? 'Yes' : 'No'}).</p>
                          </div>
                        </div>

                        <div className="flex items-start space-x-2">
                          {trackingApp.status === 'completed' || trackingApp.status === 'approved' ? (
                            <CheckCircle2 className="text-green-600 mt-0.5" size={14} />
                          ) : (
                            <span className="h-4 w-4 rounded-full border border-blue-900 bg-white text-blue-900 font-bold flex items-center justify-center text-[9px] mt-0.5 animate-pulse">3</span>
                          )}
                          <div>
                            <p className="text-slate-850 font-bold">Source Department Review & Approval</p>
                            {trackingApp.status === 'completed' || trackingApp.status === 'approved' ? (
                              <p className="text-[10px] text-green-700 font-bold">✓ Officer has verified OCR documents and approved record spelling updates!</p>
                            ) : (
                              <p className="text-[10px] text-slate-450 font-medium">Awaiting source officer dashboard confirmation.</p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-start space-x-2">
                          {trackingApp.status === 'completed' || trackingApp.status === 'approved' ? (
                            <CheckCircle2 className="text-green-600 mt-0.5" size={14} />
                          ) : (
                            <span className="h-4 w-4 rounded-full border border-slate-350 bg-white text-slate-450 font-bold flex items-center justify-center text-[9px] mt-0.5">4</span>
                          )}
                          <div>
                            <p className="text-slate-850 font-bold">Ecosystem Dependency Synchronization</p>
                            {trackingApp.status === 'completed' || trackingApp.status === 'approved' ? (
                              <p className="text-[10px] text-slate-500 font-medium">✓ Propagated updates to: {tConsentPAN ? 'PAN Card' : ''} {tConsentTransport ? '• Driving Licence' : ''} (Revenue skipped by policy).</p>
                            ) : (
                              <p className="text-[10px] text-slate-400 font-medium">Awaiting primary record approval before syncing connected databases.</p>
                            )}
                          </div>
                        </div>

                      </div>
                    </div>

                  </div>
                );
              })()}
            </div>
          )}
        </div>

        {/* SYSTEM AUDIT LEDGER TIMELINE (MAPPED EVENT STREAM PREVIEW) */}
        <div className="border border-slate-200 bg-slate-50/50 rounded-2xl p-5 space-y-4 shadow-inner">
          <div className="flex justify-between items-center border-b border-slate-200 pb-2">
            <div>
              <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">Gateway Activity Log</h3>
              <p className="text-[10px] text-slate-400 mt-0.5">Real-time ledger verifying interop node requests and updates.</p>
            </div>
          </div>
          
          <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs font-medium space-y-3 shadow-sm">
            <div className="flex items-center space-x-2.5">
              <ShieldCheck size={16} className="text-green-600 flex-shrink-0" />
              <span className="text-slate-700">Ecosystem security: <strong className="text-emerald-700 uppercase">Secured</strong></span>
            </div>
            <div className="flex items-center space-x-2.5">
              <Activity size={16} className="text-blue-900 flex-shrink-0" />
              <span className="text-slate-700">Gateway Nodes: <strong className="text-blue-900">6 connected REST APIs online</strong></span>
            </div>
            <p className="text-[10px] text-slate-400 italic">
              * Access details under Profile activity timeline logs.
            </p>
          </div>
        </div>

        {/* ==================== INTERACTIVE DEPARTMENT PORTAL DRAWER (MODAL OVERLAY) ==================== */}
        {activeDrawer && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex justify-end z-50 animate-fade-in select-none">
            <div className="bg-white max-w-lg w-full h-full p-6 shadow-2xl overflow-y-auto space-y-6 flex flex-col justify-between border-l border-slate-200 animate-slide-in">
              
              <div className="space-y-6">
                {/* Drawer Header */}
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="space-y-0.5">
                    <span className="bg-blue-150 text-blue-900 text-[8.5px] font-bold px-2 py-0.5 rounded tracking-wider uppercase">
                      Official Department Portal
                    </span>
                    <h3 className="text-base font-extrabold text-slate-800 leading-tight">
                      {activeDrawer === 'IDENTITY' && 'Aadhaar Identity Registry'}
                      {activeDrawer === 'MUNICIPAL' && 'Municipal Records Portal'}
                      {activeDrawer === 'TRANSPORT' && 'Transport Department (RTO)'}
                      {activeDrawer === 'PAN' && 'Income Tax Department (PAN)'}
                      {activeDrawer === 'REVENUE' && 'Revenue & Land Records'}
                      {activeDrawer === 'WELFARE' && 'Social Welfare Schemes Portal'}
                    </h3>
                  </div>
                  <button 
                    onClick={() => {
                      setActiveDrawer(null);
                      setDrawerSuccessMsg(null);
                    }}
                    className="p-1 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-full"
                  >
                    <X size={18} />
                  </button>
                </div>

                {drawerSuccessMsg && (
                  <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-lg text-emerald-800 text-xs flex items-center gap-2">
                    <CheckCircle size={16} className="text-emerald-600 flex-shrink-0" />
                    <span>{drawerSuccessMsg}</span>
                  </div>
                )}

                {/* VISUAL MOCK CARD DOCK */}
                <div className="space-y-4">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Credential Document Mockup</span>

                  {/* 1. Aadhaar Card Mockup */}
                  {activeDrawer === 'IDENTITY' && profile && (
                    <div className="bg-gradient-to-r from-blue-50 to-indigo-100 border border-blue-200 rounded-xl p-4 shadow-sm space-y-3 font-medium text-xs relative overflow-hidden">
                      <div className="absolute right-2 top-2 opacity-5">
                        <Fingerprint size={120} />
                      </div>
                      <div className="flex justify-between items-start border-b border-blue-200 pb-2">
                        <span className="font-extrabold text-blue-900 uppercase text-[10px] tracking-wider">Aadhaar Card (Identity)</span>
                        <span className="bg-emerald-100 text-emerald-850 px-2 py-0.5 rounded text-[8.5px] font-bold">✓ Authoritative</span>
                      </div>
                      <div className="space-y-1.5 text-slate-700">
                        <p className="text-sm font-extrabold text-slate-900 font-mono break-all uppercase">holder: {profile.name}</p>
                        <p className="font-mono text-[10.5px]">Aadhaar No: {user?.citizen_id}</p>
                        <p className="font-mono text-[10.5px]">DOB: {new Date(profile.dob).toLocaleDateString()}</p>
                        <p className="leading-snug">Address: {profile.address}</p>
                      </div>
                    </div>
                  )}

                  {/* 2. Birth Certificate Scroll Mockup */}
                  {activeDrawer === 'MUNICIPAL' && profile && (
                    <div className="bg-gradient-to-r from-amber-50 to-orange-100 border border-amber-250 rounded-xl p-4 shadow-sm space-y-3 font-medium text-xs relative overflow-hidden">
                      <div className="flex justify-between items-start border-b border-amber-200 pb-2">
                        <span className="font-extrabold text-amber-900 uppercase text-[10px] tracking-wider">Birth Registration Records</span>
                        <span className="bg-blue-50 text-blue-800 px-2 py-0.5 rounded text-[8.5px] font-bold">Municipal Corp</span>
                      </div>
                      <div className="space-y-1.5 text-slate-700 italic">
                        <p className="text-sm font-extrabold text-slate-900 font-serif">Registered Name: {profile.name}</p>
                        <p className="font-mono text-[10.5px]">Reg No: MC-MUM-2026/0018</p>
                        <p className="font-mono text-[10.5px]">DOB: {new Date(profile.dob).toLocaleDateString()}</p>
                        <p className="leading-snug">Birthplace: Mumbai Regional Municipality</p>
                      </div>
                    </div>
                  )}

                  {/* 3. Driving Licence Card Mockup */}
                  {activeDrawer === 'TRANSPORT' && profile && (
                    <div className="bg-gradient-to-r from-yellow-50 to-amber-100 border border-amber-300 rounded-xl p-4 shadow-sm space-y-3 font-medium text-xs relative overflow-hidden">
                      <div className="flex justify-between items-start border-b border-amber-200 pb-2">
                        <span className="font-extrabold text-amber-900 uppercase text-[10px] tracking-wider">Driving Licence (RTO)</span>
                        <span className="bg-amber-100 text-amber-800 px-2 py-0.5 rounded text-[8.5px] font-bold">RTO MH-12</span>
                      </div>
                      
                      {/* Check if license name matches authoritative Aadhaar name! */}
                      {conflicts.some(c => c.field.toLowerCase() === 'name') ? (
                        <div className="bg-red-50 border border-red-200 rounded p-2 text-red-800 text-[10px] flex items-start gap-1.5">
                          <AlertTriangle size={13} className="text-red-650 flex-shrink-0 mt-0.5" />
                          <span>
                            Spelling Typo discrepancy detected! Local database holds name <strong>"VISHNU KUMER"</strong> but identity profile holds <strong>"VISHNU KUMAR"</strong>.
                          </span>
                        </div>
                      ) : (
                        <div className="bg-green-50 border border-green-200 rounded p-2 text-green-800 text-[10px] flex items-center gap-1.5">
                          <CheckCircle size={13} className="text-green-600" />
                          <span>Spelling is fully aligned with Identity Registry!</span>
                        </div>
                      )}

                      <div className="space-y-1.5 text-slate-700">
                        <p className="text-sm font-extrabold text-slate-900 font-mono">
                          Name: {conflicts.some(c => c.field.toLowerCase() === 'name') ? 'VISHNU KUMER' : profile.name}
                        </p>
                        <p className="font-mono text-[10.5px]">Licence No: MH12 2012001928</p>
                        <p className="leading-snug">Address: {profile.address}</p>
                      </div>
                    </div>
                  )}

                  {/* 4. PAN Card Mockup */}
                  {activeDrawer === 'PAN' && profile && (
                    <div className="bg-gradient-to-r from-emerald-50 to-teal-100 border border-emerald-200 rounded-xl p-4 shadow-sm space-y-3 font-medium text-xs relative overflow-hidden">
                      <div className="flex justify-between items-start border-b border-emerald-200 pb-2">
                        <span className="font-extrabold text-emerald-900 uppercase text-[10px] tracking-wider">Permanent Account Card (PAN)</span>
                        <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded text-[8.5px] font-bold">Income Tax Dept</span>
                      </div>
                      <div className="space-y-1.5 text-slate-700 font-mono">
                        <p className="text-sm font-extrabold text-slate-900 uppercase">holder: {profile.name}</p>
                        <p className="text-[10.5px]">PAN No: AXWPS0012K</p>
                        <p className="text-[10.5px]">Father's Name: KUMAR SHARMA</p>
                      </div>
                    </div>
                  )}

                  {/* 5. Revenue Land Records Mockup */}
                  {activeDrawer === 'REVENUE' && profile && (
                    <div className="bg-gradient-to-r from-purple-50 to-indigo-100 border border-purple-200 rounded-xl p-4 shadow-sm space-y-3 font-medium text-xs relative overflow-hidden">
                      <div className="flex justify-between items-start border-b border-purple-200 pb-2">
                        <span className="font-extrabold text-purple-900 uppercase text-[10px] tracking-wider">Land Mutation Deed (7/12 Utara)</span>
                        <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded text-[8.5px] font-bold">Revenue Dept</span>
                      </div>
                      <div className="space-y-1.5 text-slate-700">
                        <p className="font-bold text-slate-900">Owner deed holding: {profile.name}</p>
                        <p className="font-mono text-[10.5px]">Survey No: 284/1-A</p>
                        <p className="leading-snug">District: Pune City • Taluka: Haveli</p>
                      </div>
                    </div>
                  )}

                  {/* 6. Social Welfare Mockup */}
                  {activeDrawer === 'WELFARE' && profile && (
                    <div className="bg-gradient-to-r from-rose-50 to-red-100 border border-rose-200 rounded-xl p-4 shadow-sm space-y-3 font-medium text-xs relative overflow-hidden">
                      <div className="flex justify-between items-start border-b border-rose-200 pb-2">
                        <span className="font-extrabold text-rose-900 uppercase text-[10px] tracking-wider">Welfare Beneficiary Ledger</span>
                        <span className="bg-rose-100 text-rose-800 px-2 py-0.5 rounded text-[8.5px] font-bold">Social Justice</span>
                      </div>
                      <div className="space-y-1.5 text-slate-700">
                        <p className="font-bold text-slate-900">Beneficiary: {profile.name}</p>
                        <p className="font-mono text-[10.5px]">Scheme Code: MS-SCH-PENSION-91</p>
                        <p className="font-mono text-[10.5px]">Verified Income slab: ₹ {profile.income || '3,50,000'} / year</p>
                      </div>
                    </div>
                  )}

                </div>

                {/* PORTAL SPECIFIC ACTIONS */}
                <div className="border-t border-slate-100 pt-5 space-y-4">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Submit Portal Correction</span>

                  {/* Identity corrections inputs */}
                  {activeDrawer === 'IDENTITY' && (
                    <div className="space-y-4 text-xs font-semibold">
                      <div className="space-y-1.5">
                        <label className="text-[10px] text-slate-500 uppercase">Correct Name spelling</label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={tempName}
                            onChange={(e) => setTempName(e.target.value)}
                            className="flex-1 px-3 py-1.5 border border-slate-250 rounded-lg text-xs"
                            placeholder="Aadhaar Name Spelling"
                          />
                          <button
                            onClick={() => submitIdentityCorrection('name')}
                            disabled={drawerSubmitting || !tempName.trim()}
                            className="bg-blue-900 text-white px-3 py-1.5 rounded-lg text-[10.5px] font-bold hover:bg-blue-800 transition-colors"
                          >
                            Sync Name
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[10px] text-slate-500 uppercase">Correct Address details</label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={tempAddress}
                            onChange={(e) => setTempAddress(e.target.value)}
                            className="flex-1 px-3 py-1.5 border border-slate-250 rounded-lg text-xs"
                            placeholder="Residential Address"
                          />
                          <button
                            onClick={() => submitIdentityCorrection('address')}
                            disabled={drawerSubmitting || !tempAddress.trim()}
                            className="bg-blue-900 text-white px-3 py-1.5 rounded-lg text-[10.5px] font-bold hover:bg-blue-800 transition-colors"
                          >
                            Sync Addr
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Municipal/Birth certificate correction */}
                  {activeDrawer === 'MUNICIPAL' && (
                    <div className="space-y-3 text-xs font-semibold text-slate-700">
                      <p className="text-[11px] leading-relaxed font-medium text-slate-500">
                        Spelling corrections on birth registries must be validated via the step-by-step interop verification wizard.
                      </p>
                      <button
                        onClick={() => {
                          setActiveDrawer(null);
                          navigate('/applications?start=birth-certificate-correction');
                        }}
                        className="w-full bg-blue-900 hover:bg-blue-800 text-white font-bold py-2.5 rounded-lg text-xs transition-colors flex items-center justify-center space-x-1"
                      >
                        <span>Launch Birth Certificate Wizard</span>
                        <ArrowRight size={14} />
                      </button>
                    </div>
                  )}

                  {/* Transport / Driving licence alignments */}
                  {activeDrawer === 'TRANSPORT' && (
                    <div className="space-y-3 text-xs font-semibold">
                      <p className="text-[11px] leading-relaxed font-medium text-slate-500">
                        Align name and address variables inside the RTO Driving Licence database with your authoritative Aadhaar parameters.
                      </p>
                      <button
                        onClick={() => {
                          setActiveDrawer(null);
                          navigate('/profile');
                        }}
                        className="w-full bg-amber-600 hover:bg-amber-700 text-white font-bold py-2.5 rounded-lg text-xs transition-colors flex items-center justify-center space-x-1"
                      >
                        <span>Align licence details with Aadhaar</span>
                        <ArrowRight size={14} />
                      </button>
                    </div>
                  )}

                  {/* PAN update */}
                  {activeDrawer === 'PAN' && (
                    <div className="space-y-3 text-xs font-semibold">
                      <p className="text-[11px] leading-relaxed font-medium text-slate-500">
                        Check and synchronize the spelling on your PAN Card with your identity credentials.
                      </p>
                      <button
                        onClick={() => {
                          setActiveDrawer(null);
                          navigate('/profile');
                        }}
                        className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 rounded-lg text-xs transition-colors"
                      >
                        Verify details sync status
                      </button>
                    </div>
                  )}

                  {/* Revenue land records mutation */}
                  {activeDrawer === 'REVENUE' && (
                    <div className="space-y-3 text-xs font-semibold">
                      <p className="text-[11px] leading-relaxed font-medium text-slate-500">
                        For land record mutations (7/12 Uttara), please initiate a composite land record request inside the Services portal.
                      </p>
                      <button
                        onClick={() => {
                          setActiveDrawer(null);
                          navigate('/services');
                        }}
                        className="w-full bg-purple-600 hover:bg-purple-700 text-white font-bold py-2.5 rounded-lg text-xs transition-colors"
                      >
                        Go to Services Directory
                      </button>
                    </div>
                  )}

                  {/* Welfare benefits */}
                  {activeDrawer === 'WELFARE' && (
                    <div className="space-y-3 text-xs font-semibold">
                      <p className="text-[11px] leading-relaxed font-medium text-slate-500">
                        Initiate composite welfare eligibility checks dynamically based on income certificate updates.
                      </p>
                      <button
                        onClick={() => {
                          setActiveDrawer(null);
                          navigate('/workflows');
                        }}
                        className="w-full bg-rose-600 hover:bg-rose-700 text-white font-bold py-2.5 rounded-lg text-xs transition-colors"
                      >
                        Open Composite Workflows
                      </button>
                    </div>
                  )}

                </div>
              </div>

              {/* Drawer Footer */}
              <div className="border-t border-slate-100 pt-4 flex gap-3 text-xs font-semibold">
                <button
                  onClick={() => {
                    setActiveDrawer(null);
                    setDrawerSuccessMsg(null);
                  }}
                  className="flex-1 border border-slate-200 hover:bg-slate-50 text-slate-700 py-2 rounded-lg text-center"
                >
                  Close Portal
                </button>
              </div>

            </div>
          </div>
        )}

      </div>
    </Layout>
  );
}
