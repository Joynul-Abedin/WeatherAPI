// Liveness and readiness checks
const config = require('../config');
const { checkDb } = require('../db/schema');
const usageRepository = require('../repositories/usage.repository');

// GET /api/ping — is the process up?
function ping(req, res) {
  res.send('pong');
}

// GET /api/health — is the database reachable, and how much provider quota is used?
async function health(req, res) {
  try {
    await checkDb();
    const usage = await usageRepository.getCurrentUsage();
    res.json({
      status: 'ok',
      release: process.env.RELEASE_ID || 'dev', // set by deploy/deploy.sh
      database: 'up',
      provider: { ...usage, limit: config.weatherApi.monthlyCallLimit }
    });
  } catch (err) {
    console.error('Health check failed:', err.message);
    res.status(503).json({ status: 'error', database: 'down' });
  }
}

module.exports = { ping, health };
