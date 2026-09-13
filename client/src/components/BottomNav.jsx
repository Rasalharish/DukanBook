import { NavLink } from 'react-router-dom';
import { useI18n } from '../i18n/I18nContext';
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
    to: '/reports',
    labelKey: 'nav.reports',
    permission: PERMISSIONS.VIEW_FULL_PNL,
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
    permission: PERMISSIONS.AI_CHAT,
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

export default function BottomNav() {
  const { t } = useI18n();
  // We can't call usePermission in a loop, so we map the permissions first, but it's simpler
  // to just check them all inside a component if they are static.
  // Let's get the role and calculate allowed.
  const canViewReports = usePermission(PERMISSIONS.VIEW_FULL_PNL);
  const canChat = usePermission(PERMISSIONS.AI_CHAT);

  const visibleItems = NAV_ITEMS.filter(item => {
    if (item.permission === PERMISSIONS.VIEW_FULL_PNL) return canViewReports;
    if (item.permission === PERMISSIONS.AI_CHAT) return canChat;
    return true;
  });

  return (
    <nav className="bottom-nav" role="navigation" aria-label="Main navigation">
      {visibleItems.map(item => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/'}
          className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
          id={`nav-${item.to.replace(/\//g, '') || 'home'}`}
          style={{ pointerEvents: 'all' }}
        >
          {item.icon}
          <span>{t(item.labelKey)}</span>
        </NavLink>
      ))}
    </nav>
  );
}
