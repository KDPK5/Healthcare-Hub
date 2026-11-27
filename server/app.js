const express = require('express');
const path = require('path');

const authRoutes = require('./routes/auth');
const refereesRoutes = require('./routes/referees');
const stateRoutes = require('./routes/state');
const { router: evidenceRouter } = require('./routes/evidence');
const formsRoutes = require('./routes/forms');
const staffRoutes = require('./routes/staff');
const leavePayrollRoutes = require('./routes/leavePayroll');
const fleetJobsRoutes = require('./routes/fleetJobs');
const complianceRoutes = require('./routes/compliance');

function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: false }));

  // Public health check & single-use referee reply portal
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'healthcare-hub-uk', timestamp: new Date().toISOString() });
  });
  app.use('/api/v1', refereesRoutes);

  // Strict Auth routes
  app.use('/api/v1/auth', authRoutes);

  // Authenticated domain APIs
  app.use('/api/v1', stateRoutes);
  app.use('/api/v1', evidenceRouter);
  app.use('/api/v1', formsRoutes);
  app.use('/api/v1', staffRoutes);
  app.use('/api/v1', leavePayrollRoutes);
  app.use('/api/v1', fleetJobsRoutes);
  app.use('/api/v1', complianceRoutes);

  // Serve modular frontend static files
  const publicDir = path.resolve(__dirname, '..', 'public');
  app.use(express.static(publicDir, { index: 'index.html' }));

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ code: 'ENDPOINT_NOT_FOUND', detail: `No route for ${req.method} ${req.path}` });
    }
    return res.sendFile(path.join(publicDir, 'index.html'));
  });

  // Centralised error handler
  app.use((err, _req, res, _next) => {
    const status = err.status || 500;
    const code = err.code || 'INTERNAL_ERROR';
    const detail = err.message || 'Internal server error';
    if (status >= 500) console.error('[API ERROR]', err);
    res.status(status).json({ code, detail });
  });

  return app;
}

module.exports = { createApp };
