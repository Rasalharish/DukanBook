/**
 * smsIngest.js — Server-side SMS Webhook Forwarder endpoint
 *
 * POST /api/sms-ingest?token=<ingest_token>
 * Body: { "sms": "Dear UPI user, Rs.500 credited..." }
 *
 * No JWT needed — authenticated via per-user ingest_token.
 * Parses the SMS, creates a transaction + sync_queue entry.
 */

const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');

const router = express.Router();

// ─── Inline UPI parser (mirrors client-side upiParser.js) ─────
const AMOUNT_PATTERNS = [
  /(?:Rs\.?|INR|₹)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i,
  /([0-9,]+(?:\.[0-9]{1,2})?)\s*(?:Rs\.?|INR|₹)/i,
];
const CREDIT_KEYWORDS = /\b(credited|received|credit|transferred to your|added to|deposited)\b/i;
const DEBIT_KEYWORDS  = /\b(debited|sent|debit|paid|transferred from|withdrawn)\b/i;
const UPI_REF_PATTERNS = [
  /(?:UPI\s*Ref(?:erence)?(?:\s*No\.?)?:?\s*)([0-9]{6,20})/i,
  /(?:Ref\s*No\.?:?\s*)([0-9]{6,20})/i,
  /(?:Transaction\s*ID:?\s*)([A-Z0-9]{6,20})/i,
];
const VPA_PATTERNS = [
  /(?:to|from)\s+VPA\s+([a-zA-Z0-9._-]+@[a-zA-Z0-9]+)/i,
  /(?:to|from)\s+([a-zA-Z0-9._-]+@[a-zA-Z0-9]+)/i,
  /(?:to|from)\s+([A-Z][A-Za-z\s]{2,30})(?:\s+UPI|\s+Ref|\s+on|$)/,
];
const DATE_PATTERNS = [
  /(\d{2}[-/]\d{2}[-/]\d{2,4})/,
  /(\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{2,4})/i,
];

function extractAmount(sms) {
  for (const p of AMOUNT_PATTERNS) {
    const m = sms.match(p);
    if (m) { const n = parseFloat(m[1].replace(/,/g, '')); if (n > 0) return n; }
  }
  return null;
}
function extractDirection(sms) {
  if (CREDIT_KEYWORDS.test(sms)) return 'credit';
  if (DEBIT_KEYWORDS.test(sms))  return 'debit';
  return null;
}
function extractUpiRef(sms) {
  for (const p of UPI_REF_PATTERNS) { const m = sms.match(p); if (m) return m[1]; }
  return '';
}
function extractMerchant(sms) {
  for (const p of VPA_PATTERNS) { const m = sms.match(p); if (m) return m[1].trim(); }
  return '';
}
function extractDate(sms) {
  for (const p of DATE_PATTERNS) {
    const m = sms.match(p);
    if (m) { const d = new Date(m[1]); if (!isNaN(d.getTime())) return d.toISOString().split('T')[0]; }
  }
  return new Date().toISOString().split('T')[0];
}
function looksLikeUpiSms(sms) {
  const hasAmount = AMOUNT_PATTERNS.some(p => p.test(sms));
  const hasUpiKw  = /\b(UPI|BHIM|GPay|PhonePe|Paytm|VPA|@upi|debited|credited)\b/i.test(sms);
  return hasAmount && hasUpiKw;
}
function parseUpiSms(sms) {
  if (!sms || !looksLikeUpiSms(sms)) return null;
  const amount    = extractAmount(sms);
  if (!amount) return null;
  return {
    amount,
    direction:    extractDirection(sms) || 'credit',
    merchantName: extractMerchant(sms),
    upiRef:       extractUpiRef(sms),
    date:         extractDate(sms),
  };
}

// ─── POST /api/sms-ingest?token=<ingest_token> ────────────────
router.post('/', (req, res) => {
  const token = req.query.token;
  const sms   = req.body?.sms || req.body?.message || req.body?.text || '';

  if (!token) return res.status(400).json({ error: 'Missing token query param' });
  if (!sms)   return res.status(400).json({ error: 'Missing sms field in body' });

  // Look up user by ingest_token
  const user = db.prepare('SELECT * FROM users WHERE ingest_token = ?').get(token);
  if (!user)  return res.status(401).json({ error: 'Invalid token' });

  // Parse the SMS
  const parsed = parseUpiSms(sms);
  if (!parsed) {
    console.log(`[SMS Ingest] Skipped non-UPI SMS for user ${user.id}: "${sms.slice(0, 60)}"`);
    return res.json({ status: 'skipped', reason: 'Not a recognized UPI SMS' });
  }

  // Build transaction
  const txnId     = uuidv4();
  const payId     = uuidv4();
  const txnType   = parsed.direction === 'credit' ? 'sale' : 'purchase';
  const itemName  = parsed.merchantName
    ? `UPI — ${parsed.merchantName}`
    : 'UPI Payment';
  const notes     = parsed.upiRef ? `Auto-ingested. UPI Ref: ${parsed.upiRef}` : 'Auto-ingested via SMS forwarder';

  // Check for duplicate by UPI ref — use anchored pattern to prevent substring false-positives
  if (parsed.upiRef) {
    const existing = db.prepare(
      `SELECT id FROM transactions WHERE notes LIKE ? LIMIT 1`
    ).get(`%UPI Ref: ${parsed.upiRef}%`);
    if (existing) {
      return res.json({ status: 'duplicate', reason: `UPI Ref ${parsed.upiRef} already recorded` });
    }
  }

  // Insert transaction + payment atomically
  const insertBoth = db.transaction(() => {
    db.prepare(`
      INSERT INTO transactions (id, item_name, quantity, unit_price, total, date, type, notes)
      VALUES (?, ?, 1, ?, ?, ?, ?, ?)
    `).run(txnId, itemName, parsed.amount, parsed.amount, parsed.date, txnType, notes);

    db.prepare(`
      INSERT INTO payments (id, transaction_id, mode, status, amount)
      VALUES (?, ?, 'upi', 'paid', ?)
    `).run(payId, txnId, parsed.amount);

    // Add to sync_queue so client picks it up on next sync
    db.prepare(`
      INSERT INTO sync_queue (table_name, record_id, operation, payload)
      VALUES (?, ?, 'create', ?)
    `).run('transactions', txnId, JSON.stringify({
      id: txnId, item_name: itemName, quantity: 1,
      unit_price: parsed.amount, total: parsed.amount,
      date: parsed.date, type: txnType, notes,
    }));
  });

  insertBoth();

  console.log(`[SMS Ingest] ✅ Saved ${txnType} ₹${parsed.amount} for user ${user.phone}`);

  res.json({
    status:  'saved',
    entry: {
      id:        txnId,
      type:      txnType,
      amount:    parsed.amount,
      merchant:  parsed.merchantName,
      upiRef:    parsed.upiRef,
      date:      parsed.date,
    },
  });
});

module.exports = router;
