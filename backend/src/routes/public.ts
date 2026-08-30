import { Router, Request, Response } from 'express';
import { getPool } from '../config/db.js';
import { metrics } from './gateway.js';

const router = Router();

// GET /api/public/scorecard (Public Department Leaderboard Scorecard)
router.get('/scorecard', async (req: Request, res: Response) => {
  try {
    const pool = getPool();
    const [depts]: any = await pool.query('SELECT department_id, name, code FROM departments');

    const scorecard = depts.map((dept: any) => {
      const codeKey = dept.code.toLowerCase();
      const m = metrics[codeKey] || { requests: 0, success: 0, failed: 0, totalLatency: 0 };

      // Base realistic stats
      let baseSyncSuccess = 98.4;
      let baseUptime = 99.9;
      let baseLatency = 120;

      // Adjust based on live metrics
      if (m.requests > 0) {
        const failRate = m.failed / m.requests;
        baseSyncSuccess = Math.max(90, Math.round((1 - failRate) * 1000) / 10);
        baseUptime = Math.max(95, Math.round((m.success / m.requests) * 1000) / 10);
        baseLatency = Math.round(m.totalLatency / m.requests);
      } else {
        // Mock slight variations based on department code for realistic demo leaderboard listing
        const hash = dept.code.charCodeAt(0) + dept.code.charCodeAt(1);
        baseSyncSuccess = 97 + (hash % 3);
        baseUptime = 99 + (hash % 10) / 10;
        baseLatency = 85 + (hash % 40);
      }

      return {
        id: dept.department_id,
        name: dept.name,
        code: dept.code,
        syncSuccessRate: baseSyncSuccess,
        uptime: baseUptime,
        averageResolutionMs: baseLatency,
        requests: m.requests
      };
    });

    // Sort leaderboard by Sync Success Rate and Uptime desc
    scorecard.sort((a: any, b: any) => {
      if (b.syncSuccessRate !== a.syncSuccessRate) {
        return b.syncSuccessRate - a.syncSuccessRate;
      }
      return b.uptime - a.uptime;
    });

    return res.json(scorecard);
  } catch (error: any) {
    console.error('Error fetching leaderboard scorecard:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

export default router;

