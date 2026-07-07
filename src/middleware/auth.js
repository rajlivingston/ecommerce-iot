const { auth, db } = require('../config/firebase');

// ── Helper: standard API response ─────────────────────────────────────────────
const ok = (res, data, message) =>
  res.json({ success: true, ...(message ? { message } : {}), data });

const err = (res, message, status = 400) =>
  res.status(status).json({ success: false, message });

// ── verifyToken middleware ─────────────────────────────────────────────────────
// Verifies the Firebase ID token sent as: Authorization: Bearer <token>
const verifyToken = async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return err(res, 'Unauthorized: No token provided', 401);
  }
  const token = header.split(' ')[1];
  try {
    const decoded = await auth.verifyIdToken(token);
    // Fetch role from Firestore users collection
    const userDoc = await db.collection('users').doc(decoded.uid).get();
    const role = userDoc.exists ? (userDoc.data().role || 'CUSTOMER') : 'CUSTOMER';
    req.user = { uid: decoded.uid, email: decoded.email, role };
    next();
  } catch (e) {
    return err(res, 'Unauthorized: Invalid or expired token', 401);
  }
};

// ── optionalToken middleware ───────────────────────────────────────────────────
// Like verifyToken but doesn't fail if no token is present
const optionalToken = async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    req.user = null;
    return next();
  }
  const token = header.split(' ')[1];
  try {
    const decoded = await auth.verifyIdToken(token);
    const userDoc = await db.collection('users').doc(decoded.uid).get();
    const role = userDoc.exists ? (userDoc.data().role || 'CUSTOMER') : 'CUSTOMER';
    req.user = { uid: decoded.uid, email: decoded.email, role };
  } catch {
    req.user = null;
  }
  next();
};

// ── requireAdmin middleware ────────────────────────────────────────────────────
const requireAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'ADMIN') {
    return err(res, 'Forbidden: Admin access required', 403);
  }
  next();
};

module.exports = { verifyToken, optionalToken, requireAdmin, ok, err };
