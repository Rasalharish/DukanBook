import Dexie from 'dexie';

/**
 * KhataDB — Dexie.js (IndexedDB) schema
 * Version 1: Core data model for Phase 0
 *
 * All tables mirror the server SQLite schema.
 * Every record has a client-generated UUID so it can be created offline
 * and synced later without a server round-trip.
 */
export class KhataDatabase extends Dexie {
  constructor() {
    super('KhataDB');

    // Version 1 is kept for upgrade path
    this.version(1).stores({
      parties:          'id, name, type, running_balance, created_at',
      transactions:     'id, date, type, party_id, item_name, created_at',
      payments:         'id, transaction_id, mode, status, created_at',
      inventory_items:  'id, &item_name, current_stock, last_updated',
      sync_queue:       '++id, table_name, record_id, operation, created_at',
      user_session:     'id',
    });

    // Version 2: Phase 9 and Phase 10 schema
    this.version(2).stores({
      // Existing tables (add store_id index, created_by)
      parties:          'id, name, type, running_balance, created_at, store_id',
      transactions:     'id, date, type, party_id, item_name, created_at, store_id, created_by',
      payments:         'id, transaction_id, mode, status, created_at, store_id',
      inventory_items:  'id, &item_name, current_stock, last_updated, store_id',
      sync_queue:       '++id, table_name, record_id, operation, created_at',
      user_session:     'id',
      // New tables (local cache only — ground truth is server)
      stores:           'id, org_id, name',
      staff:            'id, store_id, role, is_active',
      audit_logs:       '++id, store_id, actor_id, entity, created_at',
      // Phase 10: Bank Statement Import
      bank_imports:     'id, store_id, status, created_at',
      bank_transactions:'id, import_id, store_id, txn_date, match_status, direction',
      recurring_patterns:'id, store_id, label'
    });
  }
}

export const db = new KhataDatabase();

// ─── Helper: Enqueue a change for sync ───────────────────────────────────────

/**
 * Add a record operation to the sync queue.
 * Called after every local write so the sync worker can push it to the server.
 */
export async function enqueueSync(tableName, recordId, operation, payload) {
  await db.sync_queue.add({
    table_name:  tableName,
    record_id:   recordId,
    operation,
    payload:     JSON.stringify(payload),
    created_at:  new Date().toISOString(),
  });
}

// ─── Helper: Generate a UUID v4 (no dependency) ──────────────────────────────
export function generateId() {
  return crypto.randomUUID();
}
