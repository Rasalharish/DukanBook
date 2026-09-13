/**
 * auditLogger.js
 * Utility for writing to the immutable audit_logs table.
 */
const db = require('../db');

/**
 * Log an action to the audit trail.
 * @param {Object} params
 * @param {string} params.storeId
 * @param {string} params.actorId   - staff.id
 * @param {string} params.actorName
 * @param {string} params.actorRole
 * @param {string} params.action    - 'create', 'update', 'delete', etc.
 * @param {string} params.entity    - 'transaction', 'party', 'inventory_item', etc.
 * @param {string} params.entityId
 * @param {Object} params.oldValue  - state before change
 * @param {Object} params.newValue  - state after change
 * @param {string} params.notes     - optional contextual note
 */
function logAudit({ storeId, actorId, actorName, actorRole, action, entity, entityId, oldValue, newValue, notes }) {
  try {
    db.prepare(`
      INSERT INTO audit_logs (
        store_id, actor_id, actor_name, actor_role, action, entity, entity_id, old_value, new_value, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      storeId,
      actorId,
      actorName,
      actorRole,
      action,
      entity,
      entityId,
      oldValue ? JSON.stringify(oldValue) : null,
      newValue ? JSON.stringify(newValue) : null,
      notes || null
    );
  } catch (err) {
    console.error('[Audit Logger] Failed to write audit log:', err.message);
  }
}

module.exports = { logAudit };
