// Monthly count of provider calls
const pool = require('../db/pool');

function currentMonth() {
  return new Date().toISOString().slice(0, 7); // 'YYYY-MM' (UTC)
}

// Atomically count one call if under the limit. Returns false when the quota is used up.
async function tryReserveCall(monthlyLimit) {
  const { rows } = await pool.query(
    `INSERT INTO api_usage (month, calls) VALUES ($1, 1)
     ON CONFLICT (month) DO UPDATE SET calls = api_usage.calls + 1
     WHERE api_usage.calls < $2
     RETURNING calls`,
    [currentMonth(), monthlyLimit]
  );
  return rows.length > 0;
}

async function getCurrentUsage() {
  const month = currentMonth();
  const { rows } = await pool.query('SELECT calls FROM api_usage WHERE month = $1', [month]);
  return { month, calls: rows[0]?.calls || 0 };
}

module.exports = { tryReserveCall, getCurrentUsage };
