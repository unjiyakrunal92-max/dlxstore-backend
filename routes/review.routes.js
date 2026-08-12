const express = require('express');
const router  = express.Router();
const {
  getProductReviews,
  addReview,
  deleteReview,
} = require('../controllers/review.controller');
const { protect } = require('../middleware/Auth.middleware');

router.get('/:productId',        getProductReviews);          // GET    /api/reviews/:productId  (public)
router.post('/:productId',       protect, addReview);         // POST   /api/reviews/:productId  (user)
router.delete('/:reviewId',      protect, deleteReview);      // DELETE /api/reviews/:reviewId   (owner or admin)

module.exports = router;
