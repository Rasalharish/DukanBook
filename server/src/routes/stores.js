const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { requireAuth } = require('../auth');
const { requireRole } = require('../middleware/permissions');

const router = express.Router();
router.use(requireAuth);

// GET /api/stores
router.get('/', (req, res) => {
  const stores = db.prepare('SELECT * FROM stores WHERE org_id = ?').all(req.user.orgId);
  res.json(stores);
});

// POST /api/stores (owner only)
router.post('/', requireRole('owner'), (req, res) => {
  const { name, address, gstin, phone } = req.body;
  if (!name) return res.status(400).json({ error: 'Store name is required' });

  const id = uuidv4();
  db.prepare(`
    INSERT INTO stores (id, org_id, name, address, gstin, phone)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, req.user.orgId, name, address, gstin, phone);
  
  res.json({ id, name, address, gstin, phone });
});

// GET /api/stores/:storeId
router.get('/:storeId', (req, res) => {
  const store = db.prepare('SELECT * FROM stores WHERE id = ? AND org_id = ?').get(req.params.storeId, req.user.orgId);
  if (!store) return res.status(404).json({ error: 'Store not found' });
  res.json(store);
});

// PUT /api/stores/:storeId (owner only)
router.put('/:storeId', requireRole('owner'), (req, res) => {
  const { name, address, gstin, phone } = req.body;
  const result = db.prepare(`
    UPDATE stores SET name = ?, address = ?, gstin = ?, phone = ?, updated_at = datetime('now')
    WHERE id = ? AND org_id = ?
  `).run(name, address, gstin, phone, req.params.storeId, req.user.orgId);

  if (result.changes === 0) return res.status(404).json({ error: 'Store not found' });
  res.json({ success: true });
});

module.exports = router;
