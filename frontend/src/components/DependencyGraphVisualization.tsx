import { Database, Server, Zap } from 'lucide-react';

interface DependencyNode {
  id: string;
  label: string;
  type: string;
}

interface DependencyEdge {
  source: string;
  target: string;
  label: string;
}

interface Props {
  nodes?: DependencyNode[];
  edges?: DependencyEdge[];
}

export function DependencyGraphVisualization({ nodes = [], edges = [] }: Props) {
  const getNodeColor = (type: string) => {
    switch (type) {
      case 'department':
        return 'bg-blue-100 text-blue-900 border-blue-300';
      case 'service':
        return 'bg-emerald-100 text-emerald-900 border-emerald-300';
      case 'attribute':
        return 'bg-amber-100 text-amber-900 border-amber-300';
      default:
        return 'bg-slate-100 text-slate-900 border-slate-300';
    }
  };

  const getNodeIcon = (type: string) => {
    switch (type) {
      case 'department':
        return <Server size={14} />;
      case 'service':
        return <Database size={14} />;
      case 'attribute':
        return <Zap size={14} />;
      default:
        return null;
    }
  };

  if (nodes.length === 0) {
    return (
      <div className="bg-slate-50 border border-slate-200 rounded-lg p-8 text-center">
        <p className="text-slate-500 text-sm">No dependency relationships configured.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Graph Layout */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 min-h-64 overflow-x-auto">
        <div className="inline-flex gap-4 pb-4">
          {/* Render departments on left */}
          <div className="flex flex-col gap-3 justify-center">
            {nodes
              .filter((n) => n.type === 'department')
              .map((node) => (
                <div
                  key={node.id}
                  className={`px-3 py-2 rounded-lg border-2 font-semibold text-xs flex items-center gap-2 whitespace-nowrap shadow-sm ${getNodeColor(
                    node.type
                  )}`}
                >
                  {getNodeIcon(node.type)}
                  {node.label}
                </div>
              ))}
          </div>

          {/* Arrow spacing */}
          <div className="w-12 flex items-center justify-center text-slate-300">→</div>

          {/* Services in middle */}
          <div className="flex flex-col gap-3 justify-center">
            {nodes
              .filter((n) => n.type === 'service')
              .map((node) => (
                <div
                  key={node.id}
                  className={`px-3 py-2 rounded-lg border-2 font-semibold text-xs flex items-center gap-2 whitespace-nowrap shadow-sm ${getNodeColor(
                    node.type
                  )}`}
                >
                  {getNodeIcon(node.type)}
                  {node.label}
                </div>
              ))}
          </div>

          {/* Arrow spacing */}
          <div className="w-12 flex items-center justify-center text-slate-300">→</div>

          {/* Attributes on right */}
          <div className="flex flex-col gap-3 justify-center">
            {nodes
              .filter((n) => n.type === 'attribute')
              .map((node) => (
                <div
                  key={node.id}
                  className={`px-3 py-2 rounded-lg border-2 font-semibold text-xs flex items-center gap-2 whitespace-nowrap shadow-sm ${getNodeColor(
                    node.type
                  )}`}
                >
                  {getNodeIcon(node.type)}
                  {node.label}
                </div>
              ))}
          </div>
        </div>
      </div>

      {/* Edge Legend */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 text-center">
          <p className="font-semibold text-slate-700">Total Nodes</p>
          <p className="text-lg font-bold text-blue-900">{nodes.length}</p>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 text-center">
          <p className="font-semibold text-slate-700">Dependencies</p>
          <p className="text-lg font-bold text-emerald-900">{edges.length}</p>
        </div>
      </div>
    </div>
  );
}
