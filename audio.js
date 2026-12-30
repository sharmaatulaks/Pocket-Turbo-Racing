/* Pocket Turbo Racing — Synthesized Web Audio SFX Engine (Zero external audio files) */
(function (root) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.engineOsc = null;
      this.engineGain = null;
      this.engineSub = null;
      this.engineRunning = false;
    }

    unlock() {
      if (this.muted) return;
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          this.ctx = new AC();
        }
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      } catch (_) {}
    }

    setMuted(flag) {
      this.muted = Boolean(flag);
      if (this.muted) this.stopEngine();
    }

    tone(freq, dur, type = 'sine', vol = 0.12, endFreq = null, delay = 0) {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    startEngine() {
      if (this.muted || !this.ctx || this.engineRunning) return;
      try {
        const osc = this.ctx.createOscillator();
        const sub = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        sub.type = 'triangle';
        osc.frequency.value = 65;
        sub.frequency.value = 32.5;
        filter.type = 'lowpass';
        filter.frequency.value = 260;
        gain.gain.value = 0.0001;
        osc.connect(filter);
        sub.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        sub.start();
        this.engineOsc = osc;
        this.engineSub = sub;
        this.engineFilter = filter;
        this.engineGain = gain;
        this.engineRunning = true;
      } catch (_) {}
    }

    updateEngine(speedRatio, isNitro) {
      if (!this.engineRunning || this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const clamped = Math.max(0, Math.min(1.5, speedRatio));
      const baseFreq = 58 + clamped * 115 + (isNitro ? 42 : 0);
      this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.05);
      this.engineSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);
      this.engineFilter.frequency.setTargetAtTime(220 + clamped * 480 + (isNitro ? 350 : 0), now, 0.05);
      this.engineGain.gain.setTargetAtTime(0.025 + clamped * 0.032 + (isNitro ? 0.02 : 0), now, 0.05);
    }

    stopEngine() {
      if (!this.engineRunning) return;
      try {
        this.engineOsc.stop();
        this.engineSub.stop();
      } catch (_) {}
      this.engineOsc = null;
      this.engineSub = null;
      this.engineGain = null;
      this.engineFilter = null;
      this.engineRunning = false;
    }

    countdown(go = false) {
      if (go) {
        this.tone(784, 0.36, 'triangle', 0.16, 1046);
        this.tone(523, 0.36, 'sine', 0.11);
      } else {
        this.tone(440, 0.18, 'triangle', 0.13);
      }
    }

    coin() {
      this.tone(988, 0.09, 'sine', 0.11);
      this.tone(1319, 0.14, 'sine', 0.11, null, 0.06);
    }

    boost() {
      this.tone(240, 0.28, 'sawtooth', 0.09, 860);
      this.tone(480, 0.22, 'triangle', 0.06, 1100, 0.04);
    }

    bump() {
      this.tone(130, 0.11, 'square', 0.08, 48);
    }

    horn() {
      this.tone(415, 0.16, 'sawtooth', 0.07);
      this.tone(523, 0.16, 'sawtooth', 0.06);
    }

    lap(finalLap = false) {
      this.tone(523, 0.12, 'triangle', 0.12, null, 0);
      this.tone(659, 0.12, 'triangle', 0.12, null, 0.1);
      this.tone(finalLap ? 1046 : 784, 0.24, 'triangle', 0.13, null, 0.2);
    }

    win() {
      const notes = [523, 659, 784, 1046, 784, 1046];
      const times = [0, 0.11, 0.22, 0.34, 0.50, 0.62];
      notes.forEach((f, i) => this.tone(f, i === 5 ? 0.45 : 0.16, 'triangle', 0.13, null, times[i]));
    }

    cheat() {
      const notes = [659, 784, 988, 1319];
      notes.forEach((f, i) => this.tone(f, 0.18, 'sine', 0.12, null, i * 0.065));
    }

    buy() {
      this.tone(740, 0.1, 'triangle', 0.11, null, 0);
      this.tone(988, 0.18, 'triangle', 0.12, null, 0.08);
    }

    error() {
      this.tone(220, 0.16, 'sawtooth', 0.09, 140);
    }
  }

  root.SoundEngine = SoundEngine;
})(typeof window !== 'undefined' ? window : globalThis);
