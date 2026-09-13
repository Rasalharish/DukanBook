const express = require('express');
const db = require('../db');
const { requireAuth } = require('../auth');
const { requireRole, requireStoreAccess } = require('../middleware/permissions');

const router = express.Router({ mergeParams: true });
router.use(requireAuth);
router.use(requireStoreAccess);
router.use(requireRole('owner', 'manager'));

// GET /api/stores/:storeId/audit
router.get('/', (req, res) => {
  const { page = 1, limit = 50, entity } = req.query;
  const offset = (page - 1) * limit;
  
  let query = 'SELECT * FROM audit_logs WHERE store_id = ?';
  const params = [req.params.storeId];
  
  if (entity) {
    query += ' AND entity = ?';
    params.push(entity);
  }
  
  query += ' ORDER BY id DESC LIMIT ? OFFSET ?';
  params.push(limit, offset);
  
  const logs = db.prepare(query).all(...params);
  res.json(logs);
});

module.exports = router;
