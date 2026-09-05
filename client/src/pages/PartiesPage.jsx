import { useState, useEffect, useCallback } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { getParties, addParty, getPartyTransactions, getAllPartyTransactions, getAllPayments } from '../db/operations';
import { scoreCreditRisk, scoreAllCustomers, RISK_CONFIG } from '../utils/creditScorer';
import { useToast } from '../hooks/useToast';

const fmt = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

// ─── Credit Score Badge ───────────────────────────────────────
function CreditBadge({ score }) {
  if (!score || score.risk === 'unknown') {
    return (
      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', background: 'var(--color-bg-muted)', padding: '2px 8px', borderRadius: 'var(--radius-full)' }}>
        ⚪ No data
      </span>
    );
  }
  const cfg = RISK_CONFIG[score.risk];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}>
      <span style={{
        fontSize: 'var(--text-xs)', fontWeight: 'var(--fw-bold)',
        color: cfg.color, background: cfg.bg,
        padding: '2px 8px', borderRadius: 'var(--radius-full)',
      }}>
        {cfg.emoji} {score.score}/100
      </span>
      <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>{cfg.label}</span>
    </div>
  );
}

// ─── Score Gauge (arc-style, pure CSS/SVG) ────────────────────
function ScoreGauge({ score }) {
  if (!score || score.score === null) return null;
  const pct = score.score / 100;
  const cfg = RISK_CONFIG[score.risk];

  // SVG arc: semi-circle
  const r = 40, cx = 50, cy = 50;
  const startAngle = Math.PI;
  const endAngle   = Math.PI + pct * Math.PI;
  const x1 = cx + r * Math.cos(startAngle);
  const y1 = cy + r * Math.sin(startAngle);
  const x2 = cx + r * Math.cos(endAngle);
  const y2 = cy + r * Math.sin(endAngle);
  const largeArc = pct > 0.5 ? 1 : 0;

  return (
    <div style={{ textAlign: 'center', padding: 'var(--space-4) 0 var(--space-2)' }}>
      <div style={{ position: 'relative', width: 120, margin: '0 auto' }}>
        <svg viewBox="0 0 100 55" style={{ width: '100%', overflow: 'visible' }}>
          {/* Background arc */}
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none" stroke="var(--color-border)" strokeWidth="10" strokeLinecap="round"
          />
          {/* Score arc */}
          {pct > 0 && (
            <path
              d={`M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2}`}
              fill="none" stroke={cfg.color} strokeWidth="10" strokeLinecap="round"
            />
          )}
        </svg>
        <div style={{ position: 'absolute', bottom: 0, left: '50%', transform: 'translateX(-50%)', textAlign: 'center' }}>
          <div style={{ fontSize: 'var(--text-3xl)', fontWeight: 'var(--fw-extrabold)', color: cfg.color, lineHeight: 1 }}>
            {score.score}
          </div>
          <div style={{ fontSize: 'var(--text-xs)', color: cfg.color, fontWeight: 'var(--fw-semibold)' }}>
            {cfg.emoji} {cfg.label}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Party Card ───────────────────────────────────────────────
function PartyCard({ party, score, onClick }) {
  const bal = party.running_balance || 0;
  return (
    <div className="txn-item" onClick={onClick} style={{ cursor: 'pointer' }}>
      <div style={{
        width: 44, height: 44, borderRadius: 'var(--radius-full)', flexShrink: 0,
        background: 'var(--color-primary-ghost)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 'var(--text-lg)', fontWeight: 'var(--fw-bold)', color: 'var(--color-primary)',
      }}>
        {party.name[0].toUpperCase()}
      </div>
      <div className="txn-info">
        <div className="txn-item-name">{party.name}</div>
        {party.contact_info && <div className="txn-meta">📞 {party.contact_info}</div>}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
        {bal !== 0 ? (
          <>
            <div style={{ fontSize: 'var(--text-base)', fontWeight: 'var(--fw-bold)', color: bal > 0 ? 'var(--color-danger)' : 'var(--color-success)' }}>
              {bal > 0 ? '↑' : '↓'} ₹{Math.abs(bal).toLocaleString('en-IN')}
            </div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
              {bal > 0 ? 'Due' : 'Advance'}
            </div>
          </>
        ) : (
          <span className="status-badge paid">Clear</span>
        )}
        {/* Credit badge (only customers) */}
        {party.type === 'customer' && score && <CreditBadge score={score} />}
      </div>
    </div>
  );
}

// ─── Party Detail ─────────────────────────────────────────────
function PartyDetail({ party, detail, score, onBack }) {
  const bal  = party.running_balance || 0;
  const txns = detail?.txns || [];
  const [showBreakdown, setShowBreakdown] = useState(false);

  return (
    <div>
      {/* Header */}
      <div style={{ background: 'linear-gradient(135deg, hsl(247,72%,22%), hsl(247,72%,38%))', padding: 'var(--space-5) var(--space-4)' }}>
        <button type="button" onClick={onBack} style={{ color: 'hsla(0,0%,100%,0.7)', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 'var(--text-sm)', marginBottom: 'var(--space-3)', padding: 0 }}>
          ← Back
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
          <div style={{ width: 56, height: 56, borderRadius: 'var(--radius-full)', background: 'hsla(0,0%,100%,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 'var(--text-2xl)', fontWeight: 'var(--fw-bold)', color: 'white' }}>
            {party.name[0].toUpperCase()}
          </div>
          <div>
            <h2 style={{ color: 'white', fontWeight: 'var(--fw-bold)', fontSize: 'var(--text-xl)' }}>{party.name}</h2>
            {party.contact_info && <div style={{ color: 'hsla(0,0%,100%,0.7)', fontSize: 'var(--text-sm)' }}>📞 {party.contact_info}</div>}
          </div>
        </div>
        <div style={{ background: 'hsla(0,0%,100%,0.12)', borderRadius: 'var(--radius-md)', padding: 'var(--space-3) var(--space-4)' }}>
          <div style={{ color: 'hsla(0,0%,100%,0.7)', fontSize: 'var(--text-xs)', marginBottom: 4 }}>Running Balance</div>
          <div style={{ fontSize: 'var(--text-2xl)', fontWeight: 'var(--fw-extrabold)', color: bal > 0 ? 'hsl(38,90%,75%)' : 'hsl(152,70%,70%)' }}>
            {bal > 0 ? fmt(bal) + ' due' : bal < 0 ? fmt(-bal) + ' advance' : 'Clear ✓'}
          </div>
        </div>

        {/* WhatsApp Buttons */}
        {party.contact_info ? (
          <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-3)' }}>
            <a
              href={`https://wa.me/91${party.contact_info.replace(/\D/g, '')}?text=${encodeURIComponent(`Dear ${party.name},\n\nYour current balance with us is ${bal > 0 ? '₹' + bal + ' due' : bal < 0 ? '₹' + (-bal) + ' advance' : 'clear'}.\n\nThank you,\n- Bookyzy`)}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 'var(--space-2)',
                background: 'var(--color-bg-card)', color: 'hsl(142,70%,45%)', border: '1px solid hsl(142,70%,45%)',
                borderRadius: 'var(--radius-md)', padding: 'var(--space-2) var(--space-3)',
                fontWeight: 'var(--fw-bold)', fontSize: 'var(--text-sm)', textDecoration: 'none',
              }}
            >
              Share Balance
            </a>
            {bal > 0 && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await fetch('http://localhost:3001/api/whatsapp/send-reminder', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('token')}` },
                      body: JSON.stringify({ phone: party.contact_info, message: `Reminder: ₹${bal} is due.` })
                    });
                    if (res.ok) alert('Mock reminder sent via server!');
                  } catch (e) {
                    console.error(e);
                  }
                }}
                style={{
                  flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 'var(--space-2)',
                  background: 'hsl(142,70%,45%)', color: 'white', border: 'none', cursor: 'pointer',
                  borderRadius: 'var(--radius-md)', padding: 'var(--space-2) var(--space-3)',
                  fontWeight: 'var(--fw-bold)', fontSize: 'var(--text-sm)',
                  boxShadow: '0 2px 8px hsla(142,70%,40%,0.4)'
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/>
                </svg>
                Send Reminder
              </button>
            )}
          </div>
        ) : (
          bal > 0 && (
            <div style={{ marginTop: 'var(--space-3)', fontSize: 'var(--text-xs)', color: 'hsla(0,0%,100%,0.5)', textAlign: 'center' }}>
              Add phone number to enable WhatsApp sharing
            </div>
          )
        )}
      </div>

      <div className="page-content" style={{ paddingTop: 'var(--space-4)' }}>

        {/* ── Credit Score Card (customers only) ─────────── */}
        {party.type === 'customer' && score && (
          <div className="credit-score-card mb-4">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-2)' }}>
              <h3 style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--fw-bold)', color: 'var(--color-text)' }}>
                🤖 Credit Score
              </h3>
              <span style={{ fontSize: '10px', color: 'var(--color-text-muted)', background: 'var(--color-bg-muted)', padding: '2px 6px', borderRadius: 'var(--radius-full)' }}>
                {score.confidence !== 'none' ? `${score.confidence} confidence` : 'internal only'}
              </span>
            </div>

            {score.risk === 'unknown' ? (
              <div style={{ textAlign: 'center', padding: 'var(--space-4)', color: 'var(--color-text-muted)', fontSize: 'var(--text-sm)' }}>
                <div style={{ fontSize: '2rem', marginBottom: 'var(--space-2)' }}>⚪</div>
                {score.factors[0]}
              </div>
            ) : (
              <>
                <ScoreGauge score={score} />

                {/* Factor pills */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', marginTop: 'var(--space-3)' }}>
                  {score.factors.map((f, i) => (
                    <div key={i} style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-secondary)', display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                      <span style={{ color: RISK_CONFIG[score.risk].color }}>•</span> {f}
                    </div>
                  ))}
                </div>

                {/* Raw feature breakdown toggle */}
                <button
                  type="button"
                  onClick={() => setShowBreakdown(v => !v)}
                  style={{ fontSize: 'var(--text-xs)', color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer', padding: 'var(--space-2) 0', fontFamily: 'inherit', fontWeight: 'var(--fw-semibold)', marginTop: 'var(--space-2)' }}
                >
                  {showBreakdown ? '▲ Hide details' : '▼ Show feature breakdown'}
                </button>

                {showBreakdown && (
                  <div className="score-breakdown">
                    {[
                      { label: 'Payment Rate',    value: `${score.rawFeatures.payment_rate}%` },
                      { label: 'Pending Amount',  value: `${score.rawFeatures.pending_ratio}% unpaid` },
                      { label: 'Last Order',      value: `${score.rawFeatures.recency_days} days ago` },
                      { label: 'Frequency',       value: `${score.rawFeatures.txns_per_month}/month` },
                      { label: 'Avg Ticket',      value: fmt(score.rawFeatures.avg_ticket) },
                      { label: 'Total Txns',      value: score.rawFeatures.total_txns },
                    ].map(({ label, value }) => (
                      <div key={label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)', padding: 'var(--space-1) 0', borderBottom: '1px solid var(--color-border)' }}>
                        <span style={{ color: 'var(--color-text-muted)' }}>{label}</span>
                        <span style={{ fontWeight: 'var(--fw-semibold)', color: 'var(--color-text)' }}>{value}</span>
                      </div>
                    ))}
                    <p style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginTop: 'var(--space-2)', lineHeight: 1.5 }}>
                      ⚠️ For internal reference only. Not suitable for any lending decision without independent validation.
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ── Transaction History ─────────────────────────── */}
        <h3 className="section-title mb-3">Transaction History</h3>
        {txns.length === 0 ? (
          <div className="empty-state"><p>No transactions yet</p></div>
        ) : (
          <div className="txn-list">
            {txns.map(txn => (
              <div key={txn.id} className="txn-item">
                <div className={`txn-icon ${txn.type}`}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
                    {txn.type === 'sale'
                      ? <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
                      : <path d="m16 3 4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16"/>}
                  </svg>
                </div>
                <div className="txn-info">
                  <div className="txn-item-name">{txn.item_name}</div>
                  <div className="txn-meta">{txn.quantity} × ₹{txn.unit_price} · {txn.date}</div>
                </div>
                <div className={`txn-amount ${txn.type}`}>{txn.type === 'sale' ? '+' : '-'}{fmt(txn.total)}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────
export default function PartiesPage({ refreshKey }) {
  const { t } = useI18n();
  const toast  = useToast();
  const [parties,   setParties]   = useState([]);
  const [scores,    setScores]    = useState(new Map());
  const [tab,       setTab]       = useState('customer');
  const [selected,  setSelected]  = useState(null);
  const [detail,    setDetail]    = useState(null);
  const [partyScore,setPartyScore]= useState(null);
  const [showAdd,   setShowAdd]   = useState(false);
  const [newName,   setNewName]   = useState('');
  const [newPhone,  setNewPhone]  = useState('');
  const [saving,    setSaving]    = useState(false);

  const load = useCallback(async () => {
    const [all, allTxns, allPmts] = await Promise.all([
      getParties(),
      getAllPartyTransactions(),
      getAllPayments(),
    ]);
    setParties(all);
    const customers = all.filter(p => p.type === 'customer');
    setScores(scoreAllCustomers(customers, allTxns, allPmts));
  }, []);

  useEffect(() => { load(); }, [load, refreshKey]);

  const filtered = parties.filter(p => p.type === tab);
  const totalDue = filtered.reduce((s, p) => s + Math.max(0, p.running_balance || 0), 0);

  // Sort: high risk first for customers (visible in list)
  const riskOrder = { high: 0, medium: 1, low: 2, unknown: 3 };
  const sorted = tab === 'customer'
    ? [...filtered].sort((a, b) => {
        const sa = scores.get(a.id);
        const sb = scores.get(b.id);
        return (riskOrder[sa?.risk ?? 'unknown']) - (riskOrder[sb?.risk ?? 'unknown']);
      })
    : filtered;

  async function openDetail(party) {
    setSelected(party);
    const data = await getPartyTransactions(party.id);
    setDetail(data);
    if (party.type === 'customer') {
      setPartyScore(scores.get(party.id) || null);
    } else {
      setPartyScore(null);
    }
  }

  async function handleAddParty(e) {
    e.preventDefault();
    if (!newName.trim()) return;
    setSaving(true);
    try {
      const party = await addParty({ name: newName.trim(), type: tab, contact_info: newPhone || null });
      setParties(ps => [...ps, party]);
      setNewName(''); setNewPhone(''); setShowAdd(false);
      toast.success(`${tab === 'customer' ? 'Customer' : 'Supplier'} added!`);
    } catch {
      toast.error('Failed to add');
    } finally {
      setSaving(false);
    }
  }

  if (selected) {
    return (
      <PartyDetail
        party={selected}
        detail={detail}
        score={partyScore}
        onBack={() => { setSelected(null); setDetail(null); setPartyScore(null); }}
      />
    );
  }

  // Count risk tiers
  const highRisk   = [...scores.values()].filter(s => s.risk === 'high').length;
  const mediumRisk = [...scores.values()].filter(s => s.risk === 'medium').length;

  return (
    <div>
      {/* Header Banner */}
      <div className="hero-banner" style={{ margin: 'var(--space-4)', marginBottom: 0 }}>
        <h1 style={{ color: 'white', fontSize: 'var(--text-xl)', fontWeight: 'var(--fw-extrabold)', marginBottom: 'var(--space-3)', display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <span>👥</span>
          <span>{t('nav.parties')}</span>
        </h1>
        <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap', alignItems: 'center' }}>
          {totalDue > 0 && (
            <div style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-2) var(--space-4)', display: 'inline-flex', gap: 'var(--space-3)', alignItems: 'center' }}>
              <span style={{ color: 'rgba(255,255,255,0.75)', fontSize: 'var(--text-xs)', fontWeight: 'var(--fw-medium)' }}>Total customer due:</span>
              <span style={{ color: '#FEF08A', fontWeight: 'var(--fw-extrabold)', fontSize: 'var(--text-lg)' }}>{fmt(totalDue)}</span>
            </div>
          )}
          {/* Risk summary pills */}
          {tab === 'customer' && (highRisk > 0 || mediumRisk > 0) && (
            <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
              {highRisk > 0 && (
                <span style={{ background: 'rgba(239,68,68,0.25)', color: '#FCA5A5', borderRadius: 'var(--radius-full)', padding: '4px 12px', fontSize: 'var(--text-xs)', fontWeight: 'var(--fw-bold)', border: '1px solid rgba(239,68,68,0.3)' }}>
                  🔴 {highRisk} high risk
                </span>
              )}
              {mediumRisk > 0 && (
                <span style={{ background: 'rgba(245,158,11,0.25)', color: '#FDE047', borderRadius: 'var(--radius-full)', padding: '4px 12px', fontSize: 'var(--text-xs)', fontWeight: 'var(--fw-bold)', border: '1px solid rgba(245,158,11,0.3)' }}>
                  🟡 {mediumRisk} medium risk
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Material 3 Segmented Filter Tabs */}
      <div style={{ padding: 'var(--space-3) var(--space-4) 0' }}>
        <div style={{
          display: 'inline-flex',
          background: 'var(--color-bg-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-full)',
          padding: 3,
          width: '100%',
          boxShadow: 'var(--shadow-xs)'
        }}>
          {[['customer', '🛒 Customers'], ['supplier', '🚚 Suppliers']].map(([key, label]) => (
            <button
              key={key}
              id={`party-tab-${key}`}
              type="button"
              onClick={() => setTab(key)}
              style={{
                flex: 1,
                padding: '8px 16px',
                border: 'none',
                borderRadius: 'var(--radius-full)',
                background: tab === key ? 'var(--color-primary)' : 'transparent',
                color: tab === key ? 'white' : 'var(--color-text-secondary)',
                fontFamily: 'inherit',
                fontSize: 'var(--text-sm)',
                fontWeight: tab === key ? 'var(--fw-bold)' : 'var(--fw-medium)',
                cursor: 'pointer',
                transition: 'all var(--dur-base) var(--ease-spring)',
                boxShadow: tab === key ? 'var(--shadow-sm)' : 'none',
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="page-content" style={{ paddingTop: 'var(--space-4)' }}>
        {/* Add party form */}
        {showAdd ? (
          <form onSubmit={handleAddParty} className="card mb-4">
            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              <h3 style={{ fontSize: 'var(--text-base)', fontWeight: 'var(--fw-bold)' }}>
                Add {tab === 'customer' ? 'Customer' : 'Supplier'}
              </h3>
              <input id="new-party-name" type="text" className="form-input" placeholder="Name" value={newName}
                onChange={e => setNewName(e.target.value)} autoFocus required />
              <input id="new-party-phone" type="tel" inputMode="numeric" className="form-input" placeholder="Phone (optional)"
                value={newPhone} onChange={e => setNewPhone(e.target.value)} />
              <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
                <button id="save-party-btn" type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={saving || !newName.trim()}>
                  {saving ? <span className="spinner" /> : 'Save'}
                </button>
                <button type="button" className="btn btn-outline" onClick={() => { setShowAdd(false); setNewName(''); setNewPhone(''); }}>
                  Cancel
                </button>
              </div>
            </div>
          </form>
        ) : (
          <button id="add-party-btn" type="button" className="btn btn-outline btn-full mb-4"
            onClick={() => setShowAdd(true)}
            style={{ borderStyle: 'dashed', gap: 'var(--space-2)' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/>
              <circle cx="9" cy="7" r="4"/>
              <line x1="19" x2="19" y1="8" y2="14"/>
              <line x1="22" x2="16" y1="11" y2="11"/>
            </svg>
            Add {tab === 'customer' ? 'Customer' : 'Supplier'}
          </button>
        )}

        {/* Party list */}
        {sorted.length === 0 ? (
          <div className="empty-state">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
              <circle cx="9" cy="7" r="4"/>
            </svg>
            <h3>No {tab}s yet</h3>
            <p>Add a {tab} to start tracking their balance</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {sorted.map(party => (
              <PartyCard
                key={party.id}
                party={party}
                score={party.type === 'customer' ? scores.get(party.id) : null}
                onClick={() => openDetail(party)}
              />
            ))}
          </div>
        )}

        {/* Credit score disclaimer */}
        {tab === 'customer' && sorted.length > 0 && (
          <p style={{ fontSize: '10px', color: 'var(--color-text-muted)', textAlign: 'center', marginTop: 'var(--space-5)', lineHeight: 1.5 }}>
            🤖 Credit scores are for internal reference only · Not for lending decisions · Accuracy improves with more data
          </p>
        )}
      </div>
    </div>
  );
}
