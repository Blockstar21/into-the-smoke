// Procedural textures drawn on canvases, so the game ships with no image files.
import * as THREE from 'three';

const cache = new Map();

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// Small seeded random so textures look the same every load.
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
}

function noiseFill(ctx, w, h, r, base, spread, alpha = 1, size = 2) {
  for (let i = 0; i < (w * h) / (size * size * 3); i++) {
    const v = base + (r() - 0.5) * spread;
    ctx.fillStyle = `rgba(${v | 0},${v | 0},${v | 0},${alpha})`;
    ctx.fillRect(r() * w, r() * h, size, size);
  }
}

function toTex(c, repeat = [1, 1], color = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 4;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

// Turn a grey height canvas into a normal map canvas.
function heightToNormal(src, strength = 2) {
  const w = src.width, h = src.height;
  const sctx = src.getContext('2d');
  const out = canvas(w, h);
  const octx = out.getContext('2d');
  let data;
  try { data = sctx.getImageData(0, 0, w, h).data; } catch (e) { return out; }
  if (!data || !data.length) return out;
  const img = octx.createImageData(w, h);
  const H = (x, y) => data[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
    const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1);
    const i = (y * w + x) * 4;
    img.data[i] = ((-dx / l) * 0.5 + 0.5) * 255;
    img.data[i + 1] = ((dy / l) * 0.5 + 0.5) * 255;
    img.data[i + 2] = (1 / l) * 255;
    img.data[i + 3] = 255;
  }
  octx.putImageData(img, 0, 0);
  return out;
}

// Ambient occlusion from a height canvas: crevices (mortar lines, gaps between boards, cracks) sit lower than
// their surroundings, so they get less of the room's bounce light. Returned as a grey canvas for aoMap.
function heightToAO(src, strength = 2.2, radius = 4) {
  const w = src.width, h = src.height;
  const out = canvas(w, h), octx = out.getContext('2d');
  let data;
  try { data = src.getContext('2d').getImageData(0, 0, w, h).data; } catch (e) { return out; }
  if (!data || !data.length) return out;
  const H = new Float32Array(w * h); for (let i = 0; i < w * h; i++) H[i] = data[i * 4] / 255;
  const tmp = new Float32Array(w * h), blur = new Float32Array(w * h), n = radius * 2 + 1;
  for (let y = 0; y < h; y++) { let acc = 0; for (let k = -radius; k <= radius; k++) acc += H[y * w + ((k + w) % w)];
    for (let x = 0; x < w; x++) { tmp[y * w + x] = acc / n; acc += H[y * w + ((x + radius + 1) % w)] - H[y * w + ((x - radius + w) % w)]; } }
  for (let x = 0; x < w; x++) { let acc = 0; for (let k = -radius; k <= radius; k++) acc += tmp[((k + h) % h) * w + x];
    for (let y = 0; y < h; y++) { blur[y * w + x] = acc / n; acc += tmp[((y + radius + 1) % h) * w + x] - tmp[((y - radius + h) % h) * w + x]; } }
  const img = octx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const v = Math.max(0.35, Math.min(1, 1 - Math.max(0, blur[i] - H[i]) * strength)) * 255;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255;
  }
  octx.putImageData(img, 0, 0);
  return out;
}

function make(key, fn) {
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key);
}

// Returns {map, normalMap, roughness} ready for MeshStandardMaterial.
export function brick(color = [150, 70, 52]) {
  return make('brick' + color, () => {
    const w = 512, h = 512, r = rng(11);
    const c = canvas(w, h), x = c.getContext('2d');
    const hc = canvas(w, h), hx = hc.getContext('2d');
    const rc = canvas(w, h), rx = rc.getContext('2d');
    // sandy mortar with grain, set back from the brick faces
    x.fillStyle = '#9a958a'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { const v = 120 + r() * 60; x.fillStyle = `rgba(${v | 0},${v * 0.96 | 0},${v * 0.88 | 0},0.5)`; x.fillRect(r() * w, r() * h, 1, 1); }
    hx.fillStyle = '#1a1a1a'; hx.fillRect(0, 0, w, h);
    for (let i = 0; i < 6000; i++) { const v = 10 + r() * 40; hx.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`; hx.fillRect(r() * w, r() * h, 1, 1); }
    rx.fillStyle = '#f4f4f4'; rx.fillRect(0, 0, w, h);
    const bh = 32, bw = 96, m = 6;
    for (let row = 0; row < h / bh; row++) {
      const off = row % 2 ? bw / 2 : 0;
      for (let col = -1; col < w / bw + 1; col++) {
        const v = (r() - 0.5) * 46, dark = r() < 0.12; // some bricks fired darker
        const br = color[0] + v - (dark ? 40 : 0), bg = color[1] + v * 0.6 - (dark ? 22 : 0), bb = color[2] + v * 0.5 - (dark ? 14 : 0);
        const bx = col * bw + off + m / 2 + (r() - 0.5) * 1.5, by = row * bh + m / 2 + (r() - 0.5) * 1, ww = bw - m + (r() - 0.5) * 2, hh = bh - m;
        x.save(); x.beginPath(); x.roundRect(bx, by, ww, hh, 2 + r() * 2); x.clip();
        const g = x.createLinearGradient(bx, by, bx + ww, by + hh);
        g.addColorStop(0, `rgb(${br + 10 | 0},${bg + 6 | 0},${bb + 4 | 0})`); g.addColorStop(1, `rgb(${br - 8 | 0},${bg - 6 | 0},${bb - 4 | 0})`);
        x.fillStyle = g; x.fillRect(bx, by, ww, hh);
        // flashed (darker, glazed) ends from the kiln
        if (r() < 0.35) { const fe = r() < 0.5 ? bx : bx + ww - 18; const fg = x.createLinearGradient(fe, 0, fe + 18, 0); const a2 = r() < 0.5; fg.addColorStop(a2 ? 0 : 1, 'rgba(40,20,15,0.55)'); fg.addColorStop(a2 ? 1 : 0, 'rgba(40,20,15,0)'); x.fillStyle = fg; x.fillRect(fe, by, 18, hh); }
        // speckle and pits in the clay
        for (let k = 0; k < 90; k++) { x.fillStyle = r() < 0.5 ? `rgba(30,15,10,${r() * 0.4})` : `rgba(230,190,150,${r() * 0.25})`; x.fillRect(bx + r() * ww, by + r() * hh, 1 + r() * 1.5, 1 + r()); }
        x.restore();
        // height: bricks stand proud, slightly domed, with pits and chipped corners
        const hv = 190 + r() * 40;
        hx.fillStyle = `rgb(${hv | 0},${hv | 0},${hv | 0})`; hx.beginPath(); hx.roundRect(bx, by, ww, hh, 3); hx.fill();
        for (let k = 0; k < 25; k++) { const v2 = hv - 30 - r() * 60; hx.fillStyle = `rgb(${v2 | 0},${v2 | 0},${v2 | 0})`; hx.beginPath(); hx.arc(bx + r() * ww, by + r() * hh, 0.6 + r() * 1.6, 0, Math.PI * 2); hx.fill(); }
        if (r() < 0.25) { const cx2 = r() < 0.5 ? bx : bx + ww, cy2 = r() < 0.5 ? by : by + hh; hx.fillStyle = '#303030'; hx.beginPath(); hx.arc(cx2, cy2, 3 + r() * 5, 0, Math.PI * 2); hx.fill(); x.fillStyle = 'rgba(150,140,125,0.9)'; x.beginPath(); x.arc(cx2, cy2, 2 + r() * 4, 0, Math.PI * 2); x.fill(); }
        const rv = dark ? 150 : 215 + r() * 35; rx.fillStyle = `rgb(${rv | 0},${rv | 0},${rv | 0})`; rx.fillRect(bx, by, ww, hh);
      }
    }
    // white efflorescence and rain streaks running down from a few joints
    for (let i = 0; i < 14; i++) { const px = r() * w, py = r() * h, len = 30 + r() * 90; const g = x.createLinearGradient(0, py, 0, py + len); g.addColorStop(0, 'rgba(235,230,215,0.22)'); g.addColorStop(1, 'rgba(235,230,215,0)'); x.fillStyle = g; x.fillRect(px, py, 3 + r() * 6, len); }
    for (let i = 0; i < 10; i++) { const px = r() * w, len = 60 + r() * 160; const g = x.createLinearGradient(0, 0, 0, len); g.addColorStop(0, 'rgba(20,18,15,0.16)'); g.addColorStop(1, 'rgba(20,18,15,0)'); x.fillStyle = g; x.fillRect(px, 0, 4 + r() * 10, len); }
    return { map: toTex(c), normalMap: toTex(heightToNormal(hc, 3.4), [1, 1], false), aoMap: toTex(heightToAO(hc), [1, 1], false), roughnessMap: toTex(rc, [1, 1], false) };
  });
}

export function siding(color = '#c9d2cf') {
  return make('siding' + color, () => {
    const w = 512, h = 512, r = rng(7);
    const c = canvas(w, h), x = c.getContext('2d');
    const hc = canvas(w, h), hx = hc.getContext('2d');
    const rc = canvas(w, h), rx = rc.getContext('2d'); rx.fillStyle = '#c0c0c0'; rx.fillRect(0, 0, w, h);
    const n = 8, bh = h / n;
    for (let i = 0; i < n; i++) {
      const y0 = i * bh;
      const g = x.createLinearGradient(0, y0, 0, y0 + bh);
      g.addColorStop(0, color); g.addColorStop(0.8, color); g.addColorStop(0.93, '#7a8280'); g.addColorStop(1, '#3a403e');
      x.fillStyle = g; x.fillRect(0, y0, w, bh);
      // faint embossed wood grain running along each board
      for (let k = 0; k < 40; k++) { const gy = y0 + r() * bh * 0.85; x.strokeStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.03 + r() * 0.04})`; x.lineWidth = 1; x.beginPath(); x.moveTo(0, gy); for (let xx = 0; xx <= w; xx += 32) x.lineTo(xx, gy + Math.sin(xx * 0.02 + k) * 1.5); x.stroke(); }
      // grime and green algae collect under the lap of each board
      const dg = x.createLinearGradient(0, y0 + bh * 0.7, 0, y0 + bh * 0.93); dg.addColorStop(0, 'rgba(60,70,50,0)'); dg.addColorStop(1, `rgba(60,70,50,${0.12 + r() * 0.1})`); x.fillStyle = dg; x.fillRect(0, y0 + bh * 0.7, w, bh * 0.23);
      const hg = hx.createLinearGradient(0, y0, 0, y0 + bh);
      hg.addColorStop(0, '#303030'); hg.addColorStop(0.9, '#d0d0d0'); hg.addColorStop(1, '#101010');
      hx.fillStyle = hg; hx.fillRect(0, y0, w, bh);
      for (let k = 0; k < 30; k++) { const gy = y0 + r() * bh * 0.85; hx.strokeStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},0.08)`; hx.beginPath(); hx.moveTo(0, gy); hx.lineTo(w, gy + (r() - 0.5) * 2); hx.stroke(); }
      // butt joint where two boards meet, staggered per row
      const jx = (r() * w) | 0; x.fillStyle = 'rgba(40,45,45,0.4)'; x.fillRect(jx, y0, 2, bh); hx.fillStyle = '#202020'; hx.fillRect(jx, y0, 2, bh);
      rx.fillStyle = '#e8e8e8'; rx.fillRect(0, y0 + bh * 0.8, w, bh * 0.2);
    }
    // chalky fading and a few long weather streaks
    noiseFill(x, w, h, r, 150, 60, 0.08, 1);
    for (let i = 0; i < 8; i++) { const px = r() * w, len = 80 + r() * 200; const g = x.createLinearGradient(0, 0, 0, len); g.addColorStop(0, 'rgba(40,40,35,0.1)'); g.addColorStop(1, 'rgba(40,40,35,0)'); x.fillStyle = g; x.fillRect(px, 0, 3 + r() * 8, len); }
    return { map: toTex(c), normalMap: toTex(heightToNormal(hc, 4), [1, 1], false), aoMap: toTex(heightToAO(hc), [1, 1], false), roughnessMap: toTex(rc, [1, 1], false) };
  });
}

export function drywall(color = '#d8d2c6') {
  return make('dry' + color, () => {
    const w = 512, h = 512, r = rng(3);
    const c = canvas(w, h), x = c.getContext('2d');
    x.fillStyle = color; x.fillRect(0, 0, w, h);
    noiseFill(x, w, h, r, 128, 50, 0.05, 2);
    // a faint taped seam, and the scuffs and fingerprints walls collect near the floor and at hand height
    x.fillStyle = 'rgba(255,255,255,0.05)'; x.fillRect(w / 2 - 14, 0, 28, h);
    for (let i = 0; i < 26; i++) { const py = r() < 0.7 ? h * (0.85 + r() * 0.15) : h * (0.4 + r() * 0.2); x.strokeStyle = `rgba(60,55,50,${0.04 + r() * 0.08})`; x.lineWidth = 1 + r() * 2; const px = r() * w; x.beginPath(); x.moveTo(px, py); x.lineTo(px + 6 + r() * 30, py + (r() - 0.5) * 4); x.stroke(); }
    for (let i = 0; i < 8; i++) { const px = r() * w, py = h * (0.4 + r() * 0.2), rad = 6 + r() * 10; const g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, 'rgba(90,80,70,0.06)'); g.addColorStop(1, 'rgba(90,80,70,0)'); x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2); }
    // orange-peel spray texture in the height map
    const hc = canvas(w, h), hx = hc.getContext('2d');
    hx.fillStyle = '#808080'; hx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { const v = 110 + r() * 60, rad = 0.8 + r() * 2.2; hx.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`; hx.beginPath(); hx.arc(r() * w, r() * h, rad, 0, Math.PI * 2); hx.fill(); }
    const rc = canvas(w, h), rx = rc.getContext('2d'); rx.fillStyle = '#e6e6e6'; rx.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { rx.fillStyle = `rgba(190,190,190,${0.3 + r() * 0.3})`; rx.fillRect(r() * w, h * (0.38 + r() * 0.25), 6 + r() * 14, 6 + r() * 14); }
    return { map: toTex(c), normalMap: toTex(heightToNormal(hc, 0.7), [1, 1], false), aoMap: toTex(heightToAO(hc), [1, 1], false), roughnessMap: toTex(rc, [1, 1], false) };
  });
}

// Ceiling: knockdown texture with flattened splats, and a faint water stain now and then.
export function ceilingKnock(color = '#eeeae2') {
  return make('ceil' + color, () => {
    const w = 512, h = 512, r = rng(29);
    const c = canvas(w, h), x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, w, h);
    const hc = canvas(w, h), hx = hc.getContext('2d'); hx.fillStyle = '#707070'; hx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {
      const px = r() * w, py = r() * h, rx2 = 3 + r() * 9, ry = rx2 * (0.5 + r() * 0.5), a = r() * Math.PI;
      hx.fillStyle = `rgb(${170 + r() * 50 | 0},${170 + r() * 50 | 0},${170 + r() * 50 | 0})`; hx.beginPath(); hx.ellipse(px, py, rx2, ry, a, 0, Math.PI * 2); hx.fill();
      x.fillStyle = `rgba(255,255,255,${r() * 0.06})`; x.beginPath(); x.ellipse(px, py, rx2, ry, a, 0, Math.PI * 2); x.fill();
    }
    noiseFill(x, w, h, r, 128, 30, 0.04, 2);
    { const px = w * 0.7, py = h * 0.3, rad = 70; const g = x.createRadialGradient(px, py, rad * 0.6, px, py, rad); g.addColorStop(0, 'rgba(180,150,100,0.06)'); g.addColorStop(0.9, 'rgba(150,110,60,0.14)'); g.addColorStop(1, 'rgba(150,110,60,0)'); x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2); }
    return { map: toTex(c), normalMap: toTex(heightToNormal(hc, 1.6), [1, 1], false), aoMap: toTex(heightToAO(hc), [1, 1], false) };
  });
}

export function woodFloor() {
  return make('wood', () => {
    const w = 512, h = 512, r = rng(19);
    const c = canvas(w, h), x = c.getContext('2d');
    const hc = canvas(w, h), hx = hc.getContext('2d');
    const pw = 64;
    for (let i = 0; i < w / pw; i++) {
      let y = -r() * 300;
      while (y < h) {
        const len = 180 + r() * 220, v = (r() - 0.5) * 50;
        x.fillStyle = `rgb(${132 + v | 0},${88 + v * 0.7 | 0},${54 + v * 0.5 | 0})`;
        x.fillRect(i * pw, y, pw, len);
        for (let k = 0; k < 14; k++) {
          x.strokeStyle = `rgba(60,35,20,${0.08 + r() * 0.12})`;
          x.lineWidth = 1 + r() * 2;
          x.beginPath();
          const sx = i * pw + r() * pw;
          x.moveTo(sx, y); x.bezierCurveTo(sx + (r() - 0.5) * 20, y + len / 3, sx + (r() - 0.5) * 20, y + len * 0.66, sx + (r() - 0.5) * 10, y + len);
          x.stroke();
        }
        x.fillStyle = 'rgba(30,18,10,0.7)'; x.fillRect(i * pw, y, pw, 2);
        hx.fillStyle = '#c0c0c0'; hx.fillRect(i * pw + 1, y + 1, pw - 2, len - 2);
        y += len;
      }
      x.fillStyle = 'rgba(30,18,10,0.6)'; x.fillRect(i * pw, 0, 2, h);
    }
    // knots with grain swirling around them
    for (let i = 0; i < 10; i++) {
      const kx = r() * w, ky = r() * h, kr = 3 + r() * 5;
      for (let k = 4; k >= 0; k--) { x.strokeStyle = `rgba(55,30,15,${0.1 + (4 - k) * 0.08})`; x.lineWidth = 1; x.beginPath(); x.ellipse(kx, ky, kr + k * 3, (kr + k * 3) * 2.2, 0, 0, Math.PI * 2); x.stroke(); }
      x.fillStyle = 'rgba(45,25,12,0.75)'; x.beginPath(); x.ellipse(kx, ky, kr, kr * 1.6, 0, 0, Math.PI * 2); x.fill();
    }
    // finish: glossy where untouched, duller and lighter down the middle where people walk
    const rc = canvas(w, h), rx = rc.getContext('2d'); rx.fillStyle = '#6a6a6a'; rx.fillRect(0, 0, w, h);
    const tg = rx.createLinearGradient(0, 0, w, 0); tg.addColorStop(0, 'rgba(160,160,160,0)'); tg.addColorStop(0.5, 'rgba(160,160,160,0.7)'); tg.addColorStop(1, 'rgba(160,160,160,0)'); rx.fillStyle = tg; rx.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { rx.fillStyle = `rgba(200,200,200,${r() * 0.4})`; rx.fillRect(r() * w, r() * h, 1 + r() * 20, 1); }
    const wg = x.createLinearGradient(0, 0, w, 0); wg.addColorStop(0, 'rgba(255,235,200,0)'); wg.addColorStop(0.5, 'rgba(255,235,200,0.05)'); wg.addColorStop(1, 'rgba(255,235,200,0)'); x.fillStyle = wg; x.fillRect(0, 0, w, h);
    return { map: toTex(c), normalMap: toTex(heightToNormal(hc, 2), [1, 1], false), aoMap: toTex(heightToAO(hc), [1, 1], false), roughnessMap: toTex(rc, [1, 1], false) };
  });
}

export function carpet(color = [120, 110, 98]) {
  return make('carpet' + color, () => {
    const w = 256, h = 256, r = rng(23);
    const c = canvas(w, h), x = c.getContext('2d');
    x.fillStyle = `rgb(${color})`; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const v = (r() - 0.5) * 50;
      x.fillStyle = `rgba(${color[0] + v | 0},${color[1] + v | 0},${color[2] + v | 0},0.6)`;
      x.fillRect(r() * w, r() * h, 1.5, 1.5);
    }
    const hc = canvas(w, h), hx = hc.getContext('2d');
    hx.fillStyle = '#808080'; hx.fillRect(0, 0, w, h);
    noiseFill(hx, w, h, r, 128, 200, 0.7, 1);
    for (let yy = 0; yy < h; yy += 3) for (let xx = (yy / 3) % 2 ? 1 : 0; xx < w; xx += 3) { hx.fillStyle = `rgba(255,255,255,${0.15 + r() * 0.15})`; hx.fillRect(xx, yy, 2, 2); }
    // flattened, slightly darker pile where it gets walked on
    for (let i = 0; i < 5; i++) { const px = r() * w, py = r() * h, rad = 30 + r() * 50; const g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, 'rgba(40,35,30,0.08)'); g.addColorStop(1, 'rgba(40,35,30,0)'); x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2); }
    return { map: toTex(c), normalMap: toTex(heightToNormal(hc, 1.5), [1, 1], false), aoMap: toTex(heightToAO(hc), [1, 1], false) };
  });
}

export function concrete(tone = 150, seed = 5) {
  return make('conc' + tone + seed, () => {
    const w = 512, h = 512, r = rng(seed);
    const c = canvas(w, h), x = c.getContext('2d');
    x.fillStyle = `rgb(${tone},${tone - 2},${tone - 6})`; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      const g = x.createRadialGradient(r() * w, r() * h, 0, r() * w, r() * h, 40 + r() * 120);
      const v = (r() - 0.5) * 40 + tone;
      g.addColorStop(0, `rgba(${v | 0},${v | 0},${v - 4 | 0},0.25)`); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    }
    noiseFill(x, w, h, r, tone, 70, 0.25, 2);
    // expansion joints
    x.strokeStyle = 'rgba(40,40,40,0.5)'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.moveTo(w / 2, 0); x.lineTo(w / 2, h); x.stroke();
    const hc = canvas(w, h), hx = hc.getContext('2d');
    hx.fillStyle = '#808080'; hx.fillRect(0, 0, w, h);
    noiseFill(hx, w, h, r, 128, 150, 0.6, 2);
    // roughness: mostly matt, with smoother worn and damp patches drawn from soft noise blobs
    const rc = canvas(w, h), rx = rc.getContext('2d');
    rx.fillStyle = '#d8d8d8'; rx.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { const px = r() * w, py = r() * h, rr = 30 + r() * 90; const g = rx.createRadialGradient(px, py, 0, px, py, rr);
      g.addColorStop(0, 'rgba(120,120,120,0.55)'); g.addColorStop(1, 'rgba(120,120,120,0)'); rx.fillStyle = g; rx.fillRect(0, 0, w, h); }
    noiseFill(rx, w, h, r, 210, 60, 0.3, 2);
    return { map: toTex(c), normalMap: toTex(heightToNormal(hc, 1.2), [1, 1], false), aoMap: toTex(heightToAO(hc), [1, 1], false), roughnessMap: toTex(rc, [1, 1], false) };
  });
}

export function asphalt() {
  return make('asph', () => {
    const w = 512, h = 512, r = rng(31);
    const c = canvas(w, h), x = c.getContext('2d');
    x.fillStyle = '#2b2b2d'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 26000; i++) {
      const v = 30 + r() * 60;
      x.fillStyle = `rgba(${v | 0},${v | 0},${v + 2 | 0},0.7)`;
      x.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
    }
    for (let i = 0; i < 8; i++) {
      x.strokeStyle = 'rgba(15,15,15,0.6)'; x.lineWidth = 1 + r() * 2; x.beginPath();
      let px = r() * w, py = r() * h; x.moveTo(px, py);
      for (let k = 0; k < 8; k++) { px += (r() - 0.5) * 60; py += (r() - 0.5) * 60; x.lineTo(px, py); }
      x.stroke();
    }
    const hc = canvas(w, h), hx = hc.getContext('2d');
    hx.fillStyle = '#808080'; hx.fillRect(0, 0, w, h);
    noiseFill(hx, w, h, r, 128, 255, 0.8, 2);
    // roughness: coarse stone everywhere, with glossy damp patches and smoother tyre-worn bands, so wet streets catch the lights
    const rc = canvas(w, h), rx = rc.getContext('2d');
    rx.fillStyle = '#e0e0e0'; rx.fillRect(0, 0, w, h);
    for (let i = 0; i < 18; i++) { const px = r() * w, py = r() * h, rr = 25 + r() * 80; const g = rx.createRadialGradient(px, py, 0, px, py, rr);
      g.addColorStop(0, 'rgba(70,70,70,0.7)'); g.addColorStop(0.6, 'rgba(110,110,110,0.35)'); g.addColorStop(1, 'rgba(110,110,110,0)'); rx.fillStyle = g; rx.fillRect(0, 0, w, h); }
    rx.fillStyle = 'rgba(150,150,150,0.25)'; rx.fillRect(w * 0.2, 0, w * 0.12, h); rx.fillRect(w * 0.66, 0, w * 0.12, h);
    noiseFill(rx, w, h, r, 200, 90, 0.35, 1);
    return { map: toTex(c), normalMap: toTex(heightToNormal(hc, 2.5), [1, 1], false), aoMap: toTex(heightToAO(hc), [1, 1], false), roughnessMap: toTex(rc, [1, 1], false) };
  });
}

export function grass() {
  return make('grass', () => {
    const w = 256, h = 256, r = rng(41);
    const c = canvas(w, h), x = c.getContext('2d');
    x.fillStyle = '#3d5229'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      x.strokeStyle = `rgba(${50 + r() * 60 | 0},${80 + r() * 70 | 0},${30 + r() * 30 | 0},0.7)`;
      const px = r() * w, py = r() * h; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 3, py - 3 - r() * 5); x.stroke();
    }
    return { map: toTex(c) };
  });
}

export function roofShingles() {
  return make('roof', () => {
    const w = 512, h = 512, r = rng(51);
    const c = canvas(w, h), x = c.getContext('2d');
    const hc = canvas(w, h), hx = hc.getContext('2d');
    const rc = canvas(w, h), rx = rc.getContext('2d'); rx.fillStyle = '#ececec'; rx.fillRect(0, 0, w, h);
    // architectural shingles: laminated tabs of uneven width, a dark shadow band under each course
    const rh = 40;
    x.fillStyle = '#2a2826'; x.fillRect(0, 0, w, h); hx.fillStyle = '#202020'; hx.fillRect(0, 0, w, h);
    for (let row = 0; row < h / rh; row++) {
      let bx = -r() * 40;
      const blend = (r() - 0.5) * 16; // each course varies a little, like a mixed blend
      while (bx < w) {
        const tw = 26 + r() * 46, v = 62 + blend + r() * 26, warm = r() < 0.25 ? 6 : 0;
        const y0 = row * rh, tabH = rh * (0.72 + r() * 0.2);
        const g = x.createLinearGradient(0, y0, 0, y0 + tabH);
        g.addColorStop(0, `rgb(${v - 14 | 0},${v - 16 | 0},${v - 18 | 0})`); g.addColorStop(1, `rgb(${v + warm | 0},${v - 3 | 0},${v - 6 | 0})`);
        x.fillStyle = g; x.fillRect(bx, y0, tw - 2, tabH);
        // second laminate layer peeking out at the bottom of some tabs
        if (r() < 0.6) { x.fillStyle = `rgb(${v - 22 | 0},${v - 24 | 0},${v - 26 | 0})`; x.fillRect(bx, y0 + tabH, tw - 2, rh - tabH); }
        const hg = hx.createLinearGradient(0, y0, 0, y0 + tabH); hg.addColorStop(0, '#505050'); hg.addColorStop(1, '#e8e8e8');
        hx.fillStyle = hg; hx.fillRect(bx, y0, tw - 2, tabH);
        bx += tw;
      }
    }
    // mineral granules
    for (let i = 0; i < 40000; i++) { const v = r(); x.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.15 + r() * 0.2})` : `rgba(200,195,185,${0.05 + r() * 0.12})`; x.fillRect(r() * w, r() * h, 1, 1); hx.fillStyle = `rgba(255,255,255,${r() * 0.15})`; hx.fillRect(r() * w, r() * h, 1, 1); }
    // dark algae streaks running down the slope and a few lifted, scuffed spots
    for (let i = 0; i < 9; i++) { const px = r() * w, len = 120 + r() * 300; const g = x.createLinearGradient(0, 0, 0, len); g.addColorStop(0, 'rgba(10,14,8,0)'); g.addColorStop(0.3, 'rgba(10,14,8,0.22)'); g.addColorStop(1, 'rgba(10,14,8,0)'); x.fillStyle = g; x.fillRect(px, r() * h * 0.5, 10 + r() * 30, len); }
    for (let i = 0; i < 12; i++) { x.fillStyle = `rgba(120,110,100,${0.1 + r() * 0.12})`; x.fillRect(r() * w, r() * h, 6 + r() * 14, 3 + r() * 5); rx.fillStyle = '#b0b0b0'; rx.fillRect(r() * w, r() * h, 8, 4); }
    return { map: toTex(c), normalMap: toTex(heightToNormal(hc, 3.2), [1, 1], false), aoMap: toTex(heightToAO(hc), [1, 1], false), roughnessMap: toTex(rc, [1, 1], false) };
  });
}

// Turnout gear fabric (tan Nomex weave).
export function fabric(color = [176, 150, 96], seed = 61) {
  return make('fab' + color + seed, () => {
    const w = 128, h = 128, r = rng(seed);
    const c = canvas(w, h), x = c.getContext('2d');
    x.fillStyle = `rgb(${color})`; x.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 2) {
      x.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.04})`; x.fillRect(i, 0, 1, h);
      x.fillStyle = `rgba(255,255,255,${0.03 + r() * 0.03})`; x.fillRect(0, i, w, 1);
    }
    noiseFill(x, w, h, r, 128, 80, 0.08, 2);
    const hc = canvas(w, h), hx = hc.getContext('2d');
    for (let i = 0; i < w; i += 2) { hx.fillStyle = i % 4 ? '#a0a0a0' : '#606060'; hx.fillRect(i, 0, 2, h); }
    return { map: toTex(c), normalMap: toTex(heightToNormal(hc, 1), [1, 1], false), aoMap: toTex(heightToAO(hc, 1.6, 2), [1, 1], false) };
  });
}

// Billowing puff used for smoke and steam: lit a little from above, darker underneath.
export function puff() {
  return make('puff', () => {
    const S = 128, r = rng(71);
    const c = canvas(S, S), x = c.getContext('2d');
    for (let i = 0; i < 34; i++) {
      const a = r() * Math.PI * 2, d = Math.pow(r(), 0.7) * S * 0.24;
      const px = S / 2 + Math.cos(a) * d, py = S / 2 + Math.sin(a) * d, rad = S * (0.1 + r() * 0.2);
      const light = 175 + (S / 2 - py) / S * 120 + r() * 30;
      const g = x.createRadialGradient(px, py - rad * 0.2, 0, px, py, rad);
      g.addColorStop(0, `rgba(${light | 0},${light | 0},${light | 0},0.26)`);
      g.addColorStop(0.6, `rgba(${light * 0.8 | 0},${light * 0.8 | 0},${light * 0.8 | 0},0.12)`);
      g.addColorStop(1, 'rgba(120,120,120,0)');
      x.fillStyle = g; x.fillRect(0, 0, S, S);
    }
    // wisps: eat small holes of varying size out of the cloud at three scales, so its edges fray into curls instead of
    // ending in a smooth blob, and the inside has thinner and thicker parts
    x.globalCompositeOperation = 'destination-out';
    for (const [n, sz, al] of [[60, 10, 0.18], [160, 5, 0.14], [420, 2.2, 0.12]]) for (let i = 0; i < n; i++) {
      const px = r() * S, py = r() * S, rr = sz * (0.5 + r()), g = x.createRadialGradient(px, py, 0, px, py, rr);
      g.addColorStop(0, `rgba(0,0,0,${al})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px - rr, py - rr, rr * 2, rr * 2); }
    // fade the square edges completely
    x.globalCompositeOperation = 'destination-in';
    const m = x.createRadialGradient(S / 2, S / 2, S * 0.2, S / 2, S / 2, S * 0.5);
    m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = m; x.fillRect(0, 0, S, S);
    const t = toTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  });
}

// a fade from dark at the top edge to clear at the bottom, for the shading along the foot of walls
export function cornerGradient() {
  return make('cornerGrad', () => {
    const c = canvas(4, 64), x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 4, 64);
    const t = toTex(c, [1, 1], false); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  });
}
// soft dark rounded rectangle for the shade under a vehicle, densest under the middle of the body
export function contactRect() {
  return make('contactRect', () => {
    const s = 128, c = canvas(s, s), x = c.getContext('2d');
    x.fillStyle = 'rgba(255,255,255,1)'; x.shadowColor = 'rgba(255,255,255,1)';
    for (const [inset, blur, a] of [[22, 18, 0.5], [34, 14, 0.4], [46, 10, 0.35]]) { x.globalAlpha = a; x.shadowBlur = blur; x.beginPath(); if (x.roundRect) x.roundRect(inset, inset, s - inset * 2, s - inset * 2, 14); else x.rect(inset, inset, s - inset * 2, s - inset * 2); x.fill(); }
    const t = toTex(c, [1, 1], false); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  });
}
// soft dark pool for contact shadows under people: dense in the middle, fading out smoothly
export function contactShadow() {
  return make('contact', () => {
    const s = 64, c = canvas(s, s), x = c.getContext('2d');
    const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.45, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    const t = toTex(c, [1, 1], false); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  });
}
// Generic soft glow for lights and lenses.
export function glow() {
  return make('glow', () => {
    const s = 64, c = canvas(s, s), x = c.getContext('2d');
    const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    const t = toTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  });
}

// A phone's camera screen while filming the fire: night sky, a house outline lit by flames, a red record dot and a timer.
export function phoneScreen(day = false) {
  return make('phoneScreen' + (day ? 'd' : ''), () => {
    const w = 96, h = 192, c = canvas(w, h), x = c.getContext('2d'), r = rng(404);
    const sky = x.createLinearGradient(0, 0, 0, h); if (day) { sky.addColorStop(0, '#7fa6cc'); sky.addColorStop(0.6, '#c8d4dc'); sky.addColorStop(1, '#5a6a4a'); } else { sky.addColorStop(0, '#05070c'); sky.addColorStop(0.55, '#2a160c'); sky.addColorStop(1, '#0c0a08'); }
    x.fillStyle = sky; x.fillRect(0, 0, w, h);
    const gl = x.createRadialGradient(w * 0.5, h * 0.52, 2, w * 0.5, h * 0.52, w * 0.7); gl.addColorStop(0, 'rgba(255,170,70,0.9)'); gl.addColorStop(1, 'rgba(255,90,20,0)'); x.fillStyle = gl; x.fillRect(0, 0, w, h);
    if (day) for (let i = 0; i < 18; i++) { const sx2 = w * 0.5 + (r() - 0.5) * 30 + i * 1.5, sy2 = h * 0.42 - i * 5; x.fillStyle = `rgba(70,66,62,${0.5 - i * 0.02})`; x.beginPath(); x.arc(sx2, sy2, 10 + i * 1.6, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = day ? '#6a5a4a' : '#0a0806'; x.beginPath(); x.moveTo(8, h * 0.72); x.lineTo(8, h * 0.52); x.lineTo(w * 0.5, h * 0.36); x.lineTo(w - 8, h * 0.52); x.lineTo(w - 8, h * 0.72); x.fill();
    for (let i = 0; i < 26; i++) { const fx = w * 0.25 + r() * w * 0.5, fy = h * 0.5 - r() * h * 0.16, fh = 8 + r() * 22; const fg = x.createLinearGradient(fx, fy, fx, fy - fh); fg.addColorStop(0, 'rgba(255,220,120,0.95)'); fg.addColorStop(1, 'rgba(255,80,10,0)'); x.fillStyle = fg; x.beginPath(); x.ellipse(fx, fy - fh / 2, 2 + r() * 4, fh / 2, 0, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = '#ffd890'; x.fillRect(w * 0.3, h * 0.6, 10, 9); x.fillRect(w * 0.58, h * 0.6, 10, 9);
    x.fillStyle = '#0b0b0b'; x.fillRect(0, h - 26, w, 26); x.fillStyle = '#e8e8e8'; x.beginPath(); x.arc(w / 2, h - 13, 8, 0, Math.PI * 2); x.fill(); x.fillStyle = '#e02020'; x.beginPath(); x.arc(w / 2, h - 13, 5.5, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#e02020'; x.beginPath(); x.arc(w / 2 - 16, 10, 3, 0, Math.PI * 2); x.fill(); x.fillStyle = '#f0f0f0'; x.font = 'bold 10px sans-serif'; x.fillText('00:42', w / 2 - 10, 14);
    const t = toTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  });
}

// A faded ink tattoo on a transparent background: an anchor wrapped in a banner, with a few stars.
export function tattoo() {
  return make('tattoo', () => {
    const w = 128, h = 192, c = canvas(w, h), x = c.getContext('2d');
    x.clearRect(0, 0, w, h); x.strokeStyle = 'rgba(30,48,60,0.85)'; x.fillStyle = 'rgba(30,48,60,0.7)'; x.lineWidth = 7; x.lineCap = 'round';
    x.beginPath(); x.moveTo(64, 30); x.lineTo(64, 150); x.stroke();
    x.beginPath(); x.arc(64, 22, 11, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.moveTo(36, 56); x.lineTo(92, 56); x.stroke();
    x.beginPath(); x.arc(64, 112, 42, 0.15 * Math.PI, 0.85 * Math.PI); x.stroke();
    for (const sx of [-1, 1]) { x.beginPath(); x.moveTo(64 + sx * 40, 126); x.lineTo(64 + sx * 48, 108); x.lineTo(64 + sx * 30, 118); x.closePath(); x.fill(); }
    x.fillStyle = 'rgba(140,40,40,0.6)'; x.beginPath(); x.moveTo(20, 84); x.quadraticCurveTo(64, 70, 108, 84); x.lineTo(104, 100); x.quadraticCurveTo(64, 86, 24, 100); x.closePath(); x.fill();
    x.fillStyle = 'rgba(30,48,60,0.6)'; for (const [sx, sy] of [[24, 30], [104, 40], [100, 160]]) { x.beginPath(); for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2, r = k % 2 ? 4 : 9; x.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r); } x.fill(); }
    const t = toTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  });
}

// A phone screen in the middle of an emergency call: dark background, the number, a call timer and the red end-call button.
export function phoneCallScreen() {
  return make('phoneCall', () => {
    const w = 96, h = 192, c = canvas(w, h), x = c.getContext('2d');
    const bg = x.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#1a2a3a'); bg.addColorStop(1, '#0a0e14'); x.fillStyle = bg; x.fillRect(0, 0, w, h);
    x.fillStyle = '#f0f0f0'; x.font = 'bold 26px sans-serif'; x.textAlign = 'center'; x.fillText('911', w / 2, 58);
    x.font = '11px sans-serif'; x.fillStyle = '#a8c0d0'; x.fillText('00:57', w / 2, 76);
    for (let k = 0; k < 6; k++) { x.fillStyle = 'rgba(200,215,230,0.35)'; x.beginPath(); x.arc(22 + (k % 3) * 26, 104 + Math.floor(k / 3) * 26, 9, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = '#e02a2a'; x.beginPath(); x.arc(w / 2, h - 28, 13, 0, Math.PI * 2); x.fill();
    const t = toTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  });
}

// Tire tread.
export function tread() {
  return make('tread', () => {
    const w = 64, h = 256, c = canvas(w, h), x = c.getContext('2d');
    x.fillStyle = '#1b1b1b'; x.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      x.fillStyle = '#0a0a0a';
      x.beginPath(); x.moveTo(0, y); x.lineTo(w / 2, y + 8); x.lineTo(w, y); x.lineTo(w, y + 4); x.lineTo(w / 2, y + 12); x.lineTo(0, y + 4); x.fill();
    }
    return { map: toTex(c) };
  });
}

// Painted text/labels on canvas (signs, pump panel, house numbers).
export function label(lines, opts = {}) {
  const w = opts.w || 512, h = opts.h || 128;
  const c = canvas(w, h), x = c.getContext('2d');
  x.fillStyle = opts.bg || '#1b2a3a'; x.fillRect(0, 0, w, h);
  if (opts.border) { x.strokeStyle = opts.border; x.lineWidth = 8; x.strokeRect(6, 6, w - 12, h - 12); }
  x.fillStyle = opts.fg || '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const lh = h / (lines.length + 0.4);
  lines.forEach((l, i) => {
    x.font = `${opts.weight || 700} ${Math.round(lh * 0.62)}px ${opts.font || 'Arial, sans-serif'}`;
    x.fillText(l, w / 2, lh * (i + 0.7));
  });
  return toTex(c);
}

// Pump panel: gauges, valves and labels.
export function pumpPanel() {
  return make('pump', () => {
    const w = 512, h = 256, c = canvas(w, h), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#b8bcc2'); g.addColorStop(0.5, '#e8eaee'); g.addColorStop(1, '#a7abb2');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(0, i * 0.64, w, 0.3); }
    const gauge = (cx, cy, rr, txt) => {
      x.fillStyle = '#222'; x.beginPath(); x.arc(cx, cy, rr + 4, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#f4f1e8'; x.beginPath(); x.arc(cx, cy, rr, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#222'; x.lineWidth = 2;
      for (let k = 0; k <= 10; k++) {
        const a = Math.PI * 0.75 + k * Math.PI * 0.15;
        x.beginPath(); x.moveTo(cx + Math.cos(a) * rr * 0.8, cy + Math.sin(a) * rr * 0.8); x.lineTo(cx + Math.cos(a) * rr * 0.95, cy + Math.sin(a) * rr * 0.95); x.stroke();
      }
      x.strokeStyle = '#c0141c'; x.lineWidth = 3; const a = Math.PI * 1.4;
      x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * rr * 0.75, cy + Math.sin(a) * rr * 0.75); x.stroke();
      x.fillStyle = '#222'; x.font = 'bold 12px Arial'; x.textAlign = 'center'; x.fillText(txt, cx, cy + rr * 0.55);
    };
    gauge(80, 80, 50, 'INTAKE'); gauge(210, 80, 50, 'DISCHARGE'); gauge(340, 70, 34, 'LINE 1'); gauge(430, 70, 34, 'LINE 2');
    const valve = (cx, cy, col, txt) => {
      x.fillStyle = col; x.beginPath(); x.roundRect(cx - 26, cy - 14, 52, 28, 8); x.fill();
      x.fillStyle = '#111'; x.font = 'bold 13px Arial'; x.textAlign = 'center'; x.fillText(txt, cx, cy + 34);
    };
    valve(80, 190, '#e3c21b', 'TANK'); valve(180, 190, '#c0141c', 'XL 1'); valve(280, 190, '#1b55c0', 'XL 2'); valve(380, 190, '#1b9a3a', 'DRAIN'); valve(460, 190, '#ddd', 'PRIME');
    return toTex(c, [1, 1]);
  });
}

// Burned/charred surface overlay used where fire has been.
export function char() {
  return make('char', () => {
    const s = 256, r = rng(81), c = canvas(s, s), x = c.getContext('2d');
    for (let i = 0; i < 40; i++) {
      const px = r() * s, py = r() * s, rad = 20 + r() * 80;
      const g = x.createRadialGradient(px, py, 0, px, py, rad);
      g.addColorStop(0, 'rgba(10,8,6,0.8)'); g.addColorStop(1, 'rgba(10,8,6,0)');
      x.fillStyle = g; x.fillRect(0, 0, s, s);
    }
    return toTex(c);
  });
}

// Burnt floor where a fire sat: soot blotches over alligator-cracked char (the scaly blocks charred wood breaks into).
// Cells from a seeded Voronoi pattern give the height for the normal map, the cracks stay glossy and glow as embers while hot.
export function charCracks() {
  return make('charCracks', () => {
    const s = 256, r = rng(83), N = 70, pts = [];
    for (let i = 0; i < N; i++) pts.push([r() * s, r() * s]);
    const H = canvas(s, s), hx = H.getContext('2d'), E = canvas(s, s), ex = E.getContext('2d'), R = canvas(s, s), rx = R.getContext('2d');
    const hi = hx.createImageData(s, s), ei = ex.createImageData(s, s), ri = rx.createImageData(s, s);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      let d1 = 1e9, d2 = 1e9;
      for (const [px, py] of pts) { let dx = Math.abs(x - px), dy = Math.abs(y - py); dx = Math.min(dx, s - dx); dy = Math.min(dy, s - dy); const d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
      const edge = Math.sqrt(d2) - Math.sqrt(d1), crack = Math.max(0, 1 - edge / 2.6), dome = Math.min(1, edge / 9);
      const i = (y * s + x) * 4, hv = (0.25 + dome * 0.75 - crack * 0.5) * 255;
      hi.data[i] = hi.data[i + 1] = hi.data[i + 2] = hv; hi.data[i + 3] = 255;
      const ev = Math.pow(crack, 1.5) * 255; ei.data[i] = ei.data[i + 1] = ei.data[i + 2] = ev; ei.data[i + 3] = 255;
      const rv = (0.95 - crack * 0.55) * 255; ri.data[i] = ri.data[i + 1] = ri.data[i + 2] = rv; ri.data[i + 3] = 255;
    }
    hx.putImageData(hi, 0, 0); ex.putImageData(ei, 0, 0); rx.putImageData(ri, 0, 0);
    return { normalMap: toTex(heightToNormal(H, 3), [1, 1], false), emissiveMap: toTex(E), roughnessMap: toTex(R, [1, 1], false) };
  });
}

// Metallic flake paint under a clear coat: tiny flakes tilted at random angles (normal map) with slightly different
// roughness, so the paint sparkles where light hits it while the clear coat on top stays glassy.
export function paintFlake() {
  return make('flake', () => {
    const S = 256, r = rng(97), H = canvas(S, S), hx = H.getContext('2d'), R = canvas(S, S), rx = R.getContext('2d');
    hx.fillStyle = '#808080'; hx.fillRect(0, 0, S, S); rx.fillStyle = '#9a9a9a'; rx.fillRect(0, 0, S, S);
    for (let i = 0; i < 9000; i++) { const x = r() * S, y = r() * S, v = 60 + r() * 140 | 0, w = 1 + r() * 1.5;
      hx.fillStyle = `rgb(${v},${v},${v})`; hx.fillRect(x, y, w, w); const q = 70 + r() * 110 | 0; rx.fillStyle = `rgb(${q},${q},${q})`; rx.fillRect(x, y, w, w); }
    return { normalMap: toTex(heightToNormal(H, 2.2), [10, 10], false), roughnessMap: toTex(R, [10, 10], false) };
  });
}

// Glove leather: dark, creased, with a little sheen variation.
export function leather() {
  return make('leather', () => {
    const w = 256, h = 256, r = rng(91);
    const c = canvas(w, h), x = c.getContext('2d');
    x.fillStyle = '#2a221c'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) { const v = 25 + r() * 35; x.fillStyle = `rgba(${v + 8 | 0},${v | 0},${v - 4 | 0},0.5)`; x.fillRect(r() * w, r() * h, 2, 2); }
    const hc = canvas(w, h), hx = hc.getContext('2d');
    hx.fillStyle = '#808080'; hx.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      hx.strokeStyle = `rgba(30,30,30,${0.3 + r() * 0.4})`; hx.lineWidth = 1 + r() * 2; hx.beginPath();
      let px = r() * w, py = r() * h; hx.moveTo(px, py);
      for (let k = 0; k < 4; k++) { px += (r() - 0.5) * 40; py += (r() - 0.3) * 14; hx.lineTo(px, py); }
      hx.stroke();
    }
    noiseFill(hx, w, h, r, 128, 90, 0.5, 1);
    return { map: toTex(c), normalMap: toTex(heightToNormal(hc, 2.5), [1, 1], false) };
  });
}

// Woven hose jacket.
export function hoseJacket(color = [168, 34, 28]) {
  return make('hose' + color, () => {
    const w = 64, h = 64, c = canvas(w, h), x = c.getContext('2d');
    x.fillStyle = `rgb(${color})`; x.fillRect(0, 0, w, h);
    for (let i = 0; i < h; i += 4) { x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(0, i, w, 2); }
    for (let i = 0; i < w; i += 4) { x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(i, 0, 1, h); }
    const hc = canvas(w, h), hx = hc.getContext('2d');
    for (let i = 0; i < h; i += 4) { hx.fillStyle = '#c0c0c0'; hx.fillRect(0, i, w, 2); hx.fillStyle = '#404040'; hx.fillRect(0, i + 2, w, 2); }
    return { map: toTex(c, [1, 1]), normalMap: toTex(heightToNormal(hc, 2), [1, 1], false) };
  });
}

// Knurled steel for tool grips.
export function knurl() {
  return make('knurl', () => {
    const s = 64, c = canvas(s, s), x = c.getContext('2d');
    x.fillStyle = '#7a7e85'; x.fillRect(0, 0, s, s);
    x.strokeStyle = 'rgba(30,30,30,0.6)'; x.lineWidth = 1.5;
    for (let i = -s; i < s * 2; i += 6) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + s, s); x.stroke(); x.beginPath(); x.moveTo(i, s); x.lineTo(i + s, 0); x.stroke(); }
    return { map: toTex(c, [1, 6]) };
  });
}

// Aluminium diamond (tread) plate: raised lozenges in alternating directions.
export function diamondPlate() {
  return make('diamond', () => {
    const S = 128, r = rng(55), c = canvas(S, S), x = c.getContext('2d');
    x.fillStyle = '#a9aeb4'; x.fillRect(0, 0, S, S);
    noiseFill(x, S, S, r, 170, 40, 0.25, 1);
    const hc = canvas(S, S), hx = hc.getContext('2d');
    hx.fillStyle = '#505050'; hx.fillRect(0, 0, S, S);
    const lozenge = (cx, cy, ang, ctx, col) => { ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang); ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, 0, 11, 2.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); };
    for (let yy = 0; yy < 4; yy++) for (let xx = 0; xx < 4; xx++) {
      const cx = xx * 32 + 16, cy = yy * 32 + 16, a = (xx + yy) % 2 ? Math.PI / 4 : -Math.PI / 4;
      lozenge(cx, cy, a, hx, '#f0f0f0'); lozenge(cx, cy, a, x, 'rgba(235,238,242,0.8)');
      lozenge(cx + 1, cy + 1.5, a, x, 'rgba(60,62,66,0.25)');
    }
    const t = toTex(c, [2, 2]);
    const n = toTex(heightToNormal(hc, 3), [2, 2], false);
    return { map: t, normalMap: n };
  });
}

// A small painted landscape for picture frames.
export function painting(seed = 1) {
  return make('paint' + seed, () => {
    const w = 256, h = 192, r = rng(seed * 13 + 5), c = canvas(w, h), x = c.getContext('2d');
    const skies = [['#f3c98a', '#e48a5a'], ['#9cc3e0', '#e8eef2'], ['#2c3e66', '#e0a070'], ['#cfd8d2', '#f2efe6']];
    const sk = skies[(r() * skies.length) | 0];
    const g = x.createLinearGradient(0, 0, 0, h * 0.6); g.addColorStop(0, sk[0]); g.addColorStop(1, sk[1]); x.fillStyle = g; x.fillRect(0, 0, w, h);
    const hills = ['#5a7a4a', '#3f5e3a', '#7a8a5a', '#4a5a6a'];
    for (let k = 0; k < 3; k++) {
      x.fillStyle = hills[(r() * hills.length) | 0]; x.globalAlpha = 0.6 + k * 0.2; x.beginPath(); x.moveTo(0, h);
      const base = h * (0.45 + k * 0.15);
      for (let px = 0; px <= w; px += 16) x.lineTo(px, base - Math.sin(px * 0.02 + r() * 2 + k) * 18 - r() * 8);
      x.lineTo(w, h); x.fill();
    }
    x.globalAlpha = 1;
    for (let i = 0; i < 2000; i++) { x.fillStyle = `rgba(255,255,255,${r() * 0.05})`; x.fillRect(r() * w, r() * h, 2, 2); }
    return toTex(c);
  });
}

// Fire's V-shaped burn mark on a wall: dark soot fanning up from the seat of the fire,
// with a pale "clean burn" core where the flames touched.
export function vBurn() {
  return make('vburn', () => {
    const w = 256, h = 256, r = rng(66), c = canvas(w, h), x = c.getContext('2d');
    x.clearRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const t = r(), y = h - t * h, spread = 20 + t * w * 0.48;
      const px = w / 2 + (r() - 0.5) * 2 * spread, rad = 10 + r() * 30 * (0.4 + t);
      const g = x.createRadialGradient(px, y, 0, px, y, rad);
      const a = 0.07 + 0.08 * (1 - Math.abs(px - w / 2) / (spread + 1));
      g.addColorStop(0, `rgba(14,11,9,${a})`); g.addColorStop(1, 'rgba(14,11,9,0)');
      x.fillStyle = g; x.beginPath(); x.arc(px, y, rad, 0, Math.PI * 2); x.fill();
    }
    // charred base where the fire sat
    const b = x.createRadialGradient(w / 2, h, 0, w / 2, h, w * 0.28);
    b.addColorStop(0, 'rgba(8,6,5,0.85)'); b.addColorStop(1, 'rgba(8,6,5,0)'); x.fillStyle = b; x.fillRect(0, 0, w, h);
    // clean-burn core
    x.globalCompositeOperation = 'destination-out';
    const cb = x.createRadialGradient(w / 2, h * 0.55, 0, w / 2, h * 0.55, w * 0.12);
    cb.addColorStop(0, 'rgba(0,0,0,0.5)'); cb.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = cb; x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'source-over';
    const t = toTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  });
}

// A cluster of leaves with a transparent background, for leaf cards on trees and bushes.
export function leafCard(hue = 0.26, seed = 3) {
  return make('leaf' + hue + seed, () => {
    const S = 256, r = rng(seed * 7 + 1), c = canvas(S, S), x = c.getContext('2d');
    x.clearRect(0, 0, S, S);
    // a few twigs
    x.strokeStyle = 'rgba(70,52,36,1)'; x.lineWidth = 3;
    for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(S / 2, S); x.quadraticCurveTo(S / 2 + (r() - 0.5) * 80, S * 0.6, S * (0.2 + r() * 0.6), S * (0.15 + r() * 0.3)); x.stroke(); }
    for (let i = 0; i < 70; i++) {
      const px = S * (0.12 + r() * 0.76), py = S * (0.08 + r() * 0.78);
      const d = Math.hypot(px - S / 2, py - S / 2) / (S / 2); if (d > 0.95) continue;
      const l = 0.22 + r() * 0.2, sat = 0.45 + r() * 0.2;
      x.save(); x.translate(px, py); x.rotate(r() * Math.PI * 2);
      const g = x.createLinearGradient(-12, 0, 12, 0);
      g.addColorStop(0, `hsl(${(hue + (r() - 0.5) * 0.05) * 360},${sat * 100}%,${l * 100}%)`); g.addColorStop(1, `hsl(${(hue + 0.03) * 360},${sat * 100}%,${(l + 0.12) * 100}%)`);
      x.fillStyle = g; x.beginPath(); x.ellipse(0, 0, 13 + r() * 6, 6 + r() * 3, 0, 0, Math.PI * 2); x.fill();
      x.strokeStyle = 'rgba(20,30,10,0.35)'; x.lineWidth = 1; x.beginPath(); x.moveTo(-12, 0); x.lineTo(12, 0); x.stroke();
      x.restore();
    }
    const t = toTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  });
}
// Grass blades with transparent gaps, for grass tufts.
export function grassBlades() {
  return make('blades', () => {
    const w = 128, h = 128, r = rng(17), c = canvas(w, h), x = c.getContext('2d');
    x.clearRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) {
      const bx = 4 + r() * (w - 8), lean = (r() - 0.5) * 30, top = h * (0.05 + r() * 0.45), l = 22 + r() * 18;
      x.strokeStyle = `hsl(${85 + r() * 25},${35 + r() * 20}%,${l}%)`; x.lineWidth = 1.5 + r() * 2;
      x.beginPath(); x.moveTo(bx, h); x.quadraticCurveTo(bx + lean * 0.3, (h + top) / 2, bx + lean, top); x.stroke();
    }
    const t = toTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  });
}
// Bark: vertical furrows with a normal map.
export function bark() {
  return make('bark', () => {
    const w = 128, h = 256, r = rng(23), c = canvas(w, h), x = c.getContext('2d');
    x.fillStyle = '#4a3a2c'; x.fillRect(0, 0, w, h);
    const hc = canvas(w, h), hx = hc.getContext('2d'); hx.fillStyle = '#909090'; hx.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      const px = r() * w, wd = 2 + r() * 5;
      hx.strokeStyle = `rgba(20,20,20,${0.4 + r() * 0.5})`; hx.lineWidth = wd; x.strokeStyle = `rgba(30,22,16,${0.4 + r() * 0.4})`; x.lineWidth = wd;
      for (const ctx of [hx, x]) { ctx.beginPath(); let yy = 0, xx = px; ctx.moveTo(xx, yy); while (yy < h) { yy += 10 + r() * 20; xx += (r() - 0.5) * 8; ctx.lineTo(xx, yy); } ctx.stroke(); }
    }
    noiseFill(x, w, h, r, 70, 40, 0.3, 2);
    return { map: toTex(c, [2, 3]), normalMap: toTex(heightToNormal(hc, 3), [2, 3], false), aoMap: toTex(heightToAO(hc, 1.8), [2, 3], false) };
  });
}

// A single tongue of flame: bright teardrop with a soft edge, for rising flame particles.
export function flameTongue() {
  return make('tongue', () => {
    const w = 64, h = 128, c = canvas(w, h), x = c.getContext('2d');
    const g = x.createRadialGradient(w / 2, h * 0.68, 2, w / 2, h * 0.62, h * 0.5);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.beginPath(); x.moveTo(w / 2, 4); x.bezierCurveTo(w * 0.95, h * 0.45, w * 0.9, h * 0.95, w / 2, h - 4); x.bezierCurveTo(w * 0.1, h * 0.95, w * 0.05, h * 0.45, w / 2, 4); x.fill();
    const t = toTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  });
}

// Skin: soft colour variation, freckles of pores, faint redness.
export function skin(tone = '#c58c66') {
  return make('skin' + tone, () => {
    const S = 256, r = rng(101), c = canvas(S, S), x = c.getContext('2d');
    x.fillStyle = tone; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 40; i++) {
      const g = x.createRadialGradient(r() * S, r() * S, 0, r() * S, r() * S, 20 + r() * 60);
      g.addColorStop(0, `rgba(${180 + r() * 60 | 0},${70 + r() * 30 | 0},${60 + r() * 30 | 0},0.06)`); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, S, S);
    }
    for (let i = 0; i < 2500; i++) { x.fillStyle = `rgba(60,30,20,${r() * 0.06})`; x.fillRect(r() * S, r() * S, 1, 1); }
    const hc = canvas(S, S), hx = hc.getContext('2d'); hx.fillStyle = '#808080'; hx.fillRect(0, 0, S, S);
    for (let i = 0; i < 6000; i++) { const v = 100 + r() * 60; hx.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`; hx.fillRect(r() * S, r() * S, 1, 1); }
    return { map: toTex(c), normalMap: toTex(heightToNormal(hc, 0.6), [1, 1], false) };
  });
}

// Face skin painted in the head's own UV layout (front of the face is u 0.25): blush on the cheeks
// and nose, tinted lips, soft shadow under the eyes, painted brows, stubble for men, and age lines.
export function face(tone = '#c58c66', o = {}) {
  const key = 'face' + tone + (o.male ? 'm' : 'f') + (o.stubble ? 's' : '') + (o.age || 0) + (o.hair || '') + (o.soot || 0) + (o.maskLine ? 'M' : '') + (o.mole ? 'o' + o.mole : '') + (o.freckles ? 'k' : '') + (o.kid ? 'c' : '');
  return make(key, () => {
    const S = 512, r = rng(131 + (o.age || 0) * 7), c = canvas(S, S), x = c.getContext('2d');
    const P = (u, v) => [u * S, (1 - v) * S];
    x.fillStyle = tone; x.fillRect(0, 0, S, S);
    // mottled colour variation
    for (let i = 0; i < 70; i++) { const [px, py] = [r() * S, r() * S], rad = 20 + r() * 70; const g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, `rgba(${170 + r() * 70 | 0},${70 + r() * 40 | 0},${60 + r() * 30 | 0},0.07)`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); }
    const spot = (u, v, ru, rv, col, a) => { const [px, py] = P(u, v); x.save(); x.translate(px, py); x.scale(ru * S, rv * S); const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, col.replace('A', a)); g.addColorStop(1, col.replace('A', 0)); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, Math.PI * 2); x.fill(); x.restore(); };
    // blush on cheeks and nose tip, warmth on the ears
    for (const u of [0.15, 0.35]) spot(u, 0.47, 0.05, 0.05, 'rgba(205,90,80,A)', o.male ? 0.18 : 0.26);
    spot(0.25, 0.48, 0.018, 0.02, 'rgba(200,85,75,A)', 0.22);
    // children's round rosy cheeks and soft, unlined skin
    if (o.kid) { for (const u of [0.155, 0.345]) spot(u, 0.465, 0.055, 0.05, 'rgba(230,100,95,A)', 0.3); spot(0.25, 0.49, 0.02, 0.02, 'rgba(225,105,95,A)', 0.15); }
    // freckles: a dusting across the nose bridge and the tops of the cheeks
    if (o.freckles) { const fr = rng(977); for (let i = 0; i < 170; i++) { const side = fr() < 0.5 ? -1 : 1, d = Math.pow(fr(), 0.7); const u = 0.25 + side * d * 0.13 + (fr() - 0.5) * 0.02, v = 0.485 + (fr() - 0.5) * (0.05 - d * 0.02) + d * 0.008; const [px, py] = P(u, v); x.fillStyle = `rgba(${120 + fr() * 40 | 0},${62 + fr() * 25 | 0},${38 + fr() * 15 | 0},${0.25 + fr() * 0.35})`; x.beginPath(); x.ellipse(px, py, 0.8 + fr() * 1.6, 0.7 + fr() * 1.3, fr() * 3, 0, Math.PI * 2); x.fill(); } }
    for (const u of [0.0, 0.5]) spot(u, 0.5, 0.03, 0.05, 'rgba(200,90,80,A)', 0.2);
    // shadow under and around the eyes
    for (const u of [0.195, 0.305]) { spot(u, 0.515, 0.03, 0.016, 'rgba(70,40,50,A)', 0.22); spot(u, 0.56, 0.028, 0.012, 'rgba(90,60,60,A)', 0.12); }
    // lips
    spot(0.25, 0.338, 0.036, 0.018, 'rgba(165,70,70,A)', o.male ? 0.45 : 0.7);
    x.strokeStyle = 'rgba(60,25,25,0.35)'; x.lineWidth = 2; { const [a, b] = P(0.222, 0.335), [c2, d] = P(0.278, 0.335); x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo((a + c2) / 2, b + 3, c2, d); x.stroke(); }
    // painted brows under the 3D ones, so they read soft at a distance
    const browCol = o.hair || '#2b1d14';
    for (const [u0, u1] of [[0.2, 0.238], [0.262, 0.3]]) {
      for (let k = 0; k < 160; k++) { const t = r(), u = u0 + (u1 - u0) * t, v = 0.603 + Math.sin(t * Math.PI) * 0.008 + (r() - 0.5) * 0.008; const [px, py] = P(u, v); x.strokeStyle = browCol; x.globalAlpha = 0.25; x.lineWidth = 1.2; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (u0 < 0.25 ? 3 : -3), py - 1.5); x.stroke(); }
    }
    x.globalAlpha = 1;
    // stubble on jaw, chin and upper lip
    if (o.stubble) for (let i = 0; i < 9000; i++) {
      const u = 0.1 + r() * 0.3, v = 0.2 + r() * 0.23;
      const du = (u - 0.25) / 0.15, dv = (v - 0.32) / 0.13; if (du * du + dv * dv > 1.1) continue;
      if (Math.abs(u - 0.25) < 0.032 && Math.abs(v - 0.338) < 0.014) continue;
      const [px, py] = P(u, v); x.fillStyle = `rgba(30,22,18,${0.15 + r() * 0.25})`; x.fillRect(px, py, 1, 1.5);
    }
    // soot from smoke: dark around the nose and mouth where they breathed it, smudges on cheeks and brow
    const soot = o.soot || 0;
    if (soot > 0) {
      spot(0.25, 0.4, 0.045, 0.06, 'rgba(25,20,18,A)', 0.55 * soot);
      for (const u of [0.237, 0.263]) spot(u, 0.452, 0.008, 0.008, 'rgba(10,8,8,A)', 0.7 * soot);
      for (let i = 0; i < 7 * soot; i++) spot(0.14 + r() * 0.22, 0.4 + r() * 0.3, 0.015 + r() * 0.03, 0.01 + r() * 0.02, 'rgba(30,25,22,A)', 0.25 + r() * 0.3);
      // sweat tracks cut through the soot
      x.strokeStyle = 'rgba(200,160,130,0.18)'; x.lineWidth = 2;
      for (let i = 0; i < 4 * soot; i++) { const [a, b] = P(0.16 + r() * 0.18, 0.62); x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + (r() - 0.5) * 8, b + 30, a + (r() - 0.5) * 10, b + 60); x.stroke(); }
    }
    // a small mole or beauty mark on some faces: on a cheek, above the lip or near the jaw
    if (o.mole) { const [mu, mv] = [[0.3, 0.46], [0.215, 0.42], [0.31, 0.38], [0.2, 0.5]][(o.mole - 1) % 4]; spot(mu, mv, 0.0045, 0.0045, 'rgba(70,40,28,A)', 0.85); spot(mu, mv, 0.008, 0.008, 'rgba(90,55,38,A)', 0.25); }
    // a firefighter who has just taken the mask off: grime round the hairline, temples and jaw, with a clean oval where the facepiece sealed
    if (o.maskLine) {
      const [cx, cy] = P(0.25, 0.44); x.save(); x.translate(cx, cy); x.scale(0.115 * S, 0.165 * S);
      const g2 = x.createRadialGradient(0, 0, 0.72, 0, 0, 1.25); g2.addColorStop(0, 'rgba(28,22,20,0)'); g2.addColorStop(0.18, 'rgba(28,22,20,0.55)'); g2.addColorStop(1, 'rgba(28,22,20,0.15)');
      x.fillStyle = g2; x.beginPath(); x.arc(0, 0, 1.25, 0, Math.PI * 2); x.arc(0, 0, 0.72, 0, Math.PI * 2, true); x.fill(); x.restore();
    }
    // pores
    for (let i = 0; i < 6000; i++) { x.fillStyle = `rgba(60,30,20,${r() * 0.05})`; x.fillRect(r() * S, r() * S, 1, 1); }
    // height map: pores, and age lines on the forehead and at the eyes
    const hc = canvas(S, S), hx = hc.getContext('2d'); hx.fillStyle = '#808080'; hx.fillRect(0, 0, S, S);
    for (let i = 0; i < 14000; i++) { const v = 105 + r() * 50; hx.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`; hx.fillRect(r() * S, r() * S, 1, 1); }
    const age = o.age || 0;
    if (age > 0) {
      hx.strokeStyle = 'rgba(40,40,40,0.6)'; hx.lineWidth = 1.5; x.strokeStyle = 'rgba(90,50,40,0.12)'; x.lineWidth = 1;
      for (let k = 0; k < age * 3; k++) { const v = 0.68 + k * 0.012, [a, b] = P(0.19, v), [c2] = P(0.31, v); for (const ctx of [hx, x]) { ctx.beginPath(); ctx.moveTo(a, b); ctx.quadraticCurveTo((a + c2) / 2, b - 3, c2, b); ctx.stroke(); } }
      for (const u of [0.165, 0.335]) for (let k = 0; k < age * 2; k++) { const [a, b] = P(u, 0.545 + k * 0.01); for (const ctx of [hx, x]) { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(a + (u < 0.25 ? -9 : 9), b - 3 + k * 2); ctx.stroke(); } }
      for (const u of [0.205, 0.295]) { const [a, b] = P(u, 0.46), [c2, d] = P(u + (u < 0.25 ? -0.01 : 0.01), 0.38); for (const ctx of [hx, x]) { ctx.beginPath(); ctx.moveTo(a, b); ctx.quadraticCurveTo(a + (u < 0.25 ? -6 : 6), (b + d) / 2, c2, d); ctx.stroke(); } }
    }
    const map = toTex(c); map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.ClampToEdgeWrapping;
    const n = toTex(heightToNormal(hc, 0.8), [1, 1], false); n.wrapT = THREE.ClampToEdgeWrapping;
    return { map, normalMap: n };
  });
}

// A lock of hair for hair cards: many fine strands with see-through gaps and tapered ends.
export function hairCard() {
  return make('hairCard', () => {
    const w = 64, h = 128, r = rng(141), c = canvas(w, h), x = c.getContext('2d');
    x.clearRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const x0 = 6 + r() * (w - 12), len = h * (0.55 + r() * 0.45), bend = (r() - 0.5) * 10;
      const g = x.createLinearGradient(0, 0, 0, len); g.addColorStop(0, 'rgba(255,255,255,0.0)'); g.addColorStop(0.12, `rgba(255,255,255,${0.6 + r() * 0.4})`); g.addColorStop(0.85, `rgba(255,255,255,${0.5 + r() * 0.3})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.strokeStyle = g; x.lineWidth = 1 + r() * 1.2; x.beginPath(); x.moveTo(x0, 0); x.quadraticCurveTo(x0 + bend, len / 2, x0 + bend * 1.6, len); x.stroke();
    }
    const t = toTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  });
}

// Denim: diagonal twill in indigo with lighter wear.
export function denim(color = '#2f4a6e') {
  return make('denim' + color, () => {
    const S = 128, r = rng(151), c = canvas(S, S), x = c.getContext('2d');
    x.fillStyle = color; x.fillRect(0, 0, S, S);
    for (let i = -S; i < S * 2; i += 3) { x.strokeStyle = `rgba(255,255,255,${0.05 + r() * 0.05})`; x.lineWidth = 1; x.beginPath(); x.moveTo(i, 0); x.lineTo(i + S, S); x.stroke(); }
    noiseFill(x, S, S, r, 140, 90, 0.12, 1);
    const hc = canvas(S, S), hx = hc.getContext('2d'); hx.fillStyle = '#808080'; hx.fillRect(0, 0, S, S);
    for (let i = -S; i < S * 2; i += 3) { hx.strokeStyle = '#b0b0b0'; hx.beginPath(); hx.moveTo(i, 0); hx.lineTo(i + S, S); hx.stroke(); }
    return { map: toTex(c, [3, 3]), normalMap: toTex(heightToNormal(hc, 1.2), [3, 3], false) };
  });
}
// Flannel plaid for grown-ups' pyjama trousers: crossing bands of the base colour, a darker shade and a thin light stripe, with a soft brushed weave.
export function flannelPlaid(color = '#4a5a7a') {
  return make('plaid' + color, () => {
    const S = 128, r = rng(171), c = canvas(S, S), x = c.getContext('2d');
    const base = new THREE.Color(color), dark = base.clone().multiplyScalar(0.55), light = base.clone().lerp(new THREE.Color('#f0e8d8'), 0.6);
    x.fillStyle = base.getStyle(); x.fillRect(0, 0, S, S);
    x.globalAlpha = 0.55; x.fillStyle = dark.getStyle(); x.fillRect(0, 40, S, 36); x.fillRect(40, 0, 36, S);
    x.globalAlpha = 0.7; x.fillStyle = light.getStyle(); x.fillRect(0, 100, S, 4); x.fillRect(100, 0, 4, S);
    x.globalAlpha = 0.35; x.fillStyle = '#a82a2a'; x.fillRect(0, 18, S, 3); x.fillRect(18, 0, 3, S); x.globalAlpha = 1;
    noiseFill(x, S, S, r, 128, 60, 0.08, 1);
    const hc = canvas(S, S), hx = hc.getContext('2d'); hx.fillStyle = '#808080'; hx.fillRect(0, 0, S, S);
    for (let yy = 0; yy < S; yy += 2) for (let xx = (yy / 2) % 2; xx < S; xx += 2) { hx.fillStyle = '#909090'; hx.fillRect(xx, yy, 1, 1); }
    return { map: toTex(c, [2.5, 2.5]), normalMap: toTex(heightToNormal(hc, 0.6), [2.5, 2.5], false) };
  });
}

// Kid's pajama print: little stars on a soft knit.
export function pajamaPrint(color = '#4a7ab0') {
  return make('pj' + color, () => {
    const S = 128, r = rng(161), c = canvas(S, S), x = c.getContext('2d');
    x.fillStyle = color; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 16; i++) {
      const px = (i % 4) * 32 + 16 + ((i / 4 | 0) % 2) * 16, py = (i / 4 | 0) * 32 + 16;
      x.fillStyle = 'rgba(255,240,180,0.85)'; x.beginPath();
      for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2 - Math.PI / 2, rr = k % 2 ? 3 : 7; k ? x.lineTo(px + Math.cos(a) * rr, py + Math.sin(a) * rr) : x.moveTo(px + Math.cos(a) * rr, py + Math.sin(a) * rr); }
      x.fill();
    }
    noiseFill(x, S, S, r, 128, 60, 0.06, 1);
    const hc = canvas(S, S), hx = hc.getContext('2d'); hx.fillStyle = '#808080'; hx.fillRect(0, 0, S, S);
    for (let yy = 0; yy < S; yy += 3) { hx.fillStyle = yy % 6 ? '#909090' : '#707070'; hx.fillRect(0, yy, S, 2); }
    return { map: toTex(c, [3, 3]), normalMap: toTex(heightToNormal(hc, 0.8), [3, 3], false) };
  });
}

// Turnout shell: tan aramid canvas with a ripstop grid, stitched seams, soot that collects low,
// scorched patches and scuffs. dirt 0..2 sets how hard the gear has been used.
export function turnoutShell(dirt = 1, seed = 171) {
  return make('turnout' + dirt + '_' + seed, () => {
    const S = 256, r = rng(seed), c = canvas(S, S), x = c.getContext('2d');
    x.fillStyle = 'rgb(178,152,98)'; x.fillRect(0, 0, S, S);
    // canvas weave
    for (let i = 0; i < S; i += 2) { x.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.04})`; x.fillRect(i, 0, 1, S); x.fillStyle = `rgba(255,240,200,${0.03 + r() * 0.03})`; x.fillRect(0, i, S, 1); }
    // ripstop grid
    x.strokeStyle = 'rgba(90,70,40,0.18)'; x.lineWidth = 1;
    for (let i = 0; i < S; i += 16) { x.beginPath(); x.moveTo(i + 0.5, 0); x.lineTo(i + 0.5, S); x.stroke(); x.beginPath(); x.moveTo(0, i + 0.5); x.lineTo(S, i + 0.5); x.stroke(); }
    noiseFill(x, S, S, r, 128, 80, 0.07, 2);
    // a seam with double stitching
    for (const sy of [S * 0.3, S * 0.78]) { x.fillStyle = 'rgba(70,55,30,0.35)'; x.fillRect(0, sy, S, 2); x.fillStyle = 'rgba(230,200,120,0.5)'; for (let i = 0; i < S; i += 5) { x.fillRect(i, sy - 3, 3, 1); x.fillRect(i + 2, sy + 4, 3, 1); } }
    // soot: heavier toward the bottom of the texture, plus blotches and hand smears
    const sg = x.createLinearGradient(0, 0, 0, S); sg.addColorStop(0, `rgba(30,24,18,${0.05 * dirt})`); sg.addColorStop(1, `rgba(20,16,12,${0.28 * dirt})`); x.fillStyle = sg; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 26 * dirt; i++) { const px = r() * S, py = S * (0.3 + r() * 0.7), rad = 8 + r() * 40; const g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, `rgba(18,14,10,${0.25 + r() * 0.25})`); g.addColorStop(1, 'rgba(18,14,10,0)'); x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2); }
    for (let i = 0; i < 6 * dirt; i++) { x.strokeStyle = `rgba(20,15,10,${0.2 + r() * 0.2})`; x.lineWidth = 3 + r() * 5; x.lineCap = 'round'; const px = r() * S, py = r() * S; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + (r() - 0.5) * 30, py + 15, px + (r() - 0.5) * 40, py + 30 + r() * 30); x.stroke(); }
    // scorch: browned edges where heat hit
    for (let i = 0; i < 3 * dirt; i++) { const px = r() * S, py = r() * S * 0.6, rad = 10 + r() * 22; const g = x.createRadialGradient(px, py, rad * 0.3, px, py, rad); g.addColorStop(0, 'rgba(110,70,30,0.35)'); g.addColorStop(0.7, 'rgba(70,40,15,0.25)'); g.addColorStop(1, 'rgba(70,40,15,0)'); x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2); }
    // scuffs: lighter worn spots where fibres are rubbed
    for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(230,210,160,${r() * 0.12})`; x.fillRect(r() * S, r() * S, 2 + r() * 6, 1 + r() * 2); }
    const hc = canvas(S, S), hx = hc.getContext('2d'); hx.fillStyle = '#808080'; hx.fillRect(0, 0, S, S);
    for (let i = 0; i < S; i += 2) { hx.fillStyle = i % 4 ? '#9a9a9a' : '#666'; hx.fillRect(i, 0, 1, S); hx.fillStyle = (i % 4 ? 'rgba(160,160,160,0.5)' : 'rgba(90,90,90,0.5)'); hx.fillRect(0, i, S, 1); }
    hx.strokeStyle = '#b8b8b8'; for (let i = 0; i < S; i += 16) { hx.beginPath(); hx.moveTo(i + 0.5, 0); hx.lineTo(i + 0.5, S); hx.stroke(); hx.beginPath(); hx.moveTo(0, i + 0.5); hx.lineTo(S, i + 0.5); hx.stroke(); }
    for (const sy of [S * 0.3, S * 0.78]) { hx.fillStyle = '#404040'; hx.fillRect(0, sy, S, 2); hx.fillStyle = '#c0c0c0'; for (let i = 0; i < S; i += 5) { hx.fillRect(i, sy - 3, 3, 1); hx.fillRect(i + 2, sy + 4, 3, 1); } }
    // roughness: soot is duller, worn spots a touch shinier
    const rc = canvas(S, S), rx = rc.getContext('2d'); rx.fillStyle = '#e0e0e0'; rx.fillRect(0, 0, S, S);
    for (let i = 0; i < 200; i++) { const v = 200 + r() * 55; rx.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`; rx.fillRect(r() * S, r() * S, 4 + r() * 10, 4 + r() * 10); }
    return { map: toTex(c, [2, 2]), normalMap: toTex(heightToNormal(hc, 1.4), [2, 2], false), roughnessMap: toTex(rc, [2, 2], false), aoMap: toTex(heightToAO(hc, 1.6, 2), [2, 2], false) };
  });
}

// Iris: radial fibres, a darker outer ring and a lighter band round the pupil.
export function iris(color = '#4a3420') {
  return make('iris' + color, () => {
    const S = 128, r = rng(181), c = canvas(S, S), x = c.getContext('2d'), m = S / 2;
    const base = new THREE.Color(color);
    const g = x.createRadialGradient(m, m, 0, m, m, m);
    g.addColorStop(0, '#000'); g.addColorStop(0.28, '#000');
    g.addColorStop(0.32, '#' + base.clone().lerp(new THREE.Color('#e0c080'), 0.45).getHexString());
    g.addColorStop(0.7, '#' + base.getHexString());
    g.addColorStop(0.92, '#' + base.clone().multiplyScalar(0.45).getHexString());
    g.addColorStop(1, '#101010');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 260; i++) { const a = r() * Math.PI * 2, r0 = m * (0.3 + r() * 0.1), r1 = m * (0.6 + r() * 0.35); x.strokeStyle = r() < 0.5 ? `rgba(255,240,210,${0.06 + r() * 0.1})` : `rgba(0,0,0,${0.1 + r() * 0.15})`; x.lineWidth = 0.6 + r(); x.beginPath(); x.moveTo(m + Math.cos(a) * r0, m + Math.sin(a) * r0); x.lineTo(m + Math.cos(a + (r() - 0.5) * 0.1) * r1, m + Math.sin(a + (r() - 0.5) * 0.1) * r1); x.stroke(); }
    const t = toTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  });
}

// Helmet shell wear: scuffs through the finish, soot creeping up from the brim, heat-dulled patches.
export function helmetWear(color = '#151515') {
  return make('helm' + color, () => {
    const S = 256, r = rng(191), c = canvas(S, S), x = c.getContext('2d');
    x.fillStyle = color; x.fillRect(0, 0, S, S);
    const light = new THREE.Color(color).getHSL({}).l > 0.5;
    for (let i = 0; i < 160; i++) { x.strokeStyle = light ? `rgba(90,80,70,${0.08 + r() * 0.15})` : `rgba(200,190,175,${0.05 + r() * 0.12})`; x.lineWidth = 0.6 + r(); const px = r() * S, py = r() * S, a = r() * Math.PI; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * (4 + r() * 18), py + Math.sin(a) * (4 + r() * 18)); x.stroke(); }
    const sg = x.createLinearGradient(0, 0, 0, S); sg.addColorStop(0, 'rgba(20,16,12,0.45)'); sg.addColorStop(0.35, 'rgba(20,16,12,0.08)'); sg.addColorStop(1, 'rgba(20,16,12,0)'); x.fillStyle = sg; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 14; i++) { const px = r() * S, py = r() * S * 0.5, rad = 10 + r() * 30; const g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, 'rgba(25,20,15,0.3)'); g.addColorStop(1, 'rgba(25,20,15,0)'); x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2); }
    const rc = canvas(S, S), rx = rc.getContext('2d'); rx.fillStyle = '#404040'; rx.fillRect(0, 0, S, S);
    for (let i = 0; i < 30; i++) { const v = 120 + r() * 100; rx.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`; rx.beginPath(); rx.arc(r() * S, r() * S, 6 + r() * 20, 0, Math.PI * 2); rx.fill(); }
    // relief for the normal map: scratches gouged into the finish and a few shallow dents from knocks
    const r2 = rng(193), hc = canvas(S, S), hx = hc.getContext('2d'); hx.fillStyle = '#808080'; hx.fillRect(0, 0, S, S);
    for (let i = 0; i < 120; i++) { hx.strokeStyle = `rgba(40,40,40,${0.3 + r2() * 0.4})`; hx.lineWidth = 0.6 + r2() * 0.9; const px = r2() * S, py = r2() * S, a = r2() * Math.PI, l = 6 + r2() * 28; hx.beginPath(); hx.moveTo(px, py); hx.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); hx.stroke(); }
    for (let i = 0; i < 10; i++) { const px = r2() * S, py = r2() * S, rad = 8 + r2() * 18; const g = hx.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, 'rgba(70,70,70,0.6)'); g.addColorStop(1, 'rgba(128,128,128,0)'); hx.fillStyle = g; hx.fillRect(px - rad, py - rad, rad * 2, rad * 2); }
    return { map: toTex(c), roughnessMap: toTex(rc, [1, 1], false), normalMap: toTex(heightToNormal(hc, 2.5), [1, 1], false) };
  });
}

// Carbon-wrapped air cylinder: woven fibre under a clear coat, a printed label band, and scuffs.
export function airCylinder() {
  return make('aircyl', () => {
    const w = 256, h = 512, r = rng(201), c = canvas(w, h), x = c.getContext('2d');
    x.fillStyle = '#2b2e31'; x.fillRect(0, 0, w, h);
    for (let yy = 0; yy < h; yy += 8) for (let xx = 0; xx < w; xx += 8) { const on = ((xx + yy) / 8) % 2; x.fillStyle = on ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)'; x.fillRect(xx, yy, 8, 8); }
    // label band
    x.fillStyle = '#d8d4c8'; x.fillRect(0, h * 0.42, w, h * 0.16);
    x.fillStyle = '#b02020'; x.fillRect(0, h * 0.42, w, 6); x.fillRect(0, h * 0.58 - 6, w, 6);
    x.fillStyle = '#202020'; x.font = 'bold 20px Arial'; x.fillText('COMPRESSED AIR', 30, h * 0.48); x.font = '14px Arial'; x.fillText('4500 PSI   45 MIN', 40, h * 0.53);
    x.fillStyle = '#f0e8d0'; x.fillRect(w * 0.7, h * 0.12, 36, 18);
    for (let i = 0; i < 120; i++) { x.strokeStyle = `rgba(200,200,190,${0.05 + r() * 0.12})`; x.lineWidth = 0.7; const px = r() * w, py = r() * h; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 20, py + (r() - 0.5) * 10); x.stroke(); }
    const sg = x.createLinearGradient(0, 0, 0, h); sg.addColorStop(0, 'rgba(20,16,12,0)'); sg.addColorStop(1, 'rgba(20,16,12,0.3)'); x.fillStyle = sg; x.fillRect(0, 0, w, h);
    const hc = canvas(w, h), hx = hc.getContext('2d'); hx.fillStyle = '#808080'; hx.fillRect(0, 0, w, h);
    for (let yy = 0; yy < h; yy += 8) for (let xx = 0; xx < w; xx += 8) { hx.fillStyle = ((xx + yy) / 8) % 2 ? '#a0a0a0' : '#606060'; hx.fillRect(xx, yy, 8, 8); }
    hx.fillStyle = '#808080'; hx.fillRect(0, h * 0.42, w, h * 0.16);
    return { map: toTex(c), normalMap: toTex(heightToNormal(hc, 0.7), [1, 1], false) };
  });
}

// The captain's command sheet: a crew roster with times, and a grease-pencil sketch of a house with arrows.
export function commandBoard() {
  return make('cmdboard', () => {
    const w = 128, h = 166, c = canvas(w, h), x = c.getContext('2d'), r = rng(211);
    x.fillStyle = '#f2eee2'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#2a2a2a'; x.font = 'bold 11px Arial'; x.fillText('COMMAND', 8, 14);
    x.strokeStyle = 'rgba(40,60,120,0.35)'; x.lineWidth = 1;
    for (let y = 22; y < 74; y += 10) { x.beginPath(); x.moveTo(6, y); x.lineTo(w - 6, y); x.stroke(); }
    x.font = '8px Arial'; x.fillStyle = '#1a2a6a';
    ['E3  HALE', 'E3  PROBIE', 'E3  ENGINEER', 'MED 1'].forEach((t, i) => { x.fillText(t, 8, 30 + i * 10); x.fillText(String(2 + i) + ':' + String(10 + (r() * 49 | 0)), w - 36, 30 + i * 10); });
    x.strokeStyle = '#c0281e'; x.lineWidth = 2;
    x.strokeRect(22, 92, 70, 46); x.beginPath(); x.moveTo(22, 92); x.lineTo(57, 78); x.lineTo(92, 92); x.stroke();
    x.beginPath(); x.moveTo(57, 152); x.lineTo(57, 140); x.stroke(); x.beginPath(); x.moveTo(52, 145); x.lineTo(57, 140); x.lineTo(62, 145); x.stroke();
    x.fillStyle = '#c0281e'; x.font = 'bold 10px Arial'; x.fillText('X', 74, 108);
    noiseFill(x, w, h, r, 128, 30, 0.04, 1);
    const t = toTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  });
}

// Hair: fine strands running one way.
export function hair(color = '#2b1d14') {
  return make('hair' + color, () => {
    const S = 128, r = rng(111), c = canvas(S, S), x = c.getContext('2d');
    x.fillStyle = color; x.fillRect(0, 0, S, S);
    const hc = canvas(S, S), hx = hc.getContext('2d'); hx.fillStyle = '#808080'; hx.fillRect(0, 0, S, S);
    for (let i = 0; i < 900; i++) {
      const px = r() * S, py = r() * S, len = 10 + r() * 30, a = r();
      x.strokeStyle = a < 0.5 ? `rgba(255,255,255,${0.04 + r() * 0.06})` : `rgba(0,0,0,${0.08 + r() * 0.1})`; x.lineWidth = 1;
      x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + (r() - 0.5) * 4, py + len / 2, px + (r() - 0.5) * 6, py + len); x.stroke();
      hx.strokeStyle = a < 0.5 ? '#b0b0b0' : '#404040'; hx.beginPath(); hx.moveTo(px, py); hx.lineTo(px + (r() - 0.5) * 6, py + len); hx.stroke();
    }
    return { map: toTex(c, [3, 2]), normalMap: toTex(heightToNormal(hc, 1.5), [3, 2], false) };
  });
}
