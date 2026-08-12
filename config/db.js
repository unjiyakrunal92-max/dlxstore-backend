const mongoose = require('mongoose');
const dotenv    = require('dotenv');
require('dotenv').config();
const connectDB = async () => {
  
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI);

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`✓ MongoDB Connected`);
    console.log(`  Host : ${conn.connection.host}`);
    console.log(`  DB   : ${conn.connection.name}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  } catch (err) {
    console.error('✗ MongoDB connection failed!');
    console.error('  Error :', err.message);
    console.error('\n  Make sure MongoDB is running:');
    console.error('  → Windows : net start MongoDB');
    console.error('  → Mac/Linux: sudo systemctl start mongod\n');
    process.exit(1);
  }
};

// Log when disconnected
mongoose.connection.on('disconnected', () => {
  console.warn('⚠ MongoDB disconnected');
});

module.exports = connectDB;