import React, { useState, useEffect } from 'react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { 
  Building, 
  Settings, 
  Map, 
  Terminal, 
  Activity, 
  CheckCircle2, 
  AlertCircle,
  ArrowRight,
  Server,
  Lock
} from 'lucide-react';

export default function Onboarding() {
  const { token } = useAuth();
  const navigate = useNavigate();

  // Wizard state
  const [currentStep, setCurrentStep] = useState(1);
  const [onboardingId, setOnboardingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  
  // Step 1: Register State
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [contactEmail, setContactEmail] = useState('');

  // Step 2: Configure API State
  const [apiEndpoint, setApiEndpoint] = useState('');
  const [schemaRequest, setSchemaRequest] = useState('{\n  "citizen_id": "string",\n  "field_name": "string"\n}');
  const [schemaResponse, setSchemaResponse] = useState('{\n  "status": "authorized",\n  "field_value": "string"\n}');

  // Step 3: Map Fields State
  const [mappings, setMappings] = useState({
    name: 'voterName',
    dob: 'voterDob',
    mobile: 'voterMobile',
    email: 'voterEmail',
    address: 'voterAddress',
    income: 'voterIncome'
  });

  // Step 4: Sandbox State
  const [sandboxResult, setSandboxResult] = useState<any | null>(null);

  // Step 5: Security checklist
  const [httpsEnabled, setHttpsEnabled] = useState(false);
  const [authVerified, setAuthVerified] = useState(false);
  const [rateLimited, setRateLimited] = useState(false);

  // Fetch pending request if any exists
  const fetchActiveRequest = async () => {
    try {
      const res = await fetch('http://localhost:3001/api/onboarding', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok && data.length > 0) {
        // Load the most recent un-connected request
        const active = data.find((r: any) => r.stage !== 'connected');
        if (active) {
          setOnboardingId(active.id);
          setName(active.name);
          setCode(active.code);
          setDescription(active.description || '');
          setContactEmail(active.contact_email);
          setApiEndpoint(active.api_endpoint || `http://localhost:3001/api/mock-dept/${active.code}`);
          
          if (active.schema_request) setSchemaRequest(active.schema_request);
          if (active.schema_response) setSchemaResponse(active.schema_response);
          
          if (active.field_mappings) {
            const parsed = typeof active.field_mappings === 'string' ? JSON.parse(active.field_mappings) : active.field_mappings;
            setMappings({
              name: parsed.name || 'voterName',
              dob: parsed.dob || 'voterDob',
              mobile: parsed.mobile || 'voterMobile',
              email: parsed.email || 'voterEmail',
              address: parsed.address || 'voterAddress',
              income: parsed.income || 'voterIncome'
            });
          }

          // Map stage to step index
          const stageSteps: Record<string, number> = {
            registered: 2,
            api_added: 3,
            fields_mapped: 4,
            sandbox_tested: 5,
            security_checked: 6
          };
          setCurrentStep(stageSteps[active.stage] || 1);
        }
      }
    } catch (err) {
      console.error('Failed to load active onboarding:', err);
    }
  };

  useEffect(() => {
    fetchActiveRequest();
  }, [token]);

  // Pre-fill endpoint when code changes
  useEffect(() => {
    if (code && !apiEndpoint) {
      setApiEndpoint(`http://localhost:3001/api/mock-dept/${code.toUpperCase()}`);
    }
  }, [code]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setGlobalError(null);
    try {
      const res = await fetch('http://localhost:3001/api/onboarding/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ name, code, description, contact_email: contactEmail })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Registration failed');
      
      setOnboardingId(data.id);
      setCurrentStep(2);
    } catch (err: any) {
      setGlobalError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAddApi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onboardingId) return;
    setLoading(true);
    setGlobalError(null);
    try {
      const res = await fetch(`http://localhost:3001/api/onboarding/${onboardingId}/add-api`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ api_endpoint: apiEndpoint, schema_request: schemaRequest, schema_response: schemaResponse })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to configure API');
      setCurrentStep(3);
    } catch (err: any) {
      setGlobalError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleMapFields = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onboardingId) return;
    setLoading(true);
    setGlobalError(null);
    try {
      const res = await fetch(`http://localhost:3001/api/onboarding/${onboardingId}/map-fields`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ field_mappings: mappings })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save mappings');
      setCurrentStep(4);
    } catch (err: any) {
      setGlobalError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleTestSandbox = async () => {
    if (!onboardingId) return;
    setLoading(true);
    setGlobalError(null);
    try {
      const res = await fetch(`http://localhost:3001/api/onboarding/${onboardingId}/test-sandbox`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sandbox test failed');
      setSandboxResult(data.test_run);
      setTimeout(() => {
        setCurrentStep(5);
        setLoading(false);
      }, 1500); // Simulate test delay
    } catch (err: any) {
      setGlobalError(err.message);
      setLoading(false);
    }
  };

  const handleSecurityCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onboardingId) return;
    if (!httpsEnabled || !authVerified || !rateLimited) {
      setGlobalError('All security policies must pass validation.');
      return;
    }
    setLoading(true);
    setGlobalError(null);
    try {
      const res = await fetch(`http://localhost:3001/api/onboarding/${onboardingId}/security-check`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ https_enabled: httpsEnabled, auth_header_verified: authVerified, rate_limiting_configured: rateLimited })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Security check submission failed');
      setCurrentStep(6);
    } catch (err: any) {
      setGlobalError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleConnect = async () => {
    if (!onboardingId) return;
    setLoading(true);
    setGlobalError(null);
    try {
      const res = await fetch(`http://localhost:3001/api/onboarding/${onboardingId}/connect`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to connect department');
      setCurrentStep(7);
    } catch (err: any) {
      setGlobalError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const resetFlow = () => {
    setOnboardingId(null);
    setCurrentStep(1);
    setName('');
    setCode('');
    setDescription('');
    setContactEmail('');
    setApiEndpoint('');
    setSandboxResult(null);
    setHttpsEnabled(false);
    setAuthVerified(false);
    setRateLimited(false);
  };

  // Steps definitions
  const steps = [
    { number: 1, label: 'Register', icon: Building },
    { number: 2, label: 'API Config', icon: Settings },
    { number: 3, label: 'Data Mapping', icon: Map },
    { number: 4, label: 'Sandbox Test', icon: Terminal },
    { number: 5, label: 'Security Review', icon: Lock },
    { number: 6, label: 'Activate Node', icon: Activity }
  ];

  return (
    <Layout>
      <div className="space-y-6 max-w-4xl mx-auto">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Server className="text-blue-900" /> Department Onboarding Portal
          </h2>
          <p className="text-sm text-slate-500">Integrate new municipal registry databases into the MahaSetu State Interoperability Platform.</p>
        </div>

        {/* Global Error Banner */}
        {globalError && (
          <div className="bg-red-50 border-l-4 border-red-500 p-3.5 rounded text-red-800 text-xs flex items-center gap-2">
            <AlertCircle size={16} />
            <span>{globalError}</span>
          </div>
        )}

        {/* Progress Tracker (Only if not fully completed step 7) */}
        {currentStep <= 6 && (
          <div className="bg-white border border-slate-200 p-6 rounded-lg shadow-sm">
            <div className="flex justify-between items-center relative">
              {/* Progress Line */}
              <div className="absolute left-0 right-0 h-0.5 bg-slate-100 top-5 -z-10" />
              <div 
                className="absolute left-0 h-0.5 bg-blue-900 top-5 -z-10 transition-all duration-350"
                style={{ width: `${((currentStep - 1) / (steps.length - 1)) * 100}%` }}
              />

              {steps.map((step) => {
                const Icon = step.icon;
                const isActive = step.number === currentStep;
                const isCompleted = step.number < currentStep;

                return (
                  <div key={step.number} className="flex flex-col items-center space-y-2">
                    <div 
                      className={`h-10 w-10 rounded-full flex items-center justify-center border font-bold text-sm transition-all duration-350 ${
                        isActive 
                          ? 'bg-blue-900 text-white border-blue-900 ring-4 ring-blue-50'
                          : isCompleted
                          ? 'bg-emerald-500 text-white border-emerald-500'
                          : 'bg-white text-slate-400 border-slate-200'
                      }`}
                    >
                      {isCompleted ? <CheckCircle2 size={16} /> : <Icon size={16} />}
                    </div>
                    <span 
                      className={`text-[10px] font-bold uppercase tracking-wider ${
                        isActive ? 'text-blue-900' : 'text-slate-400'
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* WIZARD SCREENS */}

        {/* Step 1: Register */}
        {currentStep === 1 && (
          <div className="border border-slate-200 rounded-lg p-6 bg-white shadow-sm space-y-4">
            <div>
              <h3 className="text-lg font-bold text-slate-800">Step 1: Basic Registry Profile</h3>
              <p className="text-xs text-slate-500 mt-0.5">Register the identity details of the department joining MahaSetu.</p>
            </div>

            <form onSubmit={handleRegister} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-500">Department / Registry Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Election Commission (Voters)"
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-900"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-500">Unique Code (Uppercase)</label>
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s+/g, ''))}
                    placeholder="e.g. VOTER"
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-900 font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-500">Description</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the database details of this department registry..."
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-900 h-20"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-500">Contact / Admin Email</label>
                <input
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="admin@voter.gov.in"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-900"
                />
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={loading}
                  className="bg-blue-900 hover:bg-blue-800 text-white font-semibold text-xs px-4 py-2.5 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                >
                  {loading ? 'Registering...' : 'Save & Continue'} <ArrowRight size={14} />
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Step 2: Configure API */}
        {currentStep === 2 && (
          <div className="border border-slate-200 rounded-lg p-6 bg-white shadow-sm space-y-4">
            <div>
              <h3 className="text-lg font-bold text-slate-800">Step 2: API Gateway Configuration</h3>
              <p className="text-xs text-slate-500 mt-0.5">Specify your native system endpoint and request/response schema specifications.</p>
            </div>

            <form onSubmit={handleAddApi} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-500 font-mono">Mock API Endpoint / Gateway Address</label>
                <input
                  type="url"
                  required
                  value={apiEndpoint}
                  onChange={(e) => setApiEndpoint(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-900 font-mono text-blue-900"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-500">Request Schema (JSON)</label>
                  <textarea
                    required
                    value={schemaRequest}
                    onChange={(e) => setSchemaRequest(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-blue-900 h-28 font-mono bg-slate-50"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-500">Response Schema (JSON)</label>
                  <textarea
                    required
                    value={schemaResponse}
                    onChange={(e) => setSchemaResponse(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-blue-900 h-28 font-mono bg-slate-50"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={loading}
                  className="bg-blue-900 hover:bg-blue-800 text-white font-semibold text-xs px-4 py-2.5 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                >
                  Save API Config <ArrowRight size={14} />
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Step 3: Map Fields */}
        {currentStep === 3 && (
          <div className="border border-slate-200 rounded-lg p-6 bg-white shadow-sm space-y-4">
            <div>
              <h3 className="text-lg font-bold text-slate-800">Step 3: Canonical Data Mapping</h3>
              <p className="text-xs text-slate-500 mt-0.5">Map your department's native database schema fields to MahaSetu's Canonical attributes.</p>
            </div>

            <form onSubmit={handleMapFields} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {Object.keys(mappings).map((canonicalKey) => (
                  <div key={canonicalKey} className="border border-slate-100 rounded-lg p-3 bg-slate-50/50 flex items-center justify-between gap-4">
                    <div>
                      <span className="text-xs font-bold text-slate-800 font-mono capitalize">{canonicalKey}</span>
                      <span className="text-[10px] text-slate-450 block font-semibold">MahaSetu Attribute</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-400">➡️</span>
                      <input
                        type="text"
                        required
                        value={(mappings as any)[canonicalKey]}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\s+/g, '');
                          setMappings(prev => ({ ...prev, [canonicalKey]: val }));
                        }}
                        className="border border-slate-200 rounded-lg px-2.5 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-blue-900 font-mono bg-white w-32"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={loading}
                  className="bg-blue-900 hover:bg-blue-800 text-white font-semibold text-xs px-4 py-2.5 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                >
                  Save Mappings <ArrowRight size={14} />
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Step 4: Sandbox Testing */}
        {currentStep === 4 && (
          <div className="border border-slate-200 rounded-lg p-6 bg-white shadow-sm space-y-6 text-center">
            <div className="max-w-md mx-auto space-y-2">
              <Terminal size={48} className="mx-auto text-blue-900" />
              <h3 className="text-lg font-bold text-slate-800">Step 4: Interactive Sandbox Test</h3>
              <p className="text-xs text-slate-500">
                MahaSetu will execute a scripted mock call to your configured endpoint (`{apiEndpoint}`) using your field mapping configuration to verify data normalization.
              </p>
            </div>

            {loading ? (
              <div className="py-8 space-y-4 max-w-sm mx-auto">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-900 mx-auto"></div>
                <p className="text-xs text-slate-500 font-medium">Running scripted payload validation, testing connectivity...</p>
              </div>
            ) : sandboxResult ? (
              <div className="max-w-lg mx-auto bg-slate-50 border border-slate-200 rounded-lg p-4 text-left space-y-3 font-mono text-[10px]">
                <div className="flex justify-between items-center text-xs font-bold text-slate-800 pb-2 border-b border-slate-250">
                  <span>TEST RESULTS LOGS</span>
                  <span className="text-green-600 flex items-center gap-1"><CheckCircle2 size={12} /> PASS</span>
                </div>
                <p>🚀 POST {apiEndpoint}</p>
                <p>➡️ Request Payload: {`{ "citizen_id": "MH-9187-1997", "field": "${mappings.name}" }`}</p>
                <p>⬅️ Translated Response Value: "Sarvesh Verified" (extracted from custom native field: "{mappings.name}")</p>
                <p>⏱️ Latency: {sandboxResult.response_time_ms}ms | Status Code: {sandboxResult.status} OK</p>
              </div>
            ) : (
              <div className="pt-2">
                <button
                  onClick={handleTestSandbox}
                  className="bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs px-6 py-3 rounded-lg transition-colors shadow-sm"
                >
                  Execute Scripted Sandbox Test
                </button>
              </div>
            )}
          </div>
        )}

        {/* Step 5: Security Review */}
        {currentStep === 5 && (
          <div className="border border-slate-200 rounded-lg p-6 bg-white shadow-sm space-y-4">
            <div>
              <h3 className="text-lg font-bold text-slate-800">Step 5: Security & Protocol Review Checklist</h3>
              <p className="text-xs text-slate-500 mt-0.5">Assure alignment with MahaSetu State Interoperability secure compliance policies.</p>
            </div>

            <form onSubmit={handleSecurityCheck} className="space-y-4">
              <div className="space-y-3.5">
                <div className="border border-slate-100 rounded-lg p-3 bg-slate-50/50 flex items-start gap-3">
                  <input
                    type="checkbox"
                    id="https"
                    checked={httpsEnabled}
                    onChange={(e) => setHttpsEnabled(e.target.checked)}
                    className="mt-1 rounded text-blue-900 focus:ring-blue-900"
                  />
                  <div className="space-y-0.5 cursor-pointer" onClick={() => setHttpsEnabled(!httpsEnabled)}>
                    <label htmlFor="https" className="text-xs font-bold text-slate-800 cursor-pointer flex items-center gap-1.5">
                      SSL/TLS Encryption
                    </label>
                    <p className="text-[10px] text-slate-500">Confirms API requests are encrypted via HTTPS protocols to protect PII.</p>
                  </div>
                </div>

                <div className="border border-slate-100 rounded-lg p-3 bg-slate-50/50 flex items-start gap-3">
                  <input
                    type="checkbox"
                    id="auth"
                    checked={authVerified}
                    onChange={(e) => setAuthVerified(e.target.checked)}
                    className="mt-1 rounded text-blue-900 focus:ring-blue-900"
                  />
                  <div className="space-y-0.5 cursor-pointer" onClick={() => setAuthVerified(!authVerified)}>
                    <label htmlFor="auth" className="text-xs font-bold text-slate-800 cursor-pointer flex items-center gap-1.5">
                      Bearer JWT Authentication Header
                    </label>
                    <p className="text-[10px] text-slate-500">Confirms that all access events enforce JWT token parsing and signature verification.</p>
                  </div>
                </div>

                <div className="border border-slate-100 rounded-lg p-3 bg-slate-50/50 flex items-start gap-3">
                  <input
                    type="checkbox"
                    id="ratelimit"
                    checked={rateLimited}
                    onChange={(e) => setRateLimited(e.target.checked)}
                    className="mt-1 rounded text-blue-900 focus:ring-blue-900"
                  />
                  <div className="space-y-0.5 cursor-pointer" onClick={() => setRateLimited(!rateLimited)}>
                    <label htmlFor="ratelimit" className="text-xs font-bold text-slate-800 cursor-pointer flex items-center gap-1.5">
                      Rate Limiter Policy
                    </label>
                    <p className="text-[10px] text-slate-500">Enforces request capping (e.g. 100 requests/min/IP) to insulate from DDoS and brute force attacks.</p>
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={!httpsEnabled || !authVerified || !rateLimited || loading}
                  className="bg-blue-900 hover:bg-blue-800 text-white font-semibold text-xs px-4 py-2.5 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                >
                  Verify Compliance <ArrowRight size={14} />
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Step 6: Activate Node */}
        {currentStep === 6 && (
          <div className="border border-slate-200 rounded-lg p-6 bg-white shadow-sm space-y-6 text-center">
            <div className="max-w-md mx-auto space-y-2">
              <CheckCircle2 size={48} className="mx-auto text-emerald-500" />
              <h3 className="text-xl font-bold text-slate-800">All Checks Completed!</h3>
              <p className="text-xs text-slate-500">
                Registry <strong>{name} ({code})</strong> has passed metadata mapping, sandbox validation, and security compliance audits.
              </p>
            </div>

            <div className="pt-2">
              <button
                onClick={handleConnect}
                disabled={loading}
                className="bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs px-6 py-3 rounded-lg transition-colors shadow-sm disabled:opacity-50"
              >
                {loading ? 'Activating Node...' : 'Connect to Live Ecosystem'}
              </button>
            </div>
          </div>
        )}

        {/* Step 7: Completed Success Screen */}
        {currentStep === 7 && (
          <div className="border border-slate-200 rounded-lg p-8 bg-white shadow-sm text-center space-y-6">
            <div className="max-w-md mx-auto space-y-3">
              <div className="bg-emerald-50 text-emerald-600 rounded-full h-16 w-16 flex items-center justify-center mx-auto text-3xl font-bold border border-emerald-250 animate-bounce">
                🎉
              </div>
              <h3 className="text-2xl font-bold text-slate-800">Connected to MahaSetu Network!</h3>
              <p className="text-xs text-slate-500">
                Registry <strong>{name} ({code})</strong> is now an active interoperable node. Its dynamically compiled schema mapper is deployed across our sync networks, gateway, and service dependency matrices.
              </p>
            </div>

            <div className="flex justify-center gap-4 pt-4 border-t border-slate-100 max-w-sm mx-auto">
              <button
                onClick={() => navigate('/admin')}
                className="flex-1 bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs py-2.5 rounded-lg transition-colors shadow-sm"
              >
                Admin Panel
              </button>
              <button
                onClick={() => navigate('/admin/dependencies')}
                className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-250 font-bold text-xs py-2.5 rounded-lg transition-colors"
              >
                Dependency Map
              </button>
            </div>

            <div className="pt-2">
              <button
                onClick={resetFlow}
                className="text-[10px] text-blue-900 hover:underline font-bold"
              >
                + Onboard Another Department
              </button>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
