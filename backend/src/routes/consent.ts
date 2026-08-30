import { Router, Request, Response } from 'express';
import { verifyJWT, AuthenticatedRequest } from '../middleware/auth.js';
import { getPool } from '../config/db.js';

const router = Router();

async function checkAndLogExpiredConsents(citizenId: string) {
  const pool = getPool();
  try {
    const [expiredConsents]: any = await pool.query(
      `SELECT id, department_id, field_name 
       FROM consents 
       WHERE citizen_id = ? AND granted = true AND revoked = false AND expires_at IS NOT NULL AND expires_at < NOW()`,
      [citizenId]
    );

    for (const consent of expiredConsents) {
      await pool.query(
        'UPDATE consents SET revoked = true, revoked_at = NOW() WHERE id = ?',
        [consent.id]
      );

      await pool.query(
        'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
        [
          'SYSTEM',
          'CONSENT_EXPIRED',
          'consent',
          consent.id.toString(),
          JSON.stringify({ field_name: consent.field_name, department_id: consent.department_id, expires_at: new Date() })
        ]
      );

      await pool.query(
        'INSERT INTO notifications (citizen_id, message, channel) VALUES (?, ?, ?)',
        [
          citizenId,
          `Data sharing consent for field "${consent.field_name}" has expired.`,
          'inapp'
        ]
      );
    }
  } catch (error) {
    console.error('Error auto-expiring consents:', error);
  }
}

// POST /api/consent/request (Simulates a department requesting access to citizen records)
router.post('/request', async (req: Request, res: Response) => {
  const { citizenId, departmentCode, fields, purpose } = req.body;

  if (!citizenId || !departmentCode || !fields || !Array.isArray(fields) || !purpose) {
    return res.status(400).json({ error: 'citizenId, departmentCode, fields (array), and purpose are required' });
  }

  try {
    const pool = getPool();

    // Fetch department_id
    const [depts]: any = await pool.query(
      'SELECT department_id FROM departments WHERE code = ?',
      [departmentCode]
    );

    if (depts.length === 0) {
      return res.status(404).json({ error: 'Department code not found' });
    }

    const departmentId = depts[0].department_id;

    // Create pending consent rows (granted = NULL)
    const recordsToInsert = fields.map((field: string) => [
      citizenId,
      departmentId,
      field.toLowerCase(),
      null, // granted is NULL (pending)
      purpose,
      null, // granted_at
      null  // expires_at
    ]);

    await pool.query(
      'INSERT INTO consents (citizen_id, department_id, field_name, granted, purpose, granted_at, expires_at) VALUES ?',
      [recordsToInsert]
    );

    return res.status(201).json({
      message: 'Consent requests registered successfully',
      citizen_id: citizenId,
      department_code: departmentCode,
      fields,
      purpose
    });

  } catch (error: any) {
    console.error('Error requesting consent:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// POST /api/consent/respond (Citizen grants/denies pending consents)
router.post('/respond', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { citizenId, departmentCode, purpose, responses } = req.body;
  const loggedInCitizenId = req.citizen?.citizen_id;

  if (req.citizen?.role !== 'admin' && loggedInCitizenId !== citizenId) {
    return res.status(403).json({ error: 'Forbidden: Access denied' });
  }

  if (!citizenId || !departmentCode || !purpose || !responses || typeof responses !== 'object') {
    return res.status(400).json({ error: 'citizenId, departmentCode, purpose, and responses (object) are required' });
  }

  try {
    const pool = getPool();

    // Fetch department_id
    const [depts]: any = await pool.query(
      'SELECT department_id FROM departments WHERE code = ?',
      [departmentCode]
    );

    if (depts.length === 0) {
      return res.status(404).json({ error: 'Department code not found' });
    }

    const departmentId = depts[0].department_id;

    // Process each field response in a single transaction
    const connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      for (const fieldName of Object.keys(responses)) {
        const isGranted = !!responses[fieldName];

        // 30 days expiry by default if granted
        const expiresAt = isGranted ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) : null;

        await connection.query(
          `UPDATE consents 
           SET granted = ?, granted_at = NOW(), expires_at = ? 
           WHERE citizen_id = ? AND department_id = ? AND purpose = ? AND field_name = ? AND granted IS NULL`,
          [isGranted, expiresAt, citizenId, departmentId, purpose, fieldName.toLowerCase()]
        );

        // Log response to audit_log
        await connection.query(
          'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
          [
            citizenId,
            isGranted ? 'CONSENT_GRANTED' : 'CONSENT_DENIED',
            'consent',
            citizenId,
            JSON.stringify({ department_code: departmentCode, purpose, field: fieldName })
          ]
        );
      }

      await connection.commit();
      connection.release();

      return res.json({ message: 'Consent responses saved successfully' });
    } catch (txErr) {
      await connection.rollback();
      connection.release();
      throw txErr;
    }

  } catch (error: any) {
    console.error('Error responding to consent:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// GET /api/consent/pending/:citizenId
router.get('/pending/:citizenId', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { citizenId } = req.params;

  if (req.citizen?.role !== 'admin' && req.citizen?.citizen_id !== citizenId) {
    return res.status(403).json({ error: 'Forbidden: Access denied' });
  }

  try {
    const pool = getPool();
    await checkAndLogExpiredConsents(citizenId);

    // Query pending consents
    const [rows]: any = await pool.query(
      `SELECT c.id, c.field_name, c.purpose, d.name as department_name, d.code as department_code 
       FROM consents c 
       JOIN departments d ON c.department_id = d.department_id 
       WHERE c.citizen_id = ? AND c.granted IS NULL`,
      [citizenId]
    );

    // Group by department & purpose
    const groupedMap: Record<string, { department_code: string; department_name: string; purpose: string; fields: string[] }> = {};

    rows.forEach((row: any) => {
      const groupKey = `${row.department_code}_${row.purpose}`;
      if (!groupedMap[groupKey]) {
        groupedMap[groupKey] = {
          department_code: row.department_code,
          department_name: row.department_name,
          purpose: row.purpose,
          fields: []
        };
      }
      groupedMap[groupKey].fields.push(row.field_name);
    });

    return res.json(Object.values(groupedMap));

  } catch (error: any) {
    console.error('Error fetching pending consents:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// GET /api/consent/history/:citizenId
router.get('/history/:citizenId', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { citizenId } = req.params;

  if (req.citizen?.role !== 'admin' && req.citizen?.citizen_id !== citizenId) {
    return res.status(403).json({ error: 'Forbidden: Access denied' });
  }

  try {
    const pool = getPool();
    await checkAndLogExpiredConsents(citizenId);

    // Query resolved consents
    const [rows]: any = await pool.query(
      `SELECT c.id, c.field_name, c.granted, c.purpose, c.granted_at, c.expires_at, c.revoked, c.revoked_at,
              d.name as department_name, d.code as department_code 
       FROM consents c 
       JOIN departments d ON c.department_id = d.department_id 
       WHERE c.citizen_id = ? AND c.granted IS NOT NULL 
       ORDER BY c.granted_at DESC`,
      [citizenId]
    );

    return res.json(rows);

  } catch (error: any) {
    console.error('Error fetching consent history:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// POST /api/consent/:id/revoke (Revoke consent)
router.post('/:id/revoke', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const citizenId = req.citizen?.citizen_id;

  if (!citizenId) {
    return res.status(401).json({ error: 'Unauthorized: Citizen context missing' });
  }

  try {
    const pool = getPool();

    // 1. Verify consent ownership
    const [consents]: any = await pool.query(
      'SELECT id, citizen_id, department_id, field_name FROM consents WHERE id = ?',
      [id]
    );

    if (consents.length === 0) {
      return res.status(404).json({ error: 'Consent record not found' });
    }

    if (consents[0].citizen_id !== citizenId) {
      return res.status(403).json({ error: 'Forbidden: Cannot revoke other citizens consent' });
    }

    // 2. Set revoked = true
    await pool.query(
      'UPDATE consents SET revoked = true, revoked_at = NOW() WHERE id = ?',
      [id]
    );

    // 3. Log to audit_log
    await pool.query(
      'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [
        citizenId,
        'CONSENT_REVOKED',
        'consent',
        id,
        JSON.stringify({ field_name: consents[0].field_name, department_id: consents[0].department_id })
      ]
    );

    return res.json({ message: 'Consent successfully revoked. Future access is blocked.' });

  } catch (error: any) {
    console.error('Error revoking consent:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// GET /api/consent/ledger/:citizenId (Timeline of all data use accesses)
router.get('/ledger/:citizenId', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { citizenId } = req.params;

  if (req.citizen?.role !== 'admin' && req.citizen?.citizen_id !== citizenId) {
    return res.status(403).json({ error: 'Forbidden: Access denied' });
  }

  try {
    const pool = getPool();
    await checkAndLogExpiredConsents(citizenId);

    const [rows]: any = await pool.query(
      `SELECT cl.id, cl.accessed_by, cl.fields_accessed, cl.purpose, cl.expires_at, cl.accessed_at,
              c.id as consent_id, c.granted_at, c.revoked, c.revoked_at,
              d.name as department_name, d.code as department_code
       FROM consent_ledger cl
       JOIN consents c ON cl.consent_id = c.id
       JOIN departments d ON c.department_id = d.department_id
       WHERE c.citizen_id = ?
       ORDER BY cl.accessed_at DESC`,
      [citizenId]
    );

    return res.json(rows);

  } catch (error: any) {
    console.error('Error fetching consent ledger:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

export default router;

