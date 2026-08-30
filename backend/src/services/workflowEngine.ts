import { getPool } from '../config/db.js';

export async function processWorkflow(workflowId: number) {
  console.log(`[WorkflowEngine] Starting orchestration for Workflow #${workflowId}...`);
  const pool = getPool();

  try {
    // 1. Fetch workflow detail & steps
    const [workflows]: any = await pool.query(
      'SELECT name, citizen_id FROM workflows WHERE id = ?',
      [workflowId]
    );

    if (workflows.length === 0) return;
    const workflow = workflows[0];

    const [steps]: any = await pool.query(
      `SELECT s.id, s.department_id, d.code as department_code 
       FROM workflow_steps s 
       JOIN departments d ON s.department_id = d.department_id 
       WHERE s.workflow_id = ?`,
      [workflowId]
    );

    // 2. Set overall workflow status to 'processing'
    await pool.query('UPDATE workflows SET status = "processing" WHERE id = ?', [workflowId]);

    // 3. Process each step in parallel asynchronously
    steps.forEach((step: any) => {
      executeWorkflowStep(workflowId, workflow.name, workflow.citizen_id, step.id, step.department_code);
    });

  } catch (error) {
    console.error(`[WorkflowEngine] Error in workflow #${workflowId} processing:`, error);
  }
}

async function executeWorkflowStep(
  workflowId: number,
  workflowName: string,
  citizenId: string,
  stepId: number,
  deptCode: string
) {
  const pool = getPool();

  try {
    // Phase 1: Transition step to 'processing'
    const startDelay = 1000 + Math.random() * 1000; // 1s - 2s
    await new Promise(resolve => setTimeout(resolve, startDelay));

    await pool.query(
      'UPDATE workflow_steps SET status = "processing" WHERE id = ?',
      [stepId]
    );
    console.log(`[WorkflowEngine] Workflow #${workflowId} Step #${stepId} (${deptCode}) transitioned to PROCESSING`);

    // Phase 2: Complete the step (simulate backend review delay)
    const completionDelay = 2000 + Math.random() * 2000; // 2s - 4s
    await new Promise(resolve => setTimeout(resolve, completionDelay));

    // For prototype purposes, auto-approve all departments.
    // PAN, TRANSPORT, IDENTITY: Instant approvals
    // REVENUE, MUNICIPAL: Simulate thorough check then approve
    const responseJson = JSON.stringify({
      status: 'verified',
      authorized_by: `SetuGateway:${deptCode}`,
      timestamp: new Date().toISOString(),
      remarks: 'Automated verification check completed successfully.'
    });

    await pool.query(
      'UPDATE workflow_steps SET status = "approved", response = ? WHERE id = ?',
      [responseJson, stepId]
    );
    console.log(`[WorkflowEngine] Workflow #${workflowId} Step #${stepId} (${deptCode}) APPROVED`);

    // Write step audit log
    await pool.query(
      'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [
        `Dept:${deptCode}`,
        'WORKFLOW_STEP_APPROVED',
        'workflow_step',
        stepId.toString(),
        JSON.stringify({ workflow_id: workflowId, step_id: stepId })
      ]
    );

    // Phase 3: Evaluate parent workflow status
    await evaluateWorkflowCompletion(workflowId, workflowName, citizenId);

  } catch (error) {
    console.error(`[WorkflowEngine] Error in executing step #${stepId} (${deptCode}):`, error);
    try {
      await pool.query(
        'UPDATE workflow_steps SET status = "failed" WHERE id = ?',
        [stepId]
      );
      await evaluateWorkflowCompletion(workflowId, workflowName, citizenId);
    } catch (e) {
      console.error('[WorkflowEngine] Failed to mark step as FAILED:', e);
    }
  }
}

async function evaluateWorkflowCompletion(workflowId: number, workflowName: string, citizenId: string) {
  const pool = getPool();

  try {
    // Lock rows for inspection
    const [allSteps]: any = await pool.query(
      'SELECT status FROM workflow_steps WHERE workflow_id = ?',
      [workflowId]
    );

    const statuses = allSteps.map((s: any) => s.status);

    const isAllApproved = statuses.every((s: string) => s === 'approved');
    const hasAnyFailure = statuses.some((s: string) => s === 'failed' || s === 'rejected');
    const isCompleted = statuses.every((s: string) => s === 'approved' || s === 'failed' || s === 'rejected');

    if (hasAnyFailure) {
      // Transition parent workflow to 'rejected' / 'failed'
      await pool.query('UPDATE workflows SET status = "rejected" WHERE id = ?', [workflowId]);
      
      const notifMsg = `Your composite application "${workflowName}" (ID #${workflowId}) was REJECTED/FAILED.`;
      await pool.query(
        'INSERT INTO notifications (citizen_id, message, channel) VALUES (?, ?, ?)',
        [citizenId, notifMsg, 'inapp']
      );
      console.log(`[WorkflowEngine] Workflow #${workflowId} resolved to REJECTED`);
    } else if (isAllApproved) {
      // Transition parent workflow to 'completed'
      await pool.query('UPDATE workflows SET status = "completed" WHERE id = ?', [workflowId]);
      
      const notifMsg = `Your composite application "${workflowName}" (ID #${workflowId}) has been successfully COMPLETED & APPROVED!`;
      await pool.query(
        'INSERT INTO notifications (citizen_id, message, channel) VALUES (?, ?, ?)',
        [citizenId, notifMsg, 'inapp']
      );

      await pool.query(
        'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
        [
          'WorkflowEngine',
          'WORKFLOW_COMPLETED',
          'workflow',
          workflowId.toString(),
          JSON.stringify({ name: workflowName })
        ]
      );
      console.log(`[WorkflowEngine] Workflow #${workflowId} resolved to COMPLETED`);
    }

  } catch (error) {
    console.error(`[WorkflowEngine] Error in workflow completion evaluation for #${workflowId}:`, error);
  }
}

