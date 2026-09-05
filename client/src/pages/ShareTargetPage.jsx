/**
 * ShareTargetPage.jsx
 *
 * Handles the Web Share Target flow:
 *   Android user shares an SMS → DukanBook opens at /share-target?text=<sms>
 *   This page parses the SMS, then shows either:
 *     - A pre-filled AddEntrySheet (if UPI SMS detected)
 *     - A manual review screen (if SMS not recognized)
 */

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { parseUpiSms, formatUpiSummary } from '../utils/upiParser';
import AddEntrySheet from '../components/AddEntrySheet';

export default function ShareTargetPage() {
  const navigate = useNavigate();
  const [parsed,      setParsed]      = useState(null);
  const [rawSms,      setRawSms]      = useState('');
  const [sheetOpen,   setSheetOpen]   = useState(false);
  const [prefill,     setPrefill]     = useState(null);
  const [unrecognized, setUnrecognized] = useState(false);
  const [saved,        setSaved]       = useState(false);

  useEffect(() => {
    // Read shared text from URL params
    const params = new URLSearchParams(window.location.search);
    const text = params.get('text') || params.get('url') || params.get('title') || '';
    setRawSms(text);

    if (!text) {
      setUnrecognized(true);
      return;
    }

    const result = parseUpiSms(text);
    if (result) {
      setParsed(result);
      // Map UPI parsed data to AddEntrySheet prefill format
      setPrefill({
        itemName:    result.merchantName ? `UPI — ${result.merchantName}` : 'UPI Payment',
        amount:      result.amount,
        qty:         1,
        type:        result.direction === 'credit' ? 'sale' : 'purchase',
        paymentMode: 'upi',
        status:      'paid',
        date:        result.date,
        notes:       `UPI Ref: ${result.upiRef}`,
      });
      setSheetOpen(true);
    } else {
      setUnrecognized(true);
    }
  }, []);

  function handleSaved() {
    setSaved(true);
    setSheetOpen(false);
    setTimeout(() => navigate('/'), 1800);
  }

  // ─── Saved confirmation screen ──────────────────────────────
  if (saved) {
    return (
      <div style={styles.page}>
        <div style={styles.card}>
          <div style={styles.successIcon}>
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          </div>
          <h2 style={styles.title}>Entry Saved!</h2>
          <p style={styles.sub}>Redirecting to Home…</p>
        </div>
      </div>
    );
  }

  // ─── Parsed — waiting for sheet to open ────────────────────
  if (parsed && !unrecognized) {
    return (
      <>
        <div style={styles.page}>
          <div style={styles.card}>
            {/* Animated parsing indicator */}
            <div style={styles.upiIcon}>
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
                <path d="M12 22C6.477 22 2 17.523 2 12S6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/>
                <path d="M12 6v6l4 2"/>
              </svg>
            </div>
            <h2 style={styles.title}>UPI SMS Detected</h2>
            <p style={styles.sub}>{formatUpiSummary(parsed)}</p>

            <div style={styles.detailRow}>
              <span style={styles.detailLabel}>Amount</span>
              <span style={{ ...styles.detailValue, color: parsed.direction === 'credit' ? '#28a745' : '#e67e22' }}>
                ₹{parsed.amount.toLocaleString('en-IN')}
              </span>
            </div>
            <div style={styles.detailRow}>
              <span style={styles.detailLabel}>Type</span>
              <span style={styles.detailValue}>{parsed.direction === 'credit' ? '📈 Sale (received)' : '📦 Purchase (paid)'}</span>
            </div>
            {parsed.merchantName && (
              <div style={styles.detailRow}>
                <span style={styles.detailLabel}>Party</span>
                <span style={styles.detailValue}>{parsed.merchantName}</span>
              </div>
            )}
            {parsed.upiRef && (
              <div style={styles.detailRow}>
                <span style={styles.detailLabel}>UPI Ref</span>
                <span style={{ ...styles.detailValue, fontSize: 12, opacity: 0.7 }}>{parsed.upiRef}</span>
              </div>
            )}

            <button style={styles.btnPrimary} onClick={() => setSheetOpen(true)}>
              Confirm & Save Entry →
            </button>
            <button style={styles.btnGhost} onClick={() => navigate('/')}>
              Cancel
            </button>
          </div>
        </div>

        <AddEntrySheet
          open={sheetOpen}
          onClose={() => { setSheetOpen(false); navigate('/'); }}
          onSaved={handleSaved}
          prefill={prefill}
        />
      </>
    );
  }

  // ─── Unrecognized SMS ────────────────────────────────────────
  return (
    <div style={styles.page}>
      <div style={styles.card}>
        <div style={styles.warnIcon}>
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
            <line x1="12" y1="9" x2="12" y2="13"/>
            <line x1="12" y1="17" x2="12.01" y2="17"/>
          </svg>
        </div>
        <h2 style={styles.title}>Couldn't Parse SMS</h2>
        <p style={styles.sub}>This doesn't look like a UPI/bank SMS. You can still add it manually.</p>

        {rawSms && (
          <div style={styles.rawSmsBox}>
            <p style={{ fontSize: 11, opacity: 0.6, marginBottom: 6 }}>Shared text:</p>
            <p style={{ fontSize: 13, lineHeight: 1.5 }}>{rawSms.slice(0, 200)}{rawSms.length > 200 ? '…' : ''}</p>
          </div>
        )}

        <button style={styles.btnPrimary} onClick={() => navigate('/?addEntry=1')}>
          Add Entry Manually
        </button>
        <button style={styles.btnGhost} onClick={() => navigate('/')}>
          Go to Home
        </button>
      </div>
    </div>
  );
}

// ─── Inline styles (no CSS class dependency) ────────────────────
const styles = {
  page: {
    minHeight: '100dvh',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '24px 16px',
    background: 'linear-gradient(160deg, hsl(247,72%,95%) 0%, hsl(240,20%,98%) 100%)',
  },
  card: {
    width: '100%',
    maxWidth: 420,
    background: 'rgba(255,255,255,0.95)',
    backdropFilter: 'blur(20px)',
    borderRadius: 24,
    padding: '32px 28px',
    boxShadow: '0 20px 60px rgba(0,0,0,0.12)',
    border: '1px solid rgba(255,255,255,0.8)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 12,
    animation: 'none',
  },
  upiIcon: {
    width: 72, height: 72,
    borderRadius: 20,
    background: 'linear-gradient(135deg, hsl(247,72%,38%), hsl(247,72%,52%))',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    boxShadow: '0 8px 24px hsla(247,72%,38%,0.35)',
    marginBottom: 8,
  },
  successIcon: {
    width: 72, height: 72,
    borderRadius: '50%',
    background: 'linear-gradient(135deg, hsl(152,60%,38%), hsl(152,60%,50%))',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    boxShadow: '0 8px 24px hsla(152,60%,40%,0.35)',
    marginBottom: 8,
  },
  warnIcon: {
    width: 72, height: 72,
    borderRadius: 20,
    background: 'linear-gradient(135deg, hsl(38,92%,48%), hsl(38,92%,60%))',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    boxShadow: '0 8px 24px hsla(38,92%,50%,0.35)',
    marginBottom: 8,
  },
  title: {
    fontSize: 22, fontWeight: 800,
    color: 'hsl(240,20%,12%)',
    textAlign: 'center',
    margin: 0,
  },
  sub: {
    fontSize: 14, color: 'hsl(240,10%,42%)',
    textAlign: 'center', lineHeight: 1.5,
    margin: '4px 0 8px',
  },
  detailRow: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    width: '100%',
    padding: '8px 14px',
    background: 'hsl(240,15%,96%)',
    borderRadius: 10,
  },
  detailLabel: {
    fontSize: 12, fontWeight: 600,
    color: 'hsl(240,10%,42%)',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
  },
  detailValue: {
    fontSize: 14, fontWeight: 700,
    color: 'hsl(240,20%,12%)',
  },
  rawSmsBox: {
    width: '100%',
    background: 'hsl(240,15%,96%)',
    borderRadius: 10, padding: '12px 14px',
    color: 'hsl(240,20%,12%)',
  },
  btnPrimary: {
    width: '100%',
    padding: '14px 24px',
    background: 'linear-gradient(135deg, hsl(247,72%,38%), hsl(247,72%,52%))',
    color: 'white', border: 'none', borderRadius: 12,
    fontSize: 15, fontWeight: 700,
    cursor: 'pointer',
    boxShadow: '0 8px 24px hsla(247,72%,38%,0.35)',
    marginTop: 8,
  },
  btnGhost: {
    width: '100%',
    padding: '12px 24px',
    background: 'transparent',
    color: 'hsl(240,10%,42%)', border: 'none', borderRadius: 12,
    fontSize: 14, fontWeight: 600,
    cursor: 'pointer',
  },
};
