import { useState, useEffect } from 'react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { 
  Plus, 
  Eye, 
  Building,
  AlertTriangle,
  FolderOpen,
  Calendar,
  X
} from 'lucide-react';

interface Application {
  application_id: number;
  service_name: string;
  status: 'submitted' | 'processing' | 'verification' | 'approved' | 'completed' | 'rejected';
  created_at: string;
  updated_at: string;
  department_name: string;
  department_code: string;
}

interface DepartmentOption {
  department_id: number;
  name: string;
  code: string;
}

export default function Applications() {
  const { user, token } = useAuth();
  const [apps, setApps] = useState<Application[]>([]);
  const [depts, setDepts] = useState<DepartmentOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [serviceName, setServiceName] = useState('');
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Detail Modal State
  const [selectedApp, setSelectedApp] = useState<Application | null>(null);

  const fetchApplications = async () => {
    if (!user) return;
    try {
      const response = await fetch(`http://localhost:3001/api/applications/${user.citizen_id}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to load applications');
      }

      setApps(data);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const fetchDepartments = async () => {
    try {
      const departmentsList = [
        { department_id: 1, name: 'Identity Registry', code: 'IDENTITY' },
        { department_id: 2, name: 'PAN Registry', code: 'PAN' },
        { department_id: 3, name: 'Transport Authority', code: 'TRANSPORT' },
        { department_id: 4, name: 'Revenue Department', code: 'REVENUE' },
        { department_id: 5, name: 'Municipal Corporation', code: 'MUNICIPAL' },
        { department_id: 6, name: 'Welfare Department', code: 'WELFARE' }
      ];
      setDepts(departmentsList);
    } catch (err) {
      console.error('Error fetching departments list:', err);
    }
  };

  useEffect(() => {
    if (!user) return;
    
    const initialize = async () => {
      setLoading(true);
      await Promise.all([fetchApplications(), fetchDepartments()]);
      setLoading(false);
    };

    initialize();
  }, [user, token]);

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

      if (!response.ok) {
        throw new Error(data.error || 'Failed to submit application');
      }

      // Refresh list, close modal, clear inputs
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

  const getStatusBadge = (status: Application['status']) => {
    switch (status) {
      case 'completed':
        return <span className="bg-green-50 text-green-700 border border-green-200 text-xs px-2.5 py-1 rounded-full font-bold uppercase tracking-wider">🟢 Completed</span>;
      case 'approved':
        return <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs px-2.5 py-1 rounded-full font-bold uppercase tracking-wider">🟢 Approved</span>;
      case 'verification':
        return <span className="bg-blue-50 text-blue-700 border border-blue-200 text-xs px-2.5 py-1 rounded-full font-bold uppercase tracking-wider">🔵 Verification</span>;
      case 'processing':
        return <span className="bg-amber-50 text-amber-700 border border-amber-200 text-xs px-2.5 py-1 rounded-full font-bold uppercase tracking-wider">🟡 Processing</span>;
      case 'rejected':
        return <span className="bg-red-50 text-red-700 border border-red-200 text-xs px-2.5 py-1 rounded-full font-bold uppercase tracking-wider">🔴 Rejected</span>;
      default:
        return <span className="bg-slate-50 text-slate-700 border border-slate-200 text-xs px-2.5 py-1 rounded-full font-bold uppercase tracking-wider">⏳ Submitted</span>;
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center py-12 space-y-4">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-900"></div>
          <p className="text-slate-500 font-medium text-sm">Loading Applications Tracker...</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
              <FolderOpen className="text-blue-900" /> Unified Applications Tracker
            </h2>
            <p className="text-sm text-slate-500">Submit and track your applications across all state departments in a single gateway.</p>
          </div>
          <button 
            onClick={() => setShowModal(true)}
            className="bg-blue-900 text-white px-4 py-2 rounded-md hover:bg-blue-800 flex items-center gap-2 text-sm font-semibold transition-colors shadow-sm"
          >
            <Plus size={16} /> New Service Request
          </button>
        </div>

        {error && (
          <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded text-red-800 text-sm flex items-start space-x-3">
            <AlertTriangle size={20} className="flex-shrink-0 mt-0.5" />
            <span>Error loading applications: {error}</span>
          </div>
        )}

        {/* Applications List */}
        {apps.length === 0 ? (
          <div className="border border-slate-200 border-dashed rounded-lg p-12 text-center bg-white space-y-3">
            <FolderOpen className="mx-auto text-slate-300" size={48} />
            <h3 className="font-bold text-slate-700 text-base">No Applications Found</h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              You haven't submitted any service requests yet. Click "New Service Request" to apply for digital credentials or cross-department filings.
            </p>
          </div>
        ) : (
          <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-semibold">
                <tr>
                  <th className="px-6 py-3">ID</th>
                  <th className="px-6 py-3">Service Details</th>
                  <th className="px-6 py-3">Registry</th>
                  <th className="px-6 py-3">Date Submitted</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {apps.map((app) => (
                  <tr key={app.application_id} className="hover:bg-slate-50/50">
                    <td className="px-6 py-4 font-mono font-bold text-slate-700">APP-#{app.application_id}</td>
                    <td className="px-6 py-4 font-bold text-slate-850">{app.service_name}</td>
                    <td className="px-6 py-4 text-slate-650 flex items-center gap-1">
                      <Building size={14} className="text-slate-400" /> {app.department_name}
                    </td>
                    <td className="px-6 py-4 text-slate-400 flex items-center gap-1">
                      <Calendar size={12} /> {new Date(app.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4">{getStatusBadge(app.status)}</td>
                    <td className="px-6 py-4 text-right">
                      <button 
                        onClick={() => setSelectedApp(app)}
                        className="text-blue-900 hover:text-blue-800 font-bold inline-flex items-center gap-1 text-xs"
                      >
                        <Eye size={14} /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* New Request Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-lg border border-slate-200 max-w-md w-full p-6 shadow-xl space-y-6">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <FolderOpen size={18} className="text-blue-900" /> New Service Request
              </h3>
              <button 
                onClick={() => setShowModal(false)} 
                className="p-1 hover:bg-slate-50 text-slate-400 hover:text-slate-600 rounded"
              >
                <X size={16} />
              </button>
            </div>

            {submitError && (
              <div className="bg-red-50 border-l-4 border-red-500 p-3 rounded text-red-800 text-xs flex items-center gap-2">
                <AlertTriangle size={16} />
                <span>{submitError}</span>
              </div>
            )}

            <form onSubmit={handleCreateApplication} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-600">Select Registry / Department</label>
                <select
                  required
                  value={selectedDeptId}
                  onChange={(e) => setSelectedDeptId(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
                  disabled={submitting}
                >
                  <option value="">-- Choose Department --</option>
                  {depts.map((d) => (
                    <option key={d.department_id} value={d.department_id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-600">Requested Service Name</label>
                <input
                  type="text"
                  required
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                  placeholder="e.g. Driving Licence Renewal, New Caste Certificate"
                  disabled={submitting}
                />
              </div>

              <div className="flex gap-3 pt-3 border-t border-slate-100 justify-end">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  disabled={submitting}
                  className="border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs px-4 py-2 rounded transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !serviceName.trim() || !selectedDeptId}
                  className="bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs px-4 py-2 rounded transition-colors disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'File Application'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {selectedApp && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-lg border border-slate-200 max-w-md w-full p-6 shadow-xl space-y-5">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-800">
                Application Detail: APP-#{selectedApp.application_id}
              </h3>
              <button 
                onClick={() => setSelectedApp(null)} 
                className="p-1 hover:bg-slate-50 text-slate-400 hover:text-slate-600 rounded"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Service Name</span>
                <p className="font-bold text-slate-850 text-sm leading-snug">{selectedApp.service_name}</p>
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Executing Registry</span>
                <p className="font-semibold text-slate-750 text-xs flex items-center gap-1 mt-0.5">
                  <Building size={12} className="text-slate-400" /> {selectedApp.department_name} ({selectedApp.department_code})
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Filing Date</span>
                  <p className="text-slate-650 text-xs font-mono mt-0.5">{new Date(selectedApp.created_at).toLocaleString()}</p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Last Status Update</span>
                  <p className="text-slate-650 text-xs font-mono mt-0.5">{new Date(selectedApp.updated_at).toLocaleString()}</p>
                </div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Process Status</span>
                {getStatusBadge(selectedApp.status)}
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                onClick={() => setSelectedApp(null)}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs px-4 py-2 rounded transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
