// HTTP layer for the widget weather: parse the position, call the service, send the answer
const atmosphereService = require('../services/atmosphere.service');
const asyncHandler = require('../utils/asyncHandler');
const { parseCoordinates } = require('../validators/request.validator');

// GET /api/v1/atmosphere?lat=&lon=
const getAtmosphere = asyncHandler(async (req, res) => {
  const { lat, lon } = parseCoordinates(req.query);
  // Everyone in a cell shares the answer, so a CDN or the phone may keep it a few minutes
  res.set('Cache-Control', 'public, max-age=600, stale-while-revalidate=1800');
  res.json(await atmosphereService.getAtmosphere({ lat, lon }));
});

module.exports = { getAtmosphere };
