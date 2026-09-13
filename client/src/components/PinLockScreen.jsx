import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';

export default function PinLockScreen({ unlock }) {
  const { logout } = useAuth();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [attempts, setAttempts] = useState(0);

  const handleKeyPress = async (digit) => {
    setError('');
    const newPin = pin + digit;
    setPin(newPin);
    
    if (newPin.length === 4) {
      const success = await unlock(newPin);
      if (!success) {
        setPin('');
        const newAttempts = attempts + 1;
        setAttempts(newAttempts);
        if (newAttempts >= 5) {
          logout(); // Force logout on 5 failed attempts
        } else {
          setError(`Incorrect PIN. ${5 - newAttempts} attempts remaining.`);
        }
      }
    }
  };

  const handleDelete = () => {
    setPin(pin.slice(0, -1));
    setError('');
  };

  return (
    <div className="fixed inset-0 bg-[var(--bg-primary)] z-50 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <h2 className="text-2xl font-semibold mb-2">App Locked</h2>
          <p className="text-[var(--text-secondary)] text-sm">Enter your 4-digit PIN</p>
        </div>

        <div className="flex justify-center gap-4 mb-8">
          {[0, 1, 2, 3].map(i => (
            <div 
              key={i}
              className={`w-4 h-4 rounded-full ${i < pin.length ? 'bg-[var(--accent)]' : 'bg-[var(--border-color)]'}`}
            />
          ))}
        </div>

        {error && <p className="text-center text-red-500 mb-4 text-sm">{error}</p>}

        <div className="grid grid-cols-3 gap-4 mb-8">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(num => (
            <button
              key={num}
              onClick={() => handleKeyPress(num.toString())}
              className="h-16 rounded-xl bg-[var(--bg-secondary)] text-xl font-medium active:bg-[var(--border-color)]"
            >
              {num}
            </button>
          ))}
          <div />
          <button
            onClick={() => handleKeyPress('0')}
            className="h-16 rounded-xl bg-[var(--bg-secondary)] text-xl font-medium active:bg-[var(--border-color)]"
          >
            0
          </button>
          <button
            onClick={handleDelete}
            className="h-16 rounded-xl bg-[var(--bg-secondary)] text-xl font-medium active:bg-[var(--border-color)] flex items-center justify-center"
          >
            <span className="material-icons">backspace</span>
          </button>
        </div>

        <button 
          onClick={logout}
          className="w-full text-center text-red-500 font-medium py-2"
        >
          Forgot PIN? Logout
        </button>
      </div>
    </div>
  );
}
