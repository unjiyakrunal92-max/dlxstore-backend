const jwt = require('jsonwebtoken');

/**
 * Generate a signed JWT token
 * @param {string} id   - User _id or 'admin'
 * @param {string} role - 'user' | 'admin'
 * @returns {string} signed JWT
 */
const generateToken = (id, role) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is required');
  try {
    let expires = (process.env.JWT_EXPIRES_IN || '').trim();
    if (!expires || !/^\d+[smhdwy]?$/i.test(expires)) {
      expires = '7d';
    }
    return jwt.sign({ id, role }, secret, { expiresIn: expires });
  } catch (err) {
    return jwt.sign({ id, role }, secret, { expiresIn: '7d' });
  }
};

module.exports = generateToken;
