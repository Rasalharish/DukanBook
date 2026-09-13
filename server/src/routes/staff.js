const express = require('express');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');
const db = require('../db');
const { requireAuth } = require('../auth');
const { requireRole, requireStoreAccess } = require('../middleware/permissions');
const { logAudit } = require('../utils/auditLogger');

const router = express.Router({ mergeParams: true }); // merges /api/stores/:storeId/staff
router.use(requireAuth);
router.use(requireStoreAccess);

// GET /api/stores/:storeId/staff
router.get('/', (req, res) => {
  const staff = db.prepare('SELECT id, user_id, name, phone, role, is_active, invited_at, last_login, created_at FROM staff WHERE store_id = ?').all(req.params.storeId);
  res.json(staff);
});

// POST /api/stores/:storeId/staff (owner only)
router.post('/', requireRole('owner'), (req, res) => {
  const { name, phone, role } = req.body;
  if (!name || !phone || !role) return res.status(400).json({ error: 'Name, phone, and role are required' });
  
  const id = uuidv4();
  db.prepare(`
    INSERT INTO staff (id, store_id, name, phone, role, invited_at)
    VALUES (?, ?, ?, ?, ?, datetime('now'))
  `).run(id, req.params.storeId, name, phone, role);
  
  logAudit({
    storeId: req.params.storeId,
    actorId: req.user.staffId,
    actorName: 'Owner', // ideally fetch name from db or JWT
    actorRole: req.user.role,
    action: 'invite_staff',
    entity: 'staff',
    entityId: id,
    newValue: { name, phone, role }
  });
  
  res.json({ id, name, phone, role, is_active: 1 });
});

// PUT /api/stores/:storeId/staff/:id (owner only)
router.put('/:id', requireRole('owner'), (req, res) => {
  const { role, is_active } = req.body;
  const result = db.prepare(`
    UPDATE staff SET role = ?, is_active = ?, updated_at = datetime('now')
    WHERE id = ? AND store_id = ?
  `).run(role, is_active ? 1 : 0, req.params.id, req.params.storeId);
  
  if (result.changes === 0) return res.status(404).json({ error: 'Staff not found' });
  
  logAudit({
    storeId: req.params.storeId,
    actorId: req.user.staffId,
    actorName: 'Owner',
    actorRole: req.user.role,
    action: 'update_staff',
    entity: 'staff',
    entityId: req.params.id,
    newValue: { role, is_active }
  });
  
  res.json({ success: true });
});

module.exports = router;
