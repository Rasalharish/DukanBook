import { NavLink } from 'react-router-dom';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../context/AuthContext';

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
];

export default function SidebarNav({ onAddEntry }) {
  const { t, lang, switchLang } = useI18n();
  const { user, logout } = useAuth();

  return (
    <aside className="sidebar-nav">
      <div className="sidebar-logo">
        <div className="sidebar-logo-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
            <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
          </svg>
        </div>
        <div className="sidebar-logo-text">{t('app_name') || 'DukanBook'}</div>
      </div>

      <div className="sidebar-section-label">Menu</div>
      
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {NAV_ITEMS.map(item => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) => `sidebar-item ${isActive ? 'active' : ''}`}
          >
            {item.icon}
            {t(item.labelKey)}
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

      <div className="sidebar-section-label" style={{ marginTop: 'var(--space-6)' }}>Settings</div>
      
      <div className="lang-switcher" style={{ margin: 'var(--space-2) 0 var(--space-4) var(--space-2)' }}>
        <button className={`lang-btn ${lang === 'en' ? 'active' : ''}`} onClick={() => switchLang('en')}>EN</button>
        <button className={`lang-btn ${lang === 'hi' ? 'active' : ''}`} onClick={() => switchLang('hi')}>हि</button>
        <button className={`lang-btn ${lang === 'ta' ? 'active' : ''}`} onClick={() => switchLang('ta')}>த</button>
      </div>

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
  );
}
