import { Router, Response } from 'express';
import { verifyJWT, AuthenticatedRequest } from '../middleware/auth.js';
import { getPool } from '../config/db.js';
import { syncEvents, triggerFieldSync } from '../services/syncEngine.js';
import { toNative } from '../adapters/index.js';

const router = Router();

// POST /api/identity/update-name
router.post('/update-name', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { newName } = req.body;
  const citizenId = req.citizen?.citizen_id;

  if (!citizenId) {
    return res.status(401).json({ error: 'Unauthorized: User session not found' });
  }

  if (!newName || newName.trim() === '') {
    return res.status(400).json({ error: 'newName is required' });
  }

  try {
    const pool = getPool();

    // 1. Fetch current (old) name
    const [citizens]: any = await pool.query(
      'SELECT name FROM citizens WHERE citizen_id = ?',
      [citizenId]
    );

    if (citizens.length === 0) {
      return res.status(404).json({ error: 'Citizen not found' });
    }

    const oldName = citizens[0].name;

    if (oldName === newName) {
      return res.status(400).json({ error: 'New name must be different from current name' });
    }

    // 2. Update citizens master table
    await pool.query(
      'UPDATE citizens SET name = ? WHERE citizen_id = ?',
      [newName, citizenId]
    );

    // 3. Update/Insert Identity department_records
    const [depts]: any = await pool.query(
      "SELECT department_id FROM departments WHERE code = 'IDENTITY'"
    );

    if (depts.length > 0) {
      const identityDeptId = depts[0].department_id;
      
      const nativeField = toNative('IDENTITY', 'name');
      const [existing]: any = await pool.query(
        'SELECT id FROM department_records WHERE citizen_id = ? AND department_id = ? AND field_name = ?',
        [citizenId, identityDeptId, nativeField]
      );

      if (existing.length > 0) {
        await pool.query(
          'UPDATE department_records SET field_value = ?, verified = true WHERE id = ?',
          [newName, existing[0].id]
        );
      } else {
        await pool.query(
          'INSERT INTO department_records (citizen_id, department_id, field_name, field_value, verified) VALUES (?, ?, ?, ?, true)',
          [citizenId, identityDeptId, nativeField, newName]
        );
      }
    }

    // 4. Log to audit_log
    await pool.query(
      'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [
        citizenId,
        'NAME_UPDATE_REQUESTED',
        'citizen',
        citizenId,
        JSON.stringify({ old_name: oldName, new_name: newName, channel: 'SSO' })
      ]
    );

    // 5. Emit the NAME_UPDATED event to kick off department synchronizations
    syncEvents.emit('NAME_UPDATED', {
      citizenId,
      oldName,
      newName
    });

    return res.json({
      message: 'Name update processed in Identity registry. Sync engine triggered.',
      citizen_id: citizenId,
      old_name: oldName,
      new_name: newName
    });

  } catch (error: any) {
    console.error('Error updating identity name:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// POST /api/identity/update-address
router.post('/update-address', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { newAddress } = req.body;
  const citizenId = req.citizen?.citizen_id;

  if (!citizenId) {
    return res.status(401).json({ error: 'Unauthorized: User session not found' });
  }

  if (!newAddress || newAddress.trim() === '') {
    return res.status(400).json({ error: 'newAddress is required' });
  }

  try {
    const pool = getPool();

    // 1. Fetch current address
    const [citizens]: any = await pool.query(
      'SELECT address FROM citizens WHERE citizen_id = ?',
      [citizenId]
    );

    if (citizens.length === 0) {
      return res.status(404).json({ error: 'Citizen not found' });
    }

    const oldAddress = citizens[0].address;

    if (oldAddress === newAddress) {
      return res.status(400).json({ error: 'New address must be different from current address' });
    }

    // 2. Update citizens master table
    await pool.query(
      'UPDATE citizens SET address = ? WHERE citizen_id = ?',
      [newAddress, citizenId]
    );

    // 3. Update/Insert Identity department_records
    const [depts]: any = await pool.query(
      "SELECT department_id FROM departments WHERE code = 'IDENTITY'"
    );

    if (depts.length > 0) {
      const identityDeptId = depts[0].department_id;
      
      const nativeField = toNative('IDENTITY', 'address');
      const [existing]: any = await pool.query(
        'SELECT id FROM department_records WHERE citizen_id = ? AND department_id = ? AND field_name = ?',
        [citizenId, identityDeptId, nativeField]
      );

      if (existing.length > 0) {
        await pool.query(
          'UPDATE department_records SET field_value = ?, verified = true WHERE id = ?',
          [newAddress, existing[0].id]
        );
      } else {
        await pool.query(
          'INSERT INTO department_records (citizen_id, department_id, field_name, field_value, verified) VALUES (?, ?, ?, ?, true)',
          [citizenId, identityDeptId, nativeField, newAddress]
        );
      }
    }

    // 4. Log to audit_log
    await pool.query(
      'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [
        citizenId,
        'ADDRESS_UPDATE_REQUESTED',
        'citizen',
        citizenId,
        JSON.stringify({ old_address: oldAddress, new_address: newAddress, channel: 'SSO' })
      ]
    );

    // 5. Trigger sync engine
    await triggerFieldSync(citizenId, 'address', newAddress, 'IDENTITY');

    return res.json({
      message: 'Address update processed in Identity registry. Sync engine triggered.',
      citizen_id: citizenId,
      old_address: oldAddress,
      new_address: newAddress
    });

  } catch (error: any) {
    console.error('Error updating identity address:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// POST /api/identity/update-income
router.post('/update-income', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { newIncome } = req.body;
  const citizenId = req.citizen?.citizen_id;

  if (!citizenId) {
    return res.status(401).json({ error: 'Unauthorized: User session not found' });
  }

  if (!newIncome || newIncome.trim() === '') {
    return res.status(400).json({ error: 'newIncome is required' });
  }

  try {
    const pool = getPool();

    // 1. Fetch current income
    const [citizens]: any = await pool.query(
      'SELECT income FROM citizens WHERE citizen_id = ?',
      [citizenId]
    );

    if (citizens.length === 0) {
      return res.status(404).json({ error: 'Citizen not found' });
    }

    const oldIncome = citizens[0].income;

    if (oldIncome === newIncome) {
      return res.status(400).json({ error: 'New income must be different from current income' });
    }

    // 2. Update citizens master table
    await pool.query(
      'UPDATE citizens SET income = ? WHERE citizen_id = ?',
      [newIncome, citizenId]
    );

    // 3. Update/Insert Identity department_records
    const [depts]: any = await pool.query(
      "SELECT department_id FROM departments WHERE code = 'IDENTITY'"
    );

    if (depts.length > 0) {
      const identityDeptId = depts[0].department_id;
      
      const nativeField = toNative('IDENTITY', 'income');
      const [existing]: any = await pool.query(
        'SELECT id FROM department_records WHERE citizen_id = ? AND department_id = ? AND field_name = ?',
        [citizenId, identityDeptId, nativeField]
      );

      if (existing.length > 0) {
        await pool.query(
          'UPDATE department_records SET field_value = ?, verified = true WHERE id = ?',
          [newIncome, existing[0].id]
        );
      } else {
        await pool.query(
          'INSERT INTO department_records (citizen_id, department_id, field_name, field_value, verified) VALUES (?, ?, ?, ?, true)',
          [citizenId, identityDeptId, nativeField, newIncome]
        );
      }
    }

    // 4. Log to audit_log
    await pool.query(
      'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [
        citizenId,
        'INCOME_UPDATE_REQUESTED',
        'citizen',
        citizenId,
        JSON.stringify({ old_income: oldIncome, new_income: newIncome, channel: 'SSO' })
      ]
    );

    // 5. Trigger sync engine
    await triggerFieldSync(citizenId, 'income', newIncome, 'IDENTITY');

    return res.json({
      message: 'Income update processed in Identity registry. Sync engine triggered.',
      citizen_id: citizenId,
      old_income: oldIncome,
      new_income: newIncome
    });

  } catch (error: any) {
    console.error('Error updating identity income:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

export default router;

