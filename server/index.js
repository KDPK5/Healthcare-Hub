require('dotenv').config();
const { createApp } = require('./app');
const { evaluateComplianceSchedule } = require('./adapters/scheduler');

const PORT = Number(process.env.PORT || 3000);
const app = createApp();

app.listen(PORT, () => {
  console.log(`Healthcare Hub UK server listening on http://localhost:${PORT}`);
  // Automated daily compliance & leaver session-revocation schedule
  const runSchedule = () => {
    evaluateComplianceSchedule('org-1').catch((err) => {
      console.warn('Compliance scheduler tick skipped:', err && err.message ? err.message : err);
    });
  };
  setTimeout(runSchedule, 15 * 1000).unref();
  setInterval(runSchedule, 6 * 3600 * 1000).unref();
});
