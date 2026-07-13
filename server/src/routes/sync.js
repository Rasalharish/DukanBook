// POST /api/sync — receive a batch of records from the client's offline queue
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { requireAuth } = require('../auth');

const router = express.Router();
router.use(requireAuth);

/**
 * POST /api/sync
 * Body: { records: [ { table, operation, id, payload } ] }
 * Returns: { synced: [], errors: [] }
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
      // Upsert pattern — server is source of truth for conflict resolution
      // Simple last-write-wins based on updated_at
      const existing = db.prepare(`SELECT updated_at FROM ${table} WHERE id = ?`).get(id);
      if (existing && existing.updated_at > (payload.updated_at || '')) {
        // Server version is newer; skip
        return { skipped: true, reason: 'server_newer' };
      }

      const sanitized = { ...payload, id, synced_at: now };
      const cols = Object.keys(sanitized);
      const placeholders = cols.map(() => '?').join(', ');
      const updates = cols.map(c => `${c} = excluded.${c}`).join(', ');

      db.prepare(`
        INSERT INTO ${table} (${cols.join(', ')})
        VALUES (${placeholders})
        ON CONFLICT(id) DO UPDATE SET ${updates}
      `).run(...Object.values(sanitized));

    } else if (operation === 'delete') {
      db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id);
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
