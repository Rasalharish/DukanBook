// POST /api/sync — receive a batch of records from the client's offline queue
const express = require('express');
const db = require('../db');
const { requireAuth } = require('../auth');
const { logAudit } = require('../utils/auditLogger');

const router = express.Router();
router.use(requireAuth);

/**
 * GET /api/sync?since=<ISO-timestamp>
 * Pull all records updated after `since` (for new device / first load).
 */
router.get('/', (req, res) => {
  const since = req.query.since || '1970-01-01T00:00:00.000Z';
  const storeId = req.user.storeId;
  const orgId = req.user.orgId;

  try {
    const stores = db.prepare(`SELECT * FROM stores WHERE org_id = ? AND updated_at > ?`).all(orgId, since);
    const staff = db.prepare(`SELECT id, store_id, role, is_active FROM staff WHERE store_id = ? AND updated_at > ?`).all(storeId, since);

    const parties = db.prepare(
      `SELECT * FROM parties WHERE store_id = ? AND updated_at > ? ORDER BY updated_at ASC`
    ).all(storeId, since);

    const transactions = db.prepare(
      `SELECT * FROM transactions WHERE store_id = ? AND updated_at > ? ORDER BY updated_at ASC`
    ).all(storeId, since);

    const payments = db.prepare(
      `SELECT * FROM payments WHERE store_id = ? AND updated_at > ? ORDER BY updated_at ASC`
    ).all(storeId, since);

    const inventory_items = db.prepare(
      `SELECT * FROM inventory_items WHERE store_id = ? AND last_updated > ? ORDER BY last_updated ASC`
    ).all(storeId, since);

    res.json({
      stores,
      staff,
      parties,
      transactions,
      payments,
      inventory_items,
      server_time: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[Sync Pull] Error:', err.message);
    res.status(500).json({ error: 'Failed to pull sync data' });
  }
});

/**
 * POST /api/sync
 * Body: { records: [ { table, operation, id, payload } ] }
 */
router.post('/', (req, res) => {
  const { records = [] } = req.body;
  const synced = [];
  const errors = [];
  const now = new Date().toISOString();

  const processRecord = db.transaction((record) => {
    const { table, operation, id, payload } = record;

    if (!['parties', 'transactions', 'payments', 'inventory_items'].includes(table)) {
      throw new Error(`Unknown table: ${table}`);
    }

    if (operation === 'create' || operation === 'update') {
      if (operation === 'update' && req.user.role === 'cashier' && ['transactions', 'payments'].includes(table)) {
        throw new Error('Cashiers cannot edit existing transactions or payments');
      }

      // Upsert pattern
      const dateCol = table === 'inventory_items' ? 'last_updated' : 'updated_at';
      const existing = db.prepare(`SELECT ${dateCol} as updated_at FROM ${table} WHERE id = ?`).get(id);
      
      if (existing && existing.updated_at > (payload[dateCol] || '')) {
        return { skipped: true, reason: 'server_newer' };
      }

      const sanitized = { ...payload, id, synced_at: now };
      
      // Enforce tenant isolation
      sanitized.store_id = req.user.storeId;
      if (['transactions', 'payments'].includes(table) && !sanitized.created_by) {
        sanitized.created_by = req.user.staffId;
      }

      const cols = Object.keys(sanitized);
      const placeholders = cols.map(() => '?').join(', ');
      const updates = cols.map(c => `${c} = excluded.${c}`).join(', ');

      db.prepare(`
        INSERT INTO ${table} (${cols.join(', ')})
        VALUES (${placeholders})
        ON CONFLICT(id) DO UPDATE SET ${updates}
      `).run(...Object.values(sanitized));

    } else if (operation === 'delete') {
      if (req.user.role === 'cashier') {
        throw new Error('Cashiers cannot delete records');
      }
      db.prepare(`DELETE FROM ${table} WHERE id = ? AND store_id = ?`).run(id, req.user.storeId);
    }

    return { ok: true };
  });

  for (const record of records) {
    try {
      const result = processRecord(record);
      synced.push({ id: record.id, table: record.table, ...result });
    } catch (err) {
      errors.push({ id: record.id, table: record.table, error: err.message });
    }
  }

  res.json({ synced, errors, server_time: now });
});

module.exports = router;

