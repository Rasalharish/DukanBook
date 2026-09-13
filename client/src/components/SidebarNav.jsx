import { NavLink } from 'react-router-dom';
import { useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import SmsIngestSetupModal from './SmsIngestSetupModal';
import WhatsAppSettingsModal from './WhatsAppSettingsModal';
import InvoiceModal from './InvoiceModal';
import { usePermission, PERMISSIONS } from '../hooks/usePermission';

const NAV_ITEMS = [
  {
    to: '/',
    labelKey: 'nav.home',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
        <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
        <polyline points="9 22 9 12 15 12 15 22"/>
      </svg>
    ),
  },
  {
    to: '/ledger',
    labelKey: 'nav.transactions',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
        <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/>
        <rect width="6" height="4" x="9" y="3" rx="1"/>
        <line x1="9" x2="15" y1="12" y2="12"/>
        <line x1="9" x2="15" y1="16" y2="16"/>
      </svg>
    ),
  },
  {
    to: '/parties',
    labelKey: 'nav.parties',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
        <circle cx="9" cy="7" r="4"/>
        <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
        <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
      </svg>
    ),
  },
  {
    to: '/inventory',
    labelKey: 'nav.inventory',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
        <polyline points="3.27 6.96 12 12.01 20.73 6.96"/>
        <line x1="12" x2="12" y1="22.08" y2="12"/>
      </svg>
    ),
  },
  {
    to: '/reports',
    labelKey: 'nav.reports',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
        <line x1="18" x2="18" y1="20" y2="10"/>
        <line x1="12" x2="12" y1="20" y2="4"/>
        <line x1="6"  x2="6"  y1="20" y2="14"/>
        <line x1="2"  x2="22" y1="20" y2="20"/>
      </svg>
    ),
  },
  {
    to: '/chat',
    labelKey: 'nav.chat',
    isAI: true,
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
        <circle cx="12" cy="10" r="1" fill="currentColor"/>
        <circle cx="8" cy="10" r="1" fill="currentColor"/>
        <circle cx="16" cy="10" r="1" fill="currentColor"/>
      </svg>
    ),
  },
];

export default function SidebarNav({ onAddEntry }) {
  const { t, lang, switchLang } = useI18n();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [showSmsSetup,  setShowSmsSetup]  = useState(false);
  const [showWaSetup,   setShowWaSetup]   = useState(false);
  const [showInvoice,   setShowInvoice]   = useState(false);

  const canManageStores = usePermission(PERMISSIONS.MANAGE_STORES);
  const canManageStaff = usePermission(PERMISSIONS.MANAGE_STAFF);
  const canViewLogs = usePermission(PERMISSIONS.VIEW_AUDIT_LOGS);

  return (
    <>
    <aside className="sidebar-nav">
      <div className="sidebar-logo">
        <div className="sidebar-logo-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
            <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
          </svg>
        </div>
        <div className="sidebar-logo-text">{t('app_name') || 'Bookyzy'}</div>
      </div>

      <div className="sidebar-section-label">Menu</div>
      
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {NAV_ITEMS.map(item => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) => `sidebar-item ${isActive ? 'active' : ''}`}
            style={item.isAI ? { background: 'var(--color-primary-tonal)', color: 'var(--color-primary)', fontWeight: 700, borderRadius: 'var(--radius-md)' } : {}}
          >
            {item.icon}
            {t(item.labelKey)}
            {item.isAI && <span style={{ marginLeft: 'auto', fontSize: 9, background: 'var(--color-primary)', color: 'white', padding: '2px 6px', borderRadius: 10, fontWeight: 700 }}>AI</span>}
          </NavLink>
        ))}
      </div>

      <button className="sidebar-add-btn" onClick={onAddEntry}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="20" height="20">
          <line x1="12" x2="12" y1="5" y2="19"/>
          <line x1="5"  x2="19" y1="12" y2="12"/>
        </svg>
        {t('home.add_entry') || 'Add Entry'}
      </button>

      <div className="sidebar-spacer" />

      {/* Management Section (Role-Gated) */}
      {(canManageStores || canManageStaff || canViewLogs) && (
        <>
          <div className="sidebar-section-label" style={{ marginTop: 'var(--space-4)' }}>Management</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 'var(--space-2)' }}>
            {canManageStores && (
              <NavLink to="/stores" className={({ isActive }) => `sidebar-item ${isActive ? 'active' : ''}`}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                  <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
                  <polyline points="9 22 9 12 15 12 15 22"></polyline>
                </svg>
                Stores
              </NavLink>
            )}
            {canManageStaff && (
              <NavLink to="/staff" className={({ isActive }) => `sidebar-item ${isActive ? 'active' : ''}`}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                  <circle cx="9" cy="7" r="4"></circle>
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                  <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
                </svg>
                Staff
              </NavLink>
            )}
            {canViewLogs && (
              <NavLink to="/audit-logs" className={({ isActive }) => `sidebar-item ${isActive ? 'active' : ''}`}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                  <polyline points="14 2 14 8 20 8"></polyline>
                  <line x1="16" x2="8" y1="13" y2="13"></line>
                  <line x1="16" x2="8" y1="17" y2="17"></line>
                  <polyline points="10 9 9 9 8 9"></polyline>
                </svg>
                Audit Logs
              </NavLink>
            )}
          </div>
        </>
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 'var(--space-2)', padding: '0 var(--space-2)' }}>
        <div className="sidebar-section-label" style={{ margin: 0, padding: 0 }}>Settings</div>
        {/* Theme Toggle Button */}
        <button
          className="theme-toggle-btn"
          onClick={toggleTheme}
          title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} mode`}
          style={{ width: 32, height: 32, fontSize: 'var(--text-xs)' }}
        >
          {theme === 'dark' ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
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
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          )}
        </button>
      </div>
      
      <div style={{ padding: '0 var(--space-2)', marginBottom: 'var(--space-4)' }}>
        <select 
          value={lang} 
          onChange={(e) => switchLang(e.target.value)}
          style={{
            width: '100%',
            padding: '8px 12px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--color-bg-muted)',
            border: '1px solid var(--color-border)',
            color: 'var(--color-text)',
            fontSize: 'var(--text-sm)',
            fontFamily: 'inherit',
            cursor: 'pointer'
          }}
        >
          <option value="en">English</option>
          <option value="hi">हिंदी (Hindi)</option>
          <option value="ta">தமிழ் (Tamil)</option>
          <option value="ml">മലയാളം (Malayalam)</option>
        </select>
      </div>

      {/* Invoice Generator */}
      <button
        className="sidebar-item"
        onClick={() => setShowInvoice(true)}
        style={{ color: 'hsl(247,72%,45%)', fontWeight: 700 }}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
          <polyline points="14 2 14 8 20 8"/>
          <line x1="16" x2="8" y1="13" y2="13"/>
          <line x1="16" x2="8" y1="17" y2="17"/>
          <polyline points="10 9 9 9 8 9"/>
        </svg>
        New Invoice
        <span style={{ marginLeft: 'auto', fontSize: 9, background: 'hsl(247,72%,38%)', color: 'white', padding: '2px 6px', borderRadius: 10, fontWeight: 700 }}>NEW</span>
      </button>

      {/* Auto SMS Setup */}
      <button
        className="sidebar-item"
        onClick={() => setShowSmsSetup(true)}
        style={{ color: 'hsl(247,72%,45%)' }}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
        </svg>
        Auto SMS Setup
      </button>

      {/* WhatsApp Integration */}
      <button
        className="sidebar-item"
        onClick={() => setShowWaSetup(true)}
        style={{ color: 'hsl(142,70%,45%)' }}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/>
        </svg>
        WhatsApp Integration
      </button>

      <button className="sidebar-item" onClick={logout} style={{ color: 'var(--color-danger)' }}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
        Logout
      </button>

      <div className="sidebar-footer">
        <div>{user?.shop_name || 'My Shop'}</div>
        <div style={{ opacity: 0.6 }}>{user?.phone}</div>
      </div>
    </aside>

    {showSmsSetup  && <SmsIngestSetupModal onClose={() => setShowSmsSetup(false)} />}
    {showWaSetup   && <WhatsAppSettingsModal onClose={() => setShowWaSetup(false)} />}
    {showInvoice   && <InvoiceModal onClose={() => setShowInvoice(false)} />}
  </>);
}
