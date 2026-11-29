// TUMBLEWORKS — audio.js
// Synthesized sound effects only: no audio assets, no network.
// Everything is built from WebAudio oscillators and filtered noise.

export function createSound() {
  let ctx = null;
  let enabled = true;

  function ac() {
    if (!ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        ctx = new AC();
      } catch { return null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function noiseBurst(audio, dur, filterFreq, gainVal) {
    const len = Math.floor(audio.sampleRate * dur);
    const buf = audio.createBuffer(1, len, audio.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = audio.createBufferSource();
    src.buffer = buf;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(gainVal, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
    src.connect(filter).connect(gain).connect(audio.destination);
    src.start();
  }

  function tone(audio, freq, dur, type, gainVal, slideTo) {
    const osc = audio.createOscillator();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, audio.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, audio.currentTime + dur);
    const gain = audio.createGain();
    gain.gain.setValueAtTime(gainVal, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + dur);
  }

  return {
    unlock() { ac(); },
    setEnabled(v) { enabled = v; },
    thud(strength) {
      if (!enabled) return;
      const audio = ac(); if (!audio) return;
      const s = Math.min(1, strength);
      noiseBurst(audio, 0.12, 500 + s * 600, 0.12 + s * 0.25);
      tone(audio, 120 - s * 40, 0.14, 'sine', 0.2 + s * 0.2, 50);
    },
    click() {
      if (!enabled) return;
      const audio = ac(); if (!audio) return;
      tone(audio, 880, 0.05, 'square', 0.08);
    },
    snap() {
      if (!enabled) return;
      const audio = ac(); if (!audio) return;
      noiseBurst(audio, 0.08, 2400, 0.22);
      tone(audio, 320, 0.07, 'triangle', 0.12, 140);
    },
    boom() {
      if (!enabled) return;
      const audio = ac(); if (!audio) return;
      noiseBurst(audio, 0.6, 900, 0.5);
      tone(audio, 90, 0.55, 'sine', 0.45, 30);
    },
    jingle() {
      if (!enabled) return;
      const audio = ac(); if (!audio) return;
      [523, 659, 784, 1047].forEach((f, i) => {
        setTimeout(() => tone(audio, f, 0.22, 'triangle', 0.16), i * 110);
      });
    },
  };
}
