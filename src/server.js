// Entry point: connect to the database, start HTTP server and the data purge job
const config = require('./config');
const createApp = require('./app');
const pool = require('./db/pool');
const { initDb } = require('./db/schema');
const { startPurgeJob } = require('./jobs/purgeExpired.job');

async function start() {
  await initDb();
  console.log('Connected to PostgreSQL');

  const server = createApp().listen(config.port, config.host, () => {
    console.log(`Listening on ${config.host}:${config.port}...`);
    // PM2 (wait_ready) switches traffic to this instance only after this signal
    if (process.send) process.send('ready');
  });
  const purgeJob = startPurgeJob();

  const shutdown = signal => {
    console.log(`${signal} received, shutting down...`);
    purgeJob.stop();
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
    server.closeIdleConnections(); // don't wait for idle keep-alive sockets
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
