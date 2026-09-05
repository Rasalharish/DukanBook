/**
 * csvExport.js
 * Generates and triggers a browser download of a CSV file from ledger data.
 */

/**
 * Convert an array of transactions into a CSV string and trigger download.
 * @param {Object[]} transactions - Transaction records from IndexedDB
 * @param {Object[]} [payments]   - Matching payment records (optional)
 * @param {string}  [filename]    - Default filename
 */
export function exportLedgerCsv(transactions, payments = [], filename = 'khata-ledger.csv') {
  // Build a map: transaction_id → payment
  const pmtMap = {};
  for (const p of payments) {
    pmtMap[p.transaction_id] = p;
  }

  const headers = [
    'Date', 'Item Name', 'Quantity', 'Unit Price (₹)', 'Total (₹)',
    'Type', 'Payment Mode', 'Payment Status', 'Party ID', 'Notes',
  ];

  const rows = transactions.map(t => {
    const pmt = pmtMap[t.id] || {};
    return [
      t.date || '',
      escapeCsv(t.item_name || ''),
      t.quantity ?? '',
      t.unit_price ?? '',
      t.total ?? '',
      t.type || '',
      pmt.mode || '',
      pmt.status || '',
      t.party_id || '',
      escapeCsv(t.notes || ''),
    ].join(',');
  });

  const csv = [headers.join(','), ...rows].join('\r\n');
  triggerDownload(csv, filename, 'text/csv;charset=utf-8;');
}

/**
 * Escape a value for CSV (wrap in quotes if it contains commas, quotes, or newlines).
 */
function escapeCsv(value) {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

/**
 * Trigger a file download in the browser.
 */
function triggerDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Export transactions in Tally-compatible format.
 * Columns: Date, Ledger Name, Voucher Type, Dr Amount, Cr Amount, Narration
 *
 * @param {Object[]} transactions - Transaction records from IndexedDB
 * @param {string}   shopName     - Shop/ledger name
 * @param {string}   [filename]   - Default filename
 */
export function exportTallyCsv(transactions, shopName = 'My Shop', filename) {
  const today = new Date().toISOString().slice(0, 10);
  const safeFilename = filename || `tally-export-${today}.csv`;

  const headers = ['Date', 'Ledger Name', 'Voucher Type', 'Dr Amount', 'Cr Amount', 'Narration'];

  const rows = transactions.map(t => {
    const ledger      = escapeCsv(t.item_name || 'General');
    const voucherType = t.type === 'sale' ? 'Sales' : 'Purchase';
    const drAmt       = t.type === 'sale'     ? ''       : (t.total ?? '');
    const crAmt       = t.type === 'sale'     ? t.total  : '';
    const narration   = escapeCsv(
      `${t.item_name || ''} | Qty: ${t.quantity || ''} × ₹${t.unit_price || ''}`
      + (t.notes ? ` | ${t.notes}` : '')
    );
    // Format date as DD-MMM-YYYY for Tally compatibility
    const d = new Date((t.date || today) + 'T00:00:00');
    const tallyDate = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      .replace(/ /g, '-');

    return [tallyDate, ledger, voucherType, drAmt, crAmt, narration].join(',');
  });

  const csv = [headers.join(','), ...rows].join('\r\n');
  triggerDownload(csv, safeFilename, 'text/csv;charset=utf-8;');
}

