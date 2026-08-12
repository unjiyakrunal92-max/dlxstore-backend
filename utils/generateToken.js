const jwt = require('jsonwebtoken');

/**
 * Generate a signed JWT token
 * @param {string} id   - User _id or 'admin'
 * @param {string} role - 'user' | 'admin'
 * @returns {string} signed JWT
 */
const generateToken = (id, role) =>
  jwt.sign({ id, role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });

module.exports = generateToken;
