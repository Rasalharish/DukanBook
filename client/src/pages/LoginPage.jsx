import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/I18nContext';

const STEP = { PHONE: 'phone', OTP: 'otp', SETUP: 'setup' };

export default function LoginPage() {
  const { t, lang, switchLang } = useI18n();
  const { requestOTP, verifyOTP, updateShop, user } = useAuth();

  const [step, setStep]       = useState(user && !user.shop_name ? STEP.SETUP : STEP.PHONE);
  const [phone, setPhone]     = useState('');
  const [otp, setOtp]         = useState('');
  const [shopName, setShopName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');
  const [devOtp, setDevOtp]   = useState('');

  async function handleSendOtp(e) {
    e.preventDefault();
    if (!/^[6-9]\d{9}$/.test(phone)) {
      setError(t('errors.invalid_phone'));
      return;
    }
    setError('');
    setLoading(true);
    try {
      const data = await requestOTP('+91' + phone);
      if (data.dev_otp) setDevOtp(data.dev_otp);
      setStep(STEP.OTP);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e) {
    e.preventDefault();
    if (otp.length < 4) { setError(t('errors.invalid_otp')); return; }
    setError('');
    setLoading(true);
    try {
      const user = await verifyOTP('+91' + phone, otp);
      if (!user.shop_name) {
        setStep(STEP.SETUP);
      }
      // If shop_name exists, AuthProvider's state update triggers redirect
    } catch (err) {
      setError(err.message || t('errors.invalid_otp'));
    } finally {
      setLoading(false);
    }
  }

  async function handleSetup(e) {
    e.preventDefault();
    if (!shopName.trim()) { setError(t('errors.required_field')); return; }
    setLoading(true);
    try {
      await updateShop(shopName.trim());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      {/* Language switcher */}
      <div style={{ position: 'absolute', top: 'var(--space-4)', right: 'var(--space-4)' }}>
        <div className="lang-switcher">
          <button className={`lang-btn ${lang === 'en' ? 'active' : ''}`} onClick={() => switchLang('en')}>EN</button>
          <button className={`lang-btn ${lang === 'hi' ? 'active' : ''}`} onClick={() => switchLang('hi')}>हि</button>
        </div>
      </div>

      {/* Logo */}
      <div className="login-logo">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
          <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
        </svg>
      </div>

      <div className="login-card">
        {step === STEP.PHONE && (
          <form onSubmit={handleSendOtp} className="flex-col gap-6" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
            <div>
              <h1 className="login-title">{t('login.title')}</h1>
              <p className="login-subtitle">{t('login.subtitle')}</p>
            </div>

            <div className="form-group">
              <label className="form-label">Mobile Number</label>
              <div className="phone-input-wrap">
                <span className="phone-prefix">🇮🇳 +91</span>
                <input
                  id="phone-input"
                  type="tel"
                  placeholder={t('login.phone_placeholder')}
                  value={phone}
                  onChange={e => { setPhone(e.target.value.replace(/\D/g, '').slice(0,10)); setError(''); }}
                  inputMode="numeric"
                  maxLength={10}
                  autoFocus
                />
              </div>
              {error && <span className="form-error">⚠ {error}</span>}
            </div>

            <button id="send-otp-btn" type="submit" className="btn btn-primary btn-full btn-lg" disabled={loading}>
              {loading ? <span className="spinner" /> : t('login.send_otp')}
            </button>
          </form>
        )}

        {step === STEP.OTP && (
          <form onSubmit={handleVerifyOtp} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
            <div>
              <button type="button" className="btn btn-ghost btn-sm" style={{ marginBottom: 'var(--space-3)', padding: 0 }}
                onClick={() => { setStep(STEP.PHONE); setError(''); setOtp(''); }}>
                ← Back
              </button>
              <h2 className="login-title" style={{ fontSize: 'var(--text-xl)' }}>Verify OTP</h2>
              <p className="login-subtitle" style={{ marginBottom: 0 }}>Sent to +91 {phone}</p>
            </div>

            {devOtp && (
              <div style={{ background: 'var(--color-accent-ghost)', border: '1px solid var(--color-accent)', borderRadius: 'var(--radius-md)', padding: 'var(--space-3)', fontSize: 'var(--text-sm)', color: 'var(--color-accent)', fontWeight: 'var(--fw-semibold)' }}>
                🛠 {t('login.dev_hint')}: <strong>{devOtp}</strong>
              </div>
            )}

            <div className="form-group">
              <input
                id="otp-input"
                type="text"
                inputMode="numeric"
                placeholder="1 2 3 4"
                value={otp}
                onChange={e => { setOtp(e.target.value.replace(/\D/g, '').slice(0,4)); setError(''); }}
                className="form-input form-input-lg otp-input"
                maxLength={4}
                autoFocus
              />
              {error && <span className="form-error">⚠ {error}</span>}
            </div>

            <button id="verify-otp-btn" type="submit" className="btn btn-primary btn-full btn-lg" disabled={loading || otp.length < 4}>
              {loading ? <span className="spinner" /> : t('login.verify')}
            </button>

            <button type="button" className="btn btn-ghost btn-full btn-sm" style={{ color: 'var(--color-primary)' }}
              onClick={() => { setOtp(''); handleSendOtp({ preventDefault: () => {} }); }}>
              {t('login.resend')}
            </button>
          </form>
        )}

        {step === STEP.SETUP && (
          <form onSubmit={handleSetup} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
            <div>
              <div style={{ fontSize: '2.5rem', marginBottom: 'var(--space-3)' }}>🏪</div>
              <h2 className="login-title" style={{ fontSize: 'var(--text-xl)' }}>{t('login.setup_title')}</h2>
            </div>

            <div className="form-group">
              <input
                id="shop-name-input"
                type="text"
                placeholder={t('login.shop_name_placeholder')}
                value={shopName}
                onChange={e => setShopName(e.target.value)}
                className="form-input form-input-lg"
                autoFocus
              />
              {error && <span className="form-error">⚠ {error}</span>}
            </div>

            <button id="save-shop-btn" type="submit" className="btn btn-primary btn-full btn-lg" disabled={loading || !shopName.trim()}>
              {loading ? <span className="spinner" /> : t('login.save_continue')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
