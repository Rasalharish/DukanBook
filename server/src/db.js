const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

const DB_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });

const DB_PATH = path.join(DB_DIR, 'khata.db');
const db = new Database(DB_PATH);

// Enable WAL mode for better concurrent read performance
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function initSchema() {
  db.exec(`
    -- Phase 9: Multi-store & Staff Access
    CREATE TABLE IF NOT EXISTS organizations (
      id           TEXT PRIMARY KEY,
      name         TEXT NOT NULL,
      owner_id     TEXT NOT NULL REFERENCES users(id),
      created_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS stores (
      id           TEXT PRIMARY KEY,
      org_id       TEXT NOT NULL REFERENCES organizations(id),
      name         TEXT NOT NULL,
      address      TEXT,
      gstin        TEXT,
      phone        TEXT,
      created_at   TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS staff (
      id           TEXT PRIMARY KEY,
      store_id     TEXT NOT NULL REFERENCES stores(id),
      user_id      TEXT REFERENCES users(id),
      name         TEXT NOT NULL,
      phone        TEXT NOT NULL,
      role         TEXT NOT NULL CHECK(role IN ('owner','manager','cashier')),
      pin_hash     TEXT,
      is_active    INTEGER NOT NULL DEFAULT 1,
      invited_at   TEXT,
      last_login   TEXT,
      created_at   TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      store_id     TEXT NOT NULL REFERENCES stores(id),
      actor_id     TEXT NOT NULL,
      actor_name   TEXT NOT NULL,
      actor_role   TEXT NOT NULL,
      action       TEXT NOT NULL,
      entity       TEXT NOT NULL,
      entity_id    TEXT,
      old_value    TEXT,
      new_value    TEXT,
      notes        TEXT,
      created_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Phase 10: Bank Statement Import & Reconciliation
    CREATE TABLE IF NOT EXISTS bank_imports (
      id             TEXT PRIMARY KEY,
      store_id       TEXT NOT NULL REFERENCES stores(id),
      bank_name      TEXT,
      account_number TEXT,
      statement_from TEXT,
      statement_to   TEXT,
      total_records  INTEGER NOT NULL DEFAULT 0,
      matched        INTEGER NOT NULL DEFAULT 0,
      unmatched      INTEGER NOT NULL DEFAULT 0,
      status         TEXT NOT NULL DEFAULT 'pending'
                       CHECK(status IN ('pending','reviewed','completed','discarded')),
      created_by     TEXT REFERENCES staff(id),
      created_at     TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at   TEXT
    );

    CREATE TABLE IF NOT EXISTS bank_transactions (
      id             TEXT PRIMARY KEY,
      import_id      TEXT NOT NULL REFERENCES bank_imports(id),
      store_id       TEXT NOT NULL REFERENCES stores(id),
      txn_date       TEXT NOT NULL,
      description    TEXT NOT NULL,
      amount         REAL NOT NULL,
      direction      TEXT NOT NULL CHECK(direction IN ('credit','debit')),
      reference      TEXT,
      balance        REAL,
      source_row     INTEGER,
      raw_text       TEXT,
      match_status   TEXT NOT NULL DEFAULT 'unmatched'
                       CHECK(match_status IN ('matched','possible','unmatched','ignored','review_later')),
      matched_txn_id TEXT REFERENCES transactions(id),
      match_score    REAL,
      match_signals  TEXT,
      action         TEXT CHECK(action IN ('accepted','rejected','created_entry','ignored')),
      reconciled_at  TEXT,
      reconciled_by  TEXT REFERENCES staff(id),
      is_recurring   INTEGER NOT NULL DEFAULT 0,
      recurring_group TEXT
    );

    CREATE TABLE IF NOT EXISTS recurring_patterns (
      id             TEXT PRIMARY KEY,
      store_id       TEXT NOT NULL REFERENCES stores(id),
      label          TEXT NOT NULL,
      description_pattern TEXT NOT NULL,
      avg_amount     REAL,
      direction      TEXT CHECK(direction IN ('credit','debit')),
      frequency_days INTEGER,
      last_seen      TEXT,
      confirmed      INTEGER NOT NULL DEFAULT 0,
      created_at     TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Parties: customers and suppliers
    CREATE TABLE IF NOT EXISTS parties (
      id          TEXT PRIMARY KEY,
      store_id    TEXT REFERENCES stores(id),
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
      store_id    TEXT REFERENCES stores(id),
      created_by  TEXT REFERENCES staff(id),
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
      store_id        TEXT REFERENCES stores(id),
      created_by      TEXT REFERENCES staff(id),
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
      store_id          TEXT REFERENCES stores(id),
      item_name         TEXT NOT NULL,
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

  // ─── Phase 9 Migrations ──────────────────────────────────────────────────
  try {
    // Check if store_id exists on transactions. If it doesn't, this will throw and we run migrations.
    db.prepare('SELECT store_id FROM transactions LIMIT 1').get();
  } catch (e) {
    console.log('🔄 Running Phase 9 Migrations (Multi-store & Staff)...');
    
    db.transaction(() => {
      // 1. Add columns to existing tables
      db.exec(`ALTER TABLE parties ADD COLUMN store_id TEXT REFERENCES stores(id)`);
      db.exec(`ALTER TABLE transactions ADD COLUMN store_id TEXT REFERENCES stores(id)`);
      db.exec(`ALTER TABLE transactions ADD COLUMN created_by TEXT REFERENCES staff(id)`);
      db.exec(`ALTER TABLE payments ADD COLUMN store_id TEXT REFERENCES stores(id)`);
      db.exec(`ALTER TABLE payments ADD COLUMN created_by TEXT REFERENCES staff(id)`);
      db.exec(`ALTER TABLE inventory_items ADD COLUMN store_id TEXT REFERENCES stores(id)`);

      // 2. Create organization, store, and staff for each existing user
      const users = db.prepare('SELECT * FROM users').all();
      
      for (const user of users) {
        const orgId = uuidv4();
        const storeId = uuidv4();
        const staffId = uuidv4();
        
        const orgName = user.shop_name ? `${user.shop_name} Org` : 'My Organization';
        const storeName = user.shop_name || 'Main Store';
        const staffName = 'Owner';

        db.prepare(`INSERT INTO organizations (id, name, owner_id) VALUES (?, ?, ?)`)
          .run(orgId, orgName, user.id);
          
        db.prepare(`INSERT INTO stores (id, org_id, name, phone) VALUES (?, ?, ?, ?)`)
          .run(storeId, orgId, storeName, user.phone);
          
        db.prepare(`INSERT INTO staff (id, store_id, user_id, name, phone, role) VALUES (?, ?, ?, ?, ?, ?)`)
          .run(staffId, storeId, user.id, staffName, user.phone, 'owner');
      }

      if (users.length > 0) {
        // Assign all orphaned records to the first user's store
        const firstStore = db.prepare('SELECT id FROM stores LIMIT 1').get();
        if (firstStore) {
          const sid = firstStore.id;
          db.prepare('UPDATE parties SET store_id = ? WHERE store_id IS NULL').run(sid);
          db.prepare('UPDATE transactions SET store_id = ? WHERE store_id IS NULL').run(sid);
          db.prepare('UPDATE payments SET store_id = ? WHERE store_id IS NULL').run(sid);
          db.prepare('UPDATE inventory_items SET store_id = ? WHERE store_id IS NULL').run(sid);
        }
      }
    })();
    
    console.log('✅ Phase 9 Migrations Complete.');
  }

  // Ensure indexes for Phase 9 (runs after migration finishes, or if already migrated)
  try {
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_parties_store       ON parties(store_id);
      CREATE INDEX IF NOT EXISTS idx_transactions_store  ON transactions(store_id);
      CREATE INDEX IF NOT EXISTS idx_payments_store      ON payments(store_id);
      CREATE INDEX IF NOT EXISTS idx_inventory_store     ON inventory_items(store_id);
      CREATE INDEX IF NOT EXISTS idx_audit_store         ON audit_logs(store_id);
    `);
  } catch (e) {
    console.error('Failed to create indexes:', e.message);
  }

  console.log('✅ Database schema initialized at:', DB_PATH);
}

initSchema();

module.exports = db;
