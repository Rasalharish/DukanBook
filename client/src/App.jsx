import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { useState, useCallback } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { I18nProvider } from './i18n/I18nContext';
import { ToastProvider } from './hooks/useToast';
import BottomNav from './components/BottomNav';
import SidebarNav from './components/SidebarNav';
import AddEntrySheet from './components/AddEntrySheet';
import LoginPage from './pages/LoginPage';
import HomePage from './pages/HomePage';
import LedgerPage from './pages/LedgerPage';
import PartiesPage from './pages/PartiesPage';
import InventoryPage from './pages/InventoryPage';
import ReportsPage from './pages/ReportsPage';
import ChatPage from './pages/ChatPage';
import ShareTargetPage from './pages/ShareTargetPage';
import ErrorBoundary from './components/ErrorBoundary';
import { ThemeProvider } from './context/ThemeContext';
import './styles/index.css';

import PinLockScreen from './components/PinLockScreen';
import { usePinLock } from './hooks/usePinLock';

function AppShell() {
  const { isAuthenticated, loading, user } = useAuth();
  const [sheetOpen,  setSheetOpen]  = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const { isLocked, unlock } = usePinLock();

  const handleSaved = useCallback(() => {
    setRefreshKey(k => k + 1);
  }, []);

  const openSheet = useCallback(() => setSheetOpen(true), []);

  if (loading) {
    return (
      <div className="loading-screen">
        <div style={{
          width: 72, height: 72,
          background: 'linear-gradient(135deg, var(--color-primary), var(--color-primary-light))',
          borderRadius: 'var(--radius-xl)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          marginBottom: 'var(--space-4)',
          boxShadow: 'var(--shadow-primary)',
        }}>
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
            <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
            <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
          </svg>
        </div>
        <div className="spinner" style={{ width: 32, height: 32 }} />
        <span style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--text-sm)' }}>Loading Bookyzy…</span>
      </div>
    );
  }

  if (!isAuthenticated || !user?.shop_name) {
    return <LoginPage />;
  }

  return (
    <div className="app-shell">
      {isLocked && <PinLockScreen unlock={unlock} />}
      
      <SidebarNav onAddEntry={openSheet} />

      <main className="main-content">
        <Routes>
          <Route path="/"            element={<ErrorBoundary><HomePage refreshKey={refreshKey} onAddEntry={openSheet} /></ErrorBoundary>} />
          <Route path="/ledger"      element={<ErrorBoundary><LedgerPage refreshKey={refreshKey} /></ErrorBoundary>} />
          <Route path="/parties"     element={<ErrorBoundary><PartiesPage refreshKey={refreshKey} /></ErrorBoundary>} />
          <Route path="/inventory"   element={<ErrorBoundary><InventoryPage refreshKey={refreshKey} /></ErrorBoundary>} />
          <Route path="/reports"     element={<ErrorBoundary><ReportsPage refreshKey={refreshKey} /></ErrorBoundary>} />
          <Route path="/chat"        element={<ErrorBoundary><ChatPage /></ErrorBoundary>} />
          <Route path="/share-target" element={<ErrorBoundary><ShareTargetPage /></ErrorBoundary>} />
          <Route path="*"            element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      <BottomNav />

      {/* Global FAB */}
      <button
        id="fab-add-entry"
        className="fab"
        aria-label="Add new entry"
        onClick={openSheet}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
          <line x1="12" x2="12" y1="5" y2="19"/>
          <line x1="5"  x2="19" y1="12" y2="12"/>
        </svg>
      </button>

      {/* Add Entry Bottom Sheet */}
      <AddEntrySheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onSaved={handleSaved}
      />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <AppShell />
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
