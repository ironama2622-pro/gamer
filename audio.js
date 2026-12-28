// Procedural Web Audio synthesizer for G0694: Orbital Docking
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.initialized = false;
    this.masterGain = null;
    this.thrusterGain = null;
    this.thrusterFilter = null;
    this.brakeGain = null;
    this.lastPingTime = 0;
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.45;
      this.masterGain.connect(this.ctx.destination);

      // Continuous filtered white noise for cold-gas RCS thrusters
      const bufferSize = this.ctx.sampleRate * 1.5;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      const whiteNoise = this.ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      whiteNoise.loop = true;

      this.thrusterFilter = this.ctx.createBiquadFilter();
      this.thrusterFilter.type = "bandpass";
      this.thrusterFilter.frequency.value = 1100;
      this.thrusterFilter.Q.value = 0.85;

      this.thrusterGain = this.ctx.createGain();
      this.thrusterGain.gain.value = 0;

      whiteNoise.connect(this.thrusterFilter);
      this.thrusterFilter.connect(this.thrusterGain);
      this.thrusterGain.connect(this.masterGain);
      whiteNoise.start();

      // Subtle low hum for SAS retro-brake stabilization
      const brakeOsc = this.ctx.createOscillator();
      brakeOsc.type = "sine";
      brakeOsc.frequency.value = 112;

      this.brakeGain = this.ctx.createGain();
      this.brakeGain.gain.value = 0;

      brakeOsc.connect(this.brakeGain);
      this.brakeGain.connect(this.masterGain);
      brakeOsc.start();

      this.initialized = true;
    } catch (_) {
      this.initialized = false;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.45, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  setThrusters(rcsPower, brakeActive, precision) {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const targetNoise = Math.min(1, rcsPower) * (precision ? 0.14 : 0.28);
    this.thrusterGain.gain.setTargetAtTime(targetNoise, now, 0.035);
    this.thrusterFilter.frequency.setTargetAtTime(precision ? 1550 : 980, now, 0.05);
    this.brakeGain.gain.setTargetAtTime(brakeActive ? 0.09 : 0, now, 0.04);
  }

  silenceThrusters() {
    this.setThrusters(0, false, false);
  }

  playPing(aligned, proximity) {
    if (!this.initialized || this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const interval = aligned ? 0.34 : 0.55 + (1 - proximity) * 0.65;
    if (now - this.lastPingTime < interval) return;
    this.lastPingTime = now;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = aligned ? "triangle" : "sine";
    osc.frequency.setValueAtTime(aligned ? 980 : 620, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(aligned ? 0.09 : 0.045, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (aligned ? 0.14 : 0.09));
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playImpact(severity) {
    if (!this.initialized || this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0.2, Math.min(1, severity));

    // Metallic thud
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(145 * (1 - clamped * 0.3), now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.24);
    gain.gain.setValueAtTime(0.24 * clamped, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 520;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  playBeacon() {
    if (!this.initialized || this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [659.25, 880, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      const t = now + idx * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.35);
    });
  }

  playLockSuccess() {
    if (!this.initialized || this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Soft latch clunk
    const latch = this.ctx.createOscillator();
    const latchGain = this.ctx.createGain();
    latch.type = "square";
    latch.frequency.setValueAtTime(170, now);
    latch.frequency.exponentialRampToValueAtTime(68, now + 0.11);
    latchGain.gain.setValueAtTime(0.16, now);
    latchGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    latch.connect(latchGain);
    latchGain.connect(this.masterGain);
    latch.start(now);
    latch.stop(now + 0.15);

    // Rising confirmation triad
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      const t = now + 0.08 + idx * 0.085;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.7);
    });
  }

  playFail() {
    if (!this.initialized || this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = [290, 220, 155];
    freqs.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sawtooth";
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 600;

      const t = now + idx * 0.14;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }
}
