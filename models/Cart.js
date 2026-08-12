const mongoose = require('mongoose');

const cartItemSchema = new mongoose.Schema(
  {
    product: {
      type:    mongoose.Schema.Types.ObjectId,
      ref:     'Product',
      default: null,
    },
    // Store product snapshot so cart is accurate even if product changes
    productId:    { type: String,  required: true },
    name:         { type: String,  required: true },
    price:        { type: Number,  required: true },
    image:        { type: String,  default: '' },
    brand:        { type: String,  default: '' },
    quantity: {
      type:    Number,
      default: 1,
      min:     [1, 'Quantity must be at least 1'],
    },
    selectedColor: { type: String, default: null },
    selectedSize:  { type: String, default: null },
  },
  { _id: false }
);

const cartSchema = new mongoose.Schema(
  {
    user: {
      type:     mongoose.Schema.Types.ObjectId,
      ref:      'User',
      required: true,
      unique:   true, // one cart per user
    },
    items: [cartItemSchema],
  },
  { timestamps: true }
);

// Virtual: total price of cart
cartSchema.virtual('totalPrice').get(function () {
  return this.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
});

cartSchema.set('toJSON', { virtuals: true });

module.exports = mongoose.model('Cart', cartSchema);
