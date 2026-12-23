// The mask visor: soot that builds up in heavy smoke, water droplets that run down the lens
// when spray bounces back at you, and breath fog that blooms on each exhale.
// Drawn on a 2D canvas behind the mask frame. Not shown in VR (the headset is the mask there).

const rand = (a, b) => a + Math.random() * (b - a);

export class Visor {
  constructor(el) {
    this.c = el; this.x = el.getContext('2d');
    this.soot = document.createElement('canvas'); this.sx = this.soot.getContext('2d');
    this.drops = []; this.fog = 0; this.sootAmt = 0; this.last = performance.now(); this.acc = 0;
    this.resize(); addEventListener('resize', () => this.resize());
  }
  resize() {
    const k = Math.min(1, 900 / Math.max(innerWidth, innerHeight));
    const w = Math.max(320, Math.round(innerWidth * k)), h = Math.max(240, Math.round(innerHeight * k));
    if (this.c.width === w && this.c.height === h) return;
    const old = this.soot.width ? this.soot : null;
    const copy = old ? (() => { const t = document.createElement('canvas'); t.width = old.width; t.height = old.height; t.getContext('2d').drawImage(old, 0, 0); return t; })() : null;
    this.c.width = w; this.c.height = h; this.soot.width = w; this.soot.height = h;
    if (copy) this.sx.drawImage(copy, 0, 0, w, h);
  }
  reset() { this.drops.length = 0; this.fog = 0; this.sootAmt = 0; this.sx.clearRect(0, 0, this.soot.width, this.soot.height); this.x.clearRect(0, 0, this.c.width, this.c.height); }
  wipe() {
    // a gloved swipe across the lens: smears the middle clean, leaves the edges dirty
    const w = this.soot.width, h = this.soot.height, s = this.sx;
    s.save(); s.globalCompositeOperation = 'destination-out';
    const g = s.createRadialGradient(w / 2, h * 0.46, 0, w / 2, h * 0.46, Math.max(w, h) * 0.42);
    g.addColorStop(0, 'rgba(0,0,0,0.9)'); g.addColorStop(0.7, 'rgba(0,0,0,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    s.fillStyle = g; s.fillRect(0, 0, w, h); s.restore();
    this.sootAmt *= 0.35;
    // streaks left by the glove
    s.save(); s.globalAlpha = 0.08; s.strokeStyle = '#1a1612'; s.lineWidth = h * 0.03; s.lineCap = 'round';
    for (let i = 0; i < 3; i++) { const y = h * (0.3 + i * 0.12) + rand(-8, 8); s.beginPath(); s.moveTo(w * 0.15, y + 12); s.quadraticCurveTo(w / 2, y - 18, w * 0.85, y + 8); s.stroke(); }
    s.restore();
    this.drops.length = Math.floor(this.drops.length * 0.3);
  }
  addSoot(n) {
    const w = this.soot.width, h = this.soot.height, s = this.sx;
    for (let i = 0; i < n; i++) {
      // soot collects toward the edges of the lens and along the bottom first
      let x, y, tries = 0;
      do { x = Math.random() * w; y = Math.random() * h; tries++; }
      while (tries < 6 && Math.hypot((x - w / 2) / w, (y - h * 0.44) / h) < 0.22 + Math.random() * 0.12 * (1 - this.sootAmt));
      const r = rand(4, 26) * (w / 900);
      const g = s.createRadialGradient(x, y, 0, x, y, r);
      const a = rand(0.04, 0.12);
      g.addColorStop(0, `rgba(22,18,14,${a})`); g.addColorStop(1, 'rgba(22,18,14,0)');
      s.fillStyle = g; s.beginPath(); s.ellipse(x, y, r, r * rand(0.5, 1), rand(0, 3), 0, Math.PI * 2); s.fill();
      if (Math.random() < 0.25) { s.fillStyle = `rgba(10,8,6,${rand(0.15, 0.35)})`; s.beginPath(); s.arc(x + rand(-r, r), y + rand(-r, r), rand(0.6, 1.8), 0, Math.PI * 2); s.fill(); }
    }
    this.sootAmt = Math.min(1, this.sootAmt + n * 0.0016);
  }
  splash(n) {
    const w = this.c.width, h = this.c.height;
    for (let i = 0; i < n && this.drops.length < 90; i++) {
      this.drops.push({ x: rand(0.08, 0.92) * w, y: rand(0.05, 0.85) * h, r: rand(2, 7) * (w / 900), vy: 0, stick: rand(0.4, 2.5), life: rand(5, 11), trail: [] });
    }
  }
  breathe(strength) { this.fog = Math.min(1, this.fog + 0.25 + strength * 0.35); }

  // state: { masked, inVR, smoke (0..1 at the eye), heat (°C at the head) }
  update(state) {
    const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    const on = state.masked && !state.inVR;
    this.c.style.opacity = on ? '1' : '0';
    if (!on) return;
    if (state.smoke > 0.05 && Math.random() < state.smoke * dt * 6) this.addSoot(1 + Math.floor(state.smoke * 3));
    this.fog = Math.max(0, this.fog - dt * (state.heat > 80 ? 2.4 : 1.1));
    for (const d of this.drops) {
      d.life -= dt;
      d.stick -= dt;
      if (d.stick <= 0) {
        // run down in little starts and stops, picking up speed when heavy
        d.vy = Math.min(140 * (this.c.width / 900), d.vy + dt * 60 * d.r / 4);
        if (Math.random() < dt * 1.5) { d.stick = rand(0.2, 1.2); d.vy = 0; }
        d.trail.push([d.x, d.y]); if (d.trail.length > 18) d.trail.shift();
        d.y += d.vy * dt; d.x += Math.sin(d.y * 0.05 + d.r) * dt * 6;
      }
      if (state.heat > 120) d.life -= dt * (state.heat - 120) / 60; // heat dries the lens
    }
    this.drops = this.drops.filter(d => d.life > 0 && d.y < this.c.height + 10);
    // draw at about 30 frames a second
    this.acc += dt; if (this.acc < 1 / 30) return; this.acc = 0;
    const x = this.x, w = this.c.width, h = this.c.height;
    x.clearRect(0, 0, w, h);
    x.drawImage(this.soot, 0, 0);
    // heat haze tint on the lens edge when it is very hot
    if (state.heat > 220) {
      const k = Math.min(1, (state.heat - 220) / 250);
      const g = x.createRadialGradient(w / 2, h * 0.45, h * 0.3, w / 2, h * 0.45, h * 0.8);
      g.addColorStop(0, 'rgba(255,120,40,0)'); g.addColorStop(1, `rgba(255,110,30,${0.18 * k})`);
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    }
    // breath fog blooming up from the bottom of the lens
    if (this.fog > 0.01) {
      const g = x.createRadialGradient(w / 2, h * 1.05, h * 0.05, w / 2, h * 1.05, h * (0.45 + this.fog * 0.35));
      g.addColorStop(0, `rgba(225,232,238,${0.5 * this.fog})`); g.addColorStop(0.6, `rgba(220,228,235,${0.22 * this.fog})`); g.addColorStop(1, 'rgba(220,228,235,0)');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    }
    // droplets: dark rim below, bright refraction above, a wet trail behind
    for (const d of this.drops) {
      const fade = Math.min(1, d.life / 1.5);
      if (d.trail.length > 1) {
        x.strokeStyle = `rgba(200,215,225,${0.12 * fade})`; x.lineWidth = d.r * 0.7; x.lineCap = 'round';
        x.beginPath(); x.moveTo(d.trail[0][0], d.trail[0][1]); for (const [tx, ty] of d.trail) x.lineTo(tx, ty); x.lineTo(d.x, d.y); x.stroke();
      }
      const g = x.createRadialGradient(d.x - d.r * 0.3, d.y - d.r * 0.35, d.r * 0.1, d.x, d.y, d.r);
      g.addColorStop(0, `rgba(255,255,255,${0.55 * fade})`); g.addColorStop(0.45, `rgba(190,205,215,${0.16 * fade})`); g.addColorStop(0.85, `rgba(20,25,30,${0.35 * fade})`); g.addColorStop(1, 'rgba(20,25,30,0)');
      x.fillStyle = g; x.beginPath(); x.ellipse(d.x, d.y, d.r * 0.9, d.r, 0, 0, Math.PI * 2); x.fill();
    }
  }
}
