const { port } = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { startEmailReader, stopEmailReader } = require('./services/emailReader');
const app = require('./app');

async function start() {
  try {
    await connectDB();
    const server = app.listen(port, () => console.log(`SupportIQ API on http://localhost:${port}/api`));

    startEmailReader();

    // Graceful shutdown
    const shutdown = async (signal) => {
      console.log(`${signal} received, shutting down`);
      stopEmailReader();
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
