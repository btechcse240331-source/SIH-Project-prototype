import { Cloud, AlertCircle, CheckCircle, Clock, Signal } from 'lucide-react';

interface Connector {
  id: string;
  name: string;
  protocol: string;
  status: string;
  endpoint: string;
  lastSeen: string;
  metadata?: Record<string, any>;
}

interface Props {
  connectors?: Connector[];
}

export function ConnectorRegistry({ connectors = [] }: Props) {
  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'healthy':
        return <CheckCircle size={16} className="text-emerald-600" />;
      case 'warning':
        return <AlertCircle size={16} className="text-amber-600" />;
      case 'critical':
        return <AlertCircle size={16} className="text-red-600" />;
      default:
        return <Signal size={16} className="text-slate-400" />;
    }
  };

  const getStatusBg = (status: string) => {
    switch (status) {
      case 'healthy':
        return 'bg-emerald-50 border-emerald-200';
      case 'warning':
        return 'bg-amber-50 border-amber-200';
      case 'critical':
        return 'bg-red-50 border-red-200';
      default:
        return 'bg-slate-50 border-slate-200';
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'healthy':
        return 'bg-emerald-100 text-emerald-800';
      case 'warning':
        return 'bg-amber-100 text-amber-800';
      case 'critical':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-slate-100 text-slate-800';
    }
  };

  if (connectors.length === 0) {
    return (
      <div className="bg-slate-50 border border-slate-200 rounded-lg p-8 text-center">
        <Cloud size={24} className="text-slate-400 mx-auto mb-2" />
        <p className="text-slate-500 text-sm">No connectors registered.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {connectors.map((connector) => (
        <div
          key={connector.id}
          className={`border border-slate-200 rounded-lg p-4 ${getStatusBg(connector.status)} space-y-2`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 flex-1">
              {getStatusIcon(connector.status)}
              <div className="flex-1">
                <h4 className="font-bold text-sm text-slate-900">{connector.name}</h4>
                <p className="text-xs text-slate-600 font-mono">{connector.endpoint}</p>
              </div>
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className={`text-xs font-bold px-2 py-1 rounded-full ${getStatusBadge(connector.status)}`}>
                {connector.status.toUpperCase()}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-600">
            <span className="bg-white bg-opacity-50 px-2 py-1 rounded font-semibold">{connector.protocol}</span>
            <span className="flex items-center gap-1">
              <Clock size={12} />
              {new Date(connector.lastSeen).toLocaleTimeString()}
            </span>
          </div>

          {connector.metadata && Object.keys(connector.metadata).length > 0 && (
            <div className="bg-white bg-opacity-40 rounded px-2 py-1 text-[10px] font-mono text-slate-700 max-h-12 overflow-hidden">
              {Object.entries(connector.metadata).map(([key, value]) => (
                <div key={key}>
                  {key}: {String(value)}
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
