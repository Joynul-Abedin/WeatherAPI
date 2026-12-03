const express = require('express');
const atmosphereController = require('../controllers/atmosphere.controller');
const atmosphereRateLimiter = require('../middleware/atmosphereRateLimiter');

const router = express.Router();

router.get('/v1/atmosphere', atmosphereRateLimiter, atmosphereController.getAtmosphere);

module.exports = router;
