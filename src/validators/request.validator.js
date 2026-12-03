// Parse and validate request input; throw 400 ApiError on bad input
const ApiError = require('../utils/ApiError');

function parseNumberInRange(value, name, min, max) {
  if (value === undefined || value === null || value === '') {
    throw ApiError.badRequest(`${name} is required.`);
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) {
    throw ApiError.badRequest(`${name} must be a number between ${min} and ${max}.`);
  }
  return num;
}

// Accepts lat/lon or latitude/longitude
function parseCoordinates(source = {}) {
  return {
    lat: parseNumberInRange(source.lat ?? source.latitude, 'lat', -90, 90),
    lon: parseNumberInRange(source.lon ?? source.longitude, 'lon', -180, 180)
  };
}

// Strict 'YYYY-MM-DD', returned as a Date at UTC midnight
function parseDate(value) {
  if (!value) throw ApiError.badRequest('date is required (YYYY-MM-DD).');
  const match = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!match || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw ApiError.badRequest('Invalid date format. Use YYYY-MM-DD.');
  }
  return date;
}

module.exports = { parseCoordinates, parseDate };
