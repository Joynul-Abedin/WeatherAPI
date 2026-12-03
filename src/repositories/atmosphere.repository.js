// Data access for atmosphere_cells: one stored forecast per 0.1 degree cell
const pool = require('../db/pool');

function toCell(row) {
  if (!row) return null;
  const currentLive = row.current && row.current_expires_at && new Date(row.current_expires_at) > new Date();
  return {
    cell: row.cell,
    forecast: row.forecast,
    current: currentLive ? row.current : null,
    fetchedAt: row.fetched_at,
    expiresAt: row.expires_at
  };
}

// The stored cell, if its forecast may still be shown (it is deleted past 24 hours)
async function find(cell) {
  const { rows } = await pool.query('SELECT * FROM atmosphere_cells WHERE cell = $1 AND expires_at > NOW()', [cell]);
  return toCell(rows[0]);
}

async function save({ cell, forecast, current, forecastMaxHours, currentMaxMinutes }) {
  const { rows } = await pool.query(
    `INSERT INTO atmosphere_cells (cell, forecast, current, current_expires_at, fetched_at, expires_at)
     VALUES ($1, $2, $3, NOW() + make_interval(mins => $4), NOW(), NOW() + make_interval(hours => $5))
     ON CONFLICT (cell) DO UPDATE SET forecast = EXCLUDED.forecast, current = EXCLUDED.current,
       current_expires_at = EXCLUDED.current_expires_at, fetched_at = EXCLUDED.fetched_at, expires_at = EXCLUDED.expires_at
     RETURNING *`,
    [cell, forecast, current, currentMaxMinutes, forecastMaxHours]
  );
  return toCell(rows[0]);
}

// Past the limits of the provider terms: current conditions after 55 minutes, the whole cell after 24 hours
async function purgeExpired() {
  await pool.query(
    'UPDATE atmosphere_cells SET current = NULL WHERE current IS NOT NULL AND current_expires_at <= NOW()'
  );
  const deleted = await pool.query('DELETE FROM atmosphere_cells WHERE expires_at <= NOW()');
  return deleted.rowCount; // only deleted rows are reported; clearing `current` is routine
}

module.exports = { find, save, purgeExpired };
