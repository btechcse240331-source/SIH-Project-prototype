import { EventEmitter } from 'events';
import { getPool } from '../config/db.js';
import { toNative } from '../adapters/index.js';

export const syncEvents = new EventEmitter();

interface NameUpdatedPayload {
  citizenId: string;
  newName: string;
  oldName: string;
}

syncEvents.on('NAME_UPDATED', async (payload: NameUpdatedPayload) => {
  const { citizenId, newName } = payload;
  console.log(`[SyncEngine] Received NAME_UPDATED for ${citizenId} -> "${newName}"`);
  try {
    await triggerFieldSync(citizenId, 'name', newName, 'IDENTITY');
  } catch (error) {
    console.error('[SyncEngine] Error triggering NAME_UPDATED synchronization:', error);
  }
});

/**
 * Initiates the asynchronous synchronization process for any field across departments.
 */
export async function triggerFieldSync(
  citizenId: string,
  fieldName: string,
  newValue: string,
  excludeDeptCode?: string
) {
  const pool = getPool();
  try {
    // 1. Fetch dependent department IDs for this attribute from the Service Dependency Engine
    const [dependencies]: any = await pool.query(
      'SELECT DISTINCT department_id FROM service_dependencies WHERE attribute_name = ? AND is_dependent = true',
      [fieldName]
    );

    const dependentDeptIds = dependencies.map((row: any) => row.department_id);

    if (dependentDeptIds.length === 0) {
      console.log(`[SyncEngine] No dependent departments found for attribute "${fieldName}". Sync skipped.`);
      return;
    }

    // 2. Fetch target departments that are dependent
    let query = 'SELECT department_id, name, code FROM departments WHERE department_id IN (?)';
    const params: any[] = [dependentDeptIds];
    if (excludeDeptCode) {
      query += ' AND code != ?';
      params.push(excludeDeptCode);
    }
    const [depts]: any = await pool.query(query, params);

    // 2. Create pending update requests for each department
    const requestsToInsert = depts.map((d: any) => [
      citizenId,
      d.department_id,
      fieldName,
      newValue,
      'pending'
    ]);

    if (requestsToInsert.length === 0) return;

    // Bulk insert requests
    const [insertResult]: any = await pool.query(
      'INSERT INTO dept_update_requests (citizen_id, department_id, field_name, new_value, status) VALUES ?',
      [requestsToInsert]
    );

    const affectedRows = insertResult.affectedRows;

    // Fetch the inserted requests to get their IDs
    const [insertedRequests]: any = await pool.query(
      'SELECT id, department_id FROM dept_update_requests WHERE citizen_id = ? AND field_name = ? AND new_value = ? ORDER BY id ASC LIMIT ?',
      [citizenId, fieldName, newValue, affectedRows]
    );

    // 3. Dispatch simulations for each request in parallel
    insertedRequests.forEach((req: any) => {
      const dept = depts.find((d: any) => d.department_id === req.department_id);
      if (!dept) return;

      simulateDepartmentSync(req.id, citizenId, dept.department_id, dept.code, fieldName, newValue);
    });

  } catch (error) {
    console.error(`[SyncEngine] Failed to initialize sync requests for field "${fieldName}":`, error);
    throw error;
  }
}

async function simulateDepartmentSync(
  requestId: number,
  citizenId: string,
  departmentId: number,
  deptCode: string,
  fieldName: string,
  newValue: string
) {
  const pool = getPool();

  try {
    // Phase 1: Transition from 'pending' -> 'update_requested' (staggered delay)
    const startDelay = 1000 + Math.random() * 1000; // 1s - 2s
    await new Promise((resolve) => setTimeout(resolve, startDelay));

    await pool.query(
      "UPDATE dept_update_requests SET status = 'update_requested' WHERE id = ?",
      [requestId]
    );
    console.log(`[SyncEngine] Request #${requestId} (${deptCode}) transitioned to UPDATE_REQUESTED`);

    // Phase 2: Transition from 'update_requested' -> 'updated' or 'verification' (staggered processing time)
    const processDelay = 2500 + Math.random() * 1500; // 2.5s - 4s
    await new Promise((resolve) => setTimeout(resolve, processDelay));

    // Determine target state based on department rules
    let finalStatus: 'updated' | 'verification' = 'verification';
    if (deptCode === 'PAN' || deptCode === 'TRANSPORT') {
      finalStatus = 'updated';
    }

    await pool.query(
      "UPDATE dept_update_requests SET status = ? WHERE id = ?",
      [finalStatus, requestId]
    );
    console.log(`[SyncEngine] Request #${requestId} (${deptCode}) finished with status: ${finalStatus.toUpperCase()}`);

    // If final status is 'updated', update the department records to reflect the new value and set verified to true
    if (finalStatus === 'updated') {
      // Upsert record in department_records using the native field name
      const nativeField = toNative(deptCode, fieldName);
      const [existing]: any = await pool.query(
        'SELECT id FROM department_records WHERE citizen_id = ? AND department_id = ? AND field_name = ?',
        [citizenId, departmentId, nativeField]
      );

      if (existing.length > 0) {
        await pool.query(
          'UPDATE department_records SET field_value = ?, verified = true WHERE id = ?',
          [newValue, existing[0].id]
        );
      } else {
        await pool.query(
          'INSERT INTO department_records (citizen_id, department_id, field_name, field_value, verified) VALUES (?, ?, ?, ?, true)',
          [citizenId, departmentId, nativeField, newValue]
        );
      }
      console.log(`[SyncEngine] Updated department_records for ${deptCode} -> ${fieldName}: "${newValue}"`);
    }

    // Insert sync notification for the citizen
    const notifMsg = finalStatus === 'updated'
      ? `[Data Sync] Your profile attribute "${fieldName}" has been successfully synchronized and updated in the ${deptCode} registry.`
      : `[Data Sync] Your profile update in the ${deptCode} registry requires manual verification.`;
      
    await pool.query(
      'INSERT INTO notifications (citizen_id, message, channel) VALUES (?, ?, ?)',
      [citizenId, notifMsg, 'inapp']
    );

    // Log the sync event to audit log
    await pool.query(
      'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [
        'SyncEngine',
        'SYNC_RESOLUTION',
        'dept_update_request',
        requestId.toString(),
        JSON.stringify({ department_code: deptCode, status: finalStatus, field: fieldName })
      ]
    );

  } catch (error) {
    console.error(`[SyncEngine] Error in sync simulation for Request #${requestId} (${deptCode}):`, error);
    try {
      await pool.query(
        "UPDATE dept_update_requests SET status = 'failed' WHERE id = ?",
        [requestId]
      );
    } catch (e) {
      console.error('[SyncEngine] Failed to mark request as FAILED:', e);
    }
  }
}
