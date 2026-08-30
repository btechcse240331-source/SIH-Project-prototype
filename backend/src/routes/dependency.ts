import { Router, Response, Request } from 'express';
import { verifyJWT, requireRole } from '../middleware/auth.js';
import { getPool } from '../config/db.js';

const router = Router();

// GET /api/dependencies/:attribute (Get dependent services for a specific attribute)
router.get('/:attribute', verifyJWT, async (req: Request, res: Response) => {
  const { attribute } = req.params;

  try {
    const pool = getPool();
    const [rows]: any = await pool.query(
      `SELECT sd.id, sd.attribute_name, sd.service_name, sd.is_dependent, 
              d.name as department_name, d.code as department_code 
       FROM service_dependencies sd 
       JOIN departments d ON sd.department_id = d.department_id 
       WHERE sd.attribute_name = ? AND sd.is_dependent = true`,
      [attribute]
    );

    return res.json(rows);
  } catch (error: any) {
    console.error('Error fetching dependencies for attribute:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// GET /api/dependencies (Admin only: Get all dependencies mapping)
router.get('/', verifyJWT, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const pool = getPool();
    const [rows]: any = await pool.query(
      `SELECT sd.id, sd.attribute_name, sd.service_name, sd.is_dependent, sd.department_id, 
              d.name as department_name, d.code as department_code 
       FROM service_dependencies sd 
       JOIN departments d ON sd.department_id = d.department_id
       ORDER BY sd.attribute_name, d.name`
    );

    return res.json(rows);
  } catch (error: any) {
    console.error('Error fetching all dependencies:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// POST /api/dependencies (Admin only: Add new dependency mapping)
router.post('/', verifyJWT, requireRole(['admin']), async (req: Request, res: Response) => {
  const { attribute_name, department_id, service_name, is_dependent } = req.body;

  if (!attribute_name || !department_id || !service_name) {
    return res.status(400).json({ error: 'attribute_name, department_id, and service_name are required' });
  }

  try {
    const pool = getPool();
    const [result]: any = await pool.query(
      `INSERT INTO service_dependencies (attribute_name, department_id, service_name, is_dependent) 
       VALUES (?, ?, ?, ?)`,
      [attribute_name, department_id, service_name, is_dependent !== false]
    );

    // Log to audit log
    await pool.query(
      'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [
        'admin',
        'DEPENDENCY_ADDED',
        'service_dependency',
        result.insertId.toString(),
        JSON.stringify({ attribute_name, department_id, service_name, is_dependent: is_dependent !== false })
      ]
    );

    return res.json({
      message: 'Dependency mapping added successfully',
      dependency: {
        id: result.insertId,
        attribute_name,
        department_id,
        service_name,
        is_dependent: is_dependent !== false
      }
    });
  } catch (error: any) {
    console.error('Error adding dependency mapping:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// PATCH /api/dependencies/:id/toggle (Admin only: Toggle dependency)
router.patch('/:id/toggle', verifyJWT, requireRole(['admin']), async (req: Request, res: Response) => {
  const { id } = req.params;

  try {
    const pool = getPool();
    
    // Fetch current state
    const [current]: any = await pool.query(
      'SELECT id, is_dependent, attribute_name, service_name FROM service_dependencies WHERE id = ?',
      [id]
    );

    if (current.length === 0) {
      return res.status(404).json({ error: 'Dependency mapping not found' });
    }

    const nextState = !current[0].is_dependent;

    await pool.query(
      'UPDATE service_dependencies SET is_dependent = ? WHERE id = ?',
      [nextState, id]
    );

    // Log to audit log
    await pool.query(
      'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [
        'admin',
        'DEPENDENCY_TOGGLED',
        'service_dependency',
        id,
        JSON.stringify({ attribute_name: current[0].attribute_name, service_name: current[0].service_name, is_dependent: nextState })
      ]
    );

    return res.json({
      message: 'Dependency toggled successfully',
      id,
      is_dependent: nextState
    });
  } catch (error: any) {
    console.error('Error toggling dependency mapping:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

export default router;

