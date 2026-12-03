// The weather the Glyph widgets read: one stored forecast per 0.1 degree cell (about 11 km), shared by everyone in it.
//
// How it keeps the provider bill at zero and the data honest:
//  - the position is rounded to the cell first and the rounded centre is all that goes on (never stored, never logged);
//  - a cell's forecast is reused for ATMOSPHERE_REFRESH_MINUTES (default 3 hours) and never past 24 hours (provider terms);
//  - "now" is the provider's current conditions while they are under 55 minutes old, else the forecast hour that contains the moment;
//  - when the provider fails, is out of quota or the hourly call budget is spent, a stored cell is served as it is (marked `stale`);
//    with nothing stored the answer is a 503 and the app falls back to another source.
const config = require('../config');
const weatherApi = require('../clients/weatherApi.client');
const atmosphereRepository = require('../repositories/atmosphere.repository');
const { toStored, toResponse } = require('../atmosphere/atmosphere.mapper');
const ApiError = require('../utils/ApiError');

const cfg = config.atmosphere;

// Rounds to the cell and gives its key and its centre ("-0.0" is "0.0").
function cellOf(lat, lon) {
  const snap = value => {
    const snapped = Math.round(value / cfg.cellDegrees) * cfg.cellDegrees;
    return Number((snapped === 0 ? 0 : snapped).toFixed(1));
  };
  const cellLat = snap(lat);
  const cellLon = snap(lon);
  return { key: `${cellLat.toFixed(1)},${cellLon.toFixed(1)}`, lat: cellLat, lon: cellLon };
}

// A scan of many cells cannot spend the monthly quota in a day: at most N provider calls an hour for this endpoint.
const recentCalls = [];
function takeCallBudget(now = Date.now()) {
  while (recentCalls.length && now - recentCalls[0] >= 3600 * 1000) recentCalls.shift();
  if (recentCalls.length >= cfg.maxProviderCallsPerHour) return false;
  recentCalls.push(now);
  return true;
}

async function refresh(cell) {
  if (!takeCallBudget()) throw ApiError.serviceUnavailable('The weather service is busy. Try again later.');
  const data = await weatherApi.getForecast(cell.lat, cell.lon);
  const { forecast, current } = toStored(data);
  return atmosphereRepository.save({
    cell: cell.key,
    forecast,
    current,
    forecastMaxHours: cfg.forecastMaxHours,
    currentMaxMinutes: cfg.currentMaxMinutes
  });
}

async function getAtmosphere({ lat, lon }, now = new Date()) {
  const cell = cellOf(lat, lon);
  const stored = await atmosphereRepository.find(cell.key);
  const ageMs = stored ? now - new Date(stored.fetchedAt) : Infinity;

  let served = stored;
  let stale = false;
  if (!stored || ageMs >= cfg.refreshMinutes * 60 * 1000) {
    try {
      served = await refresh(cell);
    } catch (err) {
      if (!stored) throw err;
      // Keep the last forecast on screen; the next request tries again. The message holds no position.
      console.error(`Atmosphere refresh failed, serving the stored cell: ${err.message}`);
      stale = true;
    }
  }

  const body = toResponse({ forecast: served.forecast, current: served.current, fetchedAt: served.fetchedAt }, now, config.attribution);
  return stale ? { ...body, stale: true } : body;
}

module.exports = { getAtmosphere, cellOf, takeCallBudget };
