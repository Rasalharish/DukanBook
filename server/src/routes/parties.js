const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { requireAuth } = require('../auth');

const router = express.Router();
router.use(requireAuth);

// GET /api/parties
router.get('/', (req, res) => {
  const parties = db.prepare(`SELECT * FROM parties ORDER BY name ASC`).all();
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
    INSERT INTO parties (id, name, type, running_balance, contact_info, created_at, updated_at, synced_at)
    VALUES (?, ?, ?, 0, ?, ?, ?, ?)
  `).run(id, name, type, contact_info || null, now, now, now);
  res.status(201).json(db.prepare('SELECT * FROM parties WHERE id = ?').get(id));
});

// GET /api/parties/:id
router.get('/:id', (req, res) => {
  const party = db.prepare('SELECT * FROM parties WHERE id = ?').get(req.params.id);
  if (!party) return res.status(404).json({ error: 'Party not found' });
  res.json(party);
});

// PUT /api/parties/:id
router.put('/:id', (req, res) => {
  const { name, type, contact_info } = req.body;
  db.prepare(`
    UPDATE parties SET name=?, type=?, contact_info=?, updated_at=? WHERE id=?
  `).run(name, type, contact_info, new Date().toISOString(), req.params.id);
  res.json(db.prepare('SELECT * FROM parties WHERE id = ?').get(req.params.id));
});

module.exports = router;
