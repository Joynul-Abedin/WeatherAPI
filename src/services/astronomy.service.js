// Astronomy business logic: cache first, then a cached forecast, then the provider
const config = require('../config');
const weatherApi = require('../clients/weatherApi.client');
const astronomyRepository = require('../repositories/astronomy.repository');
const weatherService = require('./weather.service');
const { endOfUtcDay, toIsoDate } = require('../utils/date');

const TTL_MS = config.cache.astronomyTtlHours * 60 * 60 * 1000;

// date is a Date at UTC midnight (validated by the controller)
async function getAstronomy({ lat, lon, date }) {
  const cached = await astronomyRepository.findNearest(
    lat, lon, date, endOfUtcDay(date), config.cache.astronomyRadiusMeters
  );
  if (cached) return cached;

  const isoDate = toIsoDate(date);

  // forecast.json already contains astronomy for each forecast day: reuse it for free
  const fromForecast = await weatherService.findCachedForecastDay(lat, lon, isoDate);
  if (fromForecast) {
    const { coordinates, ...location } = fromForecast.report.location;
    return astronomyRepository.create({
      lat,
      lon,
      data: { location, astronomy: { astro: fromForecast.day.astro } },
      date,
      // forecast data may be kept 24 hours from when it was fetched, not from now
      expiresAt: new Date(new Date(fromForecast.report.createdAt).getTime() + TTL_MS)
    });
  }

  const data = await weatherApi.getAstronomy(lat, lon, isoDate);
  return astronomyRepository.create({ lat, lon, data, date, expiresAt: new Date(Date.now() + TTL_MS) });
}

module.exports = { getAstronomy };
