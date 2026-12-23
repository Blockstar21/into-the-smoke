// All sounds are made live with WebAudio, so there are no sound files.
export class Audio {
  constructor() { this.ctx = null; this.vol = 0.8; this.ready = false; this.loops = {}; }

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = this.vol; this.master.connect(this.ctx.destination);
      this.noiseBuf = this.makeNoise(2, false); this.brownBuf = this.makeNoise(2, true);
      this.loops.fire = this.loopNoise(this.brownBuf, 'lowpass', 900, 0);
      this.loops.spray = this.loopNoise(this.noiseBuf, 'bandpass', 2400, 0, 0.6);
      this.loops.rain = this.loopNoise(this.noiseBuf, 'highpass', 3000, 0);
      this.ready = true;
    } catch (e) { this.ctx = null; }
  }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }

  makeNoise(sec, brown) {
    const n = this.ctx.sampleRate * sec, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w; }
    return b;
  }
  loopNoise(buf, type, freq, gain, q = 1) {
    const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain(); g.gain.value = gain;
    s.connect(f); f.connect(g); g.connect(this.master); s.start();
    return { s, f, g };
  }
  setLoop(name, gain, freq) {
    const l = this.loops[name]; if (!l) return;
    const t = this.ctx.currentTime;
    l.g.gain.setTargetAtTime(gain, t, 0.08);
    if (freq) l.f.frequency.setTargetAtTime(freq, t, 0.1);
  }
  burst(opts) {
    if (!this.ctx) return;
    const o = Object.assign({ type: 'lowpass', freq: 1000, q: 1, gain: 0.5, attack: 0.005, decay: 0.3, brown: false, delay: 0, sweep: 0 }, opts);
    const t = this.ctx.currentTime + o.delay;
    const s = this.ctx.createBufferSource(); s.buffer = o.brown ? this.brownBuf : this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = o.type; f.frequency.setValueAtTime(o.freq, t); f.Q.value = o.q;
    if (o.sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.freq * o.sweep), t + o.attack + o.decay);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.gain, t + o.attack); g.gain.exponentialRampToValueAtTime(0.0001, t + o.attack + o.decay);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t, Math.random()); s.stop(t + o.attack + o.decay + 0.05);
  }
  tone(freq, dur, opts = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + (opts.delay || 0);
    const o = this.ctx.createOscillator(); o.type = opts.type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(opts.gain || 0.2, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }

  // SCBA breath: regulator inhale hiss, then exhale valve.
  breath(effort = 0) {
    if (!this.ctx) return;
    this.burst({ type: 'bandpass', freq: 1700 + effort * 400, q: 0.8, gain: 0.16 + effort * 0.06, attack: 0.25, decay: 0.55 });
    this.burst({ type: 'bandpass', freq: 900, q: 1.5, gain: 0.12 + effort * 0.05, attack: 0.05, decay: 0.5, delay: 1.0 - effort * 0.35 });
    this.tone(180, 0.03, { type: 'square', gain: 0.03, delay: 0.02 });
  }
  axe(metal = false) {
    this.burst({ type: 'lowpass', freq: 400, gain: 0.8, decay: 0.18, brown: true });
    if (metal) { this.tone(1800, 0.25, { type: 'triangle', gain: 0.12 }); this.tone(2650, 0.2, { type: 'sine', gain: 0.08 }); }
    else this.burst({ type: 'bandpass', freq: 1200, gain: 0.3, decay: 0.12 });
  }
  glass() {
    for (let i = 0; i < 6; i++) this.burst({ type: 'highpass', freq: 3000 + Math.random() * 3000, gain: 0.35, decay: 0.12 + Math.random() * 0.2, delay: i * 0.04 });
    this.tone(4200, 0.3, { gain: 0.05 });
  }
  thud() { this.burst({ type: 'lowpass', freq: 220, gain: 0.9, decay: 0.35, brown: true }); }
  whoosh() { this.burst({ type: 'bandpass', freq: 300, q: 0.7, gain: 0.7, attack: 0.6, decay: 0.4, sweep: 6 }); }
  boom() {
    this.burst({ type: 'lowpass', freq: 600, gain: 1, attack: 0.01, decay: 1.6, brown: true, sweep: 0.2 });
    this.burst({ type: 'bandpass', freq: 500, gain: 0.8, attack: 0.02, decay: 2.2, sweep: 0.5 });
  }
  radio() { this.burst({ type: 'bandpass', freq: 2000, q: 2, gain: 0.25, decay: 0.12 }); this.tone(1400, 0.08, { type: 'square', gain: 0.05, delay: 0.1 }); }
  click() { this.tone(900, 0.05, { type: 'square', gain: 0.06 }); }
  ding() { this.tone(880, 0.25, { gain: 0.15 }); this.tone(1320, 0.4, { gain: 0.12, delay: 0.12 }); }
  pass(level) {
    if (level === 1) { this.tone(3100, 0.08, { type: 'square', gain: 0.06 }); }
    else for (let i = 0; i < 4; i++) this.tone(3100 + (i % 2) * 400, 0.12, { type: 'square', gain: 0.12, delay: i * 0.14 });
  }
  lowAir() { for (let i = 0; i < 6; i++) this.tone(2300, 0.05, { type: 'triangle', gain: 0.07, delay: i * 0.07 }); }
  siren(dur = 4) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = 'sawtooth';
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (let k = 0; k < dur; k += 2) { o.frequency.setValueAtTime(600, t + k); o.frequency.linearRampToValueAtTime(1350, t + k + 1); o.frequency.linearRampToValueAtTime(600, t + k + 2); }
    o.connect(f); f.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.1);
  }
  // Smoke alarm temporal-three pattern: three half-second beeps.
  alarmT3(gain = 0.05) { for (let i = 0; i < 3; i++) this.tone(3100, 0.45, { type: 'square', gain, delay: i * 1.0 }); }
  pop() { this.burst({ type: 'lowpass', freq: 800, gain: 0.9, decay: 0.25 }); }
  fail() { this.tone(330, 0.5, { type: 'triangle', gain: 0.15 }); this.tone(247, 0.7, { type: 'triangle', gain: 0.15, delay: 0.35 }); }
}
