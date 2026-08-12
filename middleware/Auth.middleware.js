const jwt = require('jsonwebtoken');

// ── protect: any logged-in user ───────────────────────────────
// Supports both:
//   Authorization: Bearer <token>
//   Authorization: <token>   (legacy, backward-compatible)
const protect = (req, res, next) => {
  let token = req.headers['authorization'];

  if (!token)
    return res.status(401).json({ success: false, message: 'No token, access denied' });

  // Strip "Bearer " prefix if present
  if (token.startsWith('Bearer ')) {
    token = token.slice(7);
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded; // { id, role, iat, exp }
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: err.name === 'TokenExpiredError' ? 'Token expired, please login again' : 'Invalid token',
    });
  }
};

// ── adminOnly: only role === 'admin' ─────────────────────────
const adminOnly = (req, res, next) => {
  if (req.user?.role !== 'admin')
    return res.status(403).json({ success: false, message: 'Admin access only' });
  next();
};

module.exports = { protect, adminOnly };