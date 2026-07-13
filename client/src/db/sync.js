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

  const queue = await db.sync_queue.toArray();
  if (queue.length === 0) return { synced: 0, errors: 0 };

  console.log(`[Sync] Pushing ${queue.length} queued records...`);

  const records = queue.map(item => ({
    table:     item.table_name,
    operation: item.operation,
    id:        item.record_id,
    payload:   item.payload ? JSON.parse(item.payload) : null,
  }));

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
 * - On startup (if online)
 * - When device comes back online
 * - Every 30 seconds while online
 */
export function setupAutoSync() {
  syncToServer();

  window.addEventListener('online', () => {
    console.log('[Sync] Back online — syncing...');
    syncToServer();
  });

  setInterval(() => {
    if (navigator.onLine) syncToServer();
  }, 30_000);
}
