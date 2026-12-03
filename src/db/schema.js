// Creates and upgrades tables on startup.
// Provider data has an expires_at so it can be purged within the provider's caching limits.
const pool = require('./pool');

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS weather_reports (
      id         SERIAL PRIMARY KEY,
      lat        DOUBLE PRECISION NOT NULL,
      lon        DOUBLE PRECISION NOT NULL,
      location   JSONB,
      current    JSONB,
      forecast   JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE weather_reports ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    CREATE INDEX IF NOT EXISTS weather_reports_created_at_idx ON weather_reports (created_at);
    CREATE INDEX IF NOT EXISTS weather_reports_expires_at_idx ON weather_reports (expires_at);

    CREATE TABLE IF NOT EXISTS astronomy (
      id         SERIAL PRIMARY KEY,
      lat        DOUBLE PRECISION NOT NULL,
      lon        DOUBLE PRECISION NOT NULL,
      data       JSONB,
      date       TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE astronomy ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    CREATE INDEX IF NOT EXISTS astronomy_date_idx ON astronomy (date);
    CREATE INDEX IF NOT EXISTS astronomy_expires_at_idx ON astronomy (expires_at);

    -- Historical data: provider terms put no limit on caching it
    CREATE TABLE IF NOT EXISTS weather_history (
      id         SERIAL PRIMARY KEY,
      lat        DOUBLE PRECISION NOT NULL,
      lon        DOUBLE PRECISION NOT NULL,
      date       DATE NOT NULL,
      location   JSONB,
      day        JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS weather_history_date_idx ON weather_history (date);

    -- One forecast per 0.1 degree cell for /api/v1/atmosphere. The forecast part may be kept 24 hours; \`current\` only 55 minutes
    -- (provider terms), so it is cleared by the purge job while the row lives on.
    CREATE TABLE IF NOT EXISTS atmosphere_cells (
      cell               TEXT PRIMARY KEY,
      forecast           JSONB NOT NULL,
      current            JSONB,
      current_expires_at TIMESTAMPTZ,
      fetched_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at         TIMESTAMPTZ NOT NULL
    );
    CREATE INDEX IF NOT EXISTS atmosphere_cells_expires_at_idx ON atmosphere_cells (expires_at);

    -- Provider calls per calendar month (UTC), to stay inside the plan quota
    CREATE TABLE IF NOT EXISTS api_usage (
      month TEXT PRIMARY KEY,
      calls INTEGER NOT NULL DEFAULT 0
    );
  `);
}

async function checkDb() {
  await pool.query('SELECT 1');
}

module.exports = { initDb, checkDb };
