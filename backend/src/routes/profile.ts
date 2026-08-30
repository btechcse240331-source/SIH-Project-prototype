import { Router, Response, Request } from 'express';
import { verifyJWT, requireRole, AuthenticatedRequest } from '../middleware/auth.js';
import { getPool } from '../config/db.js';
import { toCanonical, getMappingTable } from '../adapters/index.js';

const router = Router();

// GET /api/profile/canonical-mapping (Admin only mapping demo lookup)
router.get('/canonical-mapping', verifyJWT, requireRole(['admin']), (req: Request, res: Response) => {
  try {
    return res.json(getMappingTable());
  } catch (error: any) {
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// GET /api/profile/:citizenId
router.get('/:citizenId', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { citizenId } = req.params;

  // Access control: citizens can only access their own profile unless they are admin
  if (req.citizen?.role !== 'admin' && req.citizen?.citizen_id !== citizenId) {
    return res.status(403).json({ error: 'Forbidden: Access denied to this profile' });
  }

  try {
    const pool = getPool();

    // 1. Fetch base citizen profile
    const [citizens]: any = await pool.query(
      'SELECT citizen_id, name, dob, mobile, email, address, income FROM citizens WHERE citizen_id = ?',
      [citizenId]
    );

    if (citizens.length === 0) {
      return res.status(404).json({ error: 'Citizen not found' });
    }

    const citizen = citizens[0];

    // 2. Fetch all department records for this citizen
    const [records]: any = await pool.query(
      `SELECT dr.field_name, dr.field_value, dr.verified, d.code as department_code, d.name as department_name, d.department_id 
       FROM department_records dr 
       JOIN departments d ON dr.department_id = d.department_id 
       WHERE dr.citizen_id = ?`,
      [citizenId]
    );

    // 3. Fetch all departments
    const [depts]: any = await pool.query('SELECT department_id, name, code FROM departments');

    // Group verifications by field
    const verified_fields: Record<string, { value: any; verifications: any[] }> = {
      name: { value: citizen.name, verifications: [] },
      dob: { value: citizen.dob, verifications: [] },
      mobile: { value: citizen.mobile, verifications: [] },
      email: { value: citizen.email, verifications: [] },
      address: { value: citizen.address, verifications: [] },
      income: { value: citizen.income, verifications: [] }
    };

    records.forEach((rec: any) => {
      // Normalize native field name to canonical field name using the adapter
      const field = toCanonical(rec.department_code, rec.field_name).toLowerCase();
      if (verified_fields[field]) {
        verified_fields[field].verifications.push({
          department_code: rec.department_code,
          department_name: rec.department_name,
          verified: !!rec.verified,
          value: rec.field_value
        });
      }
    });

    // Compute linkage status per department
    const linkedDepts = new Set(records.map((r: any) => r.department_id));
    const department_verifications = depts.map((d: any) => ({
      department_id: d.department_id,
      name: d.name,
      code: d.code,
      linked: linkedDepts.has(d.department_id)
    }));

    return res.json({
      citizen_id: citizen.citizen_id,
      name: citizen.name,
      dob: citizen.dob,
      mobile: citizen.mobile,
      email: citizen.email,
      address: citizen.address,
      income: citizen.income,
      verified_fields,
      department_verifications
    });
  } catch (error: any) {
    console.error('Error fetching unified profile:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

export default router;
