const express = require('express');
const router  = express.Router();
const {
  getCart,
  addToCart,
  updateCartItem,
  removeFromCart,
  clearCart,
} = require('../controllers/cart.controller');
const { protect } = require('../middleware/Auth.middleware');

// All cart routes require authentication
router.use(protect);

router.get('/',              getCart);        // GET    /api/cart
router.post('/',             addToCart);      // POST   /api/cart
router.put('/:productId',    updateCartItem); // PUT    /api/cart/:productId
router.delete('/',           clearCart);      // DELETE /api/cart
router.delete('/:productId', removeFromCart); // DELETE /api/cart/:productId

module.exports = router;
