const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema(
  {
    product: {
      type:     String,
      required: [true, 'Product ID is required'],
      index:    true,
    },
    user: {
      type:     mongoose.Schema.Types.ObjectId,
      ref:      'User',
      required: [true, 'User is required'],
    },
    userName: {
      type:    String,
      default: 'Customer',
    },
    rating: {
      type:     Number,
      required: [true, 'Rating is required'],
      min:      1,
      max:      5,
    },
    title: {
      type:    String,
      trim:    true,
      default: '',
    },
    comment: {
      type:     String,
      required: [true, 'Review comment is required'],
      trim:     true,
      maxlength: 1000,
    },
  },
  { timestamps: true }
);

// One review per user per product
reviewSchema.index({ product: 1, user: 1 }, { unique: true });

module.exports = mongoose.model('Review', reviewSchema);
