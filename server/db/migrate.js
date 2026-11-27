require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const { getPool } = require('./pool');

/**
 * If Postgres rejects with 3D000 (database does not exist), connect to the
 * maintenance `postgres` database on the same host and create it automatically.
 */
async function ensureDatabaseExists(connectionString) {
  if (!connectionString) return;
  let parsed;
  try {
    parsed = new URL(connectionString);
  } catch (_) {
    return;
  }
  const dbName = parsed.pathname.replace(/^\/+/, '');
  if (!dbName || dbName === 'postgres') return;

  const adminUrl = new URL(connectionString);
  adminUrl.pathname = '/postgres';

  const adminClient = new Client({
    connectionString: adminUrl.toString(),
    connectionTimeoutMillis: 5000
  });
  await adminClient.connect();
  try {
    const safeIdent = `"${dbName.replace(/"/g, '""')}"`;
    const check = await adminClient.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (check.rowCount === 0) {
      await adminClient.query(`CREATE DATABASE ${safeIdent}`);
      console.log(`Created PostgreSQL database "${dbName}".`);
    }
  } finally {
    await adminClient.end();
  }
}

async function migrate() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  try {
    const pool = getPool();
    await pool.query(sql);
  } catch (err) {
    if (err && (err.code === '3D000' || /does not exist/i.test(err.message))) {
      await ensureDatabaseExists(process.env.DATABASE_URL);
      const pool = getPool();
      await pool.query(sql);
    } else {
      throw err;
    }
  }

  console.log('Database schema migrated successfully.');
  return true;
}

if (require.main === module) {
  migrate()
    .then(() => process.exit(0))
    .catch((err) => {
      const msg =
        (err && err.message) ||
        (err && Array.isArray(err.errors) && err.errors.map((e) => e.message).join('; ')) ||
        (err && err.code) ||
        String(err);
      console.error('Migration failed:', msg);
      process.exit(1);
    });
}

module.exports = { migrate, ensureDatabaseExists };
