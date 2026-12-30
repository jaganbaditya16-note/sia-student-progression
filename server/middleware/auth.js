const jwt = require('jsonwebtoken');
const { db } = require('../db');

const JWT_SECRET = process.env.SIA_JWT_SECRET || 'sia-college-autonomous-iqac-2026-secret';

const ALL_ROLES = [
  'Administrator',
  'Principal',
  'IQAC Coordinator',
  'Examination Committee',
  'HOD / Department Coordinator',
  'Faculty / Mentor',
  'Data Entry Operator',
  'Student',
  'Developer',
  'Activity Coordinator',
];

function isDepartmentScopedRole(role) {
  return role === 'HOD / Department Coordinator' || role === 'Faculty / Mentor';
}

function isSpectatorRole(role) {
  return role === 'IQAC Coordinator' || role === 'Principal';
}

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : req.query.token;
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    if (req.method !== 'GET' && isSpectatorRole(payload.role)) {
      return res.status(403).json({
        error: `Access denied: ${payload.role} is a view-only spectator role and cannot modify institutional records.`,
      });
    }
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: `Access denied for role: ${req.user.role}` });
    }
    next();
  };
}

/**
 * Department-scoped roles (HOD / Department Coordinator, Faculty / Mentor)
 * are strictly restricted to their assigned department_id.
 */
function getEffectiveDeptFilter(req, requestedDeptId) {
  if (!req.user) return requestedDeptId || null;
  if (isDepartmentScopedRole(req.user.role) && req.user.department_id) {
    return Number(req.user.department_id);
  }
  return requestedDeptId ? Number(requestedDeptId) : null;
}

/**
 * Verifies that a department-scoped user (HOD / Mentor) or Student
 * has permission to access/modify a specific student_id.
 */
function canAccessStudent(user, studentId) {
  if (!user) return false;
  if (user.role === 'Student') {
    return Number(user.student_id) === Number(studentId);
  }
  if (user.role === 'Activity Coordinator') {
    const st = db.prepare('SELECT cc_component FROM students WHERE id = ?').get(Number(studentId));
    if (!st) return false;
    return st.cc_component === user.coordinator_scope;
  }
  if (isDepartmentScopedRole(user.role)) {
    const st = db.prepare('SELECT department_id FROM students WHERE id = ?').get(Number(studentId));
    if (!st) return false;
    return Number(st.department_id) === Number(user.department_id);
  }
  return true;
}

module.exports = {
  JWT_SECRET,
  ALL_ROLES,
  isDepartmentScopedRole,
  isSpectatorRole,
  requireAuth,
  requireRole,
  getEffectiveDeptFilter,
  canAccessStudent,
};
