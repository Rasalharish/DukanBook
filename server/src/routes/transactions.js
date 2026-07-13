const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { requireAuth } = require('../auth');

const router = express.Router();
router.use(requireAuth);

// GET /api/transactions?from=&to=&type=&party_id=
router.get('/', (req, res) => {
  let query = 'SELECT t.*, p.name as party_name FROM transactions t LEFT JOIN parties p ON t.party_id = p.id WHERE 1=1';
  const params = [];

  if (req.query.from)     { query += ' AND t.date >= ?'; params.push(req.query.from); }
  if (req.query.to)       { query += ' AND t.date <= ?'; params.push(req.query.to); }
  if (req.query.type)     { query += ' AND t.type = ?'; params.push(req.query.type); }
  if (req.query.party_id) { query += ' AND t.party_id = ?'; params.push(req.query.party_id); }

  query += ' ORDER BY t.date DESC, t.created_at DESC';
  res.json(db.prepare(query).all(...params));
});

// POST /api/transactions
router.post('/', (req, res) => {
  const { item_name, quantity, unit_price, date, type, party_id, notes, payment } = req.body;
  if (!item_name || !quantity || !unit_price || !date || !['sale', 'purchase'].includes(type)) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const id = req.body.id || uuidv4();
  const total = quantity * unit_price;
  const now = new Date().toISOString();

  // Insert transaction + payment in a single atomic transaction
  const insertAll = db.transaction(() => {
    db.prepare(`
      INSERT INTO transactions (id, item_name, quantity, unit_price, total, date, type, party_id, notes, created_at, updated_at, synced_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, item_name, quantity, unit_price, total, date, type, party_id || null, notes || null, now, now, now);

    if (payment) {
      const pmtId = payment.id || uuidv4();
      db.prepare(`
        INSERT INTO payments (id, transaction_id, mode, status, amount, created_at, updated_at, synced_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(pmtId, id, payment.mode, payment.status || 'paid', payment.amount || total, now, now, now);
    }

    // Update party running balance
    if (party_id) {
      const delta = type === 'sale' ? total : -total;
      if (payment && payment.status === 'pending') {
        db.prepare('UPDATE parties SET running_balance = running_balance + ?, updated_at = ? WHERE id = ?')
          .run(delta, now, party_id);
      }
    }

    // Update inventory stock
    db.prepare(`
      INSERT INTO inventory_items (id, item_name, current_stock, last_updated)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(item_name) DO UPDATE SET
        current_stock = current_stock + excluded.current_stock,
        last_updated = excluded.last_updated
    `).run(uuidv4(), item_name, type === 'purchase' ? quantity : -quantity, now);
  });

  insertAll();
  const txn = db.prepare('SELECT * FROM transactions WHERE id = ?').get(id);
  res.status(201).json(txn);
});

// GET /api/transactions/summary?from=&to=
router.get('/summary', (req, res) => {
  const { from, to } = req.query;
  const dateFilter = from && to ? 'AND date BETWEEN ? AND ?' : '';
  const params = from && to ? [from, to] : [];

  const summary = db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN type='sale' THEN total ELSE 0 END), 0)     AS total_sales,
      COALESCE(SUM(CASE WHEN type='purchase' THEN total ELSE 0 END), 0) AS total_purchases,
      COUNT(*)                                                            AS entry_count
    FROM transactions WHERE 1=1 ${dateFilter}
  `).get(...params);

  const byMode = db.prepare(`
    SELECT p.mode, COALESCE(SUM(p.amount), 0) AS amount
    FROM payments p
    JOIN transactions t ON p.transaction_id = t.id
    WHERE p.status = 'paid' ${dateFilter.replace(/date/g, 't.date')}
    GROUP BY p.mode
  `).all(...params);

  const pendingDues = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE status = 'pending'
  `).get();

  res.json({ ...summary, by_mode: byMode, pending_dues: pendingDues.total });
});

module.exports = router;
