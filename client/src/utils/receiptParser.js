/**
 * receiptParser.js
 *
 * Parses raw OCR text from a receipt or invoice photograph into structured
 * line items. Uses heuristic patterns — no ML or network dependency.
 *
 * Returned items are suitable for bulk-adding to the ledger via AddEntrySheet.
 */

/**
 * @typedef {Object} ReceiptLineItem
 * @property {string} itemName  - Best-guess item name
 * @property {number} qty       - Quantity (defaults to 1 if not found)
 * @property {number} unitPrice - Price per unit
 * @property {number} total     - qty × unitPrice
 */

/**
 * @typedef {Object} ParsedReceipt
 * @property {ReceiptLineItem[]} items     - Extracted line items
 * @property {number|null}       grandTotal - Grand total if found
 * @property {string}            rawText    - Original OCR text
 * @property {string[]}          warnings   - Parser warnings
 */

// ─── Price pattern ────────────────────────────────────────────────────────────
// Matches: 45, 45.00, 1,200, Rs.45, ₹45, INR 45
const PRICE_PATTERN = /(?:Rs\.?|₹|INR)?\s*([0-9,]{1,8}(?:\.[0-9]{1,2})?)/;

// ─── Quantity pattern ─────────────────────────────────────────────────────────
// Matches: "2 x", "3×", "Qty: 5", "5 pcs", "2 kg", "0.5 L"
const QTY_PATTERN = /(\d+(?:\.\d+)?)\s*(?:x|×|pcs?|nos?|kg|g|gm|L|ltr|litre|unit|pc)?\s*(?:@|x|×)?/i;

// ─── Total / Grand total keywords ─────────────────────────────────────────────
const TOTAL_KEYWORDS = /\b(grand\s*total|net\s*total|total\s*amount|subtotal|total|amount\s*due|bill\s*amount)\b/i;

// ─── Lines to skip (headers, metadata) ───────────────────────────────────────
const SKIP_PATTERNS = [
  /^(GSTIN|GST No|Invoice|Bill No|Date|Time|Customer|Shop|Store|Tel|Phone|Thank|Visit|Address|Email)/i,
  /^[*=\-_]{3,}$/, // Separator lines
  /^\s*$/, // Empty
  /^(Sr\.|S\.No|Item|Description|Product|Particulars|Name)\s*(Qty|Quantity|Pcs|Amount|Price|Rate|Total)?/i,
];

/**
 * Parse a single text line into a ReceiptLineItem (or null if not a line item).
 * @param {string} line
 * @returns {ReceiptLineItem|null}
 */
function parseLine(line) {
  const cleaned = line.trim().replace(/\s+/g, ' ');

  // Skip empty and header/metadata lines
  if (SKIP_PATTERNS.some(p => p.test(cleaned))) return null;

  // Must have at least one number that looks like a price
  const priceMatches = [...cleaned.matchAll(new RegExp(PRICE_PATTERN.source, 'g'))];
  if (priceMatches.length === 0) return null;

  // Extract numbers from line
  const numbers = priceMatches
    .map(m => parseFloat(m[1].replace(/,/g, '')))
    .filter(n => !isNaN(n) && n > 0);

  if (numbers.length === 0) return null;

  // Determine quantity and unit price:
  // - If we find 2+ numbers, last is likely total, second-to-last is unit price
  // - If we find qty keyword, use that
  let qty = 1;
  let unitPrice = numbers[numbers.length - 1];
  let total = unitPrice;

  const qtyMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*(?:x|×)\s*(?:Rs\.?|₹)?\s*(\d+(?:\.\d+)?)/i);
  if (qtyMatch) {
    qty = parseFloat(qtyMatch[1]);
    unitPrice = parseFloat(qtyMatch[2]);
    total = qty * unitPrice;
  } else if (numbers.length >= 2) {
    // Heuristic: if two numbers and second ≈ first × some qty, it's "qty × price = total"
    const candidate = numbers[numbers.length - 2];
    const last = numbers[numbers.length - 1];
    if (candidate > 0 && Math.abs((last / candidate) - Math.round(last / candidate)) < 0.01) {
      qty = Math.round(last / candidate);
      unitPrice = candidate;
      total = last;
    } else {
      total = last;
      unitPrice = candidate;
      qty = total / unitPrice;
    }
  }

  // Extract item name: everything before the first number
  const firstNumIndex = cleaned.search(/\d/);
  let itemName = firstNumIndex > 0
    ? cleaned.substring(0, firstNumIndex).trim().replace(/[^\w\s]/g, '').trim()
    : 'Item';

  // Cleanup item name
  itemName = itemName.replace(/\s+/g, ' ').trim();
  if (itemName.length < 2) itemName = 'Item';

  return {
    itemName,
    qty: Math.max(1, Math.round(qty * 100) / 100),
    unitPrice: Math.round(unitPrice * 100) / 100,
    total: Math.round(total * 100) / 100,
  };
}

/**
 * Find grand total line in the receipt text.
 * @param {string[]} lines
 * @returns {number|null}
 */
function findGrandTotal(lines) {
  for (const line of lines) {
    if (TOTAL_KEYWORDS.test(line)) {
      const match = line.match(/([0-9,]+(?:\.[0-9]{1,2})?)\s*$/);
      if (match) {
        const val = parseFloat(match[1].replace(/,/g, ''));
        if (!isNaN(val) && val > 0) return val;
      }
    }
  }
  return null;
}

/**
 * Main export: parse OCR text from a receipt into structured items.
 * @param {string} ocrText - Raw text from Tesseract OCR
 * @returns {ParsedReceipt}
 */
export function parseReceipt(ocrText) {
  const warnings = [];

  if (!ocrText || ocrText.trim().length < 10) {
    return { items: [], grandTotal: null, rawText: ocrText || '', warnings: ['OCR text too short or empty'] };
  }

  const lines = ocrText.split('\n');
  const items = [];

  for (const line of lines) {
    const item = parseLine(line);
    if (item) {
      items.push(item);
    }
  }

  // Deduplicate identical items (OCR sometimes produces duplicates)
  const seen = new Set();
  const unique = items.filter(item => {
    const key = `${item.itemName}|${item.total}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const grandTotal = findGrandTotal(lines);

  if (unique.length === 0) {
    warnings.push('No line items found. The receipt may be unclear or in an unsupported format.');
  }

  // Sanity check: sum of items vs grand total
  if (grandTotal && unique.length > 0) {
    const sumItems = unique.reduce((acc, i) => acc + i.total, 0);
    const diff = Math.abs(sumItems - grandTotal);
    if (diff > 1) {
      warnings.push(`Sum of items (₹${sumItems.toFixed(2)}) differs from grand total (₹${grandTotal.toFixed(2)}). Please review.`);
    }
  }

  return {
    items: unique,
    grandTotal,
    rawText: ocrText,
    warnings,
  };
}
