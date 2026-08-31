import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { initDatabase, getPool } from './config/db.js';
import authRouter from './routes/auth.js';
import profileRouter from './routes/profile.js';
import identityRouter from './routes/identity.js';
import syncRouter from './routes/sync.js';
import consentRouter from './routes/consent.js';
import departmentRouter from './routes/department.js';
import applicationRouter from './routes/application.js';
import workflowRouter from './routes/workflow.js';
import gatewayRouter from './routes/gateway.js';
import conflictRouter from './routes/conflict.js';
import documentRouter from './routes/document.js';
import notificationRouter from './routes/notification.js';
import adminRouter from './routes/admin.js';
import auditRouter from './routes/audit.js';
import dependencyRouter from './routes/dependency.js';
import onboardingRouter from './routes/onboarding.js';
import publicRouter from './routes/public.js';
import lifeEventRouter from './routes/lifeEvent.js';
import interopRouter from './routes/interop.js';
import { errorHandler } from './middleware/errorHandler.js';
import { registerMapping } from './adapters/index.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({
  origin: '*', // Allow all origins for the prototype
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());
app.use('/uploads', express.static('uploads'));
app.use('/api/auth', authRouter);
app.use('/api/profile', profileRouter);
app.use('/api/identity', identityRouter);
app.use('/api/sync-status', syncRouter);
app.use('/api/consent', consentRouter);
app.use('/api/department', departmentRouter);
app.use('/api/applications', applicationRouter);
app.use('/api/workflows', workflowRouter);
app.use('/api/gateway', gatewayRouter);
app.use('/api/conflicts', conflictRouter);
app.use('/api/documents', documentRouter);
app.use('/api/notifications', notificationRouter);
app.use('/api/admin', adminRouter);
app.use('/api/audit', auditRouter);
app.use('/api/dependencies', dependencyRouter);
app.use('/api/onboarding', onboardingRouter);
app.use('/api/public', publicRouter);
app.use('/api/life-events', lifeEventRouter);
app.use('/api/interop', interopRouter);

// Health Check Route
app.get('/api/health', async (req, res) => {
  try {
    const pool = getPool();
    // Test query to make sure DB connection is live
    await pool.query('SELECT 1');
    res.json({
      status: 'OK',
      timestamp: new Date().toISOString(),
      database: 'connected'
    });
  } catch (error: any) {
    res.status(500).json({
      status: 'ERROR',
      timestamp: new Date().toISOString(),
      database: 'disconnected',
      error: error.message
    });
  }
});

// Mock Department APIs
app.get('/api/mock/:department', (req, res) => {
  const { department } = req.params;
  res.json({
    status: 'success',
    department: department.toUpperCase(),
    message: `Mock API response from ${department} department.`,
    data: {
      verified: true,
      last_updated: new Date().toISOString()
    }
  });
});

app.use(errorHandler);

async function startServer() {
  try {
    await initDatabase();
    
    // Load connected dynamic department mappings on startup
    const pool = getPool();
    const [connectedDepts]: any = await pool.query(
      "SELECT code, field_mappings FROM onboarding_requests WHERE stage = 'connected'"
    );
    for (const row of connectedDepts) {
      if (row.field_mappings) {
        const parsedMappings = typeof row.field_mappings === 'string' ? JSON.parse(row.field_mappings) : row.field_mappings;
        registerMapping(row.code, parsedMappings);
      }
    }
    console.log(`[Server] Loaded ${connectedDepts.length} dynamic department adapters from database.`);

    app.listen(PORT, () => {
      console.log(`MahaSetu Backend listening on http://localhost:${PORT}`);
      console.log(`Health check available at http://localhost:${PORT}/api/health`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();

