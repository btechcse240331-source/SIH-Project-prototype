import { useState, useEffect } from 'react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { 
  Shield, 
  Clock, 
  CheckCircle, 
  XCircle, 
  AlertTriangle,
  ChevronRight,
  Database,
  Calendar,
  Lock
} from 'lucide-react';

interface GroupedPendingRequest {
  department_code: string;
  department_name: string;
  purpose: string;
  fields: string[];
}

interface HistoricalConsent {
  id: number;
  field_name: string;
  granted: boolean;
  purpose: string;
  granted_at: string;
  expires_at: string | null;
  department_name: string;
  department_code: string;
}

export default function Consents() {
  const { user, token } = useAuth();
  const [pending, setPending] = useState<GroupedPendingRequest[]>([]);
  const [history, setHistory] = useState<HistoricalConsent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal State
  const [activeRequest, setActiveRequest] = useState<GroupedPendingRequest | null>(null);
  const [checkboxes, setCheckboxes] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);

  const fetchData = async () => {
    if (!user) return;
    try {
      const pendingRes = await fetch(`http://localhost:3001/api/consent/pending/${user.citizen_id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const pendingData = await pendingRes.json();

      const historyRes = await fetch(`http://localhost:3001/api/consent/history/${user.citizen_id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const historyData = await historyRes.json();

      if (!pendingRes.ok || !historyRes.ok) {
        throw new Error('Failed to load consent data');
      }

      setPending(pendingData);
      setHistory(historyData);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [user, token]);

  const openConsentModal = (req: GroupedPendingRequest) => {
    setActiveRequest(req);
    // Default all checkboxes to true (pre-approved state)
    const initialCheckboxes: Record<string, boolean> = {};
    req.fields.forEach(f => {
      initialCheckboxes[f] = true;
    });
    setCheckboxes(initialCheckboxes);
  };

  const handleCheckboxToggle = (field: string) => {
    setCheckboxes(prev => ({
      ...prev,
      [field]: !prev[field]
    }));
  };

  const handleRespond = async (grantAll: boolean) => {
    if (!activeRequest || !user) return;
    setSubmitting(true);

    const responses: Record<string, boolean> = {};
    activeRequest.fields.forEach(field => {
      // If user pressed 'Deny' (grantAll=false), all fields are false.
      // Otherwise, we take the user's granular checkbox choice.
      responses[field] = grantAll ? !!checkboxes[field] : false;
    });

    try {
      const response = await fetch('http://localhost:3001/api/consent/respond', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          citizenId: user.citizen_id,
          departmentCode: activeRequest.department_code,
          purpose: activeRequest.purpose,
          responses
        })
      });

      if (!response.ok) {
        throw new Error('Failed to submit consent response');
      }

      // Close modal, reload datasets
      setActiveRequest(null);
      await fetchData();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center py-12 space-y-4">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-900"></div>
          <p className="text-slate-500 font-medium text-sm">Loading Consent Ledger...</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-8">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Shield className="text-blue-900" /> Consent & Privacy Ledger
          </h2>
          <p className="text-sm text-slate-500">Manage granular sharing configurations and view data access histories.</p>
        </div>

        {error && (
          <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded text-red-800 text-sm flex items-start space-x-3">
            <AlertTriangle size={20} className="flex-shrink-0 mt-0.5" />
            <span>Error: {error}</span>
          </div>
        )}

        {/* Pending Requests */}
        <div className="space-y-4">
          <h3 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
            <Clock className="text-blue-900" size={18} /> Pending Authorization Requests
          </h3>

          {pending.length === 0 ? (
            <div className="border border-slate-200 border-dashed rounded-lg p-8 text-center text-slate-400 text-sm">
              No pending data sharing requests from government registries.
            </div>
          ) : (
            <div className="space-y-3">
              {pending.map((req) => (
                <div 
                  key={`${req.department_code}_${req.purpose}`}
                  className="border border-slate-200 hover:border-slate-350 bg-white rounded-lg p-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-sm"
                >
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="p-1 rounded bg-blue-50 text-blue-800 border border-blue-100">
                        <Database size={14} />
                      </span>
                      <h4 className="font-bold text-slate-800 text-sm">{req.department_name} Department</h4>
                    </div>
                    <p className="text-xs font-semibold text-slate-600">
                      Purpose: <span className="font-normal text-slate-500 font-italic">"{req.purpose}"</span>
                    </p>
                    <p className="text-[10px] text-slate-400">
                      Requested attributes: {req.fields.join(', ')}
                    </p>
                  </div>

                  <button 
                    onClick={() => openConsentModal(req)}
                    className="flex-shrink-0 bg-blue-900 hover:bg-blue-800 text-white font-semibold text-xs px-4 py-2 rounded flex items-center gap-1.5 transition-colors self-end md:self-center"
                  >
                    Review Request <ChevronRight size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Historical Consents */}
        <div className="space-y-4">
          <h3 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
            <Lock className="text-green-800" size={18} /> Consent Log History
          </h3>

          {history.length === 0 ? (
            <div className="border border-slate-200 rounded-lg p-6 text-center text-slate-400 text-sm bg-white">
              No past transactions logged in the consent registry.
            </div>
          ) : (
            <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-sm">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs sm:text-sm">
                <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-semibold">
                  <tr>
                    <th className="px-6 py-3">Agency</th>
                    <th className="px-6 py-3">Shared Field</th>
                    <th className="px-6 py-3">Purpose</th>
                    <th className="px-6 py-3">Granted Date</th>
                    <th className="px-6 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {history.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/50">
                      <td className="px-6 py-4 font-bold text-slate-800">{item.department_name}</td>
                      <td className="px-6 py-4"><span className="bg-slate-100 font-mono text-xs px-1.5 py-0.5 rounded text-slate-700">{item.field_name}</span></td>
                      <td className="px-6 py-4 text-slate-500 italic">"{item.purpose}"</td>
                      <td className="px-6 py-4 text-slate-400 flex items-center gap-1">
                        <Calendar size={12} /> {new Date(item.granted_at).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-4">
                        {item.granted ? (
                          <span className="inline-flex items-center gap-1 text-green-700 font-bold text-xs bg-green-50 px-2 py-0.5 rounded border border-green-200">
                            <CheckCircle size={12} /> Authorized
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-red-700 font-bold text-xs bg-red-50 px-2 py-0.5 rounded border border-red-200">
                            <XCircle size={12} /> Denied
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Review Consent Modal */}
      {activeRequest && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-lg border border-slate-200 max-w-md w-full p-6 shadow-xl space-y-6">
            <div className="space-y-2">
              <div className="flex items-center space-x-2 text-blue-900">
                <Shield size={24} />
                <h3 className="text-lg font-bold">Data Authorization Request</h3>
              </div>
              <p className="text-xs text-slate-500">
                <span className="font-bold text-slate-800">{activeRequest.department_name} Department</span> is requesting permission to access your profile data.
              </p>
            </div>

            {/* Purpose */}
            <div className="bg-blue-50 border border-blue-100 rounded-md p-3 text-xs text-blue-800">
              <span className="font-bold">Declared Purpose:</span> "{activeRequest.purpose}"
            </div>

            {/* Fields list */}
            <div className="space-y-3">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Configure Attributes sharing:</span>
              <div className="divide-y divide-slate-150 border border-slate-200 rounded-md bg-white overflow-hidden">
                {activeRequest.fields.map((field) => (
                  <label 
                    key={field} 
                    className="flex items-center justify-between px-4 py-3 hover:bg-slate-50/50 cursor-pointer select-none text-sm"
                  >
                    <span className="font-semibold text-slate-800 capitalize">{field}</span>
                    <input 
                      type="checkbox"
                      checked={!!checkboxes[field]}
                      onChange={() => handleCheckboxToggle(field)}
                      className="h-4 w-4 rounded text-blue-900 border-slate-350 focus:ring-blue-500 cursor-pointer"
                      disabled={submitting}
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Buttons */}
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => handleRespond(false)} // Deny all fields
                disabled={submitting}
                className="w-1/2 border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs py-2 rounded transition-colors disabled:opacity-50"
              >
                Deny Access
              </button>
              <button
                onClick={() => handleRespond(true)} // Approve checked fields
                disabled={submitting}
                className="w-1/2 bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs py-2 rounded transition-colors disabled:opacity-50"
              >
                {submitting ? 'Saving...' : 'Authorize Selected'}
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
