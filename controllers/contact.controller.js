const Contact = require('../models/Contact');

// ── POST /api/contact ─────────────────────────────────────────
// Submit a contact form message
const submitContact = async (req, res, next) => {
  try {
    const { name, email, mobile, subject, message } = req.body;

    if (!name || !email || !message)
      return res.status(400).json({ success: false, message: 'Name, email and message are required' });

    const contact = await Contact.create({
      name,
      email,
      mobile:  mobile  || '',
      subject: subject || 'General Inquiry',
      message,
      // If logged in, link to user account
      user: (req.user?.id && req.user.id !== 'admin') ? req.user.id : null,
    });

    res.status(201).json({
      success: true,
      message: 'Your message has been received. We will get back to you shortly!',
      contactId: contact._id,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { submitContact };
