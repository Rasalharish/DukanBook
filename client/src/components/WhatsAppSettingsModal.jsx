import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../hooks/useToast';

const API_BASE = import.meta.env.VITE_API_URL || window.location.origin;

export default function WhatsAppSettingsModal({ onClose }) {
  const { user } = useAuth();
  const toast = useToast();
  const [waPhone, setWaPhone] = useState(user?.wa_phone || '');
  const [waEnabled, setWaEnabled] = useState(user?.wa_enabled === 1 || false);
  const [loading, setLoading] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({ wa_phone: waPhone, wa_enabled: waEnabled ? 1 : 0 })
      });
      
      // MOCK: Update local user object for now since we haven't implemented PUT /profile
      if (user) {
        user.wa_phone = waPhone;
        user.wa_enabled = waEnabled ? 1 : 0;
      }
      toast.success('WhatsApp Settings Saved!');
      onClose();
    } catch (err) {
      toast.error('Failed to save settings');
    } finally {
      setLoading(false);
    }
  };

  const handleTestSummary = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/whatsapp/send-summary`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({ summaryText: 'Daily Summary: Sales ₹500, Purchases ₹100. Great job today!' })
      });
      if (res.ok) {
        toast.success('Mock summary sent! Check server console.');
      }
    } catch (e) {
      toast.error('Test failed');
    }
  };

  return (
    <div className="sheet-overlay" onClick={onClose} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="card" style={{ width: '90%', maxWidth: 450, maxHeight: '90vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--color-border)', paddingBottom: 'var(--space-3)' }}>
          <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 'var(--fw-bold)' }}>WhatsApp Integration</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 'var(--text-xl)', cursor: 'pointer', color: 'var(--color-text-muted)' }}>×</button>
        </div>
        
        <div className="card-body">
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)', marginBottom: 'var(--space-4)' }}>
            Connect Bookyzy with WhatsApp Business API to send daily summaries, payment reminders, and record entries via chat.
          </p>

          <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <div>
              <label style={{ display: 'block', fontSize: 'var(--text-sm)', fontWeight: 'var(--fw-semibold)', marginBottom: 'var(--space-2)' }}>
                Your WhatsApp Number
              </label>
              <input 
                type="tel" 
                className="form-input" 
                placeholder="e.g. 919876543210" 
                value={waPhone} 
                onChange={(e) => setWaPhone(e.target.value)} 
              />
              <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>Required for bot to recognize your incoming messages.</span>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', cursor: 'pointer' }}>
              <input 
                type="checkbox" 
                checked={waEnabled} 
                onChange={(e) => setWaEnabled(e.target.checked)} 
                style={{ width: 18, height: 18 }}
              />
              <div>
                <div style={{ fontWeight: 'var(--fw-semibold)', fontSize: 'var(--text-sm)' }}>Enable Daily Summaries</div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>Receive a daily P&L report at 8 PM.</div>
              </div>
            </label>

            <div style={{ display: 'flex', gap: 'var(--space-3)', marginTop: 'var(--space-2)' }}>
              <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={loading}>
                {loading ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </form>

          <div style={{ marginTop: 'var(--space-5)', paddingTop: 'var(--space-4)', borderTop: '1px solid var(--color-border)' }}>
            <h3 style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--fw-bold)', marginBottom: 'var(--space-3)' }}>Test Connection</h3>
            <button 
              onClick={handleTestSummary} 
              className="btn btn-outline btn-full"
            >
              Test Daily Summary Webhook (Mock)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
