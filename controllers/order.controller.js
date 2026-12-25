const { lookup, validQuantity } = require('../utils/pricing');
const Order = require('../models/Order');
const Cart  = require('../models/Cart');

// ── POST /api/orders ──────────────────────────────────────────
// Place a new order
const placeOrder = async (req, res, next) => {
  try {
    if (req.user.id === 'admin')
      return res.status(400).json({ success: false, message: 'Admin cannot place orders' });

    const { shippingAddress, paymentMethod = 'COD', notes = '' } = req.body;

    // Validate shipping address
    if (
      !shippingAddress?.fullName ||
      !shippingAddress?.mobile   ||
      !shippingAddress?.street   ||
      !shippingAddress?.city     ||
      !shippingAddress?.state    ||
      !shippingAddress?.pincode
    ) {
      return res.status(400).json({ success: false, message: 'Complete shipping address is required' });
    }

    // Get user's cart
    const cart = await Cart.findOne({ user: req.user.id });
    if (!cart || cart.items.length === 0)
      return res.status(400).json({ success: false, message: 'Your cart is empty' });

    // A cart is a saved selection. Fetch all current prices in ONE database query.
    const current = await lookup(cart.items.map(item => item.productId));
    const items = [];
    let paise = 0;
    for (const item of cart.items) {
      const product = current.get(item.productId);
      if (!product?.inStock || !(product.price > 0) || !validQuantity(item.quantity) || product.price !== item.price)
        return res.status(409).json({success:false,message:'Price or availability changed. Remove the item and add it again.'});
      paise += Math.round(product.price * 100) * item.quantity;
      items.push({...item.toObject(),name:product.name,price:product.price,brand:product.brand,image:product.image});
    }
    if (!Number.isSafeInteger(paise)) return res.status(400).json({success:false,message:'Invalid total'});
    const itemsTotal = paise / 100;
    const cityLower     = (shippingAddress.city || '').trim().toLowerCase();
    const isAhmedabad   = /ahmedabad|ahemdabad|ahemdabda|amdavad|amdabad/i.test(cityLower);
    const shippingCharge = isAhmedabad ? 0 : 80;
    const totalAmount   = itemsTotal + shippingCharge;

    const order = await Order.create({
      user:            req.user.id,
      items,
      shippingAddress,
      paymentMethod,
      itemsTotal:      Math.round(itemsTotal * 100) / 100,
      shippingCharge,
      totalAmount:     Math.round(totalAmount * 100) / 100,
      notes,
    });

    // Clear cart after placing order
    cart.items = [];
    await cart.save();

    res.status(201).json({
      success: true,
      message: `Order placed successfully! Your order number is ${order.orderNumber}`,
      order,
    });
  } catch (err) {
    next(err);
  }
};

// ── GET /api/orders/my ────────────────────────────────────────
// Get current user's order history
const getMyOrders = async (req, res, next) => {
  try {
    if (req.user.id === 'admin') return res.json({ success: true, orders: [], total: 0, page: 1, pages: 0 });
    const page  = parseInt(req.query.page)  || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip  = (page - 1) * limit;

    const [orders, total] = await Promise.all([
      Order.find({ user: req.user.id })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Order.countDocuments({ user: req.user.id }),
    ]);

    res.json({
      success: true,
      total,
      page,
      pages: Math.ceil(total / limit),
      orders,
    });
  } catch (err) {
    next(err);
  }
};

// ── GET /api/orders/:id ───────────────────────────────────────
// Get a single order (user can only see their own orders)
const getOrderById = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);

    if (!order)
      return res.status(404).json({ success: false, message: 'Order not found' });

    // Non-admin can only view their own orders
    if (req.user.role !== 'admin' && order.user.toString() !== req.user.id)
      return res.status(403).json({ success: false, message: 'Not authorized to view this order' });

    res.json({ success: true, order });
  } catch (err) {
    next(err);
  }
};

// ── PUT /api/orders/:id/cancel ────────────────────────────────
// User can cancel their order if it's still pending
const cancelOrder = async (req, res, next) => {
  try {
    if (req.user.id === 'admin') return res.status(400).json({ success: false, message: 'Admin cannot cancel orders' });
    const order = await Order.findById(req.params.id);

    if (!order)
      return res.status(404).json({ success: false, message: 'Order not found' });

    if (order.user.toString() !== req.user.id)
      return res.status(403).json({ success: false, message: 'Not authorized' });

    if (!['pending', 'processing'].includes(order.status))
      return res.status(400).json({ success: false, message: `Cannot cancel order with status "${order.status}"` });

    order.status      = 'cancelled';
    order.cancelledAt = new Date();
    order.statusHistory.push({ status: 'cancelled', note: req.body.reason || 'Cancelled by user' });
    await order.save();

    res.json({ success: true, message: 'Order cancelled successfully', order });
  } catch (err) {
    next(err);
  }
};

// ── GET /api/orders (admin) ───────────────────────────────────
// Get all orders with filtering
const getAllOrders = async (req, res, next) => {
  try {
    const page   = parseInt(req.query.page)   || 1;
    const limit  = parseInt(req.query.limit)  || 20;
    const skip   = (page - 1) * limit;
    const filter = {};

    if (req.query.status) filter.status = req.query.status;

    const [orders, total] = await Promise.all([
      Order.find(filter)
        .populate('user', 'fullName email mobile')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Order.countDocuments(filter),
    ]);

    res.json({
      success: true,
      total,
      page,
      pages: Math.ceil(total / limit),
      orders,
    });
  } catch (err) {
    next(err);
  }
};

// ── PUT /api/orders/:id/status (admin) ────────────────────────
// Admin updates order status
const updateOrderStatus = async (req, res, next) => {
  try {
    const { status, note = '' } = req.body;
    const validStatuses = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];

    if (!validStatuses.includes(status))
      return res.status(400).json({ success: false, message: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });

    const order = await Order.findById(req.params.id);
    if (!order)
      return res.status(404).json({ success: false, message: 'Order not found' });

    order.status = status;
    order.statusHistory.push({ status, note });

    if (status === 'delivered') {
      order.deliveredAt    = new Date();
      order.paymentStatus  = 'paid';
      order.paidAt         = new Date();
    }
    if (status === 'cancelled') {
      order.cancelledAt = new Date();
    }

    await order.save();

    res.json({ success: true, message: `Order status updated to "${status}"`, order });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  placeOrder,
  getMyOrders,
  getOrderById,
  cancelOrder,
  getAllOrders,
  updateOrderStatus,
};
