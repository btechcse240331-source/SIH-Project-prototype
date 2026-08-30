import { Router, Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { verifyJWT, requireRole, AuthenticatedRequest } from '../middleware/auth.js';
import { getPool } from '../config/db.js';

const router = Router();

interface DepartmentMetrics {
  requests: number;
  success: number;
  failed: number;
  totalLatency: number;
}

const RETRY_MAX_COUNT = 4;
const RETRY_BASE_DELAY_MS = 5000;

async function queueFailedRequest(citizenId: string, departmentCode: string, payload: Record<string, any>) {
  const pool = getPool();

  const [deptRows]: any = await pool.query(
    'SELECT department_id FROM departments WHERE code = ?',
    [departmentCode.toUpperCase()]
  );

  const departmentId = deptRows[0]?.department_id ?? null;

  await pool.query(
    'INSERT INTO failed_requests (citizen_id, department_id, payload, retry_count, status) VALUES (?, ?, ?, 0, "queued")',
    [citizenId, departmentId, JSON.stringify(payload)]
  );
}

export async function processRetryQueue() {
  const pool = getPool();

  try {
    const [failedRequests]: any = await pool.query(
      'SELECT * FROM failed_requests WHERE status IN ("queued", "retrying") ORDER BY id ASC'
    );

    for (const request of failedRequests) {
      const retryCount = Number(request.retry_count || 0);
      const lastUpdated = new Date(request.updated_at || request.created_at).getTime();
      const nextRetryDelay = RETRY_BASE_DELAY_MS * Math.pow(2, retryCount);

      if (Date.now() - lastUpdated < nextRetryDelay) {
        continue;
      }

      const payload = typeof request.payload === 'string' ? JSON.parse(request.payload) : request.payload;
      const deptKey = payload.department || payload.deptCode || 'identity';
      const departmentCode = deptKey.toString().toUpperCase();
      const retryUrl = payload.targetPath ? `http://localhost:${payload.localPort || 3001}${payload.targetPath}` : null;

      if (!retryUrl) {
        await pool.query('UPDATE failed_requests SET status = "dead" WHERE id = ?', [request.id]);
        continue;
      }

      await pool.query('UPDATE failed_requests SET status = "retrying", retry_count = retry_count + 1 WHERE id = ?', [request.id]);

      try {
        const response = await fetch(retryUrl, {
          method: payload.method || 'POST',
          headers: payload.headers || {},
          body: payload.body ? JSON.stringify(payload.body) : undefined
        });

        const retryData: any = await response.json().catch(() => null);

        if (!response.ok) {
          throw new Error((retryData && typeof retryData === 'object' && 'error' in retryData ? String(retryData.error) : '') || `Retry failed for ${departmentCode}`);
        }

        await pool.query('UPDATE failed_requests SET status = "resolved" WHERE id = ?', [request.id]);
        console.log(`[RetryQueue] Resolved failed request #${request.id} for ${departmentCode}`);
      } catch (error: any) {
        const updatedRetryCount = retryCount + 1;
        if (updatedRetryCount >= RETRY_MAX_COUNT) {
          await pool.query('UPDATE failed_requests SET status = "dead", retry_count = ? WHERE id = ?', [updatedRetryCount, request.id]);
          console.warn(`[RetryQueue] Marked failed request #${request.id} as dead after ${updatedRetryCount} retries.`);
        } else {
          await pool.query('UPDATE failed_requests SET status = "queued", retry_count = ? WHERE id = ?', [updatedRetryCount, request.id]);
          console.warn(`[RetryQueue] Retried failed request #${request.id} but it failed again; re-queued for later.`);
        }
      }
    }
  } catch (error) {
    console.error('[RetryQueue] Error processing failed_requests queue:', error);
  }
}

// In-memory metrics store
const metrics: Record<string, DepartmentMetrics> = {
  identity: { requests: 48, success: 48, failed: 0, totalLatency: 2160 },
  pan: { requests: 35, success: 35, failed: 0, totalLatency: 1330 },
  transport: { requests: 58, success: 56, failed: 2, totalLatency: 3016 },
  revenue: { requests: 12, success: 11, failed: 1, totalLatency: 780 },
  municipal: { requests: 24, success: 24, failed: 0, totalLatency: 960 },
  welfare: { requests: 8, success: 8, failed: 0, totalLatency: 240 }
};

// Rate limiter: 100 requests per 15 minutes per citizen
const gatewayLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  keyGenerator: (req: any) => {
    return req.citizen?.citizen_id || req.ip || 'anonymous';
  },
  handler: (req: Request, res: Response) => {
    res.status(429).json({
      error: 'Too many requests sent through the interop gateway. Rate limit exceeded.',
      code: 'GATEWAY_RATE_LIMIT_EXCEEDED',
      retry_after_mins: 15
    });
  }
});

// GET /api/gateway/metrics (Admin only lookup)
router.get('/metrics', verifyJWT, requireRole(['admin']), (req: Request, res: Response) => {
  const result: Record<string, any> = {};
  for (const dept of Object.keys(metrics)) {
    const d = metrics[dept];
    result[dept] = {
      requests: d.requests,
      success: d.success,
      failed: d.failed,
      averageLatencyMs: d.requests > 0 ? Math.round(d.totalLatency / d.requests) : 0
    };
  }
  return res.json(result);
});

// ALL /api/gateway/:department/:action (Enforces JWT, rate-limit, RBAC, and redirects)
router.all('/:department/:action', verifyJWT, gatewayLimiter, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const { department, action } = req.params;
  const citizenId = req.citizen?.citizen_id || 'System';

  const validDepts = ['identity', 'pan', 'transport', 'revenue', 'municipal', 'welfare'];
  if (!validDepts.includes(department.toLowerCase())) {
    return res.status(404).json({ error: `Invalid department: "${department}"` });
  }

  const startTime = Date.now();
  const deptKey = department.toLowerCase();
  const localPort = req.socket.localPort || 3001;

  // Determine the target internal path
  let targetPath = '';
  if (action === 'record') {
    const params = new URLSearchParams(req.query as any);
    params.set('deptCode', department.toUpperCase());
    targetPath = `/api/department/record?${params.toString()}`;
  } else if (action === 'sync-status') {
    targetPath = `/api/sync-status/${citizenId}`;
  } else if (action === 'update-name') {
    targetPath = `/api/identity/update-name`;
  } else {
    targetPath = `/api/mock/${department}`;
  }

  try {
    const pool = getPool();

    // Log the incoming gateway request to database audit_log
    await pool.query(
      'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [
        citizenId,
        'GATEWAY_REQUEST_INTERCEPTED',
        'gateway_route',
        `${department}/${action}`,
        JSON.stringify({ method: req.method, query: req.query, path: targetPath })
      ]
    );

    const forwardPayload = {
      department,
      deptCode: department.toUpperCase(),
      method: req.method,
      targetPath,
      localPort,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': req.headers.authorization || ''
      },
      body: req.body
    };

    // Forward the request to the local server handler
    const response = await fetch(`http://localhost:${localPort}${targetPath}`, {
      method: req.method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': req.headers.authorization || ''
      },
      body: req.method !== 'GET' && req.method !== 'HEAD' ? JSON.stringify(req.body) : undefined
    });

    const resData = await response.json().catch(() => null);

    // Measure latency
    const latency = Date.now() - startTime;

    // Update in-memory metrics
    if (metrics[deptKey]) {
      metrics[deptKey].requests++;
      if (response.ok) {
        metrics[deptKey].success++;
      } else {
        metrics[deptKey].failed++;
      }
      metrics[deptKey].totalLatency += latency;
    }

    // Return the response back to client
    return res.status(response.status).json(resData || { message: 'Empty response body' });

  } catch (error: any) {
    if (metrics[deptKey]) {
      metrics[deptKey].requests++;
      metrics[deptKey].failed++;
      metrics[deptKey].totalLatency += (Date.now() - startTime);
    }

    try {
      await queueFailedRequest(citizenId, department, {
        department,
        deptCode: department.toUpperCase(),
        method: req.method,
        targetPath,
        localPort,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': req.headers.authorization || ''
        },
        body: req.body
      });

      return res.status(202).json({
        message: 'Request queued — will be processed automatically',
        queued: true,
        department,
        citizen_id: citizenId
      });
    } catch (queueError) {
      console.error('[Gateway] Failed to queue request for retry:', queueError);
      return next(error);
    }
  }
});

setInterval(() => {
  processRetryQueue().catch((error) => {
    console.error('[Gateway] Retry queue worker error:', error);
  });
}, 15000);

export default router;
export { metrics };
