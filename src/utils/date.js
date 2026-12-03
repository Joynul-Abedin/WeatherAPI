// All day boundaries are UTC, so results don't depend on the server's timezone
function startOfUtcDay(date) {
  const d = new Date(date);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

function endOfUtcDay(date) {
  const d = new Date(date);
  d.setUTCHours(23, 59, 59, 999);
  return d;
}

function addUtcDays(date, days) {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

// Date -> 'YYYY-MM-DD'
function toIsoDate(date) {
  return date.toISOString().slice(0, 10);
}

module.exports = { startOfUtcDay, endOfUtcDay, addUtcDays, toIsoDate };
