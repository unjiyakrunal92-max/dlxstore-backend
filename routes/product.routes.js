const express  = require('express');
const router   = express.Router();
const {
  getProducts,
  getByCategory,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
} = require('../controllers/productcontroller');
const { protect, adminOnly } = require('../middleware/Auth.middleware');

// ── Public routes ─────────────────────────────────────────────
router.get('/',                   getProducts);    // GET /api/products
router.get('/category/:category', getByCategory);  // GET /api/products/category/fan
router.get('/:id',                getProduct);     // GET /api/products/fan1

// ── Admin only routes ─────────────────────────────────────────
router.post(  '/',    protect, adminOnly, createProduct);
router.put(   '/:id', protect, adminOnly, updateProduct);
router.delete('/:id', protect, adminOnly, deleteProduct);

module.exports = router;