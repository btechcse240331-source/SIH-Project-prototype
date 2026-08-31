import { CheckCircle, XCircle, HelpCircle, Users } from 'lucide-react';

interface ConsentSummary {
  total: number;
  granted: number;
  denied: number;
  activeDepartments: string[];
}

interface Props {
  data?: ConsentSummary | null;
}

export function ConsentMatrixDashboard({ data }: Props) {
  if (!data) {
    return (
      <div className="bg-slate-50 border border-slate-200 rounded-lg p-8 text-center">
        <Users size={24} className="text-slate-400 mx-auto mb-2" />
        <p className="text-slate-500 text-sm">No consent data available.</p>
      </div>
    );
  }

  const grantedPercent = data.total > 0 ? Math.round((data.granted / data.total) * 100) : 0;
  const deniedPercent = data.total > 0 ? Math.round((data.denied / data.total) * 100) : 0;
  const pendingCount = data.total - data.granted - data.denied;
  const pendingPercent = data.total > 0 ? Math.round((pendingCount / data.total) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-center">
          <div className="flex items-center justify-center gap-1 mb-1">
            <CheckCircle size={14} className="text-emerald-600" />
            <span className="text-xs font-bold text-emerald-900">Granted</span>
          </div>
          <p className="text-2xl font-bold text-emerald-900">{data.granted}</p>
          <p className="text-[10px] text-emerald-700">{grantedPercent}% of total</p>
        </div>

        <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-center">
          <div className="flex items-center justify-center gap-1 mb-1">
            <XCircle size={14} className="text-red-600" />
            <span className="text-xs font-bold text-red-900">Denied</span>
          </div>
          <p className="text-2xl font-bold text-red-900">{data.denied}</p>
          <p className="text-[10px] text-red-700">{deniedPercent}% of total</p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-center">
          <div className="flex items-center justify-center gap-1 mb-1">
            <HelpCircle size={14} className="text-slate-600" />
            <span className="text-xs font-bold text-slate-900">Pending</span>
          </div>
          <p className="text-2xl font-bold text-slate-900">{pendingCount}</p>
          <p className="text-[10px] text-slate-600">{pendingPercent}% of total</p>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-slate-700">Consent Status Distribution</span>
          <span className="text-slate-500">{data.total} total</span>
        </div>
        <div className="flex gap-1 h-6 rounded-full overflow-hidden bg-slate-100">
          {grantedPercent > 0 && (
            <div
              className="bg-emerald-500 flex items-center justify-center"
              style={{ width: `${grantedPercent}%` }}
            >
              {grantedPercent > 15 && <span className="text-[10px] font-bold text-white">{grantedPercent}%</span>}
            </div>
          )}
          {deniedPercent > 0 && (
            <div
              className="bg-red-500 flex items-center justify-center"
              style={{ width: `${deniedPercent}%` }}
            >
              {deniedPercent > 15 && <span className="text-[10px] font-bold text-white">{deniedPercent}%</span>}
            </div>
          )}
          {pendingPercent > 0 && (
            <div
              className="bg-slate-300 flex items-center justify-center"
              style={{ width: `${pendingPercent}%` }}
            >
              {pendingPercent > 15 && <span className="text-[10px] font-bold text-slate-700">{pendingPercent}%</span>}
            </div>
          )}
        </div>
      </div>

      {/* Active Departments */}
      {data.activeDepartments.length > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
          <h4 className="text-xs font-bold text-blue-900 mb-2">Active Departments</h4>
          <div className="flex flex-wrap gap-2">
            {data.activeDepartments.map((dept) => (
              <span
                key={dept}
                className="bg-blue-100 text-blue-800 text-xs font-semibold px-2 py-1 rounded-full"
              >
                {dept}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
