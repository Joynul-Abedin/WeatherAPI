// Stricter per-IP limit for /api/v1/atmosphere: every new cell can cost a provider call, so one client must not be able to walk the map
const { rateLimit } = require('express-rate-limit');
const config = require('../config');

module.exports = rateLimit({
  windowMs: 60 * 1000,
  limit: config.atmosphere.ratePerMinute,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many requests. Please slow down.' }
});
