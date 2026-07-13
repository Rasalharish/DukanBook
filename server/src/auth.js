const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'khata-dev-secret-change-in-prod';

/**
 * Mock OTP store (in-memory for dev; replace with Redis/SMS in prod)
 * { phone: { otp, expiresAt } }
 */
const otpStore = new Map();

/**
 * Generate and store a mock OTP.
 * In dev: always returns "1234".
 * In prod: integrate MSG91 / Twilio here.
 */
function generateOTP(phone) {
  const otp = process.env.NODE_ENV === 'production'
    ? String(Math.floor(100000 + Math.random() * 900000))
    : '1234';

  otpStore.set(phone, {
    otp,
    expiresAt: Date.now() + 5 * 60 * 1000, // 5-minute expiry
  });

  console.log(`[AUTH] OTP for ${phone}: ${otp}`);
  return otp;
}

/**
 * Verify OTP and return JWT if valid.
 */
function verifyOTP(phone, otp) {
  const entry = otpStore.get(phone);
  if (!entry) return { valid: false, reason: 'OTP not found' };
  if (Date.now() > entry.expiresAt) {
    otpStore.delete(phone);
    return { valid: false, reason: 'OTP expired' };
  }
  if (entry.otp !== otp) return { valid: false, reason: 'Incorrect OTP' };

  otpStore.delete(phone);
  return { valid: true };
}

function issueToken(userId, phone) {
  return jwt.sign({ userId, phone }, JWT_SECRET, { expiresIn: '30d' });
}

function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

/**
 * Express middleware: require valid JWT bearer token.
 */
function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }
  const payload = verifyToken(header.slice(7));
  if (!payload) return res.status(401).json({ error: 'Invalid or expired token' });
  req.user = payload;
  next();
}

module.exports = { generateOTP, verifyOTP, issueToken, verifyToken, requireAuth };
