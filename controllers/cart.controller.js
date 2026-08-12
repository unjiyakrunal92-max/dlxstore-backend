const Cart    = require('../models/Cart');
const Product = require('../models/product');

// ── GET /api/cart ─────────────────────────────────────────────
// Get the current user's cart
const getCart = async (req, res, next) => {
  try {
    // Admin has no cart
    if (req.user.id === 'admin')
      return res.json({ success: true, items: [], totalPrice: 0, itemCount: 0 });

    const cart = await Cart.findOne({ user: req.user.id });

    if (!cart) {
      return res.json({ success: true, items: [], totalPrice: 0, itemCount: 0 });
    }

    const itemCount  = cart.items.reduce((sum, i) => sum + i.quantity, 0);
    const totalPrice = cart.items.reduce((sum, i) => sum + i.price * i.quantity, 0);

    res.json({
      success: true,
      items:      cart.items,
      totalPrice: Math.round(totalPrice * 100) / 100,
      itemCount,
    });
  } catch (err) {
    next(err);
  }
};

// ── POST /api/cart ────────────────────────────────────────────
// Add item to cart — accepts product snapshot from frontend (no DB lookup required)
const addToCart = async (req, res, next) => {
  try {
    if (req.user.id === 'admin')
      return res.status(400).json({ success: false, message: 'Admin cannot use cart' });

    const {
      productId,
      quantity = 1,
      selectedColor,
      selectedSize,
      // Accept full product snapshot from frontend
      name,
      price,
      image,
      brand,
    } = req.body;

    if (!productId)
      return res.status(400).json({ success: false, message: 'productId is required' });

    // Try DB lookup first (optional — works with or without products in DB)
    let productSnapshot = { name, price, image, brand };
    const dbProduct = await Product.findOne({ id: productId });

    if (dbProduct) {
      // Use DB data (source of truth)
      if (!dbProduct.inStock)
        return res.status(400).json({ success: false, message: 'Product is out of stock' });
      productSnapshot = {
        name:  dbProduct.name,
        price: dbProduct.price,
        image: dbProduct.image,
        brand: dbProduct.brand,
      };
    } else if (!name || !price) {
      // No DB record AND no snapshot data sent — reject
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    let cart = await Cart.findOne({ user: req.user.id });
    if (!cart) {
      cart = new Cart({ user: req.user.id, items: [] });
    }

    // Check if same item already in cart
    const existingIndex = cart.items.findIndex(
      (item) =>
        item.productId === productId &&
        item.selectedColor === (selectedColor || null) &&
        item.selectedSize  === (selectedSize  || null)
    );

    if (existingIndex > -1) {
      cart.items[existingIndex].quantity += Number(quantity);
    } else {
      cart.items.push({
        product:       dbProduct?._id || null,
        productId,
        name:          productSnapshot.name,
        price:         Number(productSnapshot.price),
        image:         productSnapshot.image || '',
        brand:         productSnapshot.brand || '',
        quantity:      Number(quantity),
        selectedColor: selectedColor || null,
        selectedSize:  selectedSize  || null,
      });
    }

    await cart.save();

    const itemCount  = cart.items.reduce((sum, i) => sum + i.quantity, 0);
    const totalPrice = cart.items.reduce((sum, i) => sum + i.price * i.quantity, 0);

    res.json({
      success: true,
      message: 'Item added to cart',
      items:      cart.items,
      totalPrice: Math.round(totalPrice * 100) / 100,
      itemCount,
    });
  } catch (err) {
    next(err);
  }
};

// ── PUT /api/cart/:productId ──────────────────────────────────
// Update quantity of a specific cart item
const updateCartItem = async (req, res, next) => {
  try {
    if (req.user.id === 'admin')
      return res.status(400).json({ success: false, message: 'Admin cannot use cart' });

    const { quantity } = req.body;
    const { productId } = req.params;

    if (!quantity || quantity < 1)
      return res.status(400).json({ success: false, message: 'Quantity must be at least 1' });

    const cart = await Cart.findOne({ user: req.user.id });
    if (!cart)
      return res.status(404).json({ success: false, message: 'Cart not found' });

    const itemIndex = cart.items.findIndex((item) => item.productId === productId);
    if (itemIndex === -1)
      return res.status(404).json({ success: false, message: 'Item not in cart' });

    cart.items[itemIndex].quantity = Number(quantity);
    await cart.save();

    const itemCount  = cart.items.reduce((sum, i) => sum + i.quantity, 0);
    const totalPrice = cart.items.reduce((sum, i) => sum + i.price * i.quantity, 0);

    res.json({
      success: true,
      message: 'Cart updated',
      items:      cart.items,
      totalPrice: Math.round(totalPrice * 100) / 100,
      itemCount,
    });
  } catch (err) {
    next(err);
  }
};

// ── DELETE /api/cart/:productId ───────────────────────────────
// Remove a specific item from cart
const removeFromCart = async (req, res, next) => {
  try {
    if (req.user.id === 'admin')
      return res.status(400).json({ success: false, message: 'Admin cannot use cart' });

    const { productId } = req.params;

    const cart = await Cart.findOne({ user: req.user.id });
    if (!cart)
      return res.status(404).json({ success: false, message: 'Cart not found' });

    const beforeLen = cart.items.length;
    cart.items = cart.items.filter((item) => item.productId !== productId);

    if (cart.items.length === beforeLen)
      return res.status(404).json({ success: false, message: 'Item not found in cart' });

    await cart.save();

    const itemCount  = cart.items.reduce((sum, i) => sum + i.quantity, 0);
    const totalPrice = cart.items.reduce((sum, i) => sum + i.price * i.quantity, 0);

    res.json({
      success: true,
      message: 'Item removed from cart',
      items:      cart.items,
      totalPrice: Math.round(totalPrice * 100) / 100,
      itemCount,
    });
  } catch (err) {
    next(err);
  }
};

// ── DELETE /api/cart ──────────────────────────────────────────
// Clear entire cart
const clearCart = async (req, res, next) => {
  try {
    if (req.user.id === 'admin')
      return res.status(400).json({ success: false, message: 'Admin cannot use cart' });

    await Cart.findOneAndUpdate(
      { user: req.user.id },
      { items: [] },
      { returnDocument: 'after' }
    );
    res.json({ success: true, message: 'Cart cleared', items: [], totalPrice: 0, itemCount: 0 });
  } catch (err) {
    next(err);
  }
};

module.exports = { getCart, addToCart, updateCartItem, removeFromCart, clearCart };
