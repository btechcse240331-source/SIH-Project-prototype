import { AlertCircle, CheckCircle, Clock, AlertTriangle } from 'lucide-react';

interface Event {
  id: string;
  type: string;
  source: string;
  actor: string;
  payload: Record<string, any>;
  severity: string;
  createdAt: string;
}

interface Props {
  events?: Event[];
  maxDisplay?: number;
}

export function EventStreamTimeline({ events = [], maxDisplay = 10 }: Props) {
  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case 'critical':
        return <AlertTriangle size={16} className="text-red-600" />;
      case 'warning':
        return <AlertCircle size={16} className="text-amber-600" />;
      case 'info':
      default:
        return <CheckCircle size={16} className="text-blue-600" />;
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical':
        return 'bg-red-50 border-red-200 text-red-900';
      case 'warning':
        return 'bg-amber-50 border-amber-200 text-amber-900';
      case 'info':
      default:
        return 'bg-blue-50 border-blue-200 text-blue-900';
    }
  };

  const getTypeIcon = (type: string) => {
    if (type.includes('WORKFLOW')) return '⚙️';
    if (type.includes('CONNECTOR')) return '🔌';
    if (type.includes('SYNC')) return '🔄';
    if (type.includes('CONSENT')) return '✅';
    return '📌';
  };

  if (events.length === 0) {
    return (
      <div className="bg-slate-50 border border-slate-200 rounded-lg p-8 text-center">
        <Clock size={24} className="text-slate-400 mx-auto mb-2" />
        <p className="text-slate-500 text-sm">No events recorded yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {events.slice(0, maxDisplay).map((event) => (
        <div key={event.id} className={`border-l-4 rounded-lg p-3 text-xs ${getSeverityColor(event.severity)}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 flex-1">
              <span className="mt-1">{getTypeIcon(event.type)}</span>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm">{event.type}</span>
                  {getSeverityIcon(event.severity)}
                </div>
                <div className="text-[10px] mt-1 opacity-75">
                  <span className="font-mono bg-white bg-opacity-50 px-1 rounded">{event.source}</span>
                  {' • '}
                  <span className="font-mono bg-white bg-opacity-50 px-1 rounded">{event.actor}</span>
                </div>
              </div>
            </div>
            <div className="text-[10px] font-semibold whitespace-nowrap opacity-75">
              {new Date(event.createdAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
              })}
            </div>
          </div>

          {Object.keys(event.payload).length > 0 && (
            <div className="mt-2 bg-white bg-opacity-30 rounded px-2 py-1 font-mono text-[9px] overflow-x-auto whitespace-nowrap max-w-full">
              {JSON.stringify(event.payload).substring(0, 100)}
              {JSON.stringify(event.payload).length > 100 ? '...' : ''}
            </div>
          )}
        </div>
      ))}

      {events.length > maxDisplay && (
        <div className="text-center text-xs text-slate-500 pt-2 border-t border-slate-200">
          +{events.length - maxDisplay} more events
        </div>
      )}
    </div>
  );
}
