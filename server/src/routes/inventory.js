const express = require('express');
const db = require('../db');
const { requireAuth } = require('../auth');
const { requireRole } = require('../middleware/permissions');

const router = express.Router();
router.use(requireAuth);

// GET /api/inventory
router.get('/', (req, res) => {
  const items = db.prepare(`
    SELECT * FROM inventory_items WHERE store_id = ? ORDER BY item_name ASC
  `).all(req.user.storeId);
  res.json(items);
});

// GET /api/inventory/low-stock
router.get('/low-stock', (req, res) => {
  const items = db.prepare(`
    SELECT * FROM inventory_items
    WHERE store_id = ? AND current_stock <= reorder_threshold AND reorder_threshold > 0
    ORDER BY (current_stock / NULLIF(reorder_threshold, 0)) ASC
  `).all(req.user.storeId);
  res.json(items);
});

// PUT /api/inventory/:id/threshold
router.put('/:id/threshold', requireRole('owner', 'manager'), (req, res) => {
  const { reorder_threshold, unit } = req.body;
  const result = db.prepare(`
    UPDATE inventory_items SET reorder_threshold=?, unit=?, last_updated=? WHERE id=? AND store_id=?
  `).run(reorder_threshold, unit, new Date().toISOString(), req.params.id, req.user.storeId);
  
  if (result.changes === 0) return res.status(404).json({ error: 'Item not found' });
  res.json(db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(req.params.id));
});

module.exports = router;
