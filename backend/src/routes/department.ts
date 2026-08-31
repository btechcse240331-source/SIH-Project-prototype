import { Router, Response } from 'express';
import { verifyJWT, requireRole, AuthenticatedRequest } from '../middleware/auth.js';
import { getPool } from '../config/db.js';
import { toNative, toCanonical } from '../adapters/index.js';
import { triggerFieldSync } from '../services/syncEngine.js';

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

// GET /api/department/:code/records (Get native department records for a citizen)
router.get('/:code/records', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { code } = req.params;
  const citizenId = req.citizen?.citizen_id;

  if (!citizenId) {
    return res.status(401).json({ error: 'Unauthorized: Missing citizen identifier' });
  }

  try {
    const pool = getPool();
    // 1. Fetch department details
    const [depts]: any = await pool.query(
      'SELECT department_id, name, code, description FROM departments WHERE code = ?',
      [code]
    );

    if (depts.length === 0) {
      return res.status(404).json({ error: 'Department code not found' });
    }

    const dept = depts[0];

    // 2. Fetch all parameters inside this department for this citizen
    const [records]: any = await pool.query(
      'SELECT id, field_name, field_value, verified, updated_at FROM department_records WHERE citizen_id = ? AND department_id = ?',
      [citizenId, dept.department_id]
    );

    // Map native parameter to canonical equivalent
    const mappedRecords = records.map((r: any) => {
      const canonicalField = toCanonical(code, r.field_name);
      return {
        id: r.id,
        native_field: r.field_name,
        canonical_field: canonicalField,
        value: r.field_value,
        verified: r.verified === 1 || r.verified === true,
        updated_at: r.updated_at
      };
    });

    return res.json({
      department: dept,
      records: mappedRecords
    });
  } catch (err: any) {
    console.error('Error fetching department records:', err);
    return res.status(500).json({ error: 'Internal server error', details: err.message });
  }
});

// POST /api/department/:code/records/update (Update a native parameter and trigger sync)
router.post('/:code/records/update', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { code } = req.params;
  const { fieldName, newValue } = req.body;
  const citizenId = req.citizen?.citizen_id;

  if (!citizenId) {
    return res.status(401).json({ error: 'Unauthorized: Missing citizen identifier' });
  }

  if (!fieldName || newValue === undefined) {
    return res.status(400).json({ error: 'fieldName and newValue are required' });
  }

  try {
    const pool = getPool();
    // 1. Fetch department
    const [depts]: any = await pool.query(
      'SELECT department_id, name FROM departments WHERE code = ?',
      [code]
    );

    if (depts.length === 0) {
      return res.status(404).json({ error: 'Department not found' });
    }

    const dept = depts[0];
    const nativeField = toNative(code, fieldName);

    // 2. Update the record in department_records
    const [existing]: any = await pool.query(
      'SELECT id FROM department_records WHERE citizen_id = ? AND department_id = ? AND field_name = ?',
      [citizenId, dept.department_id, nativeField]
    );

    if (existing.length > 0) {
      await pool.query(
        'UPDATE department_records SET field_value = ?, verified = true WHERE id = ?',
        [newValue, existing[0].id]
      );
    } else {
      await pool.query(
        'INSERT INTO department_records (citizen_id, department_id, field_name, field_value, verified) VALUES (?, ?, ?, ?, true)',
        [citizenId, dept.department_id, nativeField, newValue]
      );
    }

    // 3. If the department updated is IDENTITY, update the master citizen row as well
    if (code === 'IDENTITY') {
      const lowerField = fieldName.toLowerCase();
      if (lowerField === 'name') {
        await pool.query('UPDATE citizens SET name = ? WHERE citizen_id = ?', [newValue, citizenId]);
      } else if (lowerField === 'address') {
        await pool.query('UPDATE citizens SET address = ? WHERE citizen_id = ?', [newValue, citizenId]);
      } else if (lowerField === 'dob') {
        await pool.query('UPDATE citizens SET dob = ? WHERE citizen_id = ?', [newValue, citizenId]);
      } else if (lowerField === 'mobile') {
        await pool.query('UPDATE citizens SET mobile = ? WHERE citizen_id = ?', [newValue, citizenId]);
      }
    }

    // 4. Trigger Cross-Department synchronization for this canonical field
    await triggerFieldSync(citizenId, fieldName, newValue, code);

    // Log update audit event
    await pool.query(
      'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [
        citizenId,
        'REGISTRY_UPDATE',
        'department_record',
        dept.department_id.toString(),
        JSON.stringify({ department_code: code, field: fieldName, new_value: newValue })
      ]
    );

    return res.json({
      message: `Parameter "${fieldName}" updated successfully in the ${code} registry and data sync triggered.`,
      field: fieldName,
      value: newValue
    });
  } catch (err: any) {
    console.error('Error updating department record:', err);
    return res.status(500).json({ error: 'Internal server error', details: err.message });
  }
});

// GET /api/department/requests (List pending requests for the officer's department)
router.get('/requests', verifyJWT, requireRole(['dept_officer', 'dept_admin', 'admin']), async (req: AuthenticatedRequest, res: Response) => {
  const deptId = req.citizen?.department_id;
  const role = req.citizen?.role;

  try {
    const pool = getPool();
    let query = `
      SELECT a.application_id, a.citizen_id, a.service_name, a.status, a.payload, a.created_at, a.updated_at,
             c.name as citizen_name, c.email as citizen_email, c.mobile as citizen_mobile,
             d.name as department_name, d.code as department_code
      FROM applications a
      JOIN citizens c ON a.citizen_id = c.citizen_id
      JOIN departments d ON a.department_id = d.department_id
    `;
    const params: any[] = [];
    
    if (role !== 'admin') {
      if (!deptId) {
        return res.status(403).json({ error: 'Forbidden: Officer is not assigned to a department' });
      }
      query += ' WHERE a.department_id = ?';
      params.push(deptId);
    }
    
    query += ' ORDER BY a.created_at DESC';
    
    const [rows]: any = await pool.query(query, params);
    
    const mapped = rows.map((r: any) => ({
      ...r,
      payload: typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload
    }));
    
    return res.json(mapped);
  } catch (error: any) {
    console.error('Error fetching department requests:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// GET /api/department/requests/:id (Get details of a request)
router.get('/requests/:id', verifyJWT, requireRole(['dept_officer', 'dept_admin', 'admin']), async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const deptId = req.citizen?.department_id;
  const role = req.citizen?.role;

  try {
    const pool = getPool();
    const [rows]: any = await pool.query(
      `SELECT a.application_id, a.citizen_id, a.department_id, a.service_name, a.status, a.payload, a.created_at, a.updated_at,
              c.name as citizen_name, c.email as citizen_email, c.mobile as citizen_mobile, c.dob as citizen_dob, c.address as citizen_address,
              d.name as department_name, d.code as department_code
       FROM applications a
       JOIN citizens c ON a.citizen_id = c.citizen_id
       JOIN departments d ON a.department_id = d.department_id
       WHERE a.application_id = ?`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Request not found' });
    }

    const request = rows[0];

    // Access check
    if (role !== 'admin' && request.department_id !== deptId) {
      return res.status(403).json({ error: 'Forbidden: Access denied to other department requests' });
    }

    request.payload = typeof request.payload === 'string' ? JSON.parse(request.payload) : request.payload;

    return res.json(request);
  } catch (error: any) {
    console.error('Error fetching request details:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// POST /api/department/requests/:id/approve (Approve request and update registry + sync)
router.post('/requests/:id/approve', verifyJWT, requireRole(['dept_officer', 'dept_admin', 'admin']), async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { remarks } = req.body;
  const deptId = req.citizen?.department_id;
  const role = req.citizen?.role;
  const actor = req.citizen?.citizen_id || 'System';

  try {
    const pool = getPool();

    // 1. Fetch application details
    const [apps]: any = await pool.query('SELECT * FROM applications WHERE application_id = ?', [id]);
    if (apps.length === 0) {
      return res.status(404).json({ error: 'Application not found' });
    }

    const app = apps[0];

    // Access Check
    if (role !== 'admin' && app.department_id !== deptId) {
      return res.status(403).json({ error: 'Forbidden: Cannot approve requests for other departments' });
    }

    const [depts]: any = await pool.query('SELECT code FROM departments WHERE department_id = ?', [app.department_id]);
    const deptCode = depts[0].code;

    const payload = typeof app.payload === 'string' ? JSON.parse(app.payload) : app.payload;

    // Start Transaction
    const connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      // 2. Update application status
      await connection.query(
        'UPDATE applications SET status = ? WHERE application_id = ?',
        ['approved', id]
      );

      // 3. Process corrections in registry
      if (payload) {
        if (payload.new_name) {
          const nativeField = toNative(deptCode, 'name');
          const [exist]: any = await connection.query(
            'SELECT id FROM department_records WHERE citizen_id = ? AND department_id = ? AND field_name = ?',
            [app.citizen_id, app.department_id, nativeField]
          );

          if (exist.length > 0) {
            await connection.query(
              'UPDATE department_records SET field_value = ?, verified = true WHERE id = ?',
              [payload.new_name, exist[0].id]
            );
          } else {
            await connection.query(
              'INSERT INTO department_records (citizen_id, department_id, field_name, field_value, verified) VALUES (?, ?, ?, ?, true)',
              [app.citizen_id, app.department_id, nativeField, payload.new_name]
            );
          }

          // If source of identity, update the core citizen table too
          if (deptCode === 'IDENTITY' || deptCode === 'MUNICIPAL') {
            await connection.query('UPDATE citizens SET name = ? WHERE citizen_id = ?', [payload.new_name, app.citizen_id]);
          }
        }

        if (payload.new_address) {
          const nativeField = toNative(deptCode, 'address');
          const [exist]: any = await connection.query(
            'SELECT id FROM department_records WHERE citizen_id = ? AND department_id = ? AND field_name = ?',
            [app.citizen_id, app.department_id, nativeField]
          );

          if (exist.length > 0) {
            await connection.query(
              'UPDATE department_records SET field_value = ?, verified = true WHERE id = ?',
              [payload.new_address, exist[0].id]
            );
          } else {
            await connection.query(
              'INSERT INTO department_records (citizen_id, department_id, field_name, field_value, verified) VALUES (?, ?, ?, ?, true)',
              [app.citizen_id, app.department_id, nativeField, payload.new_address]
            );
          }

          if (deptCode === 'IDENTITY' || deptCode === 'MUNICIPAL') {
            await connection.query('UPDATE citizens SET address = ? WHERE citizen_id = ?', [payload.new_address, app.citizen_id]);
          }
        }
      }

      // 4. Send notification
      const notifMsg = `[MahaSetu Portal] Your application #${id} for "${app.service_name}" has been APPROVED. Downstream synchronization has been triggered.`;
      await connection.query(
        'INSERT INTO notifications (citizen_id, message, channel) VALUES (?, ?, ?)',
        [app.citizen_id, notifMsg, 'inapp']
      );

      // 5. Add audit log
      await connection.query(
        'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
        [
          actor,
          'APPLICATION_APPROVED',
          'application',
          id.toString(),
          JSON.stringify({ remarks, service: app.service_name, citizen_id: app.citizen_id })
        ]
      );

      await connection.commit();
      connection.release();

      // 6. Trigger Cross-Department Synchronization (async / non-blocking)
      if (payload) {
        if (payload.new_name) {
          triggerFieldSync(app.citizen_id, 'name', payload.new_name, deptCode).catch(err => {
            console.error('[SyncEngine Error in Officer Approval]:', err);
          });
        }
        if (payload.new_address) {
          triggerFieldSync(app.citizen_id, 'address', payload.new_address, deptCode).catch(err => {
            console.error('[SyncEngine Error in Officer Approval]:', err);
          });
        }
      }

      return res.json({
        message: 'Application approved successfully and data synchronization triggered.',
        status: 'approved',
        application_id: id
      });

    } catch (txErr) {
      await connection.rollback();
      connection.release();
      throw txErr;
    }

  } catch (error: any) {
    console.error('Error approving request:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// POST /api/department/requests/:id/reject
router.post('/requests/:id/reject', verifyJWT, requireRole(['dept_officer', 'dept_admin', 'admin']), async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { remarks } = req.body;
  const deptId = req.citizen?.department_id;
  const role = req.citizen?.role;
  const actor = req.citizen?.citizen_id || 'System';

  try {
    const pool = getPool();

    // Fetch details
    const [apps]: any = await pool.query('SELECT * FROM applications WHERE application_id = ?', [id]);
    if (apps.length === 0) {
      return res.status(404).json({ error: 'Application not found' });
    }

    const app = apps[0];

    // Access Check
    if (role !== 'admin' && app.department_id !== deptId) {
      return res.status(403).json({ error: 'Forbidden: Cannot reject requests for other departments' });
    }

    const connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      await connection.query(
        'UPDATE applications SET status = ? WHERE application_id = ?',
        ['rejected', id]
      );

      const notifMsg = `[MahaSetu Portal] Your application #${id} for "${app.service_name}" has been REJECTED. Remarks: ${remarks || 'None provided'}`;
      await connection.query(
        'INSERT INTO notifications (citizen_id, message, channel) VALUES (?, ?, ?)',
        [app.citizen_id, notifMsg, 'inapp']
      );

      await connection.query(
        'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
        [
          actor,
          'APPLICATION_REJECTED',
          'application',
          id.toString(),
          JSON.stringify({ remarks })
        ]
      );

      await connection.commit();
      connection.release();

      return res.json({
        message: 'Application rejected successfully.',
        status: 'rejected',
        application_id: id
      });
    } catch (txErr) {
      await connection.rollback();
      connection.release();
      throw txErr;
    }
  } catch (error: any) {
    console.error('Error rejecting request:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// POST /api/department/requests/:id/request-information
router.post('/requests/:id/request-information', verifyJWT, requireRole(['dept_officer', 'dept_admin', 'admin']), async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { remarks } = req.body;
  const deptId = req.citizen?.department_id;
  const role = req.citizen?.role;
  const actor = req.citizen?.citizen_id || 'System';

  try {
    const pool = getPool();

    // Fetch details
    const [apps]: any = await pool.query('SELECT * FROM applications WHERE application_id = ?', [id]);
    if (apps.length === 0) {
      return res.status(404).json({ error: 'Application not found' });
    }

    const app = apps[0];

    // Access Check
    if (role !== 'admin' && app.department_id !== deptId) {
      return res.status(403).json({ error: 'Forbidden: Cannot request info for other departments' });
    }

    const connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      await connection.query(
        'UPDATE applications SET status = ? WHERE application_id = ?',
        ['verification', id]
      );

      const notifMsg = `[MahaSetu Portal] Officer has requested additional information for application #${id} ("${app.service_name}"). Remarks: ${remarks}`;
      await connection.query(
        'INSERT INTO notifications (citizen_id, message, channel) VALUES (?, ?, ?)',
        [app.citizen_id, notifMsg, 'inapp']
      );

      await connection.query(
        'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
        [
          actor,
          'APPLICATION_INFO_REQUESTED',
          'application',
          id.toString(),
          JSON.stringify({ remarks })
        ]
      );

      await connection.commit();
      connection.release();

      return res.json({
        message: 'Information request submitted successfully.',
        status: 'verification',
        application_id: id
      });
    } catch (txErr) {
      await connection.rollback();
      connection.release();
      throw txErr;
    }
  } catch (error: any) {
    console.error('Error requesting information:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

export default router;

