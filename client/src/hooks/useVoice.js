import { useState, useRef, useCallback } from 'react';

/**
 * useVoice — Web Speech API hook for voice-to-text entry
 *
 * Supports Hindi and English.
 * Designed to be swapped for Google Cloud Speech-to-Text
 * in a later phase without changing the calling component.
 *
 * Usage:
 *   const { listening, transcript, startListening, stopListening, supported } = useVoice({ lang: 'hi-IN' });
 */
export function useVoice({ lang = 'hi-IN', onResult, onError } = {}) {
  const [listening, setListening]     = useState(false);
  const [transcript, setTranscript]   = useState('');
  const recognitionRef                = useRef(null);

  const supported = typeof window !== 'undefined'
    && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  const startListening = useCallback(() => {
    if (!supported) {
      onError?.('Voice input not supported in this browser');
      return;
    }

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SR();
    recognition.lang              = lang;        // 'hi-IN' or 'en-IN'
    recognition.continuous        = false;
    recognition.interimResults    = true;
    recognition.maxAlternatives   = 1;

    recognition.onresult = (event) => {
      const result = Array.from(event.results)
        .map(r => r[0].transcript)
        .join(' ');
      setTranscript(result);
      if (event.results[event.results.length - 1].isFinal) {
        onResult?.(result);
      }
    };

    recognition.onerror = (event) => {
      console.warn('[Voice] Error:', event.error);
      setListening(false);
      if (event.error === 'not-allowed') {
        onError?.('Microphone permission denied. Please allow mic access.');
      } else if (event.error !== 'aborted') {
        onError?.(event.error);
      }
    };

    recognition.onend = () => setListening(false);

    recognition.start();
    recognitionRef.current = recognition;
    setListening(true);
    setTranscript('');
  }, [supported, lang, onResult, onError]);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    setListening(false);
  }, []);

  const toggleListening = useCallback(() => {
    if (listening) stopListening();
    else startListening();
  }, [listening, startListening, stopListening]);

  return { listening, transcript, startListening, stopListening, toggleListening, supported };
}
