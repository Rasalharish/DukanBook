import { useState, useRef, useCallback, useEffect } from 'react';
import { createWorker } from 'tesseract.js';
import { parseReceipt } from '../utils/receiptParser';
import { useToast } from '../hooks/useToast';

/**
 * OcrImportModal
 *
 * Camera / file upload UI for scanning receipts and invoices.
 * Uses Tesseract.js (in-browser OCR) to extract text, then runs
 * receiptParser heuristics to find line items.
 *
 * Props:
 *   open      — boolean
 *   onClose   — () => void
 *   onImport  — (items: ReceiptLineItem[]) => void
 */
export default function OcrImportModal({ open, onClose, onImport }) {
  const toast = useToast();
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  const [step, setStep] = useState('upload'); // 'upload' | 'processing' | 'review'
  const [imageUrl, setImageUrl] = useState(null);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStatus, setOcrStatus]     = useState('');
  const [parsed, setParsed]           = useState(null);
  const [selectedItems, setSelectedItems] = useState(new Set());
  const [type, setType] = useState('purchase'); // Default purchase for receipt scan

  // Reset on open/close
  useEffect(() => {
    if (open) {
      setStep('upload');
      setImageUrl(null);
      setOcrProgress(0);
      setOcrStatus('');
      setParsed(null);
      setSelectedItems(new Set());
    }
  }, [open]);

  const handleClose = useCallback(() => {
    setStep('upload');
    setImageUrl(null);
    setParsed(null);
    onClose();
  }, [onClose]);

  /**
   * Run Tesseract OCR on the given image file/blob.
   */
  const runOcr = useCallback(async (imageSource) => {
    setStep('processing');
    setOcrProgress(0);
    setOcrStatus('Loading OCR engine…');

    let worker;
    try {
      worker = await createWorker('eng', 1, {
        logger: (m) => {
          if (m.status === 'recognizing text') {
            setOcrProgress(Math.round(m.progress * 100));
            setOcrStatus('Reading text from image…');
          } else if (m.status === 'loading tesseract core') {
            setOcrStatus('Loading OCR engine…');
          } else if (m.status === 'loading language traineddata') {
            setOcrStatus('Loading English language data…');
          } else if (m.status === 'initializing api') {
            setOcrStatus('Initializing…');
          }
        },
      });

      setOcrStatus('Recognizing text…');
      const { data: { text } } = await worker.recognize(imageSource);

      const result = parseReceipt(text);
      setParsed(result);

      // Pre-select all items that look valid
      const initialSelected = new Set(result.items.map((_, i) => i));
      setSelectedItems(initialSelected);

      setStep('review');

      if (result.warnings.length > 0) {
        toast.info('ℹ ' + result.warnings[0], 4000);
      }
    } catch (err) {
      console.error('[OCR] Error:', err);
      toast.error('OCR failed. Please try a clearer image.');
      setStep('upload');
    } finally {
      await worker?.terminate();
    }
  }, [toast]);

  const handleFileSelected = useCallback((e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const url = URL.createObjectURL(file);
    setImageUrl(url);
    runOcr(url);
    // Reset input so same file can be re-selected
    e.target.value = '';
  }, [runOcr]);

  const toggleItem = useCallback((index) => {
    setSelectedItems(prev => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }, []);

  const handleImport = useCallback(() => {
    if (!parsed) return;
    const items = parsed.items.filter((_, i) => selectedItems.has(i));
    if (items.length === 0) {
      toast.error('Select at least one item to import.');
      return;
    }
    onImport({ items, type });
    toast.success(`✓ ${items.length} item${items.length > 1 ? 's' : ''} imported from receipt`);
    handleClose();
  }, [parsed, selectedItems, type, onImport, toast, handleClose]);

  if (!open) return null;

  return (
    <div className="sheet-overlay" onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Scan Receipt">
        <div className="sheet-handle" />

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-5)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
            <div className="import-icon-badge ocr-badge">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 9a2 2 0 0 1 2-2h.93a2 2 0 0 0 1.664-.89l.812-1.22A2 2 0 0 1 10.07 4h3.86a2 2 0 0 1 1.664.89l.812 1.22A2 2 0 0 0 18.07 7H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
                <circle cx="12" cy="13" r="3"/>
              </svg>
            </div>
            <div>
              <div style={{ fontWeight: 'var(--fw-bold)', fontSize: 'var(--text-lg)' }}>Scan Receipt</div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                {step === 'upload' ? 'Take a photo or upload an image' :
                 step === 'processing' ? 'Reading your receipt…' :
                 `${parsed?.items.length || 0} items found`}
              </div>
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={handleClose} style={{ padding: 'var(--space-2)' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        {/* ── STEP: Upload ── */}
        {step === 'upload' && (
          <>
            {/* Hidden inputs */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={handleFileSelected}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              style={{ display: 'none' }}
              onChange={handleFileSelected}
            />

            {/* Upload area */}
            <div
              className="ocr-dropzone"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file && file.type.startsWith('image/')) {
                  const url = URL.createObjectURL(file);
                  setImageUrl(url);
                  runOcr(url);
                }
              }}
            >
              <div className="ocr-dropzone-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <polyline points="17 8 12 3 7 8"/>
                  <line x1="12" y1="3" x2="12" y2="15"/>
                </svg>
              </div>
              <p style={{ fontWeight: 'var(--fw-semibold)', color: 'var(--color-text)', marginBottom: 'var(--space-1)' }}>
                Drop receipt image here
              </p>
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-muted)' }}>
                or tap to browse files
              </p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)', marginTop: 'var(--space-4)' }}>
              <button
                id="ocr-camera-btn"
                type="button"
                className="btn btn-primary"
                onClick={() => cameraInputRef.current?.click()}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 9a2 2 0 0 1 2-2h.93a2 2 0 0 0 1.664-.89l.812-1.22A2 2 0 0 1 10.07 4h3.86a2 2 0 0 1 1.664.89l.812 1.22A2 2 0 0 0 18.07 7H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
                  <circle cx="12" cy="13" r="3"/>
                </svg>
                Camera
              </button>
              <button
                id="ocr-gallery-btn"
                type="button"
                className="btn btn-outline"
                onClick={() => fileInputRef.current?.click()}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect width="18" height="18" x="3" y="3" rx="2" ry="2"/>
                  <circle cx="9" cy="9" r="2"/>
                  <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>
                </svg>
                Gallery
              </button>
            </div>

            <div className="ocr-tips">
              <p style={{ fontWeight: 'var(--fw-semibold)', fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginBottom: 'var(--space-2)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Tips for best results
              </p>
              {[
                'Good lighting, no shadows',
                'Receipt flat on a surface',
                'All text visible in frame',
                'Printed receipts work best',
              ].map((tip, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 'var(--space-1)', fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)' }}>
                  <span style={{ color: 'var(--color-success)', fontWeight: 'bold' }}>✓</span>
                  {tip}
                </div>
              ))}
            </div>
          </>
        )}

        {/* ── STEP: Processing ── */}
        {step === 'processing' && (
          <div className="ocr-processing">
            {imageUrl && (
              <div className="ocr-image-preview">
                <img src={imageUrl} alt="Receipt being scanned" />
                <div className="ocr-scan-overlay">
                  <div className="ocr-scan-line" />
                </div>
              </div>
            )}
            <div className="ocr-progress-wrap">
              <div className="ocr-progress-bar">
                <div className="ocr-progress-fill" style={{ width: `${ocrProgress}%` }} />
              </div>
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)', marginTop: 'var(--space-2)', textAlign: 'center' }}>
                {ocrStatus} {ocrProgress > 0 ? `${ocrProgress}%` : ''}
              </p>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', textAlign: 'center', marginTop: 'var(--space-1)' }}>
                First scan downloads ~10MB of OCR data (cached after)
              </p>
            </div>
          </div>
        )}

        {/* ── STEP: Review ── */}
        {step === 'review' && parsed && (
          <>
            {/* Image thumbnail */}
            {imageUrl && (
              <div style={{ display: 'flex', gap: 'var(--space-3)', marginBottom: 'var(--space-4)', alignItems: 'flex-start' }}>
                <img
                  src={imageUrl}
                  alt="Scanned receipt"
                  style={{ width: 72, height: 90, objectFit: 'cover', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}
                />
                <div>
                  <p style={{ fontWeight: 'var(--fw-semibold)', fontSize: 'var(--text-sm)' }}>
                    {parsed.items.length} item{parsed.items.length !== 1 ? 's' : ''} detected
                  </p>
                  {parsed.grandTotal && (
                    <p style={{ color: 'var(--color-text-muted)', fontSize: 'var(--text-xs)', marginTop: 'var(--space-1)' }}>
                      Grand total: ₹{parsed.grandTotal.toLocaleString('en-IN')}
                    </p>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setStep('upload')}
                    style={{ padding: '4px 8px', fontSize: 'var(--text-xs)', marginTop: 'var(--space-2)', color: 'var(--color-primary)' }}
                  >
                    ↺ Re-scan
                  </button>
                </div>
              </div>
            )}

            {/* Transaction type */}
            <div className="form-group mb-4">
              <label className="form-label">Import as</label>
              <div className="type-toggle" style={{ borderRadius: 'var(--radius-md)' }}>
                <button
                  type="button"
                  className={`type-btn ${type === 'sale' ? 'active sale' : ''}`}
                  onClick={() => setType('sale')}
                >Sale (बिक्री)</button>
                <button
                  type="button"
                  className={`type-btn ${type === 'purchase' ? 'active purchase' : ''}`}
                  onClick={() => setType('purchase')}
                >Purchase (खरीद)</button>
              </div>
            </div>

            {/* Warnings */}
            {parsed.warnings.length > 0 && (
              <div className="ocr-warning-box">
                {parsed.warnings.map((w, i) => (
                  <p key={i} style={{ fontSize: 'var(--text-xs)', display: 'flex', gap: 'var(--space-2)', alignItems: 'flex-start' }}>
                    <span>⚠</span>{w}
                  </p>
                ))}
              </div>
            )}

            {/* Items list */}
            {parsed.items.length > 0 ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
                  <label className="form-label">Select items to import</label>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: 'var(--text-xs)', color: 'var(--color-primary)', padding: '2px 8px' }}
                    onClick={() => {
                      if (selectedItems.size === parsed.items.length) setSelectedItems(new Set());
                      else setSelectedItems(new Set(parsed.items.map((_, i) => i)));
                    }}
                  >
                    {selectedItems.size === parsed.items.length ? 'Deselect all' : 'Select all'}
                  </button>
                </div>
                <div className="ocr-items-list">
                  {parsed.items.map((item, i) => (
                    <label
                      key={i}
                      className={`ocr-item-row ${selectedItems.has(i) ? 'selected' : ''}`}
                      htmlFor={`ocr-item-${i}`}
                    >
                      <input
                        id={`ocr-item-${i}`}
                        type="checkbox"
                        checked={selectedItems.has(i)}
                        onChange={() => toggleItem(i)}
                        style={{ display: 'none' }}
                      />
                      <div className="ocr-item-check">
                        {selectedItems.has(i) && (
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                            <polyline points="20 6 9 17 4 12"/>
                          </svg>
                        )}
                      </div>
                      <div className="ocr-item-info">
                        <span style={{ fontWeight: 'var(--fw-semibold)', fontSize: 'var(--text-sm)' }}>{item.itemName}</span>
                        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                          {item.qty} × ₹{item.unitPrice.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <span style={{ fontWeight: 'var(--fw-bold)', color: type === 'sale' ? 'var(--color-success)' : 'var(--color-warning)', whiteSpace: 'nowrap' }}>
                        ₹{item.total.toLocaleString('en-IN')}
                      </span>
                    </label>
                  ))}
                </div>

                {/* Selected summary */}
                {selectedItems.size > 0 && (
                  <div className="ocr-summary-row">
                    <span>{selectedItems.size} item{selectedItems.size !== 1 ? 's' : ''} selected</span>
                    <span style={{ fontWeight: 'var(--fw-bold)' }}>
                      ₹{parsed.items
                        .filter((_, i) => selectedItems.has(i))
                        .reduce((sum, item) => sum + item.total, 0)
                        .toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </span>
                  </div>
                )}
              </>
            ) : (
              <div className="empty-state" style={{ padding: 'var(--space-8) var(--space-4)' }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ width: 48, height: 48, opacity: 0.3 }}>
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                  <polyline points="14 2 14 8 20 8"/>
                </svg>
                <h3>No items found</h3>
                <p>The image may be unclear or the receipt format is unsupported. Try again with a clearer photo.</p>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setStep('upload')}
                  style={{ marginTop: 'var(--space-2)' }}
                >
                  Try again
                </button>
              </div>
            )}

            {/* Import Button */}
            {parsed.items.length > 0 && (
              <button
                id="ocr-import-btn"
                type="button"
                className="btn btn-primary btn-full btn-lg"
                onClick={handleImport}
                disabled={selectedItems.size === 0}
                style={{ marginTop: 'var(--space-4)' }}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <polyline points="7 10 12 15 17 10"/>
                  <line x1="12" y1="15" x2="12" y2="3"/>
                </svg>
                Import {selectedItems.size} Item{selectedItems.size !== 1 ? 's' : ''}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
