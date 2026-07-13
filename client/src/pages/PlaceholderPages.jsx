// Placeholder pages for routes not yet built — will be fully built in Phase 3+
import { useI18n } from '../i18n/I18nContext';

function PlaceholderPage({ icon, titleKey, desc, phase }) {
  const { t } = useI18n();
  return (
    <div className="page-content">
      <div className="empty-state" style={{ paddingTop: 'var(--space-16)' }}>
        <div style={{ fontSize: '3rem' }}>{icon}</div>
        <h3>{t(titleKey)}</h3>
        <p style={{ color: 'var(--color-text-muted)' }}>{desc}</p>
        <div style={{
          marginTop: 'var(--space-4)',
          padding: 'var(--space-3) var(--space-5)',
          background: 'var(--color-primary-ghost)',
          borderRadius: 'var(--radius-md)',
          fontSize: 'var(--text-sm)',
          color: 'var(--color-primary)',
          fontWeight: 'var(--fw-semibold)'
        }}>
          Coming in Phase {phase} 🚧
        </div>
      </div>
    </div>
  );
}

export function InventoryPage() {
  return <PlaceholderPage icon="📦" titleKey="nav.inventory" desc="Smart stock management with reorder alerts coming in Phase 4" phase="4" />;
}

export function ReportsPage() {
  return <PlaceholderPage icon="📊" titleKey="nav.reports" desc="Sales trends, top items, and cash flow reports coming in Phase 3" phase="3" />;
}
