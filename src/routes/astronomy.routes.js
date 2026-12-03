const express = require('express');
const astronomyController = require('../controllers/astronomy.controller');

const router = express.Router();

router.get('/astronomy', astronomyController.getAstronomy);

module.exports = router;
