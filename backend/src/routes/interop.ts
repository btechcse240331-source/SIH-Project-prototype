import { Router, Request, Response } from 'express';
import { verifyJWT, requireRole } from '../middleware/auth.js';
import { getPool } from '../config/db.js';
import {
  registerConnector,
  listConnectors,
  emitInteroperabilityEvent,
  listRecentEvents,
  buildDependencyGraph,
  summarizeConsentMatrix
} from '../services/interopFabric.js';

const router = Router();

const connectorRegistry = new Map<string, any>();
const eventStore: any[] = [];

router.get('/connectors', verifyJWT, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const pool = getPool();
    const [rows]: any = await pool.query('SELECT department_id, name, code FROM departments');

    rows.forEach((dept: any) => {
      const connectorId = `dept-${dept.code.toLowerCase()}`;
      if (!connectorRegistry.has(connectorId)) {
        registerConnector({
          id: connectorId,
          name: `${dept.name} Registry`,
          protocol: 'REST',
          status: 'healthy',
          endpoint: `/api/department/${dept.code}`,
          lastSeen: new Date().toISOString(),
          metadata: { departmentCode: dept.code, departmentId: dept.department_id }
        }, connectorRegistry);
      }
    });

    return res.json(listConnectors(connectorRegistry));
  } catch (error: any) {
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

router.post('/connectors/register', verifyJWT, requireRole(['admin']), async (req: Request, res: Response) => {
  const { id, name, protocol, status, endpoint, metadata } = req.body;

  if (!id || !name || !protocol || !endpoint) {
    return res.status(400).json({ error: 'id, name, protocol, and endpoint are required' });
  }

  const connector = {
    id,
    name,
    protocol,
    status: status || 'healthy',
    endpoint,
    lastSeen: new Date().toISOString(),
    metadata: metadata || {}
  };

  registerConnector(connector, connectorRegistry);
  emitInteroperabilityEvent({
    type: 'CONNECTOR_REGISTERED',
    source: 'interop-admin',
    actor: 'admin',
    payload: { id, name, protocol },
    severity: 'info'
  }, eventStore);

  return res.status(201).json({ message: 'Connector registered', connector });
});

router.get('/events', verifyJWT, requireRole(['admin']), async (req: Request, res: Response) => {
  return res.json(listRecentEvents(eventStore, 20));
});

router.post('/events', verifyJWT, requireRole(['admin']), async (req: Request, res: Response) => {
  const { type, source, actor, payload, severity } = req.body;

  if (!type || !source || !actor) {
    return res.status(400).json({ error: 'type, source, and actor are required' });
  }

  const event = emitInteroperabilityEvent({
    type,
    source,
    actor,
    payload: payload || {},
    severity: severity || 'info'
  }, eventStore);

  return res.status(201).json(event);
});

router.get('/dependency-graph', verifyJWT, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const pool = getPool();
    const [rows]: any = await pool.query(`
      SELECT sd.attribute_name, sd.service_name, d.code AS department_code
      FROM service_dependencies sd
      JOIN departments d ON sd.department_id = d.department_id
      WHERE sd.is_dependent = true
      ORDER BY sd.attribute_name, d.code
    `);

    return res.json(buildDependencyGraph(rows));
  } catch (error: any) {
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

router.get('/consent-matrix', verifyJWT, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const pool = getPool();
    const [rows]: any = await pool.query(`
      SELECT c.field_name, c.granted, c.purpose, d.code AS department_code
      FROM consents c
      JOIN departments d ON c.department_id = d.department_id
      ORDER BY c.granted_at DESC
    `);

    return res.json(summarizeConsentMatrix(rows));
  } catch (error: any) {
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

export default router;
