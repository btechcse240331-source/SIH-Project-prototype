import { Router, Response } from 'express';
import { verifyJWT, AuthenticatedRequest } from '../middleware/auth.js';
import { getPool } from '../config/db.js';
import { processWorkflow } from '../services/workflowEngine.js';

const router = Router();

// GET /api/life-events (Fetch all life events and their affected services)
router.get('/', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const pool = getPool();
    const [rows]: any = await pool.query(`
      SELECT le.id as event_id, le.event_name, les.service_name, d.code as department_code, d.name as department_name
      FROM life_events le
      LEFT JOIN life_event_services les ON le.id = les.life_event_id
      LEFT JOIN departments d ON les.department_id = d.department_id
    `);

    // Group by life event
    const eventsMap: Record<number, { id: number; event_name: string; services: any[] }> = {};
    for (const row of rows) {
      if (!eventsMap[row.event_id]) {
        eventsMap[row.event_id] = {
          id: row.event_id,
          event_name: row.event_name,
          services: []
        };
      }
      if (row.service_name) {
        eventsMap[row.event_id].services.push({
          service_name: row.service_name,
          department_name: row.department_name,
          department_code: row.department_code
        });
      }
    }

    return res.json(Object.values(eventsMap));
  } catch (error: any) {
    console.error('Error fetching life events list:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// POST /api/life-events/:citizenId (Report a life event)
router.post('/:citizenId', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { citizenId } = req.params;
  const { eventId } = req.body;

  if (!eventId) {
    return res.status(400).json({ error: 'eventId is required' });
  }

  try {
    const pool = getPool();

    // 1. Fetch life event and its services
    const [events]: any = await pool.query('SELECT event_name FROM life_events WHERE id = ?', [eventId]);
    if (events.length === 0) {
      return res.status(404).json({ error: 'Life event not found' });
    }
    const eventName = events[0].event_name;

    const [services]: any = await pool.query(
      `SELECT les.department_id, les.service_name, d.code as department_code 
       FROM life_event_services les
       JOIN departments d ON les.department_id = d.department_id
       WHERE les.life_event_id = ?`,
      [eventId]
    );

    if (services.length === 0) {
      return res.status(400).json({ error: 'No affected services found for this life event' });
    }

    // Determine the field name to consent/sync
    let targetField = 'name';
    if (eventName === 'Change of Address') targetField = 'address';
    else if (eventName === 'Birth of Child') targetField = 'dob';
    else if (eventName === 'Retirement') targetField = 'income';

    const connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      // 2. Create the consent requests as "granted = true" since user consented inside the reporting wizard
      for (const service of services) {
        // Delete existing consent if present to avoid duplicate key issues
        await connection.query(
          'DELETE FROM consents WHERE citizen_id = ? AND department_id = ? AND field_name = ?',
          [citizenId, service.department_id, targetField]
        );

        await connection.query(
          `INSERT INTO consents (citizen_id, department_id, field_name, granted, purpose, expires_at) 
           VALUES (?, ?, ?, true, ?, NOW() + INTERVAL 30 DAY)`,
          [
            citizenId,
            service.department_id,
            targetField,
            `Coordinated Life-Event workflow update for ${eventName} (${service.service_name})`
          ]
        );
      }

      // 3. Create composite workflow
      const workflowName = `Life Event: ${eventName}`;
      const [wfResult]: any = await connection.query(
        'INSERT INTO workflows (citizen_id, name, status) VALUES (?, ?, ?)',
        [citizenId, workflowName, 'pending']
      );
      const workflowId = wfResult.insertId;

      // 4. Create workflow steps
      const stepsToInsert = services.map((s: any) => [
        workflowId,
        s.department_id,
        'pending',
        null
      ]);

      await connection.query(
        'INSERT INTO workflow_steps (workflow_id, department_id, status, response) VALUES ?',
        [stepsToInsert]
      );

      // 5. Log event reporting to audit logs
      await connection.query(
        'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
        [
          citizenId,
          'LIFE_EVENT_REPORTED',
          'workflow',
          workflowId.toString(),
          JSON.stringify({ event_name: eventName, affected_services_count: services.length })
        ]
      );

      await connection.commit();
      connection.release();

      // 6. Trigger workflow process orchestration
      processWorkflow(workflowId);

      return res.status(201).json({
        message: `Life event "${eventName}" reported successfully. Coordinated workflow initiated.`,
        workflow_id: workflowId,
        name: workflowName,
        status: 'pending'
      });

    } catch (txErr) {
      await connection.rollback();
      connection.release();
      throw txErr;
    }

  } catch (error: any) {
    console.error('Error reporting life event:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

export default router;

