const express = require('express');
const router  = express.Router();
const { submitContact } = require('../controllers/contact.controller');

// Public — works for both guests and logged-in users
router.post('/', submitContact); // POST /api/contact

module.exports = router;
