// HTTP layer for weather: parse input, call the service, send the response
const weatherService = require('../services/weather.service');
const asyncHandler = require('../utils/asyncHandler');
const { withAttribution } = require('../utils/attribution');
const { parseCoordinates, parseDate } = require('../validators/request.validator');

// GET /api/weather?lat=&lon=&date=YYYY-MM-DD
const getWeather = asyncHandler(async (req, res) => {
  const { lat, lon } = parseCoordinates(req.query);
  const date = parseDate(req.query.date);
  res.json(withAttribution(await weatherService.getWeather({ lat, lon, date })));
});

// POST /api/fetch  { "lat": 23.8, "lon": 90.4 }
// 201 when new data was fetched, 200 when the cached copy was still current
const fetchWeather = asyncHandler(async (req, res) => {
  const { lat, lon } = parseCoordinates(req.body);
  const { report, fetched } = await weatherService.refresh(lat, lon);
  res.status(fetched ? 201 : 200).json(withAttribution(report));
});

module.exports = { getWeather, fetchWeather };
