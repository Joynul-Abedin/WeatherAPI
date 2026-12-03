// Data access for weather_reports: short-lived copies of forecast.json responses
const pool = require('../db/pool');
const { distanceSql } = require('../db/geo');

function toReport(row) {
  if (!row) return null;
  return {
    id: row.id,
    source: 'forecast',
    location: row.location,
    current: row.current,
    forecast: row.forecast,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    expiresAt: row.expires_at
  };
}

async function create({ lat, lon, location, current, forecast, ttlMinutes }) {
  const { rows } = await pool.query(
    `INSERT INTO weather_reports (lat, lon, location, current, forecast, expires_at)
     VALUES ($1, $2, $3, $4, $5, NOW() + make_interval(mins => $6))
     RETURNING *`,
    [lat, lon, location, current, forecast, ttlMinutes]
  );
  return toReport(rows[0]);
}

// Newest unexpired report within radiusMeters of (lat, lon)
async function findFresh(lat, lon, radiusMeters) {
  const { rows } = await pool.query(
    `SELECT * FROM weather_reports
     WHERE expires_at > NOW()
       AND ${distanceSql('lat', 'lon', '$1::float8', '$2::float8')} <= $3
     ORDER BY created_at DESC
     LIMIT 1`,
    [lat, lon, radiusMeters]
  );
  return toReport(rows[0]);
}

async function purgeExpired() {
  const { rowCount } = await pool.query('DELETE FROM weather_reports WHERE expires_at <= NOW()');
  return rowCount;
}

module.exports = { create, findFresh, purgeExpired };
