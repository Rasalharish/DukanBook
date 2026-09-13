const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { requireAuth } = require('../auth');
const { requireRole } = require('../middleware/permissions');

const router = express.Router();
router.use(requireAuth);

// GET /api/parties
router.get('/', (req, res) => {
  const parties = db.prepare(`SELECT * FROM parties WHERE store_id = ? ORDER BY name ASC`).all(req.user.storeId);
  res.json(parties);
});

// POST /api/parties
router.post('/', (req, res) => {
  const { name, type, contact_info } = req.body;
  if (!name || !['customer', 'supplier'].includes(type)) {
    return res.status(400).json({ error: 'name and valid type required' });
  }
  const id = req.body.id || uuidv4();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO parties (id, store_id, name, type, running_balance, contact_info, created_at, updated_at, synced_at)
    VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?)
  `).run(id, req.user.storeId, name, type, contact_info || null, now, now, now);
  res.status(201).json(db.prepare('SELECT * FROM parties WHERE id = ?').get(id));
});

// GET /api/parties/:id
router.get('/:id', (req, res) => {
  const party = db.prepare('SELECT * FROM parties WHERE id = ? AND store_id = ?').get(req.params.id, req.user.storeId);
  if (!party) return res.status(404).json({ error: 'Party not found' });
  res.json(party);
});

// PUT /api/parties/:id
router.put('/:id', requireRole('owner', 'manager'), (req, res) => {
  const { name, type, contact_info } = req.body;
  const result = db.prepare(`
    UPDATE parties SET name=?, type=?, contact_info=?, updated_at=? WHERE id=? AND store_id=?
  `).run(name, type, contact_info, new Date().toISOString(), req.params.id, req.user.storeId);
  
  if (result.changes === 0) return res.status(404).json({ error: 'Party not found' });
  res.json(db.prepare('SELECT * FROM parties WHERE id = ?').get(req.params.id));
});

// DELETE /api/parties/:id
router.delete('/:id', requireRole('owner'), (req, res) => {
  // Check if they have transactions
  const txnCount = db.prepare('SELECT COUNT(*) as count FROM transactions WHERE party_id = ?').get(req.params.id).count;
  if (txnCount > 0) {
    return res.status(400).json({ error: 'Cannot delete party with existing transactions' });
  }
  
  const result = db.prepare('DELETE FROM parties WHERE id = ? AND store_id = ?').run(req.params.id, req.user.storeId);
  if (result.changes === 0) return res.status(404).json({ error: 'Party not found' });
  res.json({ success: true });
});

module.exports = router;
