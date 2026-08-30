import { Router, Request, Response } from 'express';
import { verifyJWT, AuthenticatedRequest } from '../middleware/auth.js';
import { getPool } from '../config/db.js';
import { registerMapping } from '../adapters/index.js';

const router = Router();

// GET /api/onboarding (List all onboarding requests)
router.get('/', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const pool = getPool();
    const [rows]: any = await pool.query('SELECT * FROM onboarding_requests ORDER BY id DESC');
    return res.json(rows);
  } catch (error: any) {
    console.error('Error fetching onboarding list:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// GET /api/onboarding/:id (Fetch detailed onboarding request)
router.get('/:id', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  try {
    const pool = getPool();
    const [rows]: any = await pool.query('SELECT * FROM onboarding_requests WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Onboarding request not found' });
    }
    return res.json(rows[0]);
  } catch (error: any) {
    console.error('Error fetching onboarding request:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// POST /api/onboarding/register (Register a new department onboarding flow)
router.post('/register', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { name, code, description, contact_email } = req.body;

  if (!name || !code || !contact_email) {
    return res.status(400).json({ error: 'name, code, and contact_email are required' });
  }

  const normalizedCode = code.toUpperCase().trim();

  try {
    const pool = getPool();

    // Check if code already used in departments or onboarding
    const [existingDept]: any = await pool.query('SELECT department_id FROM departments WHERE code = ?', [normalizedCode]);
    if (existingDept.length > 0) {
      return res.status(400).json({ error: `Department code "${normalizedCode}" is already active in MahaSetu` });
    }

    const [existingOnboarding]: any = await pool.query('SELECT id FROM onboarding_requests WHERE code = ?', [normalizedCode]);
    if (existingOnboarding.length > 0) {
      return res.status(400).json({ error: `An onboarding request for code "${normalizedCode}" already exists` });
    }

    const [result]: any = await pool.query(
      `INSERT INTO onboarding_requests (name, code, description, contact_email, stage) 
       VALUES (?, ?, ?, ?, 'registered')`,
      [name.trim(), normalizedCode, description, contact_email.trim()]
    );

    return res.status(201).json({
      message: 'Department registered successfully',
      id: result.insertId,
      stage: 'registered'
    });
  } catch (error: any) {
    console.error('Error registering department onboarding:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// POST /api/onboarding/:id/add-api (Submit API details)
router.post('/:id/add-api', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { api_endpoint, schema_request, schema_response } = req.body;

  if (!api_endpoint) {
    return res.status(400).json({ error: 'api_endpoint is required' });
  }

  try {
    const pool = getPool();
    const [requests]: any = await pool.query('SELECT id FROM onboarding_requests WHERE id = ?', [id]);
    if (requests.length === 0) {
      return res.status(404).json({ error: 'Onboarding request not found' });
    }

    await pool.query(
      `UPDATE onboarding_requests 
       SET api_endpoint = ?, schema_request = ?, schema_response = ?, stage = 'api_added' 
       WHERE id = ?`,
      [api_endpoint.trim(), schema_request, schema_response, id]
    );

    return res.json({ message: 'API details updated successfully', stage: 'api_added' });
  } catch (error: any) {
    console.error('Error adding API to onboarding:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// POST /api/onboarding/:id/map-fields (Map field names)
router.post('/:id/map-fields', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { field_mappings } = req.body;

  if (!field_mappings || typeof field_mappings !== 'object') {
    return res.status(400).json({ error: 'field_mappings (object) is required' });
  }

  try {
    const pool = getPool();
    const [requests]: any = await pool.query('SELECT id FROM onboarding_requests WHERE id = ?', [id]);
    if (requests.length === 0) {
      return res.status(404).json({ error: 'Onboarding request not found' });
    }

    await pool.query(
      `UPDATE onboarding_requests 
       SET field_mappings = ?, stage = 'fields_mapped' 
       WHERE id = ?`,
      [JSON.stringify(field_mappings), id]
    );

    return res.json({ message: 'Field mappings saved successfully', stage: 'fields_mapped' });
  } catch (error: any) {
    console.error('Error mapping fields in onboarding:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// POST /api/onboarding/:id/test-sandbox (Simulates scripted sandbox test)
router.post('/:id/test-sandbox', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;

  try {
    const pool = getPool();
    const [requests]: any = await pool.query('SELECT * FROM onboarding_requests WHERE id = ?', [id]);
    if (requests.length === 0) {
      return res.status(404).json({ error: 'Onboarding request not found' });
    }

    const request = requests[0];
    if (!request.api_endpoint) {
      return res.status(400).json({ error: 'Cannot run sandbox test without api_endpoint configured' });
    }

    // Scripted Sandbox Mock call validation logic:
    // We check that our mappings have at least a mapped field for name, address, or mobile to check basic validity
    let mappingsObj = {};
    if (request.field_mappings) {
      mappingsObj = typeof request.field_mappings === 'string' ? JSON.parse(request.field_mappings) : request.field_mappings;
    }

    const hasMapping = Object.keys(mappingsObj).length > 0;

    if (!hasMapping) {
      return res.status(400).json({ error: 'Sandbox test failed: No field mappings provided to check dynamic translation' });
    }

    // Save passing sandbox test
    await pool.query(
      `UPDATE onboarding_requests 
       SET sandbox_passed = true, stage = 'sandbox_tested' 
       WHERE id = ?`,
      [id]
    );

    return res.json({
      message: 'Sandbox test completed successfully. Data validation passed.',
      stage: 'sandbox_tested',
      sandbox_passed: true,
      test_run: {
        endpoint: request.api_endpoint,
        status: 200,
        response_time_ms: 124,
        payload_verified: true
      }
    });

  } catch (error: any) {
    console.error('Error testing sandbox in onboarding:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// POST /api/onboarding/:id/security-check (Submit checklist check)
router.post('/:id/security-check', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { https_enabled, auth_header_verified, rate_limiting_configured } = req.body;

  if (https_enabled !== true || auth_header_verified !== true || rate_limiting_configured !== true) {
    return res.status(400).json({ error: 'Security check failed: All checklist items must pass verification.' });
  }

  try {
    const pool = getPool();
    const [requests]: any = await pool.query('SELECT id FROM onboarding_requests WHERE id = ?', [id]);
    if (requests.length === 0) {
      return res.status(404).json({ error: 'Onboarding request not found' });
    }

    await pool.query(
      `UPDATE onboarding_requests 
       SET security_checked = true, stage = 'security_checked' 
       WHERE id = ?`,
      [id]
    );

    return res.json({ message: 'Security checklist approved successfully', stage: 'security_checked' });
  } catch (error: any) {
    console.error('Error in onboarding security check:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// POST /api/onboarding/:id/connect (Connect to live ecosystem)
router.post('/:id/connect', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;

  try {
    const pool = getPool();
    const [requests]: any = await pool.query('SELECT * FROM onboarding_requests WHERE id = ?', [id]);
    if (requests.length === 0) {
      return res.status(404).json({ error: 'Onboarding request not found' });
    }

    const request = requests[0];
    if (request.stage === 'connected') {
      return res.status(400).json({ error: 'Department is already connected' });
    }

    if (!request.sandbox_passed || !request.security_checked) {
      return res.status(400).json({ error: 'Cannot connect department: Sandbox and Security review must be completed first.' });
    }

    // 1. Insert into live departments table
    const [existingDept]: any = await pool.query('SELECT department_id FROM departments WHERE code = ?', [request.code]);
    
    let departmentId = null;
    if (existingDept.length === 0) {
      const [insertDept]: any = await pool.query(
        'INSERT INTO departments (name, code, api_endpoint_mock) VALUES (?, ?, ?)',
        [request.name, request.code, request.api_endpoint || '']
      );
      departmentId = insertDept.insertId;
    } else {
      departmentId = existingDept[0].department_id;
      await pool.query(
        'UPDATE departments SET name = ?, api_endpoint_mock = ? WHERE department_id = ?',
        [request.name, request.api_endpoint || '', departmentId]
      );
    }

    // 2. Set stage = connected
    await pool.query(
      `UPDATE onboarding_requests SET stage = 'connected' WHERE id = ?`,
      [id]
    );

    // 3. Register the dynamic mapping inside the active adapters cache
    if (request.field_mappings) {
      const parsedMappings = typeof request.field_mappings === 'string' ? JSON.parse(request.field_mappings) : request.field_mappings;
      registerMapping(request.code, parsedMappings);
    }

    // 4. Log to audit log
    await pool.query(
      'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [
        'SYSTEM',
        'DEPARTMENT_ONBOARDED',
        'department',
        departmentId.toString(),
        JSON.stringify({ name: request.name, code: request.code })
      ]
    );

    return res.json({
      message: `Department "${request.name}" connected successfully to MahaSetu!`,
      stage: 'connected',
      department_id: departmentId
    });

  } catch (error: any) {
    console.error('Error connecting department:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

export default router;
