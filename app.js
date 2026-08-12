const express   = require('express');
const cors      = require('cors');
const dotenv    = require('dotenv');
const connectDB = require('./config/db');
const { globalErrorHandler } = require('./middleware/errorHandler');

dotenv.config();

const app = express();

// ── Connect to MongoDB ────────────────────────────────────────
connectDB();

// ── Middleware ────────────────────────────────────────────────
app.use(cors({
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);
    const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173').split(',');
    if (allowedOrigins.indexOf(origin) !== -1 || process.env.NODE_ENV !== 'production') {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods:     ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ── Routes ────────────────────────────────────────────────────
app.use('/api/auth',      require('./routes/Auth.routes'));
app.use('/api/products',  require('./routes/product.routes'));
app.use('/api/cart',      require('./routes/cart.routes'));
app.use('/api/wishlist',  require('./routes/wishlist.routes'));
app.use('/api/orders',    require('./routes/order.routes'));
app.use('/api/reviews',   require('./routes/review.routes'));
app.use('/api/admin',     require('./routes/admin.routes'));
app.use('/api/contact',   require('./routes/contact.routes'));

// ── Health check ──────────────────────────────────────────────
app.get('/', (req, res) =>
  res.json({
    message: '✓ DLX Store API is running',
    status:  'ok',
    version: '2.0.0',
    routes: [
      'POST   /api/auth/register',
      'POST   /api/auth/login',
      'GET    /api/auth/me',
      'PUT    /api/auth/profile',
      'PUT    /api/auth/change-password',
      'GET    /api/products',
      'GET    /api/products/:id',
      'GET    /api/cart',
      'POST   /api/cart',
      'PUT    /api/cart/:productId',
      'DELETE /api/cart/:productId',
      'DELETE /api/cart',
      'GET    /api/wishlist',
      'POST   /api/wishlist',
      'DELETE /api/wishlist/:productId',
      'POST   /api/orders',
      'GET    /api/orders/my',
      'GET    /api/reviews/:productId',
      'POST   /api/reviews/:productId',
      'POST   /api/contact',
      'GET    /api/admin/stats',
      'GET    /api/admin/users',
      'GET    /api/admin/contacts',
    ],
  })
);

// ── 404 handler ───────────────────────────────────────────────
app.use((req, res) =>
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` })
);

// ── Global error handler ──────────────────────────────────────
app.use(globalErrorHandler);

// ── Start server ──────────────────────────────────────────────
const PORT = process.env.PORT || 8000;
app.listen(PORT, () => {
  console.log(`✓ DLX Store API → http://localhost:${PORT}`);
  console.log(`✓ Environment   → ${process.env.NODE_ENV || 'development'}`);
});