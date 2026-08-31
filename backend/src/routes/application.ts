import { Router, Response } from 'express';
import { verifyJWT, requireRole, AuthenticatedRequest } from '../middleware/auth.js';
import { getPool } from '../config/db.js';

const router = Router();

// POST /api/applications (Citizen submits a new application)
router.post('/', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { serviceName, departmentId, payload } = req.body;
  const citizenId = req.citizen?.citizen_id;

  if (!citizenId) {
    return res.status(401).json({ error: 'Unauthorized: User session not found' });
  }

  if (!serviceName || !departmentId) {
    return res.status(400).json({ error: 'serviceName and departmentId are required' });
  }

  try {
    const pool = getPool();

    // Verify department exists
    const [depts]: any = await pool.query(
      'SELECT name FROM departments WHERE department_id = ?',
      [departmentId]
    );

    if (depts.length === 0) {
      return res.status(404).json({ error: 'Department not found' });
    }

    // Insert new application with payload JSON
    const [result]: any = await pool.query(
      'INSERT INTO applications (citizen_id, department_id, service_name, status, payload) VALUES (?, ?, ?, ?, ?)',
      [citizenId, departmentId, serviceName, 'submitted', payload ? JSON.stringify(payload) : null]
    );

    // Log to audit log
    await pool.query(
      'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [
        citizenId,
        'APPLICATION_SUBMITTED',
        'application',
        result.insertId.toString(),
        JSON.stringify({ service_name: serviceName, department_id: departmentId })
      ]
    );

    return res.status(201).json({
      message: 'Application submitted successfully',
      application_id: result.insertId,
      citizen_id: citizenId,
      department_id: departmentId,
      service_name: serviceName,
      status: 'submitted',
      payload
    });

  } catch (error: any) {
    console.error('Error creating application:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// GET /api/applications/:citizenId (List citizen applications)
router.get('/:citizenId', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { citizenId } = req.params;

  if (req.citizen?.role !== 'admin' && req.citizen?.citizen_id !== citizenId) {
    return res.status(403).json({ error: 'Forbidden: Access denied to application records' });
  }

  try {
    const pool = getPool();

    const [applications]: any = await pool.query(
      `SELECT a.application_id, a.service_name, a.status, a.created_at, a.updated_at, a.payload,
              d.name as department_name, d.code as department_code 
       FROM applications a 
       JOIN departments d ON a.department_id = d.department_id 
       WHERE a.citizen_id = ? 
       ORDER BY a.created_at DESC`,
      [citizenId]
    );

    return res.json(applications);

  } catch (error: any) {
    console.error('Error fetching applications:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// PATCH /api/applications/:id/status (Update application status - admin/dept_officer only)
router.patch('/:id/status', verifyJWT, requireRole(['admin', 'dept_officer']), async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { status } = req.body;
  const actor = req.citizen?.citizen_id || 'System';

  const validStatuses = ['submitted', 'processing', 'verification', 'approved', 'completed', 'rejected'];

  if (!status || !validStatuses.includes(status)) {
    return res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
  }

  try {
    const pool = getPool();

    // 1. Fetch current application details
    const [apps]: any = await pool.query(
      'SELECT citizen_id, service_name, status FROM applications WHERE application_id = ?',
      [id]
    );

    if (apps.length === 0) {
      return res.status(404).json({ error: 'Application not found' });
    }

    const app = apps[0];
    const oldStatus = app.status;

    if (oldStatus === status) {
      return res.status(400).json({ error: 'New status must be different from current status' });
    }

    // 2. Perform updates in a transaction
    const connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      // Update status
      await connection.query(
        'UPDATE applications SET status = ? WHERE application_id = ?',
        [status, id]
      );

      // Create a notification for the citizen
      const notifMessage = `Your application #${id} for "${app.service_name}" has been updated to "${status.toUpperCase()}".`;
      await connection.query(
        'INSERT INTO notifications (citizen_id, message, channel, read_status) VALUES (?, ?, ?, ?)',
        [app.citizen_id, notifMessage, 'inapp', false]
      );

      // Write audit log entry
      await connection.query(
        'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
        [
          actor,
          'APPLICATION_STATUS_UPDATED',
          'application',
          id.toString(),
          JSON.stringify({ old_status: oldStatus, new_status: status })
        ]
      );

      await connection.commit();
      connection.release();

      return res.json({
        message: 'Application status updated successfully',
        application_id: id,
        old_status: oldStatus,
        new_status: status
      });

    } catch (txErr) {
      await connection.rollback();
      connection.release();
      throw txErr;
    }

  } catch (error: any) {
    console.error('Error updating application status:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

export default router;

