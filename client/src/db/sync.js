/**
 * Sync service: pushes queued offline changes to the server when online.
 * Designed to run as a background process; called on app startup and on network reconnect.
 */
import { db } from './schema';

const API_BASE = import.meta.env.VITE_API_URL || '';

function getToken() {
  return localStorage.getItem('khata_token');
}

/**
 * Pull all server records into local IndexedDB.
 * Called on first load when the local DB is empty (new device / new install).
 * Uses GET /api/sync?since=<timestamp> — if no prior sync, fetches everything.
 */
export async function pullFromServer() {
  if (!navigator.onLine) return;
  const token = getToken();
  if (!token || token.startsWith('offline_')) return;

  const lastSync = localStorage.getItem('khata_last_sync') || '';

  try {
    const res = await fetch(`${API_BASE}/api/sync${lastSync ? `?since=${encodeURIComponent(lastSync)}` : ''}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;

    const { stores, staff, parties, transactions, payments, inventory_items, server_time } = await res.json();

    // Bulk upsert into Dexie (put = insert or replace)
    await db.transaction('rw', [db.stores, db.staff, db.parties, db.transactions, db.payments, db.inventory_items], async () => {
      if (stores?.length)          await db.stores.bulkPut(stores);
      if (staff?.length)           await db.staff.bulkPut(staff);
      if (parties?.length)         await db.parties.bulkPut(parties);
      if (transactions?.length)    await db.transactions.bulkPut(transactions);
      if (payments?.length)        await db.payments.bulkPut(payments);
      if (inventory_items?.length) await db.inventory_items.bulkPut(inventory_items);
    });

    if (server_time) {
      localStorage.setItem('khata_last_sync', server_time);
    }

    const total = (stores?.length || 0) + (staff?.length || 0) + (parties?.length || 0) + (transactions?.length || 0) + (payments?.length || 0) + (inventory_items?.length || 0);
    if (total > 0) {
      console.log(`[Sync] ⬇️  Pulled ${total} records from server`);
    }
  } catch (err) {
    console.warn('[Sync Pull] Failed:', err.message);
  }
}

/**
 * Push all pending sync_queue entries to the server.
 * On success, removes them from the queue.
 * On failure, leaves them in the queue to retry later.
 */
export async function syncToServer() {
  if (!navigator.onLine) {
    console.log('[Sync] Offline — skipping sync');
    return { synced: 0, errors: 0 };
  }

  const token = getToken();
  if (!token) {
    console.log('[Sync] Not authenticated — skipping sync');
    return { synced: 0, errors: 0 };
  }

  // Don't push with an offline token — the server will reject it
  if (token.startsWith('offline_')) {
    console.log('[Sync] Offline token — skipping server push');
    return { synced: 0, errors: 0 };
  }

  const queue = await db.sync_queue.toArray();
  if (queue.length === 0) return { synced: 0, errors: 0 };

  const userStr = localStorage.getItem('khata_user');
  let currentStoreId = null;
  try {
    if (userStr) currentStoreId = JSON.parse(userStr).store_id;
  } catch {}

  const records = queue
    .map(item => ({
      table:     item.table_name,
      operation: item.operation,
      id:        item.record_id,
      payload:   item.payload ? JSON.parse(item.payload) : null,
    }))
    // Ensure we only push records that belong to the active store to avoid cross-tenant contamination if switching stores quickly
    .filter(item => {
      if (!item.payload || !item.payload.store_id) return true; // Deletions or unknown payload
      return item.payload.store_id === currentStoreId;
    });

  if (records.length === 0) {
    console.log('[Sync] No queued records for the current store.');
    return { synced: 0, errors: 0 };
  }

  console.log(`[Sync] Pushing ${records.length} queued records for store ${currentStoreId}...`);

  try {
    const res = await fetch(`${API_BASE}/api/sync`, {
      method:  'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ records }),
    });

    if (!res.ok) throw new Error(`Server error: ${res.status}`);

    const { synced, errors } = await res.json();
    const syncedIds = synced.filter(s => s.ok || s.skipped).map(s => s.id);

    // Remove successfully synced items from the queue
    await db.sync_queue
      .where('record_id')
      .anyOf(syncedIds)
      .delete();

    console.log(`[Sync] ✅ ${synced.length} synced, ${errors.length} errors`);
    return { synced: synced.length, errors: errors.length };
  } catch (err) {
    console.warn('[Sync] ❌ Failed:', err.message);
    return { synced: 0, errors: queue.length };
  }
}

/**
 * Set up automatic sync:
 * - Pull from server first if local DB is empty (new device support)
 * - On startup (if online)
 * - When device comes back online
 * - Every 30 seconds while online
 */
export async function setupAutoSync() {
  // Pull from server if local DB appears empty (new install / new device)
  if (navigator.onLine) {
    const txnCount = await db.transactions.count();
    if (txnCount === 0) {
      await pullFromServer();
    }
  }

  syncToServer();

  window.addEventListener('online', () => {
    console.log('[Sync] Back online — syncing...');
    pullFromServer().then(() => syncToServer());
  });

  setInterval(() => {
    if (navigator.onLine) syncToServer();
  }, 30_000);
}

