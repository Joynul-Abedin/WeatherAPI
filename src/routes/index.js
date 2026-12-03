// All API routes, mounted under /api in app.js
const express = require('express');

const router = express.Router();

router.use(require('./health.routes'));
router.use(require('./weather.routes'));
router.use(require('./astronomy.routes'));
router.use(require('./atmosphere.routes'));

module.exports = router;
