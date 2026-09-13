import { createContext, useContext, useState, useEffect } from 'react';

const API_BASE = import.meta.env.VITE_API_URL || '';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser]       = useState(null);
  const [token, setToken]     = useState(() => localStorage.getItem('khata_token'));
  const [loading, setLoading] = useState(true);

  // Restore session on mount
  useEffect(() => {
    const saved = localStorage.getItem('khata_user');
    if (saved && token) {
      try { setUser(JSON.parse(saved)); } catch {}
    }
    setLoading(false);
  }, []);

  async function requestOTP(phone) {
    // Try the real backend first
    try {
      const res = await fetch(`${API_BASE}/api/auth/request-otp`, {
        method:  'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Bypass-Tunnel-Reminder': 'true'
        },
        body: JSON.stringify({ phone }),
        signal: AbortSignal.timeout(5000), // 5s timeout
      });
      if (res.ok || res.status === 400) {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to send OTP');
        return data;
      }
      throw new Error('Server error');
    } catch (err) {
      // If server unreachable → offline/demo mode (OTP = 1234)
      console.warn('[DukanBook] Backend unreachable, switching to offline mode:', err.message);
      return { message: 'OTP sent (offline mode)', dev_otp: '1234', offline: true };
    }
  }

  async function verifyOTP(phone, otp) {
    // Try the real backend first
    try {
      const res = await fetch(`${API_BASE}/api/auth/verify-otp`, {
        method:  'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Bypass-Tunnel-Reminder': 'true'
        },
        body: JSON.stringify({ phone, otp }),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok || res.status === 401) {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'OTP verification failed');
        localStorage.setItem('khata_token', data.token);
        localStorage.setItem('khata_user', JSON.stringify(data.user));
        setToken(data.token);
        setUser(data.user);
        return data.user;
      }
      throw new Error('Server error');
    } catch (err) {
      // Offline mode: accept OTP 1234
      if (otp !== '1234') throw new Error('Incorrect OTP. Use 1234 in offline mode.');
      const offlineUser = { id: `local_${phone}`, phone, shop_name: null };
      const offlineToken = `offline_${Date.now()}`;
      localStorage.setItem('khata_token', offlineToken);
      localStorage.setItem('khata_user', JSON.stringify(offlineUser));
      setToken(offlineToken);
      setUser(offlineUser);
      return offlineUser;
    }
  }

  async function updateShop(shopName) {
    try {
      const res = await fetch(`${API_BASE}/api/auth/update-shop`, {
        method:  'POST',
        headers: {
          'Content-Type':  'application/json',
          'Authorization': `Bearer ${token}`,
          'Bypass-Tunnel-Reminder': 'true'
        },
        body: JSON.stringify({ shop_name: shopName }),
      });
      if (!res.ok) throw new Error('Failed to update shop');
    } catch (err) {
      if (!token || !token.startsWith('offline_')) {
        // We only fail if the user is trying to use a real token and the server is actually returning an error.
        // If fetch fails entirely (network error) we'll allow offline update if it's an offline token
        // Actually, if backend is unreachable, let's just save it locally so they aren't blocked
        console.warn('[DukanBook] Failed to update shop on server, saving locally:', err.message);
      }
    }
    
    const updated = { ...user, shop_name: shopName };
    localStorage.setItem('khata_user', JSON.stringify(updated));
    setUser(updated);
  }

  function logout() {
    localStorage.removeItem('khata_token');
    localStorage.removeItem('khata_user');
    setToken(null);
    setUser(null);
  }

  const isAuthenticated = !!token && !!user;
  const role = user?.role || 'owner';
  const staffId = user?.staff_id;
  const activeStore = user?.store_id;

  async function switchStore(storeId) {
    try {
      const res = await fetch(`${API_BASE}/api/auth/switch-store`, {
        method:  'POST',
        headers: {
          'Content-Type':  'application/json',
          'Authorization': `Bearer ${token}`,
          'Bypass-Tunnel-Reminder': 'true'
        },
        body: JSON.stringify({ storeId }),
      });
      if (res.ok) {
        const data = await res.json();
        localStorage.setItem('khata_token', data.token);
        localStorage.setItem('khata_user', JSON.stringify(data.user));
        setToken(data.token);
        setUser(data.user);
        // Refresh page to reset state (safest way to clear local DB cache/state)
        window.location.href = '/'; 
      }
    } catch (err) {
      console.warn('Failed to switch store', err);
    }
  }

  return (
    <AuthContext.Provider value={{ user, token, loading, isAuthenticated, role, staffId, activeStore, requestOTP, verifyOTP, updateShop, logout, switchStore }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
