import { useState, useEffect } from 'react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { 
  GitBranch, 
  Plus, 
  CheckCircle2, 
  Clock, 
  RefreshCw, 
  AlertTriangle,
  ChevronRight,
  Cpu
} from 'lucide-react';

interface WorkflowStep {
  id: number;
  workflow_id: number;
  status: 'pending' | 'processing' | 'approved' | 'rejected' | 'failed';
  response: any;
  updated_at: string;
  department_name: string;
  department_code: string;
}

interface Workflow {
  id: number;
  name: string;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'rejected';
  created_at: string;
  updated_at: string;
  steps: WorkflowStep[];
}

export default function Workflows() {
  const { user, token } = useAuth();
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Form State
  const [workflowType, setWorkflowType] = useState('Business Registration');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Selected Workflow for Diagram Detail
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<number | null>(null);
  const [isPolling, setIsPolling] = useState(false);

  const fetchWorkflows = async (showLoading = false) => {
    if (!user) return;
    if (showLoading) setLoading(true);
    try {
      const response = await fetch(`http://localhost:3001/api/workflows/${user.citizen_id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch workflows');
      }

      setWorkflows(data);

      // Check if any workflow is active (pending or processing)
      const hasActive = data.some(
        (w: Workflow) => w.status === 'pending' || w.status === 'processing'
      );
      setIsPolling(hasActive);

      // Default selected workflow to the first one if not set
      if (data.length > 0 && selectedWorkflowId === null) {
        setSelectedWorkflowId(data[0].id);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    fetchWorkflows(true);
  }, [user, token]);

  // Polling setup
  useEffect(() => {
    let intervalId: any;
    if (isPolling && user) {
      intervalId = setInterval(() => {
        fetchWorkflows(false);
      }, 2000);
    }
    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [isPolling, user, selectedWorkflowId]);

  const handleStartWorkflow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setSubmitting(true);
    setSubmitError(null);

    try {
      const response = await fetch('http://localhost:3001/api/workflows', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ workflowType })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to initiate workflow');
      }

      setSelectedWorkflowId(data.workflow_id);
      await fetchWorkflows(false);
      setIsPolling(true);
    } catch (err: any) {
      setSubmitError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const getWorkflowBadge = (status: Workflow['status']) => {
    switch (status) {
      case 'completed':
        return <span className="bg-green-100 text-green-800 text-xs px-2.5 py-0.5 rounded-full font-bold border border-green-200">Completed</span>;
      case 'processing':
        return <span className="bg-blue-100 text-blue-800 text-xs px-2.5 py-0.5 rounded-full font-bold border border-blue-200 animate-pulse">Processing</span>;
      case 'rejected':
      case 'failed':
        return <span className="bg-red-100 text-red-800 text-xs px-2.5 py-0.5 rounded-full font-bold border border-red-200">Rejected</span>;
      default:
        return <span className="bg-slate-100 text-slate-600 text-xs px-2.5 py-0.5 rounded-full font-bold border border-slate-200">Pending</span>;
    }
  };

  const getStepStatusDetails = (status: WorkflowStep['status']) => {
    switch (status) {
      case 'approved':
        return { label: 'Approved', color: 'bg-green-50 text-green-700 border-green-200', icon: CheckCircle2, iconColor: 'text-green-600' };
      case 'processing':
        return { label: 'Processing', color: 'bg-blue-50 text-blue-700 border-blue-200', icon: RefreshCw, iconColor: 'text-blue-500 animate-spin' };
      case 'rejected':
      case 'failed':
        return { label: 'Rejected', color: 'bg-red-50 text-red-700 border-red-200', icon: AlertTriangle, iconColor: 'text-red-500' };
      default:
        return { label: 'Pending', color: 'bg-slate-50 text-slate-400 border-slate-200', icon: Clock, iconColor: 'text-slate-300' };
    }
  };

  const selectedWorkflow = workflows.find(w => w.id === selectedWorkflowId);

  return (
    <Layout>
      <div className="space-y-8">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <GitBranch className="text-blue-900" /> Multi-Department Orchestration Gateways
          </h2>
          <p className="text-sm text-slate-500">Initiate composite filings requiring parallel processing and cross-agency validations.</p>
        </div>

        {error && (
          <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded text-red-800 text-sm flex items-start space-x-3">
            <AlertTriangle size={20} className="flex-shrink-0 mt-0.5" />
            <span>Error: {error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left panel: Initiate and listing */}
          <div className="lg:col-span-1 space-y-6">
            {/* Form */}
            <div className="border border-slate-200 rounded-lg p-6 bg-white shadow-sm space-y-4">
              <div>
                <h3 className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                  <Plus size={16} className="text-blue-900" /> File Composite Request
                </h3>
                <p className="text-slate-400 text-[11px] mt-0.5">Select a bundle to trigger automated parallel approval checks.</p>
              </div>

              {submitError && (
                <div className="bg-red-50 border-l-4 border-red-500 p-2.5 rounded text-red-800 text-[11px] flex items-center gap-1.5">
                  <AlertTriangle size={14} />
                  <span>{submitError}</span>
                </div>
              )}

              <form onSubmit={handleStartWorkflow} className="space-y-3">
                <select
                  value={workflowType}
                  onChange={(e) => setWorkflowType(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs bg-white"
                  disabled={submitting}
                >
                  <option value="Business Registration">Business Registration (Municipal + Revenue + PAN)</option>
                  <option value="Welfare Onboarding">Citizen Welfare Onboarding (Identity + Welfare + Revenue)</option>
                </select>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-blue-900 hover:bg-blue-800 text-white font-semibold text-xs py-2 rounded transition-colors disabled:opacity-50 flex items-center justify-center gap-1"
                >
                  {submitting ? (
                    <>
                      <RefreshCw size={12} className="animate-spin" /> Launching...
                    </>
                  ) : (
                    'Launch Composite Workflow'
                  )}
                </button>
              </form>
            </div>

            {/* List */}
            <div className="border border-slate-200 rounded-lg bg-white shadow-sm p-4 space-y-3">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Active Composite Processes</h4>
              
              {workflows.length === 0 ? (
                <p className="text-slate-400 text-xs text-center py-6">No workflow sessions registered.</p>
              ) : (
                <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto pr-1">
                  {workflows.map((w) => (
                    <button
                      key={w.id}
                      onClick={() => setSelectedWorkflowId(w.id)}
                      className={`w-full text-left py-3 px-2 flex justify-between items-center rounded transition-colors ${
                        selectedWorkflowId === w.id ? 'bg-blue-50/50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="space-y-1">
                        <h5 className="font-bold text-slate-800 text-xs">{w.name}</h5>
                        <p className="text-[10px] text-slate-400">ID: wf-#{w.id} • {new Date(w.created_at).toLocaleDateString()}</p>
                      </div>
                      <div className="flex items-center space-x-2">
                        {getWorkflowBadge(w.status)}
                        <ChevronRight size={14} className="text-slate-400" />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right panel: Live graphical orchestration tree */}
          <div className="lg:col-span-2">
            {loading ? (
              <div className="text-center py-12 text-slate-400 text-xs">Loading workflow layout...</div>
            ) : selectedWorkflow ? (
              <div className="border border-slate-200 rounded-lg p-6 bg-white shadow-sm space-y-8 flex flex-col justify-between min-h-[420px]">
                {/* Header */}
                <div className="flex justify-between items-start border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="font-bold text-slate-800 text-base">{selectedWorkflow.name}</h3>
                    <p className="text-xs text-slate-400 mt-0.5">Orchestration ID: SetuFlow-#{selectedWorkflow.id}</p>
                  </div>
                  <div className="flex flex-col items-end space-y-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Overall Status</span>
                    {getWorkflowBadge(selectedWorkflow.status)}
                  </div>
                </div>

                {/* GRAPHICAL TREE DIAGRAM */}
                <div className="relative flex flex-col md:flex-row items-center justify-between gap-6 py-6 px-4">
                  {/* Left Column: Department Nodes */}
                  <div className="flex flex-col gap-4 w-full md:w-1/3 z-10">
                    {selectedWorkflow.steps.map((step) => {
                      const details = getStepStatusDetails(step.status);
                      const StepIcon = details.icon;
                      return (
                        <div 
                          key={step.id} 
                          className="border border-slate-200 rounded-lg p-3 bg-slate-50 flex items-center justify-between shadow-sm"
                        >
                          <div className="space-y-0.5">
                            <span className="text-[9px] font-mono text-slate-400 font-bold">{step.department_code} REGISTRY</span>
                            <h5 className="font-bold text-slate-800 text-xs leading-none">{step.department_name}</h5>
                          </div>
                          <div className="flex items-center space-x-1.5">
                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${details.color}`}>
                              {details.label}
                            </span>
                            <StepIcon className={details.iconColor} size={15} />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Middle Column: Visual Connector Paths (Draw arrows merging to engine) */}
                  <div className="hidden md:flex flex-col items-center justify-center relative w-1/4 h-32">
                    {/* SVG Connector Lines */}
                    <svg className="absolute inset-0 w-full h-full text-slate-300" viewBox="0 0 100 100" preserveAspectRatio="none">
                      {/* Top branch line */}
                      <path d="M 0 15 L 50 15 L 100 50" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="4 4" className={selectedWorkflow.status === 'processing' ? 'animate-[dash_2s_linear_infinite]' : ''} />
                      {/* Middle branch line */}
                      <path d="M 0 50 L 100 50" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="4 4" />
                      {/* Bottom branch line */}
                      <path d="M 0 85 L 50 85 L 100 50" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="4 4" />
                    </svg>
                    <div className="z-10 bg-blue-900 border border-blue-800 text-white rounded-full p-2.5 flex items-center justify-center shadow-lg">
                      <Cpu size={16} className={selectedWorkflow.status === 'processing' ? 'animate-spin' : ''} />
                    </div>
                  </div>

                  {/* Right Column: Gateway Resolver / Unified Output Node */}
                  <div className="w-full md:w-1/3 z-10 flex flex-col items-center md:items-start">
                    <div className="border border-slate-200 rounded-lg p-4 bg-slate-50 w-full shadow-sm space-y-3">
                      <div className="border-b border-slate-150 pb-2">
                        <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                          <Cpu size={14} className="text-blue-900" /> Gateway Decision
                        </h4>
                        <p className="text-[9px] text-slate-400 mt-0.5">Collect responses & verify integrity checks</p>
                      </div>

                      <div className="space-y-2">
                        {selectedWorkflow.status === 'completed' ? (
                          <div className="bg-green-50 border border-green-100 rounded p-2.5 text-xs text-green-800 space-y-1">
                            <span className="font-bold">Result: APPROVED ✅</span>
                            <p className="text-[10px] text-green-700 leading-normal">
                              All departments returned active check validations. Unified credentials are now issued.
                            </p>
                          </div>
                        ) : selectedWorkflow.status === 'processing' ? (
                          <div className="bg-blue-50 border border-blue-100 rounded p-2.5 text-xs text-blue-800 space-y-1">
                            <span className="font-bold">Result: INTERPRETING... 🔄</span>
                            <p className="text-[10px] text-blue-700 leading-normal animate-pulse">
                              Awaiting async responses from dependent registry networks...
                            </p>
                          </div>
                        ) : selectedWorkflow.status === 'rejected' || selectedWorkflow.status === 'failed' ? (
                          <div className="bg-red-50 border border-red-100 rounded p-2.5 text-xs text-red-800 space-y-1">
                            <span className="font-bold">Result: REJECTED ❌</span>
                            <p className="text-[10px] text-red-700 leading-normal">
                              One or more registries reported validation errors. Unified filing failed.
                            </p>
                          </div>
                        ) : (
                          <div className="bg-slate-50 border border-slate-100 rounded p-2.5 text-xs text-slate-500 space-y-1">
                            <span className="font-bold">Result: PENDING ⏳</span>
                            <p className="text-[10px] text-slate-400 leading-normal">
                              Filing submitted. Queueing orchestration engine trigger...
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Sub-footer detail logs */}
                {selectedWorkflow.status !== 'pending' && selectedWorkflow.status !== 'processing' && (
                  <div className="border-t border-slate-100 pt-4">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2">Registry Logs & Responses</span>
                    <div className="space-y-2 max-h-40 overflow-y-auto text-[11px] font-mono">
                      {selectedWorkflow.steps.map((step) => {
                        const parsedResp = typeof step.response === 'string' ? JSON.parse(step.response) : step.response;
                        return (
                          <div key={step.id} className="bg-slate-50 p-2.5 rounded border border-slate-150 flex justify-between items-start">
                            <div>
                              <span className="font-bold text-slate-700">{step.department_name} ({step.department_code}):</span>
                              <p className="text-slate-450 mt-0.5 font-sans leading-relaxed">
                                {parsedResp ? parsedResp.remarks : 'Pending response...'}
                              </p>
                            </div>
                            <span className="text-[10px] text-slate-400 font-normal">
                              {parsedResp ? new Date(parsedResp.timestamp).toLocaleTimeString() : 'N/A'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="border border-slate-200 border-dashed rounded-lg p-12 text-center bg-white min-h-[420px] flex flex-col justify-center">
                <GitBranch className="mx-auto text-slate-350" size={48} />
                <h3 className="font-bold text-slate-700 text-base mt-3">Select Workflow Session</h3>
                <p className="text-xs text-slate-450 mt-1 max-w-sm mx-auto">
                  Click on any active composite process in the list, or launch a new Business Registration bundle above to view the live graphical pipeline tree.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
