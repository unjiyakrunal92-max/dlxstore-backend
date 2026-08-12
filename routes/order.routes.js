const express = require('express');
const router  = express.Router();
const {
  placeOrder,
  getMyOrders,
  getOrderById,
  cancelOrder,
  getAllOrders,
  updateOrderStatus,
} = require('../controllers/order.controller');
const { protect, adminOnly } = require('../middleware/Auth.middleware');

// ── User routes ───────────────────────────────────────────────
router.post('/',              protect, placeOrder);     // POST   /api/orders
router.get('/my',             protect, getMyOrders);    // GET    /api/orders/my
router.get('/:id',            protect, getOrderById);   // GET    /api/orders/:id
router.put('/:id/cancel',     protect, cancelOrder);    // PUT    /api/orders/:id/cancel

// ── Admin routes ──────────────────────────────────────────────
router.get('/',               protect, adminOnly, getAllOrders);       // GET  /api/orders
router.put('/:id/status',     protect, adminOnly, updateOrderStatus);  // PUT  /api/orders/:id/status

module.exports = router;
