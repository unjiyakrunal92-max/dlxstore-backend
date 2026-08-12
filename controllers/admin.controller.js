const User    = require('../models/user');
const Product = require('../models/product');
const Order   = require('../models/Order');
const Contact = require('../models/Contact');

// ── GET /api/admin/stats ──────────────────────────────────────
// Dashboard summary statistics
const getStats = async (req, res, next) => {
  try {
    const [
      totalUsers,
      totalProducts,
      totalOrders,
      allOrders,
      pendingOrders,
      processingOrders,
      shippedOrders,
      deliveredOrders,
      cancelledOrders,
      unreadContacts,
    ] = await Promise.all([
      User.countDocuments(),
      Product.countDocuments(),
      Order.countDocuments(),
      Order.find().select('totalAmount status'),
      Order.countDocuments({ status: 'pending' }),
      Order.countDocuments({ status: 'processing' }),
      Order.countDocuments({ status: 'shipped' }),
      Order.countDocuments({ status: 'delivered' }),
      Order.countDocuments({ status: 'cancelled' }),
      Contact.countDocuments({ isRead: false }),
    ]);

    const totalRevenue = allOrders
      .filter((o) => o.status === 'delivered')
      .reduce((sum, o) => sum + o.totalAmount, 0);

    // Recent 5 orders
    const recentOrders = await Order.find()
      .populate('user', 'fullName email')
      .sort({ createdAt: -1 })
      .limit(5);

    res.json({
      success: true,
      stats: {
        totalUsers,
        totalProducts,
        totalOrders,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        unreadContacts,
        ordersByStatus: {
          pending:     pendingOrders,
          processing:  processingOrders,
          shipped:     shippedOrders,
          delivered:   deliveredOrders,
          cancelled:   cancelledOrders,
        },
      },
      recentOrders,
    });
  } catch (err) {
    next(err);
  }
};

// ── GET /api/admin/users ──────────────────────────────────────
// List all users with pagination
const getAllUsers = async (req, res, next) => {
  try {
    const page   = parseInt(req.query.page)  || 1;
    const limit  = parseInt(req.query.limit) || 20;
    const skip   = (page - 1) * limit;
    const search = req.query.search;

    const filter = {};
    if (search) {
      filter.$or = [
        { fullName: { $regex: search, $options: 'i' } },
        { email:    { $regex: search, $options: 'i' } },
      ];
    }

    const [users, total] = await Promise.all([
      User.find(filter).select('-password').sort({ createdAt: -1 }).skip(skip).limit(limit),
      User.countDocuments(filter),
    ]);

    res.json({ success: true, total, page, pages: Math.ceil(total / limit), users });
  } catch (err) {
    next(err);
  }
};

// ── GET /api/admin/users/:id ──────────────────────────────────
// Get a single user's details + their order history
const getUserById = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id).select('-password');
    if (!user)
      return res.status(404).json({ success: false, message: 'User not found' });

    const orders = await Order.find({ user: req.params.id }).sort({ createdAt: -1 }).limit(10);

    res.json({ success: true, user, orders });
  } catch (err) {
    next(err);
  }
};

// ── PUT /api/admin/users/:id/toggle ──────────────────────────
// Enable / disable a user account
const toggleUserStatus = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user)
      return res.status(404).json({ success: false, message: 'User not found' });

    user.isActive = !user.isActive;
    await user.save();

    res.json({
      success: true,
      message: `User account ${user.isActive ? 'activated' : 'deactivated'} successfully`,
      isActive: user.isActive,
    });
  } catch (err) {
    next(err);
  }
};

// ── DELETE /api/admin/users/:id ───────────────────────────────
// Permanently delete a user
const deleteUser = async (req, res, next) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user)
      return res.status(404).json({ success: false, message: 'User not found' });

    res.json({ success: true, message: `User "${user.fullName}" deleted successfully` });
  } catch (err) {
    next(err);
  }
};

// ── GET /api/admin/contacts ───────────────────────────────────
// Get all contact messages
const getContacts = async (req, res, next) => {
  try {
    const page   = parseInt(req.query.page)  || 1;
    const limit  = parseInt(req.query.limit) || 20;
    const skip   = (page - 1) * limit;
    const filter = {};

    if (req.query.unread === 'true') filter.isRead = false;

    const [contacts, total] = await Promise.all([
      Contact.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Contact.countDocuments(filter),
    ]);

    res.json({ success: true, total, page, pages: Math.ceil(total / limit), contacts });
  } catch (err) {
    next(err);
  }
};

// ── PUT /api/admin/contacts/:id/read ─────────────────────────
// Mark a contact message as read
const markContactRead = async (req, res, next) => {
  try {
    const contact = await Contact.findByIdAndUpdate(
      req.params.id,
      { isRead: true },
      { returnDocument: 'after' }
    );
    if (!contact)
      return res.status(404).json({ success: false, message: 'Contact not found' });

    res.json({ success: true, message: 'Marked as read', contact });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getStats,
  getAllUsers,
  getUserById,
  toggleUserStatus,
  deleteUser,
  getContacts,
  markContactRead,
};
