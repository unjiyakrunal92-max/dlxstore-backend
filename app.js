const express   = require('express');
const cors      = require('cors');
const dotenv    = require('dotenv');

const { globalErrorHandler } = require('./middleware/errorHandler');

dotenv.config();

const app = express();
const mumbai = process.env.CATALOGUE_DRIVER === 'supabase';

// ── Connect to MongoDB ────────────────────────────────────────
const postgres = process.env.DB_DRIVER === 'postgres';
if (!postgres) require('./config/db')();

// ── Middleware ────────────────────────────────────────────────
app.use(cors({
  origin: (postgres || mumbai) ? (process.env.CLIENT_URL || '').split(',').map(url => url.trim()).filter(Boolean) : true,
  credentials: true,
  methods:     ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ── Routes ────────────────────────────────────────────────────
if (postgres) {
  // The same /api URLs can be tested on a separate staging server.
  const db = require('./postgres/db')();
  app.get('/ready',async(req,res)=>{
    try {
      await db.query('select 1 from shop.profiles,public.products limit 1');
      res.json({status:'ok',database:'postgres'});
    } catch {res.status(503).json({status:'unavailable'});}
  });
  app.use('/api', require('./postgres/routes')(db));
} else {
  app.use('/api/auth',      require('./routes/Auth.routes'));
  if (mumbai) app.use('/api', require('./routes/mumbai').routes());
  else app.use('/api/products',  require('./routes/product.routes'));
  app.use('/api/cart',      require('./routes/cart.routes'));
  app.use('/api/wishlist',  require('./routes/wishlist.routes'));
  app.use('/api/orders',    require('./routes/order.routes'));
  app.use('/api/reviews',   require('./routes/review.routes'));
  app.use('/api/admin',     require('./routes/admin.routes'));
  app.use('/api/contact',   require('./routes/contact.routes'));
}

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
app.listen(PORT, process.env.HOST || undefined, () => {
  console.log(`✓ DLX Store API → http://localhost:${PORT}`);
  console.log(`✓ Environment   → ${process.env.NODE_ENV || 'development'}`);
});