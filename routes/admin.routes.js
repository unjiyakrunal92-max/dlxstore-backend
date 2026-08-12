const express = require('express');
const router  = express.Router();
const {
  getStats,
  getAllUsers,
  getUserById,
  toggleUserStatus,
  deleteUser,
  getContacts,
  markContactRead,
} = require('../controllers/admin.controller');
const { protect, adminOnly } = require('../middleware/Auth.middleware');

// All admin routes require auth + admin role
router.use(protect, adminOnly);

// Dashboard
router.get('/stats',                    getStats);          // GET  /api/admin/stats

// Users
router.get('/users',                    getAllUsers);        // GET  /api/admin/users
router.get('/users/:id',                getUserById);       // GET  /api/admin/users/:id
router.put('/users/:id/toggle',         toggleUserStatus);  // PUT  /api/admin/users/:id/toggle
router.delete('/users/:id',             deleteUser);        // DELETE /api/admin/users/:id

// Contact messages
router.get('/contacts',                 getContacts);       // GET  /api/admin/contacts
router.put('/contacts/:id/read',        markContactRead);   // PUT  /api/admin/contacts/:id/read

module.exports = router;
