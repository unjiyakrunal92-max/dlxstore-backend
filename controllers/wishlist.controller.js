const Wishlist = require('../models/Wishlist');

// ── GET /api/wishlist ─────────────────────────────────────────
// Get current user's wishlist with full product details
const getWishlist = async (req, res, next) => {
  try {
    if (req.user.id === 'admin')
      return res.json({ success: true, products: [] });
    const wishlist = await Wishlist.findOne({ user: req.user.id });
    if (!wishlist || wishlist.products.length === 0)
      return res.json({ success: true, products: [] });
    res.json({ success: true, products: wishlist.products });
  } catch (err) { next(err); }
};

// ── POST /api/wishlist ────────────────────────────────────────
// Add product to wishlist
const addToWishlist = async (req, res, next) => {
  try {
    if (req.user.id === 'admin')
      return res.status(400).json({ success: false, message: 'Admin cannot use wishlist' });
    const { productId } = req.body;
    if (!productId)
      return res.status(400).json({ success: false, message: 'productId is required' });
    let wishlist = await Wishlist.findOne({ user: req.user.id });
    if (!wishlist) wishlist = new Wishlist({ user: req.user.id, products: [] });
    if (wishlist.products.includes(productId))
      return res.status(400).json({ success: false, message: 'Product already in wishlist' });
    wishlist.products.push(productId);
    await wishlist.save();
    res.json({ success: true, message: 'Product added to wishlist', products: wishlist.products });
  } catch (err) { next(err); }
};

// ── DELETE /api/wishlist/:productId ──────────────────────────
// Remove product from wishlist
const removeFromWishlist = async (req, res, next) => {
  try {
    if (req.user.id === 'admin')
      return res.status(400).json({ success: false, message: 'Admin cannot use wishlist' });

    const { productId } = req.params;

    const wishlist = await Wishlist.findOne({ user: req.user.id });
    if (!wishlist)
      return res.status(404).json({ success: false, message: 'Wishlist not found' });

    const before = wishlist.products.length;
    wishlist.products = wishlist.products.filter((id) => id !== productId);

    if (wishlist.products.length === before)
      return res.status(404).json({ success: false, message: 'Product not found in wishlist' });

    await wishlist.save();

    res.json({
      success:  true,
      message:  'Product removed from wishlist',
      products: wishlist.products,
    });
  } catch (err) {
    next(err);
  }
};

// ── GET /api/wishlist/check/:productId ───────────────────────
// Check if a product is in the user's wishlist
const checkWishlist = async (req, res, next) => {
  try {
    if (req.user.id === 'admin')
      return res.json({ success: true, isInWishlist: false });

    const { productId } = req.params;
    const wishlist = await Wishlist.findOne({ user: req.user.id });
    const isInWishlist = wishlist?.products.includes(productId) || false;
    res.json({ success: true, isInWishlist });
  } catch (err) {
    next(err);
  }
};

module.exports = { getWishlist, addToWishlist, removeFromWishlist, checkWishlist };
