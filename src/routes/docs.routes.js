// Swagger UI at /api/docs, raw spec at /api/docs/openapi.json
const express = require('express');
const swaggerUi = require('swagger-ui-express');
const openapiSpec = require('../docs/openapi');

const router = express.Router();

router.get('/openapi.json', (req, res) => res.json(openapiSpec));
router.use('/', swaggerUi.serve, swaggerUi.setup(openapiSpec, { customSiteTitle: 'Weather API Docs' }));

module.exports = router;
