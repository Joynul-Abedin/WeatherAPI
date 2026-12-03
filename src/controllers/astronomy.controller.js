// HTTP layer for astronomy
const astronomyService = require('../services/astronomy.service');
const asyncHandler = require('../utils/asyncHandler');
const { withAttribution } = require('../utils/attribution');
const { parseCoordinates, parseDate } = require('../validators/request.validator');

// GET /api/astronomy?lat=&lon=&date=YYYY-MM-DD  (latitude/longitude also accepted)
const getAstronomy = asyncHandler(async (req, res) => {
  const { lat, lon } = parseCoordinates(req.query);
  const date = parseDate(req.query.date);
  res.json(withAttribution(await astronomyService.getAstronomy({ lat, lon, date })));
});

module.exports = { getAstronomy };
