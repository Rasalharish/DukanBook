/**
 * audio.js — Native Web Audio API sounds for UX feedback
 * Keeping it 100% offline, no external MP3 files needed.
 */

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

export function playSuccessChime() {
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }

  // Create two oscillators for a pleasing "chime" (major third interval)
  const osc1 = audioCtx.createOscillator();
  const osc2 = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();

  osc1.type = 'sine';
  osc2.type = 'sine';
  
  // Frequencies for a pleasant "ping" (C6 + E6)
  osc1.frequency.setValueAtTime(1046.50, audioCtx.currentTime); // C6
  osc2.frequency.setValueAtTime(1318.51, audioCtx.currentTime); // E6

  // Envelope (quick attack, smooth release)
  gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
  gainNode.gain.linearRampToValueAtTime(0.3, audioCtx.currentTime + 0.02);
  gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.5);

  osc1.connect(gainNode);
  osc2.connect(gainNode);
  gainNode.connect(audioCtx.destination);

  osc1.start();
  osc2.start();
  osc1.stop(audioCtx.currentTime + 0.5);
  osc2.stop(audioCtx.currentTime + 0.5);
}

export function triggerHapticSuccess() {
  // Try to use vibration API if available (mobile devices)
  if (navigator.vibrate) {
    // Two short bursts
    navigator.vibrate([50, 50, 50]);
  }
}
