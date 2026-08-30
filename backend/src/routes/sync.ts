import { Router, Response } from 'express';
import { verifyJWT, AuthenticatedRequest } from '../middleware/auth.js';
import { getPool } from '../config/db.js';

const router = Router();

// GET /api/sync-status/:citizenId
router.get('/:citizenId', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { citizenId } = req.params;

  // Access control: citizens can only access their own sync statuses
  if (req.citizen?.role !== 'admin' && req.citizen?.citizen_id !== citizenId) {
    return res.status(403).json({ error: 'Forbidden: Access denied to sync status' });
  }

  try {
    const pool = getPool();

    // Query all department update requests for this citizen
    const [requests]: any = await pool.query(
      `SELECT r.id, r.field_name, r.new_value, r.status, r.updated_at, d.name as department_name, d.code as department_code 
       FROM dept_update_requests r 
       JOIN departments d ON r.department_id = d.department_id 
       WHERE r.citizen_id = ? 
       ORDER BY r.id DESC`,
      [citizenId]
    );

    return res.json(requests);

  } catch (error: any) {
    console.error('Error fetching sync status:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

export default router;

