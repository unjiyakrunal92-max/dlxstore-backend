const express = require('express');
const router  = express.Router();
const {
  getWishlist,
  addToWishlist,
  removeFromWishlist,
  checkWishlist,
} = require('../controllers/wishlist.controller');
const { protect } = require('../middleware/Auth.middleware');

// All wishlist routes require authentication
router.use(protect);

router.get('/',                  getWishlist);        // GET    /api/wishlist
router.post('/',                 addToWishlist);      // POST   /api/wishlist
router.get('/check/:productId',  checkWishlist);      // GET    /api/wishlist/check/:productId
router.delete('/:productId',     removeFromWishlist); // DELETE /api/wishlist/:productId

module.exports = router;
