import { useState, useEffect, useRef, useCallback } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { useVoice } from '../hooks/useVoice';
import { useToast } from '../hooks/useToast';
import { addTransaction, getParties, addParty } from '../db/operations';
import { playSuccessChime, triggerHapticSuccess } from '../utils/audio';
import UpiImportModal from './UpiImportModal';
import OcrImportModal from './OcrImportModal';

const MODES   = ['cash', 'upi', 'card'];
const STATUSES = ['paid', 'pending'];

const MODE_ICONS = {
  cash: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect width="20" height="14" x="2" y="5" rx="2"/>
      <circle cx="12" cy="12" r="3"/>
      <path d="M6 9v0M18 9v0M6 15v0M18 15v0"/>
    </svg>
  ),
  upi: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
    </svg>
  ),
  card: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect width="20" height="14" x="2" y="5" rx="2"/>
      <line x1="2" x2="22" y1="10" y2="10"/>
    </svg>
  ),
};

/**
 * AddEntrySheet
 * Bottom sheet for creating a transaction entry.
 * Opens from FAB. All saves go to IndexedDB (works offline).
 */
/**
 * AddEntrySheet
 * Bottom sheet for creating a transaction entry.
 * Accepts optional `prefill` prop for pre-populating from UPI/OCR import.
 */
export default function AddEntrySheet({ open, onClose, onSaved, prefill }) {
  const { t, lang } = useI18n();
  const toast = useToast();

  // Form state
  const [type,      setType]      = useState('sale');
  const [itemName,  setItemName]  = useState('');
  const [qty,       setQty]       = useState('1');
  const [price,     setPrice]     = useState('');
  const [mode,      setMode]      = useState('cash');
  const [status,    setStatus]    = useState('paid');
  const [partyId,   setPartyId]   = useState('');
  const [parties,   setParties]   = useState([]);
  const [showPartyInput, setShowPartyInput] = useState(false);
  const [newPartyName, setNewPartyName]     = useState('');
  const [saving,    setSaving]    = useState(false);
  const [errors,    setErrors]    = useState({});

  // Import modal state
  const [upiModalOpen, setUpiModalOpen] = useState(false);
  const [ocrModalOpen, setOcrModalOpen] = useState(false);

  const itemInputRef = useRef(null);

  const total = (parseFloat(qty) || 0) * (parseFloat(price) || 0);

  // Voice input
  const voiceLang = lang === 'hi' ? 'hi-IN' : 'en-IN';
  const { listening, toggleListening, supported: voiceSupported } = useVoice({
    lang: voiceLang,
    onResult: (text) => parseVoiceInput(text),
    onError:  (err)  => toast.error('Voice: ' + err),
  });

  // Load parties on open; apply prefill if provided
  useEffect(() => {
    if (open) {
      getParties().then(setParties);
      if (prefill) {
        // Pre-fill from UPI / OCR import
        setType(prefill.type     ?? 'sale');
        setItemName(prefill.itemName ?? '');
        setQty(String(prefill.qty ?? '1'));
        setPrice(prefill.price != null ? String(prefill.price) : '');
        setMode(prefill.mode     ?? 'cash');
        setStatus(prefill.status ?? 'paid');
        setErrors({});
        setShowPartyInput(false); setNewPartyName('');
      } else {
        // Reset form on each open
        setType('sale'); setItemName(''); setQty('1'); setPrice('');
        setMode('cash'); setStatus('paid'); setPartyId(''); setErrors('');
        setShowPartyInput(false); setNewPartyName('');
      }
      // Focus item name after animation
      setTimeout(() => itemInputRef.current?.focus(), 350);
    }
  }, [open, prefill]);

  // Close on Escape
  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape' && open) onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose]);

  /**
   * Parse voice transcript into form fields.
   * Handles simple patterns like:
   * "2 kg sugar" → qty=2, item=sugar
   * "sold 3 soap to Ramesh paid UPI"
   */
  function parseVoiceInput(text) {
    if (!text) return;
    const lower = text.toLowerCase();

    // Detect type
    if (/खरीद|purchase|buy|bought/.test(lower)) setType('purchase');
    else if (/sale|sell|sold|बिक्री/.test(lower)) setType('sale');

    // Detect payment mode
    if (/upi|गूगल पे|phonepe|paytm/.test(lower)) setMode('upi');
    else if (/card|कार्ड/.test(lower)) setMode('card');
    else if (/cash|नकद/.test(lower)) setMode('cash');

    // Detect status
    if (/pending|उधार|credit/.test(lower)) setStatus('pending');
    else setStatus('paid');

    // Extract quantity + item
    const qtyMatch = text.match(/(\d+(?:\.\d+)?)\s*(kg|किलो|gram|g|litre|ltr|piece|pcs|dozen|dz|box)?\s+(.+)/i);
    if (qtyMatch) {
      setQty(qtyMatch[1]);
      // Clean up item name: remove payment/type keywords
      let item = qtyMatch[3]
        .replace(/\b(to|paid|cash|upi|card|sale|sold|purchase|buy|bought|pending|credit)\b/gi, '')
        .replace(/\s+/g, ' ').trim();
      setItemName(item);
    } else {
      // Fallback: use transcript as item name
      setItemName(text.replace(/\b(sold|sale|purchase|bought|paid|cash|upi|card)\b/gi, '').trim());
    }

    toast.info('🎤 ' + text, 2000);
  }

  function validate() {
    const e = {};
    if (!itemName.trim()) e.itemName = t('errors.required_field');
    if (!qty || parseFloat(qty) <= 0) e.qty = t('errors.required_field');
    if (!price || parseFloat(price) <= 0) e.price = t('errors.required_field');
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSave() {
    if (!validate()) return;
    setSaving(true);
    try {
      // Create new party inline if needed
      let finalPartyId = partyId;
      if (showPartyInput && newPartyName.trim()) {
        const partyType = type === 'sale' ? 'customer' : 'supplier';
        const party = await addParty({ name: newPartyName.trim(), type: partyType });
        finalPartyId = party.id;
        setParties(ps => [...ps, party]);
      }

      await addTransaction({
        item_name:  itemName.trim(),
        quantity:   parseFloat(qty),
        unit_price: parseFloat(price),
        date:       new Date().toISOString().slice(0, 10),
        type,
        party_id:   finalPartyId || null,
        payment: { mode, status, amount: total },
      });

      playSuccessChime();
      triggerHapticSuccess();
      toast.success(`✓ ${type === 'sale' ? 'Sale' : 'Purchase'} saved — ₹${total.toLocaleString('en-IN')}`);
      onSaved?.();
      onClose();
    } catch (err) {
      console.error(err);
      toast.error('Failed to save. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  /**
   * Handle UPI import: close UPI modal, open the entry sheet pre-filled.
   * Since the entry sheet is already open when UPI modal is open,
   * we just pre-fill the form fields directly.
   */
  const handleUpiImport = useCallback((data) => {
    setType(data.type ?? 'sale');
    setItemName(data.itemName ?? 'UPI Payment');
    setQty('1');
    setPrice(String(data.amount ?? ''));
    setMode('upi');
    setStatus(data.status ?? 'paid');
    setErrors({});
    setUpiModalOpen(false);
    setTimeout(() => itemInputRef.current?.focus(), 200);
  }, []);

  /**
   * Handle OCR bulk import: save all selected items in a loop.
   */
  const handleOcrImport = useCallback(async ({ items, type: importType }) => {
    if (!items?.length) return;
    setSaving(true);
    let saved = 0;
    try {
      for (const item of items) {
        await addTransaction({
          item_name:  item.itemName,
          quantity:   item.qty,
          unit_price: item.unitPrice,
          date:       new Date().toISOString().slice(0, 10),
          type:       importType,
          party_id:   null,
          payment: { mode: 'cash', status: 'paid', amount: item.total },
        });
        saved++;
      }
      playSuccessChime();
      triggerHapticSuccess();
      toast.success(`✓ ${saved} item${saved !== 1 ? 's' : ''} saved from receipt`);
      onSaved?.();
      onClose();
    } catch (err) {
      console.error(err);
      toast.error('Some items failed to save.');
    } finally {
      setSaving(false);
      setOcrModalOpen(false);
    }
  }, [onSaved, onClose, toast]);

  if (!open) return null;

  return (
    <div className="sheet-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Add entry">
        <div className="sheet-handle" />
        
        <div className="sheet-header">
          <h2 className="sheet-title">{type === 'sale' ? t('transaction.sale') + ' Entry' : t('transaction.purchase') + ' Entry'}</h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="Close sheet">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="18" height="18">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* ── Import shortcuts ─────────────── */}
        <div className="import-shortcuts">
          <button
            id="import-upi-btn"
            type="button"
            className="import-shortcut-btn"
            onClick={() => setUpiModalOpen(true)}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
            </svg>
            Paste UPI SMS
          </button>
          <button
            id="import-ocr-btn"
            type="button"
            className="import-shortcut-btn"
            onClick={() => setOcrModalOpen(true)}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 9a2 2 0 0 1 2-2h.93a2 2 0 0 0 1.664-.89l.812-1.22A2 2 0 0 1 10.07 4h3.86a2 2 0 0 1 1.664.89l.812 1.22A2 2 0 0 0 18.07 7H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
              <circle cx="12" cy="13" r="3"/>
            </svg>
            Scan Receipt
          </button>
        </div>

        {/* ── Type Toggle ─────────────────── */}
        <div className="type-toggle mb-5">
          <button
            id="type-sale-btn"
            type="button"
            className={`type-btn ${type === 'sale' ? 'active sale' : ''}`}
            onClick={() => setType('sale')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
            </svg>
            {t('transaction.sale')} (बिक्री)
          </button>
          <button
            id="type-purchase-btn"
            type="button"
            className={`type-btn ${type === 'purchase' ? 'active purchase' : ''}`}
            onClick={() => setType('purchase')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="m16 3 4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16"/>
            </svg>
            {t('transaction.purchase')} (खरीद)
          </button>
        </div>

        {/* ── Item Name + Voice ────────────── */}
        <div className="form-group mb-4">
          <label className="form-label">{t('transaction.item_name')}</label>
          <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'flex-start' }}>
            <input
              id="item-name-input"
              ref={itemInputRef}
              type="text"
              className={`form-input form-input-lg ${errors.itemName ? 'error' : ''}`}
              placeholder="e.g. Chini, Sugar, Oil…"
              value={itemName}
              onChange={e => { setItemName(e.target.value); setErrors(er => ({...er, itemName: ''})); }}
              style={{ flex: 1 }}
            />
            {voiceSupported && (
              <button
                id="voice-btn"
                type="button"
                className={`voice-btn ${listening ? 'listening' : ''}`}
                onClick={toggleListening}
                title={listening ? t('transaction.listening') : t('transaction.voice_hint')}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 2a3 3 0 0 1 3 3v7a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3z"/>
                  <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
                  <line x1="12" x2="12" y1="19" y2="23"/>
                  <line x1="8"  x2="16" y1="23" y2="23"/>
                </svg>
              </button>
            )}
          </div>
          {listening && (
            <div style={{ fontSize: 'var(--text-sm)', color: 'var(--color-danger)', marginTop: 'var(--space-2)', display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--color-danger)', display: 'inline-block', animation: 'pulse-dot 0.8s ease-in-out infinite' }} />
              {t('transaction.listening')}
            </div>
          )}
          {errors.itemName && <span className="form-error">⚠ {errors.itemName}</span>}
        </div>

        {/* ── Qty + Price ──────────────────── */}
        <div className="grid-2 mb-4">
          <div className="form-group">
            <label className="form-label">{t('transaction.quantity')}</label>
            <input
              id="qty-input"
              type="number"
              inputMode="decimal"
              className={`form-input form-input-lg ${errors.qty ? 'error' : ''}`}
              value={qty}
              onChange={e => { setQty(e.target.value); setErrors(er => ({...er, qty: ''})); }}
              min="0.01"
              step="0.01"
              placeholder="1"
            />
            {errors.qty && <span className="form-error">⚠ {errors.qty}</span>}
          </div>
          <div className="form-group">
            <label className="form-label">{t('transaction.price')} (₹)</label>
            <input
              id="price-input"
              type="number"
              inputMode="decimal"
              className={`form-input form-input-lg ${errors.price ? 'error' : ''}`}
              value={price}
              onChange={e => { setPrice(e.target.value); setErrors(er => ({...er, price: ''})); }}
              min="0"
              step="0.01"
              placeholder="0"
            />
            {errors.price && <span className="form-error">⚠ {errors.price}</span>}
          </div>
        </div>

        {/* ── Total Display ─────────────────── */}
        {total > 0 && (
          <div style={{
            background: type === 'sale' ? 'var(--color-success-ghost)' : 'var(--color-warning-ghost)',
            borderRadius: 'var(--radius-md)',
            padding: 'var(--space-3) var(--space-4)',
            marginBottom: 'var(--space-4)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}>
            <span style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--fw-semibold)', color: 'var(--color-text-secondary)' }}>
              {t('transaction.total')}
            </span>
            <span style={{ fontSize: 'var(--text-2xl)', fontWeight: 'var(--fw-extrabold)', color: type === 'sale' ? 'var(--color-success)' : 'var(--color-warning)' }}>
              ₹{total.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </span>
          </div>
        )}

        {/* ── Payment Mode ─────────────────── */}
        <div className="form-group mb-4">
          <label className="form-label">{t('transaction.payment_mode')}</label>
          <div className="payment-mode-group">
            {MODES.map(m => (
              <button
                key={m}
                id={`mode-${m}-btn`}
                type="button"
                className={`payment-mode-btn ${mode === m ? `active ${m}` : ''}`}
                onClick={() => setMode(m)}
              >
                {MODE_ICONS[m]}
                {t(`home.${m}`)}
              </button>
            ))}
          </div>
        </div>

        {/* ── Paid / Pending ───────────────── */}
        <div className="type-toggle mb-4" style={{ borderRadius: 'var(--radius-md)' }}>
          {STATUSES.map(s => (
            <button
              key={s}
              id={`status-${s}-btn`}
              type="button"
              className={`type-btn ${status === s ? (s === 'paid' ? 'active sale' : 'active purchase') : ''}`}
              onClick={() => setStatus(s)}
            >
              {s === 'paid' ? '✓ ' : '⏳ '}
              {t(`transaction.${s}`)}
            </button>
          ))}
        </div>

        {/* ── Party (Customer / Supplier) ──── */}
        <div className="form-group mb-6">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-2)' }}>
            <label className="form-label">{t('transaction.party')} (optional)</label>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ color: 'var(--color-primary)', padding: '2px 8px', fontSize: 'var(--text-xs)' }}
              onClick={() => setShowPartyInput(!showPartyInput)}
            >
              {showPartyInput ? '× Cancel' : '+ New'}
            </button>
          </div>

          {showPartyInput ? (
            <input
              id="new-party-input"
              type="text"
              className="form-input"
              placeholder={type === 'sale' ? 'Customer name (e.g. Ramesh)' : 'Supplier name'}
              value={newPartyName}
              onChange={e => setNewPartyName(e.target.value)}
              autoFocus
            />
          ) : (
            <select
              id="party-select"
              className="form-input"
              value={partyId}
              onChange={e => setPartyId(e.target.value)}
            >
              <option value="">— No party (walk-in) —</option>
              {parties
                .filter(p => type === 'sale' ? p.type === 'customer' : p.type === 'supplier')
                .map(p => (
                  <option key={p.id} value={p.id}>
                    {p.name}{p.running_balance !== 0 ? ` (₹${Math.abs(p.running_balance).toLocaleString('en-IN')} ${p.running_balance > 0 ? 'due' : 'advance'})` : ''}
                  </option>
                ))}
            </select>
          )}
        </div>

        {/* ── Save Button ───────────────────── */}
        <button
          id="save-entry-btn"
          type="button"
          className="btn btn-primary btn-full btn-lg"
          onClick={handleSave}
          disabled={saving}
          style={{ marginBottom: 'var(--space-2)' }}
        >
          {saving ? <span className="spinner" /> : (
            <>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
                <polyline points="17 21 17 13 7 13 7 21"/>
                <polyline points="7 3 7 8 15 8"/>
              </svg>
              {t('transaction.save')}
            </>
          )}
        </button>
      </div>

      {/* UPI Import Modal (stacked inside the sheet overlay) */}
      <UpiImportModal
        open={upiModalOpen}
        onClose={() => setUpiModalOpen(false)}
        onImport={handleUpiImport}
      />

      {/* OCR Import Modal */}
      <OcrImportModal
        open={ocrModalOpen}
        onClose={() => setOcrModalOpen(false)}
        onImport={handleOcrImport}
      />
    </div>
  );
}
