const express = require('express');
const https   = require('https');
const { v4: uuidv4 } = require('uuid');
const crypto  = require('crypto');
const db = require('../db');
const { generateOTP, verifyOTP, issueToken } = require('../auth');

const router = express.Router();

// ─── Fast2SMS OTP sender ───────────────────────────────────────
/**
 * Sends an OTP SMS via Fast2SMS Dev API.
 * Falls back silently to dev mode (log only) if API key is not configured.
 */
async function sendSmsOtp(phone, otp) {
  const apiKey = process.env.FAST2SMS_API_KEY;
  if (!apiKey) {
    // No API key — log to console, no SMS sent
    console.log(`[DEV] OTP for ${phone}: ${otp}`);
    return;
  }

  // Strip +91 prefix, keep 10 digits
  const digits = phone.replace(/\D/g, '').slice(-10);
  const message = `Your Bookyzy OTP is ${otp}. Valid for 10 minutes. Do not share.`;

  return new Promise((resolve, reject) => {
    const params = new URLSearchParams({
      authorization: apiKey,
      message,
      language: 'english',
      route: 'q',  // Quick SMS (transactional)
      numbers: digits,
    });

    const options = {
      hostname: 'www.fast2sms.com',
      path: `/dev/bulkV2?${params.toString()}`,
      method: 'GET',
      headers: { 'Cache-Control': 'no-cache' },
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.return === true) {
            console.log(`[SMS] OTP sent to ${digits} via Fast2SMS`);
            resolve(json);
          } else {
            console.error('[SMS] Fast2SMS error:', json.message);
            reject(new Error(json.message?.join?.(' ') || 'SMS send failed'));
          }
        } catch (e) {
          reject(e);
        }
      });
    });

    req.on('error', reject);
    req.end();
  });
}

// POST /api/auth/request-otp
router.post('/request-otp', async (req, res) => {
  const { phone } = req.body;
  if (!phone || !/^\+?[0-9]{10,13}$/.test(phone.replace(/\s/g, ''))) {
    return res.status(400).json({ error: 'Invalid phone number' });
  }

  const otp = generateOTP(phone);

  try {
    await sendSmsOtp(phone, otp);
  } catch (err) {
    console.error('[SMS] Failed to send OTP:', err.message);
    // Don't block the request on SMS failure in dev
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({ error: 'Could not send SMS. Please try again.' });
    }
  }

  res.json({
    message: 'OTP sent',
    // Only expose dev_otp in non-production for testing convenience
    ...(process.env.NODE_ENV !== 'production' && { dev_otp: otp }),
  });
});

// POST /api/auth/verify-otp
router.post('/verify-otp', (req, res) => {
  const { phone, otp } = req.body;
  if (!phone || !otp) {
    return res.status(400).json({ error: 'Phone and OTP required' });
  }

  const result = verifyOTP(phone, otp);
  if (!result.valid) {
    return res.status(401).json({ error: result.reason });
  }

  // Find or create user
  let user = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone);
  if (!user) {
    const id           = uuidv4();
    const ingestToken  = crypto.randomBytes(20).toString('hex');
    db.prepare('INSERT INTO users (id, phone, ingest_token) VALUES (?, ?, ?)').run(id, phone, ingestToken);
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  } else if (!user.ingest_token) {
    // Backfill token for existing users on first login
    const ingestToken = crypto.randomBytes(20).toString('hex');
    db.prepare('UPDATE users SET ingest_token = ? WHERE id = ?').run(ingestToken, user.id);
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  }

  const token = issueToken(user.id, user.phone);
  res.json({
    token,
    user: {
      id:           user.id,
      phone:        user.phone,
      shop_name:    user.shop_name,
      ingest_token: user.ingest_token,
    },
  });
});

// POST /api/auth/update-shop
const { requireAuth } = require('../auth');
router.post('/update-shop', requireAuth, (req, res) => {
  const { shop_name } = req.body;
  db.prepare('UPDATE users SET shop_name = ? WHERE id = ?').run(shop_name, req.user.userId);
  res.json({ success: true });
});

// PUT /api/auth/profile
router.put('/profile', requireAuth, (req, res) => {
  const { wa_phone, wa_enabled } = req.body;
  db.prepare('UPDATE users SET wa_phone = ?, wa_enabled = ? WHERE id = ?').run(wa_phone, wa_enabled, req.user.userId);
  res.json({ success: true });
});

module.exports = router;
