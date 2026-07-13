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

    this.version(1).stores({
      // Primary key + indexed fields listed here
      parties:          'id, name, type, running_balance, created_at',
      transactions:     'id, date, type, party_id, item_name, created_at',
      payments:         'id, transaction_id, mode, status, created_at',
      inventory_items:  'id, &item_name, current_stock, last_updated',
      sync_queue:       '++id, table_name, record_id, operation, created_at',
      // Local-only: stores the logged-in user
      user_session:     'id',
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
