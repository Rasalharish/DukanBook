import { useState, useCallback } from 'react';
import { parseUpiSms, formatUpiSummary } from '../utils/upiParser';
import { useToast } from '../hooks/useToast';

/**
 * UpiImportModal
 *
 * Allows the user to paste a UPI transaction SMS, preview the parsed fields,
 * and pre-fill the AddEntrySheet with extracted data.
 *
 * Props:
 *   open       — boolean
 *   onClose    — () => void
 *   onImport   — (data: { amount, mode, direction }) => void
 */
export default function UpiImportModal({ open, onClose, onImport }) {
  const toast = useToast();
  const [smsText, setSmsText]     = useState('');
  const [parsed,  setParsed]      = useState(null);
  const [error,   setError]       = useState('');

  const handleTextChange = useCallback((e) => {
    const text = e.target.value;
    setSmsText(text);
    setError('');

    if (text.trim().length > 20) {
      const result = parseUpiSms(text);
      setParsed(result);
      if (!result && text.trim().length > 40) {
        setError('This doesn\'t look like a UPI transaction SMS. Try pasting a different message.');
      }
    } else {
      setParsed(null);
    }
  }, []);

  const handleImport = useCallback(() => {
    if (!parsed) return;

    // direction: 'credit' = received = sale, 'debit' = paid = purchase
    onImport({
      amount:    parsed.amount,
      mode:      'upi',
      status:    'paid',
      type:      parsed.direction === 'credit' ? 'sale' : 'purchase',
      itemName:  parsed.merchantName || 'UPI Payment',
      upiRef:    parsed.upiRef,
      date:      parsed.date,
    });

    toast.success('✓ UPI transaction imported');
    setSmsText('');
    setParsed(null);
    onClose();
  }, [parsed, onImport, onClose, toast]);

  const handleClose = useCallback(() => {
    setSmsText('');
    setParsed(null);
    setError('');
    onClose();
  }, [onClose]);

  const handlePasteFromClipboard = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText();
      setSmsText(text);
      const result = parseUpiSms(text);
      setParsed(result);
      if (!result) setError('Clipboard content doesn\'t look like a UPI SMS.');
    } catch {
      toast.error('Could not read clipboard. Please paste manually.');
    }
  }, [toast]);

  if (!open) return null;

  return (
    <div className="sheet-overlay" onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Import UPI SMS">
        <div className="sheet-handle" />

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-5)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
            <div className="import-icon-badge upi-badge">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
              </svg>
            </div>
            <div>
              <div style={{ fontWeight: 'var(--fw-bold)', fontSize: 'var(--text-lg)' }}>Paste UPI SMS</div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>Auto-detect transaction amount</div>
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={handleClose} style={{ padding: 'var(--space-2)' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        {/* Paste from clipboard button */}
        <button
          id="upi-paste-clipboard-btn"
          type="button"
          className="btn btn-outline btn-full"
          onClick={handlePasteFromClipboard}
          style={{ marginBottom: 'var(--space-4)', gap: 'var(--space-2)' }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>
            <rect width="8" height="4" x="8" y="2" rx="1" ry="1"/>
          </svg>
          Paste from Clipboard
        </button>

        {/* SMS Textarea */}
        <div className="form-group mb-4">
          <label className="form-label">UPI Transaction SMS</label>
          <textarea
            id="upi-sms-textarea"
            className="form-input"
            placeholder={"Paste your UPI SMS here…\n\nExample:\nRs.500 debited from A/c XX1234 to VPA merchant@upi Ref No 123456 – HDFC Bank"}
            value={smsText}
            onChange={handleTextChange}
            rows={5}
            style={{
              resize: 'vertical',
              fontFamily: 'monospace',
              fontSize: 'var(--text-sm)',
              lineHeight: 1.6,
            }}
          />
          {error && (
            <span className="form-error">⚠ {error}</span>
          )}
        </div>

        {/* Parsed Preview */}
        {parsed && (
          <div className="upi-preview-card">
            <div className="upi-preview-header">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <polyline points="20 6 9 17 4 12"/>
              </svg>
              UPI transaction detected
            </div>

            <div className="upi-preview-amount" style={{ color: parsed.direction === 'credit' ? 'var(--color-success)' : 'var(--color-warning)' }}>
              {parsed.direction === 'credit' ? '↓ Received' : '↑ Paid'}
              <span style={{ fontSize: 'var(--text-3xl)', fontWeight: 'var(--fw-extrabold)', marginLeft: 'var(--space-2)' }}>
                ₹{parsed.amount.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="upi-preview-fields">
              {parsed.merchantName && (
                <div className="upi-preview-field">
                  <span className="upi-field-label">{parsed.direction === 'credit' ? 'From' : 'To'}</span>
                  <span className="upi-field-value">{parsed.merchantName}</span>
                </div>
              )}
              {parsed.upiRef && (
                <div className="upi-preview-field">
                  <span className="upi-field-label">UPI Ref</span>
                  <span className="upi-field-value" style={{ fontFamily: 'monospace', fontSize: 'var(--text-xs)' }}>{parsed.upiRef}</span>
                </div>
              )}
              <div className="upi-preview-field">
                <span className="upi-field-label">Will add as</span>
                <span className="upi-field-value" style={{ color: parsed.direction === 'credit' ? 'var(--color-success)' : 'var(--color-warning)' }}>
                  {parsed.direction === 'credit' ? '📥 Sale' : '📤 Purchase'} • UPI • Paid
                </span>
              </div>
            </div>

            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginTop: 'var(--space-3)' }}>
              You can edit item name and other details after importing.
            </p>
          </div>
        )}

        {/* Example SMS hints */}
        {!parsed && !smsText && (
          <div className="upi-examples">
            <p style={{ fontSize: 'var(--text-xs)', fontWeight: 'var(--fw-semibold)', color: 'var(--color-text-muted)', marginBottom: 'var(--space-2)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Works with SMS from
            </p>
            <div className="upi-bank-chips">
              {['HDFC', 'SBI', 'ICICI', 'Axis', 'Paytm', 'GPay', 'PhonePe'].map(b => (
                <span key={b} className="upi-bank-chip">{b}</span>
              ))}
            </div>
          </div>
        )}

        {/* Import Button */}
        <button
          id="upi-import-btn"
          type="button"
          className="btn btn-primary btn-full btn-lg"
          onClick={handleImport}
          disabled={!parsed}
          style={{ marginTop: 'var(--space-4)' }}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
          {parsed ? `Import ₹${parsed.amount.toLocaleString('en-IN')}` : 'Import Transaction'}
        </button>
      </div>
    </div>
  );
}
