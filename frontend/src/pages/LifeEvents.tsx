import { useState, useEffect } from 'react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { 
  Heart, 
  MapPin, 
  User, 
  Briefcase, 
  ShieldCheck, 
  ArrowRight, 
  AlertCircle,
  Clock,
  Sparkles
} from 'lucide-react';

interface AffectedService {
  service_name: string;
  department_name: string;
  department_code: string;
}

interface LifeEvent {
  id: number;
  event_name: string;
  services: AffectedService[];
}

export default function LifeEvents() {
  const { token, user } = useAuth();
  const navigate = useNavigate();

  const [lifeEvents, setLifeEvents] = useState<LifeEvent[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [consentGranted, setConsentGranted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successWorkflowId, setSuccessWorkflowId] = useState<number | null>(null);

  const fetchLifeEvents = async () => {
    setFetching(true);
    try {
      const res = await fetch('http://localhost:3001/api/life-events', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to fetch life events');
      setLifeEvents(data);
      if (data.length > 0) {
        setSelectedEventId(data[0].id);
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message);
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    if (token) fetchLifeEvents();
  }, [token]);

  const handleReportEvent = async () => {
    if (!selectedEventId || !consentGranted || !user?.citizen_id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`http://localhost:3001/api/life-events/${user.citizen_id}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ eventId: selectedEventId })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to report life event');
      setSuccessWorkflowId(data.workflow_id);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const selectedEvent = lifeEvents.find(e => e.id === selectedEventId);

  // Return icons based on event name
  const getEventIcon = (name: string) => {
    if (name.includes('Marriage')) return Heart;
    if (name.includes('Address')) return MapPin;
    if (name.includes('Child')) return User;
    if (name.includes('Retirement')) return Clock;
    return Briefcase;
  };

  return (
    <Layout>
      <div className="space-y-6 max-w-2xl mx-auto">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Sparkles className="text-blue-900" /> Life-Event Automation Wizard
          </h2>
          <p className="text-sm text-slate-500">Report a life change event once and automatically propagate verified updates across affected departments</p>
        </div>

        {error && (
          <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded text-red-800 text-sm flex items-center gap-2">
            <AlertCircle size={18} className="text-red-500" />
            <span>{error}</span>
          </div>
        )}

        {fetching ? (
          <div className="py-12 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-900"></div>
            <span>Loading automated life events matrices...</span>
          </div>
        ) : successWorkflowId ? (
          <div className="border border-slate-200 bg-white rounded-xl shadow-sm p-8 text-center space-y-6">
            <div className="bg-emerald-50 text-emerald-600 rounded-full h-16 w-16 flex items-center justify-center mx-auto border border-emerald-200">
              <ShieldCheck size={32} />
            </div>
            <div className="space-y-2">
              <h3 className="text-xl font-bold text-slate-800">Life Event Reported Successfully!</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                A MahaSetu coordinated workflow has been initiated. Relevant consents have been auto-granted and update jobs have been dispatched.
              </p>
            </div>
            <div className="pt-2">
              <button
                onClick={() => navigate('/workflows')}
                className="bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs px-6 py-2.5 rounded-lg transition-colors shadow-sm"
              >
                Track Orchestration Workflow
              </button>
            </div>
          </div>
        ) : (
          <div className="border border-slate-200 bg-white rounded-xl shadow-sm p-6 space-y-6">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500">Select Life Event to Declare</label>
              <select
                value={selectedEventId || ''}
                onChange={(e) => setSelectedEventId(Number(e.target.value))}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-900 font-medium"
              >
                {lifeEvents.map((evt) => (
                  <option key={evt.id} value={evt.id}>
                    {evt.event_name}
                  </option>
                ))}
              </select>
            </div>

            {selectedEvent && (
              <div className="space-y-4">
                <div className="border border-slate-100 bg-slate-50/50 rounded-lg p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    {(() => {
                      const Icon = getEventIcon(selectedEvent.event_name);
                      return <Icon className="text-blue-900" size={18} />;
                    })()}
                    <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider">Affected Registries & Updates</h4>
                  </div>

                  <div className="divide-y divide-slate-150">
                    {selectedEvent.services.map((svc) => (
                      <div key={svc.service_name} className="py-2.5 flex justify-between items-center text-xs">
                        <div>
                          <p className="font-bold text-slate-800">{svc.service_name}</p>
                          <p className="text-[10px] text-slate-400 font-mono">Registry: {svc.department_name}</p>
                        </div>
                        <span className="bg-blue-50 text-blue-900 font-semibold px-2 py-0.5 rounded text-[10px] border border-blue-150">
                          {svc.department_code}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Single-Consent Agreement Check */}
                <div className="border border-blue-100 bg-blue-50/30 rounded-lg p-4 flex gap-3">
                  <input
                    type="checkbox"
                    id="consent"
                    checked={consentGranted}
                    onChange={(e) => setConsentGranted(e.target.checked)}
                    className="mt-1 rounded text-blue-900 focus:ring-blue-900"
                  />
                  <label htmlFor="consent" className="text-xs text-slate-650 cursor-pointer space-y-1">
                    <span className="font-bold text-slate-800 block">Agree to MahaSetu Unified Consent Policy</span>
                    <span>
                      I authorize MahaSetu State Interoperability Engine to request access, verify, and propagate updates to the {selectedEvent.services.length} affected departments listed above to fulfill this life event declaration.
                    </span>
                  </label>
                </div>

                <div className="flex justify-end pt-3 border-t border-slate-100">
                  <button
                    onClick={handleReportEvent}
                    disabled={!consentGranted || loading}
                    className="bg-blue-900 hover:bg-blue-800 text-white font-semibold text-xs px-5 py-2.5 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                  >
                    {loading ? 'Processing Coordinated Updates...' : 'Grant Consent & Report Event'} <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Layout>
  );
}
