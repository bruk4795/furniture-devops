const { Pool } = require('pg');

function createPool() {
  return new Pool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.DB_NAME || 'app',
    user: process.env.DB_USER || 'app',
    password: process.env.DB_PASSWORD,
    connectionTimeoutMillis: 3000,
    statement_timeout: 5000
  });
}

async function initDb(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS furniture_orders (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      client text NOT NULL,
      item text NOT NULL,
      modules integer NOT NULL CHECK (modules > 0),
      urgency text NOT NULL,
      ready_hours integer NOT NULL CHECK (ready_hours > 0),
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `);
}

module.exports = { createPool, initDb };
