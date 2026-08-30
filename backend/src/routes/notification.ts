import { Router, Response, Request } from 'express';
import { verifyJWT, AuthenticatedRequest } from '../middleware/auth.js';
import { getPool } from '../config/db.js';

const router = Router();

// GET /api/notifications/:citizenId (Fetch notifications for a citizen)
router.get('/:citizenId', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { citizenId } = req.params;

  if (req.citizen?.role !== 'admin' && req.citizen?.citizen_id !== citizenId) {
    return res.status(403).json({ error: 'Forbidden: Access denied to these notifications' });
  }

  try {
    const pool = getPool();

    const [notifications]: any = await pool.query(
      'SELECT id, citizen_id, message, channel, read_status, created_at FROM notifications WHERE citizen_id = ? ORDER BY created_at DESC LIMIT 50',
      [citizenId]
    );

    return res.json(notifications);

  } catch (error: any) {
    console.error('Error fetching notifications:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// PATCH /api/notifications/:id/read (Mark a notification as read)
router.patch('/:id/read', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const citizenId = req.citizen?.citizen_id;

  if (!citizenId) {
    return res.status(401).json({ error: 'Unauthorized: Citizen context missing' });
  }

  try {
    const pool = getPool();

    // Verify ownership and update status
    const [result]: any = await pool.query(
      'UPDATE notifications SET read_status = true WHERE id = ? AND citizen_id = ?',
      [id, citizenId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Notification not found or access denied' });
    }

    return res.json({ message: 'Notification marked as read' });

  } catch (error: any) {
    console.error('Error marking notification as read:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

export default router;

