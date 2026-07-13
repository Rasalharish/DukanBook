import { useEffect, useState, useCallback } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../context/AuthContext';
import { getTodaySummary, getTransactions } from '../db/operations';

const fmt = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

function SyncBadge() {
  const { t } = useI18n();
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on  = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  return (
    <div className={`sync-badge ${online ? 'online' : 'offline'}`}>
      <div className="sync-dot" />
      {online ? t('sync.online') : t('sync.offline')}
    </div>
  );
}

export default function HomePage({ refreshKey, onAddEntry }) {
  const { t, lang, switchLang } = useI18n();
  const { user } = useAuth();
  const [summary, setSummary] = useState({ sales: 0, purchases: 0, pendingDues: 0, byMode: { cash: 0, upi: 0, card: 0 }, count: 0 });
  const [recent,  setRecent]  = useState([]);
  const [loading, setLoading] = useState(true);

  const [langOpen, setLangOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sum, txns] = await Promise.all([
        getTodaySummary(),
        getTransactions({ limit: 5 }),
      ]);
      setSummary(sum);
      setRecent(txns);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load, refreshKey]);

  const shopName = user?.shop_name || 'Your Shop';
  const hr = new Date().getHours();
  const greeting = hr < 12 ? 'Good morning ☀️' : hr < 17 ? 'Good afternoon 🌤️' : 'Good evening 🌙';

  const langNames = { en: 'English', hi: 'हिंदी', ta: 'தமிழ்', ml: 'മലയാളം' };

  return (
    <div>
      {/* Hero Banner */}
      <div className="hero-banner" style={{ margin: 'var(--space-4)', marginBottom: 0 }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 'var(--space-4)' }}>
          <div>
            <div className="hero-greeting">{t('home.greeting') || greeting}</div>
            <div className="hero-name">{shopName}</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 'var(--space-2)' }}>
            
            {/* Custom Language Dropdown */}
            <div style={{ position: 'relative' }}>
              <button 
                onClick={() => setLangOpen(!langOpen)}
                style={{
                  background: 'hsla(0,0%,100%,0.15)', color: 'white',
                  border: 'none', borderRadius: 'var(--radius-sm)',
                  padding: '4px 10px', fontSize: 'var(--text-xs)',
                  fontWeight: 'var(--fw-semibold)', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', gap: 4
                }}
              >
                🌍 {langNames[lang] || 'English'} ▾
              </button>
              
              {langOpen && (
                <div style={{
                  position: 'absolute', top: '100%', right: 0, marginTop: 4,
                  background: 'var(--color-bg-card)', borderRadius: 'var(--radius-md)',
                  boxShadow: 'var(--shadow-lg)', border: '1px solid var(--color-border)',
                  overflow: 'hidden', zIndex: 50, minWidth: 100
                }}>
                  {Object.entries(langNames).map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => { switchLang(key); setLangOpen(false); }}
                      style={{
                        display: 'block', width: '100%', textDecoration: 'none',
                        padding: '8px 16px', fontSize: 'var(--text-sm)',
                        color: lang === key ? 'var(--color-primary)' : 'var(--color-text)',
                        background: lang === key ? 'var(--color-primary-ghost)' : 'transparent',
                        border: 'none', textAlign: 'left', fontWeight: lang === key ? 'var(--fw-bold)' : 'var(--fw-medium)',
                        cursor: 'pointer'
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <SyncBadge />
          </div>
        </div>
        <div className="hero-stats">
          <div className="hero-stat">
            <div className="hero-stat-label">{t('home.today_sales')}</div>
            <div className="hero-stat-value">{loading ? '…' : fmt(summary.sales)}</div>
            {summary.count > 0 && <div style={{ color: 'hsla(0,0%,100%,0.6)', fontSize: 'var(--text-xs)', marginTop: 2 }}>{summary.count} {t('home.entries') || 'entries'}</div>}
          </div>
          <div className="hero-stat">
            <div className="hero-stat-label">{t('home.pending_dues')}</div>
            <div className="hero-stat-value" style={{ color: summary.pendingDues > 0 ? 'hsl(38,90%,80%)' : 'inherit' }}>
              {loading ? '…' : fmt(summary.pendingDues)}
            </div>
          </div>
        </div>
      </div>

      <div className="page-content">
        {/* Payment Mode Breakdown */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 'var(--space-3)', marginBottom: 'var(--space-5)' }}>
          {[
            { mode: 'cash', label: t('home.cash'), icon: '💵', cls: 'success' },
            { mode: 'upi',  label: t('home.upi'),  icon: '📲', cls: 'primary' },
            { mode: 'card', label: t('home.card'), icon: '💳', cls: 'warning' },
          ].map(({ mode, label, icon, cls }) => (
            <div key={mode} className={`stat-card ${cls}`}>
              <div className="stat-label">{icon} {label}</div>
              <div className="stat-value" style={{ fontSize: 'var(--text-lg)' }}>
                {loading ? '…' : fmt(summary.byMode[mode] || 0)}
              </div>
            </div>
          ))}
        </div>

        {/* Quick Add Button */}
        <button
          id="quick-add-btn"
          type="button"
          className="btn btn-accent btn-full mb-5"
          style={{ padding: 'var(--space-4)', fontSize: 'var(--text-base)', borderRadius: 'var(--radius-lg)' }}
          onClick={onAddEntry}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <line x1="12" x2="12" y1="5" y2="19"/>
            <line x1="5"  x2="19" y1="12" y2="12"/>
          </svg>
          {t('home.add_entry')}
        </button>

        {/* Recent Transactions */}
        <div className="section-header">
          <span className="section-title">{t('home.recent_transactions')}</span>
        </div>

        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 'var(--space-8)' }}>
            <div className="spinner" style={{ width: 32, height: 32 }} />
          </div>
        ) : recent.length === 0 ? (
          <div className="empty-state">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/>
              <rect width="6" height="4" x="9" y="3" rx="1"/>
            </svg>
            <h3>No entries today</h3>
            <p>Tap the + button to add your first entry</p>
          </div>
        ) : (
          <div className="txn-list">
            {recent.map(txn => (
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
                  <div className="txn-meta">
                    {txn.quantity} × ₹{txn.unit_price}
                    {txn.date && <span> · {txn.date === new Date().toISOString().slice(0,10) ? 'Today' : txn.date}</span>}
                  </div>
                </div>
                <div className={`txn-amount ${txn.type}`}>
                  {txn.type === 'sale' ? '+' : '-'}{fmt(txn.total)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
