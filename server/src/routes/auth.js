const express = require('express');
const https   = require('https');
const { v4: uuidv4 } = require('uuid');
const crypto  = require('crypto');
const db = require('../db');
const { generateOTP, verifyOTP, issueToken, isOtpRateLimited } = require('../auth');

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

  // Rate limit: max 3 OTP requests per phone per 10 minutes
  if (isOtpRateLimited(phone)) {
    return res.status(429).json({ error: 'Too many OTP requests. Please wait 10 minutes before trying again.' });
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
    
    db.transaction(() => {
      db.prepare('INSERT INTO users (id, phone, ingest_token) VALUES (?, ?, ?)').run(id, phone, ingestToken);
      
      // Auto-bootstrap org, store, staff
      const orgId = uuidv4();
      const storeId = uuidv4();
      const staffId = uuidv4();
      db.prepare(`INSERT INTO organizations (id, name, owner_id) VALUES (?, ?, ?)`).run(orgId, 'My Organization', id);
      db.prepare(`INSERT INTO stores (id, org_id, name, phone) VALUES (?, ?, ?, ?)`).run(storeId, orgId, 'Main Store', phone);
      db.prepare(`INSERT INTO staff (id, store_id, user_id, name, phone, role) VALUES (?, ?, ?, ?, ?, ?)`).run(staffId, storeId, id, 'Owner', phone, 'owner');
    })();
    
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  } else if (!user.ingest_token) {
    // Backfill token for existing users
    const ingestToken = crypto.randomBytes(20).toString('hex');
    db.prepare('UPDATE users SET ingest_token = ? WHERE id = ?').run(ingestToken, user.id);
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  }

  // Find primary staff record
  const staff = db.prepare('SELECT * FROM staff WHERE user_id = ? AND is_active = 1 ORDER BY role = "owner" DESC LIMIT 1').get(user.id);
  if (!staff) {
    return res.status(403).json({ error: 'User has no active staff roles' });
  }

  const store = db.prepare('SELECT org_id FROM stores WHERE id = ?').get(staff.store_id);

  const payload = {
    userId: user.id,
    phone: user.phone,
    staffId: staff.id,
    storeId: staff.store_id,
    orgId: store.org_id,
    role: staff.role
  };

  const token = issueToken(payload);
  
  db.prepare('UPDATE staff SET last_login = ? WHERE id = ?').run(new Date().toISOString(), staff.id);

  res.json({
    token,
    user: {
      id:           user.id,
      phone:        user.phone,
      shop_name:    user.shop_name,
      ingest_token: user.ingest_token,
      staff_id:     staff.id,
      store_id:     staff.store_id,
      role:         staff.role,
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

// POST /api/auth/switch-store
router.post('/switch-store', requireAuth, (req, res) => {
  const { storeId } = req.body;
  
  // Verify the user is a staff member of this store and active
  const staff = db.prepare('SELECT * FROM staff WHERE user_id = ? AND store_id = ? AND is_active = 1').get(req.user.userId, storeId);
  if (!staff) {
    return res.status(403).json({ error: 'Access denied to this store' });
  }

  const store = db.prepare('SELECT org_id FROM stores WHERE id = ?').get(storeId);
  
  const payload = {
    userId: req.user.userId,
    phone: req.user.phone,
    staffId: staff.id,
    storeId: staff.store_id,
    orgId: store.org_id,
    role: staff.role
  };

  const token = issueToken(payload);
  
  // Update last login
  db.prepare('UPDATE staff SET last_login = ? WHERE id = ?').run(new Date().toISOString(), staff.id);

  // Fetch full user record to return (for frontend state)
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.userId);

  res.json({
    token,
    user: {
      id:           user.id,
      phone:        user.phone,
      shop_name:    user.shop_name,
      ingest_token: user.ingest_token,
      staff_id:     staff.id,
      store_id:     staff.store_id,
      role:         staff.role,
    },
  });
});

module.exports = router;
