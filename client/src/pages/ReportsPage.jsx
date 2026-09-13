import { useState, useEffect, useCallback } from 'react';
import { getDateRangeSummary, getTopItems, getWeeklyTrend, getTransactions, getInventoryItems, getAllSaleTransactions, getCashFlowForecast } from '../db/operations';
import { getParties } from '../db/operations';
import { exportLedgerCsv, exportTallyCsv } from '../utils/csvExport';
import { predictAllItems, URGENCY_CONFIG, formatDate } from '../utils/reorderPredictor';

const fmt  = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const fmtF = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ─── Date range presets ───────────────────────────────────────
function getRange(preset) {
  const today = new Date();
  const iso = (d) => d.toISOString().slice(0, 10);

  if (preset === 'today') {
    const d = iso(today);
    return { from: d, to: d };
  }
  if (preset === 'week') {
    const start = new Date(today);
    start.setDate(today.getDate() - 6);
    return { from: iso(start), to: iso(today) };
  }
  if (preset === 'month') {
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    return { from: iso(start), to: iso(today) };
  }
  if (preset === 'lastmonth') {
    const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const end   = new Date(today.getFullYear(), today.getMonth(), 0);
    return { from: iso(start), to: iso(end) };
  }
  return { from: null, to: null }; // 'all'
}

const PRESETS = [
  { key: 'today',     label: 'Today' },
  { key: 'week',      label: 'This Week' },
  { key: 'month',     label: 'This Month' },
  { key: 'lastmonth', label: 'Last Month' },
  { key: 'all',       label: 'All Time' },
];

// ─── Mini Bar Chart (pure CSS) ───────────────────────────────
function MiniBar({ value, max, color, label, sub }) {
  const pct = max > 0 ? Math.max(4, (value / max) * 100) : 0;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-secondary)', width: 90, flexShrink: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={label}>
        {label}
      </div>
      <div style={{ flex: 1, background: 'var(--color-bg-muted)', borderRadius: 'var(--radius-full)', height: 8, overflow: 'hidden' }}>
        <div style={{
          width: `${pct}%`,
          height: '100%',
          background: color,
          borderRadius: 'var(--radius-full)',
          transition: 'width 0.6s cubic-bezier(0.34,1.56,0.64,1)',
        }} />
      </div>
      <div style={{ fontSize: 'var(--text-xs)', fontWeight: 'var(--fw-bold)', color: 'var(--color-text)', width: 70, textAlign: 'right', flexShrink: 0 }}>
        {fmt(value)}
      </div>
    </div>
  );
}

// ─── Weekly Trend Bars ────────────────────────────────────────
function TrendBar({ day, sales, purchases, maxVal }) {
  const salesPct = maxVal > 0 ? (sales / maxVal) * 100 : 0;
  const purchPct = maxVal > 0 ? (purchases / maxVal) * 100 : 0;
  const dayLabel = new Date(day + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short' });
  const isToday = day === new Date().toISOString().slice(0, 10);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1, gap: 4 }}>
      <div style={{ width: '100%', height: 80, display: 'flex', alignItems: 'flex-end', gap: 2, justifyContent: 'center' }}>
        {/* Sales bar */}
        <div style={{
          flex: 1,
          height: `${Math.max(salesPct, sales > 0 ? 4 : 0)}%`,
          background: 'linear-gradient(180deg, var(--color-success), hsl(152,60%,55%))',
          borderRadius: '3px 3px 0 0',
          transition: 'height 0.6s var(--ease-spring)',
          minHeight: sales > 0 ? 3 : 0,
        }} title={`Sales: ${fmt(sales)}`} />
        {/* Purchases bar */}
        <div style={{
          flex: 1,
          height: `${Math.max(purchPct, purchases > 0 ? 4 : 0)}%`,
          background: 'linear-gradient(180deg, var(--color-warning), hsl(38,92%,65%))',
          borderRadius: '3px 3px 0 0',
          transition: 'height 0.6s var(--ease-spring)',
          minHeight: purchases > 0 ? 3 : 0,
        }} title={`Purchases: ${fmt(purchases)}`} />
      </div>
      <div style={{
        fontSize: '10px',
        fontWeight: isToday ? 'var(--fw-bold)' : 'var(--fw-medium)',
        color: isToday ? 'var(--color-primary)' : 'var(--color-text-muted)',
      }}>
        {dayLabel}
      </div>
    </div>
  );
}

export default function ReportsPage({ refreshKey }) {
  const [preset,    setPreset]    = useState('month');
  const [loading,   setLoading]   = useState(true);
  const [summary,   setSummary]   = useState(null);
  const [topItems,  setTopItems]  = useState([]);
  const [trend,     setTrend]     = useState([]);
  const [parties,   setParties]   = useState([]);
  const [exporting,      setExporting]      = useState(false);
  const [tallyExporting, setTallyExporting] = useState(false);
  const [reorderAlerts, setReorderAlerts] = useState([]);
  const [forecast, setForecast] = useState([]);

  const { from, to } = getRange(preset);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sum, items, tr, pts, invItems, saleTxns, forecastData] = await Promise.all([
        getDateRangeSummary(from, to),
        getTopItems(from, to, 5),
        getWeeklyTrend(7),
        getParties(),
        getInventoryItems(),
        getAllSaleTransactions(14),
        getCashFlowForecast(30),
      ]);
      setSummary(sum);
      setTopItems(items || []);
      setTrend(tr || []);
      setParties((pts || []).filter(p => (p.running_balance || 0) > 0).sort((a, b) => b.running_balance - a.running_balance));
      setForecast(forecastData || []);

      // ML reorder alerts
      const preds = predictAllItems(invItems || [], saleTxns || []);
      const urgencyOrder = { critical: 0, high: 1, medium: 2, good: 3, none: 4 };
      const alerts = (invItems || [])
        .map(item => ({ item, prediction: preds.get(item.item_name) }))
        .filter(({ prediction }) => prediction && ['critical', 'high', 'medium'].includes(prediction.urgency))
        .sort((a, b) => urgencyOrder[a.prediction.urgency] - urgencyOrder[b.prediction.urgency]);
      setReorderAlerts(alerts);
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => { load(); }, [load, refreshKey]);

  const handleExport = useCallback(async () => {
    setExporting(true);
    try {
      const txns = await getTransactions({ from, to, limit: 9999 });
      const dateStr = new Date().toISOString().slice(0, 10);
      exportLedgerCsv(txns, [], `khata-ledger-${dateStr}.csv`);
    } finally {
      setExporting(false);
    }
  }, [from, to]);

  const handleTallyExport = useCallback(async () => {
    setTallyExporting(true);
    try {
      const txns = await getTransactions({ from, to, limit: 9999 });
      const dateStr = new Date().toISOString().slice(0, 10);
      exportTallyCsv(txns, undefined, `tally-export-${dateStr}.csv`);
    } finally {
      setTallyExporting(false);
    }
  }, [from, to]);

  const maxTopItem = (topItems && topItems[0]?.total) || 1;
  const maxTrend = Math.max(...(trend || []).map(d => Math.max(d?.sales || 0, d?.purchases || 0)), 1);

  return (
    <div>
      {/* ── Page Header Banner ────────────────────────────── */}
      <div className="hero-banner" style={{ margin: 'var(--space-4)', marginBottom: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
          <div>
            <h1 style={{ color: 'white', fontSize: 'var(--text-xl)', fontWeight: 'var(--fw-extrabold)', display: 'flex', alignItems: 'center', gap: 'var(--space-2)', margin: 0 }}>
              <span>📊</span>
              <span>Financial Reports & GST</span>
            </h1>
            <p style={{ color: 'rgba(255,255,255,0.75)', fontSize: 'var(--text-xs)', marginTop: 4, fontWeight: 'var(--fw-medium)' }}>
              Profit & Loss, Sales analytics, and Tally ERP vouchers
            </p>
          </div>

          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            <button
              id="export-csv-btn"
              type="button"
              className="btn btn-sm"
              onClick={handleExport}
              disabled={exporting}
              style={{
                background: 'rgba(255,255,255,0.18)',
                color: 'white',
                border: '1px solid rgba(255,255,255,0.3)',
                borderRadius: 'var(--radius-full)',
                padding: '6px 14px',
                fontSize: 'var(--text-xs)',
                fontWeight: 'var(--fw-bold)',
                backdropFilter: 'blur(8px)',
              }}
            >
              {exporting ? <span className="spinner" style={{ width: 12, height: 12 }} /> : '📥 CSV Export'}
            </button>
            <button
              id="export-tally-btn"
              type="button"
              className="btn btn-sm"
              onClick={handleTallyExport}
              disabled={tallyExporting}
              style={{
                background: 'var(--color-accent)',
                color: 'white',
                border: 'none',
                borderRadius: 'var(--radius-full)',
                padding: '6px 14px',
                fontSize: 'var(--text-xs)',
                fontWeight: 'var(--fw-bold)',
                boxShadow: 'var(--shadow-accent)',
              }}
            >
              {tallyExporting ? <span className="spinner" style={{ width: 12, height: 12 }} /> : '📊 Tally Export'}
            </button>
          </div>
        </div>
      </div>

      <div className="page-content" style={{ paddingTop: 'var(--space-4)' }}>
        {/* ── Date Range Selector ────────────────────────── */}
        <div className="report-preset-row">
          {PRESETS.map(p => (
            <button
              key={p.key}
              id={`preset-${p.key}-btn`}
              type="button"
              className={`report-preset-btn ${preset === p.key ? 'active' : ''}`}
              onClick={() => setPreset(p.key)}
            >
              {p.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 'var(--space-12)' }}>
            <div className="spinner" style={{ width: 36, height: 36 }} />
          </div>
        ) : (
          <>
            {/* ── P&L Summary ──────────────────────────────── */}
            <div className="report-pnl-grid">
              <div className="stat-card cash-tonal" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <div className="stat-label">Total Sales</div>
                <div className="stat-value" style={{ fontSize: 'var(--text-2xl)' }}>{fmt(summary?.sales || 0)}</div>
                <div style={{ fontSize: 'var(--text-xs)', opacity: 0.7, marginTop: 4 }}>{summary?.txnCount || 0} transactions</div>
              </div>
              <div className="stat-card card-tonal" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <div className="stat-label">Purchases</div>
                <div className="stat-value" style={{ fontSize: 'var(--text-2xl)' }}>{fmt(summary?.purchases || 0)}</div>
              </div>
              <div className={`stat-card ${(summary?.netProfit || 0) >= 0 ? 'cash-tonal' : 'danger-tonal'} span-2`} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <div className="stat-label">Net Profit</div>
                <div className="stat-value" style={{ fontSize: 'var(--text-3xl)' }}>
                  {(summary?.netProfit || 0) >= 0 ? '+' : ''}{fmt(summary?.netProfit || 0)}
                </div>
                {(summary?.pendingDues || 0) > 0 && (
                  <div style={{ fontSize: 'var(--text-xs)', opacity: 0.9, marginTop: 4, fontWeight: 'var(--fw-medium)' }}>
                    ⏳ {fmt(summary?.pendingDues || 0)} pending dues
                  </div>
                )}
              </div>
            </div>

            {/* ── Payment Mode Breakdown ────────────────────── */}
            <div className="card mb-4">
              <div className="card-header">
                <h2 style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--fw-bold)', color: 'var(--color-text)' }}>
                  💳 Payment Mode Breakdown
                </h2>
              </div>
              <div className="card-body">
                {(['cash', 'upi', 'card']).map(mode => {
                  const maxMode = Math.max(summary?.byMode?.cash || 0, summary?.byMode?.upi || 0, summary?.byMode?.card || 0, 1);
                  const colors = { cash: 'var(--color-cash)', upi: 'var(--color-upi)', card: 'var(--color-card)' };
                  const labels = { cash: '💵 Cash', upi: '📲 UPI', card: '💳 Card' };
                  return (
                    <MiniBar
                      key={mode}
                      label={labels[mode]}
                      value={summary?.byMode?.[mode] || 0}
                      max={maxMode}
                      color={colors[mode]}
                    />
                  );
                })}
              </div>
            </div>

            {/* ── Weekly Trend Chart ────────────────────────── */}
            <div className="card mb-4">
              <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--fw-bold)', color: 'var(--color-text)' }}>
                  📈 7-Day Trend
                </h2>
                <div style={{ display: 'flex', gap: 'var(--space-3)', fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', alignItems: 'center' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--color-success)', display: 'inline-block' }} /> Sales
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--color-warning)', display: 'inline-block' }} /> Purchases
                  </span>
                </div>
              </div>
              <div className="card-body">
                <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'flex-end', height: 100 }}>
                  {trend.map(day => (
                    <TrendBar
                      key={day.date}
                      day={day.date}
                      sales={day.sales}
                      purchases={day.purchases}
                      maxVal={maxTrend}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* ── Top Items by Revenue ──────────────────────── */}
            {topItems.length > 0 && (
              <div className="card mb-4">
                <div className="card-header">
                  <h2 style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--fw-bold)', color: 'var(--color-text)' }}>
                    🏆 Top Items by Revenue
                  </h2>
                </div>
                <div className="card-body">
                  {topItems.map((item, i) => (
                    <MiniBar
                      key={item.item_name}
                      label={`#${i + 1} ${item.item_name}`}
                      value={item.total}
                      max={maxTopItem}
                      color={`hsl(${247 - i * 20}, 72%, ${50 + i * 5}%)`}
                      sub={`${item.count} sales`}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* ── Outstanding Dues ──────────────────────────── */}
            {parties.length > 0 && (
              <div className="card mb-4">
                <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h2 style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--fw-bold)', color: 'var(--color-text)' }}>
                    ⏳ Outstanding Dues
                  </h2>
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-danger)', fontWeight: 'var(--fw-semibold)' }}>
                    Total: {fmt(parties.reduce((s, p) => s + p.running_balance, 0))}
                  </span>
                </div>
                <div style={{ padding: 'var(--space-3) var(--space-5)' }}>
                  {parties.slice(0, 8).map((p, i) => (
                    <div key={p.id} style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      paddingBottom: 'var(--space-3)',
                      marginBottom: i < parties.length - 1 ? 'var(--space-3)' : 0,
                      borderBottom: i < Math.min(parties.length, 8) - 1 ? '1px solid var(--color-border)' : 'none',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                        <div style={{
                          width: 32, height: 32, borderRadius: 'var(--radius-full)',
                          background: 'var(--color-danger-ghost)', color: 'var(--color-danger)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontWeight: 'var(--fw-bold)', fontSize: 'var(--text-sm)',
                        }}>
                          {p.name.charAt(0).toUpperCase()}
                        </div>
                        <span style={{ fontWeight: 'var(--fw-semibold)', fontSize: 'var(--text-sm)' }}>{p.name}</span>
                      </div>
                      <span style={{ fontWeight: 'var(--fw-bold)', color: 'var(--color-danger)', fontSize: 'var(--text-sm)' }}>
                        {fmt(p.running_balance)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ── 🤖 ML Reorder Alerts ─────────────────────── */}
            {reorderAlerts.length > 0 && (
              <div className="card mb-4">
                <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h2 style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--fw-bold)', color: 'var(--color-text)' }}>
                    🤖 Restock Alerts
                  </h2>
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                    14-day ML prediction
                  </span>
                </div>
                <div style={{ padding: 'var(--space-3) var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                  {reorderAlerts.map(({ item, prediction }) => {
                    const cfg = URGENCY_CONFIG[prediction.urgency];
                    return (
                      <div key={item.id} className="reorder-alert-row" style={{ borderColor: cfg.color + '44', background: cfg.bg }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flex: 1, minWidth: 0 }}>
                          <span>{cfg.emoji}</span>
                          <span style={{ fontWeight: 'var(--fw-semibold)', fontSize: 'var(--text-sm)', color: 'var(--color-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.item_name}
                          </span>
                        </div>
                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          <div style={{ fontSize: 'var(--text-xs)', fontWeight: 'var(--fw-bold)', color: cfg.color }}>
                            {prediction.daysUntilEmpty < 1 ? '<1 day' : `~${Math.round(prediction.daysUntilEmpty)} days`}
                          </div>
                          <div style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>
                            Restock by {formatDate(prediction.predictedRestockDate)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ── 📈 30-Day Cash-Flow Forecast ─────────────── */}
            {forecast.length > 0 && (() => {
              const maxForecast = Math.max(...forecast.map(d => Math.max(d.projectedSales, d.projectedExpenses)), 1);
              const cumulativeNet = forecast.reduce((s, d) => s + d.netCashFlow, 0);
              const weeklySlices = [forecast.slice(0,7), forecast.slice(7,14), forecast.slice(14,21), forecast.slice(21,30)];
              return (
                <div className="card mb-4">
                  <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h2 style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--fw-bold)', color: 'var(--color-text)' }}>
                      🔮 30-Day Cash-Flow Forecast
                    </h2>
                    <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
                      <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>Based on 30-day avg</span>
                      <span style={{
                        fontSize: 'var(--text-xs)', fontWeight: 'var(--fw-bold)',
                        color: cumulativeNet >= 0 ? 'var(--color-success)' : 'var(--color-danger)',
                        background: cumulativeNet >= 0 ? 'var(--color-success-ghost, hsla(152,70%,50%,0.1))' : 'var(--color-danger-ghost)',
                        padding: '2px 8px', borderRadius: 'var(--radius-full)',
                      }}>
                        {cumulativeNet >= 0 ? '+' : ''}{fmt(cumulativeNet)} projected
                      </span>
                    </div>
                  </div>
                  <div className="card-body">
                    {/* Weekly summary rows */}
                    {weeklySlices.map((week, wi) => {
                      const wSales = week.reduce((s, d) => s + d.projectedSales, 0);
                      const wExp   = week.reduce((s, d) => s + d.projectedExpenses, 0);
                      const wNet   = wSales - wExp;
                      return (
                        <div key={wi} style={{
                          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                          padding: 'var(--space-2) 0',
                          borderBottom: wi < 3 ? '1px solid var(--color-border)' : 'none',
                        }}>
                          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', minWidth: 52 }}>
                            Week {wi + 1}
                          </span>
                          <div style={{ flex: 1, margin: '0 var(--space-3)' }}>
                            <div style={{ display: 'flex', gap: 2, height: 6, borderRadius: 3, overflow: 'hidden', background: 'var(--color-bg-muted)' }}>
                              <div style={{ flex: wSales, background: 'var(--color-success)', borderRadius: 3 }} />
                              <div style={{ flex: wExp, background: 'var(--color-warning)', borderRadius: 3 }} />
                            </div>
                          </div>
                          <span style={{
                            fontSize: 'var(--text-xs)', fontWeight: 'var(--fw-bold)',
                            color: wNet >= 0 ? 'var(--color-success)' : 'var(--color-danger)',
                            minWidth: 64, textAlign: 'right',
                          }}>
                            {wNet >= 0 ? '+' : ''}{fmt(wNet)}
                          </span>
                        </div>
                      );
                    })}

                    {/* Daily micro-bars (next 14 days) */}
                    <div style={{ marginTop: 'var(--space-4)' }}>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginBottom: 'var(--space-2)' }}>Next 14 days</div>
                      <div style={{ display: 'flex', gap: 2, alignItems: 'flex-end', height: 40 }}>
                        {forecast.slice(0, 14).map((day, i) => {
                          const pct = maxForecast > 0 ? (day.projectedSales / maxForecast) * 100 : 0;
                          const dayDate = new Date(day.date + 'T00:00:00');
                          const isWeekend = dayDate.getDay() === 0 || dayDate.getDay() === 6;
                          return (
                            <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                              <div style={{
                                width: '100%',
                                height: `${Math.max(pct, 8)}%`,
                                background: isWeekend
                                  ? 'var(--color-text-muted)'
                                  : day.netCashFlow >= 0 ? 'var(--color-success)' : 'var(--color-danger)',
                                borderRadius: '2px 2px 0 0',
                                opacity: isWeekend ? 0.5 : 0.8,
                                transition: 'height 0.4s ease',
                              }}
                                title={`${day.date}: Sales ${fmt(day.projectedSales)}, Exp ${fmt(day.projectedExpenses)}`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 'var(--space-4)', marginTop: 'var(--space-3)', fontSize: '10px', color: 'var(--color-text-muted)' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--color-success)', display: 'inline-block' }} /> Projected income</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--color-warning)', display: 'inline-block' }} /> Projected expenses</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--color-text-muted)', display: 'inline-block', opacity: 0.5 }} /> Weekend</span>
                    </div>
                    <p style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginTop: 'var(--space-2)', lineHeight: 1.5 }}>
                      ⚠️ Forecast is a projection based on your 30-day average. Actual results may vary.
                    </p>
                  </div>
                </div>
              );
            })()}

            {/* Empty state */}
            {summary?.txnCount === 0 && (
              <div className="empty-state" style={{ paddingTop: 'var(--space-8)' }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>
                </svg>
                <h3>No transactions found</h3>
                <p>Add entries in the Ledger tab to see reports here</p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
