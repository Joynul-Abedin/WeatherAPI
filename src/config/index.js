// Central configuration: all environment access lives here
require('dotenv').config();

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function number(name, fallback) {
  const value = process.env[name];
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error(`Environment variable ${name} must be a number`);
  return parsed;
}

function trustProxy(value) {
  if (value === undefined || value === '' || value === 'false') return false;
  if (value === 'true') return true;
  return Number.isFinite(Number(value)) ? Number(value) : value;
}

// WeatherAPI.com terms: current conditions may be cached for at most 60 minutes.
// Expired rows are purged every 5 minutes, so the TTL is capped at 55.
const MAX_WEATHER_TTL_MINUTES = 55;
const weatherTtl = number('WEATHER_CACHE_TTL_MINUTES', 30);
if (weatherTtl > MAX_WEATHER_TTL_MINUTES) {
  console.warn(`WEATHER_CACHE_TTL_MINUTES capped at ${MAX_WEATHER_TTL_MINUTES} (provider terms allow 60 minutes max).`);
}

// Required end-user disclaimer. WeatherAPI.com's terms ("END-USER DISCLAIMER OBLIGATION", https://www.weatherapi.com/terms, read 2026-12-04)
// give the minimum wording: this is it, word for word. Do not set WEATHER_DISCLAIMER to anything weaker.
const DEFAULT_DISCLAIMER =
  'Weather information displayed here is provided for general informational purposes only. ' +
  'Forecasts and conditions are probabilistic and may not be accurate for your specific location or time. ' +
  'This data should not be used as the sole basis for decisions involving personal safety, aviation, marine navigation, ' +
  'emergency planning, or other safety-critical activities. ' +
  'Always consult official meteorological services and relevant authorities for decisions where accuracy is critical.';

module.exports = {
  port: Number(process.env.PORT) || 3000,
  host: process.env.HOST || '0.0.0.0', // 127.0.0.1 in production: only nginx reaches the app
  databaseUrl: required('DATABASE_URL'),
  jwtSecret: process.env.JWT_SECRET,
  trustProxy: trustProxy(process.env.TRUST_PROXY),

  weatherApi: {
    baseUrl: 'https://api.weatherapi.com/v1',
    key: required('OPENWEATHER_API_KEY'), // a weatherapi.com key, despite the name
    timeoutMs: 10000,
    forecastDays: number('WEATHER_API_FORECAST_DAYS', 3), // Free plan: 3 days
    historyDays: number('WEATHER_API_HISTORY_DAYS', 1), // Free plan: past day only
    monthlyCallLimit: number('WEATHER_API_MONTHLY_LIMIT', 100000), // Free plan: 100k/month
    maxRequestsPerSecond: number('WEATHER_API_MAX_RPS', 10), // Free plan: 10/second
    maxRetries: 2,
    coordinatePrecision: 2 // round lat/lon to ~1 km so nearby requests share one call
  },

  cache: {
    weatherTtlMinutes: Math.min(weatherTtl, MAX_WEATHER_TTL_MINUTES),
    minRefreshMinutes: 15, // provider updates current conditions every 10-15 minutes
    astronomyTtlHours: 24, // treated as forecast data: 24 hours max
    weatherRadiusMeters: 5000,
    astronomyRadiusMeters: 100000,
    purgeSchedule: '*/5 * * * *' // delete expired provider data every 5 minutes
  },

  // GET /api/v1/atmosphere: what the Glyph widgets read. One stored forecast per 0.1 degree cell (about 11 km), shared by everyone in it.
  atmosphere: {
    cellDegrees: 0.1, // positions are rounded to this before anything else happens; finer ones are never stored or sent on
    refreshMinutes: number('ATMOSPHERE_REFRESH_MINUTES', 180), // a cell is fetched again when asked for after this long
    forecastMaxHours: 24, // provider terms: forecast data may be cached 24 hours; past that the cell is deleted and never served
    currentMaxMinutes: 55, // provider terms: current conditions 60 minutes; after this the forecast hour stands in
    maxProviderCallsPerHour: number('ATMOSPHERE_MAX_CALLS_PER_HOUR', 250), // a scan of many cells cannot burn the monthly quota in a day
    ratePerMinute: number('ATMOSPHERE_RATE_PER_MINUTE', 20) // per client IP; a phone needs one a few minutes
  },

  rateLimit: {
    windowMs: 60 * 1000,
    maxRequests: number('RATE_LIMIT_PER_MINUTE', 60) // per client IP
  },

  attribution: {
    source: 'WeatherAPI.com',
    url: 'https://www.weatherapi.com/',
    text: 'Powered by WeatherAPI.com',
    disclaimer: process.env.WEATHER_DISCLAIMER || DEFAULT_DISCLAIMER
  }
};
