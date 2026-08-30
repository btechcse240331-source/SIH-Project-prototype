import { Router, Response, Request } from 'express';
import { verifyJWT, requireRole, AuthenticatedRequest } from '../middleware/auth.js';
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
  const action = String(entry.action || 'AUDIT_EVENT').replace(/_/g, ' ').trim();
  const departmentCode = details.department_code || details.department || 'System';
  const field = details.field || details.field_name || details.attribute || 'record';

  if (entry.action === 'NAME_UPDATE_REQUESTED') {
    return `Identity → Name changed`;
  }

  if (entry.action === 'SYNC_RESOLUTION') {
    const status = details.status === 'updated' ? 'Change detected' : 'Verification required';
    return `${departmentCode} → ${status}`;
  }

  if (entry.action === 'APPLICATION_STATUS_UPDATED') {
    return `${departmentCode} → Application status updated`;
  }

  if (entry.action === 'CONFLICT_RESOLVED') {
    return `Admin → Conflict resolved for ${field}`;
  }

  if (entry.action === 'CONSENT_RESPONSE') {
    return `${departmentCode} → Consent ${details.granted ? 'granted' : 'denied'} for ${field}`;
  }

  return `${actor} → ${action}`;
}

// GET /api/audit/:citizenId
router.get('/:citizenId', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { citizenId } = req.params;

  if (req.citizen?.role !== 'admin' && req.citizen?.citizen_id !== citizenId) {
    return res.status(403).json({ error: 'Forbidden: Access denied to this audit trail' });
  }

  try {
    const pool = getPool();
    const [rows]: any = await pool.query(
      `SELECT id, actor, action, entity_type, entity_id, details, timestamp
       FROM audit_log
       WHERE entity_id = ? OR actor = ?
       ORDER BY timestamp DESC
       LIMIT 100`,
      [citizenId, citizenId]
    );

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
    console.error('Error fetching audit trail:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

export default router;
