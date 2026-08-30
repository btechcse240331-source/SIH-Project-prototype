import { Router, Response } from 'express';
import { verifyJWT, AuthenticatedRequest } from '../middleware/auth.js';
import { getPool } from '../config/db.js';
import { processWorkflow } from '../services/workflowEngine.js';

const router = Router();

// POST /api/workflows (Citizen submits a composite application)
router.post('/', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { workflowType } = req.body;
  const citizenId = req.citizen?.citizen_id;

  if (!citizenId) {
    return res.status(401).json({ error: 'Unauthorized: User session not found' });
  }

  const validTypes = ['Business Registration', 'Welfare Onboarding'];

  if (!workflowType || !validTypes.includes(workflowType)) {
    return res.status(400).json({ error: `Invalid workflowType. Supported: ${validTypes.join(', ')}` });
  }

  try {
    const pool = getPool();

    // Map workflowType to required department codes
    let deptCodes: string[] = [];
    if (workflowType === 'Business Registration') {
      deptCodes = ['MUNICIPAL', 'REVENUE', 'PAN'];
    } else if (workflowType === 'Welfare Onboarding') {
      deptCodes = ['IDENTITY', 'WELFARE', 'REVENUE'];
    }

    // Fetch department IDs
    const [depts]: any = await pool.query(
      'SELECT department_id, code FROM departments WHERE code IN (?)',
      [deptCodes]
    );

    if (depts.length === 0) {
      return res.status(500).json({ error: 'Failed to retrieve workflow departments' });
    }

    // Create the workflow in a transaction
    const connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      // 1. Insert workflow row
      const [wfResult]: any = await connection.query(
        'INSERT INTO workflows (citizen_id, name, status) VALUES (?, ?, ?)',
        [citizenId, workflowType, 'pending']
      );

      const workflowId = wfResult.insertId;

      // 2. Insert workflow steps
      const stepsToInsert = depts.map((d: any) => [
        workflowId,
        d.department_id,
        'pending',
        null // response JSON
      ]);

      await connection.query(
        'INSERT INTO workflow_steps (workflow_id, department_id, status, response) VALUES ?',
        [stepsToInsert]
      );

      // 3. Log to audit log
      await connection.query(
        'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
        [
          citizenId,
          'WORKFLOW_INITIATED',
          'workflow',
          workflowId.toString(),
          JSON.stringify({ type: workflowType })
        ]
      );

      await connection.commit();
      connection.release();

      // 4. Trigger the workflow engine in the background
      processWorkflow(workflowId);

      return res.status(201).json({
        message: 'Composite workflow initiated successfully',
        workflow_id: workflowId,
        name: workflowType,
        status: 'pending'
      });

    } catch (txErr) {
      await connection.rollback();
      connection.release();
      throw txErr;
    }

  } catch (error: any) {
    console.error('Error initiating workflow:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// GET /api/workflows/:citizenId (List workflows with nested steps)
router.get('/:citizenId', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { citizenId } = req.params;

  if (req.citizen?.role !== 'admin' && req.citizen?.citizen_id !== citizenId) {
    return res.status(403).json({ error: 'Forbidden: Access denied' });
  }

  try {
    const pool = getPool();

    // Fetch workflows
    const [workflows]: any = await pool.query(
      'SELECT id, name, status, created_at, updated_at FROM workflows WHERE citizen_id = ? ORDER BY created_at DESC',
      [citizenId]
    );

    if (workflows.length === 0) {
      return res.json([]);
    }

    const workflowIds = workflows.map((w: any) => w.id);

    // Fetch all nested steps
    const [steps]: any = await pool.query(
      `SELECT s.id, s.workflow_id, s.status, s.response, s.updated_at, 
              d.name as department_name, d.code as department_code 
       FROM workflow_steps s 
       JOIN departments d ON s.department_id = d.department_id 
       WHERE s.workflow_id IN (?)`,
      [workflowIds]
    );

    // Nest steps inside workflows
    const result = workflows.map((w: any) => {
      return {
        ...w,
        steps: steps.filter((s: any) => s.workflow_id === w.id)
      };
    });

    return res.json(result);

  } catch (error: any) {
    console.error('Error fetching workflows:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// GET /api/workflows/suggest/:attribute (Suggest workflows based on attribute dependency overlap)
router.get('/suggest/:attribute', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { attribute } = req.params;

  try {
    const pool = getPool();
    const [deps]: any = await pool.query(
      `SELECT d.code FROM service_dependencies sd 
       JOIN departments d ON sd.department_id = d.department_id 
       WHERE sd.attribute_name = ? AND sd.is_dependent = true`,
      [attribute]
    );

    const depCodes = deps.map((d: any) => d.code);
    const suggestions: any[] = [];
    
    // 1. Business Registration
    const bizDepts = ['MUNICIPAL', 'REVENUE', 'PAN'];
    const hasBizOverlap = bizDepts.some(code => depCodes.includes(code));
    if (hasBizOverlap) {
      suggestions.push({
        name: 'Business Registration',
        description: 'Requires approvals from Municipal, Revenue, and PAN registries.',
        matched_dependencies: bizDepts.filter(code => depCodes.includes(code))
      });
    }

    // 2. Welfare Onboarding
    const welfareDepts = ['IDENTITY', 'WELFARE', 'REVENUE'];
    const hasWelfareOverlap = welfareDepts.some(code => depCodes.includes(code));
    if (hasWelfareOverlap) {
      suggestions.push({
        name: 'Welfare Onboarding',
        description: 'Requires sync across Identity, Welfare, and Revenue registries.',
        matched_dependencies: welfareDepts.filter(code => depCodes.includes(code))
      });
    }

    return res.json(suggestions);
  } catch (error: any) {
    console.error('Error getting suggestions:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

export default router;

