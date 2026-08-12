const Review = require('../models/Review');

// ── GET /api/reviews/:productId ───────────────────────────────
const getProductReviews = async (req, res, next) => {
  try {
    const { productId } = req.params;
    const reviews = await Review.find({ product: productId })
      .populate('user', 'fullName avatar email')
      .sort({ createdAt: -1 });

    const total = reviews.length;
    let avgRating = 0;
    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

    if (total > 0) {
      const sum = reviews.reduce((acc, r) => {
        const star = Math.min(5, Math.max(1, Math.round(r.rating || 5)));
        distribution[star] = (distribution[star] || 0) + 1;
        return acc + r.rating;
      }, 0);
      avgRating = Math.round((sum / total) * 10) / 10;
    }

    res.json({
      success: true,
      reviews,
      total,
      avgRating,
      distribution,
    });
  } catch (err) {
    next(err);
  }
};

// ── POST /api/reviews/:productId ──────────────────────────────
const addReview = async (req, res, next) => {
  try {
    if (req.user.id === 'admin') {
      return res.status(400).json({ success: false, message: 'Admin account cannot submit product reviews. Please sign in as a customer.' });
    }

    const { productId } = req.params;
    const { rating, title, comment } = req.body;

    if (!rating) {
      return res.status(400).json({ success: false, message: 'Rating is required (1 to 5 stars)' });
    }

    if (!comment || !comment.trim()) {
      return res.status(400).json({ success: false, message: 'Review comment is required' });
    }

    const userId = req.user._id || req.user.id;
    const userName = req.user.fullName || req.user.name || (req.user.email ? req.user.email.split('@')[0] : 'Verified Customer');

    // Check if user already reviewed this product -> update it
    let review = await Review.findOne({ product: productId, user: userId });

    if (review) {
      review.rating = Number(rating);
      review.title = title ? title.trim() : '';
      review.comment = comment.trim();
      review.userName = userName;
      await review.save();
      await review.populate('user', 'fullName avatar email');

      return res.json({
        success: true,
        message: 'Review updated successfully',
        review,
      });
    }

    // Create new review
    review = await Review.create({
      product: productId,
      user: userId,
      userName,
      rating: Number(rating),
      title: title ? title.trim() : '',
      comment: comment.trim(),
    });

    await review.populate('user', 'fullName avatar email');

    res.status(201).json({
      success: true,
      message: 'Review submitted successfully',
      review,
    });
  } catch (err) {
    next(err);
  }
};

// ── DELETE /api/reviews/:reviewId ─────────────────────────────
const deleteReview = async (req, res, next) => {
  try {
    const review = await Review.findById(req.params.reviewId);
    if (!review) {
      return res.status(404).json({ success: false, message: 'Review not found' });
    }

    const userId = (req.user._id || req.user.id).toString();
    const isOwner = review.user.toString() === userId;
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Not authorized to delete this review' });
    }

    await review.deleteOne();
    res.json({ success: true, message: 'Review deleted successfully' });
  } catch (err) {
    next(err);
  }
};

module.exports = { getProductReviews, addReview, deleteReview };

