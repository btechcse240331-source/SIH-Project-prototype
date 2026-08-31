export type ConnectorProtocol = 'REST' | 'SOAP' | 'DATABASE' | 'FILE' | 'JSON' | 'XML';

export interface IConnector {
  id: string;
  name: string;
  protocol: ConnectorProtocol;
  status: 'healthy' | 'warning' | 'critical';
  endpoint: string;
  lastSeen: string;
  metadata?: Record<string, any>;
}

export interface IInteropEvent {
  id?: string;
  type: string;
  source: string;
  actor: string;
  payload: Record<string, any>;
  severity: 'info' | 'warning' | 'critical';
  createdAt?: string;
}

export interface IDependencyGraphNode {
  id: string;
  label: string;
  type: 'department' | 'attribute' | 'service';
}

export interface IDependencyGraphEdge {
  source: string;
  target: string;
  label: string;
}

export interface IConsentSummary {
  total: number;
  granted: number;
  denied: number;
  activeDepartments: string[];
}

export function registerConnector(connector: IConnector, registry: Map<string, IConnector> = new Map()) {
  registry.set(connector.id, connector);
  return registry;
}

export function listConnectors(registry: Map<string, IConnector> = new Map()) {
  return Array.from(registry.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export function emitInteroperabilityEvent(
  event: Omit<IInteropEvent, 'id' | 'createdAt'>,
  eventStore: IInteropEvent[] = []
) {
  const enriched: IInteropEvent = {
    ...event,
    id: `${event.type}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
    createdAt: new Date().toISOString()
  };
  eventStore.unshift(enriched);
  return enriched;
}

export function listRecentEvents(eventStore: IInteropEvent[] = [], limit = 20) {
  return eventStore.slice(0, limit);
}

export function buildDependencyGraph(items: Array<{ attribute_name: string; service_name: string; department_code: string }>) {
  const nodes: IDependencyGraphNode[] = [];
  const edges: IDependencyGraphEdge[] = [];
  const nodeMap = new Map<string, IDependencyGraphNode>();

  for (const item of items) {
    const deptKey = `dept:${item.department_code}`;
    const attrKey = `attr:${item.attribute_name}`;
    const serviceKey = `svc:${item.service_name}`;

    if (!nodeMap.has(deptKey)) {
      nodeMap.set(deptKey, { id: deptKey, label: item.department_code, type: 'department' });
    }
    if (!nodeMap.has(attrKey)) {
      nodeMap.set(attrKey, { id: attrKey, label: item.attribute_name, type: 'attribute' });
    }
    if (!nodeMap.has(serviceKey)) {
      nodeMap.set(serviceKey, { id: serviceKey, label: item.service_name, type: 'service' });
    }

    edges.push({ source: deptKey, target: serviceKey, label: 'provides' });
    edges.push({ source: serviceKey, target: attrKey, label: 'depends_on' });
  }

  return {
    nodes: Array.from(nodeMap.values()),
    edges
  };
}

export function summarizeConsentMatrix(
  rows: Array<{ field_name: string; granted: boolean | null; purpose?: string; department_code?: string }>
): IConsentSummary {
  const activeDepartments = new Set<string>();
  let granted = 0;
  let denied = 0;

  for (const row of rows) {
    if (row.department_code) activeDepartments.add(row.department_code);
    if (row.granted === true) granted += 1;
    if (row.granted === false) denied += 1;
  }

  return {
    total: rows.length,
    granted,
    denied,
    activeDepartments: Array.from(activeDepartments)
  };
}
