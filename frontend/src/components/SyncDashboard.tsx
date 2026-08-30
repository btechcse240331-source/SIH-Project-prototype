import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { 
  CheckCircle2, 
  Clock, 
  RefreshCw, 
  AlertTriangle, 
  XCircle,
  Database,
  ArrowRight
} from 'lucide-react';

interface SyncRequest {
  id: number;
  field_name: string;
  new_value: string;
  status: 'pending' | 'update_requested' | 'verification' | 'updated' | 'failed';
  updated_at: string;
  department_name: string;
  department_code: string;
}

interface SyncDashboardProps {
  citizenId: string;
  activeTrigger: number; // A number incremented to trigger status checking/polling
  onComplete?: () => void;
}

export default function SyncDashboard({ citizenId, activeTrigger, onComplete }: SyncDashboardProps) {
  const { token } = useAuth();
  const [requests, setRequests] = useState<SyncRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [isPolling, setIsPolling] = useState(false);

  useEffect(() => {
    if (activeTrigger === 0) return;

    setLoading(true);
    setIsPolling(true);

    const fetchSyncStatus = async () => {
      try {
        const response = await fetch(`http://localhost:3001/api/sync-status/${citizenId}`, {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });

        if (!response.ok) throw new Error('Failed to fetch sync status');
        
        const data = await response.json();
        setRequests(data);

        // Check if all requests are resolved (i.e. none are 'pending' or 'update_requested')
        const allResolved = data.length > 0 && data.every(
          (r: SyncRequest) => r.status === 'updated' || r.status === 'verification' || r.status === 'failed'
        );

        if (allResolved) {
          setIsPolling(false);
          if (onComplete) {
            onComplete();
          }
        }
      } catch (error) {
        console.error('Error fetching sync status:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchSyncStatus();

    // Setup polling every 2 seconds
    let intervalId: any;
    if (isPolling) {
      intervalId = setInterval(fetchSyncStatus, 2000);
    }

    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [citizenId, token, activeTrigger, isPolling]);

  if (activeTrigger === 0) return null;

  const getStatusConfig = (status: SyncRequest['status']) => {
    switch (status) {
      case 'pending':
        return { label: 'Pending', color: 'bg-slate-100 text-slate-700 border-slate-200', icon: Clock, iconColor: 'text-slate-400' };
      case 'update_requested':
        return { label: 'Syncing', color: 'bg-blue-50 text-blue-700 border-blue-200', icon: RefreshCw, iconColor: 'text-blue-500 animate-spin' };
      case 'verification':
        return { label: 'In Verification', color: 'bg-amber-50 text-amber-700 border-amber-200', icon: AlertTriangle, iconColor: 'text-amber-500' };
      case 'updated':
        return { label: 'Synced', color: 'bg-green-50 text-green-700 border-green-200', icon: CheckCircle2, iconColor: 'text-green-600' };
      default:
        return { label: 'Failed', color: 'bg-red-50 text-red-700 border-red-200', icon: XCircle, iconColor: 'text-red-500' };
    }
  };

  return (
    <div className="border border-slate-200 rounded-lg p-6 bg-slate-50/50 space-y-4">
      <div className="flex justify-between items-center border-b border-slate-200 pb-3">
        <div>
          <h4 className="font-bold text-slate-800 text-base flex items-center gap-2">
            <RefreshCw size={18} className={isPolling ? 'animate-spin text-blue-900' : 'text-slate-400'} /> 
            Cross-Department Sync Gateway
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">SetuConnect Data Synchronization Engine (Name Update)</p>
        </div>
        <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-wider ${
          isPolling ? 'bg-blue-100 text-blue-800' : 'bg-green-100 text-green-800'
        }`}>
          {isPolling ? 'Processing...' : 'Completed'}
        </span>
      </div>

      {loading && requests.length === 0 ? (
        <div className="text-center py-6 text-xs text-slate-400">Loading synchronization states...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {requests.map((req) => {
            const config = getStatusConfig(req.status);
            const StatusIcon = config.icon;
            return (
              <div 
                key={req.id} 
                className="border border-slate-200 rounded-lg p-4 bg-white shadow-sm flex items-center justify-between"
              >
                <div className="space-y-1">
                  <div className="flex items-center space-x-2">
                    <span className="p-1 rounded bg-slate-50 border border-slate-100 text-slate-500">
                      <Database size={14} />
                    </span>
                    <h5 className="font-bold text-slate-850 text-sm leading-none">{req.department_name}</h5>
                  </div>
                  <p className="text-[11px] text-slate-400 font-mono flex items-center gap-1">
                    name <ArrowRight size={10} /> <span className="font-semibold text-slate-600">"{req.new_value}"</span>
                  </p>
                </div>

                <div className="flex items-center space-x-2">
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${config.color}`}>
                    {config.label}
                  </span>
                  <StatusIcon className={config.iconColor} size={18} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {isPolling && (
        <p className="text-center text-[10px] text-slate-400 italic">
          Sync gateway listening to name modifications... updates are propagating dynamically.
        </p>
      )}
    </div>
  );
}

