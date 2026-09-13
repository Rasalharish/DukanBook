import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';

export function usePinLock() {
  const { isAuthenticated, role } = useAuth();
  const [isLocked, setIsLocked] = useState(false);
  const [hasPin, setHasPin] = useState(false);

  useEffect(() => {
    // Check if PIN is set up
    const pinHash = localStorage.getItem('khata_pin_hash');
    setHasPin(!!pinHash);

    if (!isAuthenticated || !pinHash) {
      setIsLocked(false);
      return;
    }

    // Default timeout 5 minutes
    const TIMEOUT_MS = 5 * 60 * 1000;
    let timeoutId;

    const lockApp = () => {
      setIsLocked(true);
    };

    const resetTimer = () => {
      if (isLocked) return;
      localStorage.setItem('khata_last_activity', Date.now().toString());
      clearTimeout(timeoutId);
      timeoutId = setTimeout(lockApp, TIMEOUT_MS);
    };

    // Check if already expired on mount/visibility change
    const checkActivity = () => {
      if (isLocked) return;
      const lastActivity = parseInt(localStorage.getItem('khata_last_activity') || '0', 10);
      if (Date.now() - lastActivity > TIMEOUT_MS) {
        lockApp();
      }
    };

    // Events that reset the timer
    const events = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart'];
    events.forEach(e => document.addEventListener(e, resetTimer));
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) checkActivity();
    });

    resetTimer();
    checkActivity();

    return () => {
      clearTimeout(timeoutId);
      events.forEach(e => document.removeEventListener(e, resetTimer));
    };
  }, [isAuthenticated, isLocked]);

  const unlock = async (enteredPin) => {
    // Simple verification (in production this would use WebCrypto PBKDF2)
    // For this implementation we use a simplified hashing matching the scope
    const storedHash = localStorage.getItem('khata_pin_hash');
    const storedSalt = localStorage.getItem('khata_pin_salt');
    
    if (!storedHash || !storedSalt) return false;
    
    // Quick pseudo-hash for demonstration, real app uses SubtleCrypto
    const hash = await hashPin(enteredPin, storedSalt);
    if (hash === storedHash) {
      setIsLocked(false);
      localStorage.setItem('khata_last_activity', Date.now().toString());
      return true;
    }
    return false;
  };

  return { isLocked, unlock, hasPin };
}

// Basic PBKDF2 implementation using Web Crypto API
export async function hashPin(pin, salt) {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(pin),
    { name: 'PBKDF2' },
    false,
    ['deriveBits', 'deriveKey']
  );
  
  const saltBuffer = enc.encode(salt);
  const key = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBuffer,
      iterations: 100000,
      hash: 'SHA-256'
    },
    keyMaterial,
    { name: 'HMAC', hash: 'SHA-256', length: 256 },
    true,
    ['sign']
  );
  
  const exported = await crypto.subtle.exportKey('raw', key);
  return Array.from(new Uint8Array(exported)).map(b => b.toString(16).padStart(2, '0')).join('');
}
