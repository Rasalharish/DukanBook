import { useState, useEffect, useCallback } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { getTransactions, updateTransaction, deleteTransaction } from '../db/operations';
import { useToast } from '../hooks/useToast';
import InvoiceModal from '../components/InvoiceModal';

const fmt = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

const FILTER_TABS = [
  { key: 'all',      label: 'All' },
  { key: 'sale',     label: 'Sales' },
  { key: 'purchase', label: 'Purchases' },
];

// ─── Edit Modal ───────────────────────────────────────────────
function EditModal({ txn, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({
    item_name:  txn.item_name,
    quantity:   txn.quantity,
    unit_price: txn.unit_price,
    notes:      txn.notes || '',
  });
  const [saving, setSaving] = useState(false);

  const total = parseFloat((form.quantity * form.unit_price).toFixed(2));

  async function handleSave(e) {
    e.preventDefault();
    if (!form.item_name.trim() || !form.quantity || !form.unit_price) return;
    setSaving(true);
    try {
      await updateTransaction(txn.id, form);
      toast.success('Entry updated!');
      onSaved();
      onClose();
    } catch {
      toast.error('Failed to update. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div
        className="sheet"
        style={{ maxHeight: '80vh', overflowY: 'auto' }}
        onClick={e => e.stopPropagation()}
      >
        <div className="sheet-handle" />
        <div className="sheet-header">
          <h2 className="sheet-title">✏️ Edit Entry</h2>
          <button className="sheet-close" onClick={onClose}>✕</button>
        </div>

        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', padding: '0 var(--space-4) var(--space-6)' }}>
          <div className="form-group">
            <label className="form-label">Item Name</label>
            <input
              type="text"
              className="form-input"
              value={form.item_name}
              onChange={e => setForm(f => ({ ...f, item_name: e.target.value }))}
              required
              autoFocus
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
            <div className="form-group">
              <label className="form-label">Quantity</label>
              <input
                type="number"
                className="form-input"
                value={form.quantity}
                min="0.01" step="0.01"
                onChange={e => setForm(f => ({ ...f, quantity: e.target.value }))}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Price (₹)</label>
              <input
                type="number"
                className="form-input"
                value={form.unit_price}
                min="0" step="0.01"
                onChange={e => setForm(f => ({ ...f, unit_price: e.target.value }))}
                required
              />
            </div>
          </div>

          {/* Total preview */}
          <div style={{
            background: 'var(--color-primary-ghost)', borderRadius: 'var(--radius-md)',
            padding: 'var(--space-3)', display: 'flex', justifyContent: 'space-between',
          }}>
            <span style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-muted)' }}>New Total</span>
            <span style={{ fontWeight: 'var(--fw-bold)', color: 'var(--color-primary)' }}>{fmt(total)}</span>
          </div>

          <div className="form-group">
            <label className="form-label">Notes (optional)</label>
            <input
              type="text"
              className="form-input"
              value={form.notes}
              placeholder="Add a note..."
              onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
            />
          </div>

          <button type="submit" className="btn btn-primary btn-full" disabled={saving}>
            {saving ? <span className="spinner" /> : 'Save Changes'}
          </button>
        </form>
      </div>
    </div>
  );
}

// ─── Delete Confirm Dialog ────────────────────────────────────
function DeleteDialog({ txn, onClose, onDeleted }) {
  const toast = useToast();
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    setDeleting(true);
    try {
      await deleteTransaction(txn.id);
      toast.success('Entry deleted.');
      onDeleted();
      onClose();
    } catch {
      toast.error('Failed to delete. Try again.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div
        style={{
          position: 'fixed', bottom: 0, left: 0, right: 0,
          background: 'var(--color-bg-card)', borderRadius: 'var(--radius-xl) var(--radius-xl) 0 0',
          padding: 'var(--space-6) var(--space-4)',
          display: 'flex', flexDirection: 'column', gap: 'var(--space-4)',
          boxShadow: 'var(--shadow-xl)', zIndex: 300,
        }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ fontSize: '2.5rem', textAlign: 'center' }}>🗑️</div>
        <h3 style={{ textAlign: 'center', fontWeight: 'var(--fw-bold)', fontSize: 'var(--text-lg)' }}>
          Delete Entry?
        </h3>
        <p style={{ textAlign: 'center', color: 'var(--color-text-muted)', fontSize: 'var(--text-sm)' }}>
          <strong>{txn.item_name}</strong> · {fmt(txn.total)}<br />
          This cannot be undone.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
          <button className="btn btn-outline" onClick={onClose}>Cancel</button>
          <button
            className="btn"
            style={{ background: 'var(--color-danger)', color: 'white' }}
            onClick={handleDelete}
            disabled={deleting}
          >
            {deleting ? <span className="spinner" /> : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────
export default function LedgerPage({ refreshKey }) {
  const { t } = useI18n();
  const [txns,       setTxns]       = useState([]);
  const [filter,     setFilter]     = useState('all');
  const [loading,    setLoading]    = useState(true);
  const [totals,     setTotals]     = useState({ sales: 0, purchases: 0 });
  const [editTxn,    setEditTxn]    = useState(null);
  const [deleteTxn,  setDeleteTxn]  = useState(null);
  const [invoiceTxn, setInvoiceTxn] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const all = await getTransactions({ type: filter === 'all' ? undefined : filter, limit: 100 });
      setTxns(all);
      const sales     = all.filter(t => t.type === 'sale').reduce((s, t) => s + t.total, 0);
      const purchases = all.filter(t => t.type === 'purchase').reduce((s, t) => s + t.total, 0);
      setTotals({ sales, purchases });
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => { load(); }, [load, refreshKey]);

  // Group by date
  const grouped = txns.reduce((acc, txn) => {
    const d = txn.date || txn.created_at?.slice(0, 10) || 'Unknown';
    if (!acc[d]) acc[d] = [];
    acc[d].push(txn);
    return acc;
  }, {});

  const sortedDates = Object.keys(grouped).sort((a, b) => b.localeCompare(a));

  return (
    <div>
      {/* Header Banner */}
      <div className="hero-banner" style={{ margin: 'var(--space-4)', marginBottom: 0 }}>
        <h1 style={{ color: 'white', fontSize: 'var(--text-xl)', fontWeight: 'var(--fw-extrabold)', marginBottom: 'var(--space-4)', display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <span>📒</span>
          <span>{t('nav.transactions')}</span>
        </h1>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
          <div style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-3) var(--space-4)' }}>
            <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: 'var(--text-xs)', marginBottom: 2, fontWeight: 'var(--fw-medium)' }}>Total Sales</div>
            <div style={{ color: '#86EFAC', fontWeight: 'var(--fw-extrabold)', fontSize: 'var(--text-xl)' }}>{fmt(totals.sales)}</div>
          </div>
          <div style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-3) var(--space-4)' }}>
            <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: 'var(--text-xs)', marginBottom: 2, fontWeight: 'var(--fw-medium)' }}>Total Purchases</div>
            <div style={{ color: '#FDE047', fontWeight: 'var(--fw-extrabold)', fontSize: 'var(--text-xl)' }}>{fmt(totals.purchases)}</div>
          </div>
        </div>
      </div>

      {/* Material 3 Segmented Filter Pills */}
      <div style={{ padding: 'var(--space-3) var(--space-4) 0', display: 'flex', gap: 'var(--space-2)' }}>
        <div style={{
          display: 'inline-flex',
          background: 'var(--color-bg-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-full)',
          padding: 3,
          width: '100%',
          boxShadow: 'var(--shadow-xs)'
        }}>
          {FILTER_TABS.map(tab => (
            <button
              key={tab.key}
              id={`filter-${tab.key}`}
              type="button"
              onClick={() => setFilter(tab.key)}
              style={{
                flex: 1,
                padding: '8px 16px',
                border: 'none',
                borderRadius: 'var(--radius-full)',
                background: filter === tab.key ? 'var(--color-primary)' : 'transparent',
                color: filter === tab.key ? 'white' : 'var(--color-text-secondary)',
                fontFamily: 'inherit',
                fontSize: 'var(--text-sm)',
                fontWeight: filter === tab.key ? 'var(--fw-bold)' : 'var(--fw-medium)',
                cursor: 'pointer',
                transition: 'all var(--dur-base) var(--ease-spring)',
                boxShadow: filter === tab.key ? 'var(--shadow-sm)' : 'none',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="page-content" style={{ paddingTop: 'var(--space-4)' }}>
        {loading ? (
          /* ── Skeleton Loader ── */
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            {[1, 2, 3, 4, 5].map(i => (
              <div key={i} className="skeleton-row" style={{
                height: 64, borderRadius: 'var(--radius-lg)',
                background: 'var(--color-bg-muted)',
                animation: 'skeleton-pulse 1.5s ease-in-out infinite',
                animationDelay: `${i * 0.1}s`,
              }} />
            ))}
          </div>
        ) : txns.length === 0 ? (
          <div className="empty-state">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/>
              <rect width="6" height="4" x="9" y="3" rx="1"/>
            </svg>
            <h3>No entries yet</h3>
            <p>Tap the + button to add your first entry</p>
          </div>
        ) : (
          sortedDates.map(date => (
            <DateGroup
              key={date}
              date={date}
              transactions={grouped[date]}
              onEdit={setEditTxn}
              onDelete={setDeleteTxn}
              onInvoice={setInvoiceTxn}
            />
          ))
        )}
      </div>

      {/* Edit Modal */}
      {editTxn && (
        <EditModal
          txn={editTxn}
          onClose={() => setEditTxn(null)}
          onSaved={load}
        />
      )}

      {/* Delete Dialog */}
      {deleteTxn && (
        <DeleteDialog
          txn={deleteTxn}
          onClose={() => setDeleteTxn(null)}
          onDeleted={load}
        />
      )}

      {/* Invoice Modal */}
      {invoiceTxn && (
        <InvoiceModal
          prefillTxn={invoiceTxn}
          onClose={() => setInvoiceTxn(null)}
        />
      )}
    </div>
  );
}

function DateGroup({ date, transactions, onEdit, onDelete, onInvoice }) {
  const dayTotal = transactions.reduce((s, t) => t.type === 'sale' ? s + t.total : s - t.total, 0);
  const label = formatDateLabel(date);

  return (
    <div style={{ marginBottom: 'var(--space-5)' }}>
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        marginBottom: 'var(--space-2)',
        padding: '0 var(--space-1)',
      }}>
        <span style={{ fontSize: 'var(--text-xs)', fontWeight: 'var(--fw-bold)', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
          {label}
        </span>
        <span style={{
          fontSize: 'var(--text-sm)', fontWeight: 'var(--fw-bold)',
          color: dayTotal >= 0 ? 'var(--color-success)' : 'var(--color-danger)',
        }}>
          {dayTotal >= 0 ? '+' : ''}{fmt(dayTotal)}
        </span>
      </div>
      <div className="txn-list">
        {transactions.map(txn => (
          <TxnRow key={txn.id} txn={txn} onEdit={onEdit} onDelete={onDelete} onInvoice={onInvoice} />
        ))}
      </div>
    </div>
  );
}

function TxnRow({ txn, onEdit, onDelete, onInvoice }) {
  const isSale = txn.type === 'sale';
  const [showActions, setShowActions] = useState(false);
  const timeStr = txn.created_at
    ? new Date(txn.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
    : '';

  return (
    <div
      className="txn-item"
      style={{ cursor: 'pointer', position: 'relative' }}
      onClick={() => setShowActions(v => !v)}
    >
      <div className={`txn-icon ${txn.type}`}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          {isSale
            ? <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
            : <path d="m16 3 4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16"/>}
        </svg>
      </div>
      <div className="txn-info">
        <div className="txn-item-name">{txn.item_name}</div>
        <div className="txn-meta">
          <span>{txn.quantity} × ₹{txn.unit_price}</span>
          {timeStr && <span>· {timeStr}</span>}
        </div>
        {/* Inline edit/delete actions */}
        {showActions && (
          <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-2)', flexWrap: 'wrap' }}
            onClick={e => e.stopPropagation()}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ fontSize: 'var(--text-xs)', padding: '4px 10px' }}
              onClick={() => { setShowActions(false); onEdit(txn); }}
            >
              ✏️ Edit
            </button>
            <button
              type="button"
              className="btn btn-sm"
              style={{ fontSize: 'var(--text-xs)', padding: '4px 10px', background: 'var(--color-primary-ghost)', color: 'var(--color-primary)', border: 'none', borderRadius: 'var(--radius-md)', cursor: 'pointer' }}
              onClick={() => { setShowActions(false); onInvoice(txn); }}
            >
              🧾 Invoice
            </button>
            <button
              type="button"
              className="btn btn-sm"
              style={{ fontSize: 'var(--text-xs)', padding: '4px 10px', background: 'var(--color-danger-ghost)', color: 'var(--color-danger)', border: 'none', borderRadius: 'var(--radius-md)', cursor: 'pointer' }}
              onClick={() => { setShowActions(false); onDelete(txn); }}
            >
              🗑️ Delete
            </button>
          </div>
        )}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
        <div className={`txn-amount ${txn.type}`}>
          {isSale ? '+' : '-'}{fmt(txn.total)}
        </div>
        <div style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>
          {showActions ? '▲' : '▼'}
        </div>
      </div>
    </div>
  );
}

function formatDateLabel(dateStr) {
  const today     = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  if (dateStr === today)     return 'Today';
  if (dateStr === yesterday) return 'Yesterday';
  return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' });
}
