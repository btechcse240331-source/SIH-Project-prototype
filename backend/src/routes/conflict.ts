import { Router, Response, Request } from 'express';
import { verifyJWT, requireRole, AuthenticatedRequest } from '../middleware/auth.js';
import { getPool } from '../config/db.js';
import { toCanonical, toNative } from '../adapters/index.js';
import { triggerFieldSync } from '../services/syncEngine.js';

const router = Router();

// Simple Levenshtein distance algorithm
function getLevenshteinDistance(a: string, b: string): number {
  const normA = (a || '').trim().toLowerCase();
  const normB = (b || '').trim().toLowerCase();

  const matrix = Array.from({ length: normA.length + 1 }, () =>
    Array(normB.length + 1).fill(0)
  );

  for (let i = 0; i <= normA.length; i++) matrix[i][0] = i;
  for (let j = 0; j <= normB.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= normA.length; i++) {
    for (let j = 1; j <= normB.length; j++) {
      const cost = normA[i - 1] === normB[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1, // deletion
        matrix[i][j - 1] + 1, // insertion
        matrix[i - 1][j - 1] + cost // substitution
      );
    }
  }

  return matrix[normA.length][normB.length];
}

// GET /api/conflicts/:citizenId
router.get('/:citizenId', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { citizenId } = req.params;

  try {
    const pool = getPool();

    // 1. Fetch base citizen details
    const [citizens]: any = await pool.query(
      'SELECT citizen_id, name, dob, mobile, address FROM citizens WHERE citizen_id = ?',
      [citizenId]
    );

    if (citizens.length === 0) {
      return res.status(404).json({ error: 'Citizen profile not found' });
    }

    const citizen = citizens[0];

    // 2. Fetch all department records
    const [records]: any = await pool.query(
      `SELECT dr.field_name, dr.field_value, d.code as department_code, d.name as department_name
       FROM department_records dr
       JOIN departments d ON dr.department_id = d.department_id
       WHERE dr.citizen_id = ?`,
      [citizenId]
    );

    // Group values by canonical fields
    const fieldsToAnalyze = ['name', 'dob', 'mobile', 'address'];
    const groups: Record<string, Array<{ department_code: string; department_name: string; native_field: string; value: string }>> = {};
    
    fieldsToAnalyze.forEach(f => {
      groups[f] = [];
    });

    records.forEach((rec: any) => {
      const canonicalField = toCanonical(rec.department_code, rec.field_name).toLowerCase();
      if (groups[canonicalField]) {
        groups[canonicalField].push({
          department_code: rec.department_code,
          department_name: rec.department_name,
          native_field: rec.field_name,
          value: rec.field_value
        });
      }
    });

    const conflicts: any[] = [];

    // Analyze each field for differences
    for (const field of fieldsToAnalyze) {
      const fieldValues = groups[field];
      const masterValue = citizen[field];
      
      // Get all distinct values including the master value
      const allValues = new Set<string>();
      if (masterValue) allValues.add(masterValue.toString());
      fieldValues.forEach(fv => {
        if (fv.value) allValues.add(fv.value.toString());
      });

      // If we have more than 1 distinct value, there is a conflict!
      if (allValues.size > 1) {
        const distinctValuesArr = Array.from(allValues);
        
        // Fuzzy match calculation (check if Levenshtein distance is low between any distinct values)
        let isFuzzyMatch = false;
        if (distinctValuesArr.length >= 2) {
          for (let i = 0; i < distinctValuesArr.length; i++) {
            for (let j = i + 1; j < distinctValuesArr.length; j++) {
              const distance = getLevenshteinDistance(distinctValuesArr[i], distinctValuesArr[j]);
              // Suggest spelling mismatch if distance is between 1 and 2
              if (distance > 0 && distance <= 2) {
                isFuzzyMatch = true;
              }
            }
          }
        }

        // Determine AI/Rule-based suggestion
        // 1. Prefer Identity registry value (Aadhaar equivalent primary source)
        const identityVal = fieldValues.find(fv => fv.department_code === 'IDENTITY')?.value;
        // 2. Fallback to master value
        const suggestedValue = identityVal || masterValue || distinctValuesArr[0];
        
        const reason = identityVal 
          ? '(Recommended) Matches Aadhaar-seeded Identity Registry (Primary Source)' 
          : '(Recommended) Matches Master Citizen database profile';

        conflicts.push({
          field,
          baseValue: masterValue,
          isFuzzyMatch,
          suggestedValue,
          reason,
          departments: fieldValues.map(fv => ({
            department_code: fv.department_code,
            department_name: fv.department_name,
            native_field: fv.native_field,
            value: fv.value
          }))
        });
      }
    }

    return res.json({
      citizen_id: citizenId,
      conflicts
    });

  } catch (error: any) {
    console.error('Error fetching conflicts:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// POST /api/conflicts/:citizenId/resolve (Admin only resolver)
router.post('/:citizenId/resolve', verifyJWT, requireRole(['admin']), async (req: Request, res: Response) => {
  const { citizenId } = req.params;
  const { fieldName, authoritativeValue } = req.body;

  if (!fieldName || authoritativeValue === undefined) {
    return res.status(400).json({ error: 'fieldName and authoritativeValue are required' });
  }

  // Whitelist to prevent SQL injection
  const whitelistedFields = ['name', 'dob', 'mobile', 'address'];
  if (!whitelistedFields.includes(fieldName.toLowerCase())) {
    return res.status(400).json({ error: `Invalid field: "${fieldName}"` });
  }

  try {
    const pool = getPool();

    // 1. Update citizens master table
    await pool.query(
      `UPDATE citizens SET ${fieldName.toLowerCase()} = ? WHERE citizen_id = ?`,
      [authoritativeValue, citizenId]
    );

    // 2. Fetch all departments to map canonical -> native and update existing rows
    const [depts]: any = await pool.query('SELECT department_id, code FROM departments');
    
    for (const dept of depts) {
      const nativeField = toNative(dept.code, fieldName);
      
      const [existing]: any = await pool.query(
        'SELECT id FROM department_records WHERE citizen_id = ? AND department_id = ? AND field_name = ?',
        [citizenId, dept.department_id, nativeField]
      );

      if (existing.length > 0) {
        await pool.query(
          'UPDATE department_records SET field_value = ?, verified = true WHERE id = ?',
          [authoritativeValue, existing[0].id]
        );
      } else {
        // Only insert if it's a registry that holds this field mapping
        // We check if the department has a mapped field in adapters configuration
        const canonicalBack = toCanonical(dept.code, nativeField);
        if (canonicalBack === fieldName) {
          await pool.query(
            'INSERT INTO department_records (citizen_id, department_id, field_name, field_value, verified) VALUES (?, ?, ?, ?, true)',
            [citizenId, dept.department_id, nativeField, authoritativeValue]
          );
        }
      }
    }

    // 3. Log to audit_log
    await pool.query(
      'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [
        'admin',
        'CONFLICT_RESOLUTION',
        'citizen_record',
        citizenId,
        JSON.stringify({ field: fieldName, resolvedValue: authoritativeValue })
      ]
    );

    // 4. Trigger sync engine updates to all registries
    await triggerFieldSync(citizenId, fieldName, authoritativeValue);

    // 5. Create notification for the citizen
    const notifMsg = `[Data Consistency] An administrator has resolved a data mismatch for your attribute "${fieldName}". The authoritative value "${authoritativeValue}" has been applied.`;
    await pool.query(
      'INSERT INTO notifications (citizen_id, message, channel) VALUES (?, ?, ?)',
      [citizenId, notifMsg, 'inapp']
    );

    return res.json({
      message: 'Conflict resolved. Authoritative value applied and sync engine triggered across registries.',
      citizen_id: citizenId,
      field: fieldName,
      value: authoritativeValue
    });

  } catch (error: any) {
    console.error('Error resolving conflict:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

export default router;

