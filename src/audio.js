// Procedural Web Audio API synthesizer for VR Eco Runner sound effects

class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureCtx() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(m) {
    this.muted = m;
  }

  playTone(freq, duration, type = 'sine', gainVal = 0.14, delay = 0) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick() {
    this.playTone(620, 0.07, 'triangle', 0.1);
  }

  playFootstep() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.06);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playPickup() {
    this.playTone(440, 0.09, 'triangle', 0.14, 0);
    this.playTone(660, 0.12, 'triangle', 0.14, 0.06);
  }

  playCorrect() {
    this.playTone(523.25, 0.14, 'triangle', 0.16, 0);
    this.playTone(659.25, 0.14, 'triangle', 0.16, 0.08);
    this.playTone(783.99, 0.22, 'triangle', 0.18, 0.16);
    this.playTone(1046.5, 0.28, 'sine', 0.14, 0.24);
  }

  playWrong() {
    this.playTone(210, 0.18, 'sawtooth', 0.14, 0);
    this.playTone(155, 0.3, 'sawtooth', 0.15, 0.14);
  }

  playTick() {
    this.playTone(880, 0.04, 'sine', 0.06);
  }

  playWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, i) => this.playTone(n, 0.24, 'triangle', 0.16, i * 0.09));
  }

  playGameOver() {
    const notes = [392, 349.23, 311.13, 246.94];
    notes.forEach((n, i) => this.playTone(n, 0.28, 'sawtooth', 0.12, i * 0.14));
  }
}

export const soundFX = new SoundFX();
