const express = require('express');
const db = require('../db');
const { requireAuth } = require('../auth');

const router = express.Router();
router.use(requireAuth);

// GET /api/inventory
router.get('/', (req, res) => {
  const items = db.prepare(`
    SELECT * FROM inventory_items ORDER BY item_name ASC
  `).all();
  res.json(items);
});

// GET /api/inventory/low-stock  — items below reorder threshold
router.get('/low-stock', (req, res) => {
  const items = db.prepare(`
    SELECT * FROM inventory_items
    WHERE current_stock <= reorder_threshold AND reorder_threshold > 0
    ORDER BY (current_stock / NULLIF(reorder_threshold, 0)) ASC
  `).all();
  res.json(items);
});

// PUT /api/inventory/:id/threshold
router.put('/:id/threshold', (req, res) => {
  const { reorder_threshold, unit } = req.body;
  db.prepare(`
    UPDATE inventory_items SET reorder_threshold=?, unit=?, last_updated=? WHERE id=?
  `).run(reorder_threshold, unit, new Date().toISOString(), req.params.id);
  res.json(db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(req.params.id));
});

module.exports = router;
