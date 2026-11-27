const { Pool } = require('pg');

let activePool = null;

/**
 * Create or return the singleton PostgreSQL pool. Tests may override via setPool().
 */
function getPool() {
  if (activePool) return activePool;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL environment variable is required to connect to PostgreSQL (see .env.example).'
    );
  }
  activePool = new Pool({
    connectionString,
    max: 15,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000
  });
  activePool.on('error', (err) => {
    console.error('[pg pool error]', err.message);
  });
  return activePool;
}

/**
 * Replace the pool implementation (used in automated unit/integration tests).
 */
function setPool(customPool) {
  activePool = customPool;
}

async function query(text, params = []) {
  return getPool().query(text, params);
}

async function withTransaction(fn) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (_) {
      // ignore rollback failures after aborted transactions
    }
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  getPool,
  setPool,
  query,
  withTransaction
};
