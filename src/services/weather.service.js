// Weather business logic: cache rules, date handling, history
const config = require('../config');
const weatherApi = require('../clients/weatherApi.client');
const weatherRepository = require('../repositories/weather.repository');
const historyRepository = require('../repositories/history.repository');
const ApiError = require('../utils/ApiError');
const { startOfUtcDay, addUtcDays, toIsoDate } = require('../utils/date');

const RADIUS = config.cache.weatherRadiusMeters;
const { forecastDays, historyDays } = config.weatherApi;

// One provider call; result kept only for the cache TTL (provider terms)
async function fetchAndStore(lat, lon) {
  const data = await weatherApi.getForecast(lat, lon);
  const location = {
    ...data.location,
    coordinates: { type: 'Point', coordinates: [data.location.lon, data.location.lat] }
  };
  return weatherRepository.create({
    lat: data.location.lat,
    lon: data.location.lon,
    location,
    current: data.current,
    forecast: data.forecast,
    ttlMinutes: config.cache.weatherTtlMinutes
  });
}

// Current conditions + forecast: from the cache if fresh, else one provider call
async function getCurrentReport(lat, lon) {
  return (await weatherRepository.findFresh(lat, lon, RADIUS)) || fetchAndStore(lat, lon);
}

// Past days come from history.json, which may be stored without a time limit
async function getHistory(lat, lon, date) {
  const today = startOfUtcDay(new Date());
  if (date < addUtcDays(today, -historyDays)) {
    throw ApiError.badRequest(
      `History is only available for the past ${historyDays} day(s) on the current plan (WEATHER_API_HISTORY_DAYS).`
    );
  }

  const isoDate = toIsoDate(date);
  const stored = await historyRepository.findNearest(lat, lon, isoDate, RADIUS);
  if (stored) return stored;

  const data = await weatherApi.getHistory(lat, lon, isoDate);
  const day = data.forecast?.forecastday?.[0];
  if (!day) throw ApiError.notFound('No historical weather data for this location and date.');

  return historyRepository.create({
    lat: data.location.lat,
    lon: data.location.lon,
    isoDate,
    location: data.location,
    day
  });
}

// date is a Date at UTC midnight (validated by the controller)
async function getWeather({ lat, lon, date }) {
  const today = startOfUtcDay(new Date());
  if (date < today) return getHistory(lat, lon, date);

  if (date > addUtcDays(today, forecastDays - 1)) {
    throw ApiError.badRequest(`date must be within the next ${forecastDays} days.`);
  }
  // Today's report holds the forecast for the upcoming days too
  return getCurrentReport(lat, lon);
}

// POST /fetch: fetch new data, unless the cached copy is younger than the
// provider's own update interval (a new call would return the same data)
async function refresh(lat, lon) {
  const cached = await weatherRepository.findFresh(lat, lon, RADIUS);
  const minAgeMs = config.cache.minRefreshMinutes * 60 * 1000;
  if (cached && Date.now() - new Date(cached.createdAt).getTime() < minAgeMs) {
    return { report: cached, fetched: false };
  }
  return { report: await fetchAndStore(lat, lon), fetched: true };
}

// A cached forecast day near (lat, lon), without calling the provider (used by astronomy)
async function findCachedForecastDay(lat, lon, isoDate) {
  const report = await weatherRepository.findFresh(lat, lon, RADIUS);
  const day = report?.forecast?.forecastday?.find(d => d.date === isoDate);
  return day ? { report, day } : null;
}

module.exports = { getWeather, refresh, findCachedForecastDay };
