/**
 * creditScorer.js — Phase 5 ML Engine
 *
 * Logistic-regression-inspired credit risk score for customers.
 * All math is pure JS — no external library.
 *
 * ⚠️ IMPORTANT CAVEAT (from ML_MODELS.md):
 * This model requires substantial real usage data before it is meaningful.
 * Scores for parties with < 3 transactions are shown as "Insufficient data".
 * This output is for informational purposes only — NOT for any lending decision
 * without independent validation.
 *
 * Features used:
 *   - payment_rate       : fraction of transactions fully paid
 *   - avg_days_to_pay    : average days between txn date and last_updated (proxy)
 *   - order_frequency    : transactions per month
 *   - avg_ticket_size    : average transaction total
 *   - recency_days       : days since last transaction
 *   - pending_ratio      : pending amount / total transacted
 */

/**
 * @typedef {Object} CreditScore
 * @property {number}  score          - 0–100 (higher = better)
 * @property {'low'|'medium'|'high'|'unknown'} risk
 * @property {string}  label          - Human-readable label
 * @property {string}  emoji          - Visual indicator
 * @property {string[]} factors       - Top 2-3 factors affecting score
 * @property {'high'|'medium'|'low'|'none'} confidence
 * @property {Object}  rawFeatures    - Raw computed features for transparency
 */

const WEIGHTS = {
  payment_rate:     35,   // Most important: do they pay?
  pending_ratio:   -25,   // Negative: high pending = high risk
  recency_score:    15,   // Recent activity = good signal
  frequency_score:  15,   // Regular customer = good
  ticket_score:     10,   // Reasonable order sizes
};

/**
 * Score a single party given their transactions and payments.
 *
 * @param {Object}   party    - Party record from IndexedDB
 * @param {Object[]} txns     - Transactions for this party
 * @param {Object[]} payments - Payments for this party's transactions
 * @returns {CreditScore}
 */
export function scoreCreditRisk(party, txns, payments) {
  // Only score customers with credit (pending transactions)
  const saleTxns = txns.filter(t => t.type === 'sale');

  // Not enough data guard
  if (saleTxns.length < 3) {
    return {
      score: null,
      risk: 'unknown',
      label: 'Not enough data',
      emoji: '⚪',
      factors: [`Only ${saleTxns.length} transaction${saleTxns.length !== 1 ? 's' : ''} — need 3+ to score`],
      confidence: 'none',
      rawFeatures: {},
    };
  }

  // Build payment map: transaction_id → payment
  const pmtMap = {};
  for (const p of payments) pmtMap[p.transaction_id] = p;

  // ── Feature 1: payment_rate (0–1) ──────────────────────────
  const paidTxns    = saleTxns.filter(t => pmtMap[t.id]?.status === 'paid');
  const payment_rate = paidTxns.length / saleTxns.length;

  // ── Feature 2: pending_ratio (0–1) ─────────────────────────
  const totalTransacted = saleTxns.reduce((s, t) => s + t.total, 0);
  const totalPending    = saleTxns
    .filter(t => pmtMap[t.id]?.status === 'pending')
    .reduce((s, t) => s + t.total, 0);
  const pending_ratio   = totalTransacted > 0 ? totalPending / totalTransacted : 0;

  // ── Feature 3: recency_score (0–1) ─────────────────────────
  const sortedDates = saleTxns.map(t => t.date).sort().reverse();
  const lastDate    = sortedDates[0];
  const recencyDays = lastDate
    ? Math.floor((Date.now() - new Date(lastDate + 'T00:00:00').getTime()) / 86400000)
    : 999;
  // Full score if < 7 days, 0 if > 90 days
  const recency_score = Math.max(0, 1 - recencyDays / 90);

  // ── Feature 4: frequency_score (0–1) ───────────────────────
  const firstDate = sortedDates[sortedDates.length - 1];
  const spanDays  = firstDate
    ? Math.max(1, Math.floor((Date.now() - new Date(firstDate + 'T00:00:00').getTime()) / 86400000))
    : 1;
  const txnsPerMonth    = (saleTxns.length / spanDays) * 30;
  // Cap at 1 if 4+ transactions per month
  const frequency_score = Math.min(1, txnsPerMonth / 4);

  // ── Feature 5: ticket_score (0–1) ──────────────────────────
  const avgTicket = totalTransacted / saleTxns.length;
  // Mid-range tickets (₹200-₹5000) get best score
  const ticket_score = avgTicket < 50   ? 0.3
    : avgTicket < 200   ? 0.6
    : avgTicket < 5000  ? 1.0
    : avgTicket < 20000 ? 0.8
    : 0.5;

  // ── Weighted sum → score 0–100 ──────────────────────────────
  const rawScore =
    payment_rate    * WEIGHTS.payment_rate +
    (1 - pending_ratio) * Math.abs(WEIGHTS.pending_ratio) +  // flip sign
    recency_score   * WEIGHTS.recency_score +
    frequency_score * WEIGHTS.frequency_score +
    ticket_score    * WEIGHTS.ticket_score;

  const score = Math.round(Math.max(0, Math.min(100, rawScore)));

  // ── Risk tier ───────────────────────────────────────────────
  const risk = score >= 70 ? 'low'
    : score >= 45 ? 'medium'
    : 'high';

  const RISK_CONFIG = {
    low:    { label: 'Low Risk',    emoji: '🟢' },
    medium: { label: 'Medium Risk', emoji: '🟡' },
    high:   { label: 'High Risk',   emoji: '🔴' },
    unknown:{ label: 'No Data',     emoji: '⚪' },
  };

  // ── Explain top factors ─────────────────────────────────────
  const factors = [];
  if (payment_rate < 0.5) factors.push(`Only ${Math.round(payment_rate * 100)}% transactions paid`);
  else if (payment_rate >= 0.9) factors.push(`${Math.round(payment_rate * 100)}% payment rate ✓`);

  if (pending_ratio > 0.4) factors.push(`${Math.round(pending_ratio * 100)}% amount still pending`);
  if (recencyDays > 30)    factors.push(`Last order ${recencyDays} days ago`);
  else if (recencyDays < 7) factors.push('Active customer (recent order) ✓');

  if (frequency_score > 0.7) factors.push(`Regular customer (${Math.round(txnsPerMonth * 10) / 10}/month) ✓`);
  if (factors.length === 0) factors.push(`Score: ${score}/100`);

  // ── Confidence ──────────────────────────────────────────────
  const confidence = saleTxns.length >= 15 ? 'high'
    : saleTxns.length >= 7 ? 'medium'
    : 'low';

  return {
    score,
    risk,
    label: RISK_CONFIG[risk].label,
    emoji: RISK_CONFIG[risk].emoji,
    factors: factors.slice(0, 3),
    confidence,
    rawFeatures: {
      payment_rate:   Math.round(payment_rate * 100),
      pending_ratio:  Math.round(pending_ratio * 100),
      recency_days:   recencyDays,
      txns_per_month: Math.round(txnsPerMonth * 10) / 10,
      avg_ticket:     Math.round(avgTicket),
      total_txns:     saleTxns.length,
    },
  };
}

/** Config for rendering risk tiers */
export const RISK_CONFIG = {
  low:    { label: 'Low Risk',    emoji: '🟢', color: 'var(--color-success)', bg: 'var(--color-success-ghost)' },
  medium: { label: 'Medium Risk', emoji: '🟡', color: 'var(--color-warning)', bg: 'var(--color-warning-ghost)' },
  high:   { label: 'High Risk',   emoji: '🔴', color: 'var(--color-danger)',  bg: 'var(--color-danger-ghost)'  },
  unknown:{ label: 'No Data',     emoji: '⚪', color: 'var(--color-text-muted)', bg: 'var(--color-bg-muted)'  },
};

/**
 * Score all customers at once.
 * @param {Object[]} parties  - Customer party records
 * @param {Object[]} allTxns  - All transactions from IndexedDB
 * @param {Object[]} allPmts  - All payments from IndexedDB
 * @returns {Map<string, CreditScore>}  partyId → score
 */
export function scoreAllCustomers(parties, allTxns, allPmts) {
  const scores = new Map();
  for (const party of parties) {
    const partyTxns = allTxns.filter(t => t.party_id === party.id);
    const partyPmts = allPmts.filter(p => partyTxns.some(t => t.id === p.transaction_id));
    scores.set(party.id, scoreCreditRisk(party, partyTxns, partyPmts));
  }
  return scores;
}
