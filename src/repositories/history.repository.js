// Data access for weather_history: history.json days, kept permanently
const pool = require('../db/pool');
const { distanceSql } = require('../db/geo');

// Same shape as a weather report, so clients read past and current days the same way
function toReport(row) {
  if (!row) return null;
  return {
    id: row.id,
    source: 'history',
    location: row.location,
    current: null,
    forecast: { forecastday: [row.day] },
    createdAt: row.created_at
  };
}

async function create({ lat, lon, isoDate, location, day }) {
  const { rows } = await pool.query(
    `INSERT INTO weather_history (lat, lon, date, location, day)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [lat, lon, isoDate, location, day]
  );
  return toReport(rows[0]);
}

// Nearest stored day within radiusMeters of (lat, lon)
async function findNearest(lat, lon, isoDate, radiusMeters) {
  const distance = distanceSql('lat', 'lon', '$1::float8', '$2::float8');
  const { rows } = await pool.query(
    `SELECT * FROM weather_history
     WHERE date = $3::date
       AND ${distance} <= $4
     ORDER BY ${distance}
     LIMIT 1`,
    [lat, lon, isoDate, radiusMeters]
  );
  return toReport(rows[0]);
}

module.exports = { create, findNearest };
