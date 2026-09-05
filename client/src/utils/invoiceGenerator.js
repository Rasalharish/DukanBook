/**
 * invoiceGenerator.js
 * Generates a self-contained HTML invoice as a string.
 * No external dependencies — rendered in an iframe, printed via window.print().
 *
 * Phase 8 — Invoice Generator
 */

const INVOICE_SEQ_KEY = 'dukanbook_invoice_seq';

/**
 * Get next invoice number and increment counter.
 * Format: INV-YYMMDD-NNN
 */
export function nextInvoiceNumber() {
  const today = new Date();
  const yy = String(today.getFullYear()).slice(2);
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  const prefix = `INV-${yy}${mm}${dd}`;

  const stored = JSON.parse(localStorage.getItem(INVOICE_SEQ_KEY) || '{}');
  const todayKey = `${yy}${mm}${dd}`;
  const seq = (stored[todayKey] || 0) + 1;

  localStorage.setItem(INVOICE_SEQ_KEY, JSON.stringify({ ...stored, [todayKey]: seq }));

  return `${prefix}-${String(seq).padStart(3, '0')}`;
}

/**
 * Peek at the next invoice number without incrementing.
 */
export function peekInvoiceNumber() {
  const today = new Date();
  const yy = String(today.getFullYear()).slice(2);
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  const prefix = `INV-${yy}${mm}${dd}`;

  const stored = JSON.parse(localStorage.getItem(INVOICE_SEQ_KEY) || '{}');
  const todayKey = `${yy}${mm}${dd}`;
  const seq = (stored[todayKey] || 0) + 1;

  return `${prefix}-${String(seq).padStart(3, '0')}`;
}

/**
 * Format a number as Indian rupee string.
 */
function fmtRupee(n) {
  return '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Format a date string as DD/MM/YYYY.
 */
function fmtDate(dateStr) {
  if (!dateStr) return new Date().toLocaleDateString('en-IN');
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/**
 * Calculate GST breakdown.
 * @param {number} subtotal - Pre-GST total
 * @param {number} gstRate  - GST rate as percentage (e.g. 18)
 * @returns {{ cgst, sgst, total }}
 */
export function calcGst(subtotal, gstRate) {
  const gstAmount = parseFloat(((subtotal * gstRate) / 100).toFixed(2));
  const half = parseFloat((gstAmount / 2).toFixed(2));
  return {
    cgst:  half,
    sgst:  gstAmount - half,
    total: parseFloat((subtotal + gstAmount).toFixed(2)),
  };
}

/**
 * Generate a complete HTML invoice as a string.
 *
 * @param {Object} opts
 * @param {string}   opts.invoiceNumber   - e.g. 'INV-260905-001'
 * @param {string}   opts.invoiceDate     - 'YYYY-MM-DD'
 * @param {Object}   opts.shop            - { name, phone, address, gstin }
 * @param {Object}   opts.party           - { name, contact_info } | null
 * @param {Object[]} opts.items           - [{ item_name, quantity, unit_price, total }]
 * @param {string}   opts.paymentMode     - 'cash' | 'upi' | 'card'
 * @param {string}   opts.paymentStatus   - 'paid' | 'pending'
 * @param {boolean}  opts.gstEnabled      - Whether to show GST breakdown
 * @param {number}   opts.gstRate         - GST % (e.g. 18)
 * @param {string}   opts.notes           - Optional notes
 * @returns {string} Full HTML document string
 */
export function generateInvoiceHtml({
  invoiceNumber,
  invoiceDate,
  shop,
  party,
  items,
  paymentMode = 'cash',
  paymentStatus = 'paid',
  gstEnabled = false,
  gstRate = 18,
  notes = '',
}) {
  const subtotal = items.reduce((s, i) => s + parseFloat(i.total || (i.quantity * i.unit_price) || 0), 0);
  const gst = gstEnabled ? calcGst(subtotal, gstRate) : null;
  const grandTotal = gst ? gst.total : subtotal;

  const modeLabel = { cash: '💵 Cash', upi: '📱 UPI', card: '💳 Card' }[paymentMode] || paymentMode;
  const statusLabel = paymentStatus === 'paid' ? '✅ Paid' : '⏳ Pending';
  const statusColor = paymentStatus === 'paid' ? '#16a34a' : '#ea580c';

  const itemRows = items.map((item, i) => `
    <tr class="${i % 2 === 1 ? 'alt' : ''}">
      <td>${i + 1}</td>
      <td>${escapeHtml(item.item_name || '')}</td>
      <td class="num">${Number(item.quantity || 0).toLocaleString('en-IN')}</td>
      <td class="num">${fmtRupee(item.unit_price)}</td>
      <td class="num bold">${fmtRupee(item.total ?? (item.quantity * item.unit_price))}</td>
    </tr>
  `).join('');

  const gstRows = gstEnabled ? `
    <tr class="summary-row">
      <td colspan="4" class="label">Subtotal</td>
      <td class="num">${fmtRupee(subtotal)}</td>
    </tr>
    <tr class="summary-row">
      <td colspan="4" class="label">CGST (${gstRate / 2}%)</td>
      <td class="num">${fmtRupee(gst.cgst)}</td>
    </tr>
    <tr class="summary-row">
      <td colspan="4" class="label">SGST (${gstRate / 2}%)</td>
      <td class="num">${fmtRupee(gst.sgst)}</td>
    </tr>
  ` : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Invoice ${invoiceNumber}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&display=swap');

    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      font-family: 'Outfit', 'Arial', sans-serif;
      font-size: 14px;
      color: #1e1b4b;
      background: #fff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .invoice-wrap {
      max-width: 800px;
      margin: 0 auto;
      padding: 40px;
      background: #fff;
    }

    /* ── Header ── */
    .invoice-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 36px;
      padding-bottom: 24px;
      border-bottom: 3px solid #3730a3;
    }

    .shop-block .shop-name {
      font-size: 24px;
      font-weight: 800;
      color: #3730a3;
      letter-spacing: -0.5px;
    }

    .shop-block .shop-meta {
      font-size: 12px;
      color: #6b7280;
      margin-top: 4px;
      line-height: 1.8;
    }

    .invoice-meta {
      text-align: right;
    }

    .invoice-meta .invoice-title {
      font-size: 28px;
      font-weight: 800;
      color: #3730a3;
      letter-spacing: -1px;
    }

    .invoice-meta .inv-num {
      font-size: 13px;
      color: #6b7280;
      margin-top: 4px;
    }

    .invoice-meta .inv-date {
      font-size: 13px;
      color: #374151;
      font-weight: 600;
      margin-top: 2px;
    }

    /* ── Bill To / Status Grid ── */
    .invoice-info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
      margin-bottom: 32px;
    }

    .info-box {
      background: #f8f7ff;
      border-radius: 10px;
      padding: 16px 20px;
      border: 1px solid #e0e7ff;
    }

    .info-box .box-label {
      font-size: 10px;
      font-weight: 700;
      color: #6366f1;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      margin-bottom: 8px;
    }

    .info-box .box-value {
      font-size: 15px;
      font-weight: 700;
      color: #1e1b4b;
    }

    .info-box .box-sub {
      font-size: 12px;
      color: #6b7280;
      margin-top: 2px;
    }

    .status-paid   { color: #16a34a; font-weight: 700; }
    .status-pending { color: #ea580c; font-weight: 700; }

    /* ── Items Table ── */
    .items-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 8px;
    }

    .items-table thead th {
      background: #3730a3;
      color: #fff;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      padding: 10px 12px;
      text-align: left;
    }

    .items-table thead th.num { text-align: right; }

    .items-table tbody td {
      padding: 10px 12px;
      font-size: 13px;
      color: #374151;
      border-bottom: 1px solid #e5e7eb;
    }

    .items-table tbody tr.alt td {
      background: #fafafa;
    }

    .items-table tbody td.num { text-align: right; }
    .items-table tbody td.bold { font-weight: 700; color: #1e1b4b; }

    /* ── Totals ── */
    .totals-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 0;
    }

    .totals-table .summary-row td {
      padding: 6px 12px;
      font-size: 13px;
      color: #6b7280;
      border-bottom: 1px solid #f3f4f6;
    }

    .totals-table .summary-row td.label { text-align: right; }
    .totals-table .summary-row td.num   { text-align: right; width: 120px; }

    .grand-total-row td {
      background: #3730a3;
      color: #fff !important;
      font-size: 16px;
      font-weight: 800;
      padding: 14px 12px;
    }

    .grand-total-row td.label { text-align: right; }
    .grand-total-row td.num   { text-align: right; width: 120px; }

    /* ── Payment Mode ── */
    .payment-mode-row {
      margin: 20px 0;
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .payment-mode-badge {
      background: #ede9fe;
      color: #5b21b6;
      padding: 6px 14px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 700;
    }

    .payment-status-badge {
      padding: 6px 14px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 700;
    }

    /* ── Notes ── */
    .notes-section {
      margin-top: 20px;
      background: #fffbeb;
      border-radius: 10px;
      padding: 14px 18px;
      border: 1px solid #fde68a;
      font-size: 13px;
      color: #92400e;
    }

    .notes-section .notes-label {
      font-weight: 700;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #b45309;
      margin-bottom: 4px;
    }

    /* ── Footer ── */
    .invoice-footer {
      margin-top: 40px;
      padding-top: 20px;
      border-top: 1px solid #e5e7eb;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
    }

    .footer-thanks {
      font-size: 14px;
      font-weight: 600;
      color: #3730a3;
    }

    .footer-sub {
      font-size: 11px;
      color: #9ca3af;
      margin-top: 2px;
    }

    .footer-brand {
      font-size: 10px;
      color: #d1d5db;
      text-align: right;
    }

    /* ── GSTIN badge ── */
    .gstin-badge {
      display: inline-block;
      background: #ecfdf5;
      color: #065f46;
      border: 1px solid #a7f3d0;
      border-radius: 6px;
      padding: 2px 8px;
      font-size: 11px;
      font-weight: 700;
      margin-top: 4px;
    }

    /* ── Print Styles ── */
    @media print {
      body { margin: 0; }
      .invoice-wrap { padding: 20px; }
      @page { margin: 10mm; size: A4; }
    }
  </style>
</head>
<body>
<div class="invoice-wrap">

  <!-- Header -->
  <div class="invoice-header">
    <div class="shop-block">
      <div class="shop-name">${escapeHtml(shop.name || 'My Shop')}</div>
      <div class="shop-meta">
        ${shop.phone ? `📞 ${escapeHtml(shop.phone)}<br/>` : ''}
        ${shop.address ? `${escapeHtml(shop.address)}<br/>` : ''}
        ${shop.gstin ? `<span class="gstin-badge">GSTIN: ${escapeHtml(shop.gstin)}</span>` : ''}
      </div>
    </div>
    <div class="invoice-meta">
      <div class="invoice-title">INVOICE</div>
      <div class="inv-num">${escapeHtml(invoiceNumber)}</div>
      <div class="inv-date">Date: ${fmtDate(invoiceDate)}</div>
    </div>
  </div>

  <!-- Bill To + Status -->
  <div class="invoice-info-grid">
    <div class="info-box">
      <div class="box-label">Bill To</div>
      <div class="box-value">${escapeHtml(party?.name || 'Walk-in Customer')}</div>
      ${party?.contact_info ? `<div class="box-sub">${escapeHtml(party.contact_info)}</div>` : ''}
    </div>
    <div class="info-box">
      <div class="box-label">Payment</div>
      <div class="box-value" style="color:${statusColor}">${statusLabel}</div>
      <div class="box-sub">${modeLabel}</div>
    </div>
  </div>

  <!-- Items Table -->
  <table class="items-table">
    <thead>
      <tr>
        <th style="width:40px">#</th>
        <th>Item / Description</th>
        <th class="num" style="width:80px">Qty</th>
        <th class="num" style="width:110px">Unit Price</th>
        <th class="num" style="width:120px">Amount</th>
      </tr>
    </thead>
    <tbody>
      ${itemRows}
    </tbody>
  </table>

  <!-- Totals -->
  <table class="totals-table">
    <tbody>
      ${gstRows}
      <tr class="grand-total-row">
        <td colspan="4" class="label">Grand Total</td>
        <td class="num">${fmtRupee(grandTotal)}</td>
      </tr>
    </tbody>
  </table>

  <!-- Notes -->
  ${notes ? `
  <div class="notes-section">
    <div class="notes-label">Notes</div>
    <div>${escapeHtml(notes)}</div>
  </div>` : ''}

  <!-- Footer -->
  <div class="invoice-footer">
    <div>
      <div class="footer-thanks">🙏 Thank you for your business!</div>
      <div class="footer-sub">Please retain this invoice for your records.</div>
    </div>
    <div class="footer-brand">
      Generated by Bookyzy
    </div>
  </div>

</div>
</body>
</html>`;
}

/**
 * Escape HTML special characters.
 */
function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Build a WhatsApp share message for an invoice.
 */
export function buildWhatsAppMessage({ invoiceNumber, shopName, partyName, grandTotal, paymentStatus, invoiceDate }) {
  const date = fmtDate(invoiceDate);
  const status = paymentStatus === 'paid' ? '✅ Paid' : '⏳ Payment Pending';
  return encodeURIComponent(
    `🧾 *Invoice from ${shopName || 'My Shop'}*\n` +
    `Invoice No: ${invoiceNumber}\n` +
    `Date: ${date}\n` +
    `Bill To: ${partyName || 'Walk-in Customer'}\n` +
    `Amount: ₹${Number(grandTotal).toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n` +
    `Status: ${status}\n\n` +
    `_Sent via Bookyzy_`
  );
}
