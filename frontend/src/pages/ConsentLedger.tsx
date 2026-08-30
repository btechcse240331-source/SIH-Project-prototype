import { useState, useEffect } from 'react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { 
  ShieldCheck, 
  History, 
  Trash2, 
  RefreshCw, 
  AlertCircle, 
  Lock, 
  Eye,
  Key
} from 'lucide-react';

interface ConsentLedgerEntry {
  id: number;
  accessed_by: string;
  fields_accessed: string;
  purpose: string;
  expires_at: string | null;
  accessed_at: string;
  consent_id: number;
  granted_at: string;
  revoked: boolean;
  revoked_at: string | null;
  department_name: string;
  department_code: string;
}

interface ActiveConsent {
  id: number;
  field_name: string;
  granted: boolean;
  purpose: string;
  granted_at: string;
  expires_at: string | null;
  revoked: boolean;
  revoked_at: string | null;
  department_name: string;
  department_code: string;
}

export default function ConsentLedger() {
  const { user, token } = useAuth();
  
  const [ledger, setLedger] = useState<ConsentLedgerEntry[]>([]);
  const [activeConsents, setActiveConsents] = useState<ActiveConsent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [revokingId, setRevokingId] = useState<number | null>(null);

  const fetchLedger = async () => {
    if (!user) return;
    try {
      const response = await fetch(`http://localhost:3001/api/consent/ledger/${user.citizen_id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to fetch ledger logs');
      setLedger(data || []);
    } catch (err: any) {
      console.error(err);
      setError(err.message);
    }
  };

  const fetchActiveConsents = async () => {
    if (!user) return;
    try {
      // Query resolved history to filter active ones
      const response = await fetch(`http://localhost:3001/api/consent/history/${user.citizen_id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to fetch active consents');
      
      // Filter active (granted = true, revoked = false, not expired)
      const now = new Date();
      const active = data.filter((c: any) => 
        c.granted === 1 && 
        !c.revoked && 
        (c.expires_at === null || new Date(c.expires_at) > now)
      );
      setActiveConsents(active);
    } catch (err) {
      console.error(err);
    }
  };

  const initData = async () => {
    setLoading(true);
    setError(null);
    await Promise.all([fetchLedger(), fetchActiveConsents()]);
    setLoading(false);
  };

  useEffect(() => {
    initData();
  }, [user, token]);

  const handleRevoke = async (consentId: number) => {
    if (!window.confirm('Are you sure you want to revoke this consent? Further access to this department will be instantly blocked.')) {
      return;
    }

    setRevokingId(consentId);
    try {
      const response = await fetch(`http://localhost:3001/api/consent/${consentId}/revoke`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to revoke consent');

      // Refresh listings
      await Promise.all([fetchLedger(), fetchActiveConsents()]);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <Layout>
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="text-blue-900" /> Policy & Consent Ledger
          </h2>
          <p className="text-sm text-slate-500">Real-time accountability tracking of every agency data read event and active consent grants.</p>
        </div>

        {/* Security Warning */}
        <div className="bg-slate-50 border border-slate-200 p-4 rounded-lg flex items-start gap-3">
          <Lock className="text-blue-900 mt-0.5" />
          <div className="space-y-1">
            <h4 className="font-bold text-slate-800 text-sm">Granular Revocation & Enforcement</h4>
            <p className="text-xs text-slate-500 leading-relaxed">
              Every data access request made by government agencies is logged here in real-time. Revoking a consent immediately updates the policy engine, blocking any future read events from that department.
            </p>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border-l-4 border-red-500 p-3 rounded text-red-800 text-xs flex items-center gap-1.5">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left panel: Active Consents (1/3 column) */}
          <div className="lg:col-span-1 border border-slate-200 rounded-lg p-6 bg-white shadow-sm space-y-4 h-fit">
            <h3 className="font-semibold text-slate-900 text-base border-b border-slate-100 pb-3 flex items-center gap-2">
              <ShieldCheck size={18} className="text-blue-900" /> Active Consents ({activeConsents.length})
            </h3>

            {loading ? (
              <p className="text-center text-slate-400 text-xs py-4">Loading active policies...</p>
            ) : activeConsents.length === 0 ? (
              <div className="text-center py-8 text-slate-400">
                <Lock size={32} className="mx-auto text-slate-300 mb-2" />
                <p className="text-xs font-semibold">No active data sharing policies</p>
              </div>
            ) : (
              <div className="space-y-3">
                {activeConsents.map((consent) => (
                  <div key={consent.id} className="border border-slate-100 rounded-lg p-3.5 bg-slate-50/50 hover:bg-slate-50 transition-colors space-y-3">
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="font-bold text-slate-800 text-xs block">{consent.department_name} ({consent.department_code})</span>
                        <span className="text-[10px] font-semibold text-slate-400 font-mono block">Field: {consent.field_name}</span>
                      </div>
                      <span className="bg-green-50 text-green-700 border border-green-150 text-[9px] font-bold px-1.5 py-0.5 rounded">
                        Active
                      </span>
                    </div>

                    <p className="text-[10px] text-slate-600 bg-white border border-slate-100 p-2 rounded">
                      <span className="font-bold text-slate-400 block uppercase text-[8px] tracking-wider mb-0.5">Purpose</span>
                      {consent.purpose}
                    </p>

                    <div className="flex justify-between items-center pt-1 border-t border-slate-100 text-[10px] text-slate-400 font-medium">
                      <span>Expires: {consent.expires_at ? new Date(consent.expires_at).toLocaleDateString() : 'Never'}</span>
                      <button
                        onClick={() => handleRevoke(consent.id)}
                        disabled={revokingId === consent.id}
                        className="text-red-650 hover:text-red-800 hover:underline flex items-center gap-1 font-bold disabled:opacity-50"
                      >
                        {revokingId === consent.id ? (
                          <RefreshCw size={10} className="animate-spin" />
                        ) : (
                          <Trash2 size={10} />
                        )}
                        Revoke
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right panel: Timeline of Access Events (2/3 column) */}
          <div className="lg:col-span-2 border border-slate-200 rounded-lg p-6 bg-white shadow-sm space-y-4">
            <h3 className="font-semibold text-slate-900 text-lg border-b border-slate-100 pb-3 flex items-center gap-2">
              <History size={18} className="text-slate-400" /> Chronological Use Ledger
            </h3>

            {loading ? (
              <p className="text-center text-slate-400 text-xs py-8">Fetching access timeline...</p>
            ) : ledger.length === 0 ? (
              <div className="text-center py-16 border border-dashed border-slate-200 rounded-lg space-y-2">
                <Eye size={40} className="mx-auto text-slate-300" />
                <p className="text-sm font-semibold text-slate-500">Ledger is clean</p>
                <p className="text-xs text-slate-400">No read events have been logged for your attributes yet.</p>
              </div>
            ) : (
              <div className="space-y-4 relative before:absolute before:left-3.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-100">
                {ledger.map((log) => (
                  <div key={log.id} className="relative pl-8 flex gap-3 items-start">
                    {/* Circle marker */}
                    <div className="absolute left-1.5 top-1.5 h-4.5 w-4.5 rounded-full bg-white border-2 border-blue-900 flex items-center justify-center">
                      <div className="h-1.5 w-1.5 rounded-full bg-blue-900" />
                    </div>

                    <div className="flex-1 border border-slate-100 rounded-lg p-4 bg-slate-50/50 hover:bg-slate-50 transition-colors shadow-sm space-y-2">
                      <div className="flex justify-between items-start flex-wrap gap-2">
                        <div>
                          <h4 className="font-bold text-slate-800 text-xs">
                            {log.accessed_by} read your <span className="font-mono text-blue-900">"{log.fields_accessed}"</span> record
                          </h4>
                          <span className="text-[10px] text-slate-450 block font-semibold">{log.department_name} ({log.department_code})</span>
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono font-bold">
                          {new Date(log.accessed_at).toLocaleString()}
                        </span>
                      </div>

                      <div className="flex gap-2 items-center flex-wrap pt-1 border-t border-slate-100/60 text-[10px] text-slate-500 font-medium">
                        <span className="flex items-center gap-1">
                          <Eye size={12} className="text-slate-400" /> Purpose: "{log.purpose}"
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1 font-semibold">
                          <Key size={10} /> Consent Grant #{log.consent_id}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
