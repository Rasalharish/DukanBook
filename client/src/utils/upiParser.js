/**
 * upiParser.js
 *
 * Client-side regex parser for Indian UPI transaction SMS messages.
 * No network dependency — runs entirely in the browser.
 *
 * Returns a ParsedUPI object or null if the SMS doesn't look like a UPI message.
 */

/**
 * @typedef {Object} ParsedUPI
 * @property {number}  amount        - Transaction amount in INR
 * @property {'credit'|'debit'} direction - Whether money came in or went out
 * @property {string}  merchantName  - VPA or merchant name extracted
 * @property {string}  upiRef        - UPI reference number (if found)
 * @property {string}  date          - ISO date string (today if not found)
 * @property {string}  rawSms        - Original SMS for audit
 */

// ─── Amount patterns ──────────────────────────────────────────────────────────
const AMOUNT_PATTERNS = [
  /(?:Rs\.?|INR|₹)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i,
  /([0-9,]+(?:\.[0-9]{1,2})?)\s*(?:Rs\.?|INR|₹)/i,
];

// ─── Direction patterns ───────────────────────────────────────────────────────
const CREDIT_KEYWORDS = /\b(credited|received|credit|transferred to your|added to|deposited)\b/i;
const DEBIT_KEYWORDS  = /\b(debited|sent|debit|paid|transferred from|withdrawn)\b/i;

// ─── UPI reference patterns ───────────────────────────────────────────────────
const UPI_REF_PATTERNS = [
  /(?:UPI\s*Ref(?:erence)?(?:\s*No\.?)?:?\s*)([0-9]{6,20})/i,
  /(?:Ref\s*No\.?:?\s*)([0-9]{6,20})/i,
  /(?:Transaction\s*ID:?\s*)([A-Z0-9]{6,20})/i,
  /(?:Txn\s*ID:?\s*)([A-Z0-9]{6,20})/i,
];

// ─── VPA / Merchant name patterns ─────────────────────────────────────────────
const VPA_PATTERNS = [
  /(?:to|from)\s+VPA\s+([a-zA-Z0-9._-]+@[a-zA-Z0-9]+)/i,
  /(?:to|from)\s+([a-zA-Z0-9._-]+@[a-zA-Z0-9]+)/i,
  /VPA\s+([a-zA-Z0-9._-]+@[a-zA-Z0-9]+)/i,
  /(?:to|from)\s+([A-Z][A-Za-z\s]{2,30})(?:\s+UPI|\s+Ref|\s+on|$)/,
];

// ─── Date patterns ────────────────────────────────────────────────────────────
const DATE_PATTERNS = [
  /(\d{2}[-/]\d{2}[-/]\d{2,4})/,
  /(\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{2,4})/i,
];

function extractAmount(sms) {
  for (const pattern of AMOUNT_PATTERNS) {
    const match = sms.match(pattern);
    if (match) {
      const raw = match[1].replace(/,/g, '');
      const num = parseFloat(raw);
      if (!isNaN(num) && num > 0) return num;
    }
  }
  return null;
}

function extractDirection(sms) {
  if (CREDIT_KEYWORDS.test(sms)) return 'credit';
  if (DEBIT_KEYWORDS.test(sms))  return 'debit';
  return null;
}

function extractUpiRef(sms) {
  for (const pattern of UPI_REF_PATTERNS) {
    const match = sms.match(pattern);
    if (match) return match[1];
  }
  return '';
}

function extractMerchant(sms) {
  for (const pattern of VPA_PATTERNS) {
    const match = sms.match(pattern);
    if (match) return match[1].trim();
  }
  return '';
}

function extractDate(sms) {
  for (const pattern of DATE_PATTERNS) {
    const match = sms.match(pattern);
    if (match) {
      // Try to parse, fall back to today
      const parsed = new Date(match[1]);
      if (!isNaN(parsed.getTime())) {
        return parsed.toISOString().split('T')[0];
      }
    }
  }
  return new Date().toISOString().split('T')[0];
}

/**
 * Check if a string looks like a UPI SMS at all.
 * Requires at least: a monetary amount AND a UPI keyword.
 */
function looksLikeUpiSms(sms) {
  const hasAmount = AMOUNT_PATTERNS.some(p => p.test(sms));
  const hasUpiKeyword = /\b(UPI|BHIM|GPay|PhonePe|Paytm|VPA|@upi|debited|credited)\b/i.test(sms);
  return hasAmount && hasUpiKeyword;
}

/**
 * Main export: parse a UPI SMS string.
 * @param {string} sms - Raw SMS text
 * @returns {ParsedUPI|null}
 */
export function parseUpiSms(sms) {
  if (!sms || typeof sms !== 'string') return null;

  const text = sms.trim();
  if (!looksLikeUpiSms(text)) return null;

  const amount    = extractAmount(text);
  const direction = extractDirection(text);
  const upiRef    = extractUpiRef(text);
  const merchant  = extractMerchant(text);
  const date      = extractDate(text);

  if (!amount) return null; // Amount is mandatory

  return {
    amount,
    direction: direction || 'credit', // Default credit if ambiguous
    merchantName: merchant,
    upiRef,
    date,
    rawSms: text,
  };
}

/**
 * Format a parsed UPI result into a human-readable summary line.
 * @param {ParsedUPI} parsed
 * @returns {string}
 */
export function formatUpiSummary(parsed) {
  if (!parsed) return '';
  const dir = parsed.direction === 'credit' ? 'Received' : 'Paid';
  const who = parsed.merchantName ? ` ${parsed.direction === 'credit' ? 'from' : 'to'} ${parsed.merchantName}` : '';
  return `${dir} ₹${parsed.amount.toLocaleString('en-IN')}${who} via UPI`;
}
