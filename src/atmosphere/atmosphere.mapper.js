// WeatherAPI.com forecast.json -> the compact "atmosphere" payload the Glyph widgets read (GET /api/v1/atmosphere).
// Pure functions, no I/O: tests/atmosphere.mapper.test.js feeds them a recorded provider response.
const { skyCondition } = require('./skyCondition');

const round = (value, digits = 1) => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};
const fraction = percent => round(Math.min(100, Math.max(0, Number(percent) || 0)) / 100, 2);

// The provider's current conditions may be reused for 60 minutes; stay under it.
const CURRENT_MAX_AGE_MS = 55 * 60 * 1000;

function hourEntry(hour) {
  const windKph = Number(hour.wind_kph) || 0;
  const temperatureC = Number(hour.temp_c);
  return {
    date: new Date(hour.time_epoch * 1000).toISOString(),
    condition: skyCondition({ code: hour.condition?.code, cloud: hour.cloud, windKph, temperatureC }),
    temperatureC: round(temperatureC),
    feelsLikeC: round(Number(hour.feelslike_c ?? temperatureC)),
    precipitationChance: fraction(Math.max(hour.chance_of_rain ?? 0, hour.chance_of_snow ?? 0)),
    cloudCover: fraction(hour.cloud),
    uvIndex: Math.round(Number(hour.uv) || 0),
    windKph: round(windKph),
    isDaylight: hour.is_day === 1,
    precipitationMm: round(Number(hour.precip_mm) || 0, 2),
    windFromDegrees: Number.isFinite(hour.wind_degree) ? hour.wind_degree : null
  };
}

// Every hour of the forecast, ascending. The app picks the ones it needs.
function hoursOf(forecast) {
  return (forecast?.forecastday || [])
    .flatMap(day => day.hour || [])
    .map(hourEntry)
    .sort((a, b) => a.date.localeCompare(b.date));
}

// "2026-12-03" in the place's own time zone: the day whose high and low belong on the widget.
function localDate(now, timeZone) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

function highLow(forecast, timeZone, now) {
  const today = localDate(now, timeZone);
  const day = (forecast?.forecastday || []).find(d => d.date === today) || forecast?.forecastday?.[0];
  return {
    highC: Number.isFinite(day?.day?.maxtemp_c) ? round(day.day.maxtemp_c) : null,
    lowC: Number.isFinite(day?.day?.mintemp_c) ? round(day.day.mintemp_c) : null
  };
}

// What the provider calls "current", if it is recent enough to show.
function currentEntry(current) {
  if (!current) return null;
  const windKph = Number(current.wind_kph) || 0;
  const temperatureC = Number(current.temp_c);
  return {
    observedAt: new Date(current.last_updated_epoch * 1000).toISOString(),
    condition: skyCondition({ code: current.condition?.code, cloud: current.cloud, windKph, temperatureC }),
    temperatureC: round(temperatureC),
    cloudCover: fraction(current.cloud),
    isDaylight: current.is_day === 1,
    precipitationMmPerHour: round(Number(current.precip_mm) || 0, 2),
    windKph: round(windKph),
    windFromDegrees: Number.isFinite(current.wind_degree) ? current.wind_degree : null
  };
}

// The forecast hour that contains `now`, used as "now" when the current conditions are too old to show (so the forecast can be kept for
// up to 24 hours while current conditions are reused for under an hour).
function nowFromHours(hours, now) {
  const t = now.getTime();
  let hour = null;
  for (const h of hours) {
    if (new Date(h.date).getTime() <= t) hour = h; else break;
  }
  hour = hour || hours[0];
  if (!hour) return null;
  return {
    observedAt: hour.date,
    condition: hour.condition,
    temperatureC: hour.temperatureC,
    cloudCover: hour.cloudCover,
    isDaylight: hour.isDaylight,
    precipitationMmPerHour: hour.precipitationMm,
    windKph: hour.windKph,
    windFromDegrees: hour.windFromDegrees
  };
}

// The part that is kept (the forecast: reusable up to 24 hours) and the part that is not (current conditions: 55 minutes).
function toStored(providerResponse) {
  const { location, current, forecast } = providerResponse;
  return {
    forecast: {
      timezone: location?.tz_id || 'UTC',
      hours: hoursOf(forecast),
      days: (forecast?.forecastday || []).map(d => ({ date: d.date, maxC: d.day?.maxtemp_c ?? null, minC: d.day?.mintemp_c ?? null }))
    },
    current: currentEntry(current)
  };
}

// The response for one request, at time `now`.
function toResponse({ forecast, current, fetchedAt }, now, attribution) {
  const fresh = current && now.getTime() - new Date(current.observedAt).getTime() < CURRENT_MAX_AGE_MS && now >= new Date(current.observedAt);
  const days = { forecastday: forecast.days.map(d => ({ date: d.date, day: { maxtemp_c: d.maxC, mintemp_c: d.minC } })) };
  const { highC, lowC } = highLow(days, forecast.timezone, now);
  const hours = forecast.hours;
  return {
    version: 1,
    source: attribution.source,
    fetchedAt: new Date(fetchedAt).toISOString(),
    timezone: forecast.timezone,
    now: fresh ? current : nowFromHours(hours, now),
    highC,
    lowC,
    hours: hours.map(({ isDaylight, precipitationMm, windFromDegrees, ...rest }) => rest),
    attribution
  };
}

module.exports = { toStored, toResponse, hourEntry, hoursOf, nowFromHours, highLow, CURRENT_MAX_AGE_MS };
