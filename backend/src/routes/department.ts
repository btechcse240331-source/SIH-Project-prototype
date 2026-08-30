import { Router, Response } from 'express';
import { verifyJWT, AuthenticatedRequest } from '../middleware/auth.js';
import { getPool } from '../config/db.js';
import { toNative } from '../adapters/index.js';

const router = Router();

// GET /api/department (List all departments)
router.get('/', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const pool = getPool();
    const [rows]: any = await pool.query('SELECT department_id, name, code, api_endpoint_mock FROM departments');
    return res.json(rows);
  } catch (error: any) {
    console.error('Error fetching departments list:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// GET /api/department/record
// Simulates an agency/department querying a citizen attribute. Enforces consent checks!
router.get('/record', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { citizenId, deptCode, fieldName } = req.query;

  if (!citizenId || !deptCode || !fieldName) {
    return res.status(400).json({ error: 'citizenId, deptCode, and fieldName query parameters are required' });
  }

  try {
    const pool = getPool();

    // 1. Fetch department_id
    const [depts]: any = await pool.query(
      'SELECT department_id FROM departments WHERE code = ?',
      [deptCode]
    );

    if (depts.length === 0) {
      return res.status(404).json({ error: 'Department code not found' });
    }

    const departmentId = depts[0].department_id;

    // 2. ENFORCE: Check for active, granted, non-expired and non-revoked consent
    const [consents]: any = await pool.query(
      `SELECT id, granted, expires_at, purpose 
       FROM consents 
       WHERE citizen_id = ? AND department_id = ? AND field_name = ? 
         AND granted = true 
         AND revoked = false
         AND (expires_at IS NULL OR expires_at > NOW())
       ORDER BY granted_at DESC 
       LIMIT 1`,
      [citizenId, departmentId, (fieldName as string).toLowerCase()]
    );

    if (consents.length === 0 || consents[0].granted !== 1) {
      // Create failure log in audit log
      await pool.query(
        'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
        [
          `Dept:${deptCode}`,
          'ACCESS_DENIED',
          'citizen_record',
          citizenId.toString(),
          JSON.stringify({ field: fieldName, reason: 'Consent missing or expired' })
        ]
      );

      return res.status(403).json({
        error: 'Forbidden: Consent required to access this attribute',
        code: 'CONSENT_REQUIRED',
        citizen_id: citizenId,
        department_code: deptCode,
        field_name: fieldName
      });
    }

    // 3. Consent is verified! Retrieve the record value
    const nativeField = toNative(deptCode as string, fieldName as string);
    const [records]: any = await pool.query(
      'SELECT field_value FROM department_records WHERE citizen_id = ? AND department_id = ? AND field_name = ?',
      [citizenId, departmentId, nativeField]
    );

    let value = '';
    if (records.length > 0) {
      value = records[0].field_value;
    } else {
      // Fallback: fetch from master citizens table if department record is missing
      const [citizens]: any = await pool.query(
        'SELECT ?? FROM citizens WHERE citizen_id = ?',
        [(fieldName as string).toLowerCase(), citizenId]
      );
      if (citizens.length > 0) {
        value = citizens[0][(fieldName as string).toLowerCase()];
      } else {
        return res.status(404).json({ error: 'Record not found' });
      }
    }

    // Create success log in audit log
    await pool.query(
      'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [
        `Dept:${deptCode}`,
        'ACCESS_GRANTED',
        'citizen_record',
        citizenId.toString(),
        JSON.stringify({ field: fieldName, consent_verified: true })
      ]
    );

    // Create consent use entry in consent_ledger
    await pool.query(
      `INSERT INTO consent_ledger (consent_id, accessed_by, fields_accessed, purpose, expires_at) 
       VALUES (?, ?, ?, ?, ?)`,
      [
        consents[0].id,
        `Dept:${deptCode}`,
        fieldName as string,
        consents[0].purpose,
        consents[0].expires_at
      ]
    );

    return res.json({
      status: 'authorized',
      citizen_id: citizenId,
      department_code: deptCode,
      field_name: fieldName,
      field_value: value,
      accessed_at: new Date().toISOString()
    });

  } catch (error: any) {
    console.error('Error fetching department record:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

export default router;

