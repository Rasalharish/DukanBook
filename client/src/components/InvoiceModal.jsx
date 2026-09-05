/**
 * InvoiceModal.jsx
 * Phase 8 — Invoice Generator & Bill Sharing
 *
 * Two modes:
 *   - 'single'  : Pre-filled from one transaction (opened from LedgerPage)
 *   - 'builder' : Multi-item invoice builder (opened from SidebarNav)
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../hooks/useToast';
import { getParties } from '../db/operations';
import {
  generateInvoiceHtml,
  nextInvoiceNumber,
  peekInvoiceNumber,
  buildWhatsAppMessage,
  calcGst,
} from '../utils/invoiceGenerator';

const fmt = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ─── Empty line item template ─────────────────────────────────
const emptyItem = () => ({ id: Date.now() + Math.random(), item_name: '', quantity: 1, unit_price: 0, total: 0 });

// ─── Main Modal ───────────────────────────────────────────────
export default function InvoiceModal({ onClose, prefillTxn = null }) {
  const { user } = useAuth();
  const toast = useToast();
  const iframeRef = useRef(null);

  const mode = prefillTxn ? 'single' : 'builder';

  // ── Invoice meta
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));

  // ── Shop settings (from user + local storage overrides)
  const [shopSettings, setShopSettings] = useState(() => {
    const saved = JSON.parse(localStorage.getItem('dukanbook_shop_settings') || '{}');
    return {
      name:    saved.name    || user?.shop_name || 'My Shop',
      phone:   saved.phone   || user?.phone     || '',
      address: saved.address || '',
      gstin:   saved.gstin   || '',
    };
  });

  // ── Party
  const [parties, setParties] = useState([]);
  const [selectedPartyId, setSelectedPartyId] = useState('');
  const [partyObj, setPartyObj] = useState(null); // { name, contact_info }

  // ── Line items
  const [items, setItems] = useState(() => {
    if (prefillTxn) {
      return [{
        id: 1,
        item_name:  prefillTxn.item_name  || '',
        quantity:   prefillTxn.quantity   || 1,
        unit_price: prefillTxn.unit_price || 0,
        total:      prefillTxn.total      || 0,
      }];
    }
    return [emptyItem()];
  });

  // ── Payment
  const [paymentMode, setPaymentMode] = useState(prefillTxn?.payment_mode || 'cash');
  const [paymentStatus, setPaymentStatus] = useState(prefillTxn?.payment_status || 'paid');

  // ── GST
  const [gstEnabled, setGstEnabled] = useState(false);
  const [gstRate, setGstRate] = useState(18);

  // ── Notes
  const [notes, setNotes] = useState(prefillTxn?.notes || '');

  // ── Shop settings panel
  const [showShopSettings, setShowShopSettings] = useState(false);

  // ── Preview state
  const [htmlContent, setHtmlContent] = useState('');
  const [activeTab, setActiveTab] = useState('edit'); // 'edit' | 'preview'
  const [printing, setPrinting] = useState(false);

  // ── Load parties on mount + set invoice number
  useEffect(() => {
    setInvoiceNumber(peekInvoiceNumber());
    getParties().then(setParties).catch(() => {});
  }, []);

  // ── Pre-fill party if prefillTxn has party_id
  useEffect(() => {
    if (prefillTxn?.party_id && parties.length) {
      const p = parties.find(x => x.id === prefillTxn.party_id);
      if (p) {
        setSelectedPartyId(p.id);
        setPartyObj(p);
      }
    }
  }, [prefillTxn, parties]);

  // ── Recalculate item total when qty/price changes
  function updateItem(id, field, value) {
    setItems(prev => prev.map(item => {
      if (item.id !== id) return item;
      const updated = { ...item, [field]: value };
      updated.total = parseFloat((parseFloat(updated.quantity || 0) * parseFloat(updated.unit_price || 0)).toFixed(2));
      return updated;
    }));
  }

  function addItem() {
    setItems(prev => [...prev, emptyItem()]);
  }

  function removeItem(id) {
    setItems(prev => prev.length > 1 ? prev.filter(i => i.id !== id) : prev);
  }

  // ── Handle party selection
  function handlePartyChange(e) {
    const id = e.target.value;
    setSelectedPartyId(id);
    if (id === '__walkin__' || !id) {
      setPartyObj(null);
    } else {
      const p = parties.find(x => x.id === id);
      setPartyObj(p || null);
    }
  }

  // ── Save shop settings to localStorage
  function saveShopSettings() {
    localStorage.setItem('dukanbook_shop_settings', JSON.stringify(shopSettings));
    setShowShopSettings(false);
    toast.success('Shop details saved!');
  }

  // ── Build + show preview
  const buildPreview = useCallback(() => {
    const html = generateInvoiceHtml({
      invoiceNumber,
      invoiceDate,
      shop: shopSettings,
      party: partyObj,
      items,
      paymentMode,
      paymentStatus,
      gstEnabled,
      gstRate,
      notes,
    });
    setHtmlContent(html);
    setActiveTab('preview');
  }, [invoiceNumber, invoiceDate, shopSettings, partyObj, items, paymentMode, paymentStatus, gstEnabled, gstRate, notes]);

  // ── Print PDF
  function handlePrint() {
    if (!htmlContent) {
      buildPreview();
      setTimeout(() => triggerPrint(), 200);
      return;
    }
    triggerPrint();
  }

  function triggerPrint() {
    setPrinting(true);
    const iframe = iframeRef.current;
    if (!iframe) { setPrinting(false); return; }

    // Consume the invoice number on actual print
    nextInvoiceNumber();

    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } catch {
      toast.error('Print failed. Try Preview → Print from the browser menu.');
    } finally {
      setTimeout(() => setPrinting(false), 1000);
    }
  }

  // ── WhatsApp share
  function handleWhatsApp() {
    const subtotal = items.reduce((s, i) => s + parseFloat(i.total || 0), 0);
    const gst = gstEnabled ? calcGst(subtotal, gstRate) : null;
    const grandTotal = gst ? gst.total : subtotal;
    const msg = buildWhatsAppMessage({
      invoiceNumber,
      shopName:    shopSettings.name,
      partyName:   partyObj?.name,
      grandTotal,
      paymentStatus,
      invoiceDate,
    });
    // Consume invoice number
    nextInvoiceNumber();
    window.open(`https://wa.me/?text=${msg}`, '_blank');
  }

  // ── Computed totals
  const subtotal  = items.reduce((s, i) => s + parseFloat(i.total || 0), 0);
  const gst       = gstEnabled ? calcGst(subtotal, gstRate) : null;
  const grandTotal = gst ? gst.total : subtotal;

  const canGenerate = items.some(i => i.item_name.trim() && parseFloat(i.quantity) > 0);

  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div
        className="sheet"
        style={{ maxHeight: '96vh', display: 'flex', flexDirection: 'column' }}
        onClick={e => e.stopPropagation()}
      >
        {/* ── Handle + Header */}
        <div className="sheet-handle" />
        <div className="sheet-header">
          <h2 className="sheet-title">🧾 Invoice Generator</h2>
          <button className="sheet-close" onClick={onClose}>✕</button>
        </div>

        {/* ── Tab Bar */}
        <div style={{ display: 'flex', borderBottom: '1px solid var(--color-border)', background: 'var(--color-bg-card)', flexShrink: 0 }}>
          {[{ key: 'edit', label: '✏️ Edit' }, { key: 'preview', label: '👁 Preview' }].map(tab => (
            <button
              key={tab.key}
              type="button"
              onClick={() => { if (tab.key === 'preview') buildPreview(); else setActiveTab('edit'); }}
              style={{
                flex: 1, padding: '10px', border: 'none', background: 'transparent',
                fontFamily: 'inherit', fontSize: 'var(--text-sm)', cursor: 'pointer',
                fontWeight: activeTab === tab.key ? 'var(--fw-bold)' : 'var(--fw-medium)',
                color: activeTab === tab.key ? 'var(--color-primary)' : 'var(--color-text-muted)',
                borderBottom: activeTab === tab.key ? '2px solid var(--color-primary)' : '2px solid transparent',
                transition: 'all var(--dur-fast)',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* ── Scrollable body */}
        <div style={{ flex: 1, overflowY: 'auto' }}>

          {/* ══ EDIT TAB ══ */}
          {activeTab === 'edit' && (
            <div style={{ padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>

              {/* Invoice Meta Row */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
                <div className="form-group">
                  <label className="form-label">Invoice #</label>
                  <input
                    type="text"
                    className="form-input"
                    value={invoiceNumber}
                    onChange={e => setInvoiceNumber(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Date</label>
                  <input
                    type="date"
                    className="form-input"
                    value={invoiceDate}
                    onChange={e => setInvoiceDate(e.target.value)}
                  />
                </div>
              </div>

              {/* Shop Settings */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-2)' }}>
                  <span style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--fw-semibold)', color: 'var(--color-text-secondary)' }}>🏪 Shop Details</span>
                  <button
                    type="button"
                    onClick={() => setShowShopSettings(v => !v)}
                    style={{ fontSize: 'var(--text-xs)', color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 'var(--fw-semibold)' }}
                  >
                    {showShopSettings ? 'Hide ▲' : 'Edit ✏️'}
                  </button>
                </div>
                {!showShopSettings ? (
                  <div style={{ background: 'var(--color-bg-muted)', borderRadius: 'var(--radius-md)', padding: 'var(--space-3)', fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)' }}>
                    <strong style={{ color: 'var(--color-text)' }}>{shopSettings.name}</strong>
                    {shopSettings.phone && <span> · {shopSettings.phone}</span>}
                    {shopSettings.gstin && <span style={{ marginLeft: 8, fontSize: 'var(--text-xs)', background: 'var(--color-success-ghost)', color: 'var(--color-success)', borderRadius: 4, padding: '2px 6px', fontWeight: 700 }}>GSTIN</span>}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', background: 'var(--color-bg-muted)', borderRadius: 'var(--radius-md)', padding: 'var(--space-4)' }}>
                    <div className="form-group">
                      <label className="form-label">Shop Name</label>
                      <input type="text" className="form-input" value={shopSettings.name}
                        onChange={e => setShopSettings(s => ({ ...s, name: e.target.value }))} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Phone</label>
                      <input type="text" className="form-input" value={shopSettings.phone}
                        onChange={e => setShopSettings(s => ({ ...s, phone: e.target.value }))} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Address (optional)</label>
                      <input type="text" className="form-input" placeholder="Shop address..." value={shopSettings.address}
                        onChange={e => setShopSettings(s => ({ ...s, address: e.target.value }))} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">GSTIN (optional)</label>
                      <input type="text" className="form-input" placeholder="22AAAAA0000A1Z5" value={shopSettings.gstin}
                        onChange={e => setShopSettings(s => ({ ...s, gstin: e.target.value.toUpperCase() }))} />
                    </div>
                    <button type="button" className="btn btn-primary" onClick={saveShopSettings}>Save Shop Details</button>
                  </div>
                )}
              </div>

              {/* Bill To (Party) */}
              <div className="form-group">
                <label className="form-label">Bill To (Party)</label>
                <select className="form-input" value={selectedPartyId} onChange={handlePartyChange}>
                  <option value="">Walk-in Customer</option>
                  {parties.map(p => (
                    <option key={p.id} value={p.id}>{p.name}{p.contact_info ? ` · ${p.contact_info}` : ''}</option>
                  ))}
                </select>
              </div>

              {/* ── Line Items */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
                  <span style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--fw-semibold)', color: 'var(--color-text-secondary)' }}>📦 Items</span>
                  <button type="button" onClick={addItem}
                    style={{ fontSize: 'var(--text-xs)', color: 'var(--color-primary)', background: 'var(--color-primary-ghost)', border: 'none', borderRadius: 'var(--radius-full)', padding: '4px 12px', cursor: 'pointer', fontWeight: 'var(--fw-bold)' }}>
                    + Add Item
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                  {items.map((item, idx) => (
                    <div key={item.id} style={{ background: 'var(--color-bg-muted)', borderRadius: 'var(--radius-md)', padding: 'var(--space-3)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-2)' }}>
                        <span style={{ fontSize: 'var(--text-xs)', fontWeight: 'var(--fw-bold)', color: 'var(--color-text-muted)' }}>Item {idx + 1}</span>
                        {items.length > 1 && (
                          <button type="button" onClick={() => removeItem(item.id)}
                            style={{ fontSize: 'var(--text-xs)', color: 'var(--color-danger)', background: 'none', border: 'none', cursor: 'pointer' }}>✕ Remove</button>
                        )}
                      </div>
                      <div className="form-group" style={{ marginBottom: 'var(--space-2)' }}>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="Item name..."
                          value={item.item_name}
                          onChange={e => updateItem(item.id, 'item_name', e.target.value)}
                          style={{ fontSize: 'var(--text-sm)' }}
                        />
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 'var(--space-2)' }}>
                        <div className="form-group">
                          <label className="form-label" style={{ fontSize: '10px' }}>Qty</label>
                          <input type="number" className="form-input" min="0.01" step="0.01"
                            value={item.quantity}
                            onChange={e => updateItem(item.id, 'quantity', e.target.value)}
                            style={{ fontSize: 'var(--text-sm)' }} />
                        </div>
                        <div className="form-group">
                          <label className="form-label" style={{ fontSize: '10px' }}>Price ₹</label>
                          <input type="number" className="form-input" min="0" step="0.01"
                            value={item.unit_price}
                            onChange={e => updateItem(item.id, 'unit_price', e.target.value)}
                            style={{ fontSize: 'var(--text-sm)' }} />
                        </div>
                        <div className="form-group">
                          <label className="form-label" style={{ fontSize: '10px' }}>Total</label>
                          <div style={{
                            background: 'var(--color-bg-card)', borderRadius: 'var(--radius-md)',
                            padding: '8px 10px', fontSize: 'var(--text-sm)', fontWeight: 'var(--fw-bold)',
                            color: 'var(--color-primary)', border: '1px solid var(--color-border)',
                            minHeight: 38, display: 'flex', alignItems: 'center',
                          }}>
                            {fmt(item.total)}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Payment Mode + Status */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
                <div className="form-group">
                  <label className="form-label">Payment Mode</label>
                  <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                    {['cash', 'upi', 'card'].map(m => (
                      <button key={m} type="button"
                        onClick={() => setPaymentMode(m)}
                        style={{
                          flex: 1, padding: '8px 4px', border: '2px solid',
                          borderColor: paymentMode === m ? 'var(--color-primary)' : 'var(--color-border)',
                          borderRadius: 'var(--radius-md)', background: paymentMode === m ? 'var(--color-primary-ghost)' : 'transparent',
                          fontSize: '10px', fontWeight: 'var(--fw-bold)', cursor: 'pointer',
                          color: paymentMode === m ? 'var(--color-primary)' : 'var(--color-text-muted)',
                          textTransform: 'uppercase',
                        }}>
                        {m === 'cash' ? '💵' : m === 'upi' ? '📱' : '💳'}<br />{m}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Status</label>
                  <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                    {[{ key: 'paid', label: '✅ Paid' }, { key: 'pending', label: '⏳ Pending' }].map(s => (
                      <button key={s.key} type="button"
                        onClick={() => setPaymentStatus(s.key)}
                        style={{
                          flex: 1, padding: '8px 4px', border: '2px solid',
                          borderColor: paymentStatus === s.key ? (s.key === 'paid' ? 'var(--color-success)' : 'var(--color-warning)') : 'var(--color-border)',
                          borderRadius: 'var(--radius-md)',
                          background: paymentStatus === s.key ? (s.key === 'paid' ? 'var(--color-success-ghost)' : 'var(--color-warning-ghost)') : 'transparent',
                          fontSize: '10px', fontWeight: 'var(--fw-bold)', cursor: 'pointer',
                          color: paymentStatus === s.key ? (s.key === 'paid' ? 'var(--color-success)' : 'var(--color-warning)') : 'var(--color-text-muted)',
                        }}>
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* GST Toggle */}
              <div style={{ background: 'var(--color-bg-muted)', borderRadius: 'var(--radius-md)', padding: 'var(--space-3) var(--space-4)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--fw-semibold)' }}>GST Calculation</div>
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>Add CGST + SGST to invoice</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGstEnabled(v => !v)}
                    style={{
                      width: 44, height: 24, borderRadius: 12,
                      background: gstEnabled ? 'var(--color-primary)' : 'var(--color-border)',
                      border: 'none', cursor: 'pointer', position: 'relative', transition: 'background var(--dur-fast)',
                    }}
                    aria-label="Toggle GST"
                  >
                    <span style={{
                      position: 'absolute', top: 3, left: gstEnabled ? 22 : 3,
                      width: 18, height: 18, borderRadius: '50%', background: 'white',
                      transition: 'left var(--dur-fast)',
                      boxShadow: 'var(--shadow-sm)',
                    }} />
                  </button>
                </div>
                {gstEnabled && (
                  <div style={{ marginTop: 'var(--space-3)', display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 'var(--space-2)' }}>
                    <div>
                      <label className="form-label" style={{ fontSize: '10px' }}>GST Rate %</label>
                      <select className="form-input" style={{ fontSize: 'var(--text-sm)' }}
                        value={gstRate} onChange={e => setGstRate(Number(e.target.value))}>
                        {[5, 12, 18, 28].map(r => <option key={r} value={r}>{r}%</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="form-label" style={{ fontSize: '10px' }}>CGST ({gstRate / 2}%)</label>
                      <div style={{ background: 'var(--color-bg-card)', borderRadius: 'var(--radius-md)', padding: '8px 10px', fontSize: 'var(--text-sm)', border: '1px solid var(--color-border)' }}>
                        {gst ? fmt(gst.cgst) : '—'}
                      </div>
                    </div>
                    <div>
                      <label className="form-label" style={{ fontSize: '10px' }}>SGST ({gstRate / 2}%)</label>
                      <div style={{ background: 'var(--color-bg-card)', borderRadius: 'var(--radius-md)', padding: '8px 10px', fontSize: 'var(--text-sm)', border: '1px solid var(--color-border)' }}>
                        {gst ? fmt(gst.sgst) : '—'}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Notes */}
              <div className="form-group">
                <label className="form-label">Notes (optional)</label>
                <input type="text" className="form-input" placeholder="Payment due date, bank details, etc."
                  value={notes} onChange={e => setNotes(e.target.value)} />
              </div>

              {/* Grand Total Preview */}
              <div style={{
                background: 'linear-gradient(135deg, var(--color-primary), var(--color-primary-light))',
                borderRadius: 'var(--radius-lg)', padding: 'var(--space-4)',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              }}>
                <div>
                  <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: 'var(--text-xs)' }}>Grand Total</div>
                  <div style={{ color: 'white', fontSize: 'var(--text-2xl)', fontWeight: 'var(--fw-extrabold)' }}>{fmt(grandTotal)}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: 'var(--text-xs)' }}>{items.length} item{items.length > 1 ? 's' : ''}</div>
                  {gstEnabled && <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: 'var(--text-xs)' }}>incl. GST {gstRate}%</div>}
                </div>
              </div>

            </div>
          )}

          {/* ══ PREVIEW TAB ══ */}
          {activeTab === 'preview' && (
            <div style={{ height: '100%', minHeight: 400 }}>
              {htmlContent ? (
                <iframe
                  ref={iframeRef}
                  srcDoc={htmlContent}
                  style={{ width: '100%', height: 500, border: 'none' }}
                  title="Invoice Preview"
                  sandbox="allow-same-origin allow-modals"
                />
              ) : (
                <div className="empty-state">
                  <p>Click "Preview" to generate the invoice.</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Hidden iframe for printing (always present) */}
        {htmlContent && activeTab === 'edit' && (
          <iframe
            ref={iframeRef}
            srcDoc={htmlContent}
            style={{ position: 'absolute', width: 0, height: 0, border: 'none', visibility: 'hidden', left: -9999 }}
            title="Invoice Print Frame"
            sandbox="allow-same-origin allow-modals"
          />
        )}

        {/* ── Action Buttons */}
        <div style={{
          padding: 'var(--space-3) var(--space-4)',
          borderTop: '1px solid var(--color-border)',
          background: 'var(--color-bg-card)',
          display: 'flex', gap: 'var(--space-2)',
          flexShrink: 0,
        }}>
          {/* Preview / Edit toggle shortcut */}
          <button
            type="button"
            className="btn btn-outline"
            style={{ flex: 1 }}
            disabled={!canGenerate}
            onClick={activeTab === 'edit' ? buildPreview : () => setActiveTab('edit')}
          >
            {activeTab === 'edit' ? '👁 Preview' : '✏️ Edit'}
          </button>

          {/* WhatsApp */}
          <button
            type="button"
            className="btn"
            style={{ flex: 1, background: '#25d366', color: 'white', border: 'none', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            disabled={!canGenerate}
            onClick={handleWhatsApp}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/>
            </svg>
            WhatsApp
          </button>

          {/* PDF Download */}
          <button
            type="button"
            className="btn btn-primary"
            style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            disabled={!canGenerate || printing}
            onClick={() => { buildPreview(); setTimeout(triggerPrint, 300); }}
          >
            {printing ? <span className="spinner" /> : (
              <>
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <polyline points="7 10 12 15 17 10"/>
                  <line x1="12" x2="12" y1="15" y2="3"/>
                </svg>
                PDF
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
