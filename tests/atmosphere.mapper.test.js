// Run with `npm test` (node's own test runner; no database or network needed).
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgres://test:test@localhost:5432/test';
process.env.OPENWEATHER_API_KEY = process.env.OPENWEATHER_API_KEY || 'test';

const test = require('node:test');
const assert = require('node:assert/strict');
const fixture = require('./fixtures/london-forecast.json');
const { skyCondition, BY_CODE } = require('../src/atmosphere/skyCondition');
const { toStored, toResponse } = require('../src/atmosphere/atmosphere.mapper');
const { cellOf, takeCallBudget } = require('../src/services/atmosphere.service');
const config = require('../src/config');

// Every sky condition the app knows (SkyCondition in Shared/Services/AtmosphereWeather.swift)
const APP_CONDITIONS = new Set([
  'clear', 'mostlyClear', 'partlyCloudy', 'mostlyCloudy', 'cloudy', 'haze', 'smoke', 'dust', 'fog', 'drizzle', 'sunShowers', 'rain', 'heavyRain',
  'thunderstorm', 'strongStorm', 'flurries', 'snow', 'heavySnow', 'blizzard', 'sleet', 'freezingRain', 'hail', 'breezy', 'windy', 'hot', 'frigid'
]);

const attribution = config.attribution;
const stored = toStored(fixture);
// The fixture was recorded at 2026-12-03 20:21 UTC (current conditions observed at 20:00)
const at = new Date('2026-12-03T20:21:00Z');
const fetchedAt = '2026-12-03T20:21:03.830Z';

test('every provider code maps to a condition the app can draw', () => {
  for (const [code, sky] of Object.entries(BY_CODE)) assert.ok(APP_CONDITIONS.has(sky), `${code} -> ${sky}`);
});

test('the plain sky codes follow the cloud cover and wind colours a dry sky only', () => {
  assert.equal(skyCondition({ code: 1000, cloud: 0, windKph: 5, temperatureC: 15 }), 'clear');
  assert.equal(skyCondition({ code: 1006, cloud: 70, windKph: 5, temperatureC: 15 }), 'mostlyCloudy');
  assert.equal(skyCondition({ code: 1009, cloud: 100, windKph: 5, temperatureC: 15 }), 'cloudy');
  assert.equal(skyCondition({ code: 1000, cloud: 0, windKph: 60, temperatureC: 15 }), 'windy');
  assert.equal(skyCondition({ code: 1000, cloud: 0, windKph: 40, temperatureC: 15 }), 'breezy');
  assert.equal(skyCondition({ code: 1000, cloud: 0, windKph: 5, temperatureC: 41 }), 'hot');
  assert.equal(skyCondition({ code: 1195, cloud: 100, windKph: 60, temperatureC: 5 }), 'heavyRain', 'rain is never turned into wind');
  assert.equal(skyCondition({ code: 1063, cloud: 90, windKph: 5, temperatureC: 5 }), 'cloudy', '"rain possible" is a sky, not rain');
});

test('rain, snow and thunder keep their own conditions', () => {
  assert.equal(skyCondition({ code: 1189, cloud: 100, windKph: 5, temperatureC: 5 }), 'rain');
  assert.equal(skyCondition({ code: 1225, cloud: 100, windKph: 5, temperatureC: -3 }), 'heavySnow');
  assert.equal(skyCondition({ code: 1276, cloud: 100, windKph: 5, temperatureC: 20 }), 'strongStorm');
  assert.equal(skyCondition({ code: 1135, cloud: 100, windKph: 5, temperatureC: 5 }), 'fog');
});

test('the recorded London forecast becomes 72 ascending hours', () => {
  const { hours } = stored.forecast;
  assert.equal(hours.length, 72);
  for (let i = 1; i < hours.length; i += 1) assert.ok(hours[i].date > hours[i - 1].date);
  assert.equal(stored.forecast.timezone, 'Europe/London');
  for (const h of hours) {
    assert.ok(APP_CONDITIONS.has(h.condition));
    assert.ok(h.precipitationChance >= 0 && h.precipitationChance <= 1);
    assert.ok(h.cloudCover >= 0 && h.cloudCover <= 1);
  }
});

test('while the current conditions are under 55 minutes old they are "now"', () => {
  const body = toResponse({ ...stored, fetchedAt }, at, attribution);
  assert.equal(body.now.observedAt, '2026-12-03T20:00:00.000Z');
  assert.equal(body.now.temperatureC, 10.3);
  assert.equal(body.now.condition, 'fog'); // "Mist"
  assert.equal(body.now.isDaylight, false);
  assert.equal(body.version, 1);
  assert.equal(body.source, 'WeatherAPI.com');
  assert.equal(body.highC, 10.5);
  assert.equal(body.lowC, 8.8);
});

test('later, the forecast hour that holds the moment stands in for "now"', () => {
  const later = new Date('2026-12-04T03:30:00Z');
  const body = toResponse({ ...stored, fetchedAt }, later, attribution);
  assert.equal(body.now.observedAt, '2026-12-04T03:00:00.000Z');
  const hour = stored.forecast.hours.find(h => h.date === '2026-12-04T03:00:00.000Z');
  assert.equal(body.now.temperatureC, hour.temperatureC);
  assert.equal(body.now.condition, hour.condition);
});

test('without current conditions the answer still has a "now"', () => {
  const body = toResponse({ forecast: stored.forecast, current: null, fetchedAt }, at, attribution);
  assert.ok(body.now);
});

test('the answer carries the attribution the provider terms ask for, and no position', () => {
  const body = toResponse({ ...stored, fetchedAt }, at, attribution);
  assert.match(body.attribution.text, /WeatherAPI\.com/);
  const text = JSON.stringify(body);
  assert.ok(!/51\.499|-0\.093|Newington|Southwark/.test(text), 'no place name or exact position in the answer');
  assert.ok(!('location' in body));
});

test('positions are rounded to a 0.1 degree cell before anything else', () => {
  assert.deepEqual(cellOf(51.4987, -0.0934), { key: '51.5,-0.1', lat: 51.5, lon: -0.1 });
  assert.equal(cellOf(-0.04, 0.04).key, '0.0,0.0', 'no "-0.0"');
  assert.equal(cellOf(23.8103, 90.4125).key, '23.8,90.4');
});

test('the hourly call budget stops a scan', () => {
  const start = 1_000_000_000_000;
  let allowed = 0;
  for (let i = 0; i < config.atmosphere.maxProviderCallsPerHour + 20; i += 1) if (takeCallBudget(start + i)) allowed += 1;
  assert.equal(allowed, config.atmosphere.maxProviderCallsPerHour);
  assert.equal(takeCallBudget(start + 3600 * 1000 + 100), true, 'an hour later there is room again');
});

test('the end-user disclaimer is the wording the provider terms ask for', () => {
  const text = config.attribution.disclaimer;
  assert.match(text, /^Weather information displayed here is provided for general informational purposes only\./);
  assert.match(text, /probabilistic and may not be accurate for your specific location or time/);
  assert.match(text, /sole basis for decisions involving personal safety, aviation, marine navigation, emergency planning, or other safety-critical activities/);
  assert.match(text, /consult official meteorological services and relevant authorities for decisions where accuracy is critical\.$/);
});
