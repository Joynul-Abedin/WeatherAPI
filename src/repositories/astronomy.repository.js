// Data access for the astronomy table
const pool = require('../db/pool');
const { distanceSql } = require('../db/geo');

function toAstronomy(row) {
  if (!row) return null;
  return {
    id: row.id,
    location: { type: 'Point', coordinates: [row.lon, row.lat] },
    data: row.data,
    date: row.date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    expiresAt: row.expires_at
  };
}

async function create({ lat, lon, data, date, expiresAt }) {
  const { rows } = await pool.query(
    `INSERT INTO astronomy (lat, lon, data, date, expires_at)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [lat, lon, data, date, expiresAt]
  );
  return toAstronomy(rows[0]);
}

// Nearest unexpired record within radiusMeters of (lat, lon), dated between start and end
async function findNearest(lat, lon, start, end, radiusMeters) {
  const distance = distanceSql('lat', 'lon', '$1::float8', '$2::float8');
  const { rows } = await pool.query(
    `SELECT * FROM astronomy
     WHERE expires_at > NOW()
       AND date BETWEEN $3 AND $4
       AND ${distance} <= $5
     ORDER BY ${distance}
     LIMIT 1`,
    [lat, lon, start, end, radiusMeters]
  );
  return toAstronomy(rows[0]);
}

async function purgeExpired() {
  const { rowCount } = await pool.query('DELETE FROM astronomy WHERE expires_at <= NOW()');
  return rowCount;
}

module.exports = { create, findNearest, purgeExpired };
