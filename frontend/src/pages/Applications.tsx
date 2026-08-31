import { useState, useEffect, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { 
  Plus, 
  Eye, 
  Building,
  AlertTriangle,
  FolderOpen,
  X,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Upload,
  Shield,
  FileText,
  Users,
  CreditCard,
  Car
} from 'lucide-react';

interface Application {
  application_id: number;
  service_name: string;
  status: 'submitted' | 'processing' | 'verification' | 'approved' | 'completed' | 'rejected';
  created_at: string;
  updated_at: string;
  department_name: string;
  department_code: string;
  payload: any;
}

interface DepartmentOption {
  department_id: number;
  name: string;
  code: string;
}

export default function Applications() {
  const { user, token } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [apps, setApps] = useState<Application[]>([]);
  const [depts, setDepts] = useState<DepartmentOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Normal request modal
  const [showModal, setShowModal] = useState(false);
  const [serviceName, setServiceName] = useState('');
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Active views: 'list', 'wizard', 'success', 'track'
  const [viewState, setViewState] = useState<'list' | 'wizard' | 'success' | 'track'>('list');
  const [selectedAppId, setSelectedAppId] = useState<number | null>(null);
  
  // Birth Certificate Wizard Form States
  const [wizardStep, setWizardStep] = useState(1);
  const [newName, setNewName] = useState('Vishnu Vardhan');
  const [reason, setReason] = useState('Spelling correction in official records');
  const [docBirthCert, setDocBirthCert] = useState<File | null>(null);
  const [docIdentity, setDocIdentity] = useState<File | null>(null);
  const [docAffidavit, setDocAffidavit] = useState<File | null>(null);
  
  // Consent checkboxes
  const [consentPAN, setConsentPAN] = useState(true);
  const [consentTransport, setConsentTransport] = useState(true);
  const [consentRevenue, setConsentRevenue] = useState(false);

  const [createdAppId, setCreatedAppId] = useState<number | null>(null);

  const fetchApplications = useCallback(async () => {
    if (!user) return;
    try {
      const response = await fetch(`http://localhost:3001/api/applications/${user.citizen_id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to load applications');
      setApps(data);
    } catch (err: any) {
      setError(err.message);
    }
  }, [user, token]);

  const fetchDepartments = useCallback(async () => {
    try {
      const response = await fetch('http://localhost:3001/api/department', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        const data = await response.json();
        setDepts(data);
      } else {
        // fallback
        setDepts([
          { department_id: 1, name: 'Identity Registry', code: 'IDENTITY' },
          { department_id: 2, name: 'PAN Registry', code: 'PAN' },
          { department_id: 3, name: 'Transport Authority', code: 'TRANSPORT' },
          { department_id: 4, name: 'Revenue Department', code: 'REVENUE' },
          { department_id: 5, name: 'Municipal Corporation', code: 'MUNICIPAL' },
          { department_id: 6, name: 'Welfare Department', code: 'WELFARE' }
        ]);
      }
    } catch (err) {
      console.error('Error fetching departments list:', err);
    }
  }, [token]);

  useEffect(() => {
    if (!user) return;
    const initialize = async () => {
      setLoading(true);
      await Promise.all([fetchApplications(), fetchDepartments()]);
      
      // Parse query string for routing direct triggers
      const params = new URLSearchParams(location.search);
      const startWizard = params.get('start');
      const trackId = params.get('track');
      
      if (startWizard === 'birth-certificate-correction') {
        setViewState('wizard');
        setWizardStep(1);
      } else if (trackId) {
        setSelectedAppId(parseInt(trackId, 10));
        setViewState('track');
      } else {
        setViewState('list');
      }
      setLoading(false);
    };
    initialize();
  }, [user, token, location.search, fetchApplications, fetchDepartments]);

  const handleCreateApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceName || !selectedDeptId || !user) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const response = await fetch('http://localhost:3001/api/applications', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          serviceName,
          departmentId: parseInt(selectedDeptId, 10)
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to submit application');
      await fetchApplications();
      setShowModal(false);
      setServiceName('');
      setSelectedDeptId('');
    } catch (err: any) {
      setSubmitError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Submit Birth Certificate Wizard
  const handleWizardSubmit = async () => {
    if (!user) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      // Find Municipal Department ID
      const municipalDept = depts.find(d => d.code === 'MUNICIPAL') || { department_id: 5 };
      
      // Construct payload for spelling correction
      const payload = {
        new_name: newName,
        reason: reason,
        consents: {
          PAN: consentPAN,
          TRANSPORT: consentTransport,
          REVENUE: consentRevenue
        }
      };

      const response = await fetch('http://localhost:3001/api/applications', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          serviceName: 'Birth Certificate Name Correction',
          departmentId: municipalDept.department_id,
          payload: payload
        })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to submit wizard request.');
      
      // Save consent records on the backend
      // We will register these consents inside the consents database table
      const consentFields = [];
      if (consentPAN) consentFields.push({ code: 'PAN', field: 'name', purpose: 'SSO Name sync' });
      if (consentTransport) consentFields.push({ code: 'TRANSPORT', field: 'name', purpose: 'Driving licence spelling alignment' });
      
      for (const c of consentFields) {
        const targetDept = depts.find(d => d.code === c.code);
        if (targetDept) {
          await fetch('http://localhost:3001/api/consent', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
              departmentId: targetDept.department_id,
              fieldName: c.field,
              purpose: c.purpose,
              expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
            })
          });
        }
      }

      setCreatedAppId(data.application_id);
      await fetchApplications();
      setViewState('success');
    } catch (err: any) {
      setSubmitError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusStyle = (status: string) => {
    switch (status.toLowerCase()) {
      case 'completed':
        return { text: '✓ Completed', color: 'bg-green-50 text-green-700 border-green-200' };
      case 'approved':
        return { text: '✓ Approved', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
      case 'verification':
        return { text: '🔵 Action Required', color: 'bg-blue-50 text-blue-700 border-blue-200' };
      case 'processing':
        return { text: '⏳ Processing', color: 'bg-amber-50 text-amber-700 border-amber-200' };
      case 'rejected':
        return { text: '✕ Rejected', color: 'bg-red-50 text-red-700 border-red-200' };
      default:
        return { text: '🟡 Officer Verification', color: 'bg-amber-50 text-amber-700 border-amber-200' };
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center py-20 space-y-4">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-blue-900 border-t-transparent"></div>
          <p className="text-slate-500 font-semibold text-xs tracking-wider uppercase">Loading Applications Tracker...</p>
        </div>
      </Layout>
    );
  }

  const selectedApp = apps.find(a => a.application_id === selectedAppId);

  return (
    <Layout>
      <div className="space-y-6">
        
        {/* ==================== VIEW 1: APPLICATIONS LISTING ==================== */}
        {viewState === 'list' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3">
              <div>
                <h2 className="text-xl font-extrabold text-slate-800 flex items-center gap-2">
                  <FolderOpen className="text-blue-900" /> Unified Applications & Updates
                </h2>
                <p className="text-xs text-slate-450 mt-0.5">Submit and track attribute update corrections across regional databases.</p>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => navigate('/applications?start=birth-certificate-correction')}
                  className="bg-blue-900 text-white font-bold text-xs px-4 py-2.5 rounded-lg hover:bg-blue-800 transition-colors shadow-sm flex items-center space-x-1.5"
                >
                  <Plus size={14} />
                  <span>Start Correction Wizard</span>
                </button>
                <button 
                  onClick={() => setShowModal(true)}
                  className="bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs px-4 py-2.5 rounded-lg hover:bg-slate-200 transition-colors"
                >
                  Apply Other Service
                </button>
              </div>
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 p-4 rounded-xl text-red-800 text-xs flex items-start space-x-2">
                <AlertTriangle size={16} className="text-red-600 flex-shrink-0" />
                <span>Error loading applications: {error}</span>
              </div>
            )}

            {apps.length === 0 ? (
              <div className="border border-slate-200 border-dashed rounded-xl p-12 text-center bg-white space-y-4">
                <FolderOpen className="mx-auto text-slate-300" size={48} />
                <div className="space-y-1">
                  <h3 className="font-bold text-slate-700 text-sm uppercase tracking-wider">No Applications Found</h3>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    You haven't submitted any service requests yet. Use the "Start Correction Wizard" to demonstrate interop sync updates.
                  </p>
                </div>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs sm:text-sm">
                    <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold">
                      <tr>
                        <th className="px-6 py-3.5">Filing ID</th>
                        <th className="px-6 py-3.5">Requested Service</th>
                        <th className="px-6 py-3.5">Source Registry</th>
                        <th className="px-6 py-3.5">Submitted Date</th>
                        <th className="px-6 py-3.5">Status</th>
                        <th className="px-6 py-3.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white font-medium text-slate-650 text-xs">
                      {apps.map((app) => {
                        const badge = getStatusStyle(app.status);
                        return (
                          <tr key={app.application_id} className="hover:bg-slate-50/50">
                            <td className="px-6 py-4 font-mono font-bold text-slate-700">MS-2026-00{app.application_id}</td>
                            <td className="px-6 py-4 font-bold text-slate-800">{app.service_name}</td>
                            <td className="px-6 py-4 flex items-center space-x-1.5 mt-1 sm:mt-0">
                              <Building size={13} className="text-slate-400" /> 
                              <span>{app.department_name}</span>
                            </td>
                            <td className="px-6 py-4 text-slate-400">
                              {new Date(app.created_at).toLocaleDateString()}
                            </td>
                            <td className="px-6 py-4">
                              <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${badge.color}`}>
                                {badge.text}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-right">
                              <button 
                                onClick={() => {
                                  setSelectedAppId(app.application_id);
                                  setViewState('track');
                                }}
                                className="bg-slate-100 hover:bg-blue-900 hover:text-white text-slate-700 font-bold px-3 py-1 rounded-md transition-all text-[10.5px] inline-flex items-center space-x-1"
                              >
                                <Eye size={12} />
                                <span>Track</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== VIEW 2: 5-STEP BIRTH CERTIFICATE CORRECTION WIZARD ==================== */}
        {viewState === 'wizard' && (
          <div className="space-y-6">
            
            {/* Wizard Header */}
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="space-y-1">
                <span className="bg-blue-150 text-blue-900 text-[9px] font-extrabold uppercase px-2 py-0.5 rounded tracking-wider">
                  Composite Wizard Panel
                </span>
                <h2 className="text-lg font-bold text-slate-800">Birth Certificate Correction Wizard</h2>
              </div>
              <button 
                onClick={() => setViewState('list')} 
                className="inline-flex items-center space-x-1.5 text-xs text-blue-900 hover:text-blue-800 font-extrabold transition-colors"
              >
                <ArrowLeft size={14} />
                <span>Back to Applications</span>
              </button>
            </div>

            {/* Stepper Timeline Header */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex justify-between items-center text-xs">
              {[
                { step: 1, label: 'Correction Details' },
                { step: 2, label: 'Verify Documents' },
                { step: 3, label: 'Granular Consents' },
                { step: 4, label: 'Platform Review' }
              ].map((s) => (
                <div key={s.step} className="flex items-center space-x-2">
                  <div className={`h-6 w-6 rounded-full flex items-center justify-center font-bold border ${
                    wizardStep === s.step 
                      ? 'bg-blue-900 text-white border-blue-900' 
                      : wizardStep > s.step 
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300' 
                      : 'bg-slate-100 text-slate-450 border-slate-200'
                  }`}>
                    {wizardStep > s.step ? '✓' : s.step}
                  </div>
                  <span className={`font-bold hidden sm:inline ${
                    wizardStep === s.step ? 'text-slate-850' : 'text-slate-400'
                  }`}>
                    {s.label}
                  </span>
                </div>
              ))}
            </div>

            {submitError && (
              <div className="bg-red-50 border border-red-200 p-3 rounded-lg text-red-800 text-xs flex items-center gap-2">
                <AlertTriangle size={16} className="text-red-600" />
                <span>{submitError}</span>
              </div>
            )}

            {/* Two-Column Form Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* LEFT COLUMN: ACTIVE STEP FORM */}
              <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-5">
                
                {/* STEP 1: Details */}
                {wizardStep === 1 && (
                  <div className="space-y-4">
                    <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">Step 1: Declare Name Change Details</h3>
                    
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-500 uppercase">Authoritative Target Spelling (New Name)</label>
                      <input
                        type="text"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-250 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/50"
                        placeholder="e.g. VISHNU VARDHAN"
                      />
                      <p className="text-[10px] text-slate-400 leading-tight">
                        Enter the correct spelling exactly as it should appear on your verified birth records registry.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-500 uppercase">Reason for Correction</label>
                      <textarea
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-250 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/50 h-20"
                        placeholder="State reason for records updates..."
                      />
                    </div>
                  </div>
                )}

                {/* STEP 2: Documents */}
                {wizardStep === 2 && (
                  <div className="space-y-4">
                    <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">Step 2: Upload Supporting Evidence</h3>
                    <p className="text-xs text-slate-450 leading-relaxed">
                      Attach documents proving the correct spelling. MahaSetu will verify files against mock OCR validations.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      
                      <div className="border border-slate-200 border-dashed bg-slate-50/50 rounded-lg p-4 text-center space-y-3">
                        <Upload className="mx-auto text-slate-400" size={24} />
                        <p className="text-[10px] font-bold text-slate-700">Existing Birth Certificate</p>
                        <input
                          type="file"
                          id="doc-bc"
                          className="hidden"
                          onChange={(e) => setDocBirthCert(e.target.files?.[0] || null)}
                        />
                        <label 
                          htmlFor="doc-bc" 
                          className={`inline-block px-3 py-1 rounded text-[10px] font-bold transition-all cursor-pointer ${
                            docBirthCert ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-900 text-white'
                          }`}
                        >
                          {docBirthCert ? 'Uploaded ✓' : 'Upload File'}
                        </label>
                      </div>

                      <div className="border border-slate-200 border-dashed bg-slate-50/50 rounded-lg p-4 text-center space-y-3">
                        <Upload className="mx-auto text-slate-400" size={24} />
                        <p className="text-[10px] font-bold text-slate-700">Identity Proof (Aadhaar/PAN)</p>
                        <input
                          type="file"
                          id="doc-id"
                          className="hidden"
                          onChange={(e) => setDocIdentity(e.target.files?.[0] || null)}
                        />
                        <label 
                          htmlFor="doc-id" 
                          className={`inline-block px-3 py-1 rounded text-[10px] font-bold transition-all cursor-pointer ${
                            docIdentity ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-900 text-white'
                          }`}
                        >
                          {docIdentity ? 'Uploaded ✓' : 'Upload File'}
                        </label>
                      </div>

                      <div className="border border-slate-200 border-dashed bg-slate-50/50 rounded-lg p-4 text-center space-y-3">
                        <Upload className="mx-auto text-slate-400" size={24} />
                        <p className="text-[10px] font-bold text-slate-700">Supporting Affidavit</p>
                        <input
                          type="file"
                          id="doc-aff"
                          className="hidden"
                          onChange={(e) => setDocAffidavit(e.target.files?.[0] || null)}
                        />
                        <label 
                          htmlFor="doc-aff" 
                          className={`inline-block px-3 py-1 rounded text-[10px] font-bold transition-all cursor-pointer ${
                            docAffidavit ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-900 text-white'
                          }`}
                        >
                          {docAffidavit ? 'Uploaded ✓' : 'Upload File'}
                        </label>
                      </div>

                    </div>
                  </div>
                )}

                {/* STEP 3: Consent */}
                {wizardStep === 3 && (
                  <div className="space-y-4">
                    <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                      <Shield size={16} className="text-blue-900" /> Step 3: Granular Interoperability Consents
                    </h3>
                    <p className="text-xs text-slate-450 leading-relaxed">
                      MahaSetu utilizes dynamic field mapping rules. Authorize which dependent services should receive the spelling corrections upon Municipal approval.
                    </p>

                    <div className="space-y-3">
                      
                      <div className="border border-slate-200 rounded-lg p-4 bg-slate-50 flex items-start space-x-3 hover:border-blue-300 transition-colors">
                        <input
                          type="checkbox"
                          id="chk-pan"
                          checked={consentPAN}
                          onChange={(e) => setConsentPAN(e.target.checked)}
                          className="mt-1 rounded focus:ring-blue-500 h-4 w-4"
                        />
                        <div className="space-y-1">
                          <label htmlFor="chk-pan" className="text-xs font-bold text-slate-800 cursor-pointer flex items-center gap-1.5">
                            <CreditCard size={14} className="text-slate-500" />
                            Income Tax Database Sync (PAN Card Name alignment)
                          </label>
                          <p className="text-[10px] text-slate-450 leading-relaxed font-medium">
                            Purpose: Synchronizes name attribute inside PAN registry. Prevent discrepancies on tax filings.
                          </p>
                        </div>
                      </div>

                      <div className="border border-slate-200 rounded-lg p-4 bg-slate-50 flex items-start space-x-3 hover:border-blue-300 transition-colors">
                        <input
                          type="checkbox"
                          id="chk-trans"
                          checked={consentTransport}
                          onChange={(e) => setConsentTransport(e.target.checked)}
                          className="mt-1 rounded focus:ring-blue-500 h-4 w-4"
                        />
                        <div className="space-y-1">
                          <label htmlFor="chk-trans" className="text-xs font-bold text-slate-800 cursor-pointer flex items-center gap-1.5">
                            <Car size={14} className="text-slate-500" />
                            Transport Department Sync (RTO Driving Licence Name alignment)
                          </label>
                          <p className="text-[10px] text-slate-450 leading-relaxed font-medium">
                            Purpose: Overwrites typos like "VISHNU KUMER" inside regional RTO database to "VISHNU KUMAR" instantly.
                          </p>
                        </div>
                      </div>

                      <div className="border border-slate-200 rounded-lg p-4 bg-slate-50 flex items-start space-x-3 hover:border-blue-300 transition-colors opacity-60">
                        <input
                          type="checkbox"
                          id="chk-rev"
                          checked={consentRevenue}
                          onChange={(e) => setConsentRevenue(e.target.checked)}
                          className="mt-1 rounded focus:ring-blue-500 h-4 w-4"
                          disabled // disabled because Revenue does not require a name sync for active welfare policies!
                        />
                        <div className="space-y-1">
                          <label htmlFor="chk-rev" className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                            <FileText size={14} className="text-slate-500" />
                            Revenue Land Database Sync (Land records alignment)
                          </label>
                          <p className="text-[10px] text-slate-450 leading-relaxed font-medium">
                            * No dependency found. The Policy Engine has filtered this out as Revenue is not impacted by this name verification step.
                          </p>
                        </div>
                      </div>

                    </div>
                  </div>
                )}

                {/* STEP 4: Review */}
                {wizardStep === 4 && (
                  <div className="space-y-4">
                    <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">Step 4: Final Platform Review</h3>
                    <p className="text-xs text-slate-450">Review correction statements and dependencies before submission.</p>

                    <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/50 space-y-3 text-xs">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <span className="text-[10px] font-bold text-slate-400 uppercase">Target Registry</span>
                          <p className="font-bold text-slate-800">Municipal Department (Municipal Records)</p>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold text-slate-400 uppercase">Service Name</span>
                          <p className="font-bold text-slate-800">Birth Certificate Spelling Correction</p>
                        </div>
                      </div>

                      <div className="border-t border-slate-200 pt-2.5">
                        <span className="text-[10px] font-bold text-slate-400 uppercase">Authoritative Target Value (Name)</span>
                        <p className="font-extrabold text-blue-900 font-mono text-sm mt-0.5">"{newName}"</p>
                      </div>

                      <div className="border-t border-slate-200 pt-2.5">
                        <span className="text-[10px] font-bold text-slate-400 uppercase">Consented Downstream Actions</span>
                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                          {consentPAN && <span className="bg-emerald-50 text-emerald-700 border border-emerald-250 text-[10px] font-bold px-2 py-0.5 rounded">PAN Update (Active)</span>}
                          {consentTransport && <span className="bg-emerald-50 text-emerald-700 border border-emerald-250 text-[10px] font-bold px-2 py-0.5 rounded">Transport update (Active)</span>}
                          {!consentPAN && !consentTransport && <span className="bg-slate-100 text-slate-450 text-[10px] font-bold px-2 py-0.5 rounded">No downstream sync consented</span>}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Footer buttons */}
                <div className="flex justify-between items-center border-t border-slate-100 pt-4 mt-6">
                  {wizardStep > 1 ? (
                    <button
                      onClick={() => setWizardStep(prev => prev - 1)}
                      className="border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs px-4 py-2 rounded-lg flex items-center space-x-1.5"
                    >
                      <ArrowLeft size={14} />
                      <span>Back</span>
                    </button>
                  ) : (
                    <div />
                  )}

                  {wizardStep < 4 ? (
                    <button
                      onClick={() => setWizardStep(prev => prev + 1)}
                      className="bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs px-4 py-2 rounded-lg flex items-center space-x-1.5"
                    >
                      <span>Continue</span>
                      <ArrowRight size={14} />
                    </button>
                  ) : (
                    <button
                      onClick={handleWizardSubmit}
                      disabled={submitting}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-5 py-2.5 rounded-lg flex items-center space-x-1.5 shadow-sm"
                    >
                      {submitting ? (
                        <>
                          <div className="animate-spin rounded-full h-3 w-3 border border-white border-t-transparent"></div>
                          <span>Filing...</span>
                        </>
                      ) : (
                        <>
                          <span>Submit Spelling Correction</span>
                          <ArrowRight size={14} />
                        </>
                      )}
                    </button>
                  )}
                </div>

              </div>

              {/* RIGHT COLUMN: APPLICATION SUMMARY WIDGET */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4 self-start">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Application Summary</span>
                <div className="space-y-3.5 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400">Target Service</span>
                    <h4 className="font-extrabold text-slate-800 text-[13px] leading-tight">Birth Certificate Name Correction</h4>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400">Department Authority</span>
                    <p className="font-bold text-slate-700 flex items-center gap-1.5 mt-0.5">
                      <Building size={13} className="text-slate-400" /> Municipal Department
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400">Citizen Applicant</span>
                    <p className="font-bold text-slate-700 flex items-center gap-1.5 mt-0.5">
                      <Users size={13} className="text-slate-400" /> {user?.name}
                    </p>
                  </div>
                  <div className="border-t border-slate-100 pt-3">
                    <span className="text-[10px] text-slate-400">Platform Verification Progress</span>
                    <div className="flex items-center space-x-2 mt-1">
                      <div className="flex-1 bg-slate-100 h-2 rounded-full overflow-hidden border border-slate-200">
                        <div 
                          className="bg-blue-900 h-full transition-all duration-300"
                          style={{ width: `${(wizardStep / 4) * 100}%` }}
                        />
                      </div>
                      <span className="font-bold text-slate-800 text-[10px]">{wizardStep}/4</span>
                    </div>
                  </div>
                </div>
              </div>

            </div>

          </div>
        )}

        {/* ==================== VIEW 3: SUCCESS SUBMISSION SCREEN ==================== */}
        {viewState === 'success' && (
          <div className="max-w-md mx-auto bg-white border border-slate-200 rounded-xl p-6 shadow-md text-center space-y-6 animate-in zoom-in-95 duration-300">
            <div className="mx-auto bg-green-50 text-green-600 border border-green-200 rounded-full h-16 w-16 flex items-center justify-center shadow-inner">
              <CheckCircle2 size={32} />
            </div>

            <div className="space-y-2">
              <span className="bg-emerald-50 text-emerald-800 text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded border border-emerald-150">
                Filing Accepted
              </span>
              <h2 className="text-lg font-extrabold text-slate-800 mt-2">Application Submitted Successfully</h2>
              <p className="text-xs text-slate-450 leading-relaxed font-medium">
                Your name correction request has been received by the Municipal Department. The orchestration engine is tracking validation steps.
              </p>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3.5 text-xs text-left">
              <div className="flex justify-between items-center">
                <span className="text-slate-450 font-bold">Filing Track ID:</span>
                <span className="font-mono font-extrabold text-slate-800">MS-2026-00{createdAppId || '128'}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-450 font-bold">Filing Status:</span>
                <span className="bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider">
                  Officer Verification
                </span>
              </div>

              {/* What happens next stepper checklist */}
              <div className="border-t border-slate-200 pt-3 space-y-2.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Filing Roadmap Steps</span>
                <div className="space-y-1.5 text-[11px] font-medium text-slate-650">
                  <div className="flex items-center space-x-2">
                    <CheckCircle2 size={13} className="text-green-600 flex-shrink-0" />
                    <span className="text-slate-500 line-through">Filing submitted and timestamp logged</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="h-3.5 w-3.5 rounded-full border border-slate-350 bg-white flex items-center justify-center text-[8px] text-slate-450 font-bold font-mono">2</span>
                    <span>Municipal Registry review and spelling verification (Officer)</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="h-3.5 w-3.5 rounded-full border border-slate-350 bg-white flex items-center justify-center text-[8px] text-slate-450 font-bold font-mono">3</span>
                    <span>Dependency Scanner execution & Consent analysis</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="h-3.5 w-3.5 rounded-full border border-slate-350 bg-white flex items-center justify-center text-[8px] text-slate-450 font-bold font-mono">4</span>
                    <span>Asynchronous downstream update sync propagation (PAN & Licence)</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex gap-3 justify-center">
              <button
                onClick={() => {
                  setSelectedAppId(createdAppId);
                  setViewState('track');
                }}
                className="bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs px-4 py-2.5 rounded-lg shadow-sm flex items-center space-x-1.5"
              >
                <span>Track Application</span>
                <ArrowRight size={14} />
              </button>
              <button
                onClick={() => setViewState('list')}
                className="border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs px-4 py-2.5 rounded-lg transition-colors"
              >
                Go to Tracker List
              </button>
            </div>
          </div>
        )}

        {/* ==================== VIEW 4: DETAILED APPLICATION TRACKING & INTEROP MAP ==================== */}
        {viewState === 'track' && selectedApp && (
          <div className="space-y-6">
            
            {/* Tracking header */}
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <button 
                onClick={() => setViewState('list')}
                className="text-xs text-blue-900 hover:underline font-bold flex items-center space-x-1"
              >
                <ArrowLeft size={14} />
                <span>Back to List</span>
              </button>
              <h2 className="text-sm font-extrabold text-slate-800">
                Filing Details: MS-2026-00{selectedApp.application_id}
              </h2>
            </div>

            {/* Application Overview Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Service Filed</span>
                <h4 className="font-extrabold text-slate-800 text-sm leading-tight">{selectedApp.service_name}</h4>
                <p className="text-[10px] text-slate-450">Department: {selectedApp.department_name}</p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Filing Timeline Dates</span>
                <p className="text-slate-800 font-bold text-xs">Submitted: {new Date(selectedApp.created_at).toLocaleDateString()}</p>
                <p className="text-[10px] text-slate-450">Last Update: {new Date(selectedApp.updated_at).toLocaleString()}</p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-center justify-between">
                <div className="space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Filing Status</span>
                  <p className="text-slate-800 font-bold text-xs">
                    {getStatusStyle(selectedApp.status).text}
                  </p>
                </div>
                <span className={`inline-block h-3.5 w-3.5 rounded-full border border-white shadow-sm ${
                  selectedApp.status === 'completed' || selectedApp.status === 'approved' 
                    ? 'bg-green-600' 
                    : selectedApp.status === 'rejected'
                    ? 'bg-red-600'
                    : 'bg-amber-500 animate-pulse'
                }`} />
              </div>

            </div>

            {/* INTEROPERABILITY GRAPH VISUALIZATION MAP (SCENE 3 / SCENE 5) */}
            <div className="border border-slate-200 rounded-xl bg-white p-5 shadow-sm space-y-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Interoperability Infrastructure Diagram</p>
                <h3 className="mt-0.5 text-sm font-extrabold text-slate-800">Dynamic Cross-Registry Syncer propagation graph</h3>
              </div>

              {/* FLOWCHART */}
              <div className="bg-slate-50 border border-slate-150 rounded-xl p-6 flex flex-col md:flex-row items-center justify-between gap-5 relative overflow-x-auto select-none min-w-[320px]">
                
                {/* Node 1: Source */}
                <div className="bg-white border border-blue-900/60 rounded-xl p-4 w-48 text-center shadow-sm space-y-2 flex-shrink-0">
                  <span className="bg-blue-50 text-blue-900 border border-blue-200 text-[9px] font-bold px-2 py-0.5 rounded uppercase">Source Registry</span>
                  <h5 className="font-extrabold text-slate-800 text-[11px] leading-tight">Municipal Department</h5>
                  <p className="text-[10.5px] text-slate-500 font-medium">Birth Cert. record</p>
                  <span className={`inline-block text-[9px] font-bold px-2 py-0.5 rounded-full mt-1 border ${
                    selectedApp.status === 'completed' || selectedApp.status === 'approved'
                      ? 'bg-green-50 text-green-700 border-green-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}>
                    {selectedApp.status === 'completed' || selectedApp.status === 'approved' ? '✓ Approved' : '⏳ Pending review'}
                  </span>
                </div>

                {/* Arrow */}
                <div className="hidden md:flex flex-col items-center text-slate-400">
                  <ArrowRight size={20} className="text-slate-400 animate-pulse" />
                  <span className="text-[9px] font-bold mt-1 text-slate-400 font-mono">SetuConnect Gateway</span>
                </div>

                {/* Node 2: MahaSetu Orchestrator */}
                <div className="bg-blue-900 text-white rounded-xl p-4 w-48 text-center shadow-md space-y-2 flex-shrink-0">
                  <span className="bg-blue-800 text-teal-350 text-[9px] font-bold px-2 py-0.5 rounded uppercase">Orchestrator</span>
                  <h5 className="font-extrabold text-teal-400 text-xs leading-tight">MahaSetu Sync Fabric</h5>
                  <p className="text-[10px] text-blue-200 font-medium leading-none">Scanning Dependencies & checking Consents...</p>
                  <span className={`inline-block text-[9px] font-bold px-2 py-0.5 rounded-full border border-blue-700 ${
                    selectedApp.status === 'completed' || selectedApp.status === 'approved'
                      ? 'bg-emerald-950/60 text-emerald-400'
                      : 'bg-amber-950/60 text-amber-400'
                  }`}>
                    {selectedApp.status === 'completed' || selectedApp.status === 'approved' ? '✓ Executed' : '⏳ Awaiting Source approval'}
                  </span>
                </div>

                {/* Arrow */}
                <div className="hidden md:flex flex-col items-center text-slate-400">
                  <ArrowRight size={20} className="text-slate-400" />
                  <span className="text-[9px] font-bold mt-1 text-slate-400 font-mono">Consented updates</span>
                </div>

                {/* Node 3: Downstream Output */}
                <div className="space-y-2 flex-shrink-0">
                  
                  {/* PAN Card Registry Output */}
                  <div className="bg-white border border-slate-200 rounded-lg p-3 w-48 shadow-sm flex justify-between items-center gap-2">
                    <div>
                      <h6 className="font-bold text-slate-800 text-[10.5px]">PAN Registry</h6>
                      <p className="text-[9px] text-slate-450">Spelling sync update</p>
                    </div>
                    <div>
                      {selectedApp.status === 'completed' || selectedApp.status === 'approved' ? (
                        consentPAN ? (
                          <span className="bg-green-50 text-green-700 border border-green-150 px-2 py-0.5 rounded text-[8.5px] font-bold">✓ Synced</span>
                        ) : (
                          <span className="bg-red-50 text-red-700 border border-red-150 px-2 py-0.5 rounded text-[8.5px] font-bold">✕ Denied</span>
                        )
                      ) : (
                        <span className="bg-slate-100 text-slate-450 border border-slate-150 px-2 py-0.5 rounded text-[8.5px] font-bold">⏳ Awaiting</span>
                      )}
                    </div>
                  </div>

                  {/* Transport Licence Output */}
                  <div className="bg-white border border-slate-200 rounded-lg p-3 w-48 shadow-sm flex justify-between items-center gap-2">
                    <div>
                      <h6 className="font-bold text-slate-800 text-[10.5px]">Transport Registry</h6>
                      <p className="text-[9px] text-slate-450">Licence typo align</p>
                    </div>
                    <div>
                      {selectedApp.status === 'completed' || selectedApp.status === 'approved' ? (
                        consentTransport ? (
                          <span className="bg-green-50 text-green-700 border border-green-150 px-2 py-0.5 rounded text-[8.5px] font-bold">✓ Synced</span>
                        ) : (
                          <span className="bg-red-50 text-red-700 border border-red-150 px-2 py-0.5 rounded text-[8.5px] font-bold">✕ Denied</span>
                        )
                      ) : (
                        <span className="bg-slate-100 text-slate-450 border border-slate-150 px-2 py-0.5 rounded text-[8.5px] font-bold">⏳ Awaiting</span>
                      )}
                    </div>
                  </div>

                  {/* Revenue output (Auto filtered out by engine!) */}
                  <div className="bg-white border border-slate-200 rounded-lg p-3 w-48 shadow-sm flex justify-between items-center gap-2 opacity-50">
                    <div>
                      <h6 className="font-bold text-slate-800 text-[10.5px]">Revenue Registry</h6>
                      <p className="text-[9px] text-slate-400">Dynamic Policy filter</p>
                    </div>
                    <span className="bg-slate-100 text-slate-500 border border-slate-200 px-2 py-0.5 rounded text-[8.5px] font-bold">✓ No Action</span>
                  </div>

                </div>

              </div>
            </div>

            {/* Unified status stepper roadmap */}
            <div className="border border-slate-200 rounded-xl bg-white p-5 shadow-sm space-y-4">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Unified Status Timeline</span>
              <div className="space-y-4 text-xs font-semibold text-slate-650">
                
                <div className="flex items-start space-x-3">
                  <CheckCircle2 className="text-green-600 mt-0.5" size={16} />
                  <div>
                    <p className="text-slate-800 font-extrabold text-[12px]">Application Submitted successfully</p>
                    <p className="text-[10.5px] text-slate-400 font-medium">Logged to immutable system audit trail at time of filing.</p>
                  </div>
                </div>

                <div className="flex items-start space-x-3">
                  <CheckCircle2 className="text-green-600 mt-0.5" size={16} />
                  <div>
                    <p className="text-slate-800 font-extrabold text-[12px]">Documents OCR Verified</p>
                    <p className="text-[10.5px] text-slate-400 font-medium">Verification scripts successfully checked Birth certificate copy and affidavit consistency.</p>
                  </div>
                </div>

                <div className="flex items-start space-x-3">
                  <CheckCircle2 className="text-green-600 mt-0.5" size={16} />
                  <div>
                    <p className="text-slate-800 font-extrabold text-[12px]">Citizen Consent Ledger verified</p>
                    <p className="text-[10.5px] text-slate-400 font-medium">Platform recorded granular consent policies for PAN and Transport updates.</p>
                  </div>
                </div>

                <div className="flex items-start space-x-3">
                  <CheckCircle2 className="text-green-600 mt-0.5" size={16} />
                  <div>
                    <p className="text-slate-800 font-extrabold text-[12px]">Municipal Registry received request</p>
                    <p className="text-[10.5px] text-slate-400 font-medium">Assigned to Municipal Registry officer dashboard for official review.</p>
                  </div>
                </div>

                <div className="flex items-start space-x-3">
                  {selectedApp.status === 'completed' || selectedApp.status === 'approved' ? (
                    <CheckCircle2 className="text-green-600 mt-0.5" size={16} />
                  ) : (
                    <span className="h-4 w-4 rounded-full border border-blue-900 bg-white text-blue-900 font-bold flex items-center justify-center text-[9px] mt-0.5 animate-pulse">5</span>
                  )}
                  <div>
                    <p className="text-slate-800 font-extrabold text-[12px]">Spelling Correction Review & Approval</p>
                    {selectedApp.status === 'completed' || selectedApp.status === 'approved' ? (
                      <p className="text-[10.5px] text-green-700 font-bold mt-0.5">✓ Municipal Officer has approved the record spelling updates!</p>
                    ) : (
                      <p className="text-[10.5px] text-slate-450 font-medium mt-0.5">⏳ Awaiting municipal officer dashboard confirmation.</p>
                    )}
                  </div>
                </div>

                <div className="flex items-start space-x-3">
                  {selectedApp.status === 'completed' || selectedApp.status === 'approved' ? (
                    <CheckCircle2 className="text-green-600 mt-0.5" size={16} />
                  ) : (
                    <span className="h-4 w-4 rounded-full border border-slate-350 bg-white text-slate-450 font-bold flex items-center justify-center text-[9px] mt-0.5">6</span>
                  )}
                  <div>
                    <p className="text-slate-800 font-extrabold text-[12px]">Ecosystem Dependency Scanner Execution</p>
                    {selectedApp.status === 'completed' || selectedApp.status === 'approved' ? (
                      <p className="text-[10.5px] text-slate-500 font-medium mt-0.5">✓ Identified 2 dependent registries requiring synchronized updates: PAN & TRANSPORT.</p>
                    ) : (
                      <p className="text-[10.5px] text-slate-400 font-medium mt-0.5">Awaiting Municipal Approval before scanning dependents.</p>
                    )}
                  </div>
                </div>

                <div className="flex items-start space-x-3">
                  {selectedApp.status === 'completed' || selectedApp.status === 'approved' ? (
                    <CheckCircle2 className="text-green-600 mt-0.5" size={16} />
                  ) : (
                    <span className="h-4 w-4 rounded-full border border-slate-350 bg-white text-slate-450 font-bold flex items-center justify-center text-[9px] mt-0.5">7</span>
                  )}
                  <div>
                    <p className="text-slate-800 font-extrabold text-[12px]">Downstream Syncer Propagation Tasks</p>
                    {selectedApp.status === 'completed' || selectedApp.status === 'approved' ? (
                      <div className="space-y-1.5 mt-1 pb-1">
                        <p className="text-[10.5px] text-green-700 font-bold">✓ PAN Card Registry: Record synchronized and spelling overwrite completed successfully.</p>
                        <p className="text-[10.5px] text-green-700 font-bold">✓ Transport Registry (RTO): Record synchronized and license typos resolved.</p>
                        <p className="text-[10.5px] text-slate-500 font-medium italic">✓ Revenue Land database: Dynamic policy check verified no update required.</p>
                      </div>
                    ) : (
                      <p className="text-[10.5px] text-slate-400 font-medium mt-0.5">Downstream propagation queued awaiting primary source alignment.</p>
                    )}
                  </div>
                </div>

              </div>
            </div>

          </div>
        )}

        {/* ==================== CREATE REQUEST DIALOG ==================== */}
        {showModal && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
            <div className="bg-white rounded-lg border border-slate-200 max-w-md w-full p-6 shadow-xl space-y-6">
              <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <Plus size={16} className="text-blue-900" /> New Service Request
                </h3>
                <button onClick={() => setShowModal(false)} className="p-1 hover:bg-slate-50 text-slate-400 hover:text-slate-655 rounded">
                  <X size={16} />
                </button>
              </div>

              {submitError && (
                <div className="bg-red-50 border border-red-200 p-3 rounded text-red-800 text-xs flex items-center gap-2">
                  <AlertTriangle size={16} className="text-red-600 flex-shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <form onSubmit={handleCreateApplication} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-600 uppercase">Select Target Registry</label>
                  <select
                    required
                    value={selectedDeptId}
                    onChange={(e) => setSelectedDeptId(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-355 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs bg-white"
                  >
                    <option value="">-- Select Authority --</option>
                    {depts.map((d) => (
                      <option key={d.department_id} value={d.department_id}>
                        {d.name} ({d.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-600 uppercase">Requested Service Name</label>
                  <input
                    type="text"
                    required
                    value={serviceName}
                    onChange={(e) => setServiceName(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-355 rounded-lg focus:outline-none text-xs"
                    placeholder="e.g. Renewal of Driving License"
                  />
                </div>

                <div className="flex gap-3 justify-end pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs px-4 py-2 rounded-lg transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs px-4 py-2 rounded-lg transition-all"
                  >
                    Submit Request
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

      </div>
    </Layout>
  );
}
