const jwt = require('jsonwebtoken');

// ─── Startup guard: require JWT_SECRET in production ─────────────────────────
if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  console.error('FATAL: JWT_SECRET environment variable must be set in production.');
  process.exit(1);
}

const JWT_SECRET = process.env.JWT_SECRET || 'khata-dev-secret-change-in-prod';

/**
 * Mock OTP store (in-memory for dev; replace with Redis/SMS in prod)
 * { phone: { otp, expiresAt } }
 */
const otpStore = new Map();

/**
 * OTP rate limiter — max 3 attempts per phone per 10 minutes.
 * { phone: { count, windowStart } }
 */
const otpRateLimiter = new Map();
const OTP_MAX_ATTEMPTS = 3;
const OTP_WINDOW_MS    = 10 * 60 * 1000; // 10 minutes

/**
 * Returns true if the phone number is rate-limited (too many OTP requests).
 * Increments the counter as a side effect.
 */
function isOtpRateLimited(phone) {
  const now = Date.now();
  const entry = otpRateLimiter.get(phone);

  if (!entry || now - entry.windowStart > OTP_WINDOW_MS) {
    // New window
    otpRateLimiter.set(phone, { count: 1, windowStart: now });
    return false;
  }

  entry.count += 1;
  if (entry.count > OTP_MAX_ATTEMPTS) return true;
  return false;
}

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

  // Only log OTP to console in non-production environments
  if (process.env.NODE_ENV !== 'production') {
    console.log(`[AUTH] OTP for ${phone}: ${otp}`);
  }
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

function issueToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '30d' });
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

module.exports = { generateOTP, verifyOTP, issueToken, verifyToken, requireAuth, isOtpRateLimited };

