// Keeps stored provider data within the caching limits of the WeatherAPI.com terms
const cron = require('node-cron');
const config = require('../config');
const { purgeExpiredData } = require('../services/retention.service');

async function runPurge() {
  try {
    const { weather, astronomy, atmosphere } = await purgeExpiredData();
    if (weather || astronomy || atmosphere) {
      console.log(`Purged expired data: ${weather} weather, ${astronomy} astronomy, ${atmosphere} atmosphere rows.`);
    }
  } catch (err) {
    console.error('Purge job failed:', err.message);
  }
}

function startPurgeJob() {
  runPurge(); // once at startup, then on schedule
  return cron.schedule(config.cache.purgeSchedule, runPurge);
}

module.exports = { startPurgeJob, runPurge };
