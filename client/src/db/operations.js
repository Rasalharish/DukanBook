/**
 * Transaction operations — all writes go to IndexedDB first (offline-first).
 * Every write also enqueues a sync record so the background sync worker
 * can push it to the server when online.
 */
import { db, generateId, enqueueSync } from './schema';

// ─── Utility to get current user info ────────────────────────
function getSessionInfo() {
  try {
    const userStr = localStorage.getItem('khata_user');
    if (!userStr) return { store_id: 'offline', staff_id: 'offline' };
    const user = JSON.parse(userStr);
    return {
      store_id: user.store_id || 'offline',
      staff_id: user.staff_id || 'offline',
    };
  } catch {
    return { store_id: 'offline', staff_id: 'offline' };
  }
}

// ─── Transactions ─────────────────────────────────────────────

export async function addTransaction({ item_name, quantity, unit_price, date, type, party_id, notes, payment }) {
  const id    = generateId();
  const total = parseFloat((quantity * unit_price).toFixed(2));
  const now   = new Date().toISOString();
  const { store_id, staff_id } = getSessionInfo();

  const txn = {
    id,
    store_id,
    created_by: staff_id,
    item_name: item_name.trim(),
    quantity:  parseFloat(quantity),
    unit_price: parseFloat(unit_price),
    total,
    date:      date || new Date().toISOString().slice(0, 10),
    type,
    party_id:  party_id || null,
    notes:     notes || null,
    created_at: now,
    updated_at: now,
    synced_at:  null,
  };

  // Payment record
  const pmt = payment ? {
    id:             generateId(),
    store_id,
    created_by:     staff_id,
    transaction_id: id,
    mode:           payment.mode,
    status:         payment.status || 'paid',
    amount:         payment.amount ?? total,
    created_at:     now,
    updated_at:     now,
    synced_at:      null,
  } : null;

  // Atomic-ish write: Dexie bulk put
  await db.transaction('rw', [db.transactions, db.payments, db.inventory_items, db.sync_queue, db.parties], async () => {
    await db.transactions.add(txn);

    if (pmt) {
      await db.payments.add(pmt);
      await enqueueSync('payments', pmt.id, 'create', pmt);
    }

    // Update inventory stock
    const existing = await db.inventory_items.where('item_name').equals(item_name.trim()).first();
    const stockDelta = type === 'purchase' ? parseFloat(quantity) : -parseFloat(quantity);
    if (existing) {
      const newStock = Math.max(0, (existing.current_stock || 0) + stockDelta);
      await db.inventory_items.update(existing.id, {
        current_stock: newStock,
        last_updated: now,
      });
      // FIX 7: Enqueue the ACTUAL new stock value, not the pre-update stale value
      await enqueueSync('inventory_items', existing.id, 'update', { ...existing, current_stock: newStock, last_updated: now });
    } else {
      const invId = generateId();
      const inv = { id: invId, store_id, item_name: item_name.trim(), current_stock: Math.max(0, stockDelta), reorder_threshold: 0, last_updated: now, synced_at: null };
      await db.inventory_items.add(inv);
      await enqueueSync('inventory_items', invId, 'create', inv);
    }

    // Update party running balance (pending only adds to balance)
    if (party_id && pmt?.status === 'pending') {
      const party = await db.parties.get(party_id);
      if (party) {
        const delta = type === 'sale' ? total : -total;
        await db.parties.update(party_id, { running_balance: (party.running_balance || 0) + delta, updated_at: now });
      }
    }

    await enqueueSync('transactions', id, 'create', txn);
  });

  return { txn, pmt };
}

export async function getTransactions({ from, to, type, party_id, limit = 50 } = {}) {
  let collection = db.transactions.orderBy('date').reverse();

  const all = await collection.toArray();

  return all
    .filter(t => {
      if (from && t.date < from) return false;
      if (to   && t.date > to)   return false;
      if (type && t.type !== type) return false;
      if (party_id && t.party_id !== party_id) return false;
      return true;
    })
    .slice(0, limit);
}

export async function getTodaySummary() {
  const today = new Date().toISOString().slice(0, 10);
  const txns  = await db.transactions.where('date').equals(today).toArray();

  const sales     = txns.filter(t => t.type === 'sale').reduce((s, t) => s + t.total, 0);
  const purchases = txns.filter(t => t.type === 'purchase').reduce((s, t) => s + t.total, 0);

  const pmtIds = txns.map(t => t.id);
  const payments = await db.payments.where('transaction_id').anyOf(pmtIds).toArray();

  const byMode = { cash: 0, upi: 0, card: 0 };
  for (const p of payments) {
    if (p.status === 'paid') byMode[p.mode] = (byMode[p.mode] || 0) + p.amount;
  }

  const allPending = await db.payments.where('status').equals('pending').toArray();
  const pendingDues = allPending.reduce((s, p) => s + p.amount, 0);

  return { sales, purchases, byMode, pendingDues, count: txns.length };
}

// ─── Parties ──────────────────────────────────────────────────

export async function addParty({ name, type, contact_info }) {
  const id  = generateId();
  const now = new Date().toISOString();
  const { store_id } = getSessionInfo();
  
  const party = { id, store_id, name: name.trim(), type, running_balance: 0, contact_info: contact_info || null, created_at: now, updated_at: now, synced_at: null };
  await db.parties.add(party);
  await enqueueSync('parties', id, 'create', party);
  return party;
}

export async function getParties(type = null) {
  let all = await db.parties.orderBy('name').toArray();
  if (type) all = all.filter(p => p.type === type);
  return all;
}

export async function getPartyTransactions(partyId) {
  const txns = await db.transactions.where('party_id').equals(partyId).reverse().toArray();
  const pmtIds = txns.map(t => t.id);
  const payments = pmtIds.length
    ? await db.payments.where('transaction_id').anyOf(pmtIds).toArray()
    : [];
  return { txns, payments };
}

// ─── Phase 3 — Reporting Queries ──────────────────────────────

/**
 * P&L summary for a given date range.
 * Returns: { sales, purchases, netProfit, byMode, pendingDues, txnCount }
 */
export async function getDateRangeSummary(from, to) {
  const allTxns = await db.transactions.orderBy('date').toArray();
  const txns = allTxns.filter(t => (!from || t.date >= from) && (!to || t.date <= to));

  const sales     = txns.filter(t => t.type === 'sale').reduce((s, t) => s + t.total, 0);
  const purchases = txns.filter(t => t.type === 'purchase').reduce((s, t) => s + t.total, 0);

  const pmtIds = txns.map(t => t.id);
  const payments = pmtIds.length
    ? await db.payments.where('transaction_id').anyOf(pmtIds).toArray()
    : [];

  const byMode = { cash: 0, upi: 0, card: 0 };
  for (const p of payments) {
    if (p.status === 'paid') byMode[p.mode] = (byMode[p.mode] || 0) + p.amount;
  }

  const pendingPayments = payments.filter(p => p.status === 'pending');
  const pendingDues = pendingPayments.reduce((s, p) => s + p.amount, 0);

  return {
    sales,
    purchases,
    netProfit: sales - purchases,
    byMode,
    pendingDues,
    txnCount: txns.length,
  };
}

/**
 * Top items by total revenue in a date range.
 * Returns: [{ item_name, total, count, type }]
 */
export async function getTopItems(from, to, limit = 5) {
  const allTxns = await db.transactions.orderBy('date').toArray();
  const txns = allTxns.filter(t =>
    t.type === 'sale' &&
    (!from || t.date >= from) &&
    (!to   || t.date <= to)
  );

  const map = {};
  for (const t of txns) {
    if (!map[t.item_name]) map[t.item_name] = { item_name: t.item_name, total: 0, count: 0 };
    map[t.item_name].total += t.total;
    map[t.item_name].count += 1;
  }

  return Object.values(map)
    .sort((a, b) => b.total - a.total)
    .slice(0, limit);
}

/**
 * Daily sales + purchases for the last N days.
 * Returns: [{ date: 'YYYY-MM-DD', sales: n, purchases: n }]  (newest first)
 */
export async function getWeeklyTrend(days = 7) {
  const dates = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    dates.push(d.toISOString().slice(0, 10));
  }

  const from = dates[0];
  const to   = dates[dates.length - 1];
  const allTxns = await db.transactions.orderBy('date').toArray();
  const txns = allTxns.filter(t => t.date >= from && t.date <= to);

  return dates.map(date => {
    const dayTxns = txns.filter(t => t.date === date);
    return {
      date,
      sales:     dayTxns.filter(t => t.type === 'sale').reduce((s, t) => s + t.total, 0),
      purchases: dayTxns.filter(t => t.type === 'purchase').reduce((s, t) => s + t.total, 0),
    };
  });
}

/**
 * All inventory items from IndexedDB.
 */
export async function getInventoryItems() {
  return db.inventory_items.orderBy('item_name').toArray();
}

/**
 * Update reorder threshold and unit for an inventory item.
 */
export async function updateReorderThreshold(id, threshold, unit) {
  await db.inventory_items.update(id, {
    reorder_threshold: parseFloat(threshold) || 0,
    unit: unit || '',
    last_updated: new Date().toISOString(),
  });
}

// ─── Phase 4 — ML Data Queries ────────────────────────────────

/**
 * Get daily sales history for a specific item over the last N days.
 * Returns: [{ date: 'YYYY-MM-DD', qty: number }]
 */
export async function getItemSalesHistory(itemName, days = 14) {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  const cutoffStr = cutoff.toISOString().slice(0, 10);

  const txns = await db.transactions
    .where('date').aboveOrEqual(cutoffStr)
    .toArray();

  return txns
    .filter(t => t.item_name === itemName && t.type === 'sale')
    .map(t => ({ date: t.date, qty: t.quantity }));
}

/**
 * Get all sale transactions from IndexedDB for bulk ML prediction.
 * Used by predictAllItems() in reorderPredictor.js.
 */
export async function getAllSaleTransactions(days = 14) {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  const cutoffStr = cutoff.toISOString().slice(0, 10);

  const txns = await db.transactions
    .where('date').aboveOrEqual(cutoffStr)
    .toArray();

  return txns.filter(t => t.type === 'sale');
}

// ─── Phase 5 — Credit Risk Data Queries ───────────────────────

/**
 * Get ALL transactions (all time) with party_id set.
 * Used for credit scoring (needs lifetime history, not just 14 days).
 */
export async function getAllPartyTransactions() {
  const txns = await db.transactions.orderBy('date').toArray();
  return txns.filter(t => t.party_id);
}

/**
 * Get ALL payments (all time) — joined with party transactions for credit scoring.
 */
export async function getAllPayments() {
  return db.payments.orderBy('created_at').toArray();
}
// ─── Edit & Delete Transactions ───────────────────────────────

/**
 * Update an existing transaction.
 * Also updates the linked payment amount and recalculates the total.
 */
export async function updateTransaction(id, { item_name, quantity, unit_price, notes }) {
  const now   = new Date().toISOString();
  const total = parseFloat((quantity * unit_price).toFixed(2));

  await db.transaction('rw', [db.transactions, db.payments, db.sync_queue], async () => {
    await db.transactions.update(id, {
      item_name: item_name.trim(),
      quantity:  parseFloat(quantity),
      unit_price: parseFloat(unit_price),
      total,
      notes: notes || null,
      updated_at: now,
      synced_at:  null,
    });

    // Update the linked payment amount too
    const pmts = await db.payments.where('transaction_id').equals(id).toArray();
    for (const pmt of pmts) {
      await db.payments.update(pmt.id, { amount: total, updated_at: now, synced_at: null });
      await enqueueSync('payments', pmt.id, 'update', { ...pmt, amount: total });
    }

    const updated = await db.transactions.get(id);
    await enqueueSync('transactions', id, 'update', updated);
  });
}

/**
 * Permanently delete a transaction + its payment from IndexedDB.
 * Also reverses the party balance change if payment was pending.
 */
export async function deleteTransaction(id) {
  const now = new Date().toISOString();

  await db.transaction('rw', [db.transactions, db.payments, db.parties, db.sync_queue], async () => {
    const txn  = await db.transactions.get(id);
    const pmts = await db.payments.where('transaction_id').equals(id).toArray();

    // Reverse party balance if there was a pending payment
    if (txn?.party_id) {
      const pendingPmt = pmts.find(p => p.status === 'pending');
      if (pendingPmt) {
        const party = await db.parties.get(txn.party_id);
        if (party) {
          const delta = txn.type === 'sale' ? -txn.total : txn.total;
          await db.parties.update(txn.party_id, {
            running_balance: (party.running_balance || 0) + delta,
            updated_at: now,
          });
        }
      }
    }

    // Delete payments
    for (const pmt of pmts) {
      await db.payments.delete(pmt.id);
      await enqueueSync('payments', pmt.id, 'delete', null);
    }

    // Delete transaction
    await db.transactions.delete(id);
    await enqueueSync('transactions', id, 'delete', null);
  });
}

// ─── Cash-Flow Forecast ───────────────────────────────────────

/**
 * 30-day cash-flow projection based on trailing 30-day daily averages.
 * Returns: [{ date: 'YYYY-MM-DD', projectedSales, projectedExpenses, netCashFlow }]
 */
export async function getCashFlowForecast(forecastDays = 30) {
  // Get trailing 30 days of actuals
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 30);
  const cutoffStr = cutoff.toISOString().slice(0, 10);

  const allTxns = await db.transactions.where('date').aboveOrEqual(cutoffStr).toArray();

  const totalSales     = allTxns.filter(t => t.type === 'sale').reduce((s, t) => s + t.total, 0);
  const totalPurchases = allTxns.filter(t => t.type === 'purchase').reduce((s, t) => s + t.total, 0);

  // Daily averages
  const activeDays = Math.max(1, new Set(allTxns.map(t => t.date)).size);
  const avgDailySales     = totalSales / activeDays;
  const avgDailyPurchases = totalPurchases / activeDays;

  // Project forward
  const forecast = [];
  for (let i = 1; i <= forecastDays; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    // Slightly decay towards weekends (Sat/Sun lower sales, heuristic)
    const dayOfWeek = d.getDay(); // 0=Sun, 6=Sat
    const weekendFactor = (dayOfWeek === 0 || dayOfWeek === 6) ? 0.6 : 1.0;
    const projSales     = avgDailySales * weekendFactor;
    const projExpenses  = avgDailyPurchases;
    forecast.push({
      date:              d.toISOString().slice(0, 10),
      projectedSales:    parseFloat(projSales.toFixed(2)),
      projectedExpenses: parseFloat(projExpenses.toFixed(2)),
      netCashFlow:       parseFloat((projSales - projExpenses).toFixed(2)),
    });
  }
  return forecast;
}


