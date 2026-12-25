// The five missions of the first build: three academy drills and two calls.
import * as THREE from 'three';
import * as MD from './models.js';
import * as TX from './textures.js';
import { SURF } from './world.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// A neighbour's dog on a leash beside its owner: the leash sags between the owner's hand and the collar.
function addDog(G, owner, dx, dz, coat, opt) {
  const W = G.W, d = MD.makeDog(coat, opt), o = owner.group.position, ry = owner.group.rotation.y;
  W.add(d.group, o.x + dx, 0, o.z + dz, ry + 0.4); d.group.userData.dynamic = true;
  W.collider(o.x + dx - 0.3, o.x + dx + 0.3, o.z + dz - 0.3, o.z + dz + 0.3, 'npc');
  const N = 14, lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  const leash = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: '#1a2a5a' })); leash.frustumCulled = false; leash.userData.dynamic = true; W.root.add(leash);
  // the owner holds the leash by its handle: a padded loop of webbing round the hand with a stitched join where the lead runs off
  { const lm = MD.mat('#1a2a5a', 0.7), hl = new THREE.Group(); hl.position.set(0, -0.06, 0.01); owner.parts.L.wr.add(hl);
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 18), lm); loop.scale.set(0.8, 1.2, 1); loop.position.y = 0.02; hl.add(loop);
    const join = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.02, 3, 6), MD.mat('#2a3a6a', 0.6)); join.position.y = -0.035; hl.add(join);
    const clasp = new THREE.Mesh(new THREE.TorusGeometry(0.008, 0.0025, 5, 10), MD.mat('#c8c8c8', 0.3, 0.9)); clasp.position.y = -0.055; hl.add(clasp); }
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  W.on(() => {
    d.update(G.time || 0);
    owner.parts.L.wr.getWorldPosition(a); a.y -= 0.06; d.collarPt.getWorldPosition(b);
    W.root.worldToLocal(a); W.root.worldToLocal(b);
    const pa = lg.attributes.position, sag = 0.08 + Math.max(0, 1.4 - a.distanceTo(b)) * 0.25;
    for (let i = 0; i < N; i++) { const t = i / (N - 1); pa.setXYZ(i, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * sag, a.z + (b.z - a.z) * t); }
    pa.needsUpdate = true;
  });
  return d;
}

// ------------------------------------------------------------ shared builders
function roofGable(G, x1, x2, z1, z2, wallH, rise, overhang = 0.5) {
  const W = G.W;
  const zc = (z1 + z2) / 2, half = (z2 - z1) / 2 + overhang;
  const slope = Math.hypot(half, rise), ang = Math.atan2(rise, half);
  const roofM = SURF.roof();
  roofM.map = roofM.map.clone(); roofM.map.repeat.set((x2 - x1 + 2 * overhang) / 2, slope / 2); roofM.map.needsUpdate = true;
  for (const k of ['normalMap', 'roughnessMap', 'aoMap']) if (roofM[k]) { roofM[k] = roofM[k].clone(); roofM[k].repeat.copy(roofM.map.repeat); roofM[k].needsUpdate = true; }
  for (const s of [-1, 1]) {
    const slab = MD.rbox(x2 - x1 + 2 * overhang, 0.14, slope, 0.04, roofM);
    slab.position.set((x1 + x2) / 2, wallH + rise / 2 + 0.05, zc + s * (half / 2));
    slab.rotation.x = s * ang;
    W.root.add(slab);
    const fascia = MD.rbox(x2 - x1 + 2 * overhang, 0.2, 0.05, 0.02, MD.mat('#f0ede6', 0.5));
    fascia.position.set((x1 + x2) / 2, wallH - 0.02, zc + s * half); W.root.add(fascia);
  }
  const shape = new THREE.Shape();
  shape.moveTo(-(z2 - z1) / 2, 0); shape.lineTo((z2 - z1) / 2, 0); shape.lineTo(0, rise); shape.lineTo(-(z2 - z1) / 2, 0);
  const gm = SURF.siding('#c0c8c4');
  for (const x of [x1, x2]) {
    const g = new THREE.Mesh(new THREE.ShapeGeometry(shape), gm);
    const uv = g.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2, uv.getY(i) / 2);
    g.material.side = THREE.DoubleSide;
    g.position.set(x, wallH, zc); g.rotation.y = Math.PI / 2; W.root.add(g);
  }
}

// Roof trim for a gable roof running along x: ridge cap, soffits, gutters with downspouts, rake boards.
// parent can be the world root (world coordinates) or a house group (local coordinates).
function roofTrim(parent, x1, x2, zc, halfD, wallH, rise, overhang, o = {}) {
  const white = MD.mat(o.trim || '#f0ede6', 0.5);
  const len = x2 - x1 + 2 * overhang, xc = (x1 + x2) / 2, half = halfD + overhang;
  const ridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, len - 0.1, 4, 10), MD.mat('#2c2b2a', 0.85));
  ridge.rotation.z = Math.PI / 2; ridge.scale.set(1, 1, 0.75); ridge.position.set(xc, wallH + rise + 0.12, zc); parent.add(ridge);
  const gutterM = MD.mat(o.gutter || '#ece9e2', 0.4, 0.3);
  for (const s of [-1, 1]) {
    const soffit = MD.rbox(len, 0.03, overhang, 0.01, white); soffit.position.set(xc, wallH - 0.08, zc + s * (halfD + overhang / 2)); parent.add(soffit);
    const g = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, len, 12, 1, true, 0, Math.PI), gutterM);
    g.material = gutterM.clone(); g.material.side = THREE.DoubleSide;
    g.rotation.set(Math.PI, 0, Math.PI / 2);
    g.position.set(xc, wallH - 0.02, zc + s * (half + 0.05)); parent.add(g);
    const lip = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, len, 3, 6), gutterM); lip.rotation.z = Math.PI / 2; lip.position.set(xc, wallH + 0.04, zc + s * (half + 0.12)); parent.add(lip);
    for (const ex of [x1 - overhang + 0.15, x2 + overhang - 0.15]) {
      const dsM = MD.mat(o.gutter || '#ece9e2', 0.4, 0.3);
      const down = MD.rbox(0.07, wallH - 0.1, 0.05, 0.02, dsM); down.position.set(ex, (wallH - 0.1) / 2, zc + s * (halfD + 0.05)); parent.add(down);
      const elbow = MD.rbox(0.07, 0.05, half - halfD + 0.12, 0.02, dsM); elbow.position.set(ex, wallH - 0.08, zc + s * (halfD + (half - halfD) / 2 + 0.05)); parent.add(elbow);
      const shoe = MD.rbox(0.07, 0.05, 0.3, 0.02, dsM); shoe.position.set(ex, 0.06, zc + s * (halfD + 0.2)); parent.add(shoe);
      const splash = MD.rbox(0.25, 0.04, 0.5, 0.02, MD.mat('#9a968c', 0.9)); splash.position.set(ex, 0.02, zc + s * (halfD + 0.45)); parent.add(splash);
    }
  }
  // rake boards along both gable edges
  const slope = Math.hypot(half, rise), ang = Math.atan2(rise, half);
  for (const ex of [x1 - overhang + 0.02, x2 + overhang - 0.02]) for (const s of [-1, 1]) {
    const rake = MD.rbox(0.05, 0.2, slope, 0.015, white); rake.position.set(ex, wallH + rise / 2 - 0.02, zc + s * half / 2); rake.rotation.x = s * ang; parent.add(rake);
  }
  // corner boards
  if (o.corners) for (const [cx, cz] of o.corners) { const cb = MD.rbox(0.12, wallH, 0.12, 0.02, white); cb.position.set(cx, wallH / 2, cz); parent.add(cb); }
  if (o.chimney) { const ch = MD.makeChimney(rise + 0.75); ch.position.set(o.chimney[0], wallH + 0.05, o.chimney[1]); parent.add(ch); }
  if (o.vents) for (const vx of o.vents) { const v = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.25, 12), MD.mat('#2a2b2c', 0.6, 0.4)); v.position.set(vx, wallH + rise * 0.55, zc - half * 0.4); parent.add(v); const vc = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.06, 12), MD.mat('#2a2b2c', 0.6, 0.4)); vc.position.set(vx, wallH + rise * 0.55 + 0.15, zc - half * 0.4); parent.add(vc); }
}

// Re-map a box's UVs by its real size, so brick and siding stay true-scale on any wall (tile = metres per texture).
function boxUV(geo, tile = 1.6) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    if (ax >= ay && ax >= az) uv.setXY(i, z / tile, y / tile); else if (az >= ay) uv.setXY(i, x / tile, y / tile); else uv.setXY(i, x / tile, z / tile);
  }
  uv.needsUpdate = true; return geo;
}

// Background house: shell, roof, windows. No inside.
function bgHouse(G, x, z, ry, o = {}) {
  const grp = new THREE.Group();
  const w = o.w || 9, d = o.d || 8, h = o.h || 2.8;
  const wallM = o.brick ? SURF.brick() : SURF.siding(o.color || '#c9d2cf');
  const body = MD.rbox(w, h, d, 0.04, wallM);
  body.material = wallM; body.position.y = h / 2; boxUV(body.geometry); grp.add(body);
  // concrete foundation strip and splash grime along the base of the wall
  const fnd = MD.rbox(w + 0.06, 0.3, d + 0.06, 0.02, SURF.concrete(135, 91)); fnd.position.y = 0.12; grp.add(fnd);
  const grimeT = (() => { const cv = document.createElement('canvas'); cv.width = 4; cv.height = 64; const cx = cv.getContext('2d'); const gg = cx.createLinearGradient(0, 0, 0, 64); gg.addColorStop(0, 'rgba(30,26,20,0)'); gg.addColorStop(1, 'rgba(30,26,20,0.55)'); cx.fillStyle = gg; cx.fillRect(0, 0, 4, 64); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const grimeM = new THREE.MeshBasicMaterial({ map: grimeT, transparent: true, depthWrite: false });
  for (const [gx, gz, gw, gr] of [[0, d / 2 + 0.006, w, 0], [0, -d / 2 - 0.006, w, Math.PI], [w / 2 + 0.006, 0, d, Math.PI / 2], [-w / 2 - 0.006, 0, d, -Math.PI / 2]]) {
    const gp = new THREE.Mesh(new THREE.PlaneGeometry(gw, 0.5), grimeM); gp.position.set(gx, 0.5, gz); gp.rotation.y = gr; grp.add(gp);
  }
  const roofM = SURF.roof();
  const rise = 1.6, half = d / 2 + 0.5, slope = Math.hypot(half, rise), ang = Math.atan2(rise, half);
  for (const s of [-1, 1]) { const sl = MD.rbox(w + 1, 0.12, slope, 0.04, roofM); boxUV(sl.geometry, 2); sl.position.set(0, h + rise / 2, s * half / 2); sl.rotation.x = s * ang; grp.add(sl); }
  // ridge cap shingles along the peak
  { const rc = MD.rbox(w + 1.02, 0.08, 0.32, 0.03, roofM); boxUV(rc.geometry, 2); rc.position.set(0, h + rise + 0.03, 0); grp.add(rc); }
  const shape = new THREE.Shape(); shape.moveTo(-d / 2, 0); shape.lineTo(d / 2, 0); shape.lineTo(0, rise);
  for (const sx of [-1, 1]) { const gm = new THREE.Mesh(new THREE.ShapeGeometry(shape), wallM); gm.material = wallM.clone(); gm.material.side = THREE.DoubleSide; { const u = gm.geometry.attributes.uv, pp = gm.geometry.attributes.position; for (let k = 0; k < u.count; k++) u.setXY(k, pp.getX(k) / 1.6, pp.getY(k) / 1.6); } gm.position.set(sx * w / 2, h, 0); gm.rotation.y = Math.PI / 2; grp.add(gm); }
  const lit = MD.mat('#ffd9a0', 0.3, 0, { emissive: '#ffc27a', emissiveIntensity: o.night ? 1.1 : 0.05 });
  const dark = MD.mat('#1d2830', 0.1, 0.2);
  const n = Math.max(2, Math.floor(w / 3));
  for (let i = 0; i < n; i++) {
    const wx = -w / 2 + (i + 0.5) * (w / n);
    if (i === Math.floor(n / 2)) {
      const door = MD.makeDoor({ exterior: true, color: o.door || '#3b4a5a' }); door.group.position.set(wx, 0, d / 2); grp.add(door.group);
      continue;
    }
    const wr2 = TX.rng(i * 13 + Math.round(x * 3) + Math.round(z));
    const win = MD.makeWindow(1.0, 1.2, { blinds: wr2() < 0.5 ? (0.2 + wr2() * 0.7) : 0, curtains: wr2() < 0.5 }); win.position.set(wx, 1.5, d / 2 + 0.02);
    win.userData.glass.material = (o.night && TX.rng(i * 7 + x)() > 0.4) ? lit : dark;
    grp.add(win);
    if (!o.brick) for (const sx of [-1, 1]) { const sh = MD.makeShutter(1.3, 0.38, o.shutter || ['#2c3a33', '#28323e', '#3a2a24'][Math.abs(Math.round(x)) % 3]); sh.position.set(wx + sx * 0.74, 1.5, d / 2 + 0.03); grp.add(sh); }
  }
  roofTrim(grp, -w / 2, w / 2, 0, d / 2, h, rise, 0.5, { corners: [[-w / 2, d / 2], [w / 2, d / 2], [-w / 2, -d / 2], [w / 2, -d / 2]], chimney: Math.abs(Math.round(x)) % 2 ? [w / 2 - 1.2, -0.8] : null, vents: [-w / 4] });
  const stoop = MD.rbox(1.8, 0.16, 1.1, 0.04, SURF.concrete(150, 84)); stoop.position.set(-w / 2 + (Math.floor(n / 2) + 0.5) * (w / n), 0.08, d / 2 + 0.55); grp.add(stoop);
  // doormat and a house number plaque beside the door
  { const dx = -w / 2 + (Math.floor(n / 2) + 0.5) * (w / n);
    const matM = MD.mat('#5a4632', 1); const dm = MD.rbox(0.8, 0.02, 0.5, 0.01, matM); dm.position.set(dx, 0.17, d / 2 + 0.4); grp.add(dm);
    const plq = MD.rbox(0.28, 0.12, 0.02, 0.008, MD.mat('#1d1d1d', 0.5)); plq.position.set(dx - 0.78, 1.75, d / 2 + 0.01); grp.add(plq);
    const num = String(100 + (Math.abs(Math.round(x * 7 + z * 3)) % 800));
    const nt = TX.label([num], { w: 128, h: 48, fg: '#d8c48a', bg: '#1d1d1d', size: 30 });
    if (nt && nt.isTexture) { const np = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.1), new THREE.MeshStandardMaterial({ map: nt, roughness: 0.4, metalness: 0.4 })); np.position.set(dx - 0.78, 1.75, d / 2 + 0.022); grp.add(np); } }
  const lampC = MD.mat('#ffe2b0', 0.3, 0, { emissive: '#ffcf8a', emissiveIntensity: o.night ? 1.5 : 0.05 });
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.2, 10), lampC); lamp.position.set(-w / 2 + (Math.floor(n / 2) + 0.5) * (w / n) + 0.65, 2.1, d / 2 + 0.08); grp.add(lamp);
  grp.position.set(x, 0, z); grp.rotation.y = ry; G.W.root.add(grp);
  grp.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
  G.W.solid(body);
  return grp;
}

function road(G, x1, x2, z1, z2) {
  const W = G.W;
  W.floor(x1, z1, x2, z2, SURF.asphalt(), 0.0, 6);
  const lineM = MD.mat('#d8c24a', 0.6, 0, { emissive: '#2a2408', emissiveIntensity: 0.3 });
  for (let x = x1; x < x2; x += 6) { const l = MD.rbox(3, 0.01, 0.12, 0.004, lineM, 1); l.position.set(x + 1.5, 0.006, (z1 + z2) / 2); l.receiveShadow = true; W.root.add(l); }
  const curbM = SURF.concrete(165, 8);
  for (const z of [z1, z2]) { const c = MD.rbox(x2 - x1, 0.16, 0.3, 0.05, curbM); c.position.set((x1 + x2) / 2, 0.06, z); W.root.add(c); }
}

function sidewalk(G, x1, x2, z1, z2) {
  const m = SURF.concrete(172, 13);
  const s = MD.rbox(x2 - x1, 0.12, z2 - z1, 0.03, m); s.position.set((x1 + x2) / 2, 0.06, (z1 + z2) / 2);
  s.material = m.clone(); s.material.map = m.map.clone(); s.material.map.repeat.set((x2 - x1) / 1.6, (z2 - z1) / 1.6); s.material.map.needsUpdate = true;
  for (const k of ['normalMap', 'roughnessMap', 'aoMap']) if (s.material[k]) { s.material[k] = s.material[k].clone(); s.material[k].repeat.copy(s.material.map.repeat); s.material[k].needsUpdate = true; }
  G.W.root.add(s);
  (G.W.walks || (G.W.walks = [])).push([x1, x2, z1, z2, 0.12]);
}

function skyNight(G) {
  G.env({ sky: 'night' });
  // a moon low over the rooftops
  const moon = new THREE.Mesh(new THREE.CircleGeometry(4, 32), new THREE.MeshBasicMaterial({ color: '#f2ecd8', fog: false }));
  moon.position.set(-120, 70, -160); moon.lookAt(0, 0, 0); G.W.root.add(moon);
  const mg = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow(), color: '#cfd8e8', transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  mg.scale.set(30, 30, 1); mg.position.copy(moon.position); G.W.root.add(mg);
}

// Utility poles down one side of the street with sagging wires between them.
function powerLines(G, z, x1, x2, step = 26) {
  const xs = [];
  for (let x = x1, i = 0; x <= x2; x += step, i++) {
    const p = MD.makeUtilityPole(i % 2 === 1); G.W.add(p, x, 0, z, Math.PI / 2); G.W.collider(x - 0.2, x + 0.2, z - 0.2, z + 0.2, 'prop'); xs.push(x);
  }
  const wireM = MD.mat('#141414', 0.6, 0.2);
  for (let i = 0; i < xs.length - 1; i++) for (const [dz, y, sag] of [[-0.9, 8.27, 0.9], [-0.3, 8.27, 0.9], [0.3, 8.27, 0.9], [0.9, 8.27, 0.9], [0, 6.3, 0.6]]) {
    const pts = [];
    for (let k = 0; k <= 16; k++) { const t = k / 16; pts.push(new THREE.Vector3(xs[i] + (xs[i + 1] - xs[i]) * t, y - (1 - (2 * t - 1) ** 2) * sag, z - dz)); }
    G.W.root.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.012, 4), wireM));
  }
}

// Street furniture on the road: manholes, storm drains at the curbs, a damp sheen in patches.
function streetDetail(G, x1, x2, z1, z2) {
  const zc = (z1 + z2) / 2;
  for (let x = x1 + 8; x < x2; x += 23) { const m = MD.makeManhole(); m.position.set(x, 0.012, zc + 1.6); G.W.root.add(m); }
  for (let x = x1 + 4; x < x2; x += 19) for (const z of [z1 + 0.35, z2 - 0.35]) { const d = MD.makeStormDrain(); d.position.set(x, 0.012, z); G.W.root.add(d); }
  const wet = new THREE.MeshPhysicalMaterial({ color: '#0b0c0e', roughness: 0.08, metalness: 0.2, clearcoat: 1, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const r = TX.rng(77);
  for (let i = 0; i < 9; i++) { const p = new THREE.Mesh(new THREE.CircleGeometry(0.8 + r() * 1.4, 20), wet); p.rotation.x = -Math.PI / 2; p.scale.set(1 + r(), 1, 1); p.position.set(x1 + r() * (x2 - x1), 0.008, z1 + 0.6 + r() * (z2 - z1 - 1.2)); G.W.root.add(p); }
}

function streetLights(G, list) {
  for (const [x, z, ry] of list) {
    const sl = MD.makeStreetLight(); G.W.add(sl, x, 0, z, ry);
    G.W.collider(x - 0.15, x + 0.15, z - 0.15, z + 0.15, 'prop');
  }
  G.lamp(list.slice(0, 2).map(([x, z, ry]) => V(x + Math.sin(ry) * 1.7, 6.2, z + Math.cos(ry) * 1.7)));
}

// ------------------------------------------------------------ level 1: turnout
const L1 = {
  id: 'academy-gear', chapter: 'Fire Academy', name: 'Academy Basics',
  sub: 'Week 1. Learn the controls and your gear, one step at a time. No clock.',
  brief: [
    'Instructor Reyes walks you through every control: moving, looking, staying low, your gear, the axe, the hose and calling a mayday.',
    'Each step tells you which button to use on the device you are playing with. Take your time.',
    'Already know the basics? Skip the academy and go straight to your first call.',
  ],
  par: [9999, 9999],
  build(G) {
    const W = G.W;
    G.env({ sky: 'day', indoor: true, sun: 1.6, ambient: 0.75 });
    W.floor(-12, -9, 12, 9, SURF.concrete(140, 21), 0, 3);
    W.ceiling(-12, -9, 12, 9, 6.2, MD.mat('#9ea3a8', 0.9));
    const brick = SURF.brick();
    W.wall(-12, -9, 12, -9, { h: 6.2, t: 0.3, inner: brick, trim: false });
    W.wall(-12, 9, 12, 9, { h: 6.2, t: 0.3, inner: brick, trim: false, openings: [{ at: 4, w: 1, h: 2.1 }] });
    W.wall(-12, -9, -12, 9, { h: 6.2, t: 0.3, inner: brick, trim: false });
    W.wall(12, -9, 12, 9, { h: 6.2, t: 0.3, inner: brick, trim: false, openings: [{ at: 4.5, w: 4.2, h: 4.4 }, { at: 13.5, w: 4.2, h: 4.4 }] });
    for (const z of [-4.5, 4.5]) {
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.4), new THREE.MeshBasicMaterial({ color: '#dfe8ee' }));
      glow.position.set(12.4, 2.2, z); glow.rotation.y = -Math.PI / 2; W.root.add(glow);
      const rl = MD.rbox(0.2, 0.5, 4.4, 0.08, MD.mat('#8a8f96', 0.4, 0.8)); rl.position.set(11.9, 4.65, z); W.root.add(rl);
    }
    W.collider(12, 12.6, -9, 9, 'wall');
    const yellow = MD.mat('#e0b414', 0.6);
    for (const z of [-4.5, 4.5]) { const line = MD.rbox(18, 0.01, 0.12, 0.004, yellow, 1); line.position.set(1, 0.006, z - 2.4); W.root.add(line); }
    const eng = MD.makeEngine(); W.add(eng, 1.5, 0, -4.5, 0); G.engine = eng;
    W.collider(-3.7, 6.8, -5.8, -3.2, 'truck');
    for (let i = 0; i < 6; i++) {
      const z = -2 + i * 1.5;
      const loc = new THREE.Group();
      // open steel gear locker: back, side posts, top shelf; the gear hangs inside
      const steel = MD.mat('#6e7780', 0.45, 0.65);
      const back = MD.rbox(0.04, 2.4, 1.4, 0.01, steel); back.position.set(-0.22, 1.2, 0); loc.add(back);
      for (const sz of [-0.7, 0.7]) { const post = MD.rbox(0.62, 2.4, 0.04, 0.01, steel); post.position.set(0.0, 1.2, sz); loc.add(post); }
      const shelf = MD.rbox(0.62, 0.04, 1.4, 0.01, steel); shelf.position.set(0.0, 1.88, 0); loc.add(shelf);
      const topS = MD.rbox(0.62, 0.04, 1.4, 0.01, steel); topS.position.set(0.0, 2.4, 0); loc.add(topS);
      const gear = MD.makeGearSet(i % 3 ? '#151515' : '#d8b018', i); gear.position.set(-0.06, 0, 0); loc.add(gear);
      W.add(loc, -11.6, 0, z, 0);
    }
    W.collider(-12, -11.0, -3, 7, 'lockers');
    // tool board with an axe and halligan hanging on it
    const board = MD.rbox(0.08, 1.4, 1.6, 0.03, MD.mat('#5a4030', 0.6)); board.position.set(-11.75, 1.5, -5); W.root.add(board);
    const vmTools = MD.makeViewModel();
    const shownAxe = vmTools.axe; shownAxe.position.set(-11.6, 0.9, -5.4); shownAxe.rotation.set(0, Math.PI / 2, 0); W.root.add(shownAxe);
    const shownHal = vmTools.halligan; shownHal.position.set(-11.6, 0.95, -4.6); shownHal.rotation.set(0, Math.PI / 2, 0); W.root.add(shownHal);
    W.collider(-12, -11.4, -6, -4, 'prop');
    // walk-to marker ring
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.05, 10, 40), new THREE.MeshBasicMaterial({ color: '#ffb14a', transparent: true, opacity: 0.85 }));
    ring.rotation.x = Math.PI / 2; ring.position.set(-3.5, 0.05, 3.2); W.root.add(ring);
    // burn barrels by the bay door
    const barrel = (x, z) => {
      const g = new THREE.Group();
      const d = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.29, 0.9, 24, 1, true), MD.mat('#6a4a36', 0.8, 0.5, { side: THREE.DoubleSide })); d.position.y = 0.45; d.castShadow = true; g.add(d);
      for (const y of [0.05, 0.3, 0.6, 0.88]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.302, 0.012, 6, 24), MD.mat('#4a3426', 0.7, 0.5)); r.rotation.x = Math.PI / 2; r.position.y = y; g.add(r); }
      const ash = new THREE.Mesh(new THREE.CircleGeometry(0.29, 20), MD.mat('#1a1410', 1)); ash.rotation.x = -Math.PI / 2; ash.position.y = 0.7; g.add(ash);
      W.add(g, x, 0, z); W.collider(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 'prop');
    };
    barrel(8.6, 1.2); barrel(8.6, 4.2);
    // station bay details: raised overhead doors, exhaust hose to the engine, lights, drain, sign, extinguisher, hose rack
    for (const z of [-4.5, 4.5]) { const bd = MD.makeBayDoor(4.2, 4.4, 0.85); bd.position.set(11.95, 0, z); bd.rotation.y = Math.PI / 2; W.root.add(bd); }
    { const ex = MD.makeExhaustHose(4.6); ex.position.set(-4.0, 6.1, -4.0); W.root.add(ex); const railX = MD.rbox(9, 0.08, 0.1, 0.02, MD.mat('#7a7e83', 0.4, 0.8)); railX.position.set(0.5, 6.12, -4.0); W.root.add(railX); }
    for (const [lx, lz] of [[-6, -4.5], [1, -4.5], [8, -4.5], [-6, 4.5], [1, 4.5], [8, 4.5]]) {
      const fix = MD.rbox(2.4, 0.08, 0.3, 0.03, MD.mat('#c8ccd0', 0.4, 0.5)); fix.position.set(lx, 6.08, lz); W.root.add(fix);
      const tube = MD.rbox(2.3, 0.03, 0.22, 0.01, MD.mat('#ffffff', 0.2, 0, { emissive: '#f4f8ff', emissiveIntensity: 1.4 })); tube.position.set(lx, 6.03, lz); W.root.add(tube);
    }
    { const drain = MD.makeStormDrain(); drain.scale.set(16, 1, 0.5); drain.position.set(1, 0.012, 0); W.root.add(drain); }
    { const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.8), new THREE.MeshStandardMaterial({ map: TX.label(['HARLAN FIRE ACADEMY'], { bg: '#7a0d12', fg: '#f3d36b', border: '#f3d36b', w: 1024, h: 196 }), roughness: 0.5 })); sign.position.set(0, 4.8, 8.83); sign.rotation.y = Math.PI; W.root.add(sign); }
    { const ext = MD.makeExtinguisher(); ext.position.set(-11.83, 1.0, -7.5); ext.rotation.y = Math.PI / 2; W.root.add(ext); const ext2 = MD.makeExtinguisher(); ext2.position.set(6, 1.0, 8.83); ext2.rotation.y = Math.PI; W.root.add(ext2); }
    { // rolled hose stacked on a wall rack
      const hj = TX.hoseJacket(); const rackM = MD.mat('#5a5e64', 0.5, 0.6);
      for (let k = 0; k < 2; k++) { const bar = MD.rbox(2.2, 0.05, 0.05, 0.01, rackM); bar.position.set(-6 + 0, 1.0 + k * 0.6, -8.7); W.root.add(bar); }
      for (let k = 0; k < 5; k++) { const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.09, 24), MD.mat(k % 2 ? '#e6c21f' : '#c7261d', 0.85, 0, { map: hj.map })); roll.rotation.x = Math.PI / 2; roll.position.set(-6.85 + k * 0.42, 1.31 + (k % 2) * 0.6, -8.62); roll.castShadow = true; W.root.add(roll); const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 12), MD.mat('#b8862e', 0.3, 1)); hub.rotation.x = Math.PI / 2; hub.position.copy(roll.position); W.root.add(hub); }
    }
    const bayRoom = { ceiling: 6.0 };
    const b1 = G.fx.add({ pos: V(8.6, 0.8, 1.2), radius: 0.35, height: 1.1, intensity: 0, out: true, toughness: 0.8, regrow: 0.02, room: bayRoom, noScorch: true });
    const b2 = G.fx.add({ pos: V(8.6, 0.8, 4.2), radius: 0.35, height: 1.1, intensity: 0, out: true, toughness: 0.8, regrow: 0.02, room: bayRoom, noScorch: true });
    const reyes = G.npc({ name: 'Reyes', outfit: 'instructor', skin: '#8d5a3b', hair: '#111', female: true, height: 1.7 }, 9.5, 7.2, -Math.PI / 2 - 0.4, 'arms_folded');
    // one recruit knocking out push-ups by the bay door
    G.npc({ outfit: 'recruit', skin: '#b07a58', hair: '#1a120c', height: 1.78 }, 4.6, 5.4, -2.4, 'pushup');
    for (const [x, z, ry, sk, hr, f, ps] of [[6.2, 6.4, -2.4, '#c58c66', '#2a1a12', false, 'arms_folded'], [7.2, 6.0, -2.7, '#8d5a3b', '#111', true, 'stand'], [5.4, 7.2, -2.0, '#e2b896', '#a87a3a', false, 'stand']]) G.npc({ outfit: 'recruit', skin: sk, hair: hr, female: f, height: f ? 1.68 : 1.8 }, x, z, ry, ps);
    G.label(reyes, 'Instructor Reyes');
    G.lamp([V(-6, 5.8, 0), V(4, 5.8, 3)], '#fff4e0', 18);
    G.spawn(-8.5, 2.6, Math.PI / 2 + 0.6);
    G.P.masked = false; G.P.onAir = false; G.P.tools = []; G.level.practiceMayday = true;

    const c = k => G.ctl(k);
    let base = {};
    const mark = () => { base = Object.assign({}, G.T); };
    const steps = [
      { id: 'look', obj: 'Look around', say: () => `Look around the bay with ${c('look')}.`, check: () => G.T.look - base.look > 2.5 },
      { id: 'walk', obj: 'Walk to the orange ring', say: () => `Walk to the orange ring on the floor with ${c('move')}. ${c('runHint')}`, check: () => Math.hypot(G.P.pos.x + 3.5, G.P.pos.z - 3.2) < 0.8 },
      { id: 'low', obj: 'Get low, then stand up', say: () => `Heat and smoke rise. Crouch with ${c('crouch')}, then do it again to stand.`, check: () => G.T.crouch - base.crouch >= 2 && !G.P.crouch },
      { id: 'gear', obj: 'Put on your gear at the lockers', say: () => `Go to the lockers on the left wall and hold ${c('act')} to put on your gear and mask.`, enter: () => { ring.visible = false; } , check: () => G.P.masked },
      { id: 'air', obj: 'Check your air and heat gauges', say: () => `You're on air now. Top right: AIR is how much you have left, HEAT is the temperature at your face. At 1,500 psi an alarm rings, and that means get out. Walk on when you're ready.`, check: () => G.T.moved - base.moved > 3 },
      { id: 'axe', obj: 'Take the axe and halligan from the tool board', say: () => `The axe and halligan hang on the tool board past the lockers. Face it and press ${c('act')}.`, check: () => G.P.tools.includes('axe') },
      { id: 'swing', obj: 'Swing the axe twice', say: () => `Swing the axe with ${c('spray')}. Twice.`, check: () => G.T.swings - base.swings >= 2 },
      { id: 'hose', obj: 'Pull the hose line from the back of the engine', say: () => `Go to the back of the engine and press ${c('act')} to pull the hose line. You can only go as far as the line reaches.`, check: () => !!G.P.hose },
      { id: 'swap', obj: 'Switch tools and switch back', say: () => `Swap between the nozzle and the axe with ${c('tool')}. Try it twice.`, check: () => G.T.swaps - base.swaps >= 2 && G.P.tool === 'nozzle', fail: () => G.P.tool !== 'nozzle' },
      { id: 'straight', obj: 'Put out the left barrel with a straight stream', say: () => `A fire is going in the barrel by the bay door. Aim and hold ${c('spray')}. Straight stream reaches far.`, enter: () => { G.fx.ignite(b1, 1); if (G.P.pattern !== 'straight') { G.P.pattern = 'straight'; G.ui.tool(G.P.tool, 'straight'); } }, check: () => b1.out },
      { id: 'fog', obj: 'Switch to fog and put out the right barrel', say: () => `Switch the nozzle to fog with ${c('pattern')}. Fog is a wide cone that cools the air and protects you. Get close and put out the other barrel.`, enter: () => G.fx.ignite(b2, 1), check: () => b2.out && G.T.pattern - base.pattern >= 1 },
      { id: 'mayday', obj: 'Practice calling a mayday', say: () => `If you're lost, trapped or low on air, call a mayday with ${c('mayday')}. Practice it now. Green arrows will show you the way out along your hose.`, check: () => G.T.mayday - base.mayday >= 1 },
      { id: 'report', obj: 'Report to Instructor Reyes', say: () => 'Nice work. Walk over to Instructor Reyes by the bay door.', check: () => Math.hypot(G.P.pos.x - 9.5, G.P.pos.z - 7.2) < 2.9 },
    ];
    steps.forEach(s => G.obj(s.id, s.obj));
    let i = 0, said = '', sayT = 0;
    mark();
    G.radio('Reyes', 'Welcome to the academy, recruit. No clock today. Do each step and I\'ll walk you through it.');
    G.act({ pos: V(-10.9, 1.2, 2.5), r: 2.0, when: () => steps[i] && steps[i].id === 'gear', label: 'Put on your turnout gear and mask (hold)', hold: 1.4,
      on: () => { G.P.masked = true; G.P.onAir = true; G.P.air = 4500; G.audio.burst({ type: 'highpass', freq: 2500, gain: 0.3, decay: 0.6 }); G.audio.breath(0); G.radio('Reyes', 'Boots, pants, coat, hood, air pack, mask, helmet, gloves. In a real fire you do all that in under two minutes.'); } });
    G.act({ pos: V(-11.2, 1.2, -5), r: 2.0, when: () => steps[i] && steps[i].id === 'axe', label: 'Take the axe and halligan',
      on: () => { shownAxe.visible = false; shownHal.visible = false; G.P.tools = ['axe']; G.setTool('axe'); G.audio.axe(true); } });
    G.act({ pos: V(-4.2, 1.1, -4.5), r: 2.4, when: () => steps[i] && steps[i].id === 'hose', label: 'Pull the hose line', on: () => { G.pullLine(V(-4.0, 1.1, -4.5), 60); } });
    G.level.update = (dt, t) => {
      ring.material.opacity = 0.55 + Math.sin(t * 4) * 0.3;
      const st = steps[i]; if (!st) return;
      if (st.check()) {
        G.done(st.id); i++; mark();
        const nx = steps[i];
        if (nx) { if (nx.enter) nx.enter(); said = ''; }
        else { G.radio('Reyes', 'That\'s the basics. Tomorrow we stretch real lines on live fire. Good work, recruit.'); G.tip('Academy Basics complete.', 3); G.win(); }
        return;
      }
      sayT -= dt;
      const line = st.say();
      if (line !== said || sayT <= 0) { said = line; sayT = 6; G.tip(line, 7); }
    };
  },
  rate() { return 3; },
};

// ------------------------------------------------------------ level 2: hose line
const L2 = {
  id: 'academy-hose', chapter: 'Fire Academy', name: 'Hose Line',
  sub: 'Week 3. Stretch a line and knock down three training fires.',
  brief: [
    'Pull the attack line from the back of the engine and advance it to the burn props.',
    'Straight stream reaches far and hits deep. Fog makes a wide cone that cools and protects.',
    'Stay low near fire. Put each fire all the way out, or it will flare back up.',
  ],
  par: [140, 220],
  build(G) {
    const W = G.W;
    G.env({ sky: 'day', sun: 2.2, ambient: 0.8 });
    W.floor(-60, -60, 60, 60, SURF.grass(), -0.01, 3);
    for (const [a, b, c, d] of [[-60, 60, 26, 45], [-60, 60, -45, -22], [-50, -30, -22, 26], [34, 55, -22, 26]]) W.root.add(MD.makeGrassField(a, b, c, d, 700, [], a + c));
    W.floor(-30, -22, 34, 26, SURF.concrete(150, 33), 0, 4);
    const eng = MD.makeEngine(); W.add(eng, -14, 0, 0, 0); G.engine = eng;
    // a second training officer by the engine with the drill sheet on a clipboard
    G.npc({ name: 'Dawson', outfit: 'instructor', skin: '#e0b898', hair: '#8a7a6a', gray: 0.5, height: 1.8, board: true, stopwatch: false, beard: 'mustache' }, -11.2, 2.6, -2.6, 'stand');
    W.collider(-19.2, -8.7, -1.3, 1.3, 'truck');
    const pallets = MD.makePallets(7); W.add(pallets, 4, 0, -6, 0.3);
    const pan = MD.makeBurnPan(); W.add(pan, 4, 0, -6);
    const dump = MD.makeDumpster(); W.add(dump, 8, 0, 6, -0.4); W.solid(dump, 0.1);
    const car = MD.makeCar('#5b4a3a'); W.add(car, 18, 0, -2, 0.5); W.solid(car, 0.05);
    car.userData.paint.color.set('#3a2c22');
    for (let i = 0; i < 12; i++) { const c = MD.makeCone(); W.add(c, -4 + i * 2.6, 0, 12); }
    // training tower in the distance
    const tower = new THREE.Group();
    const conc = SURF.concrete(130, 44);
    const tb = MD.rbox(8, 14, 8, 0.15, conc); tb.position.y = 7; tower.add(tb);
    for (let f = 0; f < 4; f++) for (let k = -1; k <= 1; k++) {
      const w = MD.makeWindow(1.2, 1.4, { dark: true, frame: '#5a5d60' }); w.position.set(k * 2.4, 2 + f * 3.3, 4.02); tower.add(w);
    }
    const rail = MD.rbox(8.2, 0.08, 8.2, 0.04, MD.mat('#c0141c', 0.5)); rail.position.y = 15; tower.add(rail);
    // soot streaks above the burn-room windows, steel stairs up the side, balconies, standpipe
    const sootTex = TX.glow();
    for (let f = 0; f < 4; f++) for (let k = -1; k <= 1; k++) if ((f + k) % 2 === 0) {
      const st = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.6), new THREE.MeshStandardMaterial({ map: sootTex, color: '#14110e', roughness: 1, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      st.position.set(k * 2.4, 3.2 + f * 3.3, 4.04); tower.add(st);
    }
    const stM = MD.mat('#9a4a1c', 0.6, 0.5);
    for (let f = 0; f < 4; f++) {
      const y0 = f * 3.3, x0 = 4.4;
      for (const sz of [-0.55, 0.55]) { const strng = MD.rbox(0.06, 0.25, 4.4, 0.02, stM); strng.position.set(x0 + sz, y0 + 1.65, 0); strng.rotation.x = f % 2 ? 0.64 : -0.64; tower.add(strng); }
      for (let k = 0; k < 11; k++) { const t = k / 10; const step = MD.rbox(1.0, 0.03, 0.28, 0.01, stM); step.position.set(x0, y0 + t * 3.3, (f % 2 ? -1 : 1) * (1.75 - t * 3.5)); tower.add(step); }
      const land = MD.rbox(1.2, 0.06, 1.2, 0.02, stM); land.position.set(x0, y0 + 3.3, (f % 2 ? 1 : -1) * 2.3); tower.add(land);
      const rail = MD.rbox(0.04, 0.04, 4.6, 0.01, stM); rail.position.set(x0 + 0.6, y0 + 2.6, 0); rail.rotation.x = f % 2 ? 0.64 : -0.64; tower.add(rail);
    }
    for (let f = 1; f < 4; f++) {
      const bal = MD.rbox(3, 0.15, 1.2, 0.03, conc); bal.position.set(0, f * 3.3 + 0.1, 4.6); tower.add(bal);
      const br = MD.rbox(3, 0.05, 0.05, 0.01, MD.mat('#c0141c', 0.5)); br.position.set(0, f * 3.3 + 1.15, 5.18); tower.add(br);
      for (let k = 0; k < 7; k++) { const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 6), MD.mat('#c0141c', 0.5)); p2.position.set(-1.45 + k * 0.48, f * 3.3 + 0.67, 5.18); tower.add(p2); }
    }
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 14, 12), MD.mat('#c0141c', 0.4, 0.4)); pipe.position.set(-3.7, 7, 4.1); tower.add(pipe);
    for (let f = 0; f < 4; f++) { const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.12, 12), MD.mat('#b8862e', 0.3, 1)); sc.rotation.x = Math.PI / 2; sc.position.set(-3.7, 1.0 + f * 3.3, 4.22); tower.add(sc); }
    W.add(tower, 22, 0, 20, -0.3); W.solid(tb);
    const tree = MD.makeTree(3, 1.2); W.add(tree, -25, 0, 20);
    const tree2 = MD.makeTree(7, 1.1); W.add(tree2, 30, 0, -16);
    const reyes = G.npc({ name: 'Reyes', outfit: 'instructor', skin: '#8d5a3b', hair: '#111', female: true, height: 1.7 }, -7, 4.5, -2.2, 'arms_folded');
    for (const [x, z, ry, sk, hr, f, ps] of [[-8.4, 3.4, -2.0, '#e2b896', '#6b4a2a', true, 'arms_folded'], [-8.8, 5.2, -2.4, '#6a442c', '#111', false, 'stand']]) G.npc({ outfit: 'recruit', skin: sk, hair: hr, female: f, height: f ? 1.66 : 1.82 }, x, z, ry, ps);
    G.label(reyes, 'Instructor Reyes');
    G.spawn(-21.5, 2.5, -Math.PI / 2 - 0.15);
    G.P.masked = true; G.P.onAir = false; G.P.tools = ['axe'];

    const f1 = G.fx.add({ pos: V(4, 0.35, -6), radius: 1.0, height: 2.6, intensity: 1, toughness: 2.6, regrow: 0.05 });
    const f2 = G.fx.add({ pos: V(8, 1.25, 6), radius: 1.0, height: 1.7, intensity: 0.9, toughness: 2.0, regrow: 0.05, smokeColor: new THREE.Color('#1e1c1a') });
    const f3 = G.fx.add({ pos: V(17.6, 0.95, -2.2), radius: 1.1, height: 1.6, intensity: 1, toughness: 2.4, regrow: 0.06 });
    const f4 = G.fx.add({ pos: V(19.3, 0.85, -1.3), radius: 0.6, height: 1.1, intensity: 0.8, toughness: 1.6, regrow: 0.06 });
    G.obj('pull', 'Pull the attack line from the back of the engine');
    G.obj('pallets', 'Knock down the pallet fire in the burn pan');
    G.obj('dumpster', 'Put out the dumpster fire (try the fog pattern)');
    G.obj('car', 'Put out the car prop, front and back');
    G.obj('overhaul', 'Make sure every fire stays out', { hidden: true });
    G.radio('Reyes', 'Line\'s in the hose bed at the back of the engine. Grab the nozzle and stretch it out.');
    G.act({
      pos: V(-19.6, 1.2, 0), r: 2.4, when: () => !G.P.hose, label: 'Pull the attack line',
      on: () => { G.pullLine(V(-19.4, 1.1, 0), 55); G.done('pull'); G.radio('Reyes', 'Charge the line! Water\'s coming. Bleed the air at the nozzle, then attack the pallets.'); },
    });
    let allOutT = 0;
    G.level.update = (dt) => {
      if (f1.out && !G.isDone('pallets')) { G.done('pallets'); G.radio('Reyes', 'Good knockdown. Watch it, pallets like to rekindle.'); }
      if (f2.out && !G.isDone('dumpster')) { G.done('dumpster'); G.radio('Reyes', 'Nice. Fog breaks the water into small drops that soak up heat fast.'); }
      if (f3.out && f4.out && !G.isDone('car')) { G.done('car'); }
      const all = [f1, f2, f3, f4].every(f => f.out);
      if (all) { allOutT += dt; if (allOutT > 4 && !G.isDone('overhaul')) { G.done('overhaul'); G.radio('Reyes', 'All out and staying out. That\'s how it\'s done, recruit.'); G.win(); } }
      else allOutT = 0;
    };
  },
  rate(G) { return G.time < 140 ? 3 : G.time < 220 ? 2 : 1; },
};

// ------------------------------------------------------------ level 3: forcible entry and search
const L3 = {
  id: 'academy-search', chapter: 'Fire Academy', name: 'Entry & Search',
  sub: 'Week 6. Force the door, search blind, drag out the dummy.',
  brief: [
    'The burn building is full of training smoke. You cannot see your hand in front of your face standing up.',
    'Force the steel door with the halligan and axe, then search with one hand on the wall.',
    'Find the 165 lb rescue dummy and drag it out. Watch your air.',
  ],
  par: [170, 260],
  build(G) {
    const W = G.W;
    G.env({ sky: 'day', sun: 1.8, ambient: 0.7 });
    W.floor(-40, -40, 40, 40, SURF.grass(), -0.01, 3);
    for (const [a, b, c, d] of [[-30, 30, 16, 32], [-30, 30, -28, -12], [-30, -14, -12, 16], [14, 30, -12, 16]]) W.root.add(MD.makeGrassField(a, b, c, d, 600, [], a + c + 1));
    W.floor(-14, -12, 14, 16, SURF.concrete(150, 33), 0, 4);
    const conc = SURF.concrete(120, 55);
    const inner = SURF.concrete(105, 57);
    const H = 2.9;
    W.floor(-8, -8, 8, 2, SURF.concrete(95, 58), 0.005, 3);
    W.ceiling(-8, -8, 8, 2, H, MD.mat('#55524e', 0.95));
    W.wall(-8, 2, 8, 2, { h: H, t: 0.3, inner, outer: conc, outerSide: 1, openings: [{ at: 8, w: 1.0, h: 2.1 }, { at: 3, w: 1, h: 1, y0: 1.2 }, { at: 13, w: 1, h: 1, y0: 1.2 }], trim: false });
    W.wall(-8, -8, 8, -8, { h: H, t: 0.3, inner, outer: conc, outerSide: -1, trim: false });
    W.wall(-8, -8, -8, 2, { h: H, t: 0.3, inner, outer: conc, outerSide: -1, trim: false });
    W.wall(8, -8, 8, 2, { h: H, t: 0.3, inner, outer: conc, outerSide: 1, trim: false });
    W.wall(-2, -2, -2, 2, { h: H, t: 0.2, inner, trim: false, openings: [{ at: 2, w: 1.0, h: 2.1 }] });
    W.wall(2, -2, 2, 2, { h: H, t: 0.2, inner, trim: false, openings: [{ at: 2, w: 1.0, h: 2.1 }] });
    W.wall(-8, -2, 8, -2, { h: H, t: 0.2, inner, trim: false, openings: [{ at: 3, w: 1.0, h: 2.1 }, { at: 13, w: 1.0, h: 2.1 }] });
    W.wall(-8, -5, 8, -5, { h: H, t: 0.2, inner, trim: false, openings: [{ at: 2, w: 1.0, h: 2.1 }, { at: 14, w: 1.0, h: 2.1 }] });
    W.wall(0, -8, 0, -5, { h: H, t: 0.2, inner, trim: false });
    // second floor mass of the building, seen from outside
    const upper = MD.rbox(16.3, 5.6, 10.3, 0.12, conc); upper.position.set(0, H + 2.8, -3); W.root.add(upper);
    for (let k = -2; k <= 2; k++) for (let f = 0; f < 2; f++) { const w = MD.makeWindow(1.1, 1.2, { dark: true, frame: '#4a4d50' }); w.position.set(k * 3, H + 1.6 + f * 2.6, 2.17); W.root.add(w); }
    // clutter inside
    const drum = () => { const g = new THREE.Group(); const d = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.88, 22), MD.mat('#2b4b7a', 0.5, 0.4)); d.position.y = 0.44; d.castShadow = true; g.add(d); for (const y of [0.25, 0.62]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.015, 6, 22), MD.mat('#22406a', 0.5, 0.4)); r.rotation.x = Math.PI / 2; r.position.y = y; g.add(r); } return g; };
    for (const [x, z] of [[-6.8, 1.2], [-6.2, 1.3], [6.8, -3.2], [-3.5, -7.2], [3.3, -6.5], [1.2, -1.0]]) { const d = drum(); W.add(d, x, 0, z); W.collider(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 'prop'); }
    const pal = MD.makePallets(3); W.add(pal, -5, 0, -6.5, 0.2); W.solid(pal);
    const pal2 = MD.makePallets(4); W.add(pal2, 5.2, 0, 0.8, 1.2); W.solid(pal2);
    const old = MD.makeSofa('#4a4038', 1.8); W.add(old, -6.9, 0, -0.2, Math.PI / 2); W.solid(old);
    // steel door (forcible entry)
    const door = W.door(0, 2, 'x', { exterior: true, color: '#6b2420', locked: true, w: 1.0, wall: 0.3, swing: -1 });
    // rooms (training smoke is cool and grey-white)
    for (const [x1, z1, x2, z2] of [[-8, -2, -2, 2], [-2, -2, 2, 2], [2, -2, 8, 2], [-8, -5, 8, -2], [-8, -8, 0, -5], [0, -8, 8, -5]]) {
      W.room({ minX: x1, maxX: x2, minZ: z1, maxZ: z2, ceiling: H, smoke: 0.88, temp: 32, training: true, smokeTint: '#5d5a56' });
    }
    G.house = { smoke: 0.88 };
    const reyes = G.npc({ name: 'Reyes', outfit: 'instructor', skin: '#8d5a3b', hair: '#111', female: true, height: 1.7 }, -3.2, 5.5, 0.4, 'arms_folded');
    for (const [x, z, ry, sk, hr, f, ps] of [[-4.6, 6.3, 0.6, '#c58c66', '#3a2416', false, 'stand'], [-2.0, 6.6, 0.1, '#e6c4b0', '#a87a3a', true, 'arms_folded']]) G.npc({ outfit: 'recruit', skin: sk, hair: hr, female: f, height: f ? 1.64 : 1.78 }, x, z, ry, ps);
    G.label(reyes, 'Instructor Reyes');
    G.lamp([V(0, 3.2, 3)], '#ffffff', 4);
    G.spawn(0.6, 6.5, 0);
    G.P.masked = true; G.P.onAir = true; G.P.tools = ['axe'];

    const dummy = MD.makeMannequin(); dummy.still = true; MD.pose(dummy, 'lie'); W.add(dummy.group, 4.8, 0, -7.0, Math.PI / 2);
    G.victim(dummy, { name: 'rescue dummy', pos: V(4.8, 0, -7.0), weight: 1.1 });
    G.obj('force', 'Force the steel door');
    G.obj('find', 'Search the building and find the dummy');
    G.obj('out', 'Drag the dummy out the front door');
    G.radio('Reyes', 'Door\'s locked. Set the halligan in the gap by the lock, drive it with the axe, then pry. Once inside, keep one hand on the wall.');
    G.forcibleEntry(door, () => {
      G.done('force'); G.radio('Reyes', 'Door\'s open. Get low, right hand on the wall, and search.');
      G.tip('Crouch (C / B / CROUCH) to get under the smoke and see further.', 5);
    });
    G.level.update = () => {
      if (G.V.found && !G.isDone('find')) { G.done('find'); G.radio('Reyes', 'Found it! Now get that dummy out. Follow the wall back the way you came.'); }
      if (G.V.found && G.V.obj.group.position.z > 3.4) { if (!G.isDone('out')) { G.done('out'); G.drop(); G.radio('Reyes', 'Dummy\'s out. That\'s a rescue. Welcome to the job, almost.'); G.win(); } }
    };
  },
  rate(G) { return G.time < 170 && G.P.air > 1500 ? 3 : G.time < 260 ? 2 : 1; },
};

// ------------------------------------------------------------ level 4: car fire
const L4 = {
  id: 'call-car', chapter: 'Engine 3', name: 'First Call: Car Fire',
  sub: '11:42 PM. Vehicle fire, Delmar Avenue. Your first run as a probie.',
  brief: [
    'Engine 3 is on scene with a car burning at the curb.',
    'Approach from the side at an angle. Bumpers, struts and tires can blow out from the heat.',
    'Knock down the passenger compartment, pop the hood to reach the engine fire, and cool the fuel under the car.',
  ],
  par: [150, 240],
  build(G) {
    const W = G.W;
    skyNight(G);
    W.floor(-80, -60, 80, 60, SURF.grass(), -0.02, 3);
    for (const [a, b, c, d] of [[-60, 60, 8.1, 11.8], [-60, 60, -11.8, -8.1]]) W.root.add(MD.makeGrassField(a, b, c, d, 1200, [], c | 0));
    road(G, -60, 60, -5, 5); streetDetail(G, -60, 60, -5, 5); powerLines(G, -7.6, -52, 52);
    for (const [px, pz, ry, c] of [[-31, 3.9, Math.PI, '#7a7d80'], [27, -3.9, 0, '#6a1f1f'], [38, 3.9, Math.PI, '#1f2a24']]) { const pc = MD.makeCar(c); W.add(pc, px, 0, pz, ry); W.solid(pc, 0.05); }
    sidewalk(G, -60, 60, 5.15, 8); sidewalk(G, -60, 60, -8, -5.15);
    for (let i = 0; i < 6; i++) bgHouse(G, -45 + i * 18, 16, Math.PI, { night: true, color: ['#c9d2cf', '#d8cbb4', '#b7c4d0'][i % 3], brick: i % 2 === 1 });
    for (let i = 0; i < 6; i++) bgHouse(G, -36 + i * 18, -16, 0, { night: true, color: ['#d8cbb4', '#b7c4d0', '#c9d2cf'][i % 3], brick: i % 3 === 0 });
    for (const [x, z] of [[-30, 10], [-8, -10], [12, 10.5], [30, -10], [44, 10]]) { const t = MD.makeTree(x | 0, 1.1); W.add(t, x, 0, z); W.collider(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 'prop'); }
    streetLights(G, [[-4, 6.2, Math.PI], [16, -6.2, 0], [-26, -6.2, 0], [36, 6.2, Math.PI]]);
    const eng = MD.makeEngine(); W.add(eng, -12, 0, 2.6, 0); G.engine = eng; G.flashLight(V(-7, 3, 2.6));
    // the engineer working the pump panel on the far side of the engine
    { const op = G.npc({ name: 'Engineer', outfit: 'turnout', skin: '#b07a58', hair: '#2a1a12', helmet: '#151515', tools: false }, -10.2, 4.5, Math.PI, 'pump'); G.label(op, 'Pump operator'); }
    W.collider(-17.2, -6.7, 1.3, 3.9, 'truck');
    const hyd = MD.makeHydrant(); W.add(hyd, -19, 0.12, 6.4); W.collider(-19.2, -18.8, 6.2, 6.6, 'prop');
    const supply = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-19, 0.55, 6.25), V(-18.5, 0.1, 5.2), V(-17.5, 0.08, 4.2), V(-16.2, 0.5, 3.9)]), 30, 0.06, 10), MD.mat('#d8c22a', 0.85));
    supply.castShadow = true; W.root.add(supply);
    const car = MD.makeCar('#2d4a6a'); W.add(car, 6, 0, -3.3, 0); W.solid(car, 0.05);
    G.car = car;
    const capt = G.npc({ name: 'Hale', outfit: 'turnout', skin: '#d7a67f', hair: '#6b4a2a', gray: 0.45, helmet: '#f2f2f0' }, -8.5, 5.2, -1.2, 'point');
    G.label(capt, 'Captain Hale');
    const n1 = G.npc({ outfit: 'casual', skin: '#6a442c', hair: '#111', shirt: '#7a2a24', pants: '#2b2f3a', phone: false, cup: false, bag: false, extinguisher: true }, 14, 7.2, -2.6, 'stand');
    addDog(G, n1, 0.55, 0.55, '#6e4a2a', { harness: '#2a6a3a' });
    // a father carrying his toddler on his hip to see the fire engine
    { const dad = G.npc({ outfit: 'casual', skin: '#8d5a3b', hair: '#111', shirt: '#5a4a3a', pants: '#2b2f3a', height: 1.83, phone: false, cup: false, bag: false, style: 'jacket', diaperBag: '#9ab8c8' }, 15.8, 6.6, -2.4, 'hip_carry');
      const tot = MD.makePerson({ outfit: 'casual', skin: '#8d5a3b', hair: '#111', shirt: '#d8a840', pants: '#4a6a9a', height: 0.9, phone: false, day: !G.night, pacifier: '#e8a0b8', bucketHat: '#f0d880' });
      MD.pose(tot, 'held', 0); tot.poseName = 'held'; tot.talk = 0;
      const k = 1 / dad.group.scale.x; tot.group.scale.multiplyScalar(k); tot.group.position.set(0.2, -0.02, 0.1); tot.group.rotation.y = 0.5; dad.parts.spine.add(tot.group);
      if (tot.group.userData.contact) tot.group.userData.contact.visible = false;
      G.W.npcs.push(tot); }
    // the car's owner, hands on head as they watch it burn
    const owner = G.npc({ name: 'Car owner', outfit: 'casual', skin: '#c58c66', hair: '#3a2416', shirt: '#3a5a3a', pants: '#2b2f3a', height: 1.76, phone: false, cup: false, bag: false, keys: true, shadesOnShirt: true }, 12.2, 5.6, -2.2, 'distress'); owner.noTears = true;
    const n2 = G.npc({ outfit: 'casual', skin: '#e2b896', hair: '#a87a3a', shirt: '#3b6a4a', pants: '#3a3a3a', female: true, height: 1.66, shadesUp: true, glasses: false }, 15.2, 7.5, -2.8, 'arms_folded');
    // a teenager who skated over to watch, board in hand
    G.npc({ outfit: 'casual', skin: '#b07a58', hair: '#1a120c', shirt: '#2a2a30', pants: '#3a4a5a', height: 1.68, build: 0.82, style: 'hoodie', hoodUp: false, phone: false, cup: false, bag: false, skateboard: true, cap: true, capBack: true, earbuds: true }, 16.6, 8.1, -2.6, 'stand');
    G.spawn(-9.5, 0.4, -Math.PI / 2 - 0.25);
    G.P.masked = true; G.P.onAir = true; G.P.tools = ['axe'];
    G.audio.siren(5);

    const cabin = G.fx.add({ pos: V(5.6, 0.8, -3.3), radius: 0.95, height: 1.5, intensity: 1, toughness: 3, regrow: 0.05, smokeColor: new THREE.Color('#151413'), burns: car });
    cabin.burnT = 18; // already well involved when you pull up
    const engF = G.fx.add({ pos: V(7.6, 0.75, -3.3), radius: 0.6, height: 1.1, intensity: 1, toughness: 2.2, regrow: 0.08, protectedBy: 'hood' });
    const ground = G.fx.add({ pos: V(6.2, 0.05, -3.3), radius: 1.3, height: 0.55, intensity: 0.7, toughness: 1.6, regrow: 0.07 });
    G.obj('pull', 'Pull the attack line from the engine');
    G.obj('cabin', 'Knock down the passenger compartment fire');
    G.obj('hood', 'Pop the hood with the halligan');
    G.obj('engine', 'Put out the fire under the hood');
    G.obj('ground', 'Put out the burning fuel under the car');
    G.radio('Hale', 'Probie, that\'s your fire. Pull the line, come in from the side at an angle. Never stand in front of a bumper.');
    G.act({ pos: V(-17.4, 1.2, 2.6), r: 2.4, when: () => !G.P.hose, label: 'Pull the attack line', on: () => { G.pullLine(V(-17.2, 1.1, 2.6), 45); G.done('pull'); G.radio('Hale', 'Charging your line. Go get it.'); } });
    G.act({
      pos: V(8.6, 1.0, -3.3), r: 2.3, tool: 'axe', hold: 1.4, when: () => !car.userData.hoodOpen && G.isDone('cabin'), label: 'Pop the hood with the halligan (hold)',
      on: () => { car.userData.hoodOpen = true; engF.protectedBy = null; G.audio.axe(true); G.done('hood'); G.radio('Hale', 'Hood\'s up. Hit it, now you can reach the seat of the fire.'); },
    });
    G.act({ pos: V(8.6, 1.0, -3.3), r: 2.3, when: () => !car.userData.hoodOpen && !G.isDone('cabin'), label: 'Knock down the cabin fire first', on: () => G.tip('Get the passenger compartment out first, then work the hood.', 3) });
    let strutT = 0, popped = 0;
    G.level.update = (dt, t) => {
      const h = car.userData.hood; if (h) h.rotation.z += ((car.userData.hoodOpen ? 0.9 : 0) - h.rotation.z) * Math.min(1, dt * 5);
      if (cabin.out && !G.isDone('cabin')) { G.done('cabin'); G.radio('Hale', 'Cabin\'s knocked down. Engine compartment\'s still going. Pop that hood.'); }
      if (engF.out && !G.isDone('engine')) { G.done('engine'); }
      if (ground.out && !G.isDone('ground')) { G.done('ground'); }
      // char the paint as it burns
      const burn = Math.min(1, t / 40); car.userData.paint.color.lerpColors(new THREE.Color('#2d4a6a'), new THREE.Color('#1a1512'), burn);
      // bumper strut danger zones
      const p = G.P.pos, live = !cabin.out || !engF.out;
      const inFront = p.x > 8.3 && p.x < 11 && Math.abs(p.z + 3.3) < 1.0, behind = p.x < 3.7 && p.x > 1 && Math.abs(p.z + 3.3) < 1.0;
      if (live && (inFront || behind) && popped < 2) {
        strutT += dt;
        if (strutT > 1.6) { strutT = 0; popped++; G.audio.boom(); G.hurt(18, 'A bumper strut blew out'); G.S.unsafe = (G.S.unsafe || 0) + 1; G.fx.fireball(V(inFront ? 8.6 : 3.6, 0.6, -3.3), V(inFront ? 1 : -1, 0.2, 0), 0.25); G.radio('Hale', 'Get out of line with that bumper! Come in from the corner!'); }
      } else strutT = Math.max(0, strutT - dt);
      if (cabin.out && engF.out && ground.out && !G.won) { G.radio('Hale', 'Fire\'s out. Good job on your first one, probie.'); G.win(); }
    };
  },
  rate(G) { return (G.S.unsafe || 0) === 0 && G.time < 150 ? 3 : G.time < 240 ? 2 : 1; },
};

// ------------------------------------------------------------ level 5: house fire with child trapped
const L5 = {
  id: 'call-house', chapter: 'Engine 3', name: 'Working Fire: Linden Court',
  sub: '2:17 AM. House fire, child reported trapped. Smoke showing.',
  brief: [
    'A one-story house with heavy smoke. A mother says her 7-year-old son is still inside, in a back bedroom.',
    'Force the front door, find the boy and get him to the medics. Then put the fire out.',
    'Watch the signs: smoke puffing at a closed door and dark stained windows mean backdraft. Fire rolling across the ceiling means flashover is close. Feel a door before you open it.',
  ],
  par: [300, 480],
  build(G) {
    const W = G.W;
    skyNight(G);
    W.floor(-70, -60, 70, 60, SURF.grass(), -0.02, 3);
    W.root.add(MD.makeGrassField(-16, 16, -9, 9.3, 1800, [[-7.4, 7.4, -5.4, 5.4], [-3.1, 0.7, 5, 7.2], [-1.9, -0.5, 5, 9.6], [7.8, 11.2, 4.9, 9.6], [7.2, 8.4, -2.2, -1.0]], 9));
    road(G, -60, 60, 11, 17); streetDetail(G, -60, 60, 11, 17); powerLines(G, 19.6, -52, 52);
    for (const [px, pz, ry, c] of [[-24, 16.0, Math.PI, '#8a8d90'], [28, 11.95, 0, '#2a3a5a']]) { const pc = MD.makeCar(c); W.add(pc, px, 0, pz, ry); W.solid(pc, 0.05); }
    sidewalk(G, -60, 60, 9.4, 10.85); sidewalk(G, -60, 60, 17.15, 19);
    const drive = MD.rbox(3.2, 0.1, 4.4, 0.03, SURF.concrete(160, 71)); drive.position.set(9.5, 0.04, 7.2); W.root.add(drive);
    const walk = MD.rbox(1.2, 0.1, 4.2, 0.03, SURF.concrete(165, 72)); walk.position.set(-1.2, 0.05, 7.4); W.root.add(walk);
    for (let i = 0; i < 4; i++) bgHouse(G, -46 + i * 26 + (i > 1 ? 26 : 0), 2, 0, { night: true, color: ['#d8cbb4', '#b7c4d0', '#c9d2cf', '#cdbfa8'][i] });
    for (let i = 0; i < 6; i++) bgHouse(G, -45 + i * 18, 28, Math.PI, { night: true, brick: i % 2 === 0 });
    for (const [x, z, s] of [[-12, 7, 1.2], [14, 6, 1], [-10, -8, 1.3], [12, -9, 1.1], [3, -14, 1.2]]) { const t = MD.makeTree((x * 7 + z) | 0, s); W.add(t, x, 0, z); W.collider(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 'prop'); }
    for (const [x, z] of [[-6, 5.8], [-4.6, 5.7], [3.2, 5.8], [5, 5.7]]) { const b = MD.makeBush((x * 3) | 0); W.add(b, x, 0, z); }
    const mailbox = new THREE.Group(); const mp = MD.rbox(0.08, 1.1, 0.08, 0.02, MD.M.wood); mp.position.y = 0.55; mailbox.add(mp);
    const mb = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.3, 4, 12), MD.mat('#26303a', 0.4, 0.5)); mb.rotation.x = Math.PI / 2; mb.position.y = 1.15; mailbox.add(mb); W.add(mailbox, 6.5, 0, 9.6);
    streetLights(G, [[-10, 9.6, Math.PI], [14, 18.4, 0], [34, 9.6, Math.PI]]);

    // ---- the house
    const H = 2.6;
    const dry = SURF.drywall(), dry2 = SURF.drywall('#cfd6d9'), dry3 = SURF.drywall('#e0d2c0');
    const side = SURF.siding('#b7c4c9');
    W.floor(-7, 0, 0, 5, SURF.wood(), 0.012, 2.5);
    W.floor(0, 0, 7, 5, SURF.wood(), 0.012, 2.5);
    W.floor(-7, -1.2, 7, 0, SURF.wood(), 0.012, 2.5);
    W.floor(-7, -5, -2, -1.2, SURF.carpet([92, 118, 140]), 0.012, 2);
    W.floor(-2, -5, 1, -1.2, SURF.concrete(200, 80), 0.012, 1);
    W.floor(1, -5, 7, -1.2, SURF.carpet([140, 128, 112]), 0.012, 2);
    const foundation = MD.rbox(14.4, 0.3, 10.4, 0.05, SURF.concrete(120, 81)); foundation.position.set(0, -0.14, 0); W.root.add(foundation);
    W.ceiling(-7, -5, 7, 5, H, SURF.ceiling());
    W.wall(-7, 5, 7, 5, { h: H, t: 0.2, inner: dry, outer: side, outerSide: 1, openings: [{ at: 5.8, w: 1.0, h: 2.1 }, { at: 1.2, w: 1.3, h: 1.3, y0: 0.9 }, { at: 3.6, w: 1.3, h: 1.3, y0: 0.9 }, { at: 11, w: 1.2, h: 1.2, y0: 1.0 }] });
    W.wall(-7, -5, 7, -5, { h: H, t: 0.2, inner: dry2, outer: side, outerSide: -1, openings: [{ at: 2.5, w: 1.1, h: 1.2, y0: 0.9 }, { at: 11, w: 1.1, h: 1.2, y0: 0.9 }] });
    W.wall(-7, -5, -7, 5, { h: H, t: 0.2, inner: dry2, outer: side, outerSide: -1, openings: [{ at: 1.8, w: 1.0, h: 1.2, y0: 0.9 }] });
    W.wall(7, -5, 7, 5, { h: H, t: 0.2, inner: dry3, outer: side, outerSide: 1, openings: [{ at: 1.8, w: 1.0, h: 1.2, y0: 0.9 }, { at: 7.5, w: 1.0, h: 1.2, y0: 1.0 }] });
    W.wall(-7, 0, 7, 0, { h: H, t: 0.14, inner: dry, openings: [{ at: 5, w: 1.3, h: 2.2 }] });
    W.wall(0, 0, 0, 5, { h: H, t: 0.14, inner: dry3, openings: [{ at: 2.6, w: 1.7, h: 2.2 }] });
    W.wall(-7, -1.2, 7, -1.2, { h: H, t: 0.14, inner: dry, openings: [{ at: 2.5, w: 0.92, h: 2.05 }, { at: 6.5, w: 0.82, h: 2.05 }, { at: 11, w: 0.92, h: 2.05 }] });
    W.wall(-2, -5, -2, -1.2, { h: H, t: 0.14, inner: dry2 });
    W.wall(1, -5, 1, -1.2, { h: H, t: 0.14, inner: dry2 });
    roofGable(G, -7, 7, -5, 5, H, 1.9, 0.55);
    roofTrim(W.root, -7, 7, 0, 5, H, 1.9, 0.55, { corners: [[-7.02, 5.02], [7.02, 5.02], [-7.02, -5.02], [7.02, -5.02]], chimney: [-4.6, -1.6], vents: [2.5, 4.2] });
    // shutters on the front windows, AC condenser and meter on the side, hose bib, house numbers by the door
    for (const [wx, h] of [[-5.8, 1.3], [-3.4, 1.3], [4, 1.2]]) for (const sx of [-1, 1]) { const sh = MD.makeShutter(h, 0.42, '#2c3a33'); sh.position.set(wx + sx * (0.65 + 0.31), h > 1.25 ? 1.55 : 1.6, 5.13); W.root.add(sh); }
    const ac = MD.makeCondenser(); W.add(ac, 7.75, 0, -1.6); W.collider(7.25, 8.25, -2.1, -1.1, 'prop');
    const meter = MD.makeMeter(); meter.rotation.y = Math.PI / 2; meter.position.set(7.15, 1.5, 0.8); W.root.add(meter);
    const bib = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.12, 8), MD.mat('#b8862e', 0.3, 1)); bib.rotation.z = Math.PI / 2; bib.position.set(7.16, 0.5, 3.2); W.root.add(bib);
    const reel = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 8, 20), MD.mat('#2f6a3a', 0.7)); reel.rotation.y = Math.PI / 2; reel.position.set(7.3, 0.4, 3.6); W.root.add(reel);
    const mat_ = MD.rbox(0.9, 0.02, 0.5, 0.01, MD.mat('#5a4632', 0.95)); mat_.position.set(-1.2, 0.19, 5.45); W.root.add(mat_);
    for (const px of [-2.4, 0.0]) { const pot = new THREE.Mesh(new THREE.LatheGeometry([[0.0, 0], [0.16, 0], [0.22, 0.32], [0.24, 0.34]].map(p => new THREE.Vector2(...p)), 18), MD.mat('#8a4e32', 0.8)); pot.position.set(px, 0.18, 6.4); W.root.add(pot); const plant = MD.makeBush((px * 5) | 0); plant.scale.setScalar(0.35); plant.position.set(px, 0.45, 6.4); W.root.add(plant); }
    // porch rail between the columns and the steps
    for (const [x1, x2] of [[-2.8, -1.95], [-0.45, 0.4]]) {
      const top = MD.rbox(x2 - x1, 0.06, 0.08, 0.02, MD.mat('#f2efe8', 0.5)); top.position.set((x1 + x2) / 2, 1.05, 6.55); W.root.add(top);
      const bot = MD.rbox(x2 - x1, 0.05, 0.06, 0.02, MD.mat('#f2efe8', 0.5)); bot.position.set((x1 + x2) / 2, 0.32, 6.55); W.root.add(bot);
      for (let b = x1 + 0.1; b < x2 - 0.05; b += 0.13) { const bal = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 8), MD.mat('#f2efe8', 0.5)); bal.position.set(b, 0.68, 6.55); W.root.add(bal); }
    }
    // porch
    const porch = MD.rbox(3.6, 0.2, 1.6, 0.05, SURF.concrete(150, 82)); porch.position.set(-1.2, 0.08, 5.9); W.root.add(porch);
    const step = MD.rbox(1.6, 0.1, 0.4, 0.03, SURF.concrete(150, 83)); step.position.set(-1.2, 0.04, 6.85); W.root.add(step);
    for (const x of [-2.8, 0.4]) { const col = new THREE.Mesh(new THREE.LatheGeometry([[0.1, 0], [0.12, 0.05], [0.08, 0.15], [0.08, 2.3], [0.12, 2.4], [0.12, 2.5]].map(p => new THREE.Vector2(...p)), 16), MD.mat('#f2efe8', 0.5)); col.position.set(x, 0.15, 6.5); col.castShadow = true; W.root.add(col); W.collider(x - 0.12, x + 0.12, 6.38, 6.62, 'prop'); }
    { // small gable over the porch, ridge running out from the house
      const rm = SURF.roof(); const half = 2.0, rise = 0.7, slope = Math.hypot(half, rise), ang = Math.atan2(rise, half);
      for (const s2 of [-1, 1]) { const sl = MD.rbox(slope, 0.1, 1.9, 0.03, rm); sl.position.set(-1.2 + s2 * half / 2, 2.68 + rise / 2, 5.98); sl.rotation.z = -s2 * ang; W.root.add(sl); }
      const tri = new THREE.Shape(); tri.moveTo(-half + 0.1, 0); tri.lineTo(half - 0.1, 0); tri.lineTo(0, rise - 0.05);
      const ped = new THREE.Mesh(new THREE.ShapeGeometry(tri), MD.mat('#f2efe8', 0.5)); ped.material.side = THREE.DoubleSide; ped.position.set(-1.2, 2.62, 6.9); W.root.add(ped);
      const beam = MD.rbox(3.7, 0.18, 0.14, 0.03, MD.mat('#f2efe8', 0.5)); beam.position.set(-1.2, 2.6, 6.85); W.root.add(beam);
      const ridgeP = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 1.8, 4, 8), MD.mat('#2c2b2a', 0.85)); ridgeP.rotation.x = Math.PI / 2; ridgeP.position.set(-1.2, 2.68 + rise + 0.06, 5.98); W.root.add(ridgeP);
    }
    const numSign = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.2), new THREE.MeshStandardMaterial({ map: TX.label(['1140'], { bg: '#20252b', fg: '#e8e2d0', w: 256, h: 96 }), roughness: 0.5 })); numSign.position.set(0.3, 2.2, 5.115); W.root.add(numSign);
    const porchLight = new THREE.PointLight('#ffd9a0', 4, 7, 1.8); porchLight.position.set(-0.1, 2.3, 5.5); W.root.add(porchLight);

    // windows: living room front (fire glow), kitchen front, kid's room side/back, master dark (backdraft sign)
    const winLiv1 = W.window(-5.8, 1.55, 5, 'x', { w: 1.3, h: 1.3, outSign: 1 });
    const winLiv2 = W.window(-3.4, 1.55, 5, 'x', { w: 1.3, h: 1.3, outSign: 1 });
    W.window(4, 1.6, 5, 'x', { w: 1.2, h: 1.2, outSign: 1 });
    const winKid = W.window(-4.5, 1.5, -5, 'x', { w: 1.1, h: 1.2, outSign: -1 });
    W.window(-7, 1.5, -3.2, 'z', { w: 1.0, h: 1.2, outSign: -1 });
    const winM1 = W.window(4, 1.5, -5, 'x', { w: 1.1, h: 1.2, outSign: -1, dark: true });
    const winM2 = W.window(7, 1.5, -3.2, 'z', { w: 1.0, h: 1.2, outSign: 1, dark: true });
    W.window(7, 1.6, 2.5, 'z', { w: 1.0, h: 1.2, outSign: 1 });
    const glowM = new THREE.MeshStandardMaterial({ color: '#3a1a08', emissive: '#ff6a1a', emissiveIntensity: 1.2, roughness: 0.3, transparent: true, opacity: 0.85 });
    for (const w of [winLiv1, winLiv2]) w.obj.userData.glass.material = glowM;

    // furniture
    const sofa = MD.makeSofa('#5e6b52', 2.2); W.add(sofa, -3.6, 0, 3.9, Math.PI); W.solid(sofa);
    const chair = MD.makeSofa('#7a5a42', 0.95); W.add(chair, -6.2, 0, 2.6, Math.PI / 2); W.solid(chair);
    const ct = MD.makeCoffeeTable(); W.add(ct, -3.6, 0, 2.5); W.solid(ct);
    const tv = MD.makeTV(); W.add(tv, -3.6, 0, 0.35); W.solid(tv);
    const shelf = MD.makeBookshelf(); W.add(shelf, -6.6, 0, 0.6, Math.PI / 2); W.solid(shelf);
    { const rug = MD.makeRug(2.6, 1.8, '#8a4a3a'); rug.position.set(-3.6, 0.018, 2.6); W.root.add(rug); }
    const kit = MD.makeKitchen(3.0); W.add(kit, 3.6, 0, 0.45, 0); W.collider(1.2, 6.9, 0.0, 0.85, 'prop');
    const table = MD.makeTable(); W.add(table, 3.6, 0, 3.2); W.collider(2.7, 4.5, 2.3, 4.1, 'prop');
    const kidBed = MD.makeBed('#3a6aa0', 1.0); W.add(kidBed, -5.85, 0, -3.5, Math.PI / 2); W.solid(kidBed);
    const kidDresser = MD.makeDresser(); kidDresser.scale.setScalar(0.85); W.add(kidDresser, -3.2, 0, -4.7); W.solid(kidDresser);
    const toys = MD.makeToys(); W.add(toys, -4.3, 0, -2.2);
    const bed = MD.makeBed('#7a6a5a', 1.6); W.add(bed, 4.6, 0, -3.9, 0); W.solid(bed);
    const dres = MD.makeDresser(); W.add(dres, 6.6, 0, -2.2, -Math.PI / 2); W.solid(dres);
    const tub = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 0.9, 6, 16), MD.mat('#f4f4f2', 0.2)); tub.rotation.z = Math.PI / 2; tub.scale.set(1, 1, 0.9); tub.position.set(-0.5, 0.3, -4.5); W.root.add(tub); W.collider(-1.4, 0.4, -4.95, -4.1, 'prop');

    // inside details: curtains, pictures, ceiling fan, smoke alarm, outlets and switches
    for (const wx of [-5.8, -3.4]) { const cu = MD.makeCurtains(1.3, 1.75, '#b9a487'); cu.position.set(wx, 2.32, 4.86); cu.rotation.y = Math.PI; W.root.add(cu); }
    { const cu = MD.makeCurtains(1.1, 1.5, '#8fb0cf'); cu.position.set(-4.5, 2.2, -4.86); W.root.add(cu); }
    for (const [fx, fy, fz, ry, sd] of [[-1.6, 1.6, 0.08, 0, 2], [-5.3, 1.65, 0.08, 0, 3], [-2.6, 1.55, -0.08, Math.PI, 4], [1.6, 1.55, -0.08, Math.PI, 5], [-6.88, 1.6, -3.0, Math.PI / 2, 6]]) { const fr = MD.makeFrame(0.6, 0.45, sd); fr.position.set(fx, fy, fz); fr.rotation.y = ry; W.root.add(fr); }
    { const fan = MD.makeCeilingFan(); fan.group.userData.dynamic = true; fan.group.position.set(-3.5, H, 2.5); W.root.add(fan.group); W.on(dt => { fan.blades.rotation.y += dt * 2.2; }); }
    { const al = MD.makeSmokeAlarm(); al.group.position.set(-1.0, H, -0.6); W.root.add(al.group);
      let at3 = 0;
      W.on(dt => {
        const sm = hall.smoke || 0; at3 -= dt;
        al.led.material.emissiveIntensity = sm > 0.15 ? (((G.time * 4) % 1) < 0.5 ? 3 : 0) : (((G.time) % 3) < 0.08 ? 2 : 0);
        if (sm > 0.15 && at3 <= 0 && !G.over) { at3 = 4; const d = Math.hypot(G.P.pos.x + 1.0, G.P.pos.z + 0.6); const gain = 0.06 * Math.max(0, 1 - d / 22); if (gain > 0.004) G.audio.alarmT3(gain); }
      });
    }
    for (const [px, py, pz, ry, k] of [[-6.0, 0.3, 0.08, 0, 'outlet'], [-0.4, 1.2, 4.88, Math.PI, 'switch'], [2.0, 0.3, 4.88, Math.PI, 'outlet'], [-3.6, 1.2, -1.12, 0, 'switch'], [-6.0, 0.3, -1.12, 0, 'outlet'], [6.0, 0.3, -4.88, 0, 'outlet']]) { const wp = MD.makeWallPlate(k); wp.position.set(px, py, pz); wp.rotation.y = ry; W.root.add(wp); }

    // doors
    const front = W.door(-1.2, 5, 'x', { exterior: true, locked: true, w: 1.0, wall: 0.2, color: '#5a1d1a', swing: -1 });
    const kidDoor = W.door(-4.5, -1.2, 'x', { w: 0.92, swing: 1 }); kidDoor.setOpen(0.55); kidDoor.open = 0.55;
    const bathDoor = W.door(-0.5, -1.2, 'x', { w: 0.82, swing: 1 }); bathDoor.setOpen(0.8); bathDoor.open = 0.8;
    const masterDoor = W.door(4, -1.2, 'x', { w: 0.92, hot: true, swing: 1, name: 'bedroom door' });

    // rooms
    const living = W.room({ name: 'living room', minX: -7, maxX: 0, minZ: 0, maxZ: 5, ceiling: H, temp: 360 });
    const kitchen = W.room({ name: 'kitchen', minX: 0, maxX: 7, minZ: 0, maxZ: 5, ceiling: H, temp: 160 });
    const hall = W.room({ name: 'hallway', minX: -7, maxX: 7, minZ: -1.2, maxZ: 0, ceiling: H, temp: 190 });
    const kid = W.room({ name: 'kid\'s bedroom', minX: -7, maxX: -2, minZ: -5, maxZ: -1.2, ceiling: H, temp: 110 });
    const bath = W.room({ name: 'bathroom', minX: -2, maxX: 1, minZ: -5, maxZ: -1.2, ceiling: H, temp: 100 });
    const master = W.room({ name: 'back bedroom', minX: 1, maxX: 7, minZ: -5, maxZ: -1.2, ceiling: H, temp: 470, sealed: true, smoke: 1 });
    const houseRooms = [living, kitchen, hall, kid, bath];
    G.house = { smoke: 0.82 };
    const heatShare = { 'kitchen': 0.42, 'hallway': 0.5, 'kid\'s bedroom': 0.3, 'bathroom': 0.28 };

    // fires
    const sofaF = G.fx.add({ pos: V(-3.6, 0.5, 4.0), radius: 1.05, height: 1.9, intensity: 0.85, toughness: 3.2, regrow: 0.02, room: living, heat: 430, burns: sofa, wallMark: { pos: V(-3.6, 1.35, 4.885), ry: Math.PI, w: 3.0, h: 2.5 } });
    const chairF = G.fx.add({ pos: V(-6.2, 0.45, 2.6), radius: 0.6, height: 1.3, intensity: 0.3, toughness: 1.8, regrow: 0.008, room: living, heat: 180, burns: chair, wallMark: { pos: V(-6.885, 1.2, 2.6), ry: Math.PI / 2, w: 1.8, h: 2.0 } });
    const shelfF = G.fx.add({ pos: V(-6.6, 0.6, 0.6), radius: 0.5, height: 1.5, intensity: 0, toughness: 1.8, regrow: 0.02, room: living, heat: 160, out: true, burns: shelf });
    const masterF = G.fx.add({ pos: V(4.7, 0.45, -3.6), radius: 0.9, height: 0.8, intensity: 0.22, toughness: 3, regrow: 0, room: master, heat: 0, burns: bed });
    masterF.burnT = 30; // this room has been smouldering a while
    // rollover sheet on the living room ceiling
    const roll = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 4.6), G.flameSheet()); roll.rotation.x = Math.PI / 2; roll.position.set(-3.5, H - 0.12, 2.5); roll.visible = false; W.root.add(roll);

    const capt = G.npc({ name: 'Hale', outfit: 'turnout', skin: '#d7a67f', hair: '#6b4a2a', gray: 0.45, helmet: '#f2f2f0' }, -6.2, 11.8, 0.6, 'point');
    G.label(capt, 'Captain Hale');
    const mom = G.npc({ name: 'Mother', outfit: 'pajamas', skin: '#c58c66', hair: '#3a2416', shirt: '#9a7aa8', pants: '#5a4a6a', female: true, height: 1.65, robe: '#d8c8b8', phone: true, onCall: true }, -9, 9.0, -0.4, 'frantic');
    G.label(mom, 'Mother');
    const medic = G.npc({ name: 'Medic', outfit: 'instructor', skin: '#e2b896', hair: '#a87a3a', height: 1.8, vest: true }, 2.6, 10.0, -0.3, 'stand');
    G.label(medic, 'Medic');
    // a firefighter in rehab by the ambulance: helmet off, hair damp, taking a long drink of water
    G.npc({ name: 'Ortiz', outfit: 'turnout', skin: '#c08a62', hair: '#1a120c', helmetOff: true, bottle: true, tools: false, sweat: true, hairStyle: 'buzz', beard: 'mustache' }, 7.2, 10.4, -2.0, 'stand');
    // the medic's EMT partner waiting at the back of the ambulance with the patient report board
    G.npc({ name: 'EMT', outfit: 'instructor', skin: '#c58c66', hair: '#5a3a24', height: 1.82, vest: true, board: true, beard: 'mustache' }, 6.3, 11.4, -2.6, 'stand');
    // a neighbourhood cat that came out to see what the fuss is about
    { const cat = MD.makeDog('#3a3632', { ears: 'up', cat: true }); W.add(cat.group, 10.3, 0, 8.8, -2.6); cat.group.userData.dynamic = true; W.on(() => cat.update(G.time || 0)); }
    // a police officer holding the neighbours back at the edge of the scene, arms folded
    G.npc({ name: 'Officer', outfit: 'instructor', police: true, skin: '#a87050', hair: '#1a120c', height: 1.84, stopwatch: false, glasses: false, notes: true }, 11.0, 9.6, -2.3, 'stand');
    // neighbours woken by the sirens, watching from the far edge of the lawn
    G.npc({ outfit: 'casual', skin: '#d8b8a0', hair: '#b8b4ac', gray: 0.8, age: 3, shirt: '#3a3a40', pants: '#3a3a3a', height: 1.74, style: 'jacket', phone: false, cup: false, torch: true, flatCap: '#5a4a3a' }, 12.0, 10.6, -2.3, 'stand');
    G.npc({ outfit: 'casual', skin: '#6a442c', hair: '#111', shirt: '#5a2a3a', pants: '#2b2f3a', female: true, height: 1.64, style: 'hoodie', hoodUp: true, phone: false }, 13.1, 11.0, -2.5, 'stand');
    G.npc({ outfit: 'casual', skin: '#e2b896', hair: '#7a4a2a', shirt: '#2a4a6a', pants: '#3a3a4a', height: 1.6, build: 0.85, phone: true, earbuds: true }, 12.5, 11.9, -2.4, 'stand');
    const stretcher = new THREE.Group();
    const pad = MD.rbox(0.62, 0.12, 2.0, 0.05, MD.mat('#2a3f6a', 0.6)); pad.position.y = 0.82; stretcher.add(pad);
    const frame = MD.rbox(0.66, 0.05, 2.04, 0.02, MD.M.chrome); frame.position.y = 0.74; stretcher.add(frame);
    for (const [x, z] of [[-0.25, -0.85], [0.25, -0.85], [-0.25, 0.85], [0.25, 0.85]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.66, 8), MD.M.chrome); l.position.set(x, 0.38, z); stretcher.add(l); const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12), MD.M.rubber); wh.rotation.z = Math.PI / 2; wh.position.set(x, 0.05, z); stretcher.add(wh); }
    W.add(stretcher, 1.6, 0, 10.0, Math.PI / 2); W.solid(stretcher);
    W.add(MD.makeTraumaBag(), 3.1, 0, 10.4, 0.4);
    const amb = MD.makeAmbulance(); W.add(amb, 8, 0, 13.0, Math.PI); W.solid(amb); G.ambulance = amb;
    const eng = MD.makeEngine(); W.add(eng, -4, 0, 14.4, 0); G.engine = eng; G.flashLight(V(1.5, 3, 14.4));
    { const op = G.npc({ name: 'Engineer', outfit: 'turnout', skin: '#b07a58', hair: '#2a1a12', helmet: '#151515', tools: false }, -1.8, 12.45, 0, 'pump'); G.label(op, 'Pump operator'); }
    W.collider(-9.2, 1.3, 13.1, 15.7, 'truck');

    const child = MD.makePerson({ outfit: 'pajamas', skin: '#e2b896', hair: '#6b4a2a', shirt: '#4a7ab0', pants: '#2d4f80', height: 1.22, soot: 1, toy: true, footed: true });
    MD.pose(child, 'lie'); W.add(child.group, -3.0, 0, -3.3, Math.PI / 2);
    G.victim(child, { name: 'the boy', pos: V(-3.0, 0, -3.3), weight: 0.85, condition: 100 });

    G.spawn(-5.0, 12.0, -0.25);
    G.P.masked = true; G.P.onAir = true; G.P.tools = ['axe'];
    G.audio.siren(5);

    G.obj('pull', 'Pull the attack line from the engine');
    G.obj('force', 'Force the front door');
    G.obj('find', 'Find the boy (back bedroom)');
    G.obj('rescue', 'Get the boy to the medic at the stretcher');
    G.obj('knock', 'Knock down the living room fire');
    G.obj('master', 'Make the closed back bedroom safe');
    G.obj('walk', 'Walk around the house first (360 size-up)', { optional: true });
    G.radio('Hale', 'Engine 3 on scene. One-story, heavy smoke showing, child reported trapped. Probie, pull the line and force that door. I want a primary search, now.');
    G.after(6, () => G.radio('Mother', 'Please! My son Eli is in his room in the back! Left side!'));

    G.act({ pos: V(-9.4, 1.2, 14.4), r: 2.4, when: () => !G.P.hose, label: 'Pull the attack line', on: () => { G.pullLine(V(-9.2, 1.1, 14.4), 75); G.done('pull'); } });
    G.feelDoor(front, false);
    G.forcibleEntry(front, () => { G.done('force'); G.house.frontOpen = true; G.radio('Hale', 'Door\'s open. Stay low, crew\'s behind you. Find that kid!'); });
    G.feelDoor(masterDoor, true);
    G.act({
      pos: V(4, 1.1, -0.6), r: 1.3, when: () => masterDoor.target === 0, label: 'Open the bedroom door',
      on: () => {
        masterDoor.setOpen(1); G.audio.click();
        if (!master.vented && !masterF.out) {
          G.S.backdraft = true;
          G.audio.whoosh();
          G.tip('Air is rushing IN under you...', 1.2);
          G.after(1.1, () => {
            G.audio.boom(); G.shake(1.4);
            G.fx.fireball(V(4, 1.3, -1.6), V(0, 0.1, 1), 1); G.fx.dropDebris(V(4, 0, -1.0), 1.2, 12, H);
            const p = G.P.pos; const dz = Math.abs(p.z + 0.6), dx = Math.abs(p.x - 4);
            if (dx < 3.5 && p.z > -1.4 && p.z < 1.5) G.hurt(G.P.crouch ? 42 : 75, 'Backdraft');
            ignite(masterF, 1); master.temp = 760; master.smoke = 1;
            hall.temp = Math.max(hall.temp, 520);
            G.radio('Hale', 'Backdraft! Back out, back out! You opened a starved room without venting it!');
          });
        } else {
          G.radio('Hale', master.vented ? 'Room\'s vented, smoke\'s lifting. Hit that fire.' : 'Room\'s cooling down. Finish it.');
          ignite(masterF, Math.max(masterF.intensity, 0.7));
        }
      },
    });
    const vent = (w) => G.act({
      pos: w.pos.clone().add(w.normal.clone().multiplyScalar(0.9)), r: 1.6, tool: 'axe', when: () => !w.broken, label: 'Break the window to vent the room',
      on: () => {
        G.swing(); G.after(0.25, () => {
          w.breakGlass(G.fx); G.audio.glass();
          master.vented = true; G.S.vented = true;
          for (let i = 0; i < 30; i++) G.fx.spawnSmokeAt(w.pos, w.normal.clone().multiplyScalar(1.5 + Math.random() * 2).add(V((Math.random() - 0.5), 1 + Math.random(), (Math.random() - 0.5))), { size1: 3.5, alpha: 0.75, life: 5 });
          ignite(masterF, 0.75);
          G.radio('Hale', 'Good vent. That room was starved for air. Now it can breathe out, not explode in.');
        });
      },
    });
    vent(winM1); vent(winM2);
    G.act({ pos: V(-4.5, 1.5, -5.9), r: 1.6, tool: 'axe', when: () => !winKid.broken && G.V.found, label: 'Break the window (vent)', on: () => { G.swing(); G.after(0.25, () => { winKid.breakGlass(G.fx); G.audio.glass(); G.house.vent = (G.house.vent || 0) + 1; }); } });

    function ignite(f, v) { G.fx.ignite(f, v); }
    let flashT = 0, flashed = false, warned = false, rollWarned = false, shelfLit = false, delivered = false, condT = 0;
    G.zone({ x1: -20, z1: -20, x2: 20, z2: -5.6, on: () => { if (!G.isDone('walk')) { G.done('walk'); G.radio('Hale', 'Good 360. See those dark windows on the back bedroom? Smoke puffing at the frame? That room\'s ready to backdraft. Vent before entry.'); } } });
    G.zone({ x1: 8, z1: -6, x2: 20, z2: -1, on: () => { if (!G.isDone('walk')) G.tip('Back bedroom window: black and stained, smoke puffing at the frame. Backdraft sign.', 4); } });
    G.level.update = (dt, t) => {
      // smoke and heat model
      const fireSum = sofaF.intensity + chairF.intensity + shelfF.intensity;
      const vent = (G.house.frontOpen ? 0.012 : 0) + (G.house.vent || 0) * 0.01 + (winLiv1.broken ? 0.01 : 0) + (winLiv2.broken ? 0.01 : 0);
      G.house.smoke = Math.max(0.15, Math.min(1, G.house.smoke + (fireSum * 0.006 - vent * (1.2 - fireSum * 0.3)) * dt * 4));
      for (const r of houseRooms) r.smoke = G.house.smoke * (r === living ? 1 : r === kitchen ? 0.85 : 0.95);
      if (master.vented) master.smoke = Math.max(0.35, master.smoke - dt * 0.03);
      const target = 22 + sofaF.intensity * sofaF.heat + chairF.intensity * chairF.heat + shelfF.intensity * shelfF.heat;
      living.temp += (target - living.temp) * Math.min(1, dt * (target > living.temp ? 0.014 : 0.03));
      for (const r of [kitchen, hall, kid, bath]) { const tg = 22 + (living.temp - 22) * heatShare[r.name]; r.temp += (tg - r.temp) * Math.min(1, dt * 0.05); }
      if (master.vented || masterDoor.open > 0.5) { const tg = 22 + masterF.intensity * 420; master.temp += (tg - master.temp) * Math.min(1, dt * 0.06); }
      // fire spread
      if (!shelfLit && t > 110 && chairF.intensity > 0.4) { shelfLit = true; ignite(shelfF, 0.4); G.radio('Hale', 'Fire\'s spreading in that front room. Knock it down!'); }
      // rollover and flashover
      roll.visible = living.temp > 470; roll.material.uniforms.intensity.value = Math.min(1, (living.temp - 470) / 140); roll.material.uniforms.time.value = t;
      if (living.temp > 470 && !rollWarned) { rollWarned = true; G.radio('Hale', 'Fire\'s rolling across the ceiling in the front room! Cool it with short bursts of fog up high, or it\'ll flash!'); }
      if (living.temp > 600 && !flashed) {
        flashT += dt; if (flashT > 2.2) {
          flashed = true; G.S.flashover = true;
          ignite(sofaF, 1); ignite(chairF, 1); ignite(shelfF, 1); living.temp = 900;
          G.audio.boom(); G.shake(0.8); G.fx.fireball(V(-3.5, 1.8, 2.5), V(0, 0.2, 0), 0.6); G.fx.dropDebris(V(-3.5, 0, 2.5), 2.2, 18, H);
          G.radio('Hale', 'FLASHOVER! Get out of that room!');
          winLiv1.breakGlass(G.fx); winLiv2.breakGlass(G.fx);
        }
      } else if (living.temp < 560) flashT = Math.max(0, flashT - dt);
      if (flashed && G.roomOf() === living && living.temp > 700) G.hurt(55 * dt, 'Caught in a flashover');
      // backdraft signs at the hot door
      if (!master.vented && masterDoor.target === 0 && Math.random() < dt * 2.5) {
        const puff = Math.sin(t * 2.2) > 0.3;
        if (puff) G.fx.spawnSmokeAt(V(4 + (Math.random() - 0.5) * 0.8, 0.05 + Math.random() * 2, -1.12), V((Math.random() - 0.5) * 0.3, 0.3, 0.5), { size0: 0.15, size1: 0.9, life: 2, alpha: 0.6, color: new THREE.Color('#2a2218') });
        if (Math.random() < 0.3) for (const w of [winM1, winM2]) G.fx.spawnSmokeAt(w.pos.clone().add(w.normal.clone().multiplyScalar(0.15)).add(V(0, (Math.random() - 0.5), 0)), w.normal.clone().multiplyScalar(0.3).add(V(0, 0.6, 0)), { size0: 0.1, size1: 1.2, life: 2.5, alpha: 0.5, color: new THREE.Color('#3a3026') });
      }
      if (!warned && !master.vented && masterDoor.target === 0 && G.P.pos.distanceTo(V(4, 0, -0.6)) < 2) { warned = true; G.radio('Hale', 'Easy at that bedroom door. Feel it first. If it\'s hot and puffing, don\'t open it till that room is vented from outside.'); }
      // smoke out of the house
      if (Math.random() < dt * 10) {
        const x = (Math.random() - 0.5) * 14, s = Math.random() < 0.5 ? 1 : -1;
        G.fx.spawnSmokeAt(V(x, H + 0.1, s * 5.3), V((Math.random() - 0.5) * 0.4, 1 + Math.random(), s * 0.3), { size1: 3.6, life: 7, alpha: 0.5 * G.house.smoke + 0.1 });
      }
      if (G.house.frontOpen && Math.random() < dt * 8 * G.house.smoke) G.fx.spawnSmokeAt(V(-1.2 + (Math.random() - 0.5) * 0.8, 1.6 + Math.random() * 0.4, 5.2), V(0, 1.2, 1.4), { size1: 3, life: 5, alpha: 0.55 });
      // the boy
      if (!delivered) {
        const sm = G.house.smoke;
        G.V.condition -= dt * (G.V.found ? 0.12 : 0.18 + sm * 0.12);
        condT -= dt;
        if (G.V.condition < 40 && condT <= 0) { condT = 30; G.radio('Medic', 'That child has been in the smoke a long time. Hurry!'); }
        if (G.V.condition <= 0) { G.fail('The boy did not survive. Every second in the smoke counts.'); return; }
        if (G.V.found && !G.isDone('find')) { G.done('find'); G.radio('Hale', 'You found him? Get him out! Fastest way is back the way you came. Follow your hose line.'); }
        const vp = G.V.obj.group.position;
        if (G.V.found && Math.abs(vp.x - 1.8) < 2.6 && vp.z > 7.6 && vp.z < 11.5) {
          delivered = true; G.drop(); G.done('rescue');
          const momN = W.npcs.find(n => n.name === 'Mother'); if (momN) { momN.poseName = 'comfort'; momN.group.position.set(1.75, 0, 9.35); momN.group.rotation.y = 0; }
          G.V.obj.group.visible = false;
          const c2 = MD.makePerson({ outfit: 'pajamas', skin: '#e2b896', hair: '#6b4a2a', shirt: '#4a7ab0', pants: '#2d4f80', height: 1.22, soot: 1, toy: true, footed: true });
          MD.pose(c2, 'lie'); W.add(c2.group, 1.6, 0.8, 10.6, Math.PI / 2); c2.poseName = 'lie'; c2.talk = 0; c2.still = true; W.npcs.push(c2); { const md = W.npcs.find(n => n.name === 'Medic'); if (md) { md.poseName = 'tend'; md.group.position.set(1.9, 0, 11.35); md.group.rotation.y = Math.PI; } } MD.addBlanket(c2, '#2c4a7a'); MD.addOxygen(c2, W.root, V(2.05, 0.92, 9.4));
          G.S.childCondition = Math.round(G.V.condition);
          G.radio('Medic', `I've got him. He's breathing. ${G.V.condition > 50 ? 'He\'s going to make it.' : 'It\'s close, but we\'ve got a pulse.'} Go put that fire out!`);
          G.audio.ding();
        }
      }
      if ([sofaF, chairF, shelfF].every(f => f.out) && !G.isDone('knock')) { G.done('knock'); G.radio('Hale', 'Front room\'s knocked down. Nice job.'); }
      if (masterF.out && !G.isDone('master')) { G.done('master'); G.radio('Hale', 'Back bedroom\'s out.'); }
      if (G.isDone('rescue') && G.isDone('knock') && G.isDone('master') && !G.won) { G.radio('Hale', 'All companies, fire is under control. Probie... good work tonight.'); G.win(); }
    };
  },
  rate(G) {
    let s = 1;
    if ((G.S.childCondition || 0) > 40) s++;
    if (!G.S.backdraft && !G.S.flashover && G.time < 480) s++;
    return Math.min(3, s);
  },
};

// ------------------------------------------------------------ shared scene pieces for the later calls
// Captain, medic with stretcher, ambulance and engine parked out front. Returns the stretcher spot.
function sceneCrew(G, o) {
  const W = G.W;
  const capt = G.npc({ name: 'Hale', outfit: 'turnout', skin: '#d7a67f', hair: '#6b4a2a', gray: 0.45, helmet: '#f2f2f0' }, o.capt[0], o.capt[1], o.capt[2], 'point');
  G.label(capt, 'Captain Hale');
  if (o.medic) {
    const medic = G.npc({ name: 'Medic', outfit: 'instructor', skin: '#8d5a3b', hair: '#111', height: 1.76, female: true, vest: true }, o.medic[0], o.medic[1], o.medic[2], 'stand');
    G.label(medic, 'Medic');
    const st = new THREE.Group();
    const pad = MD.rbox(0.62, 0.12, 2.0, 0.05, MD.mat('#2a3f6a', 0.6)); pad.position.y = 0.82; st.add(pad);
    const fr = MD.rbox(0.66, 0.05, 2.04, 0.02, MD.M.chrome); fr.position.y = 0.74; st.add(fr);
    for (const [x, z] of [[-0.25, -0.85], [0.25, -0.85], [-0.25, 0.85], [0.25, 0.85]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.66, 8), MD.M.chrome); l.position.set(x, 0.38, z); st.add(l); const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12), MD.M.rubber); wh.rotation.z = Math.PI / 2; wh.position.set(x, 0.05, z); st.add(wh); }
    W.add(st, o.stretcher[0], 0, o.stretcher[1], Math.PI / 2); W.solid(st);
    W.add(MD.makeTraumaBag(), o.medic[0] + 0.5, 0, o.medic[1] + 0.4, 0.4);
  }
  if (o.amb) { const amb = MD.makeAmbulance(); W.add(amb, o.amb[0], 0, o.amb[1], o.amb[2]); W.solid(amb); G.ambulance = amb; }
  const eng = MD.makeEngine(); W.add(eng, o.engine[0], 0, o.engine[1], 0); G.engine = eng; G.flashLight(V(o.engine[0] + 5.5, 3, o.engine[1]));
  const op = G.npc({ name: 'Engineer', outfit: 'turnout', skin: '#b07a58', hair: '#2a1a12', helmet: '#151515', tools: false }, o.engine[0] + 2.2, o.engine[1] - 1.95, 0, 'pump'); G.label(op, 'Pump operator');
  W.collider(o.engine[0] - 5.2, o.engine[0] + 5.3, o.engine[1] - 1.3, o.engine[1] + 1.3, 'truck');
  // the hose bed is at the back (the -x end) of the engine
  return V(o.engine[0] - 5.2, 1.1, o.engine[1]);
}
// One-story shell: siding outside, drywall inside, wood floors, gable roof. Openings are per wall.
function houseShell(G, o) {
  const W = G.W, H = o.h || 2.6, [x1, x2, z1, z2] = o.box;
  const side = SURF.siding(o.siding || '#c9d2cf'), dry = SURF.drywall(o.wallColor || '#d9d3c7');
  W.floor(x1, z1, x2, z2, SURF.wood(), 0.012, 2.5);
  const fnd = MD.rbox(x2 - x1 + 0.4, 0.3, z2 - z1 + 0.4, 0.05, SURF.concrete(120, 85)); fnd.position.set((x1 + x2) / 2, -0.14, (z1 + z2) / 2); W.root.add(fnd);
  W.ceiling(x1, z1, x2, z2, H, SURF.ceiling());
  W.wall(x1, z2, x2, z2, { h: H, t: 0.2, inner: dry, outer: side, outerSide: 1, openings: o.front || [] });
  W.wall(x1, z1, x2, z1, { h: H, t: 0.2, inner: dry, outer: side, outerSide: -1, openings: o.back || [] });
  W.wall(x1, z1, x1, z2, { h: H, t: 0.2, inner: dry, outer: side, outerSide: -1, openings: o.left || [] });
  W.wall(x2, z1, x2, z2, { h: H, t: 0.2, inner: dry, outer: side, outerSide: 1, openings: o.right || [] });
  for (const w of o.inner || []) W.wall(w[0], w[1], w[2], w[3], { h: H, t: 0.14, inner: dry, openings: w[4] || [] });
  roofGable(G, x1, x2, z1, z2, H, o.rise || 1.7, 0.5);
  roofTrim(W.root, x1, x2, (z1 + z2) / 2, (z2 - z1) / 2, H, o.rise || 1.7, 0.5, { corners: [[x1 - 0.02, z2 + 0.02], [x2 + 0.02, z2 + 0.02], [x1 - 0.02, z1 - 0.02], [x2 + 0.02, z1 - 0.02]], chimney: o.chimney || null, vents: [(x1 + x2) / 2] });
  return H;
}
// Smoke pouring out at the eaves of a building while it burns.
function eaveSmoke(G, dt, box, H, amount) {
  const [x1, x2, z1, z2] = box;
  if (Math.random() < dt * 9 * amount) {
    const alongX = Math.random() < 0.6, s = Math.random() < 0.5 ? 1 : -1;
    const p = alongX ? V(x1 + Math.random() * (x2 - x1), H + 0.1, s > 0 ? z2 + 0.3 : z1 - 0.3) : V(s > 0 ? x2 + 0.3 : x1 - 0.3, H + 0.1, z1 + Math.random() * (z2 - z1));
    G.fx.spawnSmokeAt(p, V((Math.random() - 0.5) * 0.4, 1 + Math.random(), 0), { size1: 3.4, life: 6.5, alpha: 0.35 + amount * 0.3 });
  }
}

// ------------------------------------------------------------ level 6: kitchen fire, elderly man down
const L6 = {
  id: 'call-kitchen', chapter: 'Engine 3', name: 'Kitchen Fire: Alder Lane',
  sub: '4:52 PM. Cooking fire, caller says her father is still inside.',
  brief: [
    'A pot left on the stove has spread to the cabinets. The daughter got out. Her father, Walter, uses a walker and was in his bedroom at the back.',
    'Stretch a line to the front door, search the back bedrooms, and drag Walter out to the medic. He is heavier than the dummy at the academy, so stay low and keep moving.',
    'Then knock down the kitchen. Breaking the kitchen window lets the smoke out, but it also feeds the fire air, so have water ready.',
  ],
  par: [240, 420],
  build(G) {
    const W = G.W;
    G.env({ sky: 'day', sun: 1.6, ambient: 0.6 });
    W.floor(-70, -60, 70, 60, SURF.grass(), -0.02, 3);
    W.root.add(MD.makeGrassField(-16, 16, -10, 8.8, 1600, [[-6.4, 6.4, -4.4, 4.4], [-1.9, 0.1, 4.4, 8.8]], 31));
    road(G, -60, 60, 11, 17); streetDetail(G, -60, 60, 11, 17); powerLines(G, 19.6, -52, 52);
    sidewalk(G, -60, 60, 9.4, 10.85); sidewalk(G, -60, 60, 17.15, 19);
    const walk = MD.rbox(1.2, 0.1, 5, 0.03, SURF.concrete(165, 86)); walk.position.set(-0.9, 0.05, 6.9); W.root.add(walk);
    for (let i = 0; i < 4; i++) bgHouse(G, -44 + i * 24 + (i > 1 ? 24 : 0), 1, 0, { color: ['#cdbfa8', '#b7c4d0', '#d8cbb4', '#c9d2cf'][i] });
    for (let i = 0; i < 6; i++) bgHouse(G, -45 + i * 18, 28, Math.PI, { brick: i % 2 === 1 });
    for (const [x, z, s] of [[-11, 6, 1.2], [12, 7, 1.1], [-10, -9, 1.3], [11, -8, 1]]) { const t = MD.makeTree((x * 5 + z) | 0, s); W.add(t, x, 0, z); W.collider(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 'prop'); }
    for (const [x, z] of [[-4.6, 4.9], [-3, 4.9], [2.4, 4.9], [4.2, 4.9]]) W.add(MD.makeBush((x * 7) | 0), x, 0, z);
    for (const [px, pz, ry, c] of [[-20, 16, Math.PI, '#5a6066'], [24, 12, 0, '#7a2a24']]) { const pc = MD.makeCar(c); W.add(pc, px, 0, pz, ry); W.solid(pc, 0.05); }

    // house: front (z = 4.4) has the living room on the left and the kitchen on the right, bedrooms behind a hallway
    const box = [-6.4, 6.4, -4.4, 4.4];
    const H = houseShell(G, { box, siding: '#cfc4a8', chimney: [-4, -1.4],
      front: [{ at: 5.5, w: 1.0, h: 2.1 }, { at: 2.0, w: 1.3, h: 1.3, y0: 0.9 }, { at: 9.6, w: 1.2, h: 1.1, y0: 1.1 }],
      back: [{ at: 2.2, w: 1.1, h: 1.2, y0: 0.9 }, { at: 9.8, w: 1.1, h: 1.2, y0: 0.9 }],
      right: [{ at: 6.4, w: 1.0, h: 1.1, y0: 1.1 }],
      inner: [[-6.4, 0, 6.4, 0, [{ at: 5.5, w: 1.2, h: 2.2 }]], [0.4, 0, 0.4, 4.4, [{ at: 2.6, w: 1.4, h: 2.2 }]], [-6.4, -1.2, 6.4, -1.2, [{ at: 2.3, w: 0.92, h: 2.05 }, { at: 6.7, w: 0.82, h: 2.05 }, { at: 10, w: 0.92, h: 2.05 }]], [-1.6, -4.4, -1.6, -1.2], [1.6, -4.4, 1.6, -1.2]] });
    const porch = MD.rbox(3, 0.2, 1.4, 0.05, SURF.concrete(150, 87)); porch.position.set(-0.9, 0.08, 5.2); W.root.add(porch);
    const numSign = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.2), new THREE.MeshStandardMaterial({ map: TX.label(['622'], { bg: '#20252b', fg: '#e8e2d0', w: 256, h: 96 }), roughness: 0.5 })); numSign.position.set(0.5, 2.2, 4.515); W.root.add(numSign);
    W.window(-4.4, 1.55, 4.4, 'x', { w: 1.3, h: 1.3, outSign: 1 });
    const winK = W.window(3.2, 1.65, 4.4, 'x', { w: 1.2, h: 1.1, outSign: 1 });
    const winK2 = W.window(6.4, 1.65, 2.0, 'z', { w: 1.0, h: 1.1, outSign: 1 });
    W.window(-4.2, 1.5, -4.4, 'x', { w: 1.1, h: 1.2, outSign: -1 });
    W.window(3.4, 1.5, -4.4, 'x', { w: 1.1, h: 1.2, outSign: -1 });
    const glowM = new THREE.MeshStandardMaterial({ color: '#3a1a08', emissive: '#ff6a1a', emissiveIntensity: 1.1, roughness: 0.3, transparent: true, opacity: 0.85 });
    winK.obj.userData.glass.material = glowM; winK2.obj.userData.glass.material = glowM;

    // furniture: living room, kitchen with island, two bedrooms and a bathroom
    const sofa = MD.makeSofa('#6a5a7a', 2.1); W.add(sofa, -3.6, 0, 3.4, Math.PI); W.solid(sofa);
    const ctab = MD.makeCoffeeTable(); W.add(ctab, -3.6, 0, 2.0); W.solid(ctab);
    const tv = MD.makeTV(); W.add(tv, -3.6, 0, 0.35); W.solid(tv);
    { const rug = MD.makeRug(2.4, 1.6, '#4a5a6a'); rug.position.set(-3.6, 0.018, 2.1); W.root.add(rug); }
    const lamp = MD.makeLamp(); W.add(lamp, -5.8, 0, 3.8);
    const kit = MD.makeKitchen(3.4); W.add(kit, 3.6, 0, 0.45, 0); W.collider(1.6, 5.6, 0.0, 0.85, 'prop');
    const table = MD.makeTable(); W.add(table, 3.4, 0, 2.9); W.collider(2.5, 4.3, 2.0, 3.8, 'prop');
    const bed = MD.makeBed('#8a7a6a', 1.4); W.add(bed, -4.4, 0, -3.3, 0); W.solid(bed);
    const dres = MD.makeDresser(); W.add(dres, -2.2, 0, -3.9); W.solid(dres);
    const bed2 = MD.makeBed('#5a6a7a', 1.2); W.add(bed2, 4.4, 0, -3.4, 0); W.solid(bed2);
    // Walter's walker, tipped over by the bed
    { const wk = new THREE.Group(); const al = MD.mat('#b8bcc2', 0.3, 0.9);
      for (const [x, z] of [[-0.25, -0.2], [0.25, -0.2], [-0.25, 0.2], [0.25, 0.2]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.82, 8), al); l.position.set(x, 0.41, z); wk.add(l); const tip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), MD.mat('#d8d4cc', 0.7)); tip.position.set(x, 0.02, z); wk.add(tip); }
      for (const z of [-0.2, 0.2]) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.52, 8), al); t.rotation.z = Math.PI / 2; t.position.set(0, 0.8, z); wk.add(t); }
      wk.rotation.set(0, 0.6, Math.PI / 2 - 0.1); wk.position.set(-2.8, 0.25, -2.2); W.root.add(wk); }
    for (const [fx, fy, fz, ry, sd] of [[-1.8, 1.6, 0.08, 0, 7], [-5.4, 1.6, -1.28, Math.PI, 8], [-6.28, 1.55, -2.8, Math.PI / 2, 9]]) { const fr = MD.makeFrame(0.55, 0.42, sd); fr.position.set(fx, fy, fz); fr.rotation.y = ry; W.root.add(fr); }
    { const al = MD.makeSmokeAlarm(); al.group.position.set(0, H, -0.6); W.root.add(al.group); W.on(() => { al.led.material.emissiveIntensity = ((G.time * 4) % 1) < 0.5 ? 3 : 0; }); }

    const front = W.door(-0.9, 4.4, 'x', { exterior: true, w: 1.0, wall: 0.2, color: '#2a4a3a', swing: -1 });
    const bedDoor = W.door(-4.1, -1.2, 'x', { w: 0.92, swing: 1 }); bedDoor.setOpen(0.55); bedDoor.open = 0.55;
    const bathDoor = W.door(0.3, -1.2, 'x', { w: 0.82, swing: 1 }); bathDoor.setOpen(0.7); bathDoor.open = 0.7;
    const bed2Door = W.door(3.6, -1.2, 'x', { w: 0.92, swing: 1 }); bed2Door.setOpen(0.9); bed2Door.open = 0.9;

    const living = W.room({ name: 'living room', minX: -6.4, maxX: 0.4, minZ: 0, maxZ: 4.4, ceiling: H, temp: 120 });
    const kitchen = W.room({ name: 'kitchen', minX: 0.4, maxX: 6.4, minZ: 0, maxZ: 4.4, ceiling: H, temp: 380 });
    const hall = W.room({ name: 'hallway', minX: -6.4, maxX: 6.4, minZ: -1.2, maxZ: 0, ceiling: H, temp: 150 });
    const bedR = W.room({ name: 'Walter\'s bedroom', minX: -6.4, maxX: -1.6, minZ: -4.4, maxZ: -1.2, ceiling: H, temp: 90 });
    const bath = W.room({ name: 'bathroom', minX: -1.6, maxX: 1.6, minZ: -4.4, maxZ: -1.2, ceiling: H, temp: 85 });
    const bed2R = W.room({ name: 'spare bedroom', minX: 1.6, maxX: 6.4, minZ: -4.4, maxZ: -1.2, ceiling: H, temp: 110 });
    const rooms = [living, kitchen, hall, bedR, bath, bed2R];
    G.house = { smoke: 0.7 };

    const stove = G.fx.add({ pos: V(3.0, 1.0, 0.45), radius: 0.55, height: 1.3, intensity: 0.9, toughness: 2.6, regrow: 0.04, room: kitchen, heat: 380, burns: kit, wallMark: { pos: V(3.0, 1.5, 0.085), ry: 0, w: 1.8, h: 2.0 } });
    const cabs = G.fx.add({ pos: V(4.6, 1.9, 0.35), radius: 0.6, height: 0.7, intensity: 0.6, toughness: 2.2, regrow: 0.03, room: kitchen, heat: 220, wallMark: { pos: V(4.6, 1.8, 0.085), ry: 0, w: 1.6, h: 1.4 } });
    const tableF = G.fx.add({ pos: V(3.4, 0.6, 2.9), radius: 0.7, height: 1.0, intensity: 0, toughness: 1.6, regrow: 0.02, room: kitchen, heat: 150, out: true, burns: table });
    const roll = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 4.2), G.flameSheet()); roll.rotation.x = Math.PI / 2; roll.position.set(3.4, H - 0.12, 2.2); roll.visible = false; W.root.add(roll);

    const daughter = G.npc({ name: 'Daughter', outfit: 'casual', skin: '#d8a888', hair: '#5a3a24', shirt: '#7a8a9a', pants: '#2f4a6e', female: true, height: 1.68, phone: false, bag: true, keys: true, style: 'jacket' }, -6.5, 8.6, 0.4, 'frantic');
    G.label(daughter, 'Daughter');
    const dogOwner = G.npc({ outfit: 'casual', skin: '#6a442c', hair: '#111', shirt: '#3a3a3a', pants: '#2b2f3a', height: 1.82, phone: false, cup: false }, 9, 9.4, -2.6, 'stand');
    // a neighbour holding her little girl's hand at the end of the drive
    { const mx = 7.6, mz = 9.9, ry = -2.5, lx = Math.cos(ry), lz = -Math.sin(ry);
      const mum = G.npc({ outfit: 'casual', skin: '#e6c4b0', hair: '#8a5a2a', shirt: '#7a3a4a', pants: '#2f4a6e', female: true, height: 1.66, phone: false, cup: false, bag: false, apron: '#d8b46a' }, mx, mz, ry, 'stand'); mum.holdHand = 'L';
      const girl = G.npc({ outfit: 'casual', skin: '#e6c4b0', hair: '#8a5a2a', shirt: '#c86a8a', pants: '#4a5a8a', female: true, height: 1.12, hairStyle: 'tail', phone: false, plush: '#e8dcd0' }, mx + lx * 0.58, mz + lz * 0.58, ry, 'stand'); girl.holdHand = 'R'; }
    addDog(G, dogOwner, 0.6, 0.5, '#c8a878', { ears: 'up', bandana: '#2a4a8a' });
    const hoseAt = sceneCrew(G, { capt: [-4.8, 11.6, 0.4], medic: [3.4, 8.8, -0.4], stretcher: [2.2, 8.8], amb: [10, 13.2, Math.PI], engine: [-3, 14.2] });
    // a truck firefighter standing by with a pike pole, ready to pull ceiling
    G.npc({ name: 'Kowalski', outfit: 'turnout', skin: '#e0b898', hair: '#6b4a2a', helmet: '#151515', tools: false, pikePole: true }, -6.4, 12.6, 0.3, 'stand');

    const walter = MD.makePerson({ outfit: 'pajamas', skin: '#e0b8a0', hair: '#c8c4bc', shirt: '#8a9aa8', pants: '#4a4a52', height: 1.74, age: 3, build: 1.1, stubble: true, soot: 1, balding: true, glasses: true, hearingAid: true, beard: 'mustache', medicalId: true });
    MD.pose(walter, 'lie'); W.add(walter.group, -3.0, 0, -2.6, -0.4);
    G.victim(walter, { name: 'Walter', pos: V(-3.0, 0, -2.6), weight: 1.35, condition: 100 });

    G.spawn(-6.5, 12.4, -0.6);
    G.P.masked = true; G.P.onAir = true; G.P.tools = ['axe'];
    G.audio.siren(4);
    G.obj('pull', 'Pull the attack line from the engine');
    G.obj('enter', 'Open the front door');
    G.obj('find', 'Search the back bedrooms for Walter');
    G.obj('rescue', 'Drag Walter out to the medic');
    G.obj('knock', 'Knock down the kitchen fire');
    G.obj('vent', 'Vent the kitchen window once you have water on it', { optional: true });
    G.radio('Hale', 'Engine 3 on scene, kitchen fire, one elderly occupant still inside. Probie, line to the front door. Search first, the fire is not going anywhere.');
    G.after(5, () => G.radio('Daughter', 'My dad, Walter! His room is in the back on the left. He can\'t get up on his own!'));

    G.act({ pos: hoseAt.clone(), r: 2.4, when: () => !G.P.hose, label: 'Pull the attack line', on: () => { G.pullLine(hoseAt.clone(), 55); G.done('pull'); } });
    G.feelDoor(front, false);
    G.act({ pos: V(-0.9, 1.1, 5.15), r: 1.4, when: () => front.target === 0 && front.felt, label: 'Open the front door', anim: 'push',
      on: () => { front.setOpen(1); G.audio.click(); G.done('enter'); G.house.frontOpen = true; G.radio('Hale', 'Door\'s open. Bedrooms are down the hall. Stay low, smoke\'s banked down.'); } });
    G.act({ pos: V(3.2, 1.6, 5.3), r: 1.6, tool: 'axe', when: () => !winK.broken, label: 'Break the kitchen window (vent)',
      on: () => { G.swing(); G.after(0.25, () => { winK.breakGlass(G.fx); G.audio.glass(); G.house.vent = true; G.done('vent');
        if (stove.out && cabs.out) G.radio('Hale', 'Good vent. Smoke\'s lifting.');
        else { G.fx.ignite(stove, 1); G.fx.ignite(cabs, 0.9); G.radio('Hale', 'That fire just got a gulp of air. Hit it now!'); } }); } });

    let delivered = false, condT = 0, rollWarned = false, spread = false;
    G.level.update = (dt, t) => {
      const fire = stove.intensity + cabs.intensity + tableF.intensity;
      const vent = (G.house.frontOpen ? 0.01 : 0) + (G.house.vent ? 0.02 : 0);
      G.house.smoke = Math.max(0.12, Math.min(1, G.house.smoke + (fire * 0.006 - vent * (1.2 - fire * 0.3)) * dt * 4));
      for (const r of rooms) r.smoke = G.house.smoke * (r === kitchen ? 1 : r === living ? 0.85 : 0.92);
      const target = 22 + stove.intensity * stove.heat + cabs.intensity * cabs.heat + tableF.intensity * tableF.heat;
      kitchen.temp += (target - kitchen.temp) * Math.min(1, dt * (target > kitchen.temp ? 0.02 : 0.04));
      for (const [r, k] of [[living, 0.35], [hall, 0.45], [bedR, 0.22], [bath, 0.2], [bed2R, 0.3]]) { const tg = 22 + (kitchen.temp - 22) * k; r.temp += (tg - r.temp) * Math.min(1, dt * 0.05); }
      if (!spread && t > 90 && cabs.intensity > 0.4) { spread = true; G.fx.ignite(tableF, 0.5); G.radio('Hale', 'It\'s into the kitchen table now. Don\'t let it get away from you.'); }
      roll.visible = kitchen.temp > 430; roll.material.uniforms.intensity.value = Math.min(1, (kitchen.temp - 430) / 140); roll.material.uniforms.time.value = t;
      if (kitchen.temp > 430 && !rollWarned) { rollWarned = true; G.radio('Hale', 'Fire\'s rolling on the kitchen ceiling. Short bursts of fog up high!'); }
      if (kitchen.temp > 640 && G.roomOf() === kitchen) G.hurt(20 * dt, 'Kitchen fire got too hot');
      eaveSmoke(G, dt, box, H, G.house.smoke);
      if (G.house.frontOpen && Math.random() < dt * 7 * G.house.smoke) G.fx.spawnSmokeAt(V(-0.9 + (Math.random() - 0.5) * 0.8, 1.7, 4.6), V(0, 1.2, 1.3), { size1: 3, life: 5, alpha: 0.5 });
      if (!delivered) {
        G.V.condition -= dt * (G.V.found ? 0.1 : 0.15 + G.house.smoke * 0.1);
        condT -= dt;
        if (G.V.condition < 40 && condT <= 0) { condT = 30; G.radio('Medic', 'He\'s elderly, the smoke will hit him hard. Get him out!'); }
        if (G.V.condition <= 0) { G.fail('Walter did not survive. Search first when someone is reported inside.'); return; }
        if (G.V.found && !G.isDone('find')) { G.done('find'); G.radio('Hale', 'Got him? He\'s heavy. Back out the way you came, follow your line.'); }
        const vp = G.V.obj.group.position;
        if (G.V.found && Math.abs(vp.x - 2.2) < 2.8 && vp.z > 6.4 && vp.z < 10.8) {
          delivered = true; G.drop(); G.done('rescue'); G.V.obj.group.visible = false;
          const w2 = MD.makePerson({ outfit: 'pajamas', skin: '#e0b8a0', hair: '#c8c4bc', shirt: '#8a9aa8', pants: '#4a4a52', height: 1.74, age: 3, build: 1.1, stubble: true, soot: 1, balding: true, glasses: true, hearingAid: true, beard: 'mustache', medicalId: true });
          MD.pose(w2, 'lie'); W.add(w2.group, 2.2, 0.8, 9.6, Math.PI / 2); w2.poseName = 'lie'; w2.talk = 0; w2.still = true; W.npcs.push(w2); { const md = W.npcs.find(n => n.name === 'Medic'); if (md) { md.poseName = 'tend'; md.group.position.set(2.5, 0, 8.85); md.group.rotation.y = 0; } } MD.addBlanket(w2, '#6a6a62'); MD.addOxygen(w2, W.root, V(2.65, 0.92, 8.2));
          const d = W.npcs.find(n => n.name === 'Daughter'); if (d) { d.poseName = 'comfort'; d.group.position.set(2.2, 0.12, 10.35); d.group.rotation.y = Math.PI; }
          G.S.victimCondition = Math.round(G.V.condition);
          G.radio('Medic', `I have him. ${G.V.condition > 50 ? 'He\'s talking to me. Good job.' : 'Weak, but breathing.'} Go put that fire out.`); G.audio.ding();
        }
      }
      if ([stove, cabs, tableF].every(f => f.out) && !G.isDone('knock')) { G.done('knock'); G.radio('Hale', 'Kitchen\'s knocked down.'); }
      if (G.isDone('rescue') && G.isDone('knock') && !G.won) { G.radio('Hale', 'Fire\'s out and Walter\'s with the medics. That\'s how it\'s done.'); G.win(); }
    };
  },
  rate(G) { let s = 1; if ((G.S.victimCondition || 0) > 45) s++; if (G.time < 300 && G.P.health > 60) s++; return Math.min(3, s); },
};

// ------------------------------------------------------------ level 7: detached garage, backdraft risk, exposure
const L7 = {
  id: 'call-garage', chapter: 'Engine 3', name: 'Garage Fire: Birch Court',
  sub: '1:06 AM. Detached garage on fire next to the house.',
  brief: [
    'A closed-up detached garage has been burning a long time. The owners are out and safe.',
    'Smoke puffing around the door and blackened windows mean the garage is starved of air. Opening the door now could cause a backdraft. Vent it from a window first.',
    'The heat is also cooking the side of the house next door. Protect that wall, then force the garage side door and put the fire out.',
  ],
  par: [240, 420],
  build(G) {
    const W = G.W;
    skyNight(G);
    W.floor(-70, -60, 70, 60, SURF.grass(), -0.02, 3);
    road(G, -60, 60, 11, 17); streetDetail(G, -60, 60, 11, 17); powerLines(G, 19.6, -52, 52);
    sidewalk(G, -60, 60, 9.4, 10.85); sidewalk(G, -60, 60, 17.15, 19);
    W.root.add(MD.makeGrassField(-18, 20, -10, 9, 1500, [[-9.2, 1.2, -4.4, 4.4], [4.6, 13.4, -3.4, 9.6], [-5.5, -3.5, 4.4, 9.6]], 47));
    const drive = MD.rbox(5, 0.1, 6.6, 0.03, SURF.concrete(158, 88)); drive.position.set(9, 0.04, 6.3); W.root.add(drive);
    for (let i = 0; i < 6; i++) bgHouse(G, -45 + i * 18, 28, Math.PI, { night: true, brick: i % 2 === 0 });
    for (let i = 0; i < 3; i++) bgHouse(G, -48 + i * 13, 1, 0, { night: true, w: 9, color: ['#b7c4d0', '#d8cbb4', '#c9d2cf'][i] });
    bgHouse(G, 30, 1, 0, { night: true, brick: true });
    for (const [x, z, s] of [[-12, 7, 1.2], [17, 6, 1.1], [3, -9, 1.3]]) { const t = MD.makeTree((x * 3 + z) | 0, s); W.add(t, x, 0, z); W.collider(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 'prop'); }
    streetLights(G, [[-4, 9.6, Math.PI], [20, 18.4, 0]]);

    // the house you have to protect (no entry needed) and the garage beside it
    const hb = [-9, 1, -4.2, 4.2];
    const HH = houseShell(G, { box: hb, siding: '#c9c2b4', front: [{ at: 5, w: 1.0, h: 2.1 }, { at: 2, w: 1.2, h: 1.2, y0: 1.0 }, { at: 8, w: 1.2, h: 1.2, y0: 1.0 }], right: [{ at: 4.2, w: 1.0, h: 1.1, y0: 1.1 }] });
    W.door(-4, 4.2, 'x', { exterior: true, locked: true, w: 1.0, wall: 0.2, color: '#3a2a20', swing: -1 });
    W.window(-7, 1.6, 4.2, 'x', { w: 1.2, h: 1.2, outSign: 1 }); W.window(-1, 1.6, 4.2, 'x', { w: 1.2, h: 1.2, outSign: 1 });
    const sideWin = W.window(1, 1.65, 0, 'z', { w: 1.0, h: 1.1, outSign: 1 });
    const gb = [5, 13, -3, 3], GH = 2.7;
    const gside = SURF.siding('#b8b2a6');
    W.floor(5, -3, 13, 3, SURF.concrete(140, 89), 0.012, 2);
    W.ceiling(5, -3, 13, 3, GH, SURF.drywall('#bdb6aa'));
    W.wall(5, 3, 13, 3, { h: GH, t: 0.18, inner: gside, outer: gside, outerSide: 1, openings: [{ at: 3.3, w: 4.6, h: 2.3 }, { at: 7.1, w: 0.92, h: 2.05 }] });
    W.wall(5, -3, 13, -3, { h: GH, t: 0.18, inner: gside, outer: gside, outerSide: -1 });
    W.wall(5, -3, 5, 3, { h: GH, t: 0.18, inner: gside, outer: gside, outerSide: -1 });
    W.wall(13, -3, 13, 3, { h: GH, t: 0.18, inner: gside, outer: gside, outerSide: 1, openings: [{ at: 2, w: 1.0, h: 0.9, y0: 1.2 }, { at: 4.4, w: 1.0, h: 0.9, y0: 1.2 }] });
    roofGable(G, 5, 13, -3, 3, GH, 1.3, 0.4);
    // closed overhead door: sectional panels with a dark window row, scorched at the top seam
    { const od = new THREE.Group(), pm = MD.mat('#d8d4ca', 0.5, 0.3), n = 4, ph = 2.3 / n;
      for (let i = 0; i < n; i++) { const p = MD.rbox(4.6, ph - 0.02, 0.06, 0.015, pm); p.position.set(0, 2.3 - ph * (i + 0.5), 0); od.add(p);
        for (let k = 0; k < 4; k++) { const r = MD.rbox(0.95, ph * 0.55, 0.02, 0.012, pm); r.position.set(-1.65 + k * 1.1, 2.3 - ph * (i + 0.5), 0.035); od.add(r); } }
      for (let k = 0; k < 4; k++) { const wn = MD.rbox(0.85, ph * 0.4, 0.02, 0.01, MD.mat('#141210', 0.2, 0.1)); wn.position.set(-1.65 + k * 1.1, 2.3 - ph * 0.5, 0.05); od.add(wn); }
      const soot = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.8), new THREE.MeshBasicMaterial({ color: '#0a0806', transparent: true, opacity: 0.45, depthWrite: false })); soot.position.set(0, 2.0, 0.07); od.add(soot);
      od.position.set(8.3, 0, 3.02); W.root.add(od); W.collider(6, 10.6, 2.9, 3.1, 'wall'); }
    const gWin1 = W.window(13, 1.65, -1, 'z', { w: 1.0, h: 0.9, outSign: 1, dark: true });
    const gWin2 = W.window(13, 1.65, 1.4, 'z', { w: 1.0, h: 0.9, outSign: 1, dark: true });
    const sideDoor = W.door(12.1, 3, 'x', { exterior: true, locked: true, hot: true, w: 0.92, wall: 0.18, color: '#6a6a62', swing: -1, name: 'garage side door' });
    // inside: a car, a workbench, shelving, a lawn mower and gas cans
    const car = MD.makeCar('#6a6e70'); W.add(car, 8.2, 0, 0.2, Math.PI / 2); W.solid(car, 0.05);
    const bench = MD.rbox(2.4, 0.08, 0.7, 0.02, MD.M.wood); bench.position.set(11.2, 0.9, -2.5); W.root.add(bench); W.collider(10, 12.4, -2.9, -2.1, 'prop');
    for (const x of [10.1, 12.3]) { const lg = MD.rbox(0.07, 0.9, 0.6, 0.01, MD.M.wood); lg.position.set(x, 0.45, -2.5); W.root.add(lg); }
    for (let k = 0; k < 3; k++) { const can = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.32, 14), MD.mat(k ? '#b0201a' : '#c8a020', 0.5, 0.3)); can.position.set(12.4, 0.16, 0.4 + k * 0.32); W.root.add(can); }
    const shelf = MD.makeBookshelf(); W.add(shelf, 5.5, 0, -1.5, Math.PI / 2); W.solid(shelf);
    const garage = W.room({ name: 'garage', minX: 5, maxX: 13, minZ: -3, maxZ: 3, ceiling: GH, temp: 480, sealed: true, smoke: 1 });

    const carF = G.fx.add({ pos: V(8.2, 0.7, 0.2), radius: 1.0, height: 1.2, intensity: 0.25, toughness: 3.2, regrow: 0, room: garage, heat: 0, burns: car, smokeColor: new THREE.Color('#151413') });
    const benchF = G.fx.add({ pos: V(11.2, 1.1, -2.4), radius: 0.8, height: 1.2, intensity: 0.2, toughness: 2.4, regrow: 0, room: garage, heat: 0 });
    carF.burnT = 40; benchF.burnT = 40;
    // exposure: radiant heat lights the siding on the near corner of the house
    const exposure = G.fx.add({ pos: V(1.15, 1.2, 1.6), radius: 0.55, height: 1.8, intensity: 0, toughness: 1.6, regrow: 0.03, out: true, heat: 0, wallMark: { pos: V(1.11, 1.3, 1.6), ry: Math.PI / 2, w: 1.6, h: 2.2 } });

    const hoseAt = sceneCrew(G, { capt: [2.4, 9.4, 0.5], engine: [0, 14.2] });
    // the rapid intervention team standing by in full gear near the engine, ready to go in if anyone calls a mayday
    G.npc({ name: 'Brooks', outfit: 'turnout', skin: '#6a442c', hair: '#111', helmet: '#151515', pikePole: true }, 6.0, 11.6, -0.4, 'stand');
    G.npc({ name: 'Nguyen', outfit: 'turnout', skin: '#d8b090', hair: '#111', helmet: '#151515', female: true, ritBag: true }, 6.9, 11.2, -0.6, 'stand');
    const owner = G.npc({ name: 'Owner', outfit: 'pajamas', skin: '#8d5a3b', hair: '#1a1210', shirt: '#4a5a4a', pants: '#3a3a42', height: 1.8, robe: '#5a4a3a' }, -6, 8.2, 0.3, 'arms_folded');
    G.label(owner, 'Homeowner');
    G.npc({ outfit: 'casual', skin: '#e2b896', hair: '#a87a3a', shirt: '#6a3a5a', pants: '#2f4a6e', female: true, height: 1.64, babyCarrier: '#5a6a7a', phone: false, cup: false, bag: false }, 16, 9.6, -2.4, 'stand');
    // more of the street out watching: a man with a coffee and a couple standing close together
    G.npc({ outfit: 'casual', skin: '#8d5a3b', hair: '#111', shirt: '#4a4a3a', pants: '#2b2f3a', height: 1.84, cup: true, phone: false, beard: 'beard' }, 17.3, 10.2, -2.5, 'stand');
    G.npc({ outfit: 'casual', skin: '#e6c4b0', hair: '#d8b060', shirt: '#2a5a7a', pants: '#3a3a4a', female: true, height: 1.68, phone: false, hairStyle: 'loose' }, 15.0, 10.7, -2.3, 'arms_folded');
    G.npc({ outfit: 'casual', skin: '#d0a080', hair: '#3a2416', shirt: '#6a2a24', pants: '#2b2f3a', height: 1.8, phone: true }, 14.4, 11.1, -2.2, 'stand');

    G.spawn(-1.5, 12.0, -0.3);
    G.P.masked = true; G.P.onAir = true; G.P.tools = ['axe'];
    G.audio.siren(4);
    G.obj('pull', 'Pull the attack line from the engine');
    G.obj('walk', 'Walk around the garage first (360 size-up)', { optional: true });
    G.obj('expose', 'Protect the house: put out the burning siding');
    G.obj('vent', 'Vent the garage through a side window');
    G.obj('force', 'Force the garage side door');
    G.obj('knock', 'Knock down the fire in the garage');
    G.radio('Hale', 'Engine 3 on scene, detached garage, heavy smoke, no one inside. Look at that door puffing. That garage is starved. Nobody opens it till it\'s vented.');

    G.act({ pos: hoseAt.clone(), r: 2.4, when: () => !G.P.hose, label: 'Pull the attack line', on: () => { G.pullLine(hoseAt.clone(), 60); G.done('pull'); } });
    const vent = (w) => G.act({
      pos: w.pos.clone().add(w.normal.clone().multiplyScalar(0.9)), r: 1.6, tool: 'axe', when: () => !w.broken, label: 'Break the window to vent the garage',
      on: () => { G.swing(); G.after(0.25, () => {
        w.breakGlass(G.fx); G.audio.glass(); garage.vented = true; G.S.vented = true; G.done('vent');
        for (let i = 0; i < 30; i++) G.fx.spawnSmokeAt(w.pos, w.normal.clone().multiplyScalar(1.5 + Math.random() * 2).add(V((Math.random() - 0.5), 1 + Math.random(), (Math.random() - 0.5))), { size1: 3.5, alpha: 0.75, life: 5 });
        G.fx.ignite(carF, 0.7); G.fx.ignite(benchF, 0.6);
        G.radio('Hale', 'Good vent. Now it can breathe out instead of blowing out. Force that side door.'); }); },
    });
    vent(gWin1); vent(gWin2);
    G.feelDoor(sideDoor, true);
    G.forcibleEntry(sideDoor, () => {
      G.done('force');
      if (!garage.vented) {
        G.S.backdraft = true; G.audio.whoosh(); G.tip('Air is rushing IN past you...', 1.2);
        G.after(1.1, () => { G.audio.boom(); G.shake(1.4); G.fx.fireball(V(12.1, 1.3, 2.6), V(0, 0.1, 1), 1);
          const p = G.P.pos; if (Math.abs(p.x - 12.1) < 3 && p.z > 2.4 && p.z < 6.5) G.hurt(G.P.crouch ? 40 : 70, 'Backdraft');
          G.fx.ignite(carF, 1); G.fx.ignite(benchF, 1); garage.temp = 760;
          G.radio('Hale', 'Backdraft! You opened it before it was vented!'); });
      } else G.radio('Hale', 'Door\'s open. Smoke\'s already lifting. Go to work.');
    });

    let exposureLit = false, walkSaid = false;
    G.zone({ x1: 13.6, z1: -8, x2: 22, z2: 3, on: () => { if (!G.isDone('walk')) { G.done('walk'); G.radio('Hale', 'Good 360. Two side windows on this wall. That\'s where we vent.'); } } });
    G.level.update = (dt, t) => {
      if (!exposureLit && t > 25) { exposureLit = true; G.fx.ignite(exposure, 0.7); G.radio('Hale', 'The siding on the house just lit up from the heat! Protect that exposure first!'); }
      if (exposureLit && exposure.out && !G.isDone('expose')) { G.done('expose'); G.radio('Hale', 'House is protected. Now that garage.'); }
      if (exposureLit && !exposure.out && t > 120 && !G.S.exposureSpread) { G.S.exposureSpread = true; sideWin.breakGlass(G.fx); G.fx.ignite(exposure, 1); G.radio('Hale', 'It\'s into the house window! Get water on that wall!'); }
      if (!garage.vented && sideDoor.target === 0 && Math.random() < dt * 2.5) {
        if (Math.sin(t * 2.2) > 0.3) G.fx.spawnSmokeAt(V(12.1 + (Math.random() - 0.5) * 0.8, 0.05 + Math.random() * 2, 3.15), V((Math.random() - 0.5) * 0.3, 0.3, 0.5), { size0: 0.15, size1: 0.9, life: 2, alpha: 0.6, color: new THREE.Color('#2a2218') });
        if (Math.random() < 0.4) G.fx.spawnSmokeAt(V(8.3 + (Math.random() - 0.5) * 4.4, 2.35, 3.15), V(0, 0.4, 0.3), { size0: 0.2, size1: 1.2, life: 2.5, alpha: 0.5, color: new THREE.Color('#3a3026') });
      }
      if (garage.vented || sideDoor.open > 0.5) { const tg = 22 + carF.intensity * 420 + benchF.intensity * 220; garage.temp += (tg - garage.temp) * Math.min(1, dt * 0.06); garage.smoke = Math.max(0.3, garage.smoke - dt * 0.02); }
      eaveSmoke(G, dt, gb, GH, garage.smoke * 0.8);
      if (!walkSaid && !G.isDone('walk') && G.P.pos.distanceTo(V(12.1, 0, 3.8)) < 2.2) { walkSaid = true; G.radio('Hale', 'Feel that door. If it\'s hot and puffing, find a window to vent first.'); }
      if (carF.out && benchF.out && !G.isDone('knock') && (sideDoor.open > 0.5 || garage.vented)) { G.done('knock'); G.radio('Hale', 'Garage is knocked down.'); }
      if (G.isDone('knock') && G.isDone('expose') && !G.won) { G.radio('Hale', 'Fire\'s out and the house is saved. Nice work protecting that exposure.'); G.win(); }
    };
  },
  rate(G) { let s = 1; if (!G.S.backdraft) s++; if (!G.S.exposureSpread && G.time < 300) s++; return Math.min(3, s); },
};

// ------------------------------------------------------------ level 8: apartment corridor, fire in one unit, resident in the next
const L8 = {
  id: 'call-apartment', chapter: 'Engine 3', name: 'Apartment Fire: Cedar Flats',
  sub: '3:31 AM. Fire in unit 2, neighbours say the woman in unit 3 has not come out.',
  brief: [
    'A single-story block of three apartments. Fire is in unit 2 with its door shut. Smoke is filling the shared hallway.',
    'Mrs. Pruitt in unit 3 is in her eighties and has not answered. Her door is locked. Force it, find her and get her out.',
    'Keep the door to unit 2 shut until she is out, then open it with your line ready and knock the fire down. Check unit 1 on the way.',
  ],
  par: [300, 480],
  build(G) {
    const W = G.W;
    skyNight(G);
    W.floor(-70, -60, 70, 60, SURF.grass(), -0.02, 3);
    road(G, -60, 60, 11, 17); streetDetail(G, -60, 60, 11, 17); powerLines(G, 19.6, -52, 52);
    sidewalk(G, -60, 60, 9.4, 10.85); sidewalk(G, -60, 60, 17.15, 19);
    W.root.add(MD.makeGrassField(-22, 22, -12, 9, 1500, [[-14.4, 12.4, -7.4, 2.4], [-17, -13, -1.8, 9.6]], 53));
    const path = MD.rbox(2.4, 0.1, 8, 0.03, SURF.concrete(162, 90)); path.position.set(-15, 0.05, 5.6); W.root.add(path);
    for (let i = 0; i < 6; i++) bgHouse(G, -45 + i * 18, 28, Math.PI, { night: true, brick: i % 2 === 1 });
    for (const [x, z, s] of [[-20, 6, 1.2], [15, 6, 1.1], [0, -12, 1.3]]) { const t = MD.makeTree((x + z * 3) | 0, s); W.add(t, x, 0, z); W.collider(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 'prop'); }
    const dump = MD.makeDumpster(); W.add(dump, 16, 0, -2, Math.PI / 2); W.solid(dump);
    streetLights(G, [[-8, 9.6, Math.PI], [14, 18.4, 0]]);

    // building: brick outside. Hallway runs along the front (z -1..1.2 inside, x -14..12); units behind it to the south
    const H = 2.6, brick = SURF.brick(), dry = SURF.drywall('#d6d0c2'), dryU = SURF.drywall('#cfd6d0');
    W.floor(-14, -7, 12, 2, SURF.wood(), 0.012, 2.5);
    W.floor(-14, -1, 12, 1.2, SURF.carpet([110, 60, 52]), 0.016, 2);
    const fnd = MD.rbox(26.4, 0.3, 9.4, 0.05, SURF.concrete(120, 91)); fnd.position.set(-1, -0.14, -2.5); W.root.add(fnd);
    W.ceiling(-14, -7, 12, 2, H, SURF.ceiling());
    W.wall(-14, 2, 12, 2, { h: H, t: 0.24, inner: dry, outer: brick, outerSide: 1, openings: [{ at: 6, w: 1.2, h: 1.2, y0: 1.0 }, { at: 18, w: 1.2, h: 1.2, y0: 1.0 }] });
    W.wall(-14, -7, 12, -7, { h: H, t: 0.24, inner: dryU, outer: brick, outerSide: -1, openings: [{ at: 4, w: 1.1, h: 1.2, y0: 0.9 }, { at: 13, w: 1.1, h: 1.2, y0: 0.9 }, { at: 22, w: 1.1, h: 1.2, y0: 0.9 }] });
    W.wall(-14, -7, -14, 2, { h: H, t: 0.24, inner: dry, outer: brick, outerSide: -1, openings: [{ at: 7.5, w: 1.1, h: 2.1 }] });
    W.wall(12, -7, 12, 2, { h: H, t: 0.24, inner: dry, outer: brick, outerSide: 1 });
    W.wall(-14, -1, 12, -1, { h: H, t: 0.14, inner: dry, openings: [{ at: 4.4, w: 0.92, h: 2.05 }, { at: 13.0, w: 0.92, h: 2.05 }, { at: 21.6, w: 0.92, h: 2.05 }] });
    W.wall(-5.4, -7, -5.4, -1, { h: H, t: 0.18, inner: dryU });
    W.wall(3.2, -7, 3.2, -1, { h: H, t: 0.18, inner: dryU });
    // a flat roof with a parapet and a rooftop unit
    { const rf = MD.rbox(26.6, 0.25, 9.6, 0.04, SURF.concrete(90, 92)); rf.position.set(-1, H + 0.12, -2.5); W.root.add(rf);
      for (const [cx, cz, w, d] of [[-1, 2.25, 26.6, 0.2], [-1, -7.25, 26.6, 0.2], [-14.25, -2.5, 0.2, 9.6], [12.25, -2.5, 0.2, 9.6]]) { const pp = MD.rbox(w, 0.5, d, 0.03, brick); pp.position.set(cx, H + 0.45, cz); W.root.add(pp); }
      const rtu = MD.makeCondenser(); rtu.scale.setScalar(1.6); W.add(rtu, 4, H + 0.24, -3); }
    // entry canopy, unit numbers and mailboxes inside the door
    { const can = MD.rbox(0.2, 0.08, 2.0, 0.03, MD.mat('#2a2c2e', 0.5, 0.4)); can.position.set(-14.6, 2.4, 0.5); can.scale.x = 6; W.root.add(can); }
    for (const [x, n] of [[-9.6, '1'], [-1.0, '2'], [7.6, '3']]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), new THREE.MeshStandardMaterial({ map: TX.label([n], { bg: '#c4a050', fg: '#1a1a12', w: 64, h: 64 }), roughness: 0.4, metalness: 0.5 })); pl.position.set(x + 0.7, 1.6, -0.92); W.root.add(pl); }
    { const mb = MD.rbox(0.6, 0.5, 0.12, 0.02, MD.mat('#8a8c8e', 0.35, 0.8)); mb.position.set(-12.6, 1.3, 1.08); W.root.add(mb); }
    const winsF = [W.window(-8, 1.6, 2, 'x', { w: 1.2, h: 1.2, outSign: 1 }), W.window(4, 1.6, 2, 'x', { w: 1.2, h: 1.2, outSign: 1 })];
    W.window(-10, 1.5, -7, 'x', { w: 1.1, h: 1.2, outSign: -1 });
    const win2 = W.window(-1, 1.5, -7, 'x', { w: 1.1, h: 1.2, outSign: -1 });
    W.window(8, 1.5, -7, 'x', { w: 1.1, h: 1.2, outSign: -1 });
    win2.obj.userData.glass.material = new THREE.MeshStandardMaterial({ color: '#3a1a08', emissive: '#ff6a1a', emissiveIntensity: 1.2, roughness: 0.3, transparent: true, opacity: 0.85 });

    const entry = W.door(-14, 0.5, 'z', { exterior: true, w: 1.1, wall: 0.24, color: '#3a4a5a', swing: 1 }); entry.setOpen(1); entry.open = 1;
    const u1 = W.door(-9.6, -1, 'x', { w: 0.92, swing: -1, name: 'unit 1 door' });
    const u2 = W.door(-1.0, -1, 'x', { w: 0.92, swing: -1, hot: true, name: 'unit 2 door' });
    const u3 = W.door(7.6, -1, 'x', { w: 0.92, swing: -1, locked: true, name: 'unit 3 door' });
    const hallR = W.room({ name: 'hallway', minX: -14, maxX: 12, minZ: -1, maxZ: 2, ceiling: H, temp: 170 });
    const unit1 = W.room({ name: 'unit 1', minX: -14, maxX: -5.4, minZ: -7, maxZ: -1, ceiling: H, temp: 60 });
    const unit2 = W.room({ name: 'unit 2', minX: -5.4, maxX: 3.2, minZ: -7, maxZ: -1, ceiling: H, temp: 520, sealed: true, smoke: 1 });
    const unit3 = W.room({ name: 'unit 3', minX: 3.2, maxX: 12, minZ: -7, maxZ: -1, ceiling: H, temp: 110 });
    G.house = { smoke: 0.75 };

    // furniture in each unit
    const sofa1 = MD.makeSofa('#4a5a6a', 2.0); W.add(sofa1, -11, 0, -5.8, 0); W.solid(sofa1);
    const tv1 = MD.makeTV(); W.add(tv1, -11, 0, -1.6, Math.PI); W.solid(tv1);
    const sofa2 = MD.makeSofa('#7a5a3a', 2.1); W.add(sofa2, -1.0, 0, -5.8, 0); W.solid(sofa2);
    const shelf2 = MD.makeBookshelf(); W.add(shelf2, 2.7, 0, -4, -Math.PI / 2); W.solid(shelf2);
    const chair3 = MD.makeSofa('#8a6a7a', 0.95); W.add(chair3, 10.6, 0, -5.6, -Math.PI / 4); W.solid(chair3);
    const bed3 = MD.makeBed('#b8a8c8', 1.4); W.add(bed3, 5.2, 0, -5.4, 0); W.solid(bed3);
    const lamp3 = MD.makeLamp(); W.add(lamp3, 11.2, 0, -6.4);
    { const rug = MD.makeRug(2.2, 1.5, '#6a3a3a'); rug.position.set(8.6, 0.018, -4); W.root.add(rug); }
    for (const [fx, fz, sd] of [[-12, -6.88, 11], [6.6, -6.88, 12], [9.8, -6.88, 13]]) { const fr = MD.makeFrame(0.5, 0.4, sd); fr.position.set(fx, 1.6, fz); W.root.add(fr); }

    const f2a = G.fx.add({ pos: V(-1.0, 0.5, -5.8), radius: 1.0, height: 1.6, intensity: 0.3, toughness: 3, regrow: 0, room: unit2, heat: 0, burns: sofa2, wallMark: { pos: V(-1.0, 1.3, -6.88), ry: 0, w: 2.8, h: 2.4 } });
    const f2b = G.fx.add({ pos: V(2.7, 0.7, -4), radius: 0.5, height: 1.5, intensity: 0.2, toughness: 1.8, regrow: 0, room: unit2, heat: 0, burns: shelf2 });
    f2a.burnT = 30; f2b.burnT = 30;

    const hoseAt = sceneCrew(G, { capt: [-17.4, 7.6, 0.6], medic: [-8, 7.4, -0.3], stretcher: [-9.4, 7.6], amb: [-2, 13.2, Math.PI], engine: [-14, 14.2] });
    for (const [x, z, sh, f] of [[-20, 8.6, '#7a3a2a', false], [-21, 7.6, '#3a5a7a', true], [-19.2, 9.4, '#4a4a4a', false]]) G.npc({ outfit: 'casual', skin: f ? '#e2b896' : '#8d5a3b', hair: f ? '#a87a3a' : '#111', shirt: sh, pants: '#2b2f3a', female: f, height: f ? 1.62 : 1.8, towel: x === -20 ? '#e8e2d6' : undefined, petCarrier: x === -19.2 ? '#8a9aa8' : undefined, earmuffs: x === -21 ? '#f0e4ec' : undefined }, x, z, 0.6, 'stand');
    // a police officer holding the tenants back from the building, arms out
    G.npc({ name: 'Officer', outfit: 'instructor', police: true, skin: '#e2b896', hair: '#6b4a2a', female: true, height: 1.72, stopwatch: false, glasses: false, hairStyle: 'bun', hiVis: true }, -19.2, 7.4, -1.3, 'hold_back');
    // a tenant who lost everything sitting on the kerb with her face in her hands
    { const sitter = G.npc({ outfit: 'pajamas', skin: '#e6c4b0', hair: '#7a4a2a', shirt: '#6a8a7a', pants: '#3a4a4a', female: true, height: 1.66, shawl: 'foil', hairStyle: 'loose' }, -22.8, 10.8, -1.4, 'sit_curb'); sitter.noTears = true;
      // a neighbour kneeling beside her, a hand reaching to her shoulder
      G.npc({ outfit: 'casual', skin: '#8d5a3b', hair: '#111', shirt: '#7a6a4a', pants: '#2b2f3a', female: true, height: 1.7, phone: false, cup: false, style: 'puffer', puffer: '#7a1e2a', hairStyle: 'bun' }, -22.15, 11.55, -2.5, 'kneel'); }
    // a tenant pacing up and down the pavement on a phone call
    { const pacer = G.npc({ outfit: 'casual', skin: '#c58c66', hair: '#2a1a12', shirt: '#4a5a6a', pants: '#2b2f3a', height: 1.8, phone: true, cup: false, style: 'hoodie' }, -17.6, 9.0, 0, 'pace');
      { const c = G.W.colliders[G.W.colliders.length - 1]; if (c && c.tag === 'npc') c.active = false; }
      pacer.talkT = 0; let dir = 1, pz = 9.0;
      pacer.group.userData.dynamic = true;
      G.W.on(dt => { pz += dir * dt * 0.85; if (pz > 12.2) { pz = 12.2; dir = -1; } if (pz < 8.6) { pz = 8.6; dir = 1; } pacer.group.position.z = pz; const want = dir > 0 ? 0 : Math.PI; pacer.group.rotation.y += (want - pacer.group.rotation.y) * Math.min(1, dt * 5); pacer.walkPh = (pacer.walkPh || 0) + dt * 5.2; pacer.talk = 0.4 + Math.sin((G.time || 0) * 0.7) * 0.2; }); }
    // tenants who got out of the building in their nightclothes, blankets round their shoulders
    G.npc({ outfit: 'pajamas', skin: '#c58c66', hair: '#2a1a12', shirt: '#5a6a8a', pants: '#3a4a6a', height: 1.78, shawl: '#6a6a72', mug: '#3a5a7a' }, -21.6, 9.6, -2.0, 'stand');
    G.npc({ outfit: 'pajamas', skin: '#e0b8a0', hair: '#c8c4bc', gray: 0.9, age: 3, shirt: '#b89aa8', pants: '#7a6a7a', female: true, height: 1.6, robe: '#9aa8b8', slippers: '#d8c8d0', hairStyle: 'bun', cane: true }, -20.6, 10.3, -2.2, 'stand');
    G.npc({ outfit: 'pajamas', skin: '#8d5a3b', hair: '#111', shirt: '#7a4a3a', pants: '#3a3a3a', female: true, height: 1.68, shawl: '#9a2e2a', hairStyle: 'braids', mug: '#e8dcc8' }, -22.4, 8.4, -1.8, 'stand');

    const pruitt = MD.makePerson({ outfit: 'pajamas', skin: '#e6c4b0', hair: '#d8d4cc', shirt: '#c8a8c8', pants: '#8a7a9a', female: true, height: 1.58, age: 3, soot: 1, robe: '#e8d8e0', glasses: '#6a3a5a', curlers: true, gray: 1, hairStyle: 'loose' });
    MD.pose(pruitt, 'lie'); W.add(pruitt.group, 8.2, 0, -2.4, 0.3);
    G.victim(pruitt, { name: 'Mrs. Pruitt', pos: V(8.2, 0, -2.4), weight: 0.95, condition: 100 });

    G.spawn(-15.5, 11.4, 0.2);
    G.P.masked = true; G.P.onAir = true; G.P.tools = ['axe'];
    G.audio.siren(4);
    G.obj('pull', 'Pull the attack line from the engine');
    G.obj('check1', 'Check unit 1', { optional: true });
    G.obj('force', 'Force the door to unit 3');
    G.obj('find', 'Find Mrs. Pruitt in unit 3');
    G.obj('rescue', 'Get Mrs. Pruitt out to the medic');
    G.obj('knock', 'Open unit 2 with your line ready and knock down the fire');
    G.radio('Hale', 'Engine 3 on scene, apartment building, fire in unit 2, possible occupant in unit 3. Probie, stretch into the hallway. Get unit 3 first. Keep unit 2 shut.');

    G.act({ pos: hoseAt.clone(), r: 2.4, when: () => !G.P.hose, label: 'Pull the attack line', on: () => { G.pullLine(hoseAt.clone(), 75); G.done('pull'); } });
    G.act({ pos: V(-9.6, 1.1, -0.3), r: 1.3, when: () => u1.target === 0, label: 'Open unit 1 and check it', anim: 'push',
      on: () => { u1.setOpen(1); G.audio.click(); G.after(1.5, () => { G.done('check1'); G.radio('Hale', 'Unit 1 clear? Good. Close it behind you if you can, keep the smoke out.'); }); } });
    G.act({ pos: V(-9.6, 1.1, -0.3), r: 1.3, when: () => u1.target === 1 && G.isDone('check1'), label: 'Close unit 1', anim: 'pull', on: () => { u1.setOpen(0); G.audio.click(); } });
    G.feelDoor(u2, true);
    G.feelDoor(u3, false);
    G.forcibleEntry(u3, () => { G.done('force'); G.radio('Hale', 'You\'re in. Search low, she could be anywhere. Start near the door.'); });
    G.act({ pos: V(-1.0, 1.1, -0.35), r: 1.3, when: () => u2.target === 0, label: 'Open unit 2', anim: 'push',
      on: () => {
        u2.setOpen(1); G.audio.click(); G.S.u2Opened = true;
        G.fx.ignite(f2a, 0.9); G.fx.ignite(f2b, 0.6); unit2.temp = Math.max(unit2.temp, 600);
        G.fx.fireball(V(-1.0, 1.9, -1.4), V(0, 0.1, 1), 0.35); G.audio.whoosh();
        if (!G.isDone('rescue')) { G.S.earlyOpen = true; hallR.temp = Math.max(hallR.temp, 420); G.house.smoke = 1; G.radio('Hale', 'You opened unit 2 with someone still in unit 3! Heat and smoke are pouring into the hallway!'); }
        else G.radio('Hale', 'Door\'s open, fire\'s venting into the hall. Hit it hard, stay low.');
      } });

    let delivered = false, condT = 0;
    G.level.update = (dt, t) => {
      const open2 = u2.open > 0.4;
      const fire = f2a.intensity + f2b.intensity;
      const vent = (winsF[0].broken ? 0.01 : 0) + (winsF[1].broken ? 0.01 : 0) + 0.004;
      G.house.smoke = Math.max(0.2, Math.min(1, G.house.smoke + ((open2 ? fire * 0.012 : 0.002) - vent * 1.2) * dt * 4));
      hallR.smoke = G.house.smoke; unit1.smoke = G.house.smoke * (u1.open > 0.4 ? 0.8 : 0.3); unit3.smoke = G.house.smoke * (u3.open > 0.4 ? 0.85 : 0.55);
      if (open2) { const tg = 22 + f2a.intensity * 520 + f2b.intensity * 200; unit2.temp += (tg - unit2.temp) * Math.min(1, dt * 0.06); unit2.smoke = Math.max(0.4, unit2.smoke - dt * 0.01); const th = 40 + (unit2.temp - 22) * 0.45; hallR.temp += (th - hallR.temp) * Math.min(1, dt * 0.05); }
      else if (Math.random() < dt * 2) G.fx.spawnSmokeAt(V(-1.0 + (Math.random() - 0.5) * 0.8, 0.05 + Math.random() * 2, -0.88), V((Math.random() - 0.5) * 0.3, 0.3, 0.5), { size0: 0.15, size1: 0.9, life: 2, alpha: 0.55, color: new THREE.Color('#2a2218') });
      if (Math.random() < dt * 6 * fire) G.fx.spawnSmokeAt(V(-1 + (Math.random() - 0.5), 1.8, -7.4), V(0, 1.2, -0.8), { size1: 3, life: 6, alpha: 0.5 });
      if (Math.random() < dt * 5 * G.house.smoke) G.fx.spawnSmokeAt(V(-14.4, 1.9, 0.5 + (Math.random() - 0.5) * 0.8), V(-1.2, 1.1, 0), { size1: 3, life: 5, alpha: 0.45 });
      if (!delivered) {
        G.V.condition -= dt * (G.V.found ? 0.1 : 0.12 + unit3.smoke * 0.12 + (G.S.earlyOpen ? 0.15 : 0));
        condT -= dt;
        if (G.V.condition < 40 && condT <= 0) { condT = 30; G.radio('Medic', 'She\'s been breathing that smoke a long time. Hurry!'); }
        if (G.V.condition <= 0) { G.fail('Mrs. Pruitt did not survive. Get to the trapped resident first, and keep the fire door shut.'); return; }
        if (G.V.found && !G.isDone('find')) { G.done('find'); G.radio('Hale', 'You have her? Out the front door, follow your line.'); }
        const vp = G.V.obj.group.position;
        if (G.V.found && Math.abs(vp.x + 9.4) < 3 && vp.z > 5.2 && vp.z < 9.8) {
          delivered = true; G.drop(); G.done('rescue'); G.V.obj.group.visible = false;
          const p2 = MD.makePerson({ outfit: 'pajamas', skin: '#e6c4b0', hair: '#d8d4cc', shirt: '#c8a8c8', pants: '#8a7a9a', female: true, height: 1.58, age: 3, soot: 1, robe: '#e8d8e0', glasses: '#6a3a5a', curlers: true, gray: 1, hairStyle: 'loose' });
          MD.pose(p2, 'lie'); W.add(p2.group, -9.4, 0.8, 8.4, Math.PI / 2); p2.poseName = 'lie'; p2.talk = 0; p2.still = true; W.npcs.push(p2); { const md = W.npcs.find(n => n.name === 'Medic'); if (md) { md.poseName = 'tend'; md.group.position.set(-9.8, 0, 7.6); md.group.rotation.y = 0; } } MD.addBlanket(p2, '#9a2e2a'); MD.addOxygen(p2, W.root, V(-8.95, 0.92, 7.2));
          G.S.victimCondition = Math.round(G.V.condition);
          G.radio('Medic', `I have her. ${G.V.condition > 50 ? 'She\'s asking about her cat. She\'s going to be fine.' : 'Weak pulse, but she\'s breathing.'} Go get that fire.`); G.audio.ding();
        }
      }
      if (open2 && f2a.out && f2b.out && !G.isDone('knock')) { G.done('knock'); G.radio('Hale', 'Unit 2 is knocked down.'); }
      if (G.isDone('rescue') && G.isDone('knock') && !G.won) { G.radio('Hale', 'Fire\'s out, everyone\'s accounted for. Good door control tonight, probie.'); G.win(); }
    };
  },
  rate(G) { let s = 1; if (!G.S.earlyOpen && (G.S.victimCondition || 0) > 45) s++; if (G.time < 360 && G.P.health > 55) s++; return Math.min(3, s); },
};

export const LEVELS = [L1, L2, L3, L4, L5, L6, L7, L8];
