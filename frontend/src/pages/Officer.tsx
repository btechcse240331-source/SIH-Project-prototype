import { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { 
  FileText, 
  CheckCircle2, 
  Users, 
  Eye, 
  FileCheck, 
  XCircle, 
  HelpCircle, 
  Network, 
  Clock
} from 'lucide-react';

interface RequestDetail {
  application_id: number;
  citizen_id: string;
  service_name: string;
  status: string;
  payload: any;
  created_at: string;
  updated_at: string;
  citizen_name: string;
  citizen_email: string;
  citizen_mobile: string;
  citizen_dob: string;
  citizen_address: string;
  department_name: string;
  department_code: string;
}

interface AuditLog {
  id: number;
  actor: string;
  action: string;
  timestamp: string;
  message: string;
}

export default function Officer() {
  const { token, user } = useAuth();
  const location = useLocation();

  const [requests, setRequests] = useState<RequestDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Active view: parsed from location query (?view=dashboard, ?view=requests, ?view=services, ?view=audit)
  const [activeView, setActiveView] = useState('dashboard');
  
  // Single request details for the split-screen review panel
  const [selectedRequestId, setSelectedRequestId] = useState<number | null>(null);
  const [selectedRequest, setSelectedRequest] = useState<RequestDetail | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [remarks, setRemarks] = useState('Documents verified. Spelling correction matches official guidelines.');
  const [checklistOCR, setChecklistOCR] = useState(true);
  const [checklistConsent, setChecklistConsent] = useState(true);

  // Interop animation workflow states
  const [showSyncSuccess, setShowSyncSuccess] = useState(false);
  const [syncStep, setSyncStep] = useState(0);

  // Department Audit Logs
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // Parse view from URL
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const view = params.get('view') || 'dashboard';
    setActiveView(view);
    setSelectedRequestId(null);
    setSelectedRequest(null);
    setShowSyncSuccess(false);
  }, [location.search]);

  const fetchRequests = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const response = await fetch('http://localhost:3001/api/department/requests', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();
      if (response.ok) {
        setRequests(Array.isArray(data) ? data : []);
      } else {
        setError(data.error || 'Failed to load department requests');
      }
    } catch (err) {
      console.error(err);
      setError('Connection to backend failed.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  const fetchAuditLogs = useCallback(async () => {
    if (!token) return;
    try {
      // Fetch platform audit log to filter department actions
      const response = await fetch('http://localhost:3001/api/audit', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        const data = await response.json();
        setAuditLogs(Array.isArray(data) ? data.slice(0, 15) : []);
      }
    } catch (err) {
      console.error(err);
    }
  }, [token]);

  useEffect(() => {
    fetchRequests();
    fetchAuditLogs();
  }, [fetchRequests, fetchAuditLogs]);

  // Load single request detail for split-screen panel
  useEffect(() => {
    if (!selectedRequestId || !token) return;
    const fetchSingleRequest = async () => {
      setReviewLoading(true);
      try {
        const response = await fetch(`http://localhost:3001/api/department/requests/${selectedRequestId}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (response.ok) {
          setSelectedRequest(data);
          setRemarks(`Verified documents for citizen ${data.citizen_name}. spelling aligns with guidelines.`);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setReviewLoading(false);
      }
    };
    fetchSingleRequest();
  }, [selectedRequestId, token]);

  // Approve action (Scenes 2 & 3)
  const handleApprove = async () => {
    if (!selectedRequest || !token) return;
    try {
      setReviewLoading(true);
      const response = await fetch(`http://localhost:3001/api/department/requests/${selectedRequest.application_id}/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ remarks })
      });
      
      if (response.ok) {
        // Trigger interop animation steps!
        setShowSyncSuccess(true);
        setSyncStep(1);
        
        // Staggered steps simulation
        setTimeout(() => setSyncStep(2), 1200);
        setTimeout(() => setSyncStep(3), 2400);
        setTimeout(() => setSyncStep(4), 3600);
        setTimeout(() => {
          setSyncStep(5);
          fetchRequests();
          fetchAuditLogs();
        }, 4800);
      } else {
        const d = await response.json();
        alert('Approval failed: ' + d.error);
      }
    } catch (err) {
      console.error(err);
      alert('Error during approval process.');
    } finally {
      setReviewLoading(false);
    }
  };

  const handleReject = async () => {
    if (!selectedRequest || !token) return;
    if (!window.confirm('Are you sure you want to reject this request?')) return;
    try {
      setReviewLoading(true);
      const response = await fetch(`http://localhost:3001/api/department/requests/${selectedRequest.application_id}/reject`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ remarks })
      });
      if (response.ok) {
        alert('Application rejected successfully.');
        setSelectedRequestId(null);
        setSelectedRequest(null);
        fetchRequests();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setReviewLoading(false);
    }
  };

  const handleRequestInfo = async () => {
    if (!selectedRequest || !token) return;
    try {
      setReviewLoading(true);
      const response = await fetch(`http://localhost:3001/api/department/requests/${selectedRequest.application_id}/request-information`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ remarks })
      });
      if (response.ok) {
        alert('Information request submitted to citizen inbox.');
        setSelectedRequestId(null);
        setSelectedRequest(null);
        fetchRequests();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setReviewLoading(false);
    }
  };

  // Stats
  const pendingRequests = requests.filter(r => r.status === 'submitted' || r.status === 'processing');
  const completedRequests = requests.filter(r => r.status === 'approved' || r.status === 'completed');

  return (
    <Layout>
      <div className="space-y-6">
      
      {/* Page header */}
      <div className="bg-slate-800 text-white rounded-xl p-5 shadow-md flex items-center justify-between border border-slate-700 select-none">
        <div className="space-y-1">
          <span className="bg-blue-800 text-blue-200 border border-blue-700 text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider">
            Department Admin Console
          </span>
          <h2 className="text-xl font-extrabold tracking-tight">
            {user?.name.includes('Municipal') ? 'Municipal Registry' : 'Transport Registry (RTO)'} Officer Portal
          </h2>
        </div>
        <div className="text-right text-xs text-slate-450 hidden sm:block">
          <p className="font-semibold text-slate-300">Regional Gateway node</p>
          <p className="font-mono text-[10px] mt-0.5">Status: connected</p>
        </div>
      </div>

      {/* ==================== VIEW 1: DASHBOARD OVERVIEW ==================== */}
      {activeView === 'dashboard' && !selectedRequestId && (
        <div className="space-y-6">
          {error && (
            <div className="bg-red-50 border border-red-200 p-3 rounded-lg text-red-800 text-xs flex items-center gap-2">
              <XCircle size={14} className="text-red-650" />
              <span>{error}</span>
            </div>
          )}
          
          {/* Stat widgets */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            
            <div className="border border-slate-200 rounded-xl p-4 bg-white shadow-sm flex items-center justify-between">
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Pending Review</span>
                <p className="text-2xl font-extrabold text-blue-900">{pendingRequests.length}</p>
                <p className="text-[10px] text-slate-400">Filings awaiting action</p>
              </div>
              <div className="bg-blue-50 text-blue-900 border border-blue-150 p-2.5 rounded-full shadow-inner">
                <FileText size={20} />
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl p-4 bg-white shadow-sm flex items-center justify-between">
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Completed Approvals</span>
                <p className="text-2xl font-extrabold text-emerald-600">{completedRequests.length}</p>
                <p className="text-[10px] text-slate-400">Processed this cycle</p>
              </div>
              <div className="bg-green-50 text-green-700 border border-green-150 p-2.5 rounded-full shadow-inner">
                <CheckCircle2 size={20} />
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl p-4 bg-white shadow-sm flex items-center justify-between">
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Average SLA Time</span>
                <p className="text-2xl font-extrabold text-slate-700">12.5 hrs</p>
                <p className="text-[10px] text-slate-400">Target response time: 24 hrs</p>
              </div>
              <div className="bg-slate-50 text-slate-600 border border-slate-200 p-2.5 rounded-full shadow-inner">
                <Clock size={20} />
              </div>
            </div>

          </div>

          {/* Pending requests queue list */}
          <div className="border border-slate-200 rounded-xl bg-white shadow-sm p-5 space-y-4">
            <h3 className="font-extrabold text-slate-800 text-sm uppercase tracking-wider border-b border-slate-100 pb-2.5">
              Active Updates Filing Queue
            </h3>

            {loading ? (
              <p className="text-xs text-slate-450 py-4 italic text-center">Loading requests...</p>
            ) : pendingRequests.length === 0 ? (
              <p className="text-xs text-slate-450 py-4 italic text-center">No pending updates in department queue.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {pendingRequests.map((req) => (
                  <div key={req.application_id} className="py-3.5 flex flex-col sm:flex-row justify-between sm:items-center gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2">
                        <span className="font-mono font-bold text-slate-700">MS-2026-00{req.application_id}</span>
                        <span className="bg-blue-50 text-blue-800 border border-blue-150 px-1.5 py-0.5 rounded font-bold text-[8.5px] uppercase">
                          {req.service_name}
                        </span>
                      </div>
                      <p className="text-[10.5px] text-slate-500 font-medium">
                        Citizen: <strong className="text-slate-750 font-bold">{req.citizen_name}</strong> • ID: {req.citizen_id}
                      </p>
                    </div>
                    <button
                      onClick={() => setSelectedRequestId(req.application_id)}
                      className="bg-blue-900 hover:bg-blue-800 text-white font-bold px-4 py-1.5 rounded-lg shadow-sm self-end sm:self-auto flex items-center space-x-1.5 text-[10.5px] transition-colors"
                    >
                      <Eye size={12} />
                      <span>Review Details</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== VIEW 2: SPLIT-SCREEN REVIEW PANEL (SCENE 2) ==================== */}
      {selectedRequestId && selectedRequest && !showSyncSuccess && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-in fade-in">
          
          {/* LEFT PANEL: CITIZEN DATA & FILES VERIFICATION */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-5">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">Filing Payload & OCR Files</h3>
              <button 
                onClick={() => {
                  setSelectedRequestId(null);
                  setSelectedRequest(null);
                }} 
                className="text-xs text-slate-450 hover:text-slate-700 font-bold"
              >
                Close Review
              </button>
            </div>

            {reviewLoading ? (
              <div className="py-12 text-center text-xs text-slate-450">Loading request payloads...</div>
            ) : (
              <div className="space-y-4 text-xs font-medium">
                
                {/* Citizen personal metadata */}
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
                  <div className="flex items-center space-x-2 text-[10px] font-bold text-slate-450 uppercase">
                    <Users size={12} />
                    <span>Citizen Profile Credentials</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-slate-650">
                    <p>Name: <span className="font-bold text-slate-800">{selectedRequest.citizen_name}</span></p>
                    <p>Unified ID: <span className="font-bold text-slate-800">{selectedRequest.citizen_id}</span></p>
                    <p>Phone: <span className="font-mono text-slate-800">{selectedRequest.citizen_mobile}</span></p>
                    <p>Date of Birth: <span className="font-mono text-slate-800">{selectedRequest.citizen_dob}</span></p>
                  </div>
                </div>

                {/* Correction values */}
                <div className="border border-slate-200 rounded-lg p-3 space-y-2.5">
                  <span className="text-[10px] font-bold text-slate-450 uppercase tracking-wider block">Requested spelling correction</span>
                  <div className="flex items-center justify-between bg-red-50 text-red-800 border border-red-150 p-2.5 rounded">
                    <span>Original Registry Value:</span>
                    <strong className="font-extrabold font-mono text-[13px] line-through">{selectedRequest.citizen_name}</strong>
                  </div>
                  <div className="flex items-center justify-between bg-green-50 text-green-800 border border-green-150 p-2.5 rounded">
                    <span>Requested Authoritative Value:</span>
                    <strong className="font-extrabold font-mono text-[13px]">"{selectedRequest.payload?.new_name}"</strong>
                  </div>
                </div>

                {/* Uploaded Documents checklist review */}
                <div className="space-y-2">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Supporting Files Uploaded</span>
                  
                  <div className="space-y-2">
                    {[
                      { name: 'Existing birth certificate copy', check: 'OCR Check Passed', size: '1.2 MB' },
                      { name: 'Identity validation proof (Aadhaar)', check: 'Aadhaar linkage active', size: '840 KB' },
                      { name: 'Affidavit spelling confirmation statement', check: 'Manual notary stamp verified', size: '2.1 MB' }
                    ].map((doc, idx) => (
                      <div key={idx} className="border border-slate-150 rounded-lg p-3 bg-white flex justify-between items-center">
                        <div className="flex items-center space-x-2.5">
                          <div className="p-2 bg-blue-50 text-blue-900 rounded border border-blue-100">
                            <FileCheck size={14} />
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 leading-tight">{doc.name}</p>
                            <p className="text-[9px] text-green-700 font-bold mt-0.5">Status: {doc.check} • {doc.size}</p>
                          </div>
                        </div>
                        <button className="text-blue-900 font-bold hover:underline text-[10px] tracking-wider uppercase">View Doc</button>
                      </div>
                    ))}
                  </div>

                </div>

              </div>
            )}
          </div>

          {/* RIGHT PANEL: ACTIONS & CHECKLIST VERIFICATION */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-5">
            <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider border-b border-slate-100 pb-3">Approval Panel</h3>
            
            <div className="space-y-5 text-xs">
              
              {/* Consent check indicators */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
                <span className="text-[10px] font-bold text-slate-450 uppercase block mb-1">State Interoperability Policies</span>
                
                <div className="flex items-start space-x-2.5">
                  <CheckCircle2 className="text-green-600 flex-shrink-0 mt-0.5" size={15} />
                  <div>
                    <p className="font-bold text-slate-800">Citizen Consent: Granted ✓</p>
                    <p className="text-[10px] text-slate-500 font-medium">Platform verified citizen granted active permissions for downstream update sync.</p>
                  </div>
                </div>

                <div className="flex items-start space-x-2.5">
                  <CheckCircle2 className="text-green-600 flex-shrink-0 mt-0.5" size={15} />
                  <div>
                    <p className="font-bold text-slate-800">OCR validations: Approved ✓</p>
                    <p className="text-[10px] text-slate-500 font-medium">Automatic document structure and signature checks passed validation successfully.</p>
                  </div>
                </div>
              </div>

              {/* Remarks textarea */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase">Officer remarks & verification logs</label>
                <textarea
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-250 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 h-24 bg-slate-50/50"
                  placeholder="Enter remarks..."
                />
              </div>

              {/* Interactive checklist checks */}
              <div className="space-y-2 bg-slate-50/30 p-3 rounded-lg border border-slate-150">
                <span className="text-[10px] font-bold text-slate-450 uppercase block">Execution Checklist</span>
                
                <label className="flex items-center space-x-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checklistOCR}
                    onChange={(e) => setChecklistOCR(e.target.checked)}
                    className="rounded text-blue-900 focus:ring-blue-500 h-4 w-4"
                  />
                  <span className="text-xs text-slate-700">Confirm Birth certificate matches correction statement name.</span>
                </label>

                <label className="flex items-center space-x-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checklistConsent}
                    onChange={(e) => setChecklistConsent(e.target.checked)}
                    className="rounded text-blue-900 focus:ring-blue-500 h-4 w-4"
                  />
                  <span className="text-xs text-slate-700">Acknowledge that this update will trigger downstream API synchronizations.</span>
                </label>
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap gap-3 pt-3 border-t border-slate-100 justify-end">
                <button
                  onClick={handleReject}
                  className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold px-4 py-2.5 rounded-lg flex items-center space-x-1"
                >
                  <XCircle size={14} />
                  <span>Reject</span>
                </button>
                <button
                  onClick={handleRequestInfo}
                  className="bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold px-4 py-2.5 rounded-lg flex items-center space-x-1"
                >
                  <HelpCircle size={14} />
                  <span>More Info</span>
                </button>
                <button
                  onClick={handleApprove}
                  disabled={!checklistOCR || !checklistConsent}
                  className="bg-blue-900 hover:bg-blue-800 text-white font-bold px-5 py-2.5 rounded-lg shadow-sm flex items-center space-x-1.5 transition-colors disabled:opacity-50"
                >
                  <CheckCircle2 size={14} />
                  <span>Approve Update</span>
                </button>
              </div>

            </div>
          </div>

        </div>
      )}

      {/* ==================== VIEW 3: SYNC ORCHESTRATION TIMELINE ANIMATION (SCENE 3) ==================== */}
      {showSyncSuccess && selectedRequest && (
        <div className="max-w-xl mx-auto bg-slate-900 text-slate-100 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-6 animate-in zoom-in-95 duration-300">
          
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center space-x-2">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 animate-ping" />
              <span className="text-xs font-bold text-slate-200">MahaSetu Sync Fabric Orchestrator</span>
            </div>
            <span className="text-[10px] bg-blue-950 text-blue-400 font-bold border border-blue-900 px-2 py-0.5 rounded uppercase">
              Orchestrating...
            </span>
          </div>

          <div className="space-y-4">
            <h3 className="text-base font-extrabold text-white flex items-center gap-2">
              <Network className="text-teal-400 animate-spin" size={18} />
              Platform Interoperability Execution Log
            </h3>
            
            <div className="space-y-3 font-mono text-[11px] leading-relaxed text-slate-350 bg-slate-950 p-4 rounded-xl shadow-inner border border-slate-850">
              
              {syncStep >= 1 && (
                <p className="flex items-start gap-2">
                  <span className="text-emerald-400">✓</span>
                  <span>[MUNICIPAL_GATEWAY] Record MS-2026-00{selectedRequest.application_id} approved. Source registry database updated successfully.</span>
                </p>
              )}

              {syncStep >= 2 && (
                <p className="flex items-start gap-2 text-blue-300">
                  <span className="text-emerald-400">✓</span>
                  <span>[SETU_FABRIC] Triggering Dependency Scan. Identified 2 downstream systems holding mapping for canonical attribute "name".</span>
                </p>
              )}

              {syncStep >= 3 && (
                <p className="flex items-start gap-2 text-amber-200">
                  <span className="text-emerald-400">✓</span>
                  <span>[SETU_FABRIC] Checking consent matrix policies. Citizen consents found for PAN & TRANSPORT update events.</span>
                </p>
              )}

              {syncStep >= 4 && (
                <div className="space-y-1.5 border-t border-slate-800 pt-2 text-slate-400 pl-4">
                  <p className="flex items-center gap-1.5">
                    <span className="text-teal-400 animate-pulse">»</span>
                    <span>[PAN_API_GATEWAY] Dispatching sync update packet: holderName → "Vishnu Vardhan". Response: 200 OK. Mapped value updated.</span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <span className="text-teal-400 animate-pulse">»</span>
                    <span>[TRANSPORT_API_GATEWAY] Dispatching sync update packet: driverName → "Vishnu Vardhan". Response: 200 OK. Typos resolved.</span>
                  </p>
                  <p className="flex items-center gap-1.5 opacity-55">
                    <span className="text-slate-500">»</span>
                    <span>[REVENUE_API_GATEWAY] Policy Engine check: No dependency overlap found. Sync propagation bypassed.</span>
                  </p>
                </div>
              )}

              {syncStep >= 5 && (
                <div className="border-t border-slate-850 pt-2.5 text-center space-y-2">
                  <div className="inline-flex items-center justify-center bg-emerald-950 border border-emerald-900 px-3 py-1 rounded text-emerald-400 font-bold text-xs uppercase animate-pulse">
                    Orchestration Completed
                  </div>
                  <p className="text-[10px] text-slate-450">All dependent databases updated successfully under active citizen consent parameters.</p>
                </div>
              )}

            </div>
          </div>

          {syncStep >= 5 && (
            <div className="flex justify-center pt-2">
              <button
                onClick={() => {
                  setShowSyncSuccess(false);
                  setSelectedRequestId(null);
                  setSelectedRequest(null);
                }}
                className="bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs px-5 py-2.5 rounded-lg shadow-sm transition-colors"
              >
                Return to Request Queue
              </button>
            </div>
          )}

        </div>
      )}

      {/* ==================== VIEW 3: DEPARTMENT SERVICES ==================== */}
      {activeView === 'services' && (
        <div className="border border-slate-200 rounded-xl bg-white p-5 shadow-sm space-y-4">
          <h3 className="font-extrabold text-slate-800 text-sm uppercase tracking-wider border-b border-slate-100 pb-2">
            Registry Hosted API Services
          </h3>
          <p className="text-xs text-slate-450">
            List of digital API gateways exposed by this department to the MahaSetu gateway fabric.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-semibold">
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-[10px] font-bold text-blue-900 uppercase">REST API</span>
                <span className="bg-emerald-50 text-green-700 border border-green-150 px-2 py-0.5 rounded text-[9px] font-bold">Exposed</span>
              </div>
              <h4 className="font-bold text-slate-800 text-[12px]">Verify Birth Certificate record</h4>
              <p className="text-[10.5px] text-slate-500 font-medium leading-relaxed">
                Endpoint: <code>/api/municipal/birth-certificate</code>
              </p>
            </div>

            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-[10px] font-bold text-blue-900 uppercase">REST API</span>
                <span className="bg-emerald-50 text-green-700 border border-green-150 px-2 py-0.5 rounded text-[9px] font-bold">Exposed</span>
              </div>
              <h4 className="font-bold text-slate-800 text-[12px]">Sync spelling parameter update</h4>
              <p className="text-[10.5px] text-slate-500 font-medium leading-relaxed">
                Endpoint: <code>/api/municipal/sync-records</code>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ==================== VIEW 4: AUDIT LOGS ==================== */}
      {activeView === 'audit' && (
        <div className="border border-slate-200 rounded-xl bg-white p-5 shadow-sm space-y-4">
          <h3 className="font-extrabold text-slate-800 text-sm uppercase tracking-wider border-b border-slate-100 pb-2">
            Department Access Audit Logs
          </h3>
          <p className="text-xs text-slate-450">
            Immutable tracking logs of all queries and updates executed against this department's registry node.
          </p>

          <div className="space-y-3.5 text-xs">
            {auditLogs.length === 0 ? (
              <p className="text-xs text-slate-450 py-4 italic text-center">No logs recorded.</p>
            ) : (
              auditLogs.map((log) => (
                <div key={log.id} className="border border-slate-150 rounded-lg p-3 bg-slate-50 flex flex-col sm:flex-row justify-between sm:items-center gap-2">
                  <div className="space-y-1">
                    <p className="font-bold text-slate-800">{log.message}</p>
                    <p className="text-[10.5px] text-slate-500 font-medium">Actor: {log.actor} • Action: {log.action}</p>
                  </div>
                  <span className="text-[10px] text-slate-450 bg-white border border-slate-200 rounded-full px-2 py-1 font-mono">
                    {new Date(log.timestamp).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

    </div>
    </Layout>
  );
}
