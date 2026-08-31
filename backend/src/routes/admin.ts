import { Router, Response, Request } from 'express';
import { verifyJWT, requireRole } from '../middleware/auth.js';
import { getPool } from '../config/db.js';

const router = Router();

function parseDetails(details: any) {
  if (!details) return {};
  if (typeof details === 'string') {
    try {
      return JSON.parse(details);
    } catch {
      return {};
    }
  }
  return details;
}

function formatAuditMessage(entry: any) {
  const details = parseDetails(entry.details);
  const actor = entry.actor === 'SyncEngine' ? 'Integration Engine' : entry.actor;
  const departmentCode = details.department_code || details.department || 'System';
  const field = details.field || details.field_name || details.attribute || 'record';

  if (entry.action === 'NAME_UPDATE_REQUESTED') return 'Identity → Name changed';
  if (entry.action === 'SYNC_RESOLUTION') return `${departmentCode} → ${details.status === 'updated' ? 'Change detected' : 'Verification required'}`;
  if (entry.action === 'CONFLICT_RESOLVED') return `Admin → Conflict resolved for ${field}`;
  if (entry.action === 'APPLICATION_STATUS_UPDATED') return `${departmentCode} → Application status updated`;
  return `${actor} → ${entry.action.replace(/_/g, ' ')}`;
}

// GET /api/admin/audit
router.get('/audit', verifyJWT, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const { department, from, to, citizenId } = req.query as {
      department?: string;
      from?: string;
      to?: string;
      citizenId?: string;
    };

    const pool = getPool();
    let query = 'SELECT id, actor, action, entity_type, entity_id, details, timestamp FROM audit_log WHERE 1 = 1';
    const params: any[] = [];

    if (department) {
      query += ' AND (JSON_EXTRACT(details, "$.department_code") = ? OR JSON_EXTRACT(details, "$.department") = ? OR JSON_SEARCH(details, "one", ?) IS NOT NULL)';
      params.push(department, department, department);
    }

    if (citizenId) {
      query += ' AND (entity_id = ? OR actor = ?)';
      params.push(citizenId, citizenId);
    }

    if (from) {
      query += ' AND timestamp >= ?';
      params.push(from);
    }

    if (to) {
      query += ' AND timestamp <= ?';
      params.push(to);
    }

    query += ' ORDER BY timestamp DESC LIMIT 200';

    const [rows]: any = await pool.query(query, params);

    const events = rows.map((row: any) => ({
      id: row.id,
      actor: row.actor,
      action: row.action,
      entity_type: row.entity_type,
      entity_id: row.entity_id,
      timestamp: row.timestamp,
      details: parseDetails(row.details),
      message: formatAuditMessage(row)
    }));

    return res.json(events);
  } catch (error: any) {
    console.error('Error fetching admin audit log:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// GET /api/admin/dashboard (Admin Interoperability Metrics Dashboard)
router.get('/dashboard', verifyJWT, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const pool = getPool();

    // 1. Fetch connected systems (departments count and list)
    const [depts]: any = await pool.query('SELECT department_id, name, code FROM departments');
    const connectedSystems = depts.length;

    const departmentsList = await Promise.all(
      depts.map(async (dept: any) => {
        const deptKey = dept.code.toLowerCase();

        const [gatewayRequests]: any = await pool.query(
          "SELECT COUNT(*) AS requests FROM audit_log WHERE entity_type = 'gateway_route' AND entity_id LIKE ?",
          [`${deptKey}/%`]
        );

        const [failedRows]: any = await pool.query(
          `SELECT COUNT(*) AS failed
           FROM failed_requests fr
           JOIN departments d ON d.department_id = fr.department_id
           WHERE d.code = ?`,
          [dept.code]
        );

        const requests = Number(gatewayRequests[0]?.requests || 0);
        const failed = Number(failedRows[0]?.failed || 0);
        const success = Math.max(requests - failed, 0);

        let status: 'green' | 'yellow' | 'red' = 'green';
        if (requests > 0) {
          const failureRate = failed / requests;
          if (failureRate > 0.1) {
            status = 'red';
          } else if (failed > 0) {
            status = 'yellow';
          }
        }

        return {
          code: dept.code,
          name: dept.name,
          requests,
          success,
          failed,
          averageLatencyMs: 0,
          status
        };
      })
    );

    const requestsToday = departmentsList.reduce((sum, dept) => sum + dept.requests, 0);
    const successCount = departmentsList.reduce((sum, dept) => sum + dept.success, 0);
    const failCount = departmentsList.reduce((sum, dept) => sum + dept.failed, 0);

    // Calculate overall API health %
    const overallApiHealthPercent = requestsToday > 0 
      ? Math.round((successCount / requestsToday) * 100) 
      : 100;

    // 2. Fetch and process SLA Breaches (created > 30 seconds ago, still pending/processing)
    const [breachedApps]: any = await pool.query(`
      SELECT a.application_id as id, a.citizen_id, a.service_name, a.created_at, d.name as department_name, d.code as department_code
      FROM applications a
      JOIN departments d ON a.department_id = d.department_id
      WHERE a.status IN ('submitted', 'processing', 'verification')
        AND a.created_at < NOW() - INTERVAL 30 SECOND
    `);

    const [breachedSteps]: any = await pool.query(`
      SELECT ws.id, w.citizen_id, w.name as service_name, ws.created_at, d.name as department_name, d.code as department_code
      FROM workflow_steps ws
      JOIN workflows w ON ws.workflow_id = w.id
      JOIN departments d ON ws.department_id = d.department_id
      WHERE ws.status IN ('pending', 'processing')
        AND ws.created_at < NOW() - INTERVAL 30 SECOND
    `);

    const breachedItems: any[] = [];
    const allBreaches = [
      ...breachedApps.map((b: any) => ({ ...b, type: 'application' })),
      ...breachedSteps.map((b: any) => ({ ...b, type: 'workflow_step' }))
    ];

    for (const item of allBreaches) {
      // Check if audit log already exists
      const [existingLogs]: any = await pool.query(
        "SELECT id FROM audit_log WHERE action = 'SLA_BREACHED' AND entity_type = ? AND entity_id = ?",
        [item.type, item.id.toString()]
      );

      if (existingLogs.length === 0) {
        // Insert audit log
        await pool.query(
          "INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)",
          [
            'SYSTEM',
            'SLA_BREACHED',
            item.type,
            item.id.toString(),
            JSON.stringify({
              service_name: item.service_name,
              department_code: item.department_code,
              created_at: item.created_at
            })
          ]
        );

        // Send notification to citizen
        const escMsg = `⚠️ SLA breach detected: The step "${item.service_name}" in ${item.department_code} registry exceeded target resolution time. Escalated to MahaSetu admin supervisor.`;
        await pool.query(
          "INSERT INTO notifications (citizen_id, message, channel) VALUES (?, ?, 'inapp')",
          [item.citizen_id, escMsg]
        );
      }

      breachedItems.push({
        id: item.id,
        type: item.type,
        serviceName: item.service_name,
        departmentName: item.department_name,
        departmentCode: item.department_code,
        createdAt: item.created_at
      });
    }

    return res.json({
      connectedSystems,
      overallApiHealthPercent,
      requestsToday,
      successCount,
      failCount,
      departments: departmentsList,
      slaBreachedCount: breachedItems.length,
      breachedItems
    });

  } catch (error: any) {
    console.error('Error fetching admin dashboard metrics:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// POST /api/admin/reset-demo (Reset database and seed demo values)
router.post('/reset-demo', verifyJWT, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const { seedDemoData } = await import('../config/db.js');
    await seedDemoData();
    return res.json({ message: 'Database reset and seeded with fresh demo data successfully!' });
  } catch (error: any) {
    console.error('Error resetting demo database:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// GET /api/admin/failed-requests (Get failed transactions retry queue)
router.get('/failed-requests', verifyJWT, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const pool = getPool();
    const [rows]: any = await pool.query(`
      SELECT fr.id, fr.citizen_id, fr.payload, fr.retry_count, fr.status, fr.created_at, fr.updated_at,
             c.name as citizen_name, d.name as department_name, d.code as department_code
      FROM failed_requests fr
      JOIN citizens c ON fr.citizen_id = c.citizen_id
      JOIN departments d ON fr.department_id = d.department_id
      ORDER BY fr.created_at DESC
    `);
    
    // Parse payloads
    const mapped = rows.map((r: any) => ({
      ...r,
      payload: typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload
    }));
    
    return res.json(mapped);
  } catch (error: any) {
    console.error('Error fetching failed requests:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// POST /api/admin/failed-requests/:id/retry (Manual retry handler)
router.post('/failed-requests/:id/retry', verifyJWT, requireRole(['admin']), async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const pool = getPool();
    const [rows]: any = await pool.query('SELECT * FROM failed_requests WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Failed request not found' });
    }
    const record = rows[0];

    // Transition state
    await pool.query('UPDATE failed_requests SET status = "retrying", retry_count = retry_count + 1 WHERE id = ?', [id]);

    // Simulated network sync delay
    await new Promise(r => setTimeout(r, 1200));

    // Transition to completed
    await pool.query('UPDATE failed_requests SET status = "completed" WHERE id = ?', [id]);

    // Add audit log
    await pool.query(
      'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [
        'admin',
        'RETRY_FAILED_REQUEST',
        'failed_request',
        id.toString(),
        JSON.stringify({ citizen_id: record.citizen_id, department_id: record.department_id })
      ]
    );

    return res.json({
      message: 'Request processed and synchronized to target node registry successfully.',
      status: 'completed',
      failed_request_id: id
    });
  } catch (error: any) {
    console.error('Error retrying failed request:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

export default router;
