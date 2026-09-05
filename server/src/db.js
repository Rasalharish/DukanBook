const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DB_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });

const DB_PATH = path.join(DB_DIR, 'khata.db');
const db = new Database(DB_PATH);

// Enable WAL mode for better concurrent read performance
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function initSchema() {
  db.exec(`
    -- Parties: customers and suppliers
    CREATE TABLE IF NOT EXISTS parties (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      type        TEXT NOT NULL CHECK(type IN ('customer','supplier')),
      running_balance REAL NOT NULL DEFAULT 0,
      contact_info TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
      synced_at   TEXT
    );

    -- Transactions: sales and purchases
    CREATE TABLE IF NOT EXISTS transactions (
      id          TEXT PRIMARY KEY,
      item_name   TEXT NOT NULL,
      quantity    REAL NOT NULL,
      unit_price  REAL NOT NULL,
      total       REAL NOT NULL,
      date        TEXT NOT NULL,
      type        TEXT NOT NULL CHECK(type IN ('sale','purchase')),
      party_id    TEXT REFERENCES parties(id),
      notes       TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
      synced_at   TEXT
    );

    -- Payments: payment records linked to transactions
    CREATE TABLE IF NOT EXISTS payments (
      id              TEXT PRIMARY KEY,
      transaction_id  TEXT NOT NULL REFERENCES transactions(id),
      mode            TEXT NOT NULL CHECK(mode IN ('cash','upi','card')),
      status          TEXT NOT NULL CHECK(status IN ('paid','pending')),
      amount          REAL NOT NULL,
      created_at      TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
      synced_at       TEXT
    );

    -- Inventory items
    CREATE TABLE IF NOT EXISTS inventory_items (
      id                TEXT PRIMARY KEY,
      item_name         TEXT NOT NULL UNIQUE,
      current_stock     REAL NOT NULL DEFAULT 0,
      unit              TEXT,
      reorder_threshold REAL NOT NULL DEFAULT 0,
      last_updated      TEXT NOT NULL DEFAULT (datetime('now')),
      synced_at         TEXT
    );

    -- Users (phone-based auth)
    CREATE TABLE IF NOT EXISTS users (
      id            TEXT PRIMARY KEY,
      phone         TEXT NOT NULL UNIQUE,
      shop_name     TEXT,
      ingest_token  TEXT UNIQUE,
      wa_phone      TEXT,
      wa_enabled    INTEGER DEFAULT 0,
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Sync queue (tracks what needs to be synced)
    CREATE TABLE IF NOT EXISTS sync_queue (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      table_name  TEXT NOT NULL,
      record_id   TEXT NOT NULL,
      operation   TEXT NOT NULL CHECK(operation IN ('create','update','delete')),
      payload     TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Indexes for common queries
    CREATE INDEX IF NOT EXISTS idx_transactions_date   ON transactions(date);
    CREATE INDEX IF NOT EXISTS idx_transactions_party  ON transactions(party_id);
    CREATE INDEX IF NOT EXISTS idx_payments_txn        ON payments(transaction_id);
    CREATE INDEX IF NOT EXISTS idx_sync_queue_table    ON sync_queue(table_name);
  `);

  // Migration: add ingest_token column if it doesn't exist yet (for existing DBs)
  try {
    db.exec(`ALTER TABLE users ADD COLUMN ingest_token TEXT`);
    db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_ingest_token ON users(ingest_token)`);
    console.log('✅ Migration: added ingest_token column to users');
  } catch (e) {
    try { db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_ingest_token ON users(ingest_token)`); } catch {}
  }

  // Migration: add wa_phone and wa_enabled
  try {
    db.exec(`ALTER TABLE users ADD COLUMN wa_phone TEXT`);
    db.exec(`ALTER TABLE users ADD COLUMN wa_enabled INTEGER DEFAULT 0`);
    console.log('✅ Migration: added WhatsApp settings columns to users');
  } catch (e) {}

  console.log('✅ Database schema initialized at:', DB_PATH);
}

initSchema();

module.exports = db;
