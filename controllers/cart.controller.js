const Cart    = require('../models/Cart');
const { lookup, validQuantity } = require('../utils/pricing');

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
// Always look up the price on the server.
const addToCart = async (req, res, next) => {
  try {
    if (req.user.id === 'admin')
      return res.status(400).json({ success: false, message: 'Admin cannot use cart' });

    const {productId, quantity=1, selectedColor, selectedSize} = req.body;
    if (typeof productId !== 'string' || !validQuantity(quantity))
      return res.status(400).json({success:false,message:'Invalid product or quantity'});
    const productSnapshot = (await lookup([productId])).get(productId);
    if (!productSnapshot?.inStock || !(productSnapshot.price > 0))
      return res.status(409).json({success:false,message:'Please contact the store for availability and pricing'});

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
      const item = cart.items[existingIndex];
      if (!validQuantity(item.quantity + Number(quantity)))
        return res.status(400).json({success:false,message:'Invalid quantity'});
      item.quantity += Number(quantity);
      item.price = productSnapshot.price;
    } else {
      cart.items.push({
        product:       productSnapshot._id || null,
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

    if (!validQuantity(quantity))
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
