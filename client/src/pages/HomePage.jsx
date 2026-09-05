import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../hooks/useToast';
import { getTodaySummary, getTransactions, addTransaction } from '../db/operations';
import InvoiceModal from '../components/InvoiceModal';
import OcrImportModal from '../components/OcrImportModal';
import SmsIngestSetupModal from '../components/SmsIngestSetupModal';
import WhatsAppSettingsModal from '../components/WhatsAppSettingsModal';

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
  const navigate = useNavigate();
  const toast = useToast();
  const { t, lang, switchLang } = useI18n();
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [summary, setSummary] = useState({ sales: 0, purchases: 0, pendingDues: 0, byMode: { cash: 0, upi: 0, card: 0 }, count: 0 });
  const [recent,  setRecent]  = useState([]);
  const [loading, setLoading] = useState(true);
  const [langOpen, setLangOpen] = useState(false);

  // Modals state for quick action grid
  const [showInvoice,  setShowInvoice]  = useState(false);
  const [showOcr,      setShowOcr]      = useState(false);
  const [showSmsSetup, setShowSmsSetup] = useState(false);
  const [showWaSetup,  setShowWaSetup]  = useState(false);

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

  const handleOcrImport = async (items) => {
    if (!items || items.length === 0) return;
    try {
      const today = new Date().toISOString().slice(0, 10);
      for (const item of items) {
        await addTransaction({
          type: 'purchase',
          item_name: item.name || 'Scanned Receipt Item',
          quantity: item.quantity || 1,
          unit_price: item.price || 0,
          payment_mode: 'cash',
          payment_status: 'paid',
          date: today,
          notes: 'Imported via OCR Scan',
        });
      }
      toast.success(`${items.length} items added from bill!`);
      load();
    } catch {
      toast.error('Failed to save scanned items');
    }
  };

  const shopName = user?.shop_name || 'Your Shop';
  const hr = new Date().getHours();
  const greeting = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const initial = shopName.trim().charAt(0).toUpperCase() || 'D';

  const langNames = { en: 'English', hi: 'हिंदी', ta: 'தமிழ்', ml: 'മലയാളം' };

  return (
    <div>
      {/* ─── Modern Hero Banner (Material 3 Elevation) ──────── */}
      <div className="hero-banner" style={{ margin: 'var(--space-4)', marginBottom: 0 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--space-3)', marginBottom: 'var(--space-5)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
            <div style={{
              width: 52, height: 52,
              borderRadius: 'var(--radius-lg)',
              background: 'linear-gradient(135deg, rgba(255,255,255,0.3), rgba(255,255,255,0.1))',
              backdropFilter: 'blur(10px)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'white', fontWeight: 'var(--fw-extrabold)', fontSize: 'var(--text-2xl)',
              boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
              border: '1.5px solid rgba(255,255,255,0.35)',
              flexShrink: 0
            }}>
              {initial}
            </div>
            <div>
              <div className="hero-greeting" style={{ fontSize: 'var(--text-xs)', fontWeight: 'var(--fw-medium)', opacity: 0.85 }}>
                {t('home.greeting') || greeting}
              </div>
              <div className="hero-name" style={{ fontSize: 'var(--text-xl)', fontWeight: 'var(--fw-extrabold)', margin: 0, letterSpacing: '-0.01em' }}>
                {shopName}
              </div>
            </div>
          </div>

          {/* Top Controls: Theme Toggle, Language, Sync */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            {/* Theme Toggle Button */}
            <button
              className="theme-toggle-btn"
              onClick={toggleTheme}
              title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} mode`}
              aria-label="Toggle Theme"
              style={{
                background: 'rgba(255,255,255,0.18)',
                color: 'white',
                border: '1px solid rgba(255,255,255,0.25)',
                width: 36, height: 36
              }}
            >
              {theme === 'dark' ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
                  <circle cx="12" cy="12" r="5" />
                  <line x1="12" y1="1" x2="12" y2="3" />
                  <line x1="12" y1="21" x2="12" y2="23" />
                  <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                  <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                  <line x1="1" y1="12" x2="3" y2="12" />
                  <line x1="21" y1="12" x2="23" y2="12" />
                  <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                  <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
            </button>

            {/* Custom Language Dropdown */}
            <div style={{ position: 'relative' }}>
              <button 
                onClick={() => setLangOpen(!langOpen)}
                style={{
                  background: 'rgba(255,255,255,0.18)', color: 'white',
                  border: '1px solid rgba(255,255,255,0.25)', borderRadius: 'var(--radius-full)',
                  padding: '6px 12px', fontSize: 'var(--text-xs)',
                  fontWeight: 'var(--fw-bold)', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', gap: 4
                }}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="14" height="14">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="2" y1="12" x2="22" y2="12" />
                  <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                </svg>
                {langNames[lang] || 'English'} ▾
              </button>
              
              {langOpen && (
                <div style={{
                  position: 'absolute', top: '100%', right: 0, marginTop: 6,
                  background: 'var(--color-bg-card)', borderRadius: 'var(--radius-md)',
                  boxShadow: 'var(--shadow-xl)', border: '1px solid var(--color-border)',
                  overflow: 'hidden', zIndex: 50, minWidth: 120
                }}>
                  {Object.entries(langNames).map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => { switchLang(key); setLangOpen(false); }}
                      style={{
                        display: 'block', width: '100%', textDecoration: 'none',
                        padding: '10px 16px', fontSize: 'var(--text-sm)',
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

        {/* Hero Quick Stat Metrics */}
        <div className="hero-stats">
          <div className="hero-stat" style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-4)' }}>
            <div className="hero-stat-label" style={{ opacity: 0.85, fontSize: 'var(--text-xs)' }}>{t('home.today_sales')}</div>
            <div className="hero-stat-value" style={{ fontSize: 'var(--text-2xl)', fontWeight: 'var(--fw-extrabold)', marginTop: 2 }}>{loading ? '…' : fmt(summary.sales)}</div>
            {summary.count > 0 && <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: 'var(--text-xs)', marginTop: 4, fontWeight: 'var(--fw-medium)' }}>{summary.count} {t('home.entries') || 'entries today'}</div>}
          </div>

          <div className="hero-stat" style={{
            background: summary.pendingDues > 0 ? 'rgba(245,158,11,0.22)' : 'rgba(255,255,255,0.12)',
            border: summary.pendingDues > 0 ? '1px solid rgba(245,158,11,0.45)' : '1px solid rgba(255,255,255,0.2)',
            borderRadius: 'var(--radius-lg)', padding: 'var(--space-4)'
          }}>
            <div className="hero-stat-label" style={{ opacity: 0.85, fontSize: 'var(--text-xs)' }}>{t('home.pending_dues')}</div>
            <div className="hero-stat-value" style={{
              color: summary.pendingDues > 0 ? '#FEF08A' : 'inherit',
              fontSize: 'var(--text-2xl)', fontWeight: 'var(--fw-extrabold)', marginTop: 2
            }}>
              {loading ? '…' : fmt(summary.pendingDues)}
            </div>
            <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: 'var(--text-xs)', marginTop: 4, fontWeight: 'var(--fw-medium)' }}>
              {summary.pendingDues > 0 ? 'Customer Credit' : 'All clear'}
            </div>
          </div>
        </div>
      </div>

      <div className="page-content" style={{ paddingTop: 'var(--space-5)' }}>
        {/* ─── Pinterest Quick Actions Grid ────────────────────── */}
        <div className="section-header" style={{ marginBottom: 'var(--space-3)' }}>
          <span className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
            </svg>
            Quick Actions
          </span>
          <span className="section-action" onClick={onAddEntry}>+ Add Transaction</span>
        </div>

        <div className="quick-action-grid">
          {/* 1. New Invoice */}
          <div className="quick-action-tile" onClick={() => setShowInvoice(true)}>
            <span className="tile-badge" style={{ background: 'var(--color-primary-tonal)', color: 'var(--color-primary)' }}>New</span>
            <div className="tile-icon-wrap" style={{ background: 'var(--color-primary-tonal)' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
                <polyline points="10 9 9 9 8 9" />
              </svg>
            </div>
            <div className="tile-title">Invoice</div>
            <div className="tile-subtitle">Bill & Share</div>
          </div>

          {/* 2. Reports & GST */}
          <div className="quick-action-tile" onClick={() => navigate('/reports')}>
            <div className="tile-icon-wrap" style={{ background: 'var(--color-cash-tonal)' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
                <line x1="18" y1="20" x2="18" y2="10" />
                <line x1="12" y1="20" x2="12" y2="4" />
                <line x1="6" y1="20" x2="6" y2="14" />
              </svg>
            </div>
            <div className="tile-title">Reports</div>
            <div className="tile-subtitle">GST & Tally</div>
          </div>

          {/* 3. Scan Bill (OCR) */}
          <div className="quick-action-tile" onClick={() => setShowOcr(true)}>
            <span className="tile-badge" style={{ background: 'var(--color-card-tonal)', color: 'var(--color-accent)' }}>AI</span>
            <div className="tile-icon-wrap" style={{ background: 'var(--color-card-tonal)' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
            </div>
            <div className="tile-title">Scan Bill</div>
            <div className="tile-subtitle">Camera OCR</div>
          </div>

          {/* 4. Voice Ingest */}
          <div className="quick-action-tile" onClick={onAddEntry}>
            <div className="tile-icon-wrap" style={{ background: 'var(--color-upi-tonal)' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                <line x1="12" y1="19" x2="12" y2="23" />
                <line x1="8" y1="23" x2="16" y2="23" />
              </svg>
            </div>
            <div className="tile-title">Voice Entry</div>
            <div className="tile-subtitle">Hands-free</div>
          </div>

          {/* 5. WhatsApp Khata */}
          <div className="quick-action-tile" onClick={() => setShowWaSetup(true)}>
            <div className="tile-icon-wrap" style={{ background: 'var(--color-cash-tonal)' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
                <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
              </svg>
            </div>
            <div className="tile-title">WhatsApp</div>
            <div className="tile-subtitle">Dues Reminder</div>
          </div>

          {/* 6. Auto SMS Ingest */}
          <div className="quick-action-tile" onClick={() => setShowSmsSetup(true)}>
            <div className="tile-icon-wrap" style={{ background: 'var(--color-primary-tonal)' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                <polyline points="22,6 12,13 2,6" />
              </svg>
            </div>
            <div className="tile-title">Auto SMS</div>
            <div className="tile-subtitle">Bank Sync</div>
          </div>
        </div>

        {/* ─── Payment Mode Breakdown (Material 3 Tonal Cards) ── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 'var(--space-3)', marginBottom: 'var(--space-6)' }}>
          {[
            { mode: 'cash', label: t('home.cash'), icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20"><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2" /><path d="M6 12h.01M18 12h.01" /></svg>, tonalCls: 'cash-tonal' },
            { mode: 'upi',  label: t('home.upi'),  icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20"><rect x="5" y="2" width="14" height="20" rx="2" ry="2" /><line x1="12" y1="18" x2="12.01" y2="18" /></svg>, tonalCls: 'upi-tonal' },
            { mode: 'card', label: t('home.card'), icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20"><rect x="1" y="4" width="22" height="16" rx="2" ry="2" /><line x1="1" y1="10" x2="23" y2="10" /></svg>, tonalCls: 'card-tonal' },
          ].map(({ mode, label, icon, tonalCls }) => (
            <div key={mode} className={`stat-card ${tonalCls}`}>
              <div className="stat-label">
                <span>{icon}</span>
                <span>{label}</span>
              </div>
              <div className="stat-value" style={{ fontSize: 'var(--text-lg)' }}>
                {loading ? '…' : fmt(summary.byMode[mode] || 0)}
              </div>
            </div>
          ))}
        </div>

        {/* ─── Primary Quick Add CTA ──────────────────────────── */}
        <button
          id="quick-add-btn"
          type="button"
          className="btn btn-accent btn-full mb-6"
          style={{
            padding: 'var(--space-4)',
            fontSize: 'var(--text-base)',
            borderRadius: 'var(--radius-lg)',
            boxShadow: 'var(--shadow-accent)',
          }}
          onClick={onAddEntry}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <line x1="12" x2="12" y1="5" y2="19"/>
            <line x1="5"  x2="19" y1="12" y2="12"/>
          </svg>
          {t('home.add_entry')}
        </button>

        {/* ─── Recent Transactions (Pinterest/M3 Cards) ────────── */}
        <div className="section-header">
          <span className="section-title">{t('home.recent_transactions')}</span>
          <span className="section-action" onClick={() => navigate('/ledger')}>View All ➔</span>
        </div>

        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 'var(--space-8)' }}>
            <div className="spinner" style={{ width: 32, height: 32 }} />
          </div>
        ) : recent.length === 0 ? (
          <div className="card" style={{ padding: 'var(--space-8)', textAlign: 'center' }}>
            <div style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-4)', display: 'flex', justifyContent: 'center' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" width="48" height="48">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
                <polyline points="10 9 9 9 8 9" />
              </svg>
            </div>
            <h3 style={{ fontSize: 'var(--text-base)', fontWeight: 'var(--fw-bold)' }}>No entries today</h3>
            <p style={{ color: 'var(--color-text-muted)', fontSize: 'var(--text-sm)', marginTop: 4 }}>Tap the button above to record your first sale or expense</p>
          </div>
        ) : (
          <div className="txn-list">
            {recent.map(txn => (
              <div key={txn.id} className="txn-item" onClick={() => navigate('/ledger')}>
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
                    <span>{txn.quantity} × ₹{txn.unit_price}</span>
                    <span className={`mode-badge ${txn.payment_mode || 'cash'}`}>
                      {txn.payment_mode || 'cash'}
                    </span>
                    {txn.date && <span>· {txn.date === new Date().toISOString().slice(0,10) ? 'Today' : txn.date}</span>}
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

      {/* Quick Action Modals */}
      {showInvoice  && <InvoiceModal onClose={() => setShowInvoice(false)} />}
      {showOcr      && <OcrImportModal open={showOcr} onClose={() => setShowOcr(false)} onImport={handleOcrImport} />}
      {showSmsSetup && <SmsIngestSetupModal onClose={() => setShowSmsSetup(false)} />}
      {showWaSetup  && <WhatsAppSettingsModal onClose={() => setShowWaSetup(false)} />}
    </div>
  );
}

