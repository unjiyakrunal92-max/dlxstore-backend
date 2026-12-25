const Product = require('../models/product');

// ── GET /api/products ─────────────────────────────────────────
const getProducts = async (req, res) => {
  try {
    const { category, brand, search, featured, trending } = req.query;
    const filter = {};

    if (category)              filter.category = category;
    if (brand)                 filter.brand    = { $regex: brand, $options: 'i' };
    if (featured === 'true')   filter.featured = true;
    if (trending === 'true')   filter.trending = true;
    if (search)                filter.name     = { $regex: search, $options: 'i' };

    const products = await Product.find(filter).sort({ createdAt: -1 }).lean();

    res.set('Cache-Control','public, max-age=15, must-revalidate');
    res.json({ count: products.length, products });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ── GET /api/products/category/:category ─────────────────────
const getByCategory = async (req, res) => {
  try {
    const products = await Product.find({ category: req.params.category }).sort({ createdAt: -1 }).lean();
    res.json({ count: products.length, products });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ── GET /api/products/:id ─────────────────────────────────────
const getProduct = async (req, res) => {
  try {
    const product = await Product.findOne({ id: req.params.id });
    if (!product)
      return res.status(404).json({ message: 'Product not found' });

    res.json(product);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ── POST /api/products (admin) ────────────────────────────────
const createProduct = async (req, res) => {
  try {
    const exists = await Product.findOne({ id: req.body.id });
    if (exists)
      return res.status(400).json({ message: `Product id "${req.body.id}" already exists` });

    const product = await Product.create(req.body);
    res.status(201).json({ message: 'Product created successfully', product });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

// ── PUT /api/products/:id (admin) ─────────────────────────────
const updateProduct = async (req, res) => {
  try {
    let product = await Product.findOneAndUpdate({ id: req.params.id }, req.body, {
      returnDocument: 'after',
      runValidators: true,
    });
    if (!product && req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
      product = await Product.findByIdAndUpdate(req.params.id, req.body, {
        returnDocument: 'after',
        runValidators: true,
      });
    }
    if (!product)
      return res.status(404).json({ message: 'Product not found' });

    res.json({ message: 'Product updated successfully', product });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

// ── DELETE /api/products/:id (admin) ─────────────────────────
const deleteProduct = async (req, res) => {
  try {
    const product = await Product.findOneAndDelete({ id: req.params.id });
    if (!product)
      return res.status(404).json({ message: 'Product not found' });

    res.json({ message: `Product "${product.name}" deleted successfully` });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

module.exports = {
  getProducts,
  getByCategory,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
};