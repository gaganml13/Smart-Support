const { port } = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { startEmailReader, stopEmailReader } = require('./services/emailReader');
const { resumePending } = require('./services/pipeline');
const { startSpikeDetector, stopSpikeDetector } = require('./jobs/spikeDetector');
const { startReportScheduler, stopReportScheduler } = require('./jobs/reportGenerator');
const { startRetrainJob, stopRetrainJob } = require('./jobs/retrainJob');
const { ensureAccessData } = require('./services/access.service');
const settings = require('./services/settings.service');
const kb = require('./services/knowledgeBase');
const app = require('./app');

async function start() {
  try {
    await connectDB();
    await ensureAccessData(); // roles, default teams, user and ticket migration
    await kb.migrateJson(); // one-time import of data/knowledgeBase.json
    await Promise.all([kb.refresh(), settings.load()]);
    const server = app.listen(port, () => console.log(`SupportIQ API on http://localhost:${port}/api`));

    resumePending().catch((err) => console.error('Could not resume pipeline:', err.message));
    startEmailReader();
    startSpikeDetector();
    startReportScheduler();
    startRetrainJob();

    // Graceful shutdown
    const shutdown = async (signal) => {
      console.log(`${signal} received, shutting down`);
      stopEmailReader();
      stopSpikeDetector();
      stopReportScheduler();
      stopRetrainJob();
      server.close(async () => {
        await disconnectDB();
        process.exit(0);
      });
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

process.on('unhandledRejection', (err) => {
  console.error('Unhandled rejection:', err);
});

start();
