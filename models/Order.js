const mongoose = require('mongoose');

// ── Order Item Schema ─────────────────────────────────────────
const orderItemSchema = new mongoose.Schema(
  {
    productId:    { type: String,  required: true },
    name:         { type: String,  required: true },
    brand:        { type: String,  default: '' },
    image:        { type: String,  default: '' },
    price:        { type: Number,  required: true },
    quantity:     { type: Number,  required: true, min: 1 },
    selectedColor: { type: String, default: null },
    selectedSize:  { type: String, default: null },
  },
  { _id: false }
);

// ── Shipping Address Schema ───────────────────────────────────
const shippingAddressSchema = new mongoose.Schema(
  {
    fullName:  { type: String, required: true },
    mobile:    { type: String, required: true },
    street:    { type: String, required: true },
    city:      { type: String, required: true },
    state:     { type: String, required: true },
    pincode:   { type: String, required: true },
  },
  { _id: false }
);

// ── Main Order Schema ─────────────────────────────────────────
const orderSchema = new mongoose.Schema(
  {
    user: {
      type:     mongoose.Schema.Types.ObjectId,
      ref:      'User',
      required: true,
    },

    // Unique order number for easy reference (e.g. DLX-2026-000123)
    orderNumber: {
      type:   String,
      unique: true,
    },

    items: {
      type:     [orderItemSchema],
      required: true,
      validate: [(arr) => arr.length > 0, 'Order must have at least one item'],
    },

    shippingAddress: {
      type:     shippingAddressSchema,
      required: true,
    },

    // ── Pricing ───────────────────────────────────────────────
    itemsTotal:    { type: Number, required: true },  // sum of items
    shippingCharge:{ type: Number, default: 0 },
    discount:      { type: Number, default: 0 },
    totalAmount:   { type: Number, required: true },  // final payable

    // ── Payment ───────────────────────────────────────────────
    paymentMethod: {
      type:    String,
      enum:    ['COD', 'Online'],
      default: 'COD',
    },
    paymentStatus: {
      type:    String,
      enum:    ['pending', 'paid', 'failed', 'refunded'],
      default: 'pending',
    },
    paidAt: { type: Date, default: null },

    // ── Order Status ──────────────────────────────────────────
    status: {
      type:    String,
      enum:    ['pending', 'processing', 'shipped', 'delivered', 'cancelled'],
      default: 'pending',
    },

    // Status history for timeline tracking
    statusHistory: [
      {
        status:    { type: String },
        updatedAt: { type: Date, default: Date.now },
        note:      { type: String, default: '' },
        _id:       false,
      },
    ],

    cancelledAt: { type: Date, default: null },
    deliveredAt: { type: Date, default: null },
    notes:       { type: String, default: '' },
  },
  { timestamps: true }
);

// ── Auto-generate order number before saving ──────────────────
orderSchema.pre('save', async function () {
  if (!this.orderNumber) {
    const count = await mongoose.model('Order').countDocuments();
    const year  = new Date().getFullYear();
    this.orderNumber = `DLX-${year}-${String(count + 1).padStart(6, '0')}`;
  }
  // Push initial status to history
  if (this.isNew && this.statusHistory.length === 0) {
    this.statusHistory.push({ status: this.status });
  }
});

module.exports = mongoose.model('Order', orderSchema);
