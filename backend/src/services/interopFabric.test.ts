import test from 'node:test';
import assert from 'node:assert/strict';
import {
  registerConnector,
  listConnectors,
  emitInteroperabilityEvent,
  listRecentEvents,
  buildDependencyGraph,
  summarizeConsentMatrix
} from './interopFabric.js';

test('registerConnector adds a connector with protocol metadata', () => {
  const registry = new Map();
  registerConnector({
    id: 'connector-1',
    name: 'Revenue DB',
    protocol: 'DATABASE',
    status: 'healthy',
    endpoint: 'db://revenue',
    lastSeen: new Date().toISOString(),
    metadata: { database: 'mahasetu_revenue' }
  }, registry);

  const connectors = listConnectors(registry);
  assert.equal(connectors.length, 1);
  assert.equal(connectors[0].protocol, 'DATABASE');
  assert.equal(connectors[0].name, 'Revenue DB');
});

test('emitInteroperabilityEvent records event details in order', () => {
  const events: any[] = [];
  emitInteroperabilityEvent({
    type: 'WORKFLOW_UPDATED',
    source: 'workflow-engine',
    actor: 'SYSTEM',
    payload: { workflowId: 42 },
    severity: 'info'
  }, events);

  const recent = listRecentEvents(events, 10);
  assert.equal(recent.length, 1);
  assert.equal(recent[0].type, 'WORKFLOW_UPDATED');
  assert.equal(recent[0].source, 'workflow-engine');
});

test('buildDependencyGraph produces nodes and edges for a service dependency model', () => {
  const graph = buildDependencyGraph([
    { attribute_name: 'income', service_name: 'Scholarship', department_code: 'WELFARE' },
    { attribute_name: 'income', service_name: 'Tax Relief', department_code: 'REVENUE' }
  ]);

  assert.equal(graph.nodes.length, 5);
  assert.equal(graph.edges.length, 4);
  assert.equal(graph.nodes.some((node) => node.type === 'department'), true);
  assert.equal(graph.nodes.some((node) => node.type === 'service'), true);
  assert.equal(graph.nodes.some((node) => node.type === 'attribute'), true);
});

test('summarizeConsentMatrix calculates active and denied consent totals', () => {
  const summary = summarizeConsentMatrix([
    { field_name: 'income', granted: true, purpose: 'Scholarship', department_code: 'WELFARE' },
    { field_name: 'name', granted: false, purpose: 'Identity Check', department_code: 'IDENTITY' },
    { field_name: 'address', granted: true, purpose: 'Address Verification', department_code: 'MUNICIPAL' }
  ]);

  assert.equal(summary.total, 3);
  assert.equal(summary.granted, 2);
  assert.equal(summary.denied, 1);
});
