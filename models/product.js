const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    // ── Identity ─────────────────────────────────────────────
    id: {
      type:     String,
      required: [true, 'Product ID is required'],
      unique:   true,
      trim:     true,
    },
    name: {
      type:     String,
      required: [true, 'Product name is required'],
      trim:     true,
    },
    brand: {
      type:     String,
      required: [true, 'Brand is required'],
      trim:     true,
    },
    category: {
      type:     String,
      required: [true, 'Category is required'],
      enum:     ['fan', 'televisions', 'geyser', 'ro', 'appliances', 'cameras', 'coolers'],
    },

    // ── Descriptions ─────────────────────────────────────────
    description:  { type: String, default: '' },
    description2: { type: String, default: '' },

    // ── Pricing ───────────────────────────────────────────────
    price:    { type: Number, required: [true, 'Price is required'], min: 0 },
    oldPrice: { type: Number, default: null },

    // ── Ratings ───────────────────────────────────────────────
    rating:  { type: Number, default: 4.0, min: 0, max: 5 },
    reviews: { type: Number, default: 0 },

    // ── Images ────────────────────────────────────────────────
    image:  { type: String, required: [true, 'Primary image is required'] },
    image2: { type: String, default: null },
    image3: { type: String, default: null },
    image4: { type: String, default: null },
    image5: { type: String, default: null },

    // ── Badges & Status ───────────────────────────────────────
    badge:    { type: String, enum: ['NEW', 'HOT', 'SALE', ''], default: '' },
    inStock:  { type: Boolean, default: true },
    featured: { type: Boolean, default: false },
    trending: { type: Boolean, default: false },

    // ── Variants ──────────────────────────────────────────────
    specs:  [{ type: String }],
    sizes:  [{ type: String }],
    colors: [{ type: String }],

    // ── Extra Info ────────────────────────────────────────────
    warranty: { type: String, default: null },
    EMI: {
      type:    String,
      enum:    ['AVAILABLE', 'NOT AVAILABLE'],
      default: 'NOT AVAILABLE',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Product', productSchema);