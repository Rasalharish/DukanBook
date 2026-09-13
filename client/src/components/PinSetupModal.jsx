import React, { useState } from 'react';
import { hashPin } from '../hooks/usePinLock';

export default function PinSetupModal({ onClose }) {
  const [step, setStep] = useState(1);
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');

  const currentPin = step === 1 ? pin : confirmPin;
  const setCurrentPin = step === 1 ? setPin : setConfirmPin;

  const handleKeyPress = async (digit) => {
    setError('');
    const newPin = currentPin + digit;
    setCurrentPin(newPin);
    
    if (newPin.length === 4) {
      if (step === 1) {
        setTimeout(() => setStep(2), 200);
      } else {
        if (pin === newPin) {
          // Success, save PIN
          const salt = crypto.randomUUID();
          const hash = await hashPin(pin, salt);
          localStorage.setItem('khata_pin_hash', hash);
          localStorage.setItem('khata_pin_salt', salt);
          onClose();
        } else {
          setError('PINs do not match. Try again.');
          setPin('');
          setConfirmPin('');
          setTimeout(() => setStep(1), 500);
        }
      }
    }
  };

  const handleDelete = () => {
    setCurrentPin(currentPin.slice(0, -1));
    setError('');
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-[var(--bg-primary)] w-full max-w-sm rounded-2xl p-6 shadow-xl relative">
        <button 
          onClick={onClose}
          className="absolute top-4 right-4 text-[var(--text-secondary)]"
        >
          <span className="material-icons">close</span>
        </button>

        <div className="text-center mb-6">
          <h2 className="text-xl font-semibold mb-1">Set App PIN</h2>
          <p className="text-[var(--text-secondary)] text-sm">
            {step === 1 ? 'Create a 4-digit PIN' : 'Confirm your PIN'}
          </p>
        </div>

        <div className="flex justify-center gap-4 mb-6">
          {[0, 1, 2, 3].map(i => (
            <div 
              key={i}
              className={`w-3 h-3 rounded-full ${i < currentPin.length ? 'bg-[var(--accent)]' : 'bg-[var(--border-color)]'}`}
            />
          ))}
        </div>

        {error && <p className="text-center text-red-500 mb-4 text-sm">{error}</p>}

        <div className="grid grid-cols-3 gap-3 mb-2">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(num => (
            <button
              key={num}
              onClick={() => handleKeyPress(num.toString())}
              className="h-14 rounded-xl bg-[var(--bg-secondary)] text-lg font-medium active:bg-[var(--border-color)]"
            >
              {num}
            </button>
          ))}
          <div />
          <button
            onClick={() => handleKeyPress('0')}
            className="h-14 rounded-xl bg-[var(--bg-secondary)] text-lg font-medium active:bg-[var(--border-color)]"
          >
            0
          </button>
          <button
            onClick={handleDelete}
            className="h-14 rounded-xl bg-[var(--bg-secondary)] text-lg font-medium active:bg-[var(--border-color)] flex items-center justify-center"
          >
            <span className="material-icons">backspace</span>
          </button>
        </div>
      </div>
    </div>
  );
}
