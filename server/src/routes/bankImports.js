const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { requireAuth } = require('../auth');
const { requireRole, requireStoreAccess } = require('../middleware/permissions');
const { logAudit } = require('../utils/auditLogger');

const router = express.Router({ mergeParams: true });
router.use(requireAuth);
router.use(requireStoreAccess);
router.use(requireRole('owner', 'manager'));

// POST /api/stores/:storeId/bank-imports
router.post('/', (req, res) => {
  // Simplified for now, just creating a session
  const id = uuidv4();
  db.prepare(`
    INSERT INTO bank_imports (id, store_id, bank_name, status, created_by)
    VALUES (?, ?, ?, 'pending', ?)
  `).run(id, req.params.storeId, req.body.bank_name || 'Unknown', req.user.staffId);
  
  res.json({ id });
});

module.exports = router;
