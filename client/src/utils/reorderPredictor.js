/**
 * reorderPredictor.js — Phase 4 ML Engine
 *
 * Predicts when an inventory item will run out using a
 * 7-day rolling average of sales velocity.
 *
 * Approach: Interpretable moving average (no external library).
 * Documented limitation: requires ≥ 3 distinct sale dates for
 * any meaningful prediction. With fewer, returns confidence: 'none'.
 */

/**
 * @typedef {Object} SaleRecord
 * @property {string} date  - ISO date 'YYYY-MM-DD'
 * @property {number} qty   - Quantity sold on that date
 */

/**
 * @typedef {Object} ReorderPrediction
 * @property {number}        avgDailySales       - Rolling avg qty sold per day
 * @property {number|null}   daysUntilEmpty      - Estimated days left (null if no data)
 * @property {string|null}   predictedStockoutDate - ISO date string or null
 * @property {string|null}   predictedRestockDate  - daysUntilEmpty - buffer date
 * @property {'critical'|'high'|'medium'|'good'|'none'} urgency
 * @property {'high'|'medium'|'low'|'none'} confidence
 * @property {string}        summary             - Human-readable one-liner
 */

const WINDOW_DAYS = 14; // Rolling window for sales velocity
const RESTOCK_BUFFER_DAYS = 2; // Order this many days before stockout

/**
 * Build a date-keyed map of daily sales qty from raw transaction records.
 * @param {SaleRecord[]} salesHistory
 * @returns {Map<string, number>}
 */
function buildDailySalesMap(salesHistory) {
  const map = new Map();
  for (const record of salesHistory) {
    map.set(record.date, (map.get(record.date) || 0) + record.qty);
  }
  return map;
}

/**
 * Compute rolling average daily sales over the last `windowDays` days.
 * Only counts days where a sale occurred (conservative estimate).
 */
function computeRollingAvg(dailyMap, windowDays) {
  const today = new Date();
  let totalQty = 0;
  let activeDays = 0;

  for (let i = 0; i < windowDays; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const qty = dailyMap.get(key) || 0;
    totalQty += qty;
    if (qty > 0) activeDays++;
  }

  // Use active days (days with actual sales) for a more realistic average
  // Fall back to window total if no active days
  if (activeDays === 0) return 0;
  return totalQty / windowDays; // Divide by window, not just active days — avoids over-optimistic average
}

/**
 * Determine confidence level based on how much data we have.
 */
function computeConfidence(distinctSaleDates, avgDailySales) {
  if (distinctSaleDates < 3 || avgDailySales === 0) return 'none';
  if (distinctSaleDates >= 10) return 'high';
  if (distinctSaleDates >= 5)  return 'medium';
  return 'low';
}

/**
 * Determine urgency from days until empty.
 */
function computeUrgency(daysUntilEmpty, confidence) {
  if (confidence === 'none') return 'none';
  if (daysUntilEmpty === null) return 'none';
  if (daysUntilEmpty <= 1) return 'critical';
  if (daysUntilEmpty <= 3) return 'high';
  if (daysUntilEmpty <= 7) return 'medium';
  return 'good';
}

/**
 * Add N days to today and return ISO date string.
 */
function addDays(n) {
  const d = new Date();
  d.setDate(d.getDate() + Math.round(n));
  return d.toISOString().slice(0, 10);
}

/**
 * Format a date for display: "12 Jul"
 */
export function formatDate(isoDate) {
  if (!isoDate) return '—';
  return new Date(isoDate + 'T00:00:00').toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

/**
 * Main prediction function.
 *
 * @param {Object}       item         - Inventory item from IndexedDB
 * @param {SaleRecord[]} salesHistory - Array of {date, qty} sales records for this item
 * @returns {ReorderPrediction}
 */
export function predictReorder(item, salesHistory) {
  const currentStock = item.current_stock || 0;
  const dailyMap     = buildDailySalesMap(salesHistory);
  const avgDailySales = computeRollingAvg(dailyMap, WINDOW_DAYS);
  const distinctDates = dailyMap.size;
  const confidence    = computeConfidence(distinctDates, avgDailySales);

  // Can't predict without sales data
  if (avgDailySales === 0 || confidence === 'none') {
    return {
      avgDailySales: 0,
      daysUntilEmpty: null,
      predictedStockoutDate: null,
      predictedRestockDate: null,
      urgency: 'none',
      confidence: 'none',
      summary: distinctDates === 0
        ? 'No sales data yet'
        : 'Not enough data for prediction (need 3+ sale dates)',
    };
  }

  const daysUntilEmpty     = currentStock / avgDailySales;
  const predictedStockoutDate = addDays(daysUntilEmpty);
  const predictedRestockDate  = addDays(Math.max(0, daysUntilEmpty - RESTOCK_BUFFER_DAYS));
  const urgency               = computeUrgency(daysUntilEmpty, confidence);

  let summary;
  if (urgency === 'critical') {
    summary = `⚠️ Stock out in ${daysUntilEmpty < 1 ? 'less than a day' : '~1 day'}! Reorder now.`;
  } else if (urgency === 'high') {
    summary = `Reorder soon — ~${Math.round(daysUntilEmpty)} days left`;
  } else if (urgency === 'medium') {
    summary = `~${Math.round(daysUntilEmpty)} days of stock remaining`;
  } else {
    summary = `Good stock — ~${Math.round(daysUntilEmpty)} days left`;
  }

  return {
    avgDailySales: Math.round(avgDailySales * 100) / 100,
    daysUntilEmpty: Math.round(daysUntilEmpty * 10) / 10,
    predictedStockoutDate,
    predictedRestockDate,
    urgency,
    confidence,
    summary,
  };
}

/**
 * Run predictions for all inventory items at once.
 * @param {Object[]}    items       - All inventory items
 * @param {Object[]}    allSaleTxns - All sale transactions from IndexedDB
 * @returns {Map<string, ReorderPrediction>}  itemName → prediction
 */
export function predictAllItems(items, allSaleTxns) {
  const predictions = new Map();

  for (const item of items) {
    // Filter sales for this item within the last WINDOW_DAYS
    const today = new Date();
    const cutoff = new Date();
    cutoff.setDate(today.getDate() - WINDOW_DAYS);
    const cutoffStr = cutoff.toISOString().slice(0, 10);

    const salesHistory = allSaleTxns
      .filter(t => t.item_name === item.item_name && t.type === 'sale' && t.date >= cutoffStr)
      .map(t => ({ date: t.date, qty: t.quantity }));

    predictions.set(item.item_name, predictReorder(item, salesHistory));
  }

  return predictions;
}

/** Urgency label + color config for UI */
export const URGENCY_CONFIG = {
  critical: { label: 'Critical',  color: 'var(--color-danger)',  bg: 'var(--color-danger-ghost)',  emoji: '🔴' },
  high:     { label: 'Reorder',   color: 'hsl(20,90%,52%)',      bg: 'hsla(20,90%,52%,0.1)',       emoji: '🟠' },
  medium:   { label: 'Watch',     color: 'var(--color-warning)', bg: 'var(--color-warning-ghost)', emoji: '🟡' },
  good:     { label: 'Good',      color: 'var(--color-success)', bg: 'var(--color-success-ghost)', emoji: '🟢' },
  none:     { label: 'No data',   color: 'var(--color-text-muted)', bg: 'var(--color-bg-muted)', emoji: '⚪' },
};
