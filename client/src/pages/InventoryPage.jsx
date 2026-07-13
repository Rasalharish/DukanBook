import { useState, useEffect, useCallback } from 'react';
import { getInventoryItems, updateReorderThreshold, getAllSaleTransactions } from '../db/operations';
import { predictAllItems, URGENCY_CONFIG, formatDate } from '../utils/reorderPredictor';
import { useToast } from '../hooks/useToast';

const fmtStock = (n) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

const UNITS = ['pcs', 'kg', 'g', 'L', 'mL', 'dozen', 'box', 'bag', 'litre', 'unit'];

// ─── Stock Badge (threshold-based) ───────────────────────────
function StockBadge({ item }) {
  const stock     = item.current_stock || 0;
  const threshold = item.reorder_threshold || 0;

  if (threshold === 0) return <span className="stock-badge neutral">{fmtStock(stock)} {item.unit || 'pcs'}</span>;
  if (stock <= threshold)        return <span className="stock-badge low">⚠ {fmtStock(stock)} {item.unit || 'pcs'}</span>;
  if (stock <= threshold * 1.5)  return <span className="stock-badge medium">{fmtStock(stock)} {item.unit || 'pcs'}</span>;
  return <span className="stock-badge good">{fmtStock(stock)} {item.unit || 'pcs'}</span>;
}

// ─── ML Prediction Badge ──────────────────────────────────────
function PredictionBadge({ prediction }) {
  if (!prediction) return null;
  const cfg = URGENCY_CONFIG[prediction.urgency];

  return (
    <div className="prediction-badge" style={{ background: cfg.bg, borderColor: cfg.color }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-2)' }}>
        <span style={{ fontSize: 'var(--text-xs)', fontWeight: 'var(--fw-bold)', color: cfg.color, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {cfg.emoji} {cfg.label}
        </span>
        {prediction.confidence !== 'none' && (
          <span style={{ fontSize: '10px', color: 'var(--color-text-muted)', background: 'var(--color-bg-card)', padding: '1px 6px', borderRadius: 'var(--radius-full)' }}>
            {prediction.confidence} confidence
          </span>
        )}
      </div>

      {prediction.daysUntilEmpty !== null ? (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
          <div>
            <div style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginBottom: 1 }}>Days left</div>
            <div style={{ fontSize: 'var(--text-xl)', fontWeight: 'var(--fw-extrabold)', color: cfg.color, lineHeight: 1 }}>
              {prediction.daysUntilEmpty < 1 ? '<1' : Math.round(prediction.daysUntilEmpty)}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginBottom: 1 }}>Restock by</div>
            <div style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--fw-bold)', color: 'var(--color-text)' }}>
              {formatDate(prediction.predictedRestockDate)}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginBottom: 1 }}>Avg daily</div>
            <div style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--fw-semibold)', color: 'var(--color-text-secondary)' }}>
              {prediction.avgDailySales} /day
            </div>
          </div>
          <div>
            <div style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginBottom: 1 }}>Runs out</div>
            <div style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--fw-semibold)', color: 'var(--color-text-secondary)' }}>
              {formatDate(prediction.predictedStockoutDate)}
            </div>
          </div>
        </div>
      ) : (
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', margin: 0 }}>
          {prediction.summary}
        </p>
      )}
    </div>
  );
}

// ─── Threshold Editor ─────────────────────────────────────────
function ThresholdEditor({ item, onSave, onClose }) {
  const [threshold, setThreshold] = useState(String(item.reorder_threshold || ''));
  const [unit, setUnit]           = useState(item.unit || 'pcs');
  const toast = useToast();

  const handleSave = async () => {
    try {
      await onSave(item.id, threshold, unit);
      toast.success('✓ Reorder threshold updated');
      onClose();
    } catch {
      toast.error('Failed to update. Try again.');
    }
  };

  return (
    <div className="threshold-editor">
      <div style={{ fontWeight: 'var(--fw-bold)', marginBottom: 'var(--space-3)', fontSize: 'var(--text-sm)' }}>
        Set reorder alert for <span style={{ color: 'var(--color-primary)' }}>{item.item_name}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
        <div className="form-group">
          <label className="form-label">Alert when below</label>
          <input
            id={`threshold-input-${item.id}`}
            type="number"
            inputMode="decimal"
            className="form-input"
            value={threshold}
            onChange={e => setThreshold(e.target.value)}
            placeholder="e.g. 10"
            min="0"
            step="0.5"
          />
        </div>
        <div className="form-group">
          <label className="form-label">Unit</label>
          <select
            id={`unit-select-${item.id}`}
            className="form-input"
            value={unit}
            onChange={e => setUnit(e.target.value)}
          >
            {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
          </select>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
        <button type="button" className="btn btn-primary" style={{ flex: 1 }} onClick={handleSave}>Save</button>
        <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────
export default function InventoryPage({ refreshKey }) {
  const [items,       setItems]       = useState([]);
  const [predictions, setPredictions] = useState(new Map());
  const [loading,     setLoading]     = useState(true);
  const [search,      setSearch]      = useState('');
  const [editing,     setEditing]     = useState(null);
  const [showML,      setShowML]      = useState(true);
  const toast = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [all, saleTxns] = await Promise.all([
        getInventoryItems(),
        getAllSaleTransactions(14),
      ]);
      setItems(all);
      setPredictions(predictAllItems(all, saleTxns));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load, refreshKey]);

  const handleSaveThreshold = useCallback(async (id, threshold, unit) => {
    await updateReorderThreshold(id, threshold, unit);
    await load();
    setEditing(null);
  }, [load]);

  const filtered = items.filter(i =>
    !search || i.item_name.toLowerCase().includes(search.toLowerCase())
  );

  const lowStock    = items.filter(i => i.reorder_threshold > 0 && (i.current_stock || 0) <= i.reorder_threshold);
  const criticalML  = [...predictions.values()].filter(p => p.urgency === 'critical');

  // Sort: critical urgency first, then high, then alphabetical
  const urgencyOrder = { critical: 0, high: 1, medium: 2, good: 3, none: 4 };
  const sortedFiltered = [...filtered].sort((a, b) => {
    const pa = predictions.get(a.item_name);
    const pb = predictions.get(b.item_name);
    const ua = urgencyOrder[pa?.urgency ?? 'none'];
    const ub = urgencyOrder[pb?.urgency ?? 'none'];
    if (ua !== ub) return ua - ub;
    return a.item_name.localeCompare(b.item_name);
  });

  return (
    <div>
      {/* Page Header */}
      <div className="page-header" style={{ paddingTop: 'var(--space-5)' }}>
        <h1 className="page-title">📦 Stock</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          {/* ML toggle */}
          <button
            id="ml-insights-toggle"
            type="button"
            className={`ml-toggle-btn ${showML ? 'active' : ''}`}
            onClick={() => setShowML(v => !v)}
            title="Toggle ML predictions"
          >
            🤖 {showML ? 'ML On' : 'ML Off'}
          </button>
          <span style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-muted)' }}>
            {items.length} item{items.length !== 1 ? 's' : ''}
          </span>
        </div>
      </div>

      <div className="page-content" style={{ paddingTop: 'var(--space-2)' }}>

        {/* ── Critical ML Alert (separate from threshold alert) ── */}
        {showML && criticalML.length > 0 && (
          <div className="critical-ml-banner">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ flexShrink: 0 }}>
              <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/>
              <path d="M12 9v4"/><path d="M12 17h.01"/>
            </svg>
            <div>
              <strong>🔴 Stock out in &lt;24h!</strong>
              <div style={{ fontSize: 'var(--text-xs)', marginTop: 2, opacity: 0.9 }}>
                Check: {[...predictions.entries()]
                  .filter(([, p]) => p.urgency === 'critical')
                  .map(([name]) => name)
                  .join(', ')}
              </div>
            </div>
          </div>
        )}

        {/* ── Low Threshold Alert Banner ─────────────────────── */}
        {lowStock.length > 0 && (
          <div className="low-stock-banner">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/>
              <path d="M12 9v4"/><path d="M12 17h.01"/>
            </svg>
            <div>
              <strong>{lowStock.length} item{lowStock.length > 1 ? 's' : ''} below reorder level</strong>
              <div style={{ fontSize: 'var(--text-xs)', marginTop: 2 }}>
                {lowStock.map(i => i.item_name).join(', ')}
              </div>
            </div>
          </div>
        )}

        {/* ── Search ────────────────────────────────────────── */}
        <div className="form-group mb-4">
          <div style={{ position: 'relative' }}>
            <svg
              style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)', width: 18, height: 18, pointerEvents: 'none' }}
              viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            >
              <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
            </svg>
            <input
              id="inventory-search"
              type="text"
              className="form-input"
              placeholder="Search items…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ paddingLeft: 40 }}
            />
          </div>
        </div>

        {/* ── Items List ────────────────────────────────────── */}
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 'var(--space-12)' }}>
            <div className="spinner" style={{ width: 36, height: 36 }} />
          </div>
        ) : sortedFiltered.length === 0 ? (
          <div className="empty-state">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="m7.5 4.27 9 5.15M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/>
              <path d="m3.3 7 8.7 5 8.7-5M12 22V12"/>
            </svg>
            <h3>{search ? 'No items match your search' : 'No stock items yet'}</h3>
            <p>{search ? 'Try a different search term' : 'Items appear here automatically when you add entries'}</p>
          </div>
        ) : (
          <div className="txn-list">
            {sortedFiltered.map(item => {
              const isEditing  = editing === item.id;
              const stock      = item.current_stock || 0;
              const threshold  = item.reorder_threshold || 0;
              const isLow      = threshold > 0 && stock <= threshold;
              const prediction = predictions.get(item.item_name);
              const cfg        = URGENCY_CONFIG[prediction?.urgency ?? 'none'];

              return (
                <div key={item.id} className={`inventory-item-card ${isLow ? 'low' : ''}`}>
                  {/* Item row */}
                  <div
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
                    onClick={() => setEditing(isEditing ? null : item.id)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                      {/* Urgency dot (ML) or threshold dot */}
                      <div style={{
                        width: 10, height: 10, borderRadius: '50%', flexShrink: 0,
                        background: showML && prediction?.urgency !== 'none'
                          ? cfg.color
                          : isLow ? 'var(--color-danger)' : threshold > 0 && stock <= threshold * 1.5 ? 'var(--color-warning)' : 'var(--color-success)',
                      }} />
                      <div>
                        <div style={{ fontWeight: 'var(--fw-semibold)', fontSize: 'var(--text-sm)', color: 'var(--color-text)' }}>
                          {item.item_name}
                        </div>
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginTop: 2, display: 'flex', gap: 'var(--space-2)' }}>
                          {threshold > 0 && <span>Alert: {fmtStock(threshold)} {item.unit || 'pcs'}</span>}
                          {showML && prediction?.avgDailySales > 0 && (
                            <span style={{ color: cfg.color }}>· {prediction.avgDailySales}/day avg</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                      <StockBadge item={item} />
                      <svg
                        style={{ color: 'var(--color-text-muted)', transition: 'transform 0.2s', transform: isEditing ? 'rotate(180deg)' : 'rotate(0deg)', flexShrink: 0 }}
                        width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                      >
                        <polyline points="6 9 12 15 18 9"/>
                      </svg>
                    </div>
                  </div>

                  {/* ML Prediction card (always visible when ML is on) */}
                  {showML && prediction && prediction.urgency !== 'none' && (
                    <PredictionBadge prediction={prediction} />
                  )}
                  {showML && prediction && prediction.urgency === 'none' && prediction.confidence === 'none' && (
                    <div style={{ marginTop: 'var(--space-3)', fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                      <span>⚪</span> {prediction.summary}
                    </div>
                  )}

                  {/* Inline threshold editor */}
                  {isEditing && (
                    <ThresholdEditor
                      item={item}
                      onSave={handleSaveThreshold}
                      onClose={() => setEditing(null)}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ── Legend ───────────────────────────────────────── */}
        {items.length > 0 && (
          <div style={{ display: 'flex', gap: 'var(--space-4)', marginTop: 'var(--space-5)', justifyContent: 'center', flexWrap: 'wrap' }}>
            {showML ? (
              Object.entries(URGENCY_CONFIG).filter(([k]) => k !== 'none').map(([key, cfg]) => (
                <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                  <span>{cfg.emoji}</span> {cfg.label}
                </div>
              ))
            ) : (
              [
                { color: 'var(--color-danger)',  label: 'Low stock' },
                { color: 'var(--color-warning)', label: 'Medium' },
                { color: 'var(--color-success)', label: 'Good' },
              ].map(({ color, label }) => (
                <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, display: 'inline-block' }} />
                  {label}
                </div>
              ))
            )}
          </div>
        )}

        {/* ML disclaimer */}
        {showML && items.length > 0 && (
          <p style={{ fontSize: '10px', color: 'var(--color-text-muted)', textAlign: 'center', marginTop: 'var(--space-4)', lineHeight: 1.5 }}>
            🤖 Predictions use 14-day rolling average · Accuracy improves with more data
          </p>
        )}
      </div>
    </div>
  );
}
