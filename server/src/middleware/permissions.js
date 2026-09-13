/**
 * permissions.js
 * Middleware for enforcing Phase 9 Role-Based Access Control (RBAC) and store isolation.
 */

/**
 * Checks if the user's role (from JWT payload) is within the allowed roles.
 * @param {...string} allowedRoles - 'owner', 'manager', 'cashier'
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const userRole = req.user?.role;
    if (!userRole) {
      return res.status(403).json({ error: 'Access denied: No role assigned' });
    }

    if (!allowedRoles.includes(userRole)) {
      return res.status(403).json({ error: `Access denied: Requires one of [${allowedRoles.join(', ')}]` });
    }

    next();
  };
}

/**
 * Ensures the user is operating within their assigned store.
 */
function requireStoreAccess(req, res, next) {
  const requestStoreId = req.params.storeId || req.query.storeId || req.body.storeId;
  const userStoreId = req.user?.storeId;

  if (!userStoreId) {
    return res.status(403).json({ error: 'Access denied: No store assigned' });
  }

  if (requestStoreId && requestStoreId !== userStoreId) {
    return res.status(403).json({ error: 'Access denied: Cross-store access forbidden' });
  }

  next();
}

module.exports = {
  requireRole,
  requireStoreAccess
};
