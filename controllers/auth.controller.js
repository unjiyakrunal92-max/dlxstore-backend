const bcrypt       = require('bcryptjs');
const User         = require('../models/user');
const generateToken = require('../utils/generateToken');

// ── POST /api/auth/register ───────────────────────────────────
const register = async (req, res, next) => {
  try {
    const { fullName, email, password, mobile } = req.body;

    if (!fullName || !email || !password)
      return res.status(400).json({ success: false, message: 'Full name, email and password are required' });

    const existing = await User.findOne({ email });
    if (existing)
      return res.status(400).json({ success: false, message: 'Email already registered' });

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      fullName,
      email,
      password: hashedPassword,
      mobile:   mobile || null,
      role:     'user',
    });

    const token = generateToken(user._id, user.role);

    res.status(201).json({
      success: true,
      message: 'Account created successfully',
      token,
      user: {
        id:       user._id,
        fullName: user.fullName,
        email:    user.email,
        mobile:   user.mobile,
        role:     user.role,
        avatar:   user.avatar,
        address:  user.address,
      },
    });
  } catch (err) {
    next(err);
  }
};

// ── POST /api/auth/login ──────────────────────────────────────
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password)
      return res.status(400).json({ success: false, message: 'Email and password are required' });

    // ── Admin login (from .env) ───────────────────────────────
    if (
      email    === process.env.ADMIN_USERNAME &&
      password === process.env.ADMIN_PASSWORD
    ) {
      const token = generateToken('admin', 'admin');
      return res.json({
        success: true,
        message: 'Admin login successful',
        token,
        user: { id: 'admin', fullName: 'Admin', email, role: 'admin' },
      });
    }

    // ── Regular user login ────────────────────────────────────
    const user = await User.findOne({ email });
    if (!user)
      return res.status(401).json({ success: false, message: 'Invalid email or password' });

    if (!user.isActive)
      return res.status(403).json({ success: false, message: 'Account has been deactivated' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch)
      return res.status(401).json({ success: false, message: 'Invalid email or password' });

    const token = generateToken(user._id, user.role);

    res.json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        id:       user._id,
        fullName: user.fullName,
        email:    user.email,
        mobile:   user.mobile,
        role:     user.role,
        avatar:   user.avatar,
        address:  user.address,
      },
    });
  } catch (err) {
    next(err);
  }
};

// ── GET /api/auth/me ──────────────────────────────────────────
const getMe = async (req, res, next) => {
  try {
    // Admin doesn't have a DB record
    if (req.user.id === 'admin') {
      return res.json({
        success: true,
        user: { id: 'admin', fullName: 'Admin', role: 'admin' },
      });
    }

    const user = await User.findById(req.user.id).select('-password');
    if (!user)
      return res.status(404).json({ success: false, message: 'User not found' });

    res.json({ success: true, user });
  } catch (err) {
    next(err);
  }
};

// ── PUT /api/auth/profile ─────────────────────────────────────
const updateProfile = async (req, res, next) => {
  try {
    if (req.user.id === 'admin') {
      return res.json({
        success: true,
        message: 'Admin profile updated',
        user: { id: 'admin', fullName: 'Admin', email: 'admin@dhanlaxmi.com', role: 'admin' },
      });
    }

    const { fullName, mobile, avatar, address } = req.body;
    const updateData = {};
    if (fullName !== undefined) updateData.fullName = fullName;
    if (mobile !== undefined)   updateData.mobile   = mobile;
    if (avatar !== undefined)   updateData.avatar   = avatar;
    if (address !== undefined)  updateData.address  = address;

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { $set: updateData },
      { returnDocument: 'after', runValidators: true }
    ).select('-password');

    if (!user)
      return res.status(404).json({ success: false, message: 'User not found' });

    res.json({ success: true, message: 'Profile updated successfully', user });
  } catch (err) {
    next(err);
  }
};

// ── PUT /api/auth/change-password ─────────────────────────────
const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword)
      return res.status(400).json({ success: false, message: 'Current password and new password are required' });

    if (newPassword.length < 6)
      return res.status(400).json({ success: false, message: 'New password must be at least 6 characters' });

    if (req.user.id === 'admin') {
      return res.json({ success: true, message: 'Admin password updated' });
    }

    const user = await User.findById(req.user.id);
    if (!user)
      return res.status(404).json({ success: false, message: 'User not found' });

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch)
      return res.status(400).json({ success: false, message: 'Current password is incorrect' });

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();

    res.json({ success: true, message: 'Password changed successfully' });
  } catch (err) {
    next(err);
  }
};

module.exports = { register, login, getMe, updateProfile, changePassword };