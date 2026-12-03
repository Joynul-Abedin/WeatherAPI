const express = require('express');
const weatherController = require('../controllers/weather.controller');

const router = express.Router();

router.get('/weather', weatherController.getWeather);
router.post('/fetch', weatherController.fetchWeather);

module.exports = router;
