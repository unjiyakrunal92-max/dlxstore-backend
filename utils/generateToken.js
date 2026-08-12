const jwt = require('jsonwebtoken');

/**
 * Generate a signed JWT token
 * @param {string} id   - User _id or 'admin'
 * @param {string} role - 'user' | 'admin'
 * @returns {string} signed JWT
 */
const generateToken = (id, role) => {
  const secret = process.env.JWT_SECRET || 'dhanlaxmi_secret_key_2026';
  let expires = process.env.JWT_EXPIRES_IN;
  if (!expires || typeof expires !== 'string' || !expires.trim()) {
    expires = '7d';
  }
  return jwt.sign({ id, role }, secret, {
    expiresIn: expires.trim(),
  });
};

module.exports = generateToken;
