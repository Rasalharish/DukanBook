/**
 * SmsIngestSetupModal.jsx
 *
 * Beautiful step-by-step guide for setting up automatic SMS → Entry forwarding.
 * Shows the user their personal webhook URL and walks them through
 * installing "SMS Forwarder" and configuring it in 3 steps.
 */

import { useState } from 'react';
import { useAuth } from '../context/AuthContext';

const API_BASE = import.meta.env.VITE_API_URL || window.location.origin;

// Recommended free SMS forwarder apps
const FORWARDER_APPS = [
  {
    name: 'SMS Forwarder (Bogosorg)',
    url:  'https://play.google.com/store/apps/details?id=bogosort.app.smsforwarder',
    free: true,
    note: 'Most popular, simple webhook setup',
  },
  {
    name: 'SMS to Webhook',
    url:  'https://play.google.com/store/apps/details?id=com.mystral.smstowebhook',
    free: true,
    note: 'Lightweight, minimal permissions',
  },
  {
    name: 'MacroDroid',
    url:  'https://play.google.com/store/apps/details?id=com.arlosoft.macrodroid',
    free: true,
    note: 'Advanced automation, free tier',
  },
];

const SMS_FILTER = 'GPay|PhonePe|Paytm|HDFC|SBI|ICICI|Axis|credited|debited|UPI';

export default function SmsIngestSetupModal({ onClose }) {
  const { user } = useAuth();
  const [copiedUrl,    setCopiedUrl]    = useState(false);
  const [copiedFilter, setCopiedFilter] = useState(false);
  const [step,         setStep]         = useState(1);

  const webhookUrl = user?.ingest_token
    ? `${API_BASE}/api/sms-ingest?token=${user.ingest_token}`
    : null;

  function copyText(text, setCopied) {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <div style={S.overlay} onClick={e => e.target === e.currentTarget && onClose()}>
      <div style={S.modal}>
        {/* Header */}
        <div style={S.header}>
          <div style={S.headerLeft}>
            <div style={S.headerIcon}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
              </svg>
            </div>
            <div>
              <div style={S.headerTitle}>Auto SMS Entry</div>
              <div style={S.headerSub}>Automatic GPay → Ledger</div>
            </div>
          </div>
          <button style={S.closeBtn} onClick={onClose}>✕</button>
        </div>

        <div style={S.body}>
          {/* How it works banner */}
          <div style={S.infoBanner}>
            <span style={S.infoBannerIcon}>⚡</span>
            <span style={S.infoBannerText}>
              Every GPay, PhonePe or bank SMS is automatically saved as a ledger entry — no manual typing needed.
            </span>
          </div>

          {/* Step tabs */}
          <div style={S.stepTabs}>
            {[1, 2, 3].map(n => (
              <button
                key={n}
                style={{ ...S.stepTab, ...(step === n ? S.stepTabActive : {}) }}
                onClick={() => setStep(n)}
              >
                Step {n}
              </button>
            ))}
          </div>

          {/* ─── Step 1: Install app ─── */}
          {step === 1 && (
            <div style={S.stepContent}>
              <div style={S.stepTitle}>📱 Install a free SMS Forwarder app</div>
              <p style={S.stepDesc}>
                Choose any one of these free apps from the Play Store:
              </p>
              <div style={S.appList}>
                {FORWARDER_APPS.map(app => (
                  <a
                    key={app.name}
                    href={app.url}
                    target="_blank"
                    rel="noreferrer"
                    style={S.appCard}
                  >
                    <div style={S.appCardLeft}>
                      <div style={S.appName}>{app.name}</div>
                      <div style={S.appNote}>{app.note}</div>
                    </div>
                    <div style={S.freeBadge}>FREE</div>
                  </a>
                ))}
              </div>
              <button style={S.nextBtn} onClick={() => setStep(2)}>
                I installed it → Next
              </button>
            </div>
          )}

          {/* ─── Step 2: Configure webhook URL ─── */}
          {step === 2 && (
            <div style={S.stepContent}>
              <div style={S.stepTitle}>🔗 Add your webhook URL</div>
              <p style={S.stepDesc}>
                In the SMS Forwarder app, create a new rule and paste this as your <strong>Webhook URL</strong>:
              </p>

              {webhookUrl ? (
                <>
                  <div style={S.urlBox}>
                    <code style={S.urlText}>{webhookUrl}</code>
                    <button
                      style={{ ...S.copyBtn, ...(copiedUrl ? S.copyBtnDone : {}) }}
                      onClick={() => copyText(webhookUrl, setCopiedUrl)}
                    >
                      {copiedUrl ? '✓ Copied!' : 'Copy'}
                    </button>
                  </div>
                  <div style={S.urlNote}>
                    🔒 This URL is unique to your account. Don't share it with others.
                  </div>
                </>
              ) : (
                <div style={S.offlineNote}>
                  ⚠️ Connect to your server to get your personal webhook URL. It's generated on login.
                </div>
              )}

              <div style={S.configRow}>
                <div style={S.configLabel}>Method</div>
                <div style={S.configValue}>POST</div>
              </div>
              <div style={S.configRow}>
                <div style={S.configLabel}>Body field</div>
                <div style={S.configValue}><code>sms</code> (or <code>message</code>)</div>
              </div>

              <button style={S.nextBtn} onClick={() => setStep(3)}>
                Done → Next
              </button>
              <button style={S.backBtn} onClick={() => setStep(1)}>← Back</button>
            </div>
          )}

          {/* ─── Step 3: Set filter ─── */}
          {step === 3 && (
            <div style={S.stepContent}>
              <div style={S.stepTitle}>🔍 Set SMS filter (optional but recommended)</div>
              <p style={S.stepDesc}>
                To only forward payment SMS (not all SMS), add this filter pattern:
              </p>

              <div style={S.urlBox}>
                <code style={S.urlText}>{SMS_FILTER}</code>
                <button
                  style={{ ...S.copyBtn, ...(copiedFilter ? S.copyBtnDone : {}) }}
                  onClick={() => copyText(SMS_FILTER, setCopiedFilter)}
                >
                  {copiedFilter ? '✓ Copied!' : 'Copy'}
                </button>
              </div>

              <div style={S.successCard}>
                <div style={S.successCardIcon}>✅</div>
                <div>
                  <div style={S.successCardTitle}>You're all set!</div>
                  <div style={S.successCardSub}>
                    Send yourself a test payment on GPay and it will appear in your Ledger within seconds.
                  </div>
                </div>
              </div>

              <div style={S.tipBox}>
                <strong>💡 Tip:</strong> The app skips duplicate entries automatically using the UPI reference number, so you'll never see double entries even if the same SMS is forwarded twice.
              </div>

              <button style={S.doneBtn} onClick={onClose}>
                🎉 All done — close
              </button>
              <button style={S.backBtn} onClick={() => setStep(2)}>← Back</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Styles ─────────────────────────────────────────────────────
const S = {
  overlay: {
    position: 'fixed', inset: 0,
    background: 'hsla(240,20%,12%,0.55)',
    backdropFilter: 'blur(6px)',
    zIndex: 300,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    padding: '16px',
  },
  modal: {
    width: '100%', maxWidth: 480,
    background: 'white',
    borderRadius: 24,
    boxShadow: '0 24px 64px rgba(0,0,0,0.18)',
    overflow: 'hidden',
    maxHeight: '90dvh',
    display: 'flex', flexDirection: 'column',
  },
  header: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '20px 24px',
    background: 'linear-gradient(135deg, hsl(247,72%,38%), hsl(247,72%,52%))',
    flexShrink: 0,
  },
  headerLeft:  { display: 'flex', alignItems: 'center', gap: 12 },
  headerIcon: {
    width: 44, height: 44,
    borderRadius: 12,
    background: 'rgba(255,255,255,0.2)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { color: 'white', fontSize: 16, fontWeight: 700 },
  headerSub:   { color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 2 },
  closeBtn: {
    width: 32, height: 32, borderRadius: '50%',
    border: 'none', background: 'rgba(255,255,255,0.2)',
    color: 'white', fontSize: 14, fontWeight: 700,
    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  body: { padding: '20px 24px 24px', overflowY: 'auto', flexShrink: 1 },
  infoBanner: {
    display: 'flex', alignItems: 'flex-start', gap: 10,
    background: 'hsl(247,72%,97%)',
    border: '1px solid hsl(247,72%,88%)',
    borderRadius: 12, padding: '12px 16px',
    marginBottom: 20,
  },
  infoBannerIcon: { fontSize: 18, flexShrink: 0 },
  infoBannerText: { fontSize: 13, color: 'hsl(247,72%,30%)', lineHeight: 1.5, fontWeight: 500 },

  stepTabs: {
    display: 'flex', gap: 8, marginBottom: 20,
    borderBottom: '2px solid hsl(240,12%,92%)',
    paddingBottom: 12,
  },
  stepTab: {
    padding: '6px 16px',
    borderRadius: 20,
    border: '1.5px solid hsl(240,12%,88%)',
    background: 'transparent',
    color: 'hsl(240,10%,42%)',
    fontSize: 13, fontWeight: 600, cursor: 'pointer',
  },
  stepTabActive: {
    background: 'hsl(247,72%,38%)',
    borderColor: 'hsl(247,72%,38%)',
    color: 'white',
  },
  stepContent: { display: 'flex', flexDirection: 'column', gap: 12 },
  stepTitle: { fontSize: 16, fontWeight: 700, color: 'hsl(240,20%,12%)' },
  stepDesc: { fontSize: 13, color: 'hsl(240,10%,42%)', lineHeight: 1.6, margin: 0 },

  appList: { display: 'flex', flexDirection: 'column', gap: 8 },
  appCard: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '12px 14px',
    border: '1.5px solid hsl(240,12%,90%)',
    borderRadius: 12,
    textDecoration: 'none', color: 'inherit',
    transition: 'border-color 0.15s',
  },
  appCardLeft: { flex: 1 },
  appName:    { fontSize: 13, fontWeight: 600, color: 'hsl(240,20%,12%)' },
  appNote:    { fontSize: 11, color: 'hsl(240,10%,55%)', marginTop: 2 },
  freeBadge: {
    background: 'hsl(152,60%,92%)', color: 'hsl(152,60%,30%)',
    fontSize: 10, fontWeight: 800, letterSpacing: '0.08em',
    padding: '3px 8px', borderRadius: 20,
  },

  urlBox: {
    display: 'flex', alignItems: 'center', gap: 8,
    background: 'hsl(240,15%,96%)',
    border: '1.5px solid hsl(240,12%,88%)',
    borderRadius: 10, padding: '10px 14px',
  },
  urlText: {
    flex: 1, fontSize: 11, color: 'hsl(247,72%,38%)',
    fontFamily: 'monospace',
    wordBreak: 'break-all', lineHeight: 1.5,
  },
  copyBtn: {
    flexShrink: 0, padding: '6px 12px',
    background: 'hsl(247,72%,38%)', color: 'white',
    border: 'none', borderRadius: 8,
    fontSize: 12, fontWeight: 700, cursor: 'pointer',
  },
  copyBtnDone: { background: 'hsl(152,60%,40%)' },
  urlNote: { fontSize: 11, color: 'hsl(240,10%,55%)', lineHeight: 1.5 },
  offlineNote: {
    padding: 12, background: 'hsl(38,92%,95%)',
    borderRadius: 10, fontSize: 13, color: 'hsl(38,60%,30%)',
  },

  configRow: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '8px 14px',
    background: 'hsl(240,15%,97%)', borderRadius: 8,
  },
  configLabel: { fontSize: 12, fontWeight: 600, color: 'hsl(240,10%,42%)', textTransform: 'uppercase', letterSpacing: '0.05em' },
  configValue: { fontSize: 13, fontWeight: 600, color: 'hsl(240,20%,12%)' },

  successCard: {
    display: 'flex', alignItems: 'flex-start', gap: 14,
    background: 'hsl(152,60%,95%)',
    border: '1px solid hsl(152,60%,80%)',
    borderRadius: 12, padding: '14px 16px',
  },
  successCardIcon:  { fontSize: 24, flexShrink: 0 },
  successCardTitle: { fontSize: 14, fontWeight: 700, color: 'hsl(152,60%,25%)' },
  successCardSub:   { fontSize: 12, color: 'hsl(152,60%,35%)', marginTop: 4, lineHeight: 1.5 },

  tipBox: {
    background: 'hsl(247,72%,97%)',
    border: '1px solid hsl(247,72%,88%)',
    borderRadius: 10, padding: '10px 14px',
    fontSize: 12, color: 'hsl(247,72%,30%)', lineHeight: 1.6,
  },

  nextBtn: {
    width: '100%', padding: '14px', marginTop: 4,
    background: 'linear-gradient(135deg, hsl(247,72%,38%), hsl(247,72%,52%))',
    color: 'white', border: 'none', borderRadius: 12,
    fontSize: 14, fontWeight: 700, cursor: 'pointer',
    boxShadow: '0 6px 20px hsla(247,72%,38%,0.3)',
  },
  doneBtn: {
    width: '100%', padding: '14px', marginTop: 4,
    background: 'linear-gradient(135deg, hsl(152,60%,38%), hsl(152,60%,50%))',
    color: 'white', border: 'none', borderRadius: 12,
    fontSize: 14, fontWeight: 700, cursor: 'pointer',
    boxShadow: '0 6px 20px hsla(152,60%,40%,0.3)',
  },
  backBtn: {
    width: '100%', padding: '10px',
    background: 'transparent', color: 'hsl(240,10%,55%)',
    border: 'none', borderRadius: 12,
    fontSize: 13, fontWeight: 600, cursor: 'pointer',
  },
};
