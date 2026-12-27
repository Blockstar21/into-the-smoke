// Model builders: people, first-person gear, fire engine, car, furniture and props.
// Everything is built from rounded, lathed and extruded shapes so nothing reads as a box.
import * as THREE from 'three';
import { gfxPatch, foliageFrag, MOBILE } from './gfx.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as TX from './textures.js';
import * as PPL from './people.js';

const matCache = new Map();
export function mat(color, rough = 0.7, metal = 0, extra = {}) {
  const key = color + '|' + rough + '|' + metal + '|' + Object.keys(extra).map(k => {
    const v = extra[k];
    return k + ':' + (v && v.isTexture ? v.uuid : v && v.isColor ? v.getHexString() : String(v));
  }).join(',');
  if (!matCache.has(key)) {
    const M = extra.physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
    const o = { color, roughness: rough, metalness: metal, ...extra };
    delete o.physical;
    // rim light on everything made here; skin also gets the light subsurface scattering pass
    const sc = extra.sheenColor && extra.sheenColor.isColor ? extra.sheenColor.getHexString() : '';
    // reflective trim (the yellow and silver bands on turnout gear, vests and helmets) gets the retroreflective pass
    const retro = (color === '#d9e04a' || color === '#cfd3d6') && extra.emissive !== undefined;
    matCache.set(key, gfxPatch(new M(o), sc === 'ffc0a8' || sc === 'ffb59a', retro));
  }
  return matCache.get(key);
}

// A stuffed, puffy box for cushions, mattresses and pillows: the faces bulge out and the
// edges pull in, with a few soft wrinkles.
export function softBox(w, h, d, r, material, puff = 0.03, seed = 1) {
  const geo = new RoundedBoxGeometry(w, h, d, 5, Math.max(0.004, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)));
  const pos = geo.attributes.position, hx = w / 2, hy = h / 2, hz = d / 2;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = x / hx, ny = y / hy, nz = z / hz;
    const fx = Math.max(0, 1 - nx * nx), fy = Math.max(0, 1 - ny * ny), fz = Math.max(0, 1 - nz * nz);
    const wr = Math.sin(x * 23 + seed) * Math.sin(z * 19 + seed * 2) * 0.12;
    y += Math.sign(y) * puff * fx * fz * (1 + wr);
    z += Math.sign(z) * puff * 0.55 * fx * fy;
    x += Math.sign(x) * puff * 0.55 * fz * fy;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, material); m.castShadow = m.receiveShadow = true; return m;
}

export function rbox(w, h, d, r, material, seg = 3) {
  r = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, seg, Math.max(r, 0.002)), material);
  m.castShadow = m.receiveShadow = true;
  return m;
}
function mesh(geo, material, shadow = true) {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = m.receiveShadow = shadow;
  return m;
}
function at(obj, x, y, z, rx = 0, ry = 0, rz = 0) {
  obj.position.set(x, y, z); obj.rotation.set(rx, ry, rz); return obj;
}
function lathe(points, segs = 24) {
  return new THREE.LatheGeometry(points.map(p => new THREE.Vector2(p[0], p[1])), segs);
}
function capsule(r, len, material, segs = 12) {
  return mesh(new THREE.CapsuleGeometry(r, len, 6, segs), material);
}
function sphere(r, material, ws = 20, hs = 14) { return mesh(new THREE.SphereGeometry(r, ws, hs), material); }
function cyl(rt, rb, h, material, segs = 20) { return mesh(new THREE.CylinderGeometry(rt, rb, h, segs), material); }

// ---------------------------------------------------------------- materials
export const M = {
  get skin() { return mat('#c58c66', 0.55, 0, { physical: true, sheen: 0.4, sheenColor: new THREE.Color('#ffb59a') }); },
  get chrome() { return mat('#e6e8ec', 0.18, 1); },
  get steel() { return mat('#8a8f96', 0.35, 0.9); },
  get black() { return mat('#121212', 0.6, 0); },
  get rubber() { return mat('#161616', 0.85, 0); },
  get glass() { return mat('#22303a', 0.05, 0.1, { physical: true, transparent: true, opacity: 0.55, clearcoat: 1 }); },
  get leather() { return mat('#1e1a17', 0.65, 0, { physical: true, sheen: 0.3 }); },
  get reflect() { return mat('#d9e04a', 0.35, 0.3, { emissive: '#3a3b10', emissiveIntensity: 0.6 }); },
  get silverTape() { return mat('#cfd3d6', 0.25, 0.7, { emissive: '#222', emissiveIntensity: 0.4 }); },
  get turnout() { const t = TX.turnoutShell(1); return mat('#ffffff', 0.92, 0, { physical: true, map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, aoMap: t.aoMap, sheen: 0.25, sheenColor: new THREE.Color('#ffe8b8') }); },
  get turnoutWorn() { const t = TX.turnoutShell(2, 173); return mat('#ffffff', 0.94, 0, { physical: true, map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, aoMap: t.aoMap, sheen: 0.2, sheenColor: new THREE.Color('#ffe8b8') }); },
  get turnoutDark() { const t = TX.fabric([60, 56, 50], 62); return mat('#ffffff', 0.9, 0, { map: t.map, normalMap: t.normalMap }); },
  get engineRed() { const fl = TX.paintFlake(); return mat('#a50d12', 0.32, 0.25, { physical: true, clearcoat: 1, clearcoatRoughness: 0.08, normalMap: fl.normalMap, normalScale: new THREE.Vector2(0.12, 0.12), roughnessMap: fl.roughnessMap }); },
  get wood() { return mat('#6e4a2e', 0.6, 0); },
};

// ---------------------------------------------------------------- people
// A jointed person. opts.outfit: 'pajamas' | 'turnout' | 'instructor' | 'casual'.
// Press soft folds into a lathe-built garment: bands of wrinkles around chosen heights.
function clothFolds(geo, bands, amt = 0.006) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), a = Math.atan2(z, x);
    let k = 0;
    for (const [cy, w, s2] of bands) { const d = (y - cy) / w; if (Math.abs(d) < 1) k += (1 - d * d) * s2 * (Math.sin(y * 160 + Math.sin(a * 3) * 2) * 0.6 + Math.sin(a * 7 + y * 40) * 0.4); }
    if (k) { const l = Math.hypot(x, z) || 1; pos.setXYZ(i, x + (x / l) * k * amt, y, z + (z / l) * k * amt); }
  }
  geo.computeVertexNormals(); return geo;
}

const CONTACT_GEO = new THREE.PlaneGeometry(1, 1);
let contactM = null;
function contactMat() { return contactM || (contactM = new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: TX.contactShadow(), transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); }
export function makePerson(opts = {}) {
  if (PPL.PEOPLE.ready && !opts.dummy && !opts.oldBody && !globalThis.OLD_PEOPLE) return makePersonMH(opts);
  const o = Object.assign({ outfit: 'casual', skin: '#c58c66', hair: '#2b1d14', shirt: '#4a6b8a', pants: '#2d3440', height: 1.78, helmet: '#151515', female: false }, opts);
  const skin = mat(o.skin, 0.55, 0, { physical: true, sheen: 0.35, sheenColor: new THREE.Color('#ffc0a8') });
  let shirtM, pantsM, shoeM;
  // cloth with real weave: woven shirts, twill uniforms, denim jeans, printed knit pajamas
  const cloth = (hex, kind, seed = 61) => {
    const c = new THREE.Color(hex), rgb = [c.r * 255 | 0, c.g * 255 | 0, c.b * 255 | 0];
    if (kind === 'denim') { const d = TX.denim(hex); return mat('#ffffff', 0.85, 0, { map: d.map, normalMap: d.normalMap }); }
    if (kind === 'satin') return mat(hex, 0.32, 0, { physical: true, sheen: 1, sheenRoughness: 0.35, sheenColor: new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), 0.55), clearcoat: 0.15 });
    if (kind === 'plaid') { const d = TX.flannelPlaid(hex); return mat('#ffffff', 0.95, 0, { physical: true, map: d.map, normalMap: d.normalMap, sheen: 0.7, sheenColor: new THREE.Color('#ffffff') }); }
    if (kind === 'pj') { const d = TX.pajamaPrint(hex); return mat('#ffffff', 0.92, 0, { physical: true, map: d.map, normalMap: d.normalMap, sheen: 0.5, sheenColor: new THREE.Color('#ffffff') }); }
    const f = TX.fabric(rgb, seed); f.map.repeat.set(4, 4); f.normalMap.repeat.set(4, 4); if (f.aoMap) f.aoMap.repeat.set(4, 4);
    return mat('#ffffff', 0.86, 0, { physical: true, map: f.map, normalMap: f.normalMap, aoMap: f.aoMap, aoMapIntensity: 0.8, sheen: kind === 'knit' ? 0.5 : 0.2, sheenColor: new THREE.Color('#ffffff') });
  };
  if (o.outfit === 'turnout') { shirtM = o.worn ? M.turnoutWorn : M.turnout; pantsM = M.turnoutWorn; shoeM = M.rubber; }
  else if (o.outfit === 'recruit') { shirtM = cloth('#20304a', 'knit', 70); pantsM = M.turnout; shoeM = M.rubber; }
  else if (o.outfit === 'instructor') { shirtM = cloth('#1f2a3c', 'twill', 63); pantsM = cloth('#1c222d', 'twill', 64); shoeM = M.leather; }
  else if (o.outfit === 'pajamas' && o.soot) { shirtM = cloth(o.shirt, 'pj'); pantsM = cloth(o.pants, 'pj'); shirtM.color.set('#8a847e'); pantsM.color.set('#8a847e'); shoeM = skin; }
  else if (o.outfit === 'pajamas') { shirtM = o.height < 1.4 ? cloth(o.shirt, 'pj') : o.female && (o.age ?? 1) < 3 ? cloth(o.shirt, 'satin') : cloth(o.shirt, 'knit', 65); pantsM = o.height < 1.4 ? cloth(o.pants, 'pj') : !o.female ? cloth(o.pants, 'plaid') : (o.age ?? 1) < 3 ? cloth(o.pants, 'satin') : cloth(o.pants, 'knit', 66); shoeM = skin; }
  else { shirtM = cloth(o.shirt, 'knit', 67); pantsM = /3a|2f|2d|2b/.test(o.pants) ? cloth('#2f4a6e', 'denim') : cloth(o.pants, 'twill', 68); shoeM = mat('#3a2a20', 0.6); }

  const s = o.height / 1.78;
  const root = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = 0.95 * s; root.add(hips);
  // body build varies person to person (slim to heavy), from their look so it stays the same each load
  const hsh = [...(o.skin + o.hair + o.shirt + o.pants + o.height)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 9973, 7) / 9973;
  // some people who came out at night threw on grey joggers: soft knit trousers gathered into ribbed cuffs at the ankle, with a drawstring at the waist
  const joggers = o.outfit === 'casual' && o.height >= 1.4 && (o.joggers ?? (!o.day && (hsh * 13) % 1 < 0.3));
  if (joggers) pantsM = cloth(['#7a7a7e', '#4a4a52', '#2a2e3a'][Math.floor(hsh * 37) % 3], 'knit', 71);
  const build = o.build ?? (o.height < 1.4 ? 0.95 : 0.9 + hsh * 0.24);
  const bulk = (o.outfit === 'turnout' ? 1.22 : 1) * build;
  const shoulderW = o.female ? 0.92 : 1.04;
  let capParts = null;
  let soleGlow = null;

  // pelvis
  const pelvis = mesh(lathe([[0, -0.1], [0.14, -0.08], [0.17, 0], [0.16, 0.1], [0, 0.12]], 20), pantsM);
  pelvis.scale.set(bulk, 1, 0.72 * bulk); hips.add(pelvis);

  const spine = new THREE.Group(); spine.position.y = 0.1; hips.add(spine);
  const torsoPts = o.female
    ? [[0, -0.02], [0.15, 0], [0.14, 0.12], [0.15, 0.28], [0.17, 0.4], [0.16, 0.48], [0.08, 0.53], [0, 0.54]]
    : [[0, -0.02], [0.15, 0], [0.145, 0.12], [0.16, 0.28], [0.185, 0.42], [0.17, 0.5], [0.08, 0.54], [0, 0.55]];
  if (build > 1.04) { torsoPts[2][0] += (build - 1.04) * 0.5; torsoPts[3][0] += (build - 1.04) * 0.25; }
  const torso = mesh(clothFolds(lathe(torsoPts, 32), [[0.06, 0.08, 1.2], [0.42, 0.06, 0.7]]), shirtM);
  torso.scale.set(bulk, 1, 0.62 * bulk); spine.add(torso);
  if (o.outfit === 'turnout') {
    for (const y of [0.06, 0.34]) {
      const band = mesh(new THREE.TorusGeometry(0.168 * bulk, 0.018, 6, 30), M.reflect);
      band.rotation.x = Math.PI / 2; band.scale.set(1, 0.64, 1); band.position.y = y; spine.add(band);
    }
    // SCBA cylinder and harness
    // carbon-wrapped cylinder on a moulded backplate, valve and gauge at the bottom, strap band across it
    const ct = TX.airCylinder();
    const tank = mesh(lathe([[0, -0.29], [0.04, -0.285], [0.075, -0.26], [0.085, -0.22], [0.085, 0.2], [0.075, 0.25], [0.045, 0.28], [0, 0.29]], 28), mat('#ffffff', 0.3, 0.1, { physical: true, map: ct.map, normalMap: ct.normalMap, clearcoat: 0.9, clearcoatRoughness: 0.2 }));
    at(tank, 0, 0.27, -0.21); spine.add(tank);
    const plateShape = new THREE.Shape(); plateShape.moveTo(-0.1, -0.24); plateShape.quadraticCurveTo(-0.13, 0, -0.11, 0.24); plateShape.quadraticCurveTo(0, 0.29, 0.11, 0.24); plateShape.quadraticCurveTo(0.13, 0, 0.1, -0.24); plateShape.quadraticCurveTo(0, -0.28, -0.1, -0.24);
    const plate = mesh(new THREE.ExtrudeGeometry(plateShape, { depth: 0.02, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 14 }), mat('#1a1b1d', 0.55, 0.1));
    at(plate, 0, 0.27, -0.13 * bulk); plate.position.z = -0.115 * bulk - 0.02; spine.add(plate);
    const band = mesh(new THREE.TorusGeometry(0.088, 0.008, 6, 24), mat('#202020', 0.6)); band.rotation.x = Math.PI / 2; at(band, 0, 0.32, -0.21); spine.add(band);
    const buckleB = mesh(new THREE.TorusGeometry(0.012, 0.004, 6, 4), M.chrome); buckleB.scale.set(1.3, 0.9, 1); buckleB.rotation.z = Math.PI / 4; at(buckleB, 0, 0.32, -0.3, 0, 0, Math.PI / 4); spine.add(buckleB);
    const valve = cyl(0.026, 0.03, 0.05, M.chrome); at(valve, 0, -0.04, -0.21); spine.add(valve);
    const hand = mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 14), mat('#202020', 0.6)); at(hand, 0.03, -0.045, -0.21); hand.rotation.y = Math.PI / 2; spine.add(hand);
    const gauge = cyl(0.018, 0.018, 0.012, mat('#202020', 0.4, 0.3)); gauge.rotation.x = Math.PI / 2; at(gauge, -0.035, -0.045, -0.24); spine.add(gauge);
    const gf = mesh(new THREE.CircleGeometry(0.014, 14), mat('#f0f0e8', 0.2, 0, { emissive: '#5a8a40', emissiveIntensity: 0.3 })); at(gf, -0.035, -0.045, -0.247); gf.rotation.y = Math.PI; spine.add(gf);
    // waist belt with buckle
    const belt = mesh(new THREE.TorusGeometry(0.172 * bulk, 0.014, 6, 30), M.black); belt.rotation.x = Math.PI / 2; belt.scale.set(1, 0.66, 1); belt.position.y = -0.02; spine.add(belt);
    const bk = mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 4), M.chrome); bk.scale.set(1.35, 0.95, 1); bk.rotation.z = Math.PI / 4; at(bk, 0, -0.02, 0.118 * bulk, 0, 0, Math.PI / 4); spine.add(bk);
    for (const sx of [-0.09, 0.09]) {
      const strap = mesh(new THREE.TorusGeometry(0.15, 0.016, 6, 24, Math.PI), M.black);
      strap.rotation.set(0, Math.PI / 2, 0); strap.scale.set(1, 1.3, 0.9); at(strap, sx, 0.32, -0.02); strap.rotation.y = Math.PI / 2; spine.add(strap);
    }
    // tall stand-up storm collar, open at the throat, dark lining inside, and a throat tab buckled across the gap
    const colPts = [[0.1, 0], [0.109, 0.035], [0.108, 0.085], [0.103, 0.13], [0.099, 0.135]].map(([r, y]) => new THREE.Vector2(r, y));
    const colG = new THREE.LatheGeometry(colPts, 26, 0.42, Math.PI * 2 - 0.84);
    const cM = M.turnout.clone(); cM.side = THREE.DoubleSide;
    const collar = mesh(colG, cM); at(collar, 0, 0.49, 0); collar.scale.z = 0.8; spine.add(collar);
    const lin = mesh(new THREE.LatheGeometry(colPts.map(v => new THREE.Vector2(v.x - 0.004, v.y)), 26, 0.42, Math.PI * 2 - 0.84), mat('#1c1a18', 0.95, 0, { side: THREE.BackSide })); at(lin, 0, 0.49, 0); lin.scale.z = 0.8; spine.add(lin);
    const tab = mesh(new THREE.CylinderGeometry(0.106, 0.106, 0.034, 14, 1, true, -0.5, 1.0), cM); at(tab, 0, 0.555, 0.004); tab.scale.z = 0.82; spine.add(tab);
    const tabEnd = mesh(new THREE.CylinderGeometry(0.108, 0.108, 0.026, 6, 1, true, 0.18, 0.3), mat('#2a2826', 0.9, 0, { side: THREE.DoubleSide })); at(tabEnd, 0, 0.555, 0.004); tabEnd.scale.z = 0.82; spine.add(tabEnd);
    // coat skirt that hangs over the hips, with its own band at the hem
    const skirt = mesh(lathe([[0.2, -0.3], [0.196, -0.2], [0.186, -0.08], [0.172, 0.02]], 26), M.turnout); skirt.scale.set(bulk * 0.98, 1, 0.66 * bulk); spine.add(skirt);
    skirt.material = skirt.material.clone(); skirt.material.side = THREE.DoubleSide;
    for (const [y, m] of [[-0.25, M.reflect], [-0.265, M.silverTape], [-0.28, M.reflect]]) { const b = mesh(new THREE.CylinderGeometry(0.197 * bulk, 0.199 * bulk, 0.014, 26, 1, true), m); b.position.y = y; b.scale.z = 0.66; spine.add(b); }
    // storm flap down the front, following the curve of the coat, with chrome hook-and-dee clasps
    const fpts = torsoPts.slice(1, 6).map(([r, y]) => new THREE.Vector2(r + 0.012, y)); fpts.unshift(new THREE.Vector2(torsoPts[1][0] + 0.012, -0.13));
    const rAtF = y => { for (let k = 0; k < fpts.length - 1; k++) { const a0 = fpts[k], a1 = fpts[k + 1]; if (y >= a0.y && y <= a1.y) return a0.x + (a1.x - a0.x) * (y - a0.y) / (a1.y - a0.y); } return fpts[fpts.length - 1].x; };
    const flap = mesh(new THREE.LatheGeometry(fpts, 8, -0.05, 0.38), M.turnout); flap.scale.set(bulk, 1, 0.62 * bulk); spine.add(flap);
    for (let i = 0; i < 4; i++) {
      // each closure is a chrome D-ring on one side and a sprung hook on the other, clipped through it
      const cy = 0.42 - i * 0.14, r = rAtF(cy) + 0.004, cx = Math.sin(0.33) * r * bulk, cz = Math.cos(0.33) * r * 0.62 * bulk;
      const dee = mesh(new THREE.TorusGeometry(0.011, 0.0025, 5, 14, Math.PI), M.chrome); dee.position.set(cx, cy, cz); dee.rotation.set(0, 0.5, -Math.PI / 2); spine.add(dee);
      const hook = mesh(new THREE.CapsuleGeometry(0.0035, 0.022, 3, 6), M.chrome); hook.position.set(cx - 0.012, cy, cz + 0.002); hook.rotation.set(0, 0.5, Math.PI / 2); spine.add(hook);
    }
    // bellows pockets with flaps
    for (const sx of [-1, 1]) {
      // soft padded bellows pocket with a domed flap and a reflective strip across it, instead of a hard block
      const pk = mesh(new THREE.CapsuleGeometry(0.05, 0.035, 6, 14), M.turnout); pk.scale.set(1.1, 1, 0.34); at(pk, sx * 0.12, -0.12, 0.112 * bulk, 0, -sx * 0.35); spine.add(pk);
      const pf = mesh(new THREE.CapsuleGeometry(0.02, 0.085, 4, 12), M.turnout); pf.rotation.set(0.12, -sx * 0.35, Math.PI / 2); pf.scale.set(1, 1, 0.55); pf.position.set(sx * 0.12, -0.055, 0.118 * bulk); spine.add(pf);
      const ps = mesh(new THREE.CapsuleGeometry(0.004, 0.085, 2, 6), M.reflect); ps.rotation.set(0.12, -sx * 0.35, Math.PI / 2); ps.position.set(sx * 0.12, -0.06, 0.118 * bulk + 0.011); spine.add(ps);
    }
    // the officer also carries the thermal imaging camera, hanging on a strap at the chest: a rugged yellow body with rubber bumpers, a lens facing out and a glowing screen on top
    if (o.helmet === '#f2f2f0' && !o.worn) {
      const tg = new THREE.Group(); tg.position.set(0.04, 0.17, 0.13 * bulk + 0.06); tg.rotation.x = 0.15; spine.add(tg);
      const yel = mat('#e8b818', 0.5, 0, { physical: true, clearcoat: 0.3 }), rub = mat('#1a1a1a', 0.9);
      const tb = mesh(new THREE.CapsuleGeometry(0.045, 0.05, 6, 14), yel); tb.scale.set(1.25, 1, 0.75); tg.add(tb);
      for (const sy of [-1, 1]) { const bmp = mesh(new THREE.TorusGeometry(0.05, 0.01, 6, 18), rub); bmp.scale.set(1.15, 1, 0.75); bmp.rotation.x = Math.PI / 2; bmp.position.y = sy * 0.04; tg.add(bmp); }
      const lensT = mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.02, 16), rub); lensT.rotation.x = Math.PI / 2; lensT.position.set(0, 0, 0.042); tg.add(lensT);
      const glassT = mesh(new THREE.CircleGeometry(0.016, 16), new THREE.MeshPhysicalMaterial({ color: '#1a1020', roughness: 0.05, clearcoat: 1, metalness: 0.5 }), false); glassT.position.z = 0.053; tg.add(glassT);
      const scrT = mesh(new THREE.PlaneGeometry(0.06, 0.045), new THREE.MeshBasicMaterial({ map: TX.glow(), color: '#ff8a3a' }), false); scrT.rotation.x = -Math.PI / 2 + 0.3; scrT.position.set(0, 0.075, -0.005); tg.add(scrT);
      const lan = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.07, 0), new THREE.Vector3(-0.03, 0.14, -0.02), new THREE.Vector3(-0.08, 0.26, -0.06)]), 16, 0.005, 5), mat('#2a2a2a', 0.8)); tg.add(lan);
    }
    // the officer in charge wears a command vest over the coat: a white mesh vest with reflective bands and COMMAND lettered across the front
    if (o.helmet === '#f2f2f0' && !o.worn) {
      const cv = mat('#eeeeea', 0.75, 0, { physical: true, sheen: 0.4, side: THREE.DoubleSide });
      const vestC = mesh(lathe([[0.206, 0.05], [0.204, 0.16], [0.214, 0.3], [0.228, 0.4], [0.17, 0.48]], 30), cv); vestC.scale.set(bulk, 1, 0.7 * bulk); spine.add(vestC);
      for (const y of [0.12, 0.26]) { const b = mesh(new THREE.CylinderGeometry(0.2075 * bulk, 0.2065 * bulk, 0.016, 30, 1, true), M.silverTape); b.scale.z = 0.705; b.position.y = y; spine.add(b); }
      const cmdT = TX.label(['COMMAND'], { w: 512, h: 96, fg: '#f4f4f0', bg: '#b01818', weight: 800 });
      const cmd = mesh(new THREE.CylinderGeometry(0.2135 * bulk, 0.2135 * bulk, 0.045, 16, 1, true, -0.55, 1.1), new THREE.MeshStandardMaterial({ map: cmdT, roughness: 0.6, side: THREE.DoubleSide }), false); cmd.scale.z = 0.72; cmd.position.y = 0.19; spine.add(cmd);
      const cmdF = TX.label(['CMD'], { w: 128, h: 48, fg: '#f4f4f0', bg: '#b01818', weight: 800 });
      const cf = mesh(new THREE.PlaneGeometry(0.06, 0.022), new THREE.MeshStandardMaterial({ map: cmdF, roughness: 0.6 }), false); cf.position.set(0.08, 0.37, 0.158 * bulk); cf.rotation.y = 0.35; spine.add(cf);
    }
    // PASS motion alarm clipped to the right shoulder strap: a small rounded black unit with two green status LEDs that blink
    {
      const pass = new THREE.Group(); pass.position.set(-0.09, 0.3, 0.13 * bulk); pass.rotation.x = -0.15;
      const pb = mesh(new THREE.CapsuleGeometry(0.018, 0.03, 4, 10), mat('#18181a', 0.5)); pb.scale.set(1, 1, 0.55); pass.add(pb);
      const bump = sphere(0.009, mat('#d8b020', 0.5), 8, 6); bump.scale.set(1, 1, 0.5); bump.position.set(0, 0.01, 0.008); pass.add(bump);
      const ledM = new THREE.MeshStandardMaterial({ color: '#103010', emissive: '#30ff60', emissiveIntensity: 0.2 });
      for (const sx of [-1, 1]) { const led = sphere(0.0032, ledM, 6, 4); led.position.set(sx * 0.008, -0.016, 0.009); pass.add(led); }
      spine.add(pass); spine.userData.passLed = ledM;
    }
    // radio strap across the chest, radio holster and lapel mic
    // tooled leather radio strap with a brass buckle and keeper
    const rlt = TX.leather();
    const strapM = mat('#5a2e18', 0.55, 0, { physical: true, normalMap: rlt.normalMap, sheen: 0.3, sheenColor: new THREE.Color('#a06a40'), clearcoat: 0.25 });
    const strap = mesh(new THREE.TorusGeometry(0.2, 0.012, 6, 36, Math.PI * 0.9), strapM); strap.rotation.set(0, 0, -0.95); strap.scale.set(1, 1.1, 0.7); strap.scale.z *= 1; at(strap, 0.02, 0.24, 0.0); spine.add(strap);
    { const sb = mesh(new THREE.TorusGeometry(0.014, 0.003, 4, 4), mat('#c4a050', 0.3, 1)); sb.rotation.set(0, 0, Math.PI / 4); at(sb, 0.12, 0.38, 0.1); spine.add(sb); }
    const radio = mesh(new THREE.CapsuleGeometry(0.028, 0.075, 6, 14), mat('#1b1c1e', 0.45, 0.2)); radio.scale.set(1.08, 1, 0.62); at(radio, -0.17, 0.02, 0.07, 0, 0.4); spine.add(radio);
    const ant = cyl(0.006, 0.004, 0.09, M.black); at(ant, -0.185, 0.13, 0.065); spine.add(ant);
    // radio details: channel and volume knobs on top, an orange emergency button, a glowing channel display and speaker grille
    {
      const rg = new THREE.Group(); at(rg, -0.17, 0.02, 0.07, 0, 0.4); spine.add(rg);
      const kM = mat('#2a2a2c', 0.5, 0.2);
      const k1 = mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.014, 12), kM); k1.position.set(0.012, 0.072, 0); rg.add(k1);
      const k2 = mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.01, 10), kM); k2.position.set(-0.012, 0.07, 0.004); rg.add(k2);
      const eb = sphere(0.0065, mat('#ff6a10', 0.45), 8, 6); eb.scale.y = 0.6; eb.position.set(-0.014, 0.068, -0.008); rg.add(eb);
      const lcd = mesh(new THREE.PlaneGeometry(0.036, 0.016), new THREE.MeshStandardMaterial({ color: '#0a1408', emissive: '#7aff9a', emissiveIntensity: 0.55, roughness: 0.2 }), false); lcd.position.set(0, 0.035, 0.0185); rg.add(lcd);
      const grM = mat('#0a0a0a', 0.7);
      if (DETAIL.v >= 1) for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 4; gx++) { const d = mesh(new THREE.CircleGeometry(0.0022, 6), grM, false); d.position.set(-0.012 + gx * 0.008, -0.01 - gy * 0.008, 0.0182); rg.add(d); }
    }
    const mic = mesh(new THREE.CapsuleGeometry(0.018, 0.026, 5, 12), M.black); mic.scale.set(1.1, 1, 0.65); at(mic, 0.1, 0.43, 0.11, -0.2); spine.add(mic);
    // right-angle flashlight on the left chest
    const light = mesh(new THREE.CapsuleGeometry(0.02, 0.06, 6, 12), mat('#e0a51a', 0.4, 0.1)); light.scale.set(1.1, 1, 0.9); at(light, -0.09, 0.33, 0.12); spine.add(light);
    const lightHead = mesh(new THREE.CylinderGeometry(0.019, 0.017, 0.026, 16), mat('#e0a51a', 0.4, 0.1)); at(lightHead, -0.09, 0.36, 0.13, Math.PI / 2); spine.add(lightHead);
    const lens = cyl(0.016, 0.016, 0.01, mat('#fff7d0', 0.1, 0, { emissive: '#fff0b0', emissiveIntensity: 0.6 })); at(lens, -0.09, 0.36, 0.142, Math.PI / 2); spine.add(lens);
    // the coat's built-in drag rescue loop: a red webbing handle tucked out at the back of the collar, so a downed firefighter can be grabbed and pulled
    { const drd = mat('#b01818', 0.7, 0, { physical: true, sheen: 0.3 });
      const loopD = mesh(new THREE.TorusGeometry(0.035, 0.008, 5, 16, Math.PI), drd); loopD.scale.set(1, 1.3, 0.5); loopD.position.set(0, 0.545, -0.14 * bulk); loopD.rotation.x = -0.35; spine.add(loopD);
      const tabD = mesh(new THREE.CapsuleGeometry(0.012, 0.03, 3, 8), drd); tabD.rotation.z = Math.PI / 2; tabD.scale.z = 0.4; tabD.position.set(0, 0.53, -0.138 * bulk); spine.add(tabD); }
    // flash hood bunched around the neck, ready to pull up under the helmet
    if (!o.masked) {
      const hoodM = mat('#2a2826', 0.95, 0, { physical: true, sheen: 0.6, sheenColor: new THREE.Color('#6a6660') });
      const hood = mesh(clothFolds(lathe([[0.066, 0.48], [0.082, 0.5], [0.09, 0.53], [0.08, 0.565], [0.062, 0.58]], 24), [[0.53, 0.04, 2.2]], 0.006), hoodM);
      hood.scale.z = 0.9; spine.add(hood); spine.userData.hood = hood;
    }
    // SCBA facepiece hanging on its strap at the chest, with the low-pressure hose looping to the regulator
    if (!o.masked) {
      const fp = new THREE.Group();
      const rubber = mat('#1c1c1e', 0.55, 0, { physical: true, clearcoat: 0.3 });
      const seal = mesh(new THREE.TorusGeometry(0.068, 0.012, 8, 28), rubber); seal.scale.set(0.85, 1.15, 1); fp.add(seal);
      const lens = mesh(new THREE.SphereGeometry(0.085, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.32), new THREE.MeshPhysicalMaterial({ color: '#c8d4dc', roughness: 0.08, transmission: 0.0, transparent: true, opacity: 0.45, clearcoat: 1 }), false);
      lens.rotation.x = Math.PI / 2; lens.scale.set(0.82, 1.12, 0.6); lens.position.z = -0.045; fp.add(lens);
      const regPort = cyl(0.026, 0.03, 0.03, rubber, 16); regPort.rotation.x = Math.PI / 2; regPort.position.set(0, -0.06, 0.02); fp.add(regPort);
      const ring = mesh(new THREE.TorusGeometry(0.027, 0.004, 6, 16), M.chrome); ring.position.set(0, -0.06, 0.036); fp.add(ring);
      for (const sx of [-1, 1]) { const vm = cyl(0.012, 0.012, 0.01, rubber, 10); vm.rotation.z = Math.PI / 2; vm.position.set(sx * 0.05, -0.04, 0.0); fp.add(vm); }
      fp.position.set(0.02, 0.15, 0.17 * bulk); fp.rotation.set(-0.25, 0, 0.12); spine.add(fp); spine.userData.mask = fp;
      const neckStrap = mesh(new THREE.TorusGeometry(0.11, 0.005, 4, 20, Math.PI), M.black); neckStrap.position.set(0.01, 0.33, 0.07); neckStrap.rotation.set(-0.5, 0, Math.PI); neckStrap.scale.set(0.9, 1.4, 1); spine.add(neckStrap);
      const lp = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.02, 0.09, 0.19 * bulk), new THREE.Vector3(0.1, -0.02, 0.18 * bulk), new THREE.Vector3(0.17, 0.05, 0.12 * bulk), new THREE.Vector3(0.19, 0.25, 0.05)]), 24, 0.011, 8), rubber);
      spine.add(lp); spine.userData.lpHose = lp;
    }
    // a flathead axe hanging head-up in a belt scabbard on the right hip, and a coiled webbing strap on the left
    if (o.tools !== false) {
      const ax = new THREE.Group();
      const fiberA = mat('#d9b326', 0.35, 0, { physical: true, clearcoat: 0.7, clearcoatRoughness: 0.2 });
      ax.add(mesh(lathe([[0.014, 0], [0.017, 0.02], [0.016, 0.5], [0.017, 0.74], [0.02, 0.8], [0.016, 0.84]], 10), fiberA));
      const agp = mesh(lathe([[0.019, 0], [0.02, 0.02], [0.019, 0.2], [0.017, 0.22]], 10), M.rubber); agp.position.y = 0.02; ax.add(agp);
      const hs = new THREE.Shape(); hs.moveTo(-0.07, 0.035); hs.lineTo(0.06, 0.05); hs.quadraticCurveTo(0.12, 0.06, 0.175, 0.105); hs.lineTo(0.185, -0.085); hs.quadraticCurveTo(0.12, -0.04, 0.06, -0.02); hs.lineTo(-0.07, -0.005);
      const ah = mesh(new THREE.ExtrudeGeometry(hs, { depth: 0.02, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.006, bevelSegments: 2 }), mat('#a8121a', 0.45, 0.35, { physical: true, clearcoat: 0.4 }));
      ah.position.set(0, 0.765, -0.01); ax.add(ah);
      const es = new THREE.Shape(); es.moveTo(0.16, 0.098); es.lineTo(0.185, 0.105); es.lineTo(0.195, -0.09); es.lineTo(0.17, -0.078);
      const ae = mesh(new THREE.ExtrudeGeometry(es, { depth: 0.008, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.006, bevelSegments: 1 }), mat('#c9ced4', 0.25, 1)); ae.position.set(0, 0.765, -0.004); ax.add(ae);
      ax.position.set(0.215 * bulk, -0.8, 0.02); ax.rotation.set(0, Math.PI / 2 + 0.2, 0.06); spine.add(ax);
      const scab = mesh(new THREE.TorusGeometry(0.03, 0.009, 6, 14), M.leather); scab.rotation.x = Math.PI / 2; scab.position.set(0.215 * bulk, -0.07, 0.02); spine.add(scab);
      const web = mesh(new THREE.TorusGeometry(0.045, 0.014, 6, 18), mat('#c4842a', 0.85)); web.position.set(-0.2 * bulk, -0.12, 0.03); web.rotation.y = Math.PI / 2; web.scale.set(1, 1.3, 1); spine.add(web);
      const web2 = mesh(new THREE.TorusGeometry(0.038, 0.012, 6, 18), mat('#b8761e', 0.85)); web2.position.set(-0.205 * bulk, -0.13, 0.03); web2.rotation.set(0.3, Math.PI / 2, 0); web2.scale.set(1, 1.25, 1); spine.add(web2);
    }
    // shoulder reinforcement patches where the SCBA straps rub, in darker leather-look material
    for (const sx of [-1, 1]) { const pad = mesh(new THREE.SphereGeometry(0.1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.35), M.turnoutDark); at(pad, sx * 0.13, 0.43, 0); pad.scale.set(0.9, 0.5, 0.8); pad.rotation.z = -sx * 0.5; spine.add(pad); }
    // drag-rescue strap loop at the back of the collar
    const drd = mesh(new THREE.TorusGeometry(0.03, 0.007, 6, 14, Math.PI), mat('#a11d1d', 0.7)); at(drd, 0, 0.52, -0.08); drd.rotation.x = 0.3; spine.add(drd);
    // silver stripe in the middle of each yellow reflective band, like real triple trim
    for (const y of [0.06, 0.34]) { const mid = mesh(new THREE.TorusGeometry(0.169 * bulk, 0.007, 4, 30), M.silverTape); mid.rotation.x = Math.PI / 2; mid.scale.set(1, 0.64, 1); mid.position.y = y; spine.add(mid); }
    // sleeve cuff wristlets (dark knit) are added on the arms; a small carabiner on the coat
    const cara = mesh(new THREE.TorusGeometry(0.012, 0.003, 6, 12), M.chrome); at(cara, 0.15, -0.02, 0.09); cara.scale.y = 1.5; spine.add(cara);
    // reflective lettering block on the back below the cylinder
    // curved reflective name panel across the lower back, lettered like real gear (a generic word, no department)
    {
      const lt = TX.label(['FIREFIGHTER'], { w: 512, h: 96, fg: '#1a1a12', bg: '#d8e85a', weight: 800 });
      const panelM = new THREE.MeshStandardMaterial({ map: lt, roughness: 0.45, emissive: new THREE.Color('#3a4a00'), emissiveIntensity: 0.3, side: THREE.DoubleSide });
      const panel = mesh(new THREE.CylinderGeometry(0.152 * bulk + 0.004, 0.155 * bulk + 0.004, 0.06, 20, 1, true, Math.PI - 0.75, 1.5), panelM);
      panel.scale.z = 0.62 / 1; panel.position.y = -0.06; spine.add(panel);
      if (o.name) {
        // the firefighter's own name on a second strip, hanging from the coat hem
        const nt = TX.label([String(o.name).toUpperCase().slice(0, 10)], { w: 256, h: 64, fg: '#d8e85a', bg: '#161616', weight: 800 });
        const strip = mesh(new THREE.CylinderGeometry(0.2 * bulk + 0.004, 0.2 * bulk + 0.004, 0.045, 18, 1, true, Math.PI - 0.55, 1.1), new THREE.MeshStandardMaterial({ map: nt, roughness: 0.5, side: THREE.DoubleSide }));
        strip.scale.z = 0.66; strip.position.y = -0.2; spine.add(strip);
      }
    }
  } else if (o.outfit === 'recruit') {
    // academy recruit: navy t-shirt lettered ACADEMY on the back, red suspenders holding up turnout pants
    // hard drills show: darker sweat patches soaking through the tee down the chest, between the shoulder blades and under the arms
    { const sw = new THREE.MeshStandardMaterial({ color: '#0e1624', roughness: 0.45, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      const front = mesh(new THREE.CylinderGeometry(0.1705 * bulk, 0.1695 * bulk, 0.16, 12, 1, true, -0.28, 0.56), sw, false); front.scale.set(1, 1, 0.665); front.position.y = 0.3; spine.add(front);
      const backS = mesh(new THREE.CylinderGeometry(0.1705 * bulk, 0.1695 * bulk, 0.2, 12, 1, true, Math.PI - 0.32, 0.64), sw, false); backS.scale.set(1, 1, 0.665); backS.position.y = 0.36; spine.add(backS);
      for (const sx of [-1, 1]) { const pit = mesh(new THREE.CylinderGeometry(0.171 * bulk, 0.17 * bulk, 0.08, 8, 1, true, sx * Math.PI / 2 - 0.22, 0.44), sw, false); pit.scale.set(1, 1, 0.665); pit.position.y = 0.38; spine.add(pit); }
    }
    const at2 = TX.label(['ACADEMY'], { w: 256, h: 64, fg: '#e8e2d0', bg: '#20304a', weight: 800 });
    const back = mesh(new THREE.CylinderGeometry(0.168 * bulk, 0.17 * bulk, 0.08, 18, 1, true, Math.PI - 0.6, 1.2), new THREE.MeshStandardMaterial({ map: at2, roughness: 0.85 })); back.scale.z = 0.62; back.position.y = 0.38; spine.add(back);
    const susM = mat('#a8201a', 0.7);
    for (const sx of [-1, 1]) {
      const strap = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(sx * 0.07, 0.02, 0.1 * bulk), V3(sx * 0.085, 0.3, 0.115 * bulk), V3(sx * 0.1, 0.5, 0.04), V3(sx * 0.06, 0.4, -0.11 * bulk), V3(sx * 0.03, 0.02, -0.105 * bulk)]), 20, 0.011, 4), susM);
      strap.scale.z = 1; spine.add(strap);
      const clip = mesh(new THREE.CapsuleGeometry(0.008, 0.014, 3, 8), M.chrome); clip.scale.z = 0.5; clip.position.set(sx * 0.07, 0.03, 0.108 * bulk); spine.add(clip);
    }
    // the top of the turnout pants sits high at the waist
    const waist = mesh(lathe([[0.152, -0.04], [0.158, 0.04], [0.156, 0.07]], 24), M.turnout); waist.scale.set(bulk, 1, 0.66 * bulk); spine.add(waist);
  } else if (o.outfit === 'instructor') {
    // shield-shaped metal badge, a name tape over the right pocket, and (for instructors) a whistle on a lanyard
    const bsh = new THREE.Shape(); bsh.moveTo(0, 0.034); bsh.quadraticCurveTo(0.02, 0.03, 0.024, 0.018); bsh.lineTo(0.022, -0.006); bsh.quadraticCurveTo(0.016, -0.026, 0, -0.034); bsh.quadraticCurveTo(-0.016, -0.026, -0.022, -0.006); bsh.lineTo(-0.024, 0.018); bsh.quadraticCurveTo(-0.02, 0.03, 0, 0.034);
    const badge = mesh(new THREE.ExtrudeGeometry(bsh, { depth: 0.003, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 2, curveSegments: 10 }), mat('#d7b44a', 0.25, 1)); at(badge, -0.08, 0.38, 0.104); spine.add(badge);
    const star = mesh(new THREE.CircleGeometry(0.008, 5), mat('#b8952a', 0.3, 1)); at(star, -0.08, 0.38, 0.1095); spine.add(star);
    for (const sx of [-1, 1]) { const pk = mesh(new THREE.CylinderGeometry(0.166 * bulk, 0.166 * bulk, 0.07, 8, 1, true, sx > 0 ? 0.25 : -0.85, 0.6), shirtM); pk.scale.z = 0.62; pk.position.y = 0.3; spine.add(pk); }
    if (!o.vest) {
      const nt = TX.label([String(o.name || (o.police ? 'OFFICER' : 'INSTRUCTOR')).toUpperCase().slice(0, 10)], { w: 256, h: 48, fg: '#e8e2d0', bg: '#141a24', weight: 700 });
      const tape = mesh(new THREE.PlaneGeometry(0.1, 0.02), new THREE.MeshStandardMaterial({ map: nt, roughness: 0.8 }), false); at(tape, 0.085, 0.385, 0.106); spine.add(tape);
      const cord = mesh(new THREE.TorusGeometry(0.1, 0.0025, 4, 24), mat('#c8202a', 0.7)); cord.rotation.x = -1.15; cord.scale.set(0.75, 1.3, 1); cord.position.set(0, 0.42, 0.05); spine.add(cord);
      const wh = capsule(0.008, 0.026, mat('#c0c4c8', 0.2, 1), 8); wh.rotation.z = Math.PI / 2; at(wh, 0.0, 0.29, 0.112 * bulk); spine.add(wh);
    }
  }

  if (o.outfit !== 'turnout') {
    for (const sx of [-1, 1]) { const trap = mesh(new THREE.SphereGeometry(0.07 * bulk, 14, 10), shirtM); trap.scale.set(1.4 * shoulderW, 0.55, 0.85); at(trap, sx * 0.09 * bulk, 0.49, -0.01); trap.rotation.z = -sx * 0.35; spine.add(trap); }
  }
  if (o.vest) {
    // high-visibility EMS vest: lime mesh with silver bands, over the uniform
    const vm = mat('#c8e83a', 0.7, 0, { emissive: '#3a4a00', emissiveIntensity: 0.25 });
    const vest = mesh(lathe([[0.158, 0.02], [0.156, 0.14], [0.17, 0.3], [0.19, 0.42], [0.14, 0.49]], 28, 0, Math.PI * 2), vm);
    vest.scale.set(bulk * 1.02, 1, 0.64 * bulk); vest.material.side = THREE.DoubleSide; spine.add(vest);
    for (const y of [0.1, 0.24]) { const b = mesh(new THREE.TorusGeometry(0.163 * bulk, 0.011, 4, 30), M.silverTape); b.rotation.x = Math.PI / 2; b.scale.set(1.02, 0.66, 1); b.position.y = y; spine.add(b); }
    // reflective PARAMEDIC panel across the back, an EMS tag and a blue six-armed star emblem on the chest
    const backT = TX.label(['PARAMEDIC'], { w: 512, h: 96, fg: '#e8ecee', bg: '#1a1e24', weight: 800 });
    const backP = mesh(new THREE.CylinderGeometry(0.1915 * bulk, 0.1915 * bulk, 0.055, 16, 1, true, Math.PI - 0.62, 1.24), new THREE.MeshStandardMaterial({ map: backT, roughness: 0.6, side: THREE.DoubleSide }), false);
    backP.scale.z = 0.645; backP.position.y = 0.36; spine.add(backP);
    const starC = document.createElement('canvas'); starC.width = starC.height = 64; const sx2 = starC.getContext && starC.getContext('2d');
    if (sx2) { sx2.fillStyle = '#1a4aa8'; sx2.translate(32, 32); for (let k = 0; k < 3; k++) { sx2.save(); sx2.rotate(k * Math.PI / 3); sx2.fillRect(-7, -29, 14, 58); sx2.restore(); } sx2.fillStyle = '#ffffff'; sx2.fillRect(-1.5, -16, 3, 32); sx2.beginPath(); sx2.arc(0, -16, 3, 0, Math.PI * 2); sx2.fill(); }
    const starT = new THREE.CanvasTexture(starC); starT.colorSpace = THREE.SRGBColorSpace;
    const star = mesh(new THREE.CircleGeometry(0.026, 20), new THREE.MeshStandardMaterial({ map: starT, transparent: true, roughness: 0.6 }), false); star.position.set(0.075, 0.36, 0.127 * bulk); star.rotation.y = 0.3; spine.add(star);
    const emsT = TX.label(['EMS'], { w: 128, h: 48, fg: '#e8ecee', bg: '#1a1e24', weight: 800 });
    const ems = mesh(new THREE.PlaneGeometry(0.06, 0.022), new THREE.MeshStandardMaterial({ map: emsT, roughness: 0.6 }), false); ems.position.set(-0.07, 0.37, 0.126 * bulk); ems.rotation.y = -0.3; spine.add(ems);
  }
  // bystanders dressed for a night outside: a hoodie, an open jacket, or a ball cap, picked from their look
  if (o.outfit === 'casual' && o.height >= 1.4) {
    const style = o.style ?? ['hoodie', 'jacket', 'plain', 'hoodie', 'jacket'][Math.floor(hsh * 997) % 5];
    root.userData.style = style;
    if (style === 'hoodie') {
      const hood = mesh(clothFolds(lathe([[0.07, 0.47], [0.11, 0.5], [0.12, 0.54], [0.09, 0.58]], 22), [[0.52, 0.04, 2]], 0.006), shirtM);
      hood.scale.set(1.1, 1, 1.1); hood.position.z = -0.035; spine.add(hood);
      const pocket = mesh(new THREE.CylinderGeometry(0.165 * bulk, 0.16 * bulk, 0.13, 16, 1, true, -0.7, 1.4), shirtM); pocket.scale.z = 0.66; pocket.position.y = 0.11; pocket.material = shirtM; spine.add(pocket);
      for (const sx of [-1, 1]) { const dr = mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.12, 4), mat('#e8e4dc', 0.7)); dr.position.set(sx * 0.03, 0.43, 0.105 * bulk); spine.add(dr); }
    } else if (style === 'puffer') {
      // a quilted down puffer jacket: plump horizontal baffles stacked up the body, a tall zipped collar and a soft satin sheen
      const pc = o.puffer || ['#1e2a3a', '#7a1e2a', '#2a3a2a', '#c8c0b0'][Math.floor(hsh * 41) % 4];
      const pm = mat(pc, 0.45, 0, { physical: true, sheen: 0.8, sheenRoughness: 0.4, sheenColor: new THREE.Color(pc).lerp(new THREE.Color('#ffffff'), 0.5), clearcoat: 0.2 });
      const shell = mesh(lathe([[0.17, 0.02], [0.18, 0.12], [0.188, 0.3], [0.19, 0.42], [0.13, 0.5]], 26), pm); shell.scale.set(bulk, 1, 0.7 * bulk); spine.add(shell);
      for (let k = 0; k < 7; k++) { const y = 0.05 + k * 0.064, r = (0.176 + Math.sin(Math.min(1, y / 0.42) * Math.PI * 0.5) * 0.012) * bulk; const bf = mesh(new THREE.TorusGeometry(r, 0.026, 8, 30), pm); bf.rotation.x = Math.PI / 2; bf.scale.set(1, 0.7, 0.75); bf.position.y = y; spine.add(bf); }
      const collarP = mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.08, 22, 1, true), pm); collarP.scale.z = 0.95; collarP.position.y = 0.5; spine.add(collarP);
      const zipP = mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.48, 4), mat('#2a2a2a', 0.4, 0.6)); zipP.position.set(0, 0.28, 0.192 * 0.7 * bulk + 0.012); spine.add(zipP);
      shirtM = pm;
    } else if (style === 'jacket') {
      const jc = new THREE.Color(['#2a2c30', '#3a4a2a', '#5a3a24', '#1e2a40'][Math.floor(hsh * 53) % 4]);
      const jm = mat(jc.getStyle(), 0.7, 0, { physical: true, sheen: 0.3, sheenColor: new THREE.Color('#ffffff') });
      // two open front panels with a gap showing the shirt, a stand collar and a zip on each edge
      for (const sx of [-1, 1]) {
        const panel = mesh(new THREE.CylinderGeometry(0.168 * bulk, 0.162 * bulk, 0.46, 14, 1, true, sx > 0 ? 0.12 : -Math.PI + 0.0, Math.PI - 0.12), jm);
        panel.material = jm; panel.material.side = THREE.DoubleSide; panel.scale.z = 0.68; panel.position.y = 0.24; spine.add(panel);
        const zip = mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.44, 4), mat('#9a9a9a', 0.3, 0.9)); zip.position.set(sx * 0.02, 0.24, 0.112 * bulk); spine.add(zip);
      }
      const col = mesh(lathe([[0.075, 0.47], [0.085, 0.5], [0.083, 0.54]], 20), jm); col.scale.z = 0.9; spine.add(col);
      shirtM = jm;
    }
    if (o.flatCap) {
      // an older man's tweed flat cap: a soft rounded crown pulled forward over a short stiff brim, with a covered button on top
      const tw = mat(typeof o.flatCap === 'string' ? o.flatCap : '#6a5a44', 0.95, 0, { physical: true, sheen: 0.8, sheenRoughness: 0.9, sheenColor: new THREE.Color('#c8b898') });
      const crownF = mesh(new THREE.SphereGeometry(0.112, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), tw); crownF.scale.set(1, 0.42, 1.12); crownF.position.set(0, 0.075, 0.004); crownF.rotation.x = 0.12;
      const brimF = mesh(new THREE.CylinderGeometry(0.07, 0.072, 0.008, 18, 1, false, -Math.PI / 2, Math.PI), tw); brimF.scale.set(1, 1, 0.75); brimF.position.set(0, 0.062, 0.095); brimF.rotation.x = 0.28;
      const btnF = sphere(0.009, tw, 6, 4); btnF.position.set(0, 0.123, 0.012);
      capParts = [crownF, brimF, btnF];
    }
    if (!capParts && !o.female && o.cap !== false && (o.cap || hsh > 0.62)) {
      // ball cap with a curved brim
      const capM = mat(['#1a2a4a', '#6a1a1a', '#2a2a2a'][Math.floor(hsh * 31) % 3], 0.75);
      const crown = mesh(new THREE.SphereGeometry(0.106, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), capM); crown.position.set(0, 0.07, -0.004); crown.scale.set(0.95, 0.9, 1.05);
      const brimG = new THREE.CylinderGeometry(0.075, 0.075, 0.006, 20, 1, false, -Math.PI / 2, Math.PI); const brim = mesh(brimG, capM); brim.scale.set(1, 1, 1.25); brim.position.set(0, 0.065, 0.09); brim.rotation.x = 0.12;
      const btn = sphere(0.008, capM, 6, 4); btn.position.set(0, 0.165, -0.004);
      capParts = [crown, brim, btn];
      // stitched panel seams running up to the button, a vent eyelet on each panel, a curved brim edge, an embroidered front badge and a snapback strap behind
      const seamM = mat(new THREE.Color(capM.color).multiplyScalar(0.6).getStyle(), 0.8);
      const bp = brimG.attributes.position; for (let k = 0; k < bp.count; k++) { const xx = bp.getX(k); bp.setY(k, bp.getY(k) - xx * xx * 2.2); } brimG.computeVertexNormals();
      if (DETAIL.v >= 1) for (let k = 0; k < 6; k++) {
        const a = k / 6 * Math.PI * 2;
        const sm = mesh(new THREE.TorusGeometry(0.1065, 0.0014, 3, 16, Math.PI * 0.45), seamM); sm.rotation.set(0, a + Math.PI / 2, Math.PI / 2); sm.position.set(0, 0.07, -0.004); sm.scale.set(0.9, 0.95, 1.05); capParts.push(sm);
        const ey = mesh(new THREE.TorusGeometry(0.0045, 0.0013, 4, 10), seamM); const ea = a + Math.PI / 6; ey.position.set(Math.sin(ea) * 0.074, 0.141, Math.cos(ea) * 0.078 - 0.004); ey.lookAt(Math.sin(ea) * 0.2, 0.3, Math.cos(ea) * 0.2); capParts.push(ey);
      }
      const badgeC = ['#e8e0c8', '#d8b040', '#c8d4e0'][Math.floor(hsh * 53) % 3];
      const badge = mesh(new THREE.CircleGeometry(0.018, 16), mat(badgeC, 0.85, 0, { physical: true, sheen: 0.5 }), false); badge.position.set(0, 0.115, 0.0975); badge.rotation.x = -0.45; capParts.push(badge);
      const strap = mesh(new THREE.TorusGeometry(0.032, 0.005, 4, 14, Math.PI), seamM); strap.position.set(0, 0.07, -0.103); strap.rotation.y = Math.PI; capParts.push(strap);
      const gap = mesh(new THREE.CircleGeometry(0.028, 14, 0, Math.PI), mat(o.hair || '#2a1a12', 0.8), false); gap.position.set(0, 0.072, -0.106); gap.rotation.y = Math.PI; capParts.push(gap);
    }
    // a few people in hoodies have pulled the hood up against the night cold, framing the face
    if (style === 'hoodie' && !o.day && !capParts && (o.hoodUp ?? (hsh > 0.86))) {
      const hm2 = shirtM.clone(); hm2.side = THREE.DoubleSide;
      const hoodG = new THREE.SphereGeometry(0.128, 28, 16, Math.PI * 0.5 + 0.95, Math.PI * 2 - 1.9, 0, Math.PI * 0.78);
      const hp2 = hoodG.attributes.position; for (let i = 0; i < hp2.count; i++) { const y = hp2.getY(i); if (y < 0) hp2.setY(i, y * 1.5); hp2.setZ(i, hp2.getZ(i) - 0.01 + Math.sin(hp2.getX(i) * 60 + y * 40) * 0.0015); }
      hoodG.computeVertexNormals();
      const hoodUp = mesh(hoodG, hm2); hoodUp.position.set(0, 0.02, -0.012); hoodUp.scale.set(0.98, 1.05, 1.06);
      const rim2 = mesh(new THREE.TorusGeometry(0.1, 0.011, 6, 22, Math.PI * 1.2), hm2); rim2.rotation.set(0, 0, -Math.PI * 0.1); rim2.position.set(0, -0.005, 0.085); rim2.scale.set(0.95, 1.2, 1);
      capParts = [hoodUp, rim2];
    }
    // plain tees and sweatshirts sometimes carry a faded print on the chest
    if (style === 'plain' && hsh % 0.1 < 0.07 && !o.dummy) {
      const words = [['CITY RUN', '5K'], ['LAKE', 'CAMP'], ['VARSITY', 'TRACK'], ['RIVER', 'VALLEY'], ['FAMILY', 'REUNION']][Math.floor(hsh * 113) % 5];
      const pt2 = TX.label(words, { w: 256, h: 160, fg: new THREE.Color(o.shirt || '#555').getHSL({}).l > 0.5 ? '#2a2a2a' : '#e8e2d4', bg: 'rgba(0,0,0,0)', weight: 800 });
      const pr2 = mesh(new THREE.CylinderGeometry(0.166 * bulk, 0.166 * bulk, 0.1, 10, 1, true, -0.42, 0.84), new THREE.MeshStandardMaterial({ map: pt2, transparent: true, roughness: 0.9, opacity: 0.85 }), false);
      pr2.scale.z = 0.665; pr2.position.y = 0.33; spine.add(pr2);
    }
    // on a cold night some people pulled on a knit beanie (ribbed cuff, sometimes a pom-pom) or wrapped a scarf
    const wool = ['#7a1e22', '#2a3a5a', '#4a4a46', '#b8a888', '#2e4a34'][Math.floor(hsh * 71) % 5];
    if (!o.day && !capParts && !o.earmuffs && ((hsh > 0.15 && hsh < 0.35) || o.beanie)) {
      const wm = mat(wool, 0.95, 0, { physical: true, sheen: 0.6, sheenColor: new THREE.Color(wool).lerp(new THREE.Color('#ffffff'), 0.5) });
      const dome = mesh(clothFolds(new THREE.SphereGeometry(0.11, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), [[0.04, 0.02, 3]], 0.003), wm); dome.position.set(0, 0.045, -0.006); dome.scale.set(0.97, 1.08, 1.04);
      const cuffB = mesh(new THREE.CylinderGeometry(0.113, 0.11, 0.035, 24, 1, true), wm); cuffB.position.set(0, 0.05, -0.006); cuffB.scale.z = 1.04; cuffB.rotation.x = -0.12;
      capParts = [dome, cuffB];
      // a small stitched leather patch on the front of the folded cuff
      { const lp = mesh(new THREE.CylinderGeometry(0.1145, 0.1115, 0.016, 8, 1, true, -0.16, 0.32), mat('#8a6a48', 0.7)); lp.position.set(0, 0.05, -0.006); lp.scale.z = 1.05; lp.rotation.x = -0.12; capParts.push(lp); }
      if (DETAIL.v >= 1) for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2, rib = mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.034, 3), wm); rib.position.set(Math.sin(a) * 0.1135, 0.05, Math.cos(a) * 0.1175 - 0.006); capParts.push(rib); }
      if (hsh > 0.25) { const pom = sphere(0.026, wm, 10, 8); pom.position.set(0, 0.17, -0.01); capParts.push(pom); }
    }
    if (!o.day && ((hsh > 0.5 && hsh < 0.62) || o.scarf)) {
      const sm = mat(wool, 0.95, 0, { physical: true, sheen: 0.6 });
      const wrap = mesh(new THREE.TorusGeometry(0.072, 0.024, 8, 22), sm); wrap.rotation.x = Math.PI / 2 - 0.15; wrap.position.set(0, 0.52, 0.005); wrap.scale.set(1, 0.85, 1); spine.add(wrap);
      const wrap2 = mesh(new THREE.TorusGeometry(0.07, 0.02, 8, 22), sm); wrap2.rotation.x = Math.PI / 2 + 0.1; wrap2.position.set(0, 0.55, 0.0); wrap2.scale.set(1, 0.85, 1); spine.add(wrap2);
      root.userData.scarfTails = []; for (const [x, len, rz] of [[0.035, 0.2, 0.08], [0.012, 0.15, -0.05]]) { const pv = new THREE.Group(); pv.position.set(x, 0.47, 0.1 * bulk + 0.01); pv.rotation.z = rz; spine.add(pv); const tl = capsule(0.022, len, sm, 8); tl.scale.set(1, 1, 0.35); tl.position.y = -len / 2; pv.add(tl); root.userData.scarfTails.push(pv); }
    }
  }
  if (o.vest) {
    // stethoscope draped round the neck, a radio clipped at the shoulder, and a trauma shears pocket
    // a spare pair of blue nitrile gloves stuffed into the vest's side pocket, fingers flopping out
    { const nm = mat('#4a7ad0', 0.45, 0, { physical: true, sheen: 0.4 }), gg = new THREE.Group(); gg.position.set(-0.17 * bulk, 0.08, 0.06); gg.rotation.set(0.2, -0.7, 0.3); spine.add(gg);
      const wad = mesh(new THREE.SphereGeometry(0.025, 10, 8), nm); wad.scale.set(1.2, 0.8, 0.6); gg.add(wad);
      for (let k = 0; k < 4; k++) { const f = capsule(0.006, 0.03 + (k % 2) * 0.008, nm, 5); f.position.set(-0.015 + k * 0.01, 0.03, 0.006 * (k % 2)); f.rotation.z = -0.4 + k * 0.25; f.rotation.x = 0.4; gg.add(f); } }
    // pens and a penlight clipped in a chest pocket on the right: black, blue and a slim silver penlight, each showing its pocket clip
    { const pk = new THREE.Group(); pk.position.set(0.075 * bulk, 0.33, 0.128 * bulk + 0.012); pk.rotation.y = 0.3; spine.add(pk);
      for (const [px, col, len, met] of [[-0.016, '#1a1a1a', 0.05, false], [-0.004, '#2a4aa8', 0.045, false], [0.01, '#c8ccd0', 0.055, true]]) {
        const pen = mesh(new THREE.CylinderGeometry(0.0042, 0.0042, len, 8), met ? M.chrome : mat(col, 0.35)); pen.position.set(px, 0.015, -0.002); pk.add(pen);
        const capP = mesh(new THREE.SphereGeometry(0.0043, 8, 6), met ? M.chrome : mat(col, 0.35)); capP.position.set(px, 0.015 + len / 2, -0.002); pk.add(capP);
        const clipP = mesh(new THREE.CapsuleGeometry(0.0012, 0.022, 2, 4), M.chrome); clipP.position.set(px, 0.022, 0.003); pk.add(clipP);
      } }
    const steth = mat('#1a1a1a', 0.4, 0.1), chromeS = M.chrome;
    const tube = mesh(new THREE.TorusGeometry(0.1, 0.0045, 6, 28, Math.PI * 1.15), steth); tube.position.set(0, 0.46, 0.03); tube.rotation.set(-1.25, 0, Math.PI * 0.92); tube.scale.set(1, 1.3, 1); spine.add(tube);
    for (const sx of [-1, 1]) { const hang = mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.2, 6), steth); hang.position.set(sx * 0.07, 0.33, 0.115 * bulk); hang.rotation.z = sx * 0.12; spine.add(hang); }
    const bell = mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.01, 16), chromeS); bell.rotation.x = Math.PI / 2; bell.position.set(0.085, 0.22, 0.12 * bulk); spine.add(bell);
    const ear = mesh(new THREE.TorusGeometry(0.03, 0.003, 4, 12, Math.PI), chromeS); ear.position.set(-0.075, 0.23, 0.118 * bulk); ear.rotation.z = Math.PI; spine.add(ear);
    const rad = capsule(0.018, 0.06, mat('#202224', 0.45, 0.2), 8); rad.position.set(-0.14, 0.42, 0.08); rad.rotation.z = 0.2; spine.add(rad);
    const ant = mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.06, 5), mat('#202224', 0.6)); ant.position.set(-0.15, 0.49, 0.08); spine.add(ant);
    const shears = mesh(new THREE.TorusGeometry(0.012, 0.004, 4, 10), mat('#3a6ab0', 0.5)); shears.position.set(0.1, 0.06, 0.125 * bulk); spine.add(shears);
  }
  if (o.robe) {
    // bathrobe thrown on in a hurry: belted, hanging to the knees
    const rm = cloth(o.robe, 'knit', 69);
    const robe = mesh(clothFolds(lathe([[0.155, 0.45], [0.16, 0.3], [0.15, 0.1], [0.19, -0.1], [0.22, -0.45], [0.23, -0.55]], 28), [[-0.3, 0.2, 1.4]], 0.008), rm);
    robe.scale.set(bulk * 1.03, 1, 0.66 * bulk); robe.material.side = THREE.DoubleSide; spine.add(robe);
    const belt = mesh(new THREE.TorusGeometry(0.152 * bulk, 0.012, 6, 28), rm); belt.rotation.x = Math.PI / 2; belt.scale.set(1.03, 0.66, 1); belt.position.y = 0.06; spine.add(belt);
    const knot = sphere(0.022, rm, 8, 6); at(knot, 0.03, 0.05, 0.105 * bulk); spine.add(knot);
    // the robe wraps over itself: a soft rolled front edge runs from the lapel down across the body to the hem, so it reads as a wrapped robe and not a tube
    { const prof = [[0.155, 0.45], [0.16, 0.3], [0.15, 0.1], [0.19, -0.1], [0.22, -0.45], [0.23, -0.55]];
      const rr = y => { for (let k = 0; k < prof.length - 1; k++) { const [r0, y0] = prof[k], [r1, y1] = prof[k + 1]; if (y <= y0 && y >= y1) return r0 + (r1 - r0) * (y0 - y) / (y0 - y1); } return 0.2; };
      const pts = []; for (let k = 0; k <= 16; k++) { const y = 0.42 - k * (0.96 / 16), a2 = 0.05 + k * 0.012, r = rr(y) + 0.006; pts.push(new THREE.Vector3(Math.sin(a2) * r * bulk * 1.03, y, Math.cos(a2) * r * 0.66 * bulk)); }
      const edgeM = mat(new THREE.Color(o.robe).multiplyScalar(0.82).getStyle(), 0.95, 0, { physical: true, sheen: 0.5 });
      spine.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.009, 6), edgeM)); }
    // the belt's two loose ends hanging from the knot, and patch pockets on the front with a turned edge
    for (const [dx, len, rz] of [[0.022, 0.2, 0.12], [0.04, 0.16, -0.08]]) { const tail = capsule(0.011, len, rm, 6); tail.scale.set(1.3, 1, 0.45); tail.position.set(dx, 0.05 - len / 2 - 0.02, 0.11 * bulk); tail.rotation.z = rz; spine.add(tail); }
    for (const sx of [-1, 1]) {
      const pk = mesh(new THREE.CylinderGeometry(0.195 * bulk, 0.2 * bulk, 0.11, 8, 1, true, sx * 0.55 - 0.28, 0.56), rm); pk.material = rm; pk.scale.z = 0.67; pk.position.y = -0.17; spine.add(pk);
      const pe = mesh(new THREE.CylinderGeometry(0.1965 * bulk, 0.1965 * bulk, 0.012, 8, 1, true, sx * 0.55 - 0.29, 0.58), rm); pe.scale.z = 0.675; pe.position.y = -0.115; spine.add(pe);
    }
    for (const sx of [-1, 1]) { const lap = mesh(new THREE.TorusGeometry(0.11, 0.018, 6, 16, Math.PI * 0.55), rm); at(lap, sx * 0.02, 0.4, 0.06); lap.rotation.set(0.3, 0, sx > 0 ? -1.2 : 1.2 + Math.PI * 0.45); spine.add(lap); }
  }
  const neck = new THREE.Group(); neck.position.y = 0.53; spine.add(neck);
  // neck: a shaped column (fuller where it meets the shoulders, slimmer under the jaw), with the two long
  // muscles running from behind the ears down to the collarbone notch, and an Adam's apple on grown men
  const neckMesh = mesh(lathe([[0.064, -0.025], [0.058, 0.005], [0.05, 0.04], [0.047, 0.075], [0.048, 0.105], [0.044, 0.13], [0.02, 0.14], [0, 0.141]], 22), skin);
  neckMesh.scale.z = 0.94; neck.add(neckMesh);
  { const scmM = skin;
    for (const sx of [-1, 1]) {
      const a = new THREE.Vector3(sx * 0.036, 0.118, -0.012), b = new THREE.Vector3(sx * 0.011, 0.0, 0.046);
      const scm = capsule(0.0085, a.distanceTo(b), scmM, 8); scm.position.copy(a).add(b).multiplyScalar(0.5);
      scm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(b).normalize()); scm.scale.set(1, 1, 0.75); neck.add(scm);
    }
    if (!o.female && o.height >= 1.5) { const ap = sphere(0.0085, skin, 10, 8); ap.scale.set(0.9, 1.3, 0.8); ap.position.set(0, 0.07, 0.042); neck.add(ap); }
  }
  const head = new THREE.Group(); head.position.y = 0.11; neck.add(head);
  const face = makeHead(o, skin);
  face.position.y = 0.06; head.add(face);
  head.userData.glasses = face.userData.glasses;
  head.userData.hstyle = face.userData.hair ? face.userData.hair.userData.hstyle : null;
  if (o.outfit === 'turnout' && !o.helmetOff) {
    const helmet = makeHelmet(o.helmet, o.shield || (o.helmet === '#f2f2f0' ? 'CAPT' : '3'), o.helmetLight !== false, o.name); helmet.position.y = 0.11; head.add(helmet);
  }
  head.userData.lids = face.userData.lids; head.userData.face = face;
  // a police officer keeping the street clear: peaked cap with a badge, and a duty belt with radio and pouches (no weapon shown)
  if (o.police) {
    const pm = mat('#141a2a', 0.6), cap = new THREE.Group();
    const crownP = mesh(lathe([[0.1, 0], [0.108, 0.03], [0.125, 0.065], [0.11, 0.075], [0, 0.078]], 24), pm); crownP.scale.z = 1.08; cap.add(crownP);
    const band = mesh(new THREE.CylinderGeometry(0.103, 0.101, 0.03, 24, 1, true), mat('#0a0a0a', 0.4)); band.position.y = 0.015; band.scale.z = 1.08; cap.add(band);
    const peak = mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.005, 20, 1, false, -Math.PI / 2, Math.PI), mat('#050505', 0.15, 0, { physical: true, clearcoat: 1 })); peak.scale.set(1, 1, 0.9); peak.position.set(0, 0.002, 0.075); peak.rotation.x = 0.25; cap.add(peak);
    const badgeC = mesh(new THREE.CircleGeometry(0.013, 6), mat('#d8c060', 0.3, 1), false); badgeC.position.set(0, 0.045, 0.118); badgeC.rotation.x = -0.2; cap.add(badgeC);
    cap.position.set(0, 0.06 + 0.06, -0.005); head.add(cap);
    // working the scene at night, an officer wears a fluorescent yellow-green safety vest over the uniform, with silver bands and POLICE across the back
    if (o.hiVis) {
      const hv = mat('#c8e020', 0.6, 0, { physical: true, sheen: 0.5, emissive: '#2a3000', side: THREE.DoubleSide });
      const vest = mesh(lathe([[0.18, 0.05], [0.178, 0.16], [0.184, 0.3], [0.192, 0.4], [0.142, 0.48]], 30), hv); vest.scale.set(bulk, 1, 0.68 * bulk); spine.add(vest);
      for (const y of [0.14, 0.26]) { const bd = mesh(new THREE.CylinderGeometry(0.1815, 0.1805, 0.025, 30, 1, true), M.reflect); bd.scale.set(bulk, 1, 0.685 * bulk); bd.position.y = y; spine.add(bd); }
      const pt3 = TX.label(['POLICE'], { w: 256, h: 64, fg: '#141414', bg: '#c8e020', weight: 900 });
      const lab = mesh(new THREE.CylinderGeometry(0.1875, 0.186, 0.06, 18, 1, true, Math.PI - 0.55, 1.1), new THREE.MeshStandardMaterial({ map: pt3, roughness: 0.6, emissive: '#2a3000', emissiveMap: pt3 }), false); lab.scale.set(bulk, 1, 0.69 * bulk); lab.position.y = 0.34; spine.add(lab);
    }
    // a long black flashlight hangs head-down in a ring holder on the left side of the duty belt
    { const fl = new THREE.Group(); fl.position.set(-0.165 * bulk, 0.085, 0.03); hips.add(fl);
      const ring = mesh(new THREE.TorusGeometry(0.022, 0.005, 5, 14), mat('#101010', 0.4)); ring.rotation.x = Math.PI / 2; fl.add(ring);
      const tube = mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 12), mat('#141414', 0.35, 0.5)); tube.position.y = -0.08; fl.add(tube);
      const headF = mesh(new THREE.CylinderGeometry(0.019, 0.016, 0.05, 14), mat('#1a1a1a', 0.3, 0.6)); headF.position.y = -0.215; fl.add(headF);
      const lensF = mesh(new THREE.CircleGeometry(0.016, 14), new THREE.MeshPhysicalMaterial({ color: '#d8e0e8', roughness: 0.05, clearcoat: 1 }), false); lensF.rotation.x = Math.PI / 2; lensF.position.y = -0.241; fl.add(lensF);
      const grip = mesh(new THREE.CylinderGeometry(0.0145, 0.0145, 0.08, 12), mat('#2a2a2a', 0.9)); grip.position.y = -0.02; fl.add(grip); }
    // a body-worn camera clipped to the centre of the chest, lens forward and a small red recording light, plus a shoulder mic on a coiled cord
    const camG = new THREE.Group(); camG.position.set(0, 0.36, 0.13 * bulk + 0.012); spine.add(camG);
    const camB = mesh(new THREE.CapsuleGeometry(0.018, 0.035, 4, 10), mat('#141414', 0.45)); camB.scale.z = 0.55; camG.add(camB);
    const lensC = mesh(new THREE.CircleGeometry(0.009, 16), new THREE.MeshPhysicalMaterial({ color: '#0a0e18', roughness: 0.05, clearcoat: 1, metalness: 0.4 }), false); lensC.position.set(0, 0.01, 0.0105); camG.add(lensC);
    const led = mesh(new THREE.SphereGeometry(0.0025, 6, 4), new THREE.MeshBasicMaterial({ color: '#ff2020' }), false); led.position.set(0.011, 0.026, 0.009); camG.add(led);
    const clipC = mesh(new THREE.CapsuleGeometry(0.004, 0.03, 2, 6), mat('#2a2a2a', 0.5)); clipC.position.set(0, 0.0, -0.01); camG.add(clipC);
    const micP = capsule(0.008, 0.03, mat('#141414', 0.5), 8); micP.position.set(-0.11 * bulk, 0.44, 0.1 * bulk); micP.rotation.x = 0.3; spine.add(micP);
    const coil = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 40 }, (_, k) => new THREE.Vector3(-0.11 * bulk - 0.02 * Math.sin(k * 0.9) * (1 - k / 40), 0.42 - k * 0.006, 0.1 * bulk - 0.015 * Math.cos(k * 0.9) * (1 - k / 40) - k * 0.002))), 80, 0.0018, 4), mat('#101010', 0.5)); spine.add(coil);
    const dbelt = mesh(new THREE.CylinderGeometry(0.162 * bulk, 0.162 * bulk, 0.05, 26, 1, true), mat('#0c0c0c', 0.35, 0, { physical: true, clearcoat: 0.6 })); dbelt.position.y = 0.09; dbelt.scale.z = 0.74; hips.add(dbelt);
    for (const a2 of [-1.0, -0.4, 0.5, 1.3, 2.4]) { const pouch = mesh(new THREE.CapsuleGeometry(0.018, 0.016, 4, 10), mat('#101010', 0.4)); pouch.scale.set(1.1, 1, 0.75); pouch.position.set(Math.sin(a2) * 0.168 * bulk, 0.085, Math.cos(a2) * 0.124 * bulk); pouch.rotation.y = a2; hips.add(pouch); }
  }
  if (o.bucketHat && !capParts) {
      // a toddler's sun hat: a soft cotton bucket hat with a rounded crown, a stitched band and a wide floppy brim angled down all round
      const bh = mat(typeof o.bucketHat === 'string' ? o.bucketHat : '#f0d880', 0.9, 0, { physical: true, sheen: 0.6, side: THREE.DoubleSide });
      const crownB = mesh(lathe([[0.112, 0], [0.11, 0.04], [0.098, 0.075], [0.06, 0.098], [0, 0.104]], 22), bh); crownB.position.y = 0.055;
      const brimB = mesh(new THREE.CylinderGeometry(0.112, 0.17, 0.045, 26, 1, true), bh); brimB.position.y = 0.04;
      const bandB = mesh(new THREE.CylinderGeometry(0.1125, 0.1125, 0.014, 22, 1, true), mat('#e07a5a', 0.8)); bandB.position.y = 0.062;
      capParts = [crownB, brimB, bandB];
    }
  if (capParts) { const cg = new THREE.Group(); capParts.forEach(c2 => cg.add(c2)); cg.position.y = face.position.y; if (o.capBack) cg.rotation.y = Math.PI; head.add(cg); }

  // arms: tapered, muscled limbs that hang from each shoulder
  const limb = (len, radii, m, flat = 0.86) => {
    const pts = radii.map((r, i) => [r, len * i / (radii.length - 1)]);
    pts.unshift([0, -0.012]); pts.push([0, len + 0.012]);
    // folds near both ends of the limb (elbow and wrist, knee and ankle)
    const geo = m === skin ? lathe(pts, 18) : clothFolds(lathe(pts, 22), [[len * 0.08, len * 0.12, 1.0], [len * 0.92, len * 0.12, 0.8]], 0.004);
    const l = mesh(geo, m);
    l.rotation.x = Math.PI; l.scale.z = flat; return l;
  };
  const isSkinArm = o.outfit === 'pajamas' && o.shortSleeves;
  const arm = (side) => {
    const sh = new THREE.Group(); sh.position.set(side * 0.19 * bulk * shoulderW, 0.46, 0); spine.add(sh);
    const delt = sphere(0.058 * bulk, shirtM, 16, 12); delt.scale.set(1, 0.9, 0.9); delt.position.y = -0.01; sh.add(delt);
    sh.add(limb(0.29, [0.05 * bulk, 0.052 * bulk, 0.047 * bulk, 0.042 * bulk, 0.039 * bulk], isSkinArm ? skin : shirtM));
    // a round embroidered department patch high on the left sleeve of the turnout coat: red twill, a gold stitched rim and lettering
    if (o.outfit === 'turnout' && side === -1) {
      const pg = new THREE.Group(); pg.position.set(-0.054 * bulk - 0.004, -0.085, 0.0); pg.rotation.y = -Math.PI / 2; sh.add(pg);
      const pt = TX.label(['ENGINE', '3'], { w: 128, h: 128, fg: '#f2d470', bg: '#8a1a16', weight: 800 });
      const disc = mesh(new THREE.CircleGeometry(0.034, 24), new THREE.MeshStandardMaterial({ map: pt, roughness: 0.85 }), false); pg.add(disc);
      const rim = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 32 }, (_, k) => { const an = k / 32 * Math.PI * 2, xx = Math.cos(an) * 0.034; return new THREE.Vector3(xx, Math.sin(an) * 0.034, 0.0008 - xx * xx * 6); }), true), 64, 0.003, 5, true), mat('#d8b040', 0.5, 0.3)); pg.add(rim);
      const pb = disc.geometry.attributes.position; for (let k = 0; k < pb.count; k++) { const xx = pb.getX(k); pb.setZ(k, -xx * xx * 6); } disc.geometry.computeVertexNormals();
    }
    if (o.outfit === 'turnout') {
      for (const [y, m] of [[-0.19, M.reflect], [-0.205, M.silverTape], [-0.22, M.reflect]]) { const bnd = mesh(new THREE.CylinderGeometry(0.062, 0.061, 0.014, 18, 1, true), m); bnd.position.y = y; bnd.scale.z = 0.86; sh.add(bnd); }
    }
    if (o.outfit === 'instructor' || o.outfit === 'recruit') {
      const pt = TX.label(o.police ? ['CITY', 'POLICE'] : [o.vest ? 'EMS' : 'FIRE', o.vest ? 'MEDIC' : 'ACADEMY'], { w: 128, h: 128, fg: '#e8c84a', bg: o.police ? '#14203a' : o.vest ? '#1a3a6a' : '#7a1a1a', weight: 800 });
      const patch = mesh(new THREE.CircleGeometry(0.03, 20), new THREE.MeshStandardMaterial({ map: pt, roughness: 0.8 }), false); patch.position.set(side * 0.053 * bulk, -0.08, 0); patch.rotation.y = side * Math.PI / 2; sh.add(patch);
      const rim = mesh(new THREE.TorusGeometry(0.03, 0.0025, 4, 20), mat('#e8c84a', 0.6)); rim.position.copy(patch.position); rim.rotation.y = side * Math.PI / 2; sh.add(rim);
    }
    const el = new THREE.Group(); el.position.y = -0.29; sh.add(el);
    const elbow = sphere(0.04 * bulk, shirtM, 12, 10); el.add(elbow);
    const sleeveEnd = o.outfit === 'casual' || o.outfit === 'instructor' || o.outfit === 'turnout' || o.outfit === 'pajamas';
    // on a mild day some people have pushed their sleeves up past the elbow, the cloth bunched in a thick roll
    const rolled = o.outfit === 'casual' && !o.dummy && o.day && o.height >= 1.4 && (o.rolled ?? (hsh > 0.66 && hsh < 0.86));
    el.add(limb(0.25, [0.041 * bulk, 0.043 * bulk, 0.038 * bulk, 0.032 * bulk, 0.028 * bulk], sleeveEnd && !rolled ? shirtM : skin));
    if (rolled) { const roll = mesh(new THREE.TorusGeometry(0.044 * bulk, 0.012, 8, 18), shirtM); roll.rotation.x = Math.PI / 2; roll.position.y = -0.03; roll.scale.set(1, 1, 1); el.add(roll); const roll2 = mesh(new THREE.TorusGeometry(0.043 * bulk, 0.009, 6, 18), shirtM); roll2.rotation.x = Math.PI / 2; roll2.position.y = -0.052; el.add(roll2); }
    // some men with sleeves rolled up show an old anchor tattoo on the outside of the right forearm
    if (rolled && side === 1 && !o.female && (o.tattoo ?? hsh > 0.74)) {
      const tt = mesh(new THREE.CylinderGeometry(0.0405 * bulk, 0.036 * bulk, 0.11, 16, 1, true, Math.PI / 2 - 0.7, 1.4), new THREE.MeshStandardMaterial({ map: TX.tattoo(), transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), false);
      tt.position.y = -0.11; tt.scale.z = 0.86; el.add(tt);
    }
    if (o.outfit !== 'turnout' && !rolled) { const cuff = mesh(new THREE.TorusGeometry(0.029, 0.006, 6, 16), shirtM); cuff.rotation.x = Math.PI / 2; cuff.position.y = -0.245; el.add(cuff); }
    const wr = new THREE.Group(); wr.position.y = -0.26; el.add(wr);
    // a few neighbours out on a cold night are wearing knit gloves
    const knitGloves = o.outfit === 'casual' && !o.day && o.height >= 1.4 && (o.gloves ?? (hsh > 0.05 && hsh < 0.13));
    const handM = o.outfit === 'turnout' && !o.helmetOff ? M.leather : o.vest ? mat('#4a7ad0', 0.45, 0, { physical: true, sheen: 0.4, sheenColor: new THREE.Color('#a8c8ff') })
      : knitGloves ? mat(['#3a3a3e', '#5a2a24', '#2a3a2e'][Math.floor(hsh * 97) % 3], 0.98, 0, { physical: true, sheen: 0.8, sheenColor: new THREE.Color('#c8c8c8') }) : skin;
    // women who wear lipstick often have matching painted nails
    const lipK2 = ((o.hair || '').charCodeAt(1) + (o.skin || '').charCodeAt(3) + (o.height * 100 | 0)) % 5;
    const polish = o.lipstick ?? (o.female && o.height >= 1.4 && o.outfit !== 'turnout' && o.outfit !== 'recruit' && !o.soot && lipK2 < 3 ? ['#b04a5a', '#8a2a3e', '#a8302c'][lipK2] : null);
    const nailM = polish ? mat(polish, 0.12, 0, { physical: true, clearcoat: 1, clearcoatRoughness: 0.05 }) : mat(new THREE.Color(o.skin).lerp(new THREE.Color('#f4d8d0'), 0.6).getStyle(), 0.25, 0, { physical: true, clearcoat: 0.8, clearcoatRoughness: 0.2 });
    const palm = mesh(lathe([[0, -0.078], [0.036, -0.07], [0.038, -0.03], [0.03, 0], [0, 0.006]], 14), handM); palm.scale.z = 0.42; wr.add(palm);
    // jointed fingers so the hand can point, make a fist, or open while talking
    const fingers = [];
    for (let i = 0; i < 4; i++) {
      const L = [0.036, 0.042, 0.04, 0.032][i];
      const base = new THREE.Group(); base.position.set((-0.024 + i * 0.016) * -side, -0.074, 0.004); wr.add(base);
      const p1 = capsule(0.0088, L * 0.55, handM, 6); p1.position.y = -L * 0.3; base.add(p1);
      const mid = new THREE.Group(); mid.position.y = -L * 0.58; base.add(mid);
      const p2 = capsule(0.008, L * 0.3, handM, 6); p2.position.y = -L * 0.16; mid.add(p2);
      // fingertip joint, slightly bent, tapering to a rounded pad
      const tip = new THREE.Group(); tip.position.y = -L * 0.34; tip.rotation.x = 0.18; mid.add(tip);
      const p3 = capsule(0.0072, L * 0.2, handM, 6); p3.position.y = -L * 0.11; p3.scale.set(1, 1, 0.92); tip.add(p3);
      if (handM === skin && !o.dummy) {
        // fingernail on the back of the tip, and a knuckle bump at the base
        const nail = sphere(0.0062, nailM, 8, 6); nail.scale.set(0.9, 1.3, 0.35); nail.position.set(0, -L * 0.15, -0.0062); tip.add(nail);
        if (DETAIL.v >= 1) { const kn = sphere(0.0094, skin, 8, 6); kn.scale.set(1, 0.85, 0.8); kn.position.set(0, 0.002, -0.002); base.add(kn); }
      }
      fingers.push({ base, mid, tip });
    }
    const thumbG = new THREE.Group(); thumbG.position.set(side * 0.03, -0.03, 0.012); thumbG.rotation.set(0.4, 0, side * 0.6); wr.add(thumbG);
    const thumb = capsule(0.0105, 0.022, handM, 6); thumb.position.y = -0.014; thumbG.add(thumb);
    const thumbTip = new THREE.Group(); thumbTip.position.y = -0.032; thumbTip.rotation.x = 0.25; thumbG.add(thumbTip);
    const tt2 = capsule(0.0092, 0.016, handM, 6); tt2.position.y = -0.011; thumbTip.add(tt2);
    if (handM === skin) { const tn = sphere(0.0072, nailM, 8, 6); tn.scale.set(0.95, 1.2, 0.35); tn.position.set(0, -0.015, -0.0078); thumbTip.add(tn); }
    // wrist bone bump on the outer edge
    if (handM === skin) { const ub = sphere(0.01, skin, 8, 6); ub.position.set(-side * 0.026, 0.004, -0.008); wr.add(ub); }
    wr.userData.fingers = fingers; wr.userData.thumb = thumbG; wr.userData.side = side;
    // the oldest people have a few soft brown age spots scattered over the back of the hands
    if (handM === skin && (o.age ?? 1) >= 3 && !o.dummy) {
      const spotM = new THREE.MeshStandardMaterial({ color: new THREE.Color(o.skin || '#d8b098').lerp(new THREE.Color('#6a4428'), 0.35), roughness: 0.6, transparent: true, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -2 });
      for (const [sx, sy, r] of [[0.008, -0.022, 0.0042], [-0.012, -0.034, 0.003], [0.016, -0.048, 0.0034], [-0.004, -0.055, 0.0026], [0.002, -0.012, 0.0024]]) { const sp = mesh(new THREE.CircleGeometry(r, 10), spotM, false); sp.rotation.y = Math.PI; sp.position.set(sx * side, sy, -0.0163); wr.add(sp); }
    }
    // grown-ups' bare hands show a few soft veins and tendons across the back, more raised on older hands
    if (handM === skin && o.height >= 1.4 && DETAIL.v >= 1 && !o.dummy) {
      const vr = (o.balding || (o.age ?? 1) >= 2 || (o.gray ?? 0) > 0.3) ? 0.0016 : 0.0011, veinM = mat(new THREE.Color(o.skin).lerp(new THREE.Color('#7a8aa8'), 0.18).getStyle(), 0.55, 0, { physical: true, sheen: 0.3 });
      for (const [x0, x1, bend] of [[-0.012, -0.018, 0.004], [0.002, 0.004, -0.003], [0.014, 0.02, 0.003]]) {
        const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x0 * side * 0.5, -0.006, -0.0142), new THREE.Vector3((x0 + x1) * 0.5 * side + bend, -0.035, -0.0172), new THREE.Vector3(x1 * side, -0.066, -0.0158));
        wr.add(mesh(new THREE.TubeGeometry(c, 8, vr, 4), veinM, false));
      }
    }
    // a medical alert bracelet on the right wrist: a silver chain with a red-cross tag
    if (o.medicalId && side === 1) {
      const chain = mesh(new THREE.TorusGeometry(0.031, 0.0022, 5, 22), mat('#c8ccd0', 0.25, 1)); chain.rotation.x = Math.PI / 2; chain.scale.set(1, 0.65, 1); chain.position.y = 0.01; wr.add(chain);
      const tagM = mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.003, 14), mat('#c8ccd0', 0.25, 1)); tagM.rotation.x = Math.PI / 2; tagM.position.set(0, 0.01, -0.022); wr.add(tagM);
      const crossM = mat('#c01818', 0.4);
      for (const [w, h] of [[0.009, 0.003], [0.003, 0.009]]) { const cr = mesh(new THREE.PlaneGeometry(w, h), crossM, false); cr.position.set(0, 0.01, -0.0237); cr.rotation.y = Math.PI; wr.add(cr); }
    }
    // some women wear a couple of thin bangles on the right wrist that sit loose and slightly tilted, one gold and one beaded
    if (side === 1 && handM === skin && o.female && o.outfit === 'casual' && o.height >= 1.4 && !o.dummy && (o.bangles ?? ((hsh * 23) % 1 < 0.4))) {
      const b1 = mesh(new THREE.TorusGeometry(0.036, 0.0022, 6, 24), mat('#d8b050', 0.25, 1)); b1.rotation.set(Math.PI / 2 + 0.25, 0, 0.1); b1.scale.set(1, 0.85, 1); b1.position.set(0, 0.002, 0); wr.add(b1);
      const beadM = mat(['#c84a3a', '#3a6a9a', '#e8e0d0'][Math.floor(hsh * 77) % 3], 0.35, 0, { physical: true, clearcoat: 0.6 });
      for (let k = 0; k < 18; k++) { const a = k / 18 * Math.PI * 2, bd = sphere(0.0042, beadM, 6, 4); bd.position.set(Math.cos(a) * 0.034, 0.012 + Math.sin(a) * 0.004, Math.sin(a) * 0.029); wr.add(bd); }
    }
    // a wristwatch on the left wrist of adults with bare wrists, and a wedding ring on some left hands
    if (handM === skin && side === -1 && o.height >= 1.4 && !o.dummy) {
      const strapM = mat(hsh > 0.5 ? '#2a1e16' : '#b8bcc2', hsh > 0.5 ? 0.7 : 0.25, hsh > 0.5 ? 0 : 0.9);
      const band2 = mesh(new THREE.TorusGeometry(0.03, 0.005, 6, 18), strapM); band2.rotation.x = Math.PI / 2; band2.scale.set(1, 0.62, 1); band2.position.y = 0.012; wr.add(band2);
      const face2 = mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.006, 16), mat('#c8ccd0', 0.2, 1)); face2.rotation.x = Math.PI / 2; face2.position.set(0, 0.012, -0.02); wr.add(face2);
      const dial = mesh(new THREE.CircleGeometry(0.0085, 14), mat('#101418', 0.15, 0.2, { physical: true, clearcoat: 1 }), false); dial.position.set(0, 0.012, -0.0232); dial.rotation.y = Math.PI; wr.add(dial);
      if (hsh > 0.3) { const ring = mesh(new THREE.TorusGeometry(0.0085, 0.0018, 5, 14), mat('#d8b450', 0.2, 1)); ring.rotation.x = Math.PI / 2; ring.position.y = -0.012; fingers[2].base.add(ring); }
    }
    if (o.outfit === 'turnout' && !o.helmetOff) {
      // structural glove gauntlet: a flared leather cuff pulled over the coat sleeve, reflective band, pull tab,
      // a knit wristlet peeking out, and a padded knuckle guard across the back of the hand
      const gM = M.leather.clone(); gM.side = THREE.DoubleSide;
      const g2 = mesh(lathe([[0.029, -0.004], [0.034, 0.02], [0.043, 0.05], [0.049, 0.075], [0.05, 0.082]], 16), gM); g2.scale.z = 0.86; wr.add(g2);
      const band = mesh(new THREE.CylinderGeometry(0.0462, 0.0442, 0.011, 16, 1, true), M.reflect); band.position.y = 0.052; band.scale.z = 0.87; wr.add(band);
      const knit = mesh(new THREE.TorusGeometry(0.031, 0.005, 6, 16), mat('#1c1a18', 0.95)); knit.rotation.x = Math.PI / 2; knit.position.y = 0.088; wr.add(knit);
      const tabG = mesh(new THREE.CapsuleGeometry(0.004, 0.018, 3, 6), gM); tabG.position.set(0, 0.09, -0.044); tabG.rotation.x = 0.3; wr.add(tabG);
      const kp = sphere(0.03, mat('#3a2a1c', 0.8), 12, 8); kp.scale.set(1.15, 0.45, 0.28); kp.position.set(0, -0.058, -0.012); wr.add(kp);
    }
    return { sh, el, wr };
  };
  const L = arm(-1), R = arm(1);

  const leg = (side) => {
    const hp = new THREE.Group(); hp.position.set(side * 0.09 * bulk, -0.04, 0); hips.add(hp);
    hp.add(limb(0.43, [0.075 * bulk, 0.077 * bulk, 0.068 * bulk, 0.058 * bulk, 0.05 * bulk], pantsM, 0.92));
    const kn = new THREE.Group(); kn.position.y = -0.43; hp.add(kn);
    const knee = sphere(0.052 * bulk, pantsM, 12, 10); kn.add(knee);
    kn.add(limb(0.42, [0.05 * bulk, 0.056 * bulk, 0.05 * bulk, 0.038 * bulk, 0.033 * bulk], o.outfit === 'pajamas' && o.shorts ? skin : pantsM, 0.92));
    if ((o.outfit === 'turnout' || o.outfit === 'recruit')) {
      for (const [y, m] of [[-0.26, M.reflect], [-0.275, M.silverTape], [-0.29, M.reflect]]) { const bnd = mesh(new THREE.CylinderGeometry(0.068, 0.066, 0.014, 18, 1, true), m); bnd.position.y = y; sh_noop(); kn.add(bnd); }
      const boot = mesh(lathe([[0, -0.34], [0.06, -0.33], [0.058, -0.2], [0.05, 0]], 18), M.rubber); boot.position.y = -0.1; kn.add(boot);
      // padded knee reinforcement in the darker shell material, and boot pull-loops
      const kp = mesh(new THREE.SphereGeometry(0.062 * bulk, 14, 10, -Math.PI * 0.45, Math.PI * 0.9, Math.PI * 0.2, Math.PI * 0.6), M.turnoutDark); kp.position.set(0, -0.02, 0.006); kp.scale.set(1, 1.5, 1.05); kn.add(kp);
      // ground-in grime over the knee pads and down the shins from crawling through a fire, smeared and patchy
      { const gm = new THREE.MeshStandardMaterial({ color: '#1a1410', roughness: 0.95, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
        const g2 = mesh(new THREE.SphereGeometry(0.0635 * bulk, 12, 8, -Math.PI * 0.35, Math.PI * 0.7, Math.PI * 0.3, Math.PI * 0.4), gm, false); g2.position.copy(kp.position); g2.scale.copy(kp.scale); kn.add(g2);
        const g1 = mesh(new THREE.CylinderGeometry(0.052 * bulk, 0.047 * bulk, 0.1, 12, 1, true, -0.8, 1.6), gm, false); g1.position.y = -0.13; kn.add(g1); }
      for (const sx of [-1, 1]) { const loop = mesh(new THREE.TorusGeometry(0.014, 0.004, 5, 10, Math.PI), M.black); loop.position.set(sx * 0.058, -0.1, 0); loop.rotation.y = Math.PI / 2; kn.add(loop); }
    }
    const an = new THREE.Group(); an.position.y = -0.42; kn.add(an);
    let shoe;
    // a footprint outline: rounded heel, narrow waist at the arch, wide ball, rounded toe (y runs heel to toe)
    const footprint = (len, wid, y0) => {
      const sh = new THREE.Shape(), w = wid / 2, l = len;
      sh.moveTo(0, y0); sh.bezierCurveTo(w * 0.95, y0, w * 0.85, y0 + l * 0.25, w * 0.78, y0 + l * 0.42);
      sh.bezierCurveTo(w * 0.85, y0 + l * 0.6, w * 1.05, y0 + l * 0.72, w * 0.95, y0 + l * 0.88);
      sh.bezierCurveTo(w * 0.8, y0 + l * 1.0, -w * 0.5, y0 + l * 1.02, -w * 0.85, y0 + l * 0.86);
      sh.bezierCurveTo(-w * 1.0, y0 + l * 0.72, -w * 0.75, y0 + l * 0.5, -w * 0.82, y0 + l * 0.35);
      sh.bezierCurveTo(-w * 0.9, y0 + l * 0.15, -w * 0.9, y0, 0, y0);
      return sh;
    };
    const soleMesh = (len, wid, y0, depth, m, bevel = 0.006) => {
      const g2 = new THREE.ExtrudeGeometry(footprint(len, wid, y0), { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel * 0.7, bevelSegments: 2, curveSegments: 18 });
      const sm = mesh(g2, m); sm.rotation.x = Math.PI / 2; sm.scale.x = -side; return sm;
    };
    if (o.outfit === 'pajamas') {
      // bare foot: sculpted sole, arch, toes with nails, ankle bones
      shoe = new THREE.Group();
      const foot = mesh(lathe([[0, 0], [0.028, 0.01], [0.037, 0.06], [0.034, 0.13], [0.03, 0.16], [0, 0.17]], 16), skin);
      foot.rotation.x = Math.PI / 2; foot.position.set(0, -0.032, -0.04); foot.scale.set(1, 1, 0.55); shoe.add(foot);
      const nailF = mat(new THREE.Color(o.skin).lerp(new THREE.Color('#f4d8d0'), 0.55).getStyle(), 0.3, 0, { physical: true, clearcoat: 0.6 });
      [[0.012, 0.0095, 0.14], [0.0, 0.0072, 0.142], [-0.011, 0.0066, 0.137], [-0.021, 0.006, 0.13], [-0.03, 0.0055, 0.12]].forEach(([tx, tr, tz]) => {
        const toe = sphere(tr, skin, 8, 6); toe.scale.set(1, 0.8, 1.3); toe.position.set(tx * -side, -0.04, tz); shoe.add(toe);
        const tn = sphere(tr * 0.7, nailF, 6, 4); tn.scale.set(1, 0.3, 1); tn.position.set(tx * -side, -0.034, tz + tr * 0.4); shoe.add(tn);
      });
      for (const sx of [-1, 1]) { const ab = sphere(0.012, skin, 8, 6); ab.position.set(sx * 0.028, 0.0, -0.01); shoe.add(ab); }
      // small children often sleep in footed pyjamas: the fabric carries on over the foot, with a grippy dotted sole
      if (o.footed) {
        const up2 = mesh(lathe([[0, 0], [0.034, 0.012], [0.043, 0.06], [0.04, 0.13], [0.035, 0.165], [0, 0.178]], 18), pantsM);
        up2.rotation.x = Math.PI / 2; up2.position.set(0, -0.028, -0.045); up2.scale.set(1, 1, 0.62); shoe.add(up2);
        const dotM = mat('#d8d0c0', 0.8);
        for (let k = 0; k < 7; k++) { const d = sphere(0.006, dotM, 6, 4); d.scale.y = 0.35; d.position.set(((k % 2) - 0.5) * 0.024, -0.052, -0.02 + k * 0.022); shoe.add(d); }
      }
      // a parent who grabbed a robe on the way out has slipped on soft fleece slippers too
      if ((o.robe || o.slippers) && !o.soot && o.height >= 1.4) {
        const fleece = mat(o.slippers || '#cfc4b8', 0.98, 0, { physical: true, sheen: 1, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.8 });
        const up = mesh(lathe([[0, 0], [0.034, 0.012], [0.044, 0.06], [0.041, 0.13], [0.036, 0.165], [0, 0.18]], 18), fleece);
        up.rotation.x = Math.PI / 2; up.position.set(0, -0.026, -0.045); up.scale.set(1, 1, 0.66); shoe.add(up);
        const cuffS = mesh(new THREE.TorusGeometry(0.036, 0.009, 6, 18), fleece); cuffS.rotation.x = Math.PI / 2; cuffS.position.set(0, -0.012, -0.02); cuffS.scale.set(1, 1.2, 1); shoe.add(cuffS);
        const soleS = soleMesh(0.2, 0.085, -0.055, 0.012, mat('#5a4e44', 0.9), 0.004); soleS.position.y = -0.052; shoe.add(soleS);
      }
      shoe.position.set(0, -0.0, 0);
    } else {
      shoe = new THREE.Group();
      const upper = mesh(lathe([[0, 0], [0.035, 0.01], [0.047, 0.06], [0.046, 0.18], [0.035, 0.24], [0, 0.25]], 16), shoeM);
      upper.rotation.x = Math.PI / 2; upper.scale.set(1, 1, 0.7); upper.position.set(0, 0, -0.06); shoe.add(upper);
      if ((o.outfit === 'turnout' || o.outfit === 'recruit')) {
        // lugged rubber sole, steel toe cap bulge and a heel kick
        const sole = soleMesh(0.27, 0.11, -0.07, 0.026, M.rubber, 0.007); sole.position.y = -0.02; shoe.add(sole);
        for (let k = 0; k < 7; k++) { const lug = mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.008, 12, 1, false, 0, Math.PI), M.rubber); lug.rotation.set(0, 0, Math.PI / 2); lug.position.set(0, -0.052, -0.05 + k * 0.036); lug.rotation.y = Math.PI / 2; shoe.add(lug); }
        const cap = sphere(0.05, M.rubber, 14, 10); cap.scale.set(1, 0.55, 0.9); cap.position.set(0, -0.012, 0.155); shoe.add(cap);
        const kick = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 14, 1, false, Math.PI * 0.6, Math.PI * 0.8), M.rubber); kick.position.set(0, -0.02, -0.055); shoe.add(kick);
      } else if (o.outfit === 'instructor') {
        // leather duty boot: stitched welt, heel block, short shaft and laces up the front
        const welt = soleMesh(0.265, 0.108, -0.068, 0.01, mat('#3a2a1c', 0.7), 0.004); welt.position.y = -0.018; shoe.add(welt);
        const sole = soleMesh(0.26, 0.104, -0.066, 0.016, mat('#141414', 0.85), 0.004); sole.position.y = -0.03; shoe.add(sole);
        const shaft = mesh(lathe([[0.048, 0], [0.047, 0.07], [0.05, 0.11]], 16), shoeM); shaft.scale.z = 0.85; shaft.position.y = -0.005; shoe.add(shaft);
        const lm = mat('#1a1410', 0.8);
        for (let k = 0; k < 5; k++) { const lx = mesh(new THREE.TorusGeometry(0.016, 0.0022, 4, 10, Math.PI), lm); lx.position.set(0, 0.09 - k * 0.022, 0.044 + Math.max(0, 2 - k) * -0.004 + k * 0.012); lx.rotation.x = -0.6 - k * 0.15; shoe.add(lx); }
      } else {
        // sneaker: cushioned white midsole, darker outsole, tongue, heel tab and laces
        const mid = soleMesh(0.26, 0.106, -0.066, 0.018, mat('#ecebe6', 0.7), 0.006); mid.position.y = -0.02; shoe.add(mid);
        const out = soleMesh(0.255, 0.1, -0.064, 0.008, mat('#3a3a3a', 0.85), 0.003); out.position.y = -0.044; shoe.add(out);
        // kids' trainers with light-up soles: a strip round the sole that flashes through the colours
        if (o.height < 1.4 && o.outfit === 'casual') {
          // little kids' trainers close with two hook-and-loop straps across the top instead of laces
          for (let k = 0; k < 2; k++) { const st = mesh(new THREE.CapsuleGeometry(0.012, 0.06, 3, 8), mat(['#e05a8a', '#5a9ad8', '#f0c040'][((o.shirt || '').charCodeAt(1) || 0) % 3], 0.6)); st.rotation.z = Math.PI / 2; st.scale.set(1, 1, 0.35); st.position.set(0, 0.048 - k * 0.012, 0.03 + k * 0.035); st.rotation.x = -0.5; shoe.add(st); }
          if (!soleGlow) soleGlow = new THREE.MeshStandardMaterial({ color: '#202020', emissive: new THREE.Color('#ff3a6a'), emissiveIntensity: 0.8, roughness: 0.4 });
          const strip = soleMesh(0.258, 0.104, -0.065, 0.006, soleGlow, 0.002); strip.position.y = -0.034; shoe.add(strip);
        }
        const tongue = mesh(new THREE.SphereGeometry(0.03, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.4), shoeM); tongue.scale.set(1, 1.6, 0.6); tongue.rotation.x = -0.9; tongue.position.set(0, 0.022, 0.03); shoe.add(tongue);
        const tab = mesh(new THREE.TorusGeometry(0.012, 0.005, 6, 10, Math.PI), mat('#ecebe6', 0.6)); tab.position.set(0, 0.024, -0.062); tab.rotation.y = Math.PI / 2; shoe.add(tab);
        const lm = mat('#f2f0ea', 0.7);
        for (let k = 0; k < 4; k++) { const lx = mesh(new THREE.TorusGeometry(0.017, 0.0022, 4, 10, Math.PI), lm); lx.position.set(0, 0.03 - k * 0.006, 0.02 + k * 0.022); lx.rotation.x = -0.9; shoe.add(lx); }
      }
      // on cold nights some women wear warm pull-on winter boots: a soft suede shaft to mid-calf with a fleece cuff
      if (o.outfit === 'casual' && o.female && !o.day && o.height >= 1.4 && (o.winterBoots ?? (hsh > 0.3 && hsh < 0.62))) {
        const sued = mat(hsh > 0.45 ? '#8a6a48' : '#3a2e28', 0.95, 0, { physical: true, sheen: 0.5 });
        const shaft = mesh(lathe([[0.05, 0.0], [0.052, 0.04], [0.049, 0.1], [0.052, 0.17], [0.054, 0.2]], 18), sued); shaft.position.set(0, 0.0, -0.005); shaft.scale.z = 1.05; shoe.add(shaft);
        const foot2 = mesh(lathe([[0, 0], [0.04, 0.01], [0.05, 0.06], [0.048, 0.14], [0.04, 0.2], [0, 0.22]], 16), sued); foot2.rotation.x = Math.PI / 2; foot2.position.set(0, -0.02, -0.065); foot2.scale.set(1, 1, 0.62); shoe.add(foot2);
        const cuffF = mesh(new THREE.TorusGeometry(0.056, 0.014, 6, 18), mat('#e8e0d0', 0.98, 0, { physical: true, sheen: 1 })); cuffF.rotation.x = Math.PI / 2; cuffF.position.y = 0.2; shoe.add(cuffF);
      }
      shoe.position.set(0, -0.04, 0);
    }
    an.add(shoe);
    return { hp, kn, an };
  };
  const sh_noop = () => {};
  const LL = leg(-1), RL = leg(1);
  if (joggers) {
    for (const lg of [LL, RL]) { const cf = mesh(new THREE.CylinderGeometry(0.041 * bulk, 0.039 * bulk, 0.05, 16, 1, true), pantsM); cf.position.y = -0.37; lg.kn.add(cf); for (let k = 0; k < 5; k++) { const rb = mesh(new THREE.TorusGeometry(0.0405 * bulk, 0.0016, 3, 16), pantsM); rb.rotation.x = Math.PI / 2; rb.position.y = -0.35 - k * 0.01; lg.kn.add(rb); } }
    const dsM = mat('#e8e4dc', 0.7);
    for (const [dx, len] of [[-0.018, 0.12], [0.016, 0.1]]) { const ds = capsule(0.0025, len, dsM, 4); ds.position.set(dx, 0.06 - len / 2, 0.152 * bulk * 0.66 + 0.022); hips.add(ds); }
  }
  // turnout trousers carry big bellows cargo pockets on the outside of each thigh: a padded pocket, a flap with a hook-and-loop seam and a reflective stripe below
  if (o.outfit === 'turnout') {
    for (const [lg, sd] of [[LL, -1], [RL, 1]]) {
      const pg = new THREE.Group(); pg.position.set(sd * 0.064 * bulk, -0.2, 0.012); pg.rotation.y = sd * Math.PI / 2; lg.hp.add(pg);
      const bag = mesh(new THREE.CapsuleGeometry(0.03, 0.06, 4, 10), pantsM); bag.scale.set(1.25, 1, 0.32); pg.add(bag);
      const flap = mesh(new THREE.CapsuleGeometry(0.031, 0.04, 3, 10, 1), pantsM); flap.scale.set(1.3, 0.42, 0.36); flap.position.set(0, 0.052, 0.006); pg.add(flap);
      const seam = mesh(new THREE.CapsuleGeometry(0.003, 0.05, 2, 6), mat('#2a261e', 0.9)); seam.rotation.z = Math.PI / 2; seam.position.set(0, 0.04, 0.016); pg.add(seam);
      const strip = mesh(new THREE.CapsuleGeometry(0.006, 0.06, 2, 8), M.reflect); strip.rotation.z = Math.PI / 2; strip.scale.z = 0.3; strip.position.set(0, -0.055, 0.011); pg.add(strip);
    }
  }
  // button-up pyjama tops on grown-ups: a placket down the front with pearly buttons and a piped notch collar
  if (o.outfit === 'pajamas' && o.height >= 1.4 && !o.robe) {
    const btnM = mat('#ece6da', 0.25, 0, { physical: true, clearcoat: 0.8 }), pipe = mat(new THREE.Color(o.shirt || '#8a9aa8').multiplyScalar(0.6).getStyle(), 0.8);
    const plk = mesh(new THREE.CylinderGeometry(0.164 * bulk, 0.16 * bulk, 0.46, 4, 1, true, -0.07, 0.14), pipe); plk.scale.z = 0.665; plk.position.y = 0.26; spine.add(plk);
    for (let k = 0; k < 5; k++) { const b = mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.003, 12), btnM); b.rotation.x = Math.PI / 2; b.position.set(0, 0.44 - k * 0.09, 0.111 * bulk + 0.002); spine.add(b); }
    for (const sx of [-1, 1]) { const cl = mesh(new THREE.TorusGeometry(0.06, 0.006, 4, 12, Math.PI * 0.4), pipe); cl.position.set(sx * 0.03, 0.47, 0.075); cl.rotation.set(0.5, 0, sx > 0 ? -1.4 : 1.4 + Math.PI * 0.6); spine.add(cl); }
  }
  // a blanket wrapped round the shoulders of someone who got out in their nightclothes
  if (o.shawl) {
    // EMS hands out foil emergency blankets: crinkled metallic gold on the outside and silver inside, catching the light in sharp facets
    const foil = o.shawl === 'foil';
    const sm2 = foil ? new THREE.MeshPhysicalMaterial({ color: '#d8b050', metalness: 0.95, roughness: 0.22, side: THREE.DoubleSide, flatShading: true }) : mat(o.shawl, 0.97, 0, { physical: true, sheen: 0.7, sheenColor: new THREE.Color(o.shawl).lerp(new THREE.Color('#ffffff'), 0.5), side: THREE.DoubleSide });
    const sg = new THREE.SphereGeometry(0.235 * bulk, foil ? 40 : 30, foil ? 18 : 14, Math.PI * 0.5 + 0.5, Math.PI * 2 - 1.0, Math.PI * 0.12, Math.PI * 0.6);
    if (foil) { const fp2 = sg.attributes.position; for (let i = 0; i < fp2.count; i++) { const n2 = Math.sin(i * 12.9898) * 43758.5453; const j = (n2 - Math.floor(n2) - 0.5) * 0.018; fp2.setXYZ(i, fp2.getX(i) * (1 + j), fp2.getY(i) + j * 0.3, fp2.getZ(i) * (1 + j)); } }
    const sp = sg.attributes.position; for (let i = 0; i < sp.count; i++) { const y = sp.getY(i), x = sp.getX(i), z = sp.getZ(i); const k = y < 0 ? 1 - y * 0.25 : 1; sp.setXYZ(i, x * k, y * 1.6, z * k * 0.72 + Math.sin(x * 40 + y * 25) * 0.004); }
    sg.computeVertexNormals();
    const shawl = mesh(sg, sm2); shawl.position.y = 0.34; spine.add(shawl);
    const edge = mesh(new THREE.TorusGeometry(0.2 * bulk, 0.012, 6, 24, Math.PI * 1.1), sm2); edge.rotation.set(Math.PI / 2, 0, Math.PI * 0.95); edge.scale.set(1, 0.72, 1); edge.position.y = 0.5; spine.add(edge);
  }
  // a rescue training dummy: a red webbing drag harness round the chest and over the shoulders, with a grab loop behind the neck
  if (o.dummy) {
    const web = mat('#b8261e', 0.7, 0, { physical: true, sheen: 0.3 });
    const chestB = mesh(new THREE.CylinderGeometry(0.172 * bulk, 0.172 * bulk, 0.04, 26, 1, true), web); chestB.scale.z = 0.7; chestB.position.y = 0.3; spine.add(chestB);
    for (const sx of [-1, 1]) { const sl = mesh(new THREE.TorusGeometry(0.12, 0.012, 4, 20, Math.PI), web); sl.rotation.set(0, Math.PI / 2, 0); sl.scale.set(1, 1.1, 0.75); sl.position.set(sx * 0.08, 0.36, 0); spine.add(sl); }
    const grab = mesh(new THREE.TorusGeometry(0.04, 0.01, 5, 14), web); grab.position.set(0, 0.52, -0.1); grab.rotation.x = 0.4; spine.add(grab);
    const bk = mesh(new THREE.TorusGeometry(0.016, 0.004, 5, 12), mat('#2a2a2a', 0.4, 0.6)); bk.position.set(0, 0.3, 0.124 * bulk); spine.add(bk);
  }
  // someone who was cooking when the fire started still has an apron on: a bib over the chest, a strap round the neck, waist ties and a front pocket
  if (o.apron) {
    const am = mat(o.apron, 0.85, 0, { physical: true, sheen: 0.5, side: THREE.DoubleSide });
    const bib = mesh(new THREE.CylinderGeometry(0.178 * bulk, 0.18 * bulk, 0.24, 14, 1, true, -0.55, 1.1), am); bib.scale.z = 0.74; bib.position.y = 0.29; spine.add(bib);
    const strap = mesh(new THREE.TorusGeometry(0.075, 0.008, 4, 18, Math.PI * 1.2), am); strap.rotation.set(-1.25, 0, Math.PI * 1.4); strap.position.set(0, 0.46, 0.02); spine.add(strap);
    const skirt = mesh(new THREE.CylinderGeometry(0.182 * bulk, 0.215 * bulk, 0.5, 18, 1, true, -0.85, 1.7), am); skirt.scale.z = 0.8; skirt.position.y = -0.17; hips.add(skirt);
    const tieM = mat(o.apron, 0.85); const tie = mesh(new THREE.TorusGeometry(0.168 * bulk, 0.006, 4, 30, Math.PI * 1.6), tieM); tie.rotation.set(Math.PI / 2, 0, Math.PI * 0.7); tie.scale.y = 0.78; tie.position.y = 0.07; hips.add(tie);
    for (const sx of [-1, 1]) { const lp = mesh(new THREE.CapsuleGeometry(0.01, 0.05, 3, 6), tieM); lp.rotation.z = sx * 0.9; lp.position.set(sx * 0.03, 0.06, -0.15 * bulk); hips.add(lp); }
    const pk = mesh(new THREE.PlaneGeometry(0.16, 0.08), mat(o.apron, 0.92, 0, { physical: true, sheen: 0.6, side: THREE.DoubleSide })); pk.position.set(0, -0.12, 0.172 * bulk); hips.add(pk);
    const stitch = mesh(new THREE.PlaneGeometry(0.162, 0.004), new THREE.MeshBasicMaterial({ color: '#f0e8dc' }), false); stitch.position.set(0, -0.08, 0.1735 * bulk); hips.add(stitch);
  }
  // a parent with a baby in a front carrier: a padded fabric pouch on the chest, straps over the shoulders, and the baby's head in a knit hat peeking over the top
  if (o.babyCarrier) {
    const cm = mat(o.babyCarrier, 0.85, 0, { physical: true, sheen: 0.5 });
    const pouch = mesh(new THREE.CapsuleGeometry(0.075, 0.08, 6, 14), cm); pouch.scale.set(1, 1, 0.62); pouch.position.set(0, 0.26, 0.122 * bulk + 0.035); spine.add(pouch);
    const hem = mesh(new THREE.TorusGeometry(0.068, 0.009, 6, 18, Math.PI), cm); hem.position.set(0, 0.33, 0.122 * bulk + 0.04); hem.scale.z = 0.6; spine.add(hem);
    for (const sx of [-1, 1]) { const st = mesh(new THREE.TorusGeometry(0.14, 0.011, 4, 20, Math.PI * 0.8), cm); st.rotation.set(0, Math.PI / 2, -0.3); st.scale.set(1, 1.05, 0.72); st.position.set(sx * 0.075, 0.33, -0.005); spine.add(st); }
    const babySkin = mat(o.babySkin || o.skin || '#e0b090', 0.6, 0, { physical: true, sheen: 0.3 });
    const bh = sphere(0.058, babySkin, 18, 14); bh.position.set(0, 0.395, 0.122 * bulk + 0.05); bh.scale.set(1, 1.02, 0.98); spine.add(bh);
    const hatC = o.babyHat || '#e8d0a8';
    const hat = mesh(new THREE.SphereGeometry(0.061, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), mat(hatC, 0.95, 0, { physical: true, sheen: 0.7 })); hat.position.copy(bh.position); hat.position.y += 0.01; hat.rotation.x = 0.35; spine.add(hat);
    const pom = sphere(0.018, mat(hatC, 0.95), 8, 6); pom.position.set(0, 0.466, 0.122 * bulk + 0.06); spine.add(pom);
    for (const sx of [-1, 1]) { const hnd = sphere(0.014, babySkin, 8, 6); hnd.position.set(sx * 0.045, 0.335, 0.122 * bulk + 0.082); spine.add(hnd); }
    const eyesM = mat('#2a1a14', 0.5);
    for (const sx of [-1, 1]) { const e = mesh(new THREE.TorusGeometry(0.006, 0.0012, 3, 8, Math.PI), eyesM); e.rotation.z = Math.PI; e.position.set(sx * 0.02, 0.398, 0.122 * bulk + 0.105); spine.add(e); }
  }
  // sunglasses hooked into the shirt collar by one arm, hanging at the chest: two dark tinted lenses, a thin bridge and the folded arm tucked behind the placket
  if (o.shadesOnShirt) {
    const sg = new THREE.Group(); sg.position.set(0.0, 0.42, 0.128 * bulk + 0.006); sg.rotation.set(-0.15, 0, 0.06); spine.add(sg);
    const frame = mat('#1a1a1a', 0.35, 0.2), lensM = new THREE.MeshPhysicalMaterial({ color: '#1e2a2a', roughness: 0.05, metalness: 0.2, clearcoat: 1, transparent: true, opacity: 0.88 });
    for (const sx of [-1, 1]) {
      const ln = mesh(new THREE.CircleGeometry(0.019, 18), lensM, false); ln.scale.set(1.2, 0.85, 1); ln.position.set(sx * 0.026, 0, 0); sg.add(ln);
      const rm = mesh(new THREE.TorusGeometry(0.019, 0.0018, 4, 20), frame); rm.scale.set(1.2, 0.85, 1); rm.position.set(sx * 0.026, 0, 0); sg.add(rm);
    }
    const br = mesh(new THREE.TorusGeometry(0.007, 0.0016, 4, 10, Math.PI), frame); br.position.set(0, 0.008, 0); sg.add(br);
    const arm = capsule(0.0015, 0.05, frame, 4); arm.position.set(-0.012, 0.03, -0.004); arm.rotation.z = 0.2; sg.add(arm);
  }
  // a tenant who ran out of the shower: a bath towel slung round the neck with both ends hanging down the chest, a woven stripe near each end, and wet, darker hair
  if (o.towel) {
    const tc = typeof o.towel === 'string' ? o.towel : '#e8e2d6';
    const tm = mat(tc, 0.98, 0, { physical: true, sheen: 1, sheenRoughness: 0.9, sheenColor: new THREE.Color('#ffffff') });
    const wrap = mesh(new THREE.TorusGeometry(0.078, 0.026, 8, 22, Math.PI * 1.5), tm); wrap.rotation.set(Math.PI / 2 - 0.15, 0, Math.PI * 0.25); wrap.position.set(0, 0.51, -0.005); wrap.scale.set(1, 0.85, 1); spine.add(wrap);
    for (const [x, len, rz] of [[-0.058, 0.3, 0.06], [0.058, 0.26, -0.05]]) {
      const tl = capsule(0.034, len, tm, 10); tl.scale.set(1, 1, 0.3); tl.position.set(x, 0.49 - len / 2, 0.12 * bulk + 0.012); tl.rotation.z = rz; spine.add(tl);
      const stripe = mesh(new THREE.CylinderGeometry(0.0345, 0.0345, 0.02, 12, 1, true), mat(o.towelStripe || '#3a6a9a', 0.95)); stripe.scale.z = 0.31; stripe.position.set(x - rz * 0.1, 0.49 - len + 0.03, 0.12 * bulk + 0.012); stripe.rotation.z = rz; spine.add(stripe);
    }
  }
  // some women out in everyday clothes wear a fine gold chain resting on the collarbones with a small pendant at the front
  if (o.outfit === 'casual' && o.female && o.height >= 1.4 && !o.dummy && (o.necklace ?? ((hsh * 17) % 1 < 0.45))) {
    const gold = mat('#d8b050', 0.25, 1);
    const ch = mesh(new THREE.TorusGeometry(0.072, 0.0012, 4, 40), gold); ch.rotation.x = Math.PI / 2 - 0.55; ch.scale.set(1, 1.05, 1); ch.position.set(0, 0.47, 0.05); spine.add(ch);
    const pend = (hsh * 31) % 1 < 0.5 ? mesh(new THREE.SphereGeometry(0.0055, 10, 8), mat('#e8f0f8', 0.05, 0, { physical: true, clearcoat: 1, transmission: 0 })) : mesh(new THREE.TorusGeometry(0.006, 0.0018, 6, 14), gold);
    pend.position.set(0, 0.428, 0.118 * bulk + 0.004); spine.add(pend);
  }
  // pyjamas of someone pulled out of a fire: a few small scorch holes with brown singed rims on the top and down a trouser leg
  if (o.outfit === 'pajamas' && o.soot && o.height >= 1.4) {
    const holeM = new THREE.MeshStandardMaterial({ color: '#0c0806', roughness: 1, polygonOffset: true, polygonOffsetFactor: -3 });
    const rimM = new THREE.MeshStandardMaterial({ color: '#5a3a1e', roughness: 1, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    for (const [a, y, r] of [[0.5, 0.22, 0.012], [-0.9, 0.34, 0.008], [2.6, 0.18, 0.01]]) {
      const rr = 0.168 * bulk + 0.0025, px = Math.sin(a) * rr, pz = Math.cos(a) * rr * 0.66;
      const rim = mesh(new THREE.CircleGeometry(r * 1.8, 12), rimM, false); rim.position.set(px, y, pz); rim.lookAt(px * 2, y, pz * 2); spine.add(rim);
      const hole = mesh(new THREE.CircleGeometry(r, 10), holeM, false); hole.position.set(px * 1.004, y, pz * 1.004); hole.lookAt(px * 2, y, pz * 2); spine.add(hole);
    }
    { const lg = RL.hp, rr = 0.07 * bulk; const rim = mesh(new THREE.CircleGeometry(0.016, 12), rimM, false); rim.position.set(0.01, -0.2, rr); lg.add(rim); const hole = mesh(new THREE.CircleGeometry(0.009, 10), holeM, false); hole.position.set(0.01, -0.2, rr + 0.0005); lg.add(hole); }
  }
  // collar and waistband details
  if (o.outfit !== 'turnout') {
    const collar = mesh(new THREE.TorusGeometry(0.056, 0.01, 6, 20), shirtM); collar.rotation.x = Math.PI / 2; collar.position.y = 0.52; collar.scale.y = 0.8; spine.add(collar);
    const band = mesh(new THREE.CylinderGeometry(0.152 * bulk, 0.152 * bulk, 0.03, 22, 1, true), o.outfit === 'instructor' ? mat('#1a1a1a', 0.5) : pantsM); band.position.y = 0.09; band.scale.z = 0.72; hips.add(band);
    if (o.outfit === 'instructor') { const buckle = mesh(new THREE.TorusGeometry(0.015, 0.0045, 6, 4), mat('#c0c4c8', 0.2, 1)); buckle.scale.set(1.3, 0.95, 1); buckle.rotation.z = Math.PI / 4; buckle.position.set(0, 0.09, 0.112); hips.add(buckle); }
    // jeans and trousers: belt loops, a leather belt with a buckle on grown-ups, front pocket openings and back pockets with stitching
    if (o.outfit === 'casual' && o.height >= 1.4 && !joggers) {
      const beltM = mat(hsh > 0.5 ? '#3a2416' : '#141414', 0.55, 0, { physical: true, clearcoat: 0.3 });
      const belt = mesh(new THREE.CylinderGeometry(0.1535 * bulk, 0.1535 * bulk, 0.022, 26, 1, true), beltM); belt.position.y = 0.09; belt.scale.z = 0.73; hips.add(belt);
      const bk = mesh(new THREE.TorusGeometry(0.014, 0.0028, 6, 16), mat('#b8b0a0', 0.25, 1)); bk.scale.set(1.25, 1, 1); bk.position.set(0, 0.09, 0.113 * bulk); hips.add(bk);
      if (DETAIL.v >= 1) for (const a of [-2.2, -1.1, 1.1, 2.2, Math.PI]) { const lp = mesh(new THREE.CapsuleGeometry(0.0035, 0.02, 2, 4), pantsM); lp.position.set(Math.sin(a) * 0.155 * bulk, 0.09, Math.cos(a) * 0.113 * bulk); hips.add(lp); }
      const stitch = mat('#c8a040', 0.8);
      for (const sx of [-1, 1]) {
        const fp = mesh(new THREE.TorusGeometry(0.045, 0.0018, 3, 14, Math.PI * 0.5), stitch); fp.position.set(sx * 0.1 * bulk, 0.07, 0.088 * bulk); fp.rotation.set(0, sx * 0.6, sx > 0 ? Math.PI : -Math.PI / 2); hips.add(fp);
        const bpG = new THREE.CylinderGeometry(0.152 * bulk, 0.15 * bulk, 0.09, 6, 1, true, Math.PI + sx * 0.32 - 0.24, 0.48); const bp = mesh(bpG, pantsM); bp.position.y = 0.025; bp.scale.set(1.012, 1, 0.74); hips.add(bp);
        const top = mesh(new THREE.CylinderGeometry(0.1532 * bulk, 0.1532 * bulk, 0.003, 8, 1, true, Math.PI + sx * 0.32 - 0.24, 0.48), stitch); top.position.y = 0.07; top.scale.set(1.012, 1, 0.742); hips.add(top);
      }
    }
  }

  root.scale.setScalar(s);
  root.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
  const parts = { root, hips, spine, neck, head, L, R, LL, RL };
  root.userData.parts = parts;
  const { phone, board, bottle, stopwatch, notebook, cup } = addProps(o, parts, root, hsh, bulk, s);
  // a soft contact shadow on the ground under the feet, so people sit on the street instead of floating over it
  if (!o.worn) {
    const cs = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#000000', map: TX.glow(), transparent: true, opacity: 0.38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    cs.rotation.x = -Math.PI / 2; cs.position.y = 0.012; cs.scale.set(0.62, 0.48, 1); cs.renderOrder = 1; root.add(cs); root.userData.contact = cs;
  }
  // children are not shrunken adults: a bigger head for their size sitting lower on a shorter neck, and slighter shoulders
  if (o.height < 1.4) {
    const kidHead = 1.3 - Math.max(0, o.height - 1.0) * 0.35;
    parts.head.scale.setScalar(kidHead); parts.head.position.y = 0.11 - (kidHead - 1) * 0.06;
    parts.neck.children.forEach(c => { if (c !== parts.head) c.scale.y *= 0.82; });
    parts.L.sh.position.x *= 0.92; parts.R.sh.position.x *= 0.92;
  }
  // ambient occlusion where the feet meet the ground: a soft dark pool, so people sit on the floor instead of floating, even in rooms lit only by fire
  if (!o.noContact) { const cs = new THREE.Mesh(CONTACT_GEO, contactMat()); cs.rotation.x = -Math.PI / 2; cs.position.y = 0.008; const r = o.height < 1.4 ? 0.55 : 0.8; cs.scale.set(r, r, 1); cs.renderOrder = 1; root.add(cs); parts.contact = cs; cs.userData.r = r; }
  return { group: root, parts, soleGlow, hoodie: root.userData.style === 'hoodie', kid: o.height < 1.4, phone, board, cup, cold: o.outfit === 'pajamas' && !o.soot, casual: o.outfit === 'casual' && o.height >= 1.4, night: !o.day, notebook, stopwatch, hugsToy: !!o.toy, bottle, pike: !!o.pikePole, onCall: !!o.onCall, elder: o.outfit !== 'turnout' && (o.balding || (o.age ?? 0) >= 3 || (o.gray ?? 0) >= 0.5) };
}

// Sculpted head: a dense sphere pushed and pulled into a face (brow, eye sockets, cheekbones, nose, lips, jaw, chin).
const gauss = (d2, w) => Math.exp(-d2 / (w * w));
function headGeometry(female) {
  const geo = new THREE.SphereGeometry(0.1, 56, 44);
  const pos = geo.attributes.position, v = new THREE.Vector3();
  const bump = (x, y, z, cx, cy, cz, w) => gauss((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2, w);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    let { x, y, z } = v;
    // base ellipsoid: taller than wide, deeper at the back of the skull
    let sx = 0.086, sy = 0.112, sz = 0.098;
    if (z < 0) sz += 0.008 * Math.max(0, y + 0.2);
    // narrower jaw and a defined chin
    const low = Math.max(0, -y);
    sx *= 1 - 0.3 * low * low * (female ? 1.15 : 1) - (y < -0.3 ? 0.06 : 0);
    let px = x * sx, py = y * sy, pz = z * sz;
    if (z > 0) {
      pz += 0.012 * bump(x, y, z, 0, -0.85, 0.5, 0.35) * (female ? 0.7 : 1);          // chin
      pz += 0.012 * bump(x, y, z, 0, 0.33, 0.95, 0.3);                                   // brow ridge
      pz -= 0.012 * (bump(x, y, z, -0.33, 0.17, 0.93, 0.17) + bump(x, y, z, 0.33, 0.17, 0.93, 0.17)); // eye sockets
      px *= 1 + 0.06 * (bump(x, y, z, -0.62, -0.02, 0.75, 0.25) + bump(x, y, z, 0.62, -0.02, 0.75, 0.25)); // cheekbones
      pz += 0.03 * bump(x, y, z, 0, -0.05, 1, 0.13) + 0.012 * bump(x, y, z, 0, 0.12, 1, 0.1);  // nose and bridge
      pz += 0.006 * bump(x, y, z, 0, -0.43, 0.92, 0.12);                                 // lips
      pz -= 0.004 * bump(x, y, z, 0, -0.52, 0.9, 0.07);                                  // line between the lips
      pz -= 0.006 * bump(x, y, z, 0, -0.64, 0.82, 0.1);                                  // dip above the chin
      py -= 0.004 * bump(x, y, z, 0, -0.08, 1, 0.08);                                    // nose tip droops a little
      px *= 1 + 0.05 * (bump(x, y, z, -0.14, -0.12, 0.98, 0.07) + bump(x, y, z, 0.14, -0.12, 0.98, 0.07)); // nostril wings
      pz -= 0.003 * (bump(x, y, z, -0.12, -0.17, 0.97, 0.05) + bump(x, y, z, 0.12, -0.17, 0.97, 0.05));    // nostril openings
      pz -= 0.003 * (bump(x, y, z, -0.27, -0.3, 0.9, 0.07) + bump(x, y, z, 0.27, -0.3, 0.9, 0.07));        // smile folds
      pz -= 0.002 * bump(x, y, z, 0, -0.3, 0.97, 0.04);                                  // groove under the nose
      pz -= 0.004 * (bump(x, y, z, -0.75, 0.38, 0.55, 0.18) + bump(x, y, z, 0.75, 0.38, 0.55, 0.18));      // temples
      if (!female) px *= 1 + 0.04 * (bump(x, y, z, -0.62, -0.62, 0.45, 0.22) + bump(x, y, z, 0.62, -0.62, 0.45, 0.22)); // jaw angle
    }
    pos.setXYZ(i, px, py, pz);
  }
  geo.computeVertexNormals();
  return geo;
}



// ---------------------------------------------------------------- new bodies
// One continuous skinned body per person (see people.js). Clothes are shells of the body itself,
// so they follow every bend; skin under them is left out so nothing pokes through.
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function clothMat(hex, kind = 'knit', seed = 61, rep = 14) {
  const key = 'mh|' + hex + kind + seed + rep;
  if (matCache.has(key)) return matCache.get(key);
  let m;
  if (kind === 'denim') { const d = TX.denim(hex); d.map.repeat.set(rep, rep); d.normalMap.repeat.set(rep, rep); m = new THREE.MeshStandardMaterial({ map: d.map, normalMap: d.normalMap, roughness: 0.85 }); }
  else if (kind === 'turnout' || kind === 'turnoutWorn') { const t = TX.turnoutShell(kind === 'turnout' ? 1 : 2, kind === 'turnout' ? 171 : 173); for (const tx of [t.map, t.normalMap, t.roughnessMap, t.aoMap]) if (tx) tx.repeat.set(rep * 0.5, rep * 0.5); m = new THREE.MeshPhysicalMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, roughness: 0.92, sheen: 0.25, sheenColor: new THREE.Color('#fff3d8') }); }
  else if (kind === 'pj') { const d = TX.pajamaPrint(hex); d.map.repeat.set(rep * 0.5, rep * 0.5); d.normalMap.repeat.set(rep * 0.5, rep * 0.5); m = new THREE.MeshPhysicalMaterial({ map: d.map, normalMap: d.normalMap, roughness: 0.9, sheen: 0.5, sheenColor: new THREE.Color('#ffffff') }); }
  else if (kind === 'plaid') { const d = TX.flannelPlaid(hex); d.map.repeat.set(rep * 0.4, rep * 0.4); d.normalMap.repeat.set(rep * 0.4, rep * 0.4); m = new THREE.MeshPhysicalMaterial({ map: d.map, normalMap: d.normalMap, roughness: 0.95, sheen: 0.6, sheenColor: new THREE.Color('#ffffff') }); }
  else if (kind === 'satin') m = new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.32, sheen: 1, sheenRoughness: 0.35, sheenColor: new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), 0.55) });
  else if (kind === 'leather') m = new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.5 });
  else if (kind === 'rubber') m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.8 });
  else { const c = new THREE.Color(hex).convertLinearToSRGB(), f = TX.fabric([c.r * 255 | 0, c.g * 255 | 0, c.b * 255 | 0], seed); for (const tx of [f.map, f.normalMap, f.aoMap]) if (tx) tx.repeat.set(rep, rep); m = new THREE.MeshPhysicalMaterial({ map: f.map, normalMap: f.normalMap, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.88, sheen: kind === 'knit' ? 0.45 : 0.2, sheenColor: new THREE.Color('#ffffff') }); }
  m.side = THREE.DoubleSide;
  // cloth in its own shadow (an arm across the hip, the side away from the sun) tops up toward a soft floor of sky light, so a shadow
  // reads as shade on the fabric instead of a black hole; sunlit cloth is unchanged
  m.userData.prePatch = (sh) => { sh.uniforms.skinFill = PPL.SKIN_LIGHT.fill; sh.fragmentShader = 'uniform float skinFill;\n' + sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  { float cl = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.3, 0.59, 0.11)) / max(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), 0.002);
    reflectedLight.indirectDiffuse += diffuseColor.rgb * max(skinFill * 0.8 - cl, 0.0) * (0.6 + 0.4 * clamp(normal.y * 0.5 + 0.5, 0.0, 1.0)); }`); };
  m.userData.preKey = 'cloth'; m.onBeforeCompile = m.userData.prePatch; m.customProgramCacheKey = () => m.userData.preKey;
  gfxPatch(m);
  matCache.set(key, m); return m;
}
function personHash(o) { return [...(o.skin + o.hair + o.shirt + o.pants + o.height)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 9973, 7) / 9973; }

// fill hollows so cloth hangs from the widest point instead of hugging every curve: vertices are
// grouped by where they sit along a limb or the torso (and which way round it they face), and each is
// pushed out to the widest one in its group, or to the widest one above it for cloth that hangs
function tubeFill(info, key, member, A, B, binLen = 0.03, sectors = 16, hang = false, taper = 0.99, cap = 0.05) {
  info.fills = info.fills || {};
  if (info.fills[key]) return info.fills[key];
  const { pos } = info, n = pos.length / 3, out = new Float32Array(n);
  const ax = new THREE.Vector3().subVectors(B, A), len = ax.length(); ax.normalize();
  const ref = Math.abs(ax.y) > 0.8 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  const e1 = new THREE.Vector3().crossVectors(ax, ref).normalize(), e2 = new THREE.Vector3().crossVectors(ax, e1);
  const nb = Math.ceil(len / binLen) + 2, R = new Float32Array(nb * sectors), vr = new Float32Array(n), vb = new Int16Array(n).fill(-1), vs = new Int16Array(n), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    if (!member(i)) continue;
    v.set(pos[i * 3] - A.x, pos[i * 3 + 1] - A.y, pos[i * 3 + 2] - A.z);
    const t = v.dot(ax), b = Math.min(nb - 1, Math.max(0, Math.floor(t / binLen) + 1));
    v.addScaledVector(ax, -t);
    const r = v.length(), sct = Math.floor(((Math.atan2(v.dot(e2), v.dot(e1)) / (Math.PI * 2)) + 1) % 1 * sectors) % sectors;
    vr[i] = r; vb[i] = b; vs[i] = sct; const k = b * sectors + sct; if (r > R[k]) R[k] = r;
  }
  // smooth round the tube and along it, then let it hang from above
  let W = new Float32Array(R.length);
  for (let b = 0; b < nb; b++) for (let k = 0; k < sectors; k++) { let m = 0; for (let dk = -2; dk <= 2; dk++) m = Math.max(m, R[b * sectors + ((k + dk + sectors) % sectors)] * (1 - Math.abs(dk) * 0.03)); W[b * sectors + k] = m; }
  if (hang) for (let b = 1; b < nb; b++) for (let k = 0; k < sectors; k++) W[b * sectors + k] = Math.max(W[b * sectors + k], W[(b - 1) * sectors + k] * taper);
  else for (let b = 0; b < nb; b++) for (let k = 0; k < sectors; k++) { const up = b > 0 ? W[(b - 1) * sectors + k] : 0, dn = b < nb - 1 ? W[(b + 1) * sectors + k] : 0; W[b * sectors + k] = Math.max(W[b * sectors + k], Math.min(up, dn) * 0.98); }
  for (let pass = 0; pass < 2; pass++) { const W2 = new Float32Array(W.length); for (let b = 0; b < nb; b++) for (let k = 0; k < sectors; k++) { let a = 0, c = 0; for (let db = -1; db <= 1; db++) for (let dk = -1; dk <= 1; dk++) { const bb = b + db; if (bb < 0 || bb >= nb) continue; const w = (db ? 0.5 : 1) * (dk ? 0.5 : 1); a += W[bb * sectors + ((k + dk + sectors) % sectors)] * w; c += w; } W2[b * sectors + k] = a / c; } W = W2; }
  // read it back smoothly between bins and sectors
  for (let i = 0; i < n; i++) if (vb[i] >= 0) {
    v.set(pos[i * 3] - A.x, pos[i * 3 + 1] - A.y, pos[i * 3 + 2] - A.z);
    const tt = v.dot(ax) / binLen + 1 - 0.5; v.addScaledVector(ax, -v.dot(ax));
    const sa = ((Math.atan2(v.dot(e2), v.dot(e1)) / (Math.PI * 2)) + 1) % 1 * sectors - 0.5;
    const b0 = Math.min(nb - 1, Math.max(0, Math.floor(tt))), b1 = Math.min(nb - 1, b0 + 1), fb = Math.min(1, Math.max(0, tt - b0));
    const k0 = ((Math.floor(sa) % sectors) + sectors) % sectors, k1 = (k0 + 1) % sectors, fk = sa - Math.floor(sa);
    const w = (W[b0 * sectors + k0] * (1 - fk) + W[b0 * sectors + k1] * fk) * (1 - fb) + (W[b1 * sectors + k0] * (1 - fk) + W[b1 * sectors + k1] * fk) * fb;
    out[i] = Math.min(cap, Math.max(0, w - vr[i]));
  }
  return (info.fills[key] = out);
}
// trousers hang straight from the widest part of the leg instead of hugging every curve
function legFill(info) {
  if (info.legFill) return info.legFill;
  const { dom, BI, J, pos } = info, n = dom.length, out = new Float32Array(n), r = new Float32Array(n), bin = new Int16Array(n), side = new Int8Array(n);
  const mx = [new Map(), new Map()];
  const legs = [[BI['LL.hp'], BI['LL.kn'], J('LL.hp'), J('LL.an')], [BI['RL.hp'], BI['RL.kn'], J('RL.hp'), J('RL.an')]];
  for (let i = 0; i < n; i++) {
    const d = dom[i]; let s2 = -1; if (d === legs[0][0] || d === legs[0][1]) s2 = 0; else if (d === legs[1][0] || d === legs[1][1]) s2 = 1; if (s2 < 0) continue;
    const [, , h, a] = legs[s2], y = pos[i * 3 + 1], t = Math.min(1, Math.max(0, (h.y - y) / (h.y - a.y)));
    const ax = h.x + (a.x - h.x) * t, az = h.z + (a.z - h.z) * t;
    r[i] = Math.hypot(pos[i * 3] - ax, pos[i * 3 + 2] - az); bin[i] = Math.floor(y / 0.03); side[i] = s2 + 1;
    const m = mx[s2]; m.set(bin[i], Math.max(m.get(bin[i]) || 0, r[i]));
  }
  for (let i = 0; i < n; i++) if (side[i]) { const m = mx[side[i] - 1]; const a = m.get(bin[i]) || 0, b2 = m.get(bin[i] + 1) || a; out[i] = Math.min(0.022, Math.max(0, Math.max(a, b2 * 0.95) * 0.9 - r[i])); }
  return (info.legFill = out);
}
// what a garment covers, in terms of the body's own bones and rest heights
// A shoe is not a sock: a rigid shoe on each ankle bone, shaped from that foot's own footprint
// (rounded toe box, flat sole), sized to swallow the foot shell so no toe ever shows.
function makeShoes(info, mat, opt = {}) {
  const { dom, BI, J, pos } = info, n = pos.length / 3, out = [];
  for (const [bn, sx] of [['LL.an', -1], ['RL.an', 1]]) {
    const bi = BI[bn], aj = J(bn), top = aj.y + 0.02, ids = [];
    for (let i = 0; i < n; i++) if (dom[i] === bi && pos[i * 3 + 1] < top) ids.push(i);
    if (ids.length < 20) continue;
    let z0 = 1e9, z1 = -1e9; for (const i of ids) { z0 = Math.min(z0, pos[i * 3 + 2]); z1 = Math.max(z1, pos[i * 3 + 2]); }
    const NB = 16, xa = new Float32Array(NB).fill(1e9), xb = new Float32Array(NB).fill(-1e9), yt = new Float32Array(NB).fill(0);
    for (const i of ids) { const k = Math.min(NB - 1, Math.floor((pos[i * 3 + 2] - z0) / (z1 - z0 + 1e-6) * NB)); xa[k] = Math.min(xa[k], pos[i * 3]); xb[k] = Math.max(xb[k], pos[i * 3]); yt[k] = Math.max(yt[k], pos[i * 3 + 1]); }
    for (let k = 1; k < NB; k++) if (xa[k] > 1e8) { xa[k] = xa[k - 1]; xb[k] = xb[k - 1]; yt[k] = yt[k - 1]; }
    for (let k = NB - 2; k >= 0; k--) if (xa[k] > 1e8) { xa[k] = xa[k + 1]; xb[k] = xb[k + 1]; yt[k] = yt[k + 1]; }
    for (let pass = 0; pass < 2; pass++) for (const arr of [xa, xb, yt]) { const c = Float32Array.from(arr); for (let k = 1; k < NB - 1; k++) arr[k] = (c[k - 1] + c[k] * 2 + c[k + 1]) / 4; }
    const mg = opt.margin ?? 0.017, ZA = z0 - 0.012, ZB = z1 + 0.02, NU = 26, NS = 22, P = [], UV = [], I = [], C = [];
    const prof = (u) => { const f = Math.min(NB - 1.001, Math.max(0, (u * (ZB - ZA) + ZA - z0) / (z1 - z0) * NB - 0.5)), k = Math.floor(f), t = f - k, L = (a) => a[k] + (a[Math.min(NB - 1, k + 1)] - a[k]) * t; return [L(xa), L(xb), L(yt)]; };
    for (let iu = 0; iu <= NU; iu++) {
      const u = iu / NU, z = ZA + u * (ZB - ZA); let [a, bb, ty] = prof(u);
      // rounded heel and toe: the section closes off at both ends
      const endS = u < 0.12 ? Math.sqrt(Math.max(0, 1 - Math.pow((0.12 - u) / 0.12, 2))) : u > 0.8 ? Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.8) / 0.2, 2))) : 1;
      const cx = (a + bb) / 2 + (u > 0.6 ? sx * -0.004 * (u - 0.6) : 0), hw = ((bb - a) / 2 + mg) * (0.25 + 0.75 * endS);
      const ht = Math.max(0.045, Math.min(top - 0.01, ty + mg)) * (u > 0.8 ? 0.55 + 0.45 * endS : 1), toeLift = u > 0.88 ? (u - 0.88) * 0.06 : 0;
      for (let is = 0; is <= NS; is++) {
        const ang = is / NS * Math.PI * 2, c = Math.cos(ang), sn = Math.sin(ang), e = sn < 0 ? 0.25 : 0.7;
        const x = cx + Math.sign(c) * Math.pow(Math.abs(c), e) * hw * (sn < 0 ? 1 : 0.96);
        const yc = ht * 0.42, yy = yc + toeLift * (sn < 0 ? 1 : 0.3) + Math.sign(sn) * Math.pow(Math.abs(sn), e) * (sn < 0 ? yc + 0.004 : ht - yc);
        P.push(x - aj.x, yy - aj.y, z - aj.z); UV.push(is / NS * 2, u * 3); const so = yy < 0.011 ? 0.32 : 1; C.push(so, so, so);
      }
    }
    for (let iu = 0; iu < NU; iu++) for (let is = 0; is < NS; is++) { const a = iu * (NS + 1) + is, b2 = a + NS + 1; I.push(a, b2, a + 1, a + 1, b2, b2 + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
    if (!mat.userData.vc) { mat = mat.clone(); mat.vertexColors = true; mat.userData.vc = true; } const shoe = new THREE.Mesh(g, mat); shoe.name = 'shoe'; shoe.castShadow = true; shoe.userData.bone = bn; out.push(shoe);
  }
  return out;
}
// Trousers are tubes, not leggings: past the crotch each leg of cloth stands off the leg on a straight,
// slowly tapering round section (never tighter than the shell, never crossing the midline).
function legTubes(geo, on, info, rTop, rBot, crotchY) {
  const p = geo.attributes.position.array, n = on.length, { dom, BI, J } = info;
  for (const [hpN, knN, anN, side] of [['LL.hp', 'LL.kn', 'LL.an', -1], ['RL.hp', 'RL.kn', 'RL.an', 1]]) {
    const A = J(hpN), Bv = J(anN), ax = new THREE.Vector3().subVectors(Bv, A), L = ax.length(); ax.normalize();
    const set = new Set([BI[hpN], BI[knN], BI[anN]]), v = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();
    for (let i = 0; i < n; i++) { if (!on[i] || !set.has(dom[i])) continue;
      v.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); if (Math.sign(v.x) !== side && Math.abs(v.x) > 0.02) continue;
      const t = Math.min(1, Math.max(0, d.subVectors(v, A).dot(ax) / L)); c.copy(A).addScaledVector(ax, t * L); d.subVectors(v, c); const r = d.length(); if (r < 1e-5) continue;
      const w = smoothstep(crotchY + 0.02, crotchY - 0.09, v.y), R = rTop + (rBot - rTop) * t;
      let nr = Math.max(r, r + (R - r) * w); d.multiplyScalar(nr / r); const nx = c.x + d.x;
      if (Math.sign(nx) !== side || Math.abs(nx) < 0.004) d.x = side * 0.004 - c.x;
      p[i * 3] = c.x + d.x; p[i * 3 + 1] = c.y + d.y; p[i * 3 + 2] = c.z + d.z; }
  }
  geo.attributes.position.needsUpdate = true;
}
// Cloth uvs from cylinders round each limb and the trunk, in metres, so the weave runs straight and even
// instead of swirling with the body's own uv layout. Triangles across the seam get their own copies.
function clothUV(geo, on, tri, info, scale = 1 / 1.4) {
  const p = geo.attributes.position.array, n = p.length / 3, { dom, BI, J } = info, uv = new Float32Array(n * 2);
  const regions = [];
  const limb = (names, a, b, seamDir, rr) => regions.push({ set: new Set(names.map(x => BI[x]).filter(x => x !== undefined)), a: J(a), b: J(b), seam: seamDir, rr });
  const fingers = (s) => { const o = []; for (let i = 0; i <= 4; i++) for (let j = 1; j <= 3; j++) o.push(s + '.f' + i + j); return o; };
  limb(['LL.hp', 'LL.kn', 'LL.an'], 'LL.hp', 'LL.an', new THREE.Vector3(1, 0, 0), 0.08);
  limb(['RL.hp', 'RL.kn', 'RL.an'], 'RL.hp', 'RL.an', new THREE.Vector3(-1, 0, 0), 0.08);
  limb(['L.sh', 'L.el', 'L.wr', ...fingers('L')], 'L.sh', 'L.wr', new THREE.Vector3(1, 0, 0), 0.05);
  limb(['R.sh', 'R.el', 'R.wr', ...fingers('R')], 'R.sh', 'R.wr', new THREE.Vector3(-1, 0, 0), 0.05);
  const hip = J('hips'); regions.push({ set: null, a: new THREE.Vector3(hip.x, 2, hip.z), b: new THREE.Vector3(hip.x, 0, hip.z), seam: new THREE.Vector3(0, 0, -1), rr: 0.15 });
  const reg = new Int8Array(n), ang = new Float32Array(n), v = new THREE.Vector3(), d = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  regions.forEach(R => { R.ax = new THREE.Vector3().subVectors(R.b, R.a).normalize(); R.e1 = R.seam.clone().addScaledVector(R.ax, -R.seam.dot(R.ax)).normalize().negate(); R.e2 = new THREE.Vector3().crossVectors(R.ax, R.e1); });
  for (let i = 0; i < n; i++) { if (!on[i]) continue; let k = regions.findIndex(R => R.set && R.set.has(dom[i])); if (k < 0) k = regions.length - 1; reg[i] = k; const R = regions[k];
    v.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); d.subVectors(v, R.a); const h = d.dot(R.ax); d.addScaledVector(R.ax, -h);
    ang[i] = Math.atan2(d.dot(R.e2), d.dot(R.e1)); uv[i * 2] = ang[i] * R.rr * scale; uv[i * 2 + 1] = -h * scale + k * 0.37; }
  // split triangles that run across a seam (angle wrap) or between two regions' uv islands
  const extra = new Map(), add = [];
  const dup = (i, du) => { const key = i + ':' + du; if (extra.has(key)) return extra.get(key); const j = n + add.length; add.push([i, du]); extra.set(key, j); return j; };
  for (let t = 0; t < tri.length; t += 3) { const a = tri[t], b = tri[t + 1], c = tri[t + 2]; if (!(on[a] || on[b] || on[c])) continue;
    const ids = [a, b, c]; const k = reg[ids.find(x => on[x]) ?? a];
    for (let q = 0; q < 3; q++) if (!on[ids[q]] || reg[ids[q]] !== k) { /* a snapped edge corner or another region: give it this region's mapping */ }
    const angs = ids.map(x => ang[x]); if (Math.max(...angs) - Math.min(...angs) > Math.PI) for (let q = 0; q < 3; q++) if (angs[q] < 0) tri[t + q] = dup(ids[q], 2 * Math.PI * regions[k].rr * scale); }
  const m = n + add.length, grow = (attr) => { const src = attr.array, sz = attr.itemSize, dst = new src.constructor(m * sz); dst.set(src); add.forEach(([i], j) => { for (let q = 0; q < sz; q++) dst[(n + j) * sz + q] = src[i * sz + q]; }); return new THREE.BufferAttribute(dst, sz, attr.normalized); };
  for (const name of Object.keys(geo.attributes)) if (name !== 'uv') geo.setAttribute(name, grow(geo.attributes[name]));
  const uv2 = new Float32Array(m * 2); uv2.set(uv); add.forEach(([i, du], j) => { uv2[(n + j) * 2] = uv[i * 2] + du; uv2[(n + j) * 2 + 1] = uv[i * 2 + 1]; });
  geo.setAttribute('uv', new THREE.BufferAttribute(uv2, 2));
  const w = geo.userData.weld, w2 = new (w.constructor)(m); w2.set(w); add.forEach(([i], j) => { w2[n + j] = w[i]; }); geo.userData.weld = w2;
}
// how far forward the trunk's skin reaches at a height (within |x| < halfW), and how far out it reaches to one side
function frontZ(info, y, halfW) { const p = info.pos; let z = -9; for (let i = 0; i < p.length / 3; i++) { const yy = p[i * 3 + 1]; if (Math.abs(yy - y) < 0.02 && Math.abs(p[i * 3]) < halfW && info.armW[i] < 0.2) z = Math.max(z, p[i * 3 + 2]); } return z > -9 ? z : 0.1; }
function surfZ(info, x, y, side) { const p = info.pos; let z = side > 0 ? -9 : 9; for (let i = 0; i < p.length / 3; i++) { if (Math.abs(p[i * 3 + 1] - y) < 0.025 && Math.abs(p[i * 3] - x) < 0.025 && info.armW[i] < 0.2) z = side > 0 ? Math.max(z, p[i * 3 + 2]) : Math.min(z, p[i * 3 + 2]); } return Math.abs(z) > 5 ? side * 0.1 : z; }
function sideX(info, y, sgn) { const p = info.pos; let x = 0; for (let i = 0; i < p.length / 3; i++) { const yy = p[i * 3 + 1]; if (Math.abs(yy - y) < 0.025 && info.armW[i] < 0.1 && Math.abs(p[i * 3 + 2]) < 0.2) { const v = p[i * 3] * sgn; if (v > x) x = v; } } return x * sgn; }
function garmentSpecs(o, info, m, hsh) {
  const { dom, BI, J, pos } = info, b = (n) => BI[n];
  const Y = (i) => pos[i * 3 + 1];
  const isArmU = (d) => d === b('L.sh') || d === b('R.sh'), isArmF = (d) => d === b('L.el') || d === b('R.el');
  const isHand = (d) => d === b('L.wr') || d === b('R.wr') || (d >= b('L.f01') && d <= b('L.f43')) || (d >= b('R.f01') && d <= b('R.f43'));
  const isThigh = (d) => d === b('LL.hp') || d === b('RL.hp'), isShin = (d) => d === b('LL.kn') || d === b('RL.kn'), isFoot = (d) => d === b('LL.an') || d === b('RL.an');
  const waistY = J('spine').y + 0.02, hipY = J('hips').y, ankleY = J('LL.an').y, kneeY = J('LL.kn').y;
  const shY = J('L.sh').y, elY = J('L.el').y, wrY = J('L.wr').y, neckY = J('neck').y;
  const S = [];
  const kind = o.outfit;
  const shirt = (key, mat, opt = {}) => { const groups = ['body', 'head'];
    const sleeve = opt.sleeve ?? 'short', hem = opt.hem ?? hipY - 0.06, collar = opt.collar ?? neckY + 0.01, t = opt.thick ?? 0.005, loose = opt.loose ?? 0.006;
    const cutU = sleeve === 'short' ? (shY + elY) / 2 - 0.02 : sleeve === 'elbow' ? elY - 0.02 : -9;
    const cutF = sleeve === 'long' ? wrY + 0.01 : 9;
    const nz = J('neck').z, dip = opt.dip ?? 0.035;
    const neckline = (i) => { const z = pos[i * 3 + 2], x = pos[i * 3]; return collar - Y(i) - dip * smoothstep(nz, nz + 0.08, z) * (1 - smoothstep(0.03, 0.09, Math.abs(x))); };
    S.push({ key, mat, groups, posPasses: opt.posPasses ?? 10, sink: 0.003, extra: (geo, on, tri) => clothUV(geo, on, tri, info), sel: () => (i) => { const d = dom[i], y = Y(i); let f = -1; if (d === b('spine')) f = 1; else if (d === b('neck')) f = 1; else if (d === b('hips') || isThigh(d)) f = y - hem; else if (isArmU(d)) f = y - cutU; else if (isArmF(d)) f = y - cutF; if (f > 0 && y > shY - 0.08 && (d === b('spine') || d === b('neck') || isArmU(d))) f = Math.min(f, neckline(i)); return f; },
      thick: () => { const tf = tubeFill(info, 'torso' + (opt.hang ? 'H' : ''), (i) => (dom[i] === b('spine') || dom[i] === b('hips') || dom[i] === b('neck') || isArmU(dom[i])) && info.armW[i] < 0.75, J('neck'), new THREE.Vector3(J('hips').x, J('hips').y - 0.35, J('hips').z), 0.025, 20, !!opt.hang, 0.995, opt.cap ?? (opt.hang ? 0.035 : 0.025));
        const afL = tubeFill(info, 'armL' + (opt.hang ? 'H' : ''), (i) => (dom[i] === b('L.sh') || dom[i] === b('L.el')) && info.armW[i] > 0.5, J('L.sh'), J('L.wr'), 0.03, 14, !!opt.hang, 0.985, opt.hang ? 0.05 : 0.02);
        const afR = tubeFill(info, 'armR' + (opt.hang ? 'H' : ''), (i) => (dom[i] === b('R.sh') || dom[i] === b('R.el')) && info.armW[i] > 0.5, J('R.sh'), J('R.wr'), 0.03, 14, !!opt.hang, 0.985, opt.hang ? 0.05 : 0.02);
        const dr = opt.drape ?? 0.6;
        return (i) => { const d = dom[i], y = Y(i); const torso = d === b('spine') || d === b('hips') || d === b('neck'); const top = smoothstep(shY + 0.03, shY - 0.1, y) * (opt.tuck ? smoothstep(waistY - 0.04, waistY + 0.08, y) : 1), aw = Math.min(1, info.armW[i]); return t + (loose * 0.6 + tf[i] * dr * top) * (1 - aw) + (afL[i] + afR[i]) * dr * 0.8 * smoothstep(shY, shY - 0.08, y) * aw; }; } });
  };
  const pants = (key, mat, opt = {}) => {
    const top = opt.top ?? waistY, bottom = opt.bottom ?? ankleY + 0.035, t = opt.thick ?? 0.006;
    const fl1 = tubeFill(info, 'legL' + (opt.hang ? 'H' : ''), (i) => dom[i] === b('LL.hp') || dom[i] === b('LL.kn'), J('LL.hp'), J('LL.an'), 0.03, 14, !!opt.hang, 0.99, opt.hang ? 0.045 : 0.025), fl2 = tubeFill(info, 'legR' + (opt.hang ? 'H' : ''), (i) => dom[i] === b('RL.hp') || dom[i] === b('RL.kn'), J('RL.hp'), J('RL.an'), 0.03, 14, !!opt.hang, 0.99, opt.hang ? 0.045 : 0.025), fill = { length: 0 };
    const tube = opt.tube; S.push({ key, mat, extra: (geo, on, tri) => { if (tube) legTubes(geo, on, info, tube[0], tube[1], hipY - 0.07); clothUV(geo, on, tri, info); }, sel: () => (i) => { const d = dom[i], y = Y(i); if (d === b('hips')) return top - y; if (d === b('spine')) return top - 0.005 - y; if (isThigh(d)) return 1; if (isShin(d) || isFoot(d)) return y - bottom; return -1; },
      thick: () => (i) => t + (opt.flare ? smoothstep(kneeY, ankleY, Y(i)) * opt.flare : 0) + (opt.baggy ? opt.baggy * smoothstep(top, kneeY, Y(i)) * 0.6 : 0) + (opt.tube ? 0 : (fl1[i] + fl2[i]) * (opt.drape ?? 0.6)) });
  };
  const shoes = (key, mat, opt = {}) => {
    const top = opt.top ?? ankleY + 0.045, t = opt.thick ?? 0.007; S.shoeMat = mat; S.shoeMargin = t + 0.01 + (opt.top > kneeY - 0.2 ? 0.004 : 0);
    S.push({ key, mat, sel: () => (i) => { const d = dom[i], y = Y(i); return (isFoot(d) || isShin(d)) ? top - y : -1; }, thick: () => (i) => t + (Y(i) < 0.03 ? 0.006 : 0) + (isFoot(dom[i]) ? 0.004 : 0) });
  };
  const gloves = (key, mat, opt = {}) => { const top = opt.top ?? wrY + 0.05; S.push({ key, mat, sel: () => (i) => { const d = dom[i]; return isHand(d) ? 1 : isArmF(d) ? top - Y(i) : -1; }, thick: () => () => opt.thick ?? 0.003 }); };
  const band = (key, mat, base, y0, y1, extra = 0.003) => { S.push({ key, mat, hides: false, shadow: false, sel: () => (i) => { const y = Y(i); return base(dom[i], y) ? Math.min(y - y0, y1 - y) : -1; }, thick: () => () => extra }); };
  if (kind === 'instructor') {
    shirt('shirt', m.shirt, o.police ? { sleeve: 'short', hem: hipY - 0.03, loose: 0.002, tuck: true, thick: 0.004 } : { sleeve: 'short', hem: hipY - 0.01, loose: 0.006, hang: true, drape: 0.7 });
    pants('pants', m.pants, { baggy: 0.004, tube: [0.088, 0.064], thick: o.police ? 0.012 : undefined });
    shoes('boots', m.shoes, { top: ankleY + 0.09, thick: 0.009 });
  } else if (kind === 'recruit') {
    shirt('shirt', m.shirt, { sleeve: 'short', hem: hipY - 0.03, loose: 0.002, tuck: true, thick: 0.004 });
    pants('pants', m.pants, { thick: 0.012, bottom: ankleY + 0.04, tube: [0.092, 0.072] });
    shoes('boots', m.shoes, { top: ankleY + 0.07, thick: 0.009 });
  } else if (kind === 'turnout') {
    shirt('coat', m.shirt, { sleeve: 'long', hem: hipY - 0.1, collar: neckY + 0.07, dip: 0.015, thick: 0.02, loose: 0.01, hang: true, drape: 0.9, cap: 0.06 });
    pants('pants', m.pants, { top: waistY + 0.05, thick: 0.018, bottom: ankleY + 0.045, tube: [0.11, 0.1] });
    shoes('boots', m.shoes, { top: ankleY + 0.075, thick: 0.009 });
    if (!o.noGloves) gloves('gloves', m.gloves, { top: wrY + 0.06, thick: 0.006 });
    // reflective trim: round the coat hem, chest and sleeves, and round the trouser cuffs
    const coatArea = (d, y) => d === b('spine') || d === b('hips') || isArmF(d) || isArmU(d);
    const torsoA = (d) => d === b('spine') || d === b('hips');
    const hemY = hipY - 0.072, chestY = shY - 0.135, armY = wrY + 0.075, legY = kneeY - 0.215;
    S.push({ key: 'trim', mat: m.reflect, hides: false, shadow: false, sel: () => (i) => { const d = dom[i], y = Y(i); let f = -1;
      if (torsoA(d)) f = 0.022 - Math.abs(y - chestY); else if (isArmF(d)) f = 0.022 - Math.abs(y - armY);
      return f > 0 ? f : -1; }, thick: () => { const coat = S.find(q => q.key === 'coat').thick(), pn = S.find(q => q.key === 'pants').thick(); return (i) => (isShin(dom[i]) ? pn(i) : coat(i)) + 0.004; } });
    void coatArea;
  } else if (kind === 'pajamas') {
    const kid = o.height < 1.4;
    shirt('shirt', m.shirt, { sleeve: o.shortSleeves ? 'short' : 'long', hem: hipY - 0.05, loose: 0.006, hang: true, drape: 0.8 });
    pants('pants', m.pants, { bottom: ankleY + 0.05, tube: kid ? [0.07, 0.06] : [0.088, 0.076] });
    if (o.robe) S.push({ key: 'robe', mat: m.robe, sel: () => (i) => { const d = dom[i], y = Y(i); return (d === b('spine') || d === b('hips') || isArmU(d) || isArmF(d) && y > wrY + 0.06 || isThigh(d) || (isShin(d) && y > kneeY - 0.15)) && !(d === b('neck')); }, thick: () => (i) => 0.014 + 0.02 * smoothstep(hipY, kneeY, Y(i)) });
    void kid;
  } else {
    // casual: a top, trousers or jeans, and shoes
    const sleeve = o.longSleeves || (!o.day && hsh > 0.55) ? 'long' : 'short';
    shirt('shirt', m.shirt, { sleeve, hem: hipY - 0.035, loose: 0.006, hang: true, drape: 0.75 });
    pants('pants', m.pants, { tube: o.height < 1.4 ? [0.066, 0.05] : o.female ? [0.08, 0.056] : [0.086, 0.062] });
    shoes('shoes', m.shoes, { top: ankleY + 0.04, thick: 0.008 });
  }
  if (o.police) { band('belt', m.belt, (d) => d === b('hips') || d === b('spine'), waistY - 0.045, waistY - 0.0, 0.022); }
  // the crossbody strap is a smooth ribbon built in makePersonMH; here we only mark where the bag hangs
  if (kind === 'casual' && o.height >= 1.4 && (o.bag || o.diaperBag)) { const Bh = J('RL.hp'); S.bagAt = { x: Bh.x + 0.08, y: Bh.y + 0.02 }; }
  if (o.vest || (o.police && o.hiVis)) S.push({ key: 'vest', mat: m.vest, hides: false, posPasses: 12, extra: (geo, on, tri) => clothUV(geo, on, tri, info), sel: () => (i) => { const d = dom[i], y = Y(i); return (d === b('spine') || (d === b('hips') && y > (o.police ? waistY - 0.01 : hipY - 0.02))) && y < shY + 0.02; }, thick: () => { const sh = S.find(q => q.key === 'shirt'); const st = sh ? sh.thick() : () => 0.01; return (i) => st(i) + 0.012; } });
  return S;
}

// hair: a shell over the scalp, thicker on top, fading at the hairline
function hairSpec(o, info, style, colorHex) {
  const scalp = info.scalp, pos = info.pos, J = info.J;
  const top = J('head').y + 0.1, hc = J('head');
  let hw = 0; for (let i = 0; i < scalp.length; i++) if (pos[i * 3 + 1] > hc.y + 0.02 && pos[i * 3 + 1] < hc.y + 0.06) hw = Math.max(hw, Math.abs(pos[i * 3] - hc.x));
  const earTop = hc.y + 0.065;
  let headTop = -9; for (let i = 0; i < scalp.length; i++) if (scalp[i] > 120) headTop = Math.max(headTop, pos[i * 3 + 1]);
  // how far above the front hairline a vertex sits (1 well above it, 0 at it); the hair thins and fades to it
  const frontK = (i) => { const x = Math.abs(pos[i * 3] - hc.x), y = pos[i * 3 + 1], zf = pos[i * 3 + 2] - hc.z; if (zf <= 0.02) return 1; const fl = headTop - 0.068 + 0.01 * smoothstep(0.015, 0.045, x) - 0.06 * smoothstep(0.045, 0.075, x), w = smoothstep(0.02, 0.06, zf); return 1 - w + w * smoothstep(fl, fl + 0.035, y); };
  const th = { short: [0.005, 0.016], medium: [0.007, 0.024], curly: [0.01, 0.03], tail: [0.005, 0.014], bun: [0.005, 0.014], loose: [0.007, 0.018], balding: [0.003, 0.004], buzz: [0.0015, 0.003] }[style] || [0.005, 0.015];
  const mat = new THREE.MeshStandardMaterial({ map: PPL.hairTexture(colorHex, style === 'curly'), roughness: 0.78, vertexColors: true, alphaHash: true, side: THREE.FrontSide });
  mat.color.set('#ffffff');
  return { key: 'hair-' + style, mat, groups: ['head', 'body'], hides: false, sel: () => (i) => { const x = Math.abs(pos[i * 3] - hc.x), y = pos[i * 3 + 1], z = pos[i * 3 + 2]; if (style === 'balding' && y > top - 0.025 && z > -0.06) return -1; const earZone = (x - (hw - 0.008)) * 40 + (earTop - 0.022 - y) * 40 + (0.035 - Math.abs(z - hc.z)) * 40; const zf = z - hc.z, fl = headTop - 0.068 + 0.01 * smoothstep(0.015, 0.045, x) - 0.06 * smoothstep(0.045, 0.075, x), front = zf > 0.02 ? (y - fl) * 12 * smoothstep(0.02, 0.06, zf) + (1 - smoothstep(0.02, 0.06, zf)) : 1; return Math.min(scalp[i] / 255 - (style === 'buzz' || style === 'balding' ? 0.3 : 0.04), front, earZone > 0 ? -Math.min(1, earZone) * 0.3 : 1); },
    thick: () => (i) => (th[0] + (th[1] - th[0]) * smoothstep(top - 0.08, top - 0.01, pos[i * 3 + 1])) * smoothstep(0.04, 0.7, scalp[i] / 255) * Math.pow(frontK(i), 2),
    extra: (geo, on) => { const n = on.length, c = new Float32Array(n * 4); for (let i = 0; i < n; i++) { c[i * 4] = c[i * 4 + 1] = c[i * 4 + 2] = 1; const sv = scalp[i] / 255, rag = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1; const fk = frontK(i), edge = Math.min(smoothstep(0.04, 0.18, sv), smoothstep(0, 0.45, fk)); c[i * 4 + 3] = Math.min(1, Math.pow(edge, 0.6) * 1.15) * (edge > 0.45 ? 1 : 0.55 + 0.45 * rag); } geo.setAttribute('color', new THREE.BufferAttribute(c, 4)); } };
}


// the outline of this body's head: radius by height and by direction round it, for fitting hair
function headProfile(B) {
  if (B.shape.headProf) return B.shape.headProf;
  const { meta } = PPL.peopleData(), A = PPL.peopleData().A, g = meta.groups.head, P = B.shape.pos;
  const hj = B.shape.joints[B.sk.BI.head], top = B.shape.marks.headTop.y, cz = hj.z + 0.01;
  const NY = 24, NA = 24, y0 = hj.y - 0.08, y1 = top + 0.005, R = new Float32Array(NY * NA);
  for (let i = g[0]; i < g[0] + g[1]; i++) {
    const v = A.index[i], x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2] - cz;
    const yb = Math.floor((y - y0) / (y1 - y0) * NY); if (yb < 0 || yb >= NY) continue;
    const ab = Math.floor(((Math.atan2(x, z) / (Math.PI * 2)) + 1) % 1 * NA) % NA;
    R[yb * NA + ab] = Math.max(R[yb * NA + ab], Math.hypot(x, z));
  }
  for (let k = NY * NA - 1; k >= 0; k--) if (!R[k]) R[k] = R[Math.min(NY * NA - 1, k + NA)] || 0.06;
  const r = (y, a) => {
    const fy = Math.min(NY - 1.001, Math.max(0, (y - y0) / (y1 - y0) * NY - 0.5)), fa = (((a / (Math.PI * 2)) + 1) % 1) * NA - 0.5;
    const yb = Math.floor(fy), ty = fy - yb, ab = Math.floor(fa), ta = fa - ab, A0 = (ab + NA) % NA, A1 = (ab + 1) % NA;
    const g2 = (yy, aa) => R[Math.min(NY - 1, yy) * NA + aa];
    return (g2(yb, A0) * (1 - ta) + g2(yb, A1) * ta) * (1 - ty) + (g2(yb + 1, A0) * (1 - ta) + g2(yb + 1, A1) * ta) * ty;
  };
  return (B.shape.headProf = { r, cz, top, hj, y0 });
}
// longer hair that the scalp shell can't make: a bun, a ponytail, or hair hanging loose to the shoulders
// ---------------------------------------------------------------- hair pieces
// Hair is its own mesh on the head bone, not a coat of paint on the scalp: a dense shell laid over a
// spherical map of the skull, with a real hairline (forehead, temples, sideburns, behind the ears and the
// nape), thickness for volume, and strand cards that break up the edge and stand off the crown.
const HAIR_STYLE = {
  buzz:    { th: 0.003,  edge: 0.002, cards: 0,   tuft: 0,   front: 0.046, nape: 0.16 },
  short:   { th: 0.015,  edge: 0.006, cards: 90,  tuft: 40,  front: 0.042, nape: 0.165 },
  medium:  { th: 0.022,  edge: 0.008, cards: 110, tuft: 70,  front: 0.039, nape: 0.172 },
  curly:   { th: 0.034,  edge: 0.012, cards: 90,  tuft: 120, front: 0.037,  nape: 0.17, curly: true },
  balding: { th: 0.01,   edge: 0.005, cards: 60,  tuft: 0,   front: 0.2,   nape: 0.165, bald: true },
  loose:   { th: 0.014,  edge: 0.008, cards: 120, tuft: 30,  front: 0.04, nape: 0.19, long: true },
  tail:    { th: 0.012,  edge: 0.008, cards: 100, tuft: 0,   front: 0.04, nape: 0.17, sleek: true },
  bun:     { th: 0.012,  edge: 0.008, cards: 100, tuft: 0,   front: 0.04, nape: 0.17, sleek: true },
  braids:  { th: 0.012,  edge: 0.008, cards: 60,  tuft: 0,   front: 0.04, nape: 0.17, sleek: true },
};
const strandTexCache = new Map();
// strand textures as raw pixel data (no canvas, so semi-clear pixels keep their colour)
function hairDataTex(hex, curly, cards) {
  const key = hex + (curly ? 'c' : '') + (cards ? 'k' : 's'); if (strandTexCache.has(key)) return strandTexCache.get(key);
  const S = 256, d = new Uint8Array(S * S * 4), hc = new THREE.Color(hex).convertLinearToSRGB(); let sd = 7 + hex.length; const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  if (!cards) { for (let i = 0; i < S * S; i++) { d[i * 4] = hc.r * 255 * 0.55; d[i * 4 + 1] = hc.g * 255 * 0.55; d[i * 4 + 2] = hc.b * 255 * 0.55; d[i * 4 + 3] = 155; } }
  const N = cards ? 110 : 900;
  for (let k = 0; k < N; k++) {
    const x0 = rr() * S, y0 = cards ? 0 : rr() * S, len = cards ? S * (0.55 + rr() * 0.45) : S * (0.25 + rr() * 0.5), clump = 0.5 + 0.5 * Math.sin(x0 * 0.09 + 1.3) * Math.sin(x0 * 0.031), sh = (0.62 + rr() * 0.6) * (0.85 + clump * 0.35), w = cards ? 0.7 + rr() * 1.0 : 0.45 + rr() * 0.6, ph = rr() * 6;
    for (let s2 = 0; s2 < len; s2++) { const t = s2 / len, yy = Math.floor(y0 + s2) % S, xc = x0 + (curly ? Math.sin(s2 * 0.18 + ph) * 3.5 : Math.sin(s2 * 0.03 + ph) * 2), ww = w * (cards ? 1 - t * 0.75 : 1);
      for (let xx = Math.floor(xc - ww - 1); xx <= Math.ceil(xc + ww + 1); xx++) { const cov = Math.max(0, 1 - Math.abs(xx - xc) / (ww + 0.5)); if (cov <= 0) continue; const ix = (((xx % S) + S) % S + yy * S) * 4;
        const al = cards ? cov * (1 - t * 0.55) * 255 : 255, tip = cards ? 1 + t * 0.25 : 1;
        if (cards) { if (al > d[ix + 3]) { d[ix] = Math.min(255, hc.r * 255 * sh * tip); d[ix + 1] = Math.min(255, hc.g * 255 * sh * tip); d[ix + 2] = Math.min(255, hc.b * 255 * sh * tip); d[ix + 3] = al; } }
        else { const m = cov * 0.85; d[ix + 3] = Math.max(d[ix + 3], 155 + 100 * cov); d[ix] = d[ix] * (1 - m) + Math.min(255, hc.r * 255 * sh) * m; d[ix + 1] = d[ix + 1] * (1 - m) + Math.min(255, hc.g * 255 * sh) * m; d[ix + 2] = d[ix + 2] * (1 - m) + Math.min(255, hc.b * 255 * sh) * m; } } } }
  if (curly && !cards) for (let k = 0; k < 700; k++) {   // tight curls: small shaded rings packed over the strands
    const cx = rr() * S, cy = rr() * S, rad = 4 + rr() * 5, sh = 0.55 + rr() * 0.8;
    for (let yy = Math.floor(cy - rad - 2); yy <= cy + rad + 2; yy++) for (let xx = Math.floor(cx - rad - 2); xx <= cx + rad + 2; xx++) {
      const dd = Math.hypot(xx - cx, yy - cy), ring = Math.max(0, 1 - Math.abs(dd - rad) / 1.1); if (ring <= 0) continue;
      const lit = sh * (0.65 + 0.7 * Math.max(0, -(yy - cy) / rad)), ix = ((((xx % S) + S) % S) + (((yy % S) + S) % S) * S) * 4, m = ring * 0.95; d[ix + 3] = Math.max(d[ix + 3], 155 + 100 * ring);
      d[ix] = d[ix] * (1 - m) + Math.min(255, hc.r * 255 * lit) * m; d[ix + 1] = d[ix + 1] * (1 - m) + Math.min(255, hc.g * 255 * lit) * m; d[ix + 2] = d[ix + 2] * (1 - m) + Math.min(255, hc.b * 255 * lit) * m; } }
  if (cards) for (let i = 0; i < S * S; i++) if (!d[i * 4 + 3]) { d[i * 4] = hc.r * 200; d[i * 4 + 1] = hc.g * 200; d[i * 4 + 2] = hc.b * 200; }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.wrapT = cards ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  strandTexCache.set(key, t); return t;
}
function strandTexture(hex, curly) { return hairDataTex(hex, curly, true); }
function hairNoise(x, y, sd) {
  const h = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7 + sd * 74.7) * 43758.5453; return v - Math.floor(v); };
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  return (h(i, j) * (1 - ux) + h(i + 1, j) * ux) * (1 - uy) + (h(i, j + 1) * (1 - ux) + h(i + 1, j + 1) * ux) * uy;
}
function makeHairPiece(o, B, info, style, hex, opt = {}) {
  const S = HAIR_STYLE[style] || HAIR_STYLE.short, P = B.shape.pos, dom = info.dom, hb = B.sk.BI.head;
  const hj = B.shape.joints[hb], top = B.shape.marks.headTop.y, eyeY = B.shape.marks.eyeL ? B.shape.marks.eyeL.y : top - 0.11;
  const C = new THREE.Vector3(hj.x, (top + eyeY) / 2, hj.z + 0.012);
  // spherical map of the skull: radius of the outermost skin in each (azimuth, elevation) bin
  const NA = 64, NE = 40, e0 = -1.2, e1 = Math.PI / 2, R = new Float32Array(NA * NE);
  const bin = (x, y, z) => { const dx = x - C.x, dy = y - C.y, dz = z - C.z, r = Math.hypot(dx, dy, dz), az = Math.atan2(dx, dz), el = Math.asin(Math.max(-1, Math.min(1, dy / (r || 1)))); return [Math.floor(((az / (Math.PI * 2)) + 1.5) % 1 * NA) % NA, Math.floor((el - e0) / (e1 - e0) * NE), r]; };
  for (let i = 0; i < P.length / 3; i++) { if (dom[i] !== hb) continue; const [a, e, r] = bin(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); if (e < 0 || e >= NE) continue; R[e * NA + a] = Math.max(R[e * NA + a], r); }
  // fill gaps and smooth (the scalp has few vertices)
  for (let pass = 0; pass < 6; pass++) { const R2 = new Float32Array(R); for (let e = 0; e < NE; e++) for (let a = 0; a < NA; a++) { let s2 = 0, c2 = 0; for (let de = -1; de <= 1; de++) for (let da = -1; da <= 1; da++) { const ee = Math.min(NE - 1, Math.max(0, e + de)), aa = (a + da + NA) % NA, v = R[ee * NA + aa]; if (v) { s2 += v; c2++; } } if (c2) R2[e * NA + a] = R[e * NA + a] ? R[e * NA + a] * 0.5 + s2 / c2 * 0.5 : s2 / c2; } R.set(R2); }
  // no stray spikes: keep every bin near the median of its ring
  for (let e = 0; e < NE; e++) { const row = Array.from(R.subarray(e * NA, e * NA + NA)).filter(v => v > 0).sort((a, b) => a - b), med = row[row.length >> 1] || 0.08; for (let a = 0; a < NA; a++) R[e * NA + a] = Math.min(R[e * NA + a] || med, med * (e > NE * 0.8 ? 1.06 : 1.3)); }
  const rad = (az, el) => { const fa = (((az / (Math.PI * 2)) + 1.5) % 1) * NA - 0.5, fe = Math.min(NE - 1.001, Math.max(0, (el - e0) / (e1 - e0) * NE - 0.5)); const a0 = Math.floor(fa), ta = fa - a0, e0i = Math.floor(fe), te = fe - e0i, A0 = (a0 + NA) % NA, A1 = (a0 + 1) % NA, E1 = Math.min(NE - 1, e0i + 1);
    return (R[e0i * NA + A0] * (1 - ta) + R[e0i * NA + A1] * ta) * (1 - te) + (R[E1 * NA + A0] * (1 - ta) + R[E1 * NA + A1] * ta) * te || 0.09; };
  const dirOf = (az, el) => new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  // hairline as a height on the head for each azimuth (0 = straight ahead), in metres below the top of the head
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const lineDrop = (az) => { const A = Math.abs(az);
    const front = S.front + (o.female ? -0.004 : 0.006 * Math.min(1, (o.age || 0) / 3)), temple = front + 0.014 + (o.female ? 0 : 0.008 * Math.min(1, (o.age || 0) / 3));
    if (A < 0.55) return front + (temple - front) * sm(0.2, 0.55, A);
    if (A < 1.25) return temple + (0.125 - temple) * sm(0.55, 1.25, A);   // down to the sideburn
    if (A < 1.95) return 0.105;                                              // over the ear
    return 0.125 + (S.nape - 0.125) * sm(1.95, 2.7, A); };
  const capY = opt.underHelmet ? top - (opt.rim || 0.085) : 9;
  const hairAt = (az, el) => { const d = dirOf(az, el), r = rad(az, el), y = C.y + d.y * r, A = Math.abs(az);
    let m = (top - y) < lineDrop(az) ? 1 : 0;
    // soft edge band 1.2 cm wide
    const edgeDist = lineDrop(az) - (top - y);
    if (S.bald) { const up = (top - y) - (0.056 - 0.012 * sm(1.8, 2.8, A)), side = (A - 1.4) * 0.05; const e2 = Math.min(edgeDist, up, side); return { m: e2 > 0 ? 1 : 0, r, y, edgeDist: e2 }; }
    if (y > capY) return { m: 0, r, y, edgeDist: -1 };
    return { m, r, y, edgeDist }; };
  // shell grid
  const pos = [], uv = [], col = [], idx = [], NAs = 72, NEs = 36, grid = [];
  for (let j = 0; j <= NEs; j++) { const el = e0 + 0.1 + (e1 - (e0 + 0.1)) * (j / NEs); grid.push([]);
    for (let i = 0; i <= NAs; i++) { const az = -Math.PI + (i / NAs) * Math.PI * 2, h = hairAt(az, Math.min(el, 1.565));
      if (h.edgeDist < -0.012) { grid[j].push(-1); continue; }
      const back = sm(1.7, 2.6, Math.abs(az)), wide = S.bald ? 0.018 : 0, fade = sm(-0.012 - back * 0.01, 0.004 + back * 0.012 + wide, h.edgeDist), prof = S.long ? 0.6 + 0.4 * sm(0.0, 0.9, el) : 0.3 + 0.7 * sm(0.15, 1.0, el), th = (S.edge + (S.th - S.edge) * sm(0.0, 0.035, h.edgeDist)) * prof * (opt.underHelmet ? 0.4 : 1);
      const lump = hairNoise(az * (S.curly ? 7 : 3.2) + 11, el * (S.curly ? 7 : 3.2), o.seed || 1) * 2 - 1, fine = hairNoise(az * 16, el * 16, (o.seed || 1) + 5) * 2 - 1;
      const d = dirOf(az, Math.min(el, 1.565)), r = h.r + 0.0015 + th * Math.max(0.15, fade) * (1 + lump * (S.curly ? 0.45 : 0.32) + fine * (S.curly ? 0.25 : 0.1));
      const p0 = C.clone().addScaledVector(d, r);
      // gravity: thicker hair settles slightly down the sides and back
      if (!S.sleek) p0.y -= th * 0.25 * (1 - d.y);
      grid[j].push(pos.length / 3); pos.push(p0.x - hj.x, p0.y - hj.y, p0.z - hj.z);
      // strands run away from the crown: u around the head, v down from the top
      uv.push(i / NAs * (S.curly ? 2.5 : 4), (1 - (el - e0) / (e1 - e0)) * (S.curly ? 1.1 : 1.6));
      const sh = 1.05 + 0.2 * d.y; col.push(sh, sh, sh, Math.min(1, fade * 1.15)); } }
  for (let j = 0; j < NEs; j++) for (let i = 0; i < NAs; i++) { const a = grid[j][i], b = grid[j][i + 1], c2 = grid[j + 1][i], d2 = grid[j + 1][i + 1]; if (a < 0 || b < 0 || c2 < 0 || d2 < 0) continue; idx.push(a, b, c2, b, d2, c2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); g.computeVertexNormals();
  const tex = hairDataTex(hex, !!S.curly, false);
  const shellM = new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: S.curly ? 3 : 1.8, roughness: 0.62, metalness: 0, vertexColors: true, alphaTest: 0.5 });
  const root = new THREE.Group(); root.name = 'hairPiece';
  const shell = new THREE.Mesh(g, shellM); shell.castShadow = true; shell.name = 'hair-shell'; root.add(shell);
  // strand cards: short ribbons that start inside the hair and lie out over the hairline, plus tufts that stand off the crown
  const nCards = Math.round(S.cards * (opt.underHelmet ? 0.6 : 1) * (opt.lite ? 0.5 : 1)), nTuft = opt.underHelmet ? 0 : Math.round(S.tuft * (opt.lite ? 0.5 : 1));
  if (nCards + nTuft > 0) {
    const cp = [], cu = [], cc = [], ci = []; let rnd = (Math.abs(Math.sin((o.seed || hex.length) * 9.7)) * 1e4) % 1; const R1 = () => (rnd = (rnd * 9301 + 0.4927) % 1);
    const addCard = (az, el, len, wid, lift, down, out = 0) => {
      const d = dirOf(az, el), r = rad(az, el) + 0.0015 + lift, base = C.clone().addScaledVector(d, r);
      // run downhill over the surface: away from the crown
      const up = new THREE.Vector3(0, 1, 0), tang = up.clone().addScaledVector(d, -d.y).normalize().negate(); if (tang.lengthSq() < 0.1) tang.set(0, 0, 1);
      tang.lerp(new THREE.Vector3(0, -1, 0), down).normalize(); if (out) tang.addScaledVector(d, out).normalize();
      const side = new THREE.Vector3().crossVectors(d, tang).normalize(), n0 = cp.length / 3, SEG = 3;
      for (let k = 0; k <= SEG; k++) { const t = k / SEG, w = wid * (1 - t * 0.6), pt = base.clone().addScaledVector(tang, len * t); { const dd = pt.clone().sub(C).normalize(), az2 = Math.atan2(dd.x, dd.z), el2 = Math.asin(Math.max(-1, Math.min(1, dd.y))); pt.copy(C).addScaledVector(dd, Math.max(pt.distanceTo(C) - t * len * (out ? 0.02 : 0.12), rad(az2, el2) + 0.002)); }
        for (const sg of [-1, 1]) { const q = pt.clone().addScaledVector(side, sg * w / 2); cp.push(q.x - hj.x, q.y - hj.y, q.z - hj.z); cu.push(sg < 0 ? R1() * 0.5 : 0.5 + R1() * 0.5, t); cc.push(1, 1, 1, 1); }
        if (k) { const a = n0 + (k - 1) * 2; ci.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } } };
    for (let k = 0; k < nCards; k++) { const az = -Math.PI + R1() * Math.PI * 2; if (S.bald && Math.abs(az) < 1.6) continue; if (Math.abs(az) < 0.7 && !S.long) continue;
      // find the hairline elevation at this azimuth and start the card just above it
      let el = 1.2; for (; el > e0; el -= 0.02) { const h = hairAt(az, el); if (h.edgeDist < 0.006) break; }
      if (el <= e0 + 0.05) continue; const hh = hairAt(az, el + 0.06); if (hh.m === 0 && hh.edgeDist < 0) continue;
      const long = S.long && Math.abs(az) > 1.2 ? 0.1 + R1() * 0.08 : 0;
      addCard(az + (R1() - 0.5) * 0.05, el + 0.07 + R1() * 0.05, 0.014 + R1() * 0.014 + long, 0.01 + R1() * 0.008, S.th * (0.3 + 0.5 * Math.max(0, Math.sin(el))), long ? 0.8 : 0.15); }
    for (let k = 0; k < nTuft; k++) { const az = -Math.PI + R1() * Math.PI * 2, el = 0.25 + R1() * 0.95, h = hairAt(az, el); if (h.edgeDist < 0.02) continue;
      addCard(az, el, 0.02 + R1() * 0.025, 0.014 + R1() * 0.01, S.th * (0.3 + 0.7 * Math.max(0, Math.sin(el))) * (0.85 + R1() * 0.3), 0.05, S.curly ? 0.5 + R1() * 0.4 : 0.15 + R1() * 0.2); }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cg.setAttribute('uv', new THREE.Float32BufferAttribute(cu, 2)); cg.setIndex(ci); cg.computeVertexNormals();
    const cardM = new THREE.MeshStandardMaterial({ map: strandTexture(hex, !!S.curly), roughness: 0.72, alphaTest: 0.3, side: THREE.DoubleSide });
    const cards = new THREE.Mesh(cg, cardM); cards.name = 'hair-cards'; cards.castShadow = false; root.add(cards);
  }
  return root;
}
function hairExtras(o, style, B, hex, parts) {
  if (!['bun', 'tail', 'loose', 'braids'].includes(style)) return null;
  const hp = headProfile(B), hj = hp.hj, head = parts.head;
  const hm = new THREE.MeshStandardMaterial({ map: hairDataTex(hex, style === 'curly', false), bumpMap: hairDataTex(hex, style === 'curly', false), bumpScale: 1.6, roughness: 0.64, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
  const g = new THREE.Group(); head.add(g);
  const toLocal = (x, y, z) => new THREE.Vector3(x - hj.x, y - hj.y, z - hj.z);
  const backZ = hp.cz - hp.r(hp.top - 0.05, Math.PI);
  if (style === 'bun') {
    const geo = new THREE.SphereGeometry(0.045, 20, 14); geo.scale(1, 0.85, 0.8);
    const c = new Float32Array(geo.attributes.position.count * 4).fill(1); geo.setAttribute('color', new THREE.BufferAttribute(c, 4));
    const bun = new THREE.Mesh(geo, hm); bun.position.copy(toLocal(0, hp.top - 0.045, backZ - 0.025)); bun.castShadow = true; g.add(bun);
  }
  if (style === 'tail' || style === 'braids') {
    const piv = new THREE.Group(); piv.position.copy(toLocal(0, hp.top - 0.06, backZ + 0.005)); g.add(piv);
    const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.05, -0.035), new THREE.Vector3(0, -0.13, -0.05), new THREE.Vector3(0, -0.22, -0.045), new THREE.Vector3(0, -0.3, -0.03)];
    const curve = new THREE.CatmullRomCurve3(pts), geo = new THREE.TubeGeometry(curve, 24, 1, 12, false);
    const P = geo.attributes.position, n = P.count, c = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const t = Math.floor(i / 13) / 24, p0 = curve.getPoint(t), rr = 0.022 * (1 - t * 0.55) * (t < 0.08 ? 0.7 + t * 3.5 : 1); P.setXYZ(i, p0.x + (P.getX(i) - p0.x) * rr, p0.y + (P.getY(i) - p0.y) * rr, p0.z + (P.getZ(i) - p0.z) * rr); c[i * 4] = c[i * 4 + 1] = c[i * 4 + 2] = 1; c[i * 4 + 3] = 1 - smoothstep(0.85, 1, t); }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 4)); geo.computeVertexNormals();
    const tail = new THREE.Mesh(geo, hm); tail.castShadow = true; piv.add(tail);
    const tie = mesh(new THREE.TorusGeometry(0.017, 0.005, 6, 14), mat('#2a2a30', 0.6)); tie.position.set(0, -0.04, -0.03); tie.rotation.x = 1.0; piv.add(tie);
    parts.hairTail = piv;
  }
  if (style === 'loose') {
    // a curtain round the back and sides of the head, falling past the jaw to the shoulders
    const NA = 28, NY = 22, a0 = -2.2, a1 = 2.2, yTop = hp.top - 0.035, yBot = hj.y - 0.17;
    const pos = [], uv = [], col2 = [], idx = [];
    for (let j = 0; j <= NY; j++) {
      const t = j / NY, y = yTop + (yBot - yTop) * t;
      for (let i = 0; i <= NA; i++) {
        const a = Math.PI + (a0 + (a1 - a0) * i / NA) * (1 - 0.25 * (1 - t) ** 3), side = Math.abs(Math.sin(a));
        const yy = Math.max(y, hj.y - 0.05);
        let r = hp.r(Math.min(hp.top - 0.002, yy), a) + 0.014 + 0.006 * t + 0.01 * smoothstep(0.5, 1, t) * side;
        const x = Math.sin(a) * r, z = hp.cz + Math.cos(a) * r - 0.01 * t;
        pos.push(...toLocal(x, y, z).toArray()); uv.push(i / NA * 2, 1 - t);
        const edge = Math.min(i, NA - i) / 3;
        col2.push(1, 1, 1, Math.min(1, edge) * (1 - smoothstep(0.75, 1, t)) * smoothstep(0, 0.12, t + 0.02));
      }
    }
    for (let j = 0; j < NY; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + NA + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col2, 4)); geo.setIndex(idx); geo.computeVertexNormals();
    const curtain = new THREE.Mesh(geo, hm); curtain.castShadow = true; g.add(curtain);
    parts.hairFall = curtain;
  }
  return g;
}

function makePersonMH(opts) {
  let o = Object.assign({ outfit: 'casual', skin: '#c58c66', hair: '#2b1d14', shirt: '#4a6b8a', pants: '#2d3440', height: 1.78, helmet: '#151515', female: false }, opts);
  const hsh = personHash(o);
  const kid = o.height < 1.4, female = !!o.female;
  const age = o.age ?? (kid ? 0 : 1);
  const elder = !kid && (age >= 3 || (o.gray ?? 0) >= 0.5 || o.balding);
  // body shape
  const d = {};
  if (female) d.female = 1; else d.male = 1;
  if (kid) { d.child = Math.min(1, Math.max(0.35, (1.5 - o.height) / 0.62)); if (o.height < 1.0) d.child = 1; }
  else if (o.height < 1.62 && age < 1) { d[female ? 'teen_f' : 'teen_m'] = 0.8; }
  if (elder) d[female ? 'old_f' : 'old_m'] = age >= 3 ? 0.75 : 0.45;
  const build = o.build ?? (kid ? 1 : 0.9 + hsh * 0.24);
  if (build > 1.03) d.heavy = Math.min(1, (build - 1.03) * 6);
  if (build < 0.96) d.thin = Math.min(1, (0.96 - build) * 8);
  if (!kid && !female && o.outfit === 'turnout') d.muscle = 0.4;
  if (!kid) { const r = [(hsh * 7.3) % 1, (hsh * 13.1) % 1, (hsh * 3.7) % 1], t = r[0] + r[1] + r[2] || 1; d.raceA = r[0] / t - 1 / 3; d.raceB = r[1] / t - 1 / 3; d.raceC = r[2] / t - 1 / 3; }
  for (const kk of Object.keys(d)) d[kk] = Math.round(d[kk] * 20) / 20;   // share shapes between similar people
  const k = { d, height: Math.round(o.height * 50) / 50 };
  // colours and face
  const hairHex = o.gray ? '#' + new THREE.Color(o.hair).lerp(new THREE.Color('#c8c4bc'), Math.min(1, o.gray)).getHexString() : o.hair;
  const mStyle = female ? null : (o.balding ? 'balding' : o.hairStyle ?? (o.outfit === 'recruit' ? 'buzz' : ['short', 'medium', 'buzz', 'curly', 'medium'][Math.floor(hsh * 997) % 5]));
  const fStyle = !female ? null : o.hairStyle ?? (o.outfit === 'turnout' || o.outfit === 'recruit' ? 'bun' : ['tail', 'bun', 'loose'][Math.floor(hsh * 991) % 3]);
  const style = kid && !female ? 'short' : (female ? fStyle : mStyle);
  const beard = female || kid ? 'none' : (o.beard === true ? 'full' : o.beard || (age >= 1 ? ['shadow', 'stubble', 'none', 'shadow', 'full', 'none'][Math.floor(hsh * 613) % 6] : 'none'));
  const eyeC = [null, null, '#7a4a20', '#8a7a3a', '#6a8aaa', '#6a8a5a', null, '#5a3a1a'][Math.floor(hsh * 337) % 8];
  const look = { skin: o.skin, hair: hairHex, brow: o.gray > 0.6 ? new THREE.Color(hairHex).multiplyScalar(0.9).getStyle() : hairHex, beard, eyes: eyeC, female, age, scalp: style === 'buzz' ? 0.85 : style === 'balding' ? 0.12 : 0.5 };
  // clothes
  const mats = {};
  if (o.outfit === 'turnout') { mats.shirt = clothMat('#000', o.worn ? 'turnoutWorn' : 'turnout', 0, 6); mats.pants = clothMat('#000', 'turnoutWorn', 0, 6); mats.shoes = clothMat('#161616', 'rubber'); mats.gloves = clothMat('#3a2a1c', 'leather'); mats.reflect = M.reflect; }
  else if (o.outfit === 'recruit') { mats.shirt = clothMat('#2c4266', 'knit', 70); mats.pants = clothMat('#000', 'turnout', 0, 6); mats.shoes = clothMat('#161616', 'rubber'); }
  else if (o.outfit === 'instructor') { mats.shirt = clothMat('#2e3d56', 'twill', 63); mats.pants = clothMat('#272f3d', 'twill', 64); mats.shoes = clothMat('#1e1a17', 'leather'); }
  else if (o.outfit === 'pajamas') { mats.shirt = clothMat(o.soot ? '#8a847e' : o.shirt, kid ? 'pj' : female && age < 3 ? 'satin' : 'knit', 65); mats.pants = clothMat(o.soot ? '#8a847e' : o.pants, kid ? 'pj' : 'knit', 66); if (o.robe) mats.robe = clothMat(typeof o.robe === 'string' ? o.robe : '#7a5a6a', 'knit', 69, 8); }
  else { mats.shirt = clothMat(o.shirt, (hsh * 23) % 1 < 0.2 ? 'plaid' : 'knit', 67); mats.pants = /3a|2f|2d|2b/.test(o.pants) ? clothMat('#2f4a6e', 'denim') : clothMat(o.pants, 'twill', 68); mats.shoes = clothMat(['#e8e4dc', '#2a2a2a', '#3a2a20'][Math.floor(hsh * 71) % 3], 'leather'); }
  if (o.vest) mats.vest = clothMat('#c8d82a', 'twill', 72, 8);
  const wantBag = o.outfit === 'casual' && o.height >= 1.4 && (o.bag ?? (hsh >= 0.3 && hsh <= 0.45)); if (wantBag || o.diaperBag) { o = Object.assign({}, o, { bag: wantBag && !o.diaperBag }); mats.bag = clothMat(o.diaperBag ? (typeof o.diaperBag === 'string' ? o.diaperBag : '#9ab8c8') : hsh > 0.37 ? '#3a2a1e' : '#2a2e34', 'leather'); }
  // a police officer: navy uniform, black duty belt, and a hi-vis vest at night scenes
  if (o.police) { mats.shirt = clothMat('#24335a', 'twill', 74); mats.pants = clothMat('#1c2438', 'twill', 75); mats.shoes = clothMat('#0e0e0e', 'leather'); mats.belt = clothMat('#0b0b0b', 'leather'); if (o.hiVis) mats.vest = clothMat('#c8e020', 'twill', 76, 8); }
  const shapeTmp = PPL.bodyShape(k), info = PPL.vertexInfo(shapeTmp);
  const specs = garmentSpecs(o, info, mats, hsh);
  const helmetOn = o.outfit === 'turnout' && !o.helmetOff;
  const B = PPL.dressBody(k, look, specs);
  const bone = (n) => B.sk.bones[B.sk.BI[n]];
  if (specs.shoeMat) for (const sh of makeShoes(info, specs.shoeMat, { margin: specs.shoeMargin })) bone(sh.userData.bone).add(sh);
  const root = new THREE.Group(); root.add(B.root);
  const hips = bone('hips'), spine = bone('spine'), neck = bone('neck'), head = bone('head');
  const L = { sh: bone('L.sh'), el: bone('L.el'), wr: bone('L.wr') }, R = { sh: bone('R.sh'), el: bone('R.el'), wr: bone('R.wr') };
  // elbows bend first, then the forearm swings round the upper arm, so a y turn carries the hand across the body
  L.el.rotation.order = R.el.rotation.order = 'YXZ';
  const LL = { hp: bone('LL.hp'), kn: bone('LL.kn'), an: bone('LL.an') }, RL = { hp: bone('RL.hp'), kn: bone('RL.kn'), an: bone('RL.an') };
  // fingers for handPose: each finger curls toward the palm about its own axis
  for (const [side, S] of [['L', L], ['R', R]]) {
    const wj = B.shape.joints[B.sk.BI[side + '.wr']], j = (n) => B.shape.joints[B.sk.BI[n]];
    const idx = j(side + '.f11'), pin = j(side + '.f41');
    let pn = new THREE.Vector3().subVectors(idx, wj).cross(new THREE.Vector3().subVectors(pin, wj)).normalize();
    if (pn.x * (side === 'L' ? 1 : -1) < 0) pn.negate();          // palms face the body
    const fingers = [];
    for (let fi = 1; fi <= 4; fi++) {
      const segs = [1, 2, 3].map(sg => bone(`${side}.f${fi}${sg}`));
      const dir = new THREE.Vector3().subVectors(j(`${side}.f${fi}2`), j(`${side}.f${fi}1`)).normalize();
      fingers.push({ segs, axis: new THREE.Vector3().crossVectors(dir, pn).normalize() });
    }
    const td = new THREE.Vector3().subVectors(j(`${side}.f02`), j(`${side}.f01`)).normalize();
    S.wr.userData.mhFingers = fingers;
    S.wr.userData.mhThumb = { segs: [1, 2, 3].map(sg => bone(`${side}.f0${sg}`)), axis: new THREE.Vector3().crossVectors(td, pn).normalize(), tuck: pn.clone().cross(new THREE.Vector3(0, 1, 0)).normalize() };
    S.wr.userData.side = side === 'L' ? -1 : 1;
  }
  const parts = { root, hips, spine, neck, head, L, R, LL, RL };
  root.userData.parts = parts;
  const sc = o.height / 1.78;
  // hair: a separate piece on the head bone; under a helmet or cap only the sides and nape show
  { const capOn = helmetOn || o.police; const hp2 = makeHairPiece(Object.assign({ seed: hsh * 1000, age }, o), B, info, capOn ? (style === 'curly' || style === 'medium' ? 'short' : style) : style, hairHex, { underHelmet: capOn, rim: helmetOn ? 0.075 : 0.065, lite: !!o.lite }); const hjj = B.shape.joints[B.sk.BI.head]; void hjj; head.add(hp2); parts.hairPiece = hp2; }
  if (!helmetOn) hairExtras(o, style, B, hairHex, parts);
  // gear worn on the body
  if (helmetOn) {
    const hm = makeHelmet(o.helmet, o.shield || (o.helmet === '#f2f2f0' ? 'CAPT' : '3'), o.helmetLight !== false, o.name);
    const top = B.shape.marks.headTop, hj = B.shape.joints[B.sk.BI.head];
    hm.position.set(0, top.y - hj.y - 0.1, top.z - hj.z - 0.005); head.add(hm);
  }
  if (o.police) {
    // peaked cap with a badge, sat on the crown like the helmet
    const pm = mat('#141a2a', 0.6), cap = new THREE.Group();
    const crownP = mesh(lathe([[0.1, 0], [0.108, 0.03], [0.125, 0.065], [0.11, 0.075], [0, 0.078]], 24), pm); crownP.scale.z = 1.08; cap.add(crownP);
    const band2 = mesh(new THREE.CylinderGeometry(0.103, 0.101, 0.03, 24, 1, true), mat('#0a0a0a', 0.4)); band2.position.y = 0.015; band2.scale.z = 1.08; cap.add(band2);
    const peak = mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.005, 20, 1, false, -Math.PI / 2, Math.PI), mat('#050505', 0.15, 0, { physical: true, clearcoat: 1 })); peak.scale.set(1, 1, 0.9); peak.position.set(0, 0.002, 0.075); peak.rotation.x = 0.25; cap.add(peak);
    const badgeC = mesh(new THREE.CircleGeometry(0.013, 6), mat('#d8c060', 0.3, 1), false); badgeC.position.set(0, 0.045, 0.118); badgeC.rotation.x = -0.2; cap.add(badgeC);
    const top = B.shape.marks.headTop, hj = B.shape.joints[B.sk.BI.head];
    cap.position.set(0, top.y - hj.y - 0.055, top.z - hj.z - 0.01); cap.scale.setScalar(0.98); head.add(cap);
    // body-worn camera at mid chest and a shoulder mic, sat on the shirt's surface
    const sj = B.shape.joints[B.sk.BI.spine], ch = B.shape.marks.chest, fz = frontZ(info, ch.y - 0.06, 0.03) + 0.016;
    const camG = new THREE.Group(); camG.position.set(0, ch.y - 0.06 - sj.y, fz - sj.z); spine.add(camG);
    const camB = mesh(new THREE.CapsuleGeometry(0.018, 0.035, 4, 10), mat('#141414', 0.45)); camB.scale.z = 0.55; camG.add(camB);
    const lensC = mesh(new THREE.CircleGeometry(0.009, 16), new THREE.MeshPhysicalMaterial({ color: '#0a0e18', roughness: 0.05, clearcoat: 1, metalness: 0.4 }), false); lensC.position.set(0, 0.01, 0.0105); camG.add(lensC);
    const led = mesh(new THREE.SphereGeometry(0.0025, 6, 4), new THREE.MeshBasicMaterial({ color: '#ff2020' }), false); led.position.set(0.011, 0.026, 0.009); camG.add(led);
    const shY2 = B.shape.joints[B.sk.BI['L.sh']].y, mz = frontZ(info, shY2 - 0.03, 0.12) + 0.012;
    const micP = capsule(0.008, 0.03, mat('#141414', 0.5), 8); micP.position.set(-0.12, shY2 - 0.03 - sj.y, mz - sj.z); micP.rotation.x = 0.3; spine.add(micP);
    // a long black flashlight hangs head-down from the duty belt on the left hip
    const hj2 = B.shape.joints[B.sk.BI.hips], wy = B.shape.joints[B.sk.BI.spine].y - 0.01, hx = sideX(info, wy, -1) - 0.02;
    const fl = new THREE.Group(); fl.position.set(hx, wy - hj2.y, 0.02); hips.add(fl);
    const ring = mesh(new THREE.TorusGeometry(0.022, 0.005, 5, 14), mat('#101010', 0.4)); ring.rotation.x = Math.PI / 2; fl.add(ring);
    const tube = mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 12), mat('#141414', 0.35, 0.5)); tube.position.y = -0.08; fl.add(tube);
    const headF = mesh(new THREE.CylinderGeometry(0.019, 0.016, 0.05, 14), mat('#1a1a1a', 0.3, 0.6)); headF.position.y = -0.215; fl.add(headF);
  }
  if (specs.bagAt && (o.bag || o.diaperBag)) {
    // strap: a smooth ribbon laid over the shirt from the left shoulder to the right hip, front and back
    const sj0 = B.shape.joints[B.sk.BI.spine], A0 = B.shape.joints[B.sk.BI['L.sh']], H0 = B.shape.joints[B.sk.BI['RL.hp']];
    const wdt = o.diaperBag ? 0.05 : 0.032, P0 = new THREE.Vector3(A0.x * 0.55, A0.y + 0.07, 0), P1 = new THREE.Vector3(H0.x + 0.05, H0.y + 0.05, 0);
    for (const side of [1, -1]) {
      const pts = []; const N = 22;
      for (let k = 0; k <= N; k++) { const t = k / N, x = P0.x + (P1.x - P0.x) * t, y = P0.y + (P1.y - P0.y) * t; pts.push(new THREE.Vector3(x, y, surfZ(info, x, y, side) + side * 0.036)); }
      for (let pass = 0; pass < 4; pass++) for (let k = 1; k < N; k++) pts[k].z = (pts[k - 1].z + pts[k].z * 2 + pts[k + 1].z) / 4;
      const pos = [], idx = [], dir = new THREE.Vector3().subVectors(P1, P0).normalize(), across = new THREE.Vector3(-dir.y, dir.x, 0);
      pts.forEach((q, k) => { for (const sg of [-1, 1]) pos.push(q.x + across.x * sg * wdt / 2 - sj0.x, q.y + across.y * sg * wdt / 2 - sj0.y, q.z - sj0.z); if (k) { const a2 = (k - 1) * 2; idx.push(a2, a2 + 2, a2 + 1, a2 + 1, a2 + 2, a2 + 3); } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m2 = mats.bag.clone(); m2.side = THREE.DoubleSide; const strap = mesh(g, m2); strap.name = 'strap'; spine.add(strap);
    }
    // the bag itself hangs at the right hip where the strap ends
    const hj2 = B.shape.joints[B.sk.BI.hips], bx = Math.max(specs.bagAt.x, sideX(info, specs.bagAt.y, 1) + 0.03);
    const bagG = new THREE.Group(); bagG.position.set(bx, specs.bagAt.y - hj2.y - 0.02, 0.02); bagG.rotation.y = 1.2; hips.add(bagG);
    if (o.diaperBag) { const body2 = mesh(new THREE.CapsuleGeometry(0.075, 0.1, 6, 14), mats.bag); body2.rotation.z = Math.PI / 2; body2.scale.set(1, 1, 0.55); bagG.add(body2); }
    else { const pouch = sphere(0.075, mats.bag, 18, 12); pouch.scale.set(1.0, 0.8, 0.38); bagG.add(pouch); const zip = mesh(new THREE.TorusGeometry(0.07, 0.0016, 3, 20, Math.PI * 0.8), mat('#b8b8b0', 0.3, 0.9)); zip.rotation.set(0, 0, Math.PI * 0.1); zip.position.set(0, 0.005, 0.03); zip.scale.set(1, 0.55, 1); bagG.add(zip); }
  }
  if (o.outfit === 'turnout') turnoutGear(o, parts, B);
  // reflective stripe round each trouser leg: a ring on the shin, sized to the trouser tube there
  if (o.outfit === 'turnout') for (const [hpN, knN, anN] of [['LL.hp', 'LL.kn', 'LL.an'], ['RL.hp', 'RL.kn', 'RL.an']]) {
    const J = (n) => B.shape.joints[B.sk.BI[n]], A = J(hpN), Bv = J(anN), K = J(knN), legY = K.y - 0.215, t = (A.y - legY) / (A.y - Bv.y);
    const c = A.clone().lerp(Bv, t), R = 0.11 + (0.1 - 0.11) * t + 0.004, dir = Bv.clone().sub(A).normalize().negate();
    const ring = mesh(new THREE.CylinderGeometry(R, R, 0.045, 32, 1, true), M.reflect, false); ring.position.copy(c).sub(K); ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); ring.name = 'shinTrim'; bone(knN).add(ring);
  }
  if (o.outfit === 'instructor' && o.name && !o.vest && !o.hiVis) nameTape(o, parts, B);
  // crossbody bag straps were sized for the old torsos and cut through the real ones, so they stay off for now
  const props = addProps(Object.assign({}, o, { bag: false, diaperBag: false }), parts, root, hsh, 1, sc);
  // the props were placed for the old hands, whose palms faced forward; these palms face the thigh
  for (const [S, sg] of [[parts.L, 1], [parts.R, -1]]) for (const c of [...S.wr.children]) { if (c.isBone) continue; const g = new THREE.Group(); g.rotation.y = sg * Math.PI / 2; S.wr.remove(c); g.add(c); S.wr.add(g); }
  // a clipboard is carried down at the side, gripped by its top edge, sheet facing out
  if (props.board) { props.board.parent.rotation.set(0, 0, 0); props.board.position.set(-0.01, -0.225, 0.03); props.board.rotation.set(0, -Math.PI / 2 - 0.55, 0.06); }
  if (props.notebook) { props.notebook.parent.rotation.set(0, 0, 0); props.notebook.position.set(0.03, -0.085, 0.03); props.notebook.rotation.set(Math.PI / 2, 0, 0); props.notebook.scale.setScalar(1.25); }
  // soft contact shadow
  if (!o.noContact && !o.worn) { const cs = new THREE.Mesh(CONTACT_GEO, contactMat()); cs.rotation.x = -Math.PI / 2; cs.position.y = 0.006; const r = kid ? 0.42 : 0.6; cs.scale.set(r, r, 1); cs.renderOrder = 1; root.add(cs); parts.contact = cs; cs.userData.r = r; cs.userData.mh = true; root.userData.contact = cs; }
  const person = Object.assign({ group: root, parts, soleGlow: null, hoodie: false, kid, cold: o.outfit === 'pajamas' && !o.soot, casual: o.outfit === 'casual' && !kid, night: !o.day, hugsToy: !!o.toy, pike: !!o.pikePole, onCall: !!o.onCall, elder: o.outfit !== 'turnout' && elder }, props);
  person.mh = { B, hipsRest: hips.position.clone(), mesh: B.mesh };
  if (person.seed === undefined) person.seed = hsh * 100; if (o.stance) person._stance = o.stance;
  return person;
}
function nameTape(o, parts, B) {
  const t = TX.label([o.name.toUpperCase()], { w: 256, h: 48, fg: '#e8e8e0', bg: '#141a24', weight: 700 });
  const sj = B.shape.joints[B.sk.BI.spine], ch = B.shape.marks.chest;
  const p = mesh(new THREE.PlaneGeometry(0.1, 0.019), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }), false);
  p.position.set(0.075, ch.y - sj.y + 0.04, ch.z - sj.z + 0.13); p.rotation.y = 0.32; parts.spine.add(p);
}
function turnoutGear(o, parts, B) {
  const sj = B.shape.joints[B.sk.BI.spine], ch = B.shape.marks.chest;
  const cy = ch.y - sj.y;
  // SCBA: backplate, cylinder and a mask hanging at the chest
  if (o.tools !== false && !o.helmetOff) {
    const pack = new THREE.Group(); pack.position.set(0, cy - 0.02, -0.2); parts.spine.add(pack);
    const cyl = mesh(new THREE.CapsuleGeometry(0.075, 0.42, 6, 18), mat('#c8c8c0', 0.35, 0.6)); cyl.position.set(0, -0.02, -0.03); pack.add(cyl);
    const plate = mesh(new RoundedBoxGeometry(0.28, 0.5, 0.03, 3, 0.012), mat('#1a1a1a', 0.6)); plate.position.set(0, -0.02, 0.05); pack.add(plate);
    const valve = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.06, 12), M.chrome); valve.position.set(0, -0.3, -0.03); pack.add(valve);
    for (const sx of [-1, 1]) { const strap = mesh(new THREE.TorusGeometry(0.16, 0.012, 6, 24, Math.PI * 0.9), mat('#1c1c1c', 0.8)); strap.rotation.set(0, Math.PI / 2, Math.PI / 2 + 0.2); strap.position.set(sx * 0.1, 0.02, 0.12); strap.scale.set(1, 1.2, 0.95); pack.add(strap); }
  }
  if (o.helmetOff || o.mask !== false) {
    const mk = new THREE.Group(); mk.position.set(0, cy + 0.06, ch.z - sj.z + 0.16); parts.spine.add(mk);
    const lens = mesh(new THREE.SphereGeometry(0.075, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), M.glass); lens.rotation.x = Math.PI / 2; lens.scale.set(1, 1.25, 0.6); mk.add(lens);
    const rim = mesh(new THREE.TorusGeometry(0.075, 0.01, 8, 24), mat('#1a1a1a', 0.7)); rim.scale.set(1, 1.25, 1); mk.add(rim);
    const reg = mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.04, 14), mat('#202020', 0.6)); reg.rotation.x = Math.PI / 2; reg.position.set(0, -0.07, 0.03); mk.add(reg);
    parts.spine.userData.mask = mk;
  }
  // PASS device on the shoulder strap with its blinking lights
  const ledM = new THREE.MeshStandardMaterial({ color: '#103010', emissive: '#30ff60', emissiveIntensity: 0.2 });
  const pass = mesh(new RoundedBoxGeometry(0.05, 0.07, 0.025, 2, 0.008), mat('#d8d02a', 0.5)); pass.position.set(-0.11, cy + 0.05, ch.z - sj.z + 0.15); parts.spine.add(pass);
  for (const sx of [-1, 1]) { const led = sphere(0.004, ledM, 6, 4); led.position.set(sx * 0.01, 0.02, 0.013); pass.add(led); }
  parts.spine.userData.passLed = ledM;
}

// after the pose code has set every joint: scale the hip move to this body, blink, talk and look about
// Arms on the real bodies come from a short list of plain, checked stances instead of the old figures'
// gesture library (which bent the new skeleton into broken shapes). Each person keeps one stance;
// talking adds a small hand movement. Every arm is held inside human joint ranges.
const MH_ARMS = new Set(['stand', 'arms_folded', 'pace', 'point', 'hold_back', 'frantic', 'distress', 'pump', 'walk', 'sit_curb']);
const mir = (v) => [v[0], -v[1], -v[2]];
const ST = {
  relaxed: { L: [[0.05, 0, -0.06], [-0.22, 0.15, 0], [0, 0, 0]], f: [0.22, 0.3, 0.36, 0.42], th: 0.25 },
  hips: { L: [[0.12, 0, -0.76], [-1.85, 1.25, 0], [0, 0, 0.35]], f: [0.15, 0.2, 0.25, 0.3], th: 0.1 },
  clasp: { L: [[-0.12, 0, 0.16], [-1.05, 0.95, 0], [0, 0, 0.1]], f: [0.45, 0.5, 0.55, 0.6], th: 0.4 },
  folded: { L: [[-0.32, 0, 0.16], [-1.62, 1.2, 0], [0, 0, -0.2]], R: [[-0.22, 0, -0.14], [-1.5, -1.28, 0], [0, 0, 0.2]], f: [0.5, 0.55, 0.6, 0.65], th: 0.3 },
  tablet: { L: [[0.06, 0, -0.16], [-0.24, 0.1, 0], [0, 0, 0]], R: [[0.05, 0, 0.06], [-0.25, -0.15, 0], [0, 0, 0]], fL: [0.75, 0.8, 0.85, 0.9], f: [0.22, 0.3, 0.36, 0.42], th: 0.2 },
  notes: { L: [[-0.35, 0, 0.05], [-1.5, 0.3, 0], [0, -1.4, 0]], R: [[-0.22, 0, -0.1], [-1.3, -0.8, 0], [0, 0, 0.1]], fL: [0.35, 0.4, 0.45, 0.5], f: [0.55, 0.75, 0.85, 0.9], th: 0.5 },
  phone: { L: [[0.05, 0, -0.06], [-0.22, 0.15, 0], [0, 0, 0]], R: [[-0.45, 0, -0.08], [-1.55, -0.75, 0], [0.2, 0, 0]], f: [0.6, 0.65, 0.7, 0.75], th: 0.5 },
  point: { L: [[0.05, 0, -0.06], [-0.22, 0.15, 0], [0, 0, 0]], R: [[-1.45, 0, 0.08], [-0.1, 0, 0], [0, 0, 0]], fR: [0, 0.95, 1, 1], f: [0.22, 0.3, 0.36, 0.42], th: 0.6 },
  hold_back: { L: [[-1.25, 0, 0.12], [-0.3, 0.15, 0], [-0.85, 0, 0]], f: [0.05, 0.05, 0.08, 0.1], th: 0 },
  frantic: { L: [[-0.45, 0, 0.22], [-1.6, 0.95, 0], [0, 0, 0.1]], f: [0.5, 0.55, 0.6, 0.65], th: 0.4 },
  sit: { L: [[-0.7, 0, 0.12], [-0.75, 0.45, 0], [0.25, 0, 0]], f: [0.3, 0.35, 0.4, 0.45], th: 0.3 },
  pump: { L: [[0.05, 0, -0.06], [-0.22, 0.15, 0], [0, 0, 0]], R: [[-0.85, 0, 0.12], [-0.6, -0.3, 0], [0, 0, 0]], fR: [0.6, 0.65, 0.7, 0.7], f: [0.22, 0.3, 0.36, 0.42], th: 0.4 },
};
function mhStance(person, name) {
  if (name === 'point') return 'point'; if (name === 'hold_back') return 'hold_back'; if (name === 'frantic' || name === 'distress') return 'frantic'; if (name === 'pump') return 'pump'; if (name === 'sit_curb') return 'sit'; if (name === 'arms_folded') return 'folded';
  if (person._stance) return person._stance;
  const r = Math.abs(Math.sin((person.seed || 0) * 91.7 + 3.1) * 43758.5453) % 1;
  let st = person.board ? 'tablet' : person.notebook ? 'notes' : person.phone && person.casual && r < 0.35 ? 'phone' : person.kid ? (r < 0.6 ? 'relaxed' : 'clasp') : ['relaxed', 'relaxed', 'hips', 'folded', 'clasp', 'relaxed', 'hips'][Math.floor(r * 7)];
  if (name === 'walk' || name === 'pace') st = person.board || person.notebook ? st : 'relaxed';
  return (person._stance = st);
}
// human joint ranges on the real skeleton (x: forward/back, y: swing, z: in/out; L side, R mirrored)
function clampArmMH(S, sgn) {
  const c = (v, a, b) => Math.max(a, Math.min(b, v)), sh = S.sh.rotation, el = S.el.rotation, wr = S.wr.rotation;
  sh.x = c(sh.x, -2.6, 0.75); sh.y = c(sh.y, -0.6, 0.6); sh.z = sgn > 0 ? c(sh.z, -1.5, 0.45) : c(sh.z, -0.45, 1.5);
  el.x = c(el.x, -2.35, 0); el.y = sgn > 0 ? c(el.y, -0.4, 1.4) : c(el.y, -1.4, 0.4); el.z = c(el.z, -0.2, 0.2);
  wr.x = c(wr.x, -0.9, 1.0); wr.y = c(wr.y, -1.6, 1.6); wr.z = c(wr.z, -0.5, 0.5);
}
function armsMH(person, name, t) {
  const p = person.parts, tt = t + (person.seed || 0);
  if (MH_ARMS.has(name)) {
    const st = mhStance(person, name), d = ST[st], br = Math.sin(tt * 1.6) * 0.015;
    const L = d.L, R = d.R || [mir(d.L[0]), mir(d.L[1]), mir(d.L[2])];
    p.L.sh.rotation.set(L[0][0] + br, L[0][1], L[0][2]); p.L.el.rotation.set(...L[1]); p.L.wr.rotation.set(...L[2]);
    p.R.sh.rotation.set(R[0][0] + br, R[0][1], R[0][2]); p.R.el.rotation.set(...R[1]); p.R.wr.rotation.set(...R[2]);
    if (st === 'frantic') { const b = Math.sin(tt * 5.2) * 0.12; p.L.el.rotation.x += b; p.R.el.rotation.x -= b; }
    if (st === 'relaxed' && (name === 'walk' || name === 'pace')) { const sw = Math.sin(tt * 5.5) * 0.28; p.L.sh.rotation.x += sw; p.R.sh.rotation.x -= sw; }
    // talking: the free hand comes up a little and moves with the words
    const talk = Math.min(1, person.talk || 0), freeR = !['folded', 'notes', 'phone', 'point', 'hold_back', 'pump', 'sit'].includes(st);
    if (talk > 0.05 && freeR) { const g = Math.sin(tt * 2.4) * 0.22 + Math.sin(tt * 3.7) * 0.1;
      p.R.sh.rotation.x = p.R.sh.rotation.x * (1 - talk) + (-0.3) * talk; p.R.sh.rotation.z = p.R.sh.rotation.z * (1 - talk) + 0.05 * talk;
      p.R.el.rotation.x = p.R.el.rotation.x * (1 - talk) + (-1.25 + g) * talk; p.R.el.rotation.y = p.R.el.rotation.y * (1 - talk) + (-0.35 + g * 0.5) * talk; p.R.wr.rotation.set(0, -0.6 * talk, g * 0.4 * talk); }
    handPose(p.L.wr, d.fL || d.f, d.th); handPose(p.R.wr, d.fR || d.f, d.th);
    if (st === 'phone' && p.head) p.head.rotation.x = Math.max(p.head.rotation.x, 0.32);
    // pointing and holding people back face straight ahead: no torso twist, head looks where the hand goes
    if (st === 'point' || st === 'hold_back') { p.spine.rotation.y = 0; p.spine.rotation.z = 0; p.hips.rotation.y = 0; if (p.head) { p.head.rotation.y = st === 'point' ? -0.15 : 0; p.head.rotation.x = 0.02; } if (p.neck) p.neck.rotation.set(0, 0, 0); }
    if (person.phone) person.phone.visible = st === 'phone';
    if (person.cup) person.cup.visible = false;
    if (person.stopwatch) person.stopwatch.visible = st !== 'phone';
  }
  clampArmMH(p.L, 1); clampArmMH(p.R, -1);
}
function poseMH(person, name, t) {
  armsMH(person, name, t);
  const p = person.parts, mh = person.mh, hp = p.hips.position, rest = mh.hipsRest, k = rest.y / 0.95;
  hp.set(hp.x * k, rest.y + (hp.y - 0.95) * k, hp.z * k);
  const seed = person.seed || 0, tt = t + seed;
  const inf = mh.mesh.morphTargetInfluences, dict = mh.mesh.morphTargetDictionary;
  let blink = 1;
  if (name !== 'lie' && name !== 'drag') {
    const per = (name === 'frantic' ? 2.2 : 3.4) + (seed % 1.7), ph = tt % per, dbl = Math.floor(tt / per) % 3 === 0;
    const one = x => x < 0 || x > 0.16 ? 0 : Math.sin(x / 0.16 * Math.PI);
    blink = Math.max(one(ph), dbl ? one(ph - 0.22) : 0);
  }
  const base = 0.08 + (person.night === false ? 0.12 : 0) + (person.elder ? 0.12 : 0);
  inf[dict.blinkL] = inf[dict.blinkR] = Math.min(1, base + blink * (1 - base));
  const talk = Math.min(1, person.talk || 0);
  const open = talk > 0 ? talk * Math.max(0, Math.sin(tt * 11) * 0.6 + Math.sin(tt * 7.3) * 0.4) : 0;
  const gasp = name === 'frantic' ? 0.5 + Math.sin(tt * 2.6) * 0.3 : name === 'lie' ? 0.25 : 0;
  inf[dict.mouth] = Math.max(open, gasp) * 0.45;
  // a relaxed resting face: corners of the mouth eased up a touch, brows soft; worried people lift the inner brows
  const worried = name === 'frantic' || name === 'distress' || name === 'lie' || name === 'drag' || name === 'held' || person.cold;
  const mood = 0.45 + (Math.abs(Math.sin(seed * 7.13)) % 1) * 0.2;
  if (dict.smile !== undefined) inf[dict.smile] = worried ? 0 : mood * (1 - talk * 0.5);
  if (dict.browsUp !== undefined) inf[dict.browsUp] = worried ? 0.1 : 0.1 + Math.sin(tt * 0.37) * 0.05 + talk * 0.15 * Math.max(0, Math.sin(tt * 1.9));
  if (dict.browsIn !== undefined) inf[dict.browsIn] = worried ? 0.75 : 0;
  const sacc = Math.floor(tt * 0.7), jx = Math.sin(sacc * 12.9898) * 0.25, jy = Math.sin(sacc * 78.233) * 0.12;
  const lk = person.look ?? null;
  const gx = lk !== null ? Math.max(-0.5, Math.min(0.5, lk * 0.5)) : jx, gy = lk !== null ? 0.03 : jy;
  for (const gl of mh.B.globes) { gl.rotation.y += (gx * 0.7 - gl.rotation.y) * 0.35; gl.rotation.x += (-gy - gl.rotation.x) * 0.35; }
}

// Hand-held props and a few things worn over clothes, shared by the old figures and the new bodies.
function addProps(o, parts, root, hsh, bulk = 1, s = o.height / 1.78) {
  const spine = parts.spine, head = parts.head, L = parts.L, R = parts.R, LL = parts.LL, RL = parts.RL;
  if (o.toy) {
    // a worn plush bear held tight in one hand
    const fur = mat('#9a6e48', 0.95, 0, { physical: true, sheen: 1, sheenColor: new THREE.Color('#d8b890') });
    const bear = new THREE.Group();
    const bd = sphere(0.055, fur, 14, 10); bd.scale.set(1, 1.15, 0.85); bear.add(bd);
    const hd = sphere(0.042, fur, 14, 10); hd.position.y = 0.075; bear.add(hd);
    const sn = sphere(0.016, mat('#c8a078', 0.9), 10, 8); sn.position.set(0, 0.07, 0.036); bear.add(sn);
    for (const sx of [-1, 1]) {
      const ear = sphere(0.016, fur, 8, 6); ear.position.set(sx * 0.03, 0.108, 0); bear.add(ear);
      const eye = sphere(0.005, mat('#0a0a0a', 0.2), 6, 4); eye.position.set(sx * 0.015, 0.084, 0.035); bear.add(eye);
      const lg = sphere(0.022, fur, 8, 6); lg.position.set(sx * 0.03, -0.06, 0.02); lg.scale.set(1, 1.2, 1); bear.add(lg);
      const am = sphere(0.018, fur, 8, 6); am.position.set(sx * 0.055, 0.01, 0); am.scale.set(1, 1.5, 1); bear.add(am);
    }
    // well-loved details: lighter inner ears and paw pads, glossy button eyes, a stitched nose and mouth,
    // a faded ribbon bow, a sewn-on patch on the tummy, and smudges of soot from the fire
    const pale = mat('#d8b890', 0.95, 0, { physical: true, sheen: 0.8 });
    for (const sx of [-1, 1]) {
      const ie = sphere(0.009, pale, 8, 6); ie.scale.z = 0.4; ie.position.set(sx * 0.03, 0.108, 0.01); bear.add(ie);
      const pad = sphere(0.012, pale, 8, 6); pad.scale.set(1, 1, 0.3); pad.position.set(sx * 0.03, -0.075, 0.038); bear.add(pad);
      const gl = sphere(0.0055, mat('#060606', 0.05, 0, { physical: true, clearcoat: 1 }), 8, 6); gl.position.set(sx * 0.015, 0.084, 0.0365); bear.add(gl);
    }
    const nose = sphere(0.006, mat('#2a1a14', 0.6), 8, 6); nose.scale.set(1.3, 0.8, 0.8); nose.position.set(0, 0.075, 0.051); bear.add(nose);
    const mouth2 = mesh(new THREE.TorusGeometry(0.006, 0.0012, 3, 10, Math.PI), mat('#2a1a14', 0.7)); mouth2.rotation.z = Math.PI; mouth2.position.set(0, 0.064, 0.05); bear.add(mouth2);
    const bowM = mat('#a83a4a', 0.7, 0, { physical: true, sheen: 0.6 });
    const knot = sphere(0.008, bowM, 8, 6); knot.position.set(0, 0.04, 0.04); bear.add(knot);
    for (const sx of [-1, 1]) { const loop = sphere(0.012, bowM, 8, 6); loop.scale.set(1.3, 0.8, 0.5); loop.position.set(sx * 0.016, 0.04, 0.038); bear.add(loop); }
    const patch = mesh(new THREE.CircleGeometry(0.016, 12), mat('#5a7aa0', 0.9), false); patch.position.set(0.012, -0.005, 0.0475); bear.add(patch);
    const sootB = mat('#1e1a16', 0.95, 0, { transparent: true, opacity: 0.45 });
    for (const [x, y, z, r] of [[-0.03, 0.02, 0.04, 0.014], [0.02, 0.09, 0.03, 0.01], [0.04, -0.04, 0.03, 0.012]]) { const sm = sphere(r, sootB, 8, 6); sm.scale.z = 0.3; sm.position.set(x, y, z); bear.add(sm); }
    bear.position.set(0, -0.08, 0.04); bear.rotation.x = 0.4; parts.R.wr.add(bear);
  }
  // some bystanders hold up a phone to film: rounded slab, camera bump, and a glowing screen facing them
  const wantsPhone = o.phone ?? (o.outfit === 'casual' && hsh > 0.45);
  let phone = null;
  if (wantsPhone) {
    phone = new THREE.Group();
    const ps = new THREE.Shape(), pw = 0.036, ph = 0.074, pr = 0.008;
    ps.moveTo(-pw + pr, -ph); ps.lineTo(pw - pr, -ph); ps.quadraticCurveTo(pw, -ph, pw, -ph + pr); ps.lineTo(pw, ph - pr); ps.quadraticCurveTo(pw, ph, pw - pr, ph); ps.lineTo(-pw + pr, ph); ps.quadraticCurveTo(-pw, ph, -pw, ph - pr); ps.lineTo(-pw, -ph + pr); ps.quadraticCurveTo(-pw, -ph, -pw + pr, -ph);
    const body = mesh(new THREE.ExtrudeGeometry(ps, { depth: 0.006, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2, curveSegments: 8 }), mat(['#1c1d20', '#d8d4cc', '#2a3a4a'][Math.floor(hsh * 30) % 3], 0.3, 0.4, { physical: true, clearcoat: 1 }));
    body.position.z = -0.003; phone.add(body);
    const scr = mesh(new THREE.PlaneGeometry(pw * 1.8, ph * 1.86), new THREE.MeshStandardMaterial({ color: '#000000', emissive: '#ffffff', emissiveMap: o.onCall ? TX.phoneCallScreen() : TX.phoneScreen(!!o.day), emissiveIntensity: 1.1, roughness: 0.1 })); scr.position.z = 0.0052; phone.add(scr);
    const cam = mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.003, 12), mat('#111', 0.2, 0.5)); cam.rotation.x = Math.PI / 2; cam.position.set(-pw * 0.5, ph * 0.72, -0.0055); phone.add(cam);
    // a second lens and the flash beside the camera; at night people filming switch the phone light on, so the flash glows and throws a soft beam ahead
    const lens2 = mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.003, 12), mat('#111', 0.2, 0.5)); lens2.rotation.x = Math.PI / 2; lens2.position.set(-pw * 0.5, ph * 0.72 - 0.014, -0.0055); phone.add(lens2);
    const lit = !o.day && !o.onCall;
    const flash = mesh(new THREE.CircleGeometry(0.0028, 10), lit ? new THREE.MeshBasicMaterial({ color: '#fffbe8' }) : mat('#d8c890', 0.3), false); flash.rotation.y = Math.PI; flash.position.set(-pw * 0.5 + 0.012, ph * 0.72, -0.0072); phone.add(flash);
    if (lit) {
      const glow = mesh(new THREE.PlaneGeometry(0.05, 0.05), new THREE.MeshBasicMaterial({ map: TX.glow(), color: '#fff4d8', transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }), false); glow.rotation.y = Math.PI; glow.position.copy(flash.position); glow.position.z -= 0.001; phone.add(glow);
      const beamP = mesh(new THREE.ConeGeometry(0.35, 1.6, 18, 1, true), new THREE.MeshBasicMaterial({ color: '#fff4d8', transparent: true, opacity: 0.045, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), false);
      beamP.rotation.x = Math.PI / 2; beamP.position.set(flash.position.x, flash.position.y, -0.81); phone.add(beamP);
    }
    phone.position.set(0, -0.09, 0.03); phone.rotation.set(-1.5, 0, 0); phone.visible = false; parts.R.wr.add(phone);
  }
  // a captain carries a command board: a clipboard with the crew roster and a grease-pencil sketch of the building
  let board = null;
  if ((o.outfit === 'turnout' && o.helmet === '#f2f2f0') || o.board) {
    board = new THREE.Group();
    const bs = new THREE.Shape(), bw = 0.12, bh = 0.16, br = 0.012;
    bs.moveTo(-bw + br, -bh); bs.lineTo(bw - br, -bh); bs.quadraticCurveTo(bw, -bh, bw, -bh + br); bs.lineTo(bw, bh - br); bs.quadraticCurveTo(bw, bh, bw - br, bh); bs.lineTo(-bw + br, bh); bs.quadraticCurveTo(-bw, bh, -bw, bh - br); bs.lineTo(-bw, -bh + br); bs.quadraticCurveTo(-bw, -bh, -bw + br, -bh);
    const plate = mesh(new THREE.ExtrudeGeometry(bs, { depth: 0.008, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 1 }), mat('#2a2c30', 0.5, 0.2)); board.add(plate);
    const cv = TX.commandBoard ? TX.commandBoard() : null;
    const sheet = mesh(new THREE.PlaneGeometry(0.2, 0.26), new THREE.MeshStandardMaterial({ map: cv, color: cv ? '#ffffff' : '#f0ece0', roughness: 0.8 }), false); sheet.position.set(0, -0.01, 0.0112); board.add(sheet);
    const clamp = mesh(new THREE.CapsuleGeometry(0.011, 0.07, 3, 10), M.chrome); clamp.rotation.z = Math.PI / 2; clamp.scale.z = 0.6; clamp.position.set(0, 0.145, 0.014); board.add(clamp);
    board.position.set(0.0, -0.11, 0.05); board.rotation.set(-1.2, 0, 0.2); parts.L.wr.add(board);
  }
  // a crossbody bag on some casual adults: strap slung from the left shoulder to the right hip and a soft pouch with a zip
  if (o.outfit === 'casual' && o.height >= 1.4 && (o.bag ?? (hsh >= 0.3 && hsh <= 0.45))) {
    const bagM = mat(hsh > 0.37 ? '#3a2a1e' : '#2a2e34', 0.8, 0, { physical: true, sheen: 0.3 });
    const sg = new THREE.TorusGeometry(1, 0.0065, 4, 40); sg.scale(0.24, 0.135, 1); sg.rotateX(Math.PI / 2); const strapB = mesh(sg, bagM); strapB.rotation.z = 0.72; strapB.position.set(0, 0.25, 0.004); parts.spine.add(strapB);
    const pouch = sphere(0.075, bagM, 18, 12); pouch.scale.set(1.0, 0.8, 0.38); pouch.position.set(-0.165, 0.06, 0.07); pouch.rotation.y = -0.6; parts.spine.add(pouch);
    const zip = mesh(new THREE.TorusGeometry(0.07, 0.0016, 3, 20, Math.PI * 0.8), mat('#b8b8b0', 0.3, 0.9)); zip.rotation.set(0, -0.6, Math.PI * 0.1); zip.position.set(-0.165, 0.065, 0.074); zip.scale.set(1, 0.55, 1); parts.spine.add(zip);
  }
  // a parent out with a toddler has the nappy bag slung across: a big quilted pastel bag at the hip on a wide strap, with a zip pocket and a bottle poking out of the side pouch
  if (o.diaperBag) {
    const dm = mat(typeof o.diaperBag === 'string' ? o.diaperBag : '#9ab8c8', 0.85, 0, { physical: true, sheen: 0.6 });
    const sg = new THREE.TorusGeometry(1, 0.012, 4, 40); sg.scale(0.25, 0.14, 1); sg.rotateX(Math.PI / 2); const strapD = mesh(sg, dm); strapD.rotation.z = 0.72; strapD.position.set(0, 0.25, 0.006); parts.spine.add(strapD);
    const bagG = new THREE.Group(); bagG.position.set(-0.19 * bulk, 0.0, 0.04); bagG.rotation.y = -0.9; parts.spine.add(bagG);
    const body = mesh(new THREE.CapsuleGeometry(0.075, 0.1, 6, 14), dm); body.rotation.z = Math.PI / 2; body.scale.set(1, 1, 0.55); bagG.add(body);
    const qm = mat(new THREE.Color(dm.color).multiplyScalar(0.8).getStyle(), 0.9);
    for (let k = -2; k <= 2; k++) { const q = mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.13, 3), qm); q.position.set(k * 0.035, 0, 0.042); q.rotation.z = 0.7; bagG.add(q); const q2 = q.clone(); q2.rotation.z = -0.7; bagG.add(q2); }
    const zipD = mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.2, 4), mat('#b8b8b0', 0.3, 0.9)); zipD.rotation.z = Math.PI / 2; zipD.position.set(0, 0.07, 0.01); bagG.add(zipD);
    const bot = mesh(lathe([[0, 0], [0.022, 0], [0.022, 0.07], [0.015, 0.085], [0.008, 0.1], [0, 0.105]], 12), new THREE.MeshPhysicalMaterial({ color: '#f4f4f8', roughness: 0.2, transparent: true, opacity: 0.85 })); bot.position.set(0.12, 0.0, 0.0); bagG.add(bot);
    const teat = mesh(new THREE.SphereGeometry(0.009, 8, 6), mat('#e0c090', 0.4)); teat.position.set(0.12, 0.108, 0); bagG.add(teat);
  }
  // your own coat (seen when you look down): a hook-and-loop accountability tag on the left chest with your riding position, E3-01, and a short carabiner beside it
  if (o.worn && o.outfit === 'turnout') {
    const tagG = new THREE.Group(); tagG.position.set(-0.075 * bulk, 0.31, 0.128 * bulk + 0.012); tagG.rotation.y = -0.25; spine.add(tagG);
    const pad = mesh(new THREE.CapsuleGeometry(0.018, 0.035, 4, 10), mat('#1a1a1a', 0.95)); pad.rotation.z = Math.PI / 2; pad.scale.z = 0.25; tagG.add(pad);
    const lt = TX.label(['E3-01'], { w: 128, h: 48, fg: '#1a1a1a', bg: '#f0e8c8', weight: 900 });
    const face = mesh(new THREE.PlaneGeometry(0.06, 0.024), new THREE.MeshStandardMaterial({ map: lt, roughness: 0.5 }), false); face.position.z = 0.0052; tagG.add(face);
  }
  // a firefighter in rehab with a squeeze bottle of water, helmet off, catching their breath
  let bottle = null;
  // a firefighter on a rest break carries the helmet in the other hand, hanging by the brim, eye shields up and the chin strap dangling
  if (o.outfit === 'turnout' && o.helmetOff) {
    // gloves off too: the pair hangs from a glove strap clipped to the coat front, fingers down, leather palms and reflective gauntlet cuffs
    { const gs = new THREE.Group(); gs.position.set(-0.11 * bulk, 0.14, 0.13 * bulk + 0.01); spine.add(gs);
      const clip = mesh(new THREE.TorusGeometry(0.012, 0.003, 5, 12), mat('#9a9a9a', 0.3, 0.9)); gs.add(clip);
      const strapG = capsule(0.005, 0.04, mat('#1a1a1a', 0.8), 6); strapG.scale.z = 0.4; strapG.position.y = -0.032; gs.add(strapG);
      for (const [dx, rz] of [[-0.016, 0.12], [0.02, -0.1]]) {
        const gl = new THREE.Group(); gl.position.set(dx, -0.065, 0.004 + (dx > 0 ? 0.012 : 0)); gl.rotation.z = rz; gs.add(gl);
        const cuff = mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.07, 14, 1, true), M.leather); cuff.scale.z = 0.5; cuff.position.y = -0.02; gl.add(cuff);
        const tape = mesh(new THREE.CylinderGeometry(0.0385, 0.0385, 0.012, 14, 1, true), M.reflect); tape.scale.z = 0.5; tape.position.y = -0.03; gl.add(tape);
        const palm = mesh(new THREE.CapsuleGeometry(0.032, 0.05, 4, 10), M.leather); palm.scale.z = 0.45; palm.position.y = -0.09; gl.add(palm);
        for (let f = 0; f < 4; f++) { const fg = capsule(0.0085, 0.055 - Math.abs(f - 1.5) * 0.008, M.leather, 6); fg.position.set(-0.021 + f * 0.014, -0.155 + Math.abs(f - 1.5) * 0.004, 0); gl.add(fg); }
        const th = capsule(0.009, 0.035, M.leather, 6); th.position.set(0.034, -0.1, 0.004); th.rotation.z = 0.5; gl.add(th);
      }
    }
    const hh = makeHelmet(o.helmet, o.shield || '3', false, o.name); hh.scale.setScalar(0.96);
    hh.rotation.set(Math.PI * 0.5, 0, Math.PI * 0.08); hh.position.set(0.01, -0.13, -0.02); parts.L.wr.add(hh);
  }
  if (o.bottle) {
    bottle = new THREE.Group();
    const bb = mesh(lathe([[0, 0], [0.032, 0.004], [0.034, 0.02], [0.033, 0.16], [0.03, 0.175], [0.012, 0.19], [0, 0.19]], 18), new THREE.MeshPhysicalMaterial({ color: '#cfe4f4', transparent: true, opacity: 0.55, roughness: 0.15, clearcoat: 1 }), false); bottle.add(bb);
    const water = mesh(new THREE.CylinderGeometry(0.029, 0.03, 0.11, 16), new THREE.MeshPhysicalMaterial({ color: '#a8d0ec', transparent: true, opacity: 0.45, roughness: 0.05 }), false); water.position.y = 0.06; bottle.add(water);
    const capB = mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.03, 12), mat('#c02a2a', 0.5)); capB.position.y = 0.2; bottle.add(capB);
    bottle.position.set(0, -0.1, 0.03); bottle.rotation.x = -Math.PI / 2; parts.R.wr.add(bottle);
  }
  // a firefighter holding a pike pole upright at their side: a long fibreglass shaft with a steel hook-and-point head
  if (o.pikePole) {
    const pole = new THREE.Group();
    const shaft = mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.9, 10), mat('#d8a020', 0.45, 0, { physical: true, clearcoat: 0.5 })); shaft.position.y = 0.55; pole.add(shaft);
    const steel = mat('#4a4c50', 0.35, 0.9);
    const tipP = mesh(new THREE.ConeGeometry(0.016, 0.12, 10), steel); tipP.position.y = 1.56; pole.add(tipP);
    const hook = mesh(new THREE.TorusGeometry(0.05, 0.009, 6, 12, Math.PI * 0.9), steel); hook.position.set(0.04, 1.47, 0); hook.rotation.z = -0.3; pole.add(hook);
    const ferrule = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.08, 10), steel); ferrule.position.y = 1.47; pole.add(ferrule);
    const butt = mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.04, 10), mat('#1a1a1a', 0.6)); butt.position.y = -0.4; pole.add(butt);
    pole.position.set(0, -0.085, 0.02); parts.R.wr.add(pole);
  }
  // a neighbour who brought a torch out into the dark: the lens glows and a soft beam falls on the ground ahead
  if (o.torch) {
    const tg = new THREE.Group();
    const tb = mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.15, 12), mat('#1e1e20', 0.4, 0.4)); tg.add(tb);
    const hd = mesh(new THREE.CylinderGeometry(0.024, 0.017, 0.04, 14), mat('#2a2a2c', 0.35, 0.5)); hd.position.y = -0.09; tg.add(hd);
    const lens = mesh(new THREE.CircleGeometry(0.021, 16), new THREE.MeshBasicMaterial({ color: '#fff6dc' }), false); lens.rotation.x = Math.PI / 2; lens.position.y = -0.111; tg.add(lens);
    const beam = mesh(new THREE.ConeGeometry(0.32, 1.4, 20, 1, true), new THREE.MeshBasicMaterial({ color: '#fff0c8', transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), false);
    beam.position.y = -0.81; tg.add(beam);
    tg.position.set(0, -0.08, 0.02); tg.rotation.x = -0.5; parts.R.wr.add(tg);
  }
  // car keys still in hand: a ring with a few keys and a fob dangling from the fingers
  if (o.keys) {
    const kg = new THREE.Group(), km = mat('#c8c4b8', 0.25, 1);
    const ring = mesh(new THREE.TorusGeometry(0.012, 0.0015, 4, 14), km); kg.add(ring);
    for (let k = 0; k < 3; k++) { const key = mesh(new THREE.CapsuleGeometry(0.003, 0.03, 2, 4), km); key.scale.z = 0.35; key.position.set(-0.008 + k * 0.008, -0.025, 0); key.rotation.z = -0.3 + k * 0.3; kg.add(key); }
    const fob = mesh(new THREE.CapsuleGeometry(0.009, 0.02, 3, 8), mat('#1a1a1c', 0.4)); fob.scale.z = 0.45; fob.position.set(0.01, -0.03, 0.002); fob.rotation.z = 0.4; kg.add(fob);
    kg.position.set(0, -0.11, 0.02); parts.L.wr.add(kg);
  }
  // an older tenant leans on a walking cane: a curved wooden crook in the hand, a slim shaft to the ground and a rubber tip
  if (o.cane) {
    const cg = new THREE.Group(), wood = mat('#5a3a22', 0.45, 0, { physical: true, clearcoat: 0.5 });
    const shaft = mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.82, 10), wood); shaft.position.y = -0.43; cg.add(shaft);
    const crook = mesh(new THREE.TorusGeometry(0.04, 0.012, 8, 16, Math.PI), wood); crook.position.set(0.04, -0.02, 0); cg.add(crook);
    const tip = mesh(new THREE.CylinderGeometry(0.014, 0.015, 0.035, 10), mat('#1a1a1a', 0.9)); tip.position.y = -0.85; cg.add(tip);
    cg.position.set(0, -0.06, 0.01); parts.R.wr.add(cg); root.userData.cane = cg;
  }
  // a neighbour who tried to put the fire out before you came: a small used extinguisher hanging from one hand, a dusting of powder on the trousers
  if (o.extinguisher) {
    const ex = makeExtinguisher(); ex.scale.setScalar(0.62); ex.position.set(0, -0.4, 0.0); parts.R.wr.add(ex);
    const dust = mat('#f2efe6', 0.95, 0, { transparent: true, opacity: 0.55, depthWrite: false });
    for (let k = 0; k < 8; k++) { const lg = k % 2 ? LL : RL, yy = -0.1 - (k % 4) * 0.07; const d = mesh(new THREE.CircleGeometry(0.01 + (k % 3) * 0.005, 8), dust, false); d.position.set(((k * 37) % 5 - 2) * 0.008, yy, (0.071 - (-yy) * 0.04) * bulk + 0.003); lg.hp.add(d); }
  }
  // the RIT firefighter carries the rescue air bag: a padded red bag with a carry handle, reflective lettering and the yellow top of the spare air bottle showing at one end
  if (o.ritBag) {
    const rg = new THREE.Group(); rg.position.set(0, -0.2, 0.0); parts.L.wr.add(rg);
    const bag = mesh(new THREE.CapsuleGeometry(0.1, 0.3, 6, 16), mat('#b8201a', 0.8, 0, { physical: true, sheen: 0.4 })); bag.rotation.x = Math.PI / 2; bag.scale.set(1, 1, 0.85); rg.add(bag);
    const handle = mesh(new THREE.TorusGeometry(0.045, 0.009, 6, 14, Math.PI), mat('#1a1a1a', 0.8)); handle.position.y = 0.09; rg.add(handle);
    const lt = TX.label(['RIT'], { w: 128, h: 64, fg: '#f2f2e8', bg: '#b8201a', weight: 900 });
    for (const sx of [-1, 1]) { const lb = mesh(new THREE.PlaneGeometry(0.14, 0.07), new THREE.MeshStandardMaterial({ map: lt, roughness: 0.5, emissive: '#3a3a30', emissiveMap: lt }), false); lb.position.set(sx * 0.1 * 0.85 + sx * 0.003, 0, 0); lb.rotation.y = sx * Math.PI / 2; rg.add(lb); }
    const bt = mesh(new THREE.SphereGeometry(0.07, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#e8c020', 0.35, 0.3, { physical: true, clearcoat: 0.6 })); bt.rotation.x = Math.PI / 2; bt.position.z = 0.24; rg.add(bt);
    const valve = mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.04, 10), M.chrome); valve.rotation.x = Math.PI / 2; valve.position.z = 0.32; rg.add(valve);
  }
  // a small child carrying a soft toy bunny by one ear, dangling from the free hand: plush body, round head, long floppy ears, a stitched nose and a cotton tail
  if (o.plush) {
    const pc = typeof o.plush === 'string' ? o.plush : '#e8dcd0';
    const fur = mat(pc, 0.98, 0, { physical: true, sheen: 1, sheenRoughness: 0.8, sheenColor: new THREE.Color('#ffffff') });
    const bg = new THREE.Group(); bg.position.set(0, -0.03, 0.01); parts.R.wr.add(bg);
    const earA = capsule(0.012, 0.06, fur, 8); earA.scale.z = 0.45; earA.position.y = -0.03; bg.add(earA);
    const earB = capsule(0.012, 0.055, fur, 8); earB.scale.z = 0.45; earB.position.set(0.022, -0.05, 0.004); earB.rotation.z = 0.5; bg.add(earB);
    const inner = mat('#e8b0b8', 0.95); const ein = capsule(0.006, 0.045, inner, 6); ein.scale.z = 0.3; ein.position.set(0, -0.03, 0.005); bg.add(ein);
    const hd = sphere(0.032, fur, 14, 10); hd.position.y = -0.09; bg.add(hd);
    const nose = sphere(0.005, mat('#c87a8a', 0.6), 6, 4); nose.position.set(0, -0.1, 0.031); bg.add(nose);
    for (const sx of [-1, 1]) { const ey = sphere(0.0045, mat('#1a1010', 0.3), 6, 4); ey.position.set(sx * 0.012, -0.085, 0.028); bg.add(ey); }
    const bd = sphere(0.042, fur, 14, 10); bd.scale.set(0.9, 1.15, 0.85); bd.position.y = -0.16; bg.add(bd);
    for (const sx of [-1, 1]) { const lg = capsule(0.013, 0.04, fur, 6); lg.position.set(sx * 0.022, -0.215, 0.005); lg.rotation.z = sx * 0.15; bg.add(lg); const arm = capsule(0.01, 0.035, fur, 6); arm.position.set(sx * 0.038, -0.14, 0.008); arm.rotation.z = sx * 0.35; bg.add(arm); }
    const tail = sphere(0.013, mat('#f6f2ec', 1), 8, 6); tail.position.set(0, -0.18, -0.036); bg.add(tail);
  }
  // a tenant who got the cat out: a plastic pet carrier hanging from one hand, a wire grille door at the front and the cat's eyes catching the light inside
  if (o.petCarrier) {
    const pg = new THREE.Group(); pg.position.set(0, -0.2, 0.0); pg.rotation.y = Math.PI / 2; parts.R.wr.add(pg);
    const shellM = mat(typeof o.petCarrier === 'string' ? o.petCarrier : '#8a9aa8', 0.45, 0, { physical: true, clearcoat: 0.4 });
    const top = mesh(new THREE.CapsuleGeometry(0.12, 0.2, 6, 16), shellM); top.rotation.z = Math.PI / 2; top.scale.set(0.95, 1, 0.9); top.position.y = -0.1; pg.add(top);
    const seam = mesh(new THREE.TorusGeometry(0.115, 0.006, 4, 24), mat('#4a5258', 0.5)); seam.scale.set(1.9, 1, 1); seam.rotation.x = Math.PI / 2; seam.position.y = -0.1; pg.add(seam);
    const hd = mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 14, Math.PI), mat('#3a3a3a', 0.6)); hd.position.y = 0.0; pg.add(hd);
    const wire = mat('#c8c8c8', 0.3, 0.9), dg = new THREE.Group(); dg.position.set(0.225, -0.1, 0); dg.rotation.y = Math.PI / 2; pg.add(dg);
    const dark = mesh(new THREE.CircleGeometry(0.095, 20), mat('#0c0c0e', 0.9), false); dark.position.z = -0.004; dg.add(dark);
    for (let k = -3; k <= 3; k++) { const b = mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.18 - Math.abs(k) * 0.012, 5), wire); b.position.x = k * 0.026; dg.add(b); }
    for (let k = -1; k <= 1; k++) { const b = mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.17, 5), wire); b.rotation.z = Math.PI / 2; b.position.y = k * 0.05; dg.add(b); }
    for (const sx of [-1, 1]) { const ey = mesh(new THREE.CircleGeometry(0.008, 10), new THREE.MeshBasicMaterial({ color: '#c8e080' }), false); ey.scale.y = 0.7; ey.position.set(sx * 0.02, 0.01, -0.002); dg.add(ey); }
  }
  // a teenager who skated over to watch: a skateboard held by the nose at the side, the deck's grip tape facing in, painted underside, trucks and four wheels
  if (o.skateboard) {
    const sg = new THREE.Group(); sg.position.set(0, -0.02, 0.0); sg.rotation.set(0, Math.PI / 2, 0); parts.L.wr.add(sg);
    const dsh = new THREE.Shape(), dw = 0.1, dl = 0.4; dsh.moveTo(-dw, -dl + dw); dsh.absarc(0, -dl + dw, dw, Math.PI, 0, false); dsh.lineTo(dw, dl - dw); dsh.absarc(0, dl - dw, dw, 0, Math.PI, false); dsh.closePath();
    const dg = new THREE.ExtrudeGeometry(dsh, { depth: 0.012, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2, curveSegments: 14 });
    const dp = dg.attributes.position; for (let k = 0; k < dp.count; k++) { const yy = dp.getY(k), e = Math.max(0, Math.abs(yy) - 0.26); dp.setZ(k, dp.getZ(k) + e * e * 3.5); } dg.computeVertexNormals();
    const deck = mesh(dg, mat('#c8501a', 0.5, 0, { physical: true, clearcoat: 0.5 })); deck.position.y = -0.36; sg.add(deck);
    const grip = mesh(new THREE.ShapeGeometry(dsh, 14), mat('#1a1a1a', 0.98), false); grip.position.set(0, -0.36, -0.004); grip.rotation.y = Math.PI; grip.scale.x = -1; sg.add(grip);
    for (const ty of [-0.62, -0.1]) {
      const tr = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 8), mat('#b8b8b8', 0.3, 0.9)); tr.rotation.z = Math.PI / 2; tr.position.set(0, ty, 0.045); sg.add(tr);
      const base = mesh(new THREE.CapsuleGeometry(0.014, 0.04, 3, 8), mat('#9a9a9a', 0.3, 0.9)); base.rotation.z = Math.PI / 2; base.position.set(0, ty, 0.025); sg.add(base);
      for (const sx of [-1, 1]) { const wh = mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.03, 16), mat('#f0e8c8', 0.4)); wh.rotation.z = Math.PI / 2; wh.position.set(sx * 0.085, ty, 0.045); sg.add(wh); }
    }
  }
  // academy instructors carry a stopwatch for timing drills: chrome case, crown button and a white dial
  let stopwatch = null;
  if (o.outfit === 'instructor' && !o.vest && o.stopwatch !== false) {
    stopwatch = new THREE.Group();
    const cs = mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.012, 24), mat('#c8ccd0', 0.2, 1)); cs.rotation.x = Math.PI / 2; stopwatch.add(cs);
    const dial = mesh(new THREE.CircleGeometry(0.02, 24), mat('#f4f2ec', 0.4), false); dial.position.z = 0.0062; stopwatch.add(dial);
    const hand = mesh(new THREE.PlaneGeometry(0.0015, 0.017), mat('#c02020', 0.5), false); hand.position.set(0, 0.006, 0.0065); stopwatch.add(hand); stopwatch.userData.hand = hand;
    const crown = mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.008, 8), mat('#c8ccd0', 0.2, 1)); crown.position.y = 0.028; stopwatch.add(crown);
    const loop = mesh(new THREE.TorusGeometry(0.006, 0.0015, 4, 10), mat('#c8ccd0', 0.2, 1)); loop.position.y = 0.036; stopwatch.add(loop);
    stopwatch.position.set(0, -0.085, 0.03); stopwatch.rotation.x = -1.4; parts.R.wr.add(stopwatch);
  }
  // academy recruits carry a small field notebook and a pen to take notes while the instructor talks
  let notebook = null;
  if ((o.outfit === 'recruit' && o.notes !== false) || o.notes === true) {
    notebook = new THREE.Group();
    const pad = rbox(0.075, 0.105, 0.01, 0.003, mat('#2e3a28', 0.75)); notebook.add(pad);
    const pages = rbox(0.07, 0.1, 0.008, 0.002, mat('#efe9d8', 0.9)); pages.position.z = 0.004; notebook.add(pages);
    const ring = mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.07, 6), mat('#9a9a9a', 0.3, 0.9)); ring.rotation.z = Math.PI / 2; ring.position.set(0, 0.052, 0.004); notebook.add(ring);
    notebook.position.set(0, -0.1, 0.03); notebook.rotation.set(-1.2, 0, 0); parts.L.wr.add(notebook);
    const pen = mesh(new THREE.CylinderGeometry(0.0035, 0.003, 0.13, 8), mat('#1a2a6a', 0.4)); pen.position.set(0.01, -0.1, 0.03); pen.rotation.set(0.6, 0, 0.3); parts.R.wr.add(pen);
    notebook.userData.pen = pen; notebook.visible = false; pen.visible = false;
  }
  // a neighbour who came out holding a takeaway coffee: paper cup with a ribbed sleeve and a domed lid
  let cup = null;
  if (o.mug && o.height >= 1.4) {
    // a neighbour brought out mugs of tea: a glazed ceramic mug with a handle, the drink inside and a wisp of steam rising
    cup = new THREE.Group();
    const glaze = new THREE.MeshPhysicalMaterial({ color: typeof o.mug === 'string' ? o.mug : '#d8e0e8', roughness: 0.25, clearcoat: 0.9 });
    const body = mesh(lathe([[0, 0], [0.036, 0], [0.038, 0.004], [0.038, 0.088], [0.036, 0.09], [0.033, 0.088], [0.033, 0.008], [0, 0.008]], 22), glaze); cup.add(body);
    const tea = mesh(new THREE.CircleGeometry(0.033, 18), mat('#7a4a1e', 0.15), false); tea.rotation.x = -Math.PI / 2; tea.position.y = 0.075; cup.add(tea);
    const hdl = mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 14, Math.PI * 1.2), glaze); hdl.rotation.z = -Math.PI * 0.6; hdl.position.set(0.04, 0.045, 0); cup.add(hdl);
    const stM = new THREE.MeshBasicMaterial({ map: TX.glow(), color: '#ffffff', transparent: true, opacity: 0.18, depthWrite: false });
    for (let k = 0; k < 3; k++) { const st = mesh(new THREE.PlaneGeometry(0.05 + k * 0.02, 0.07 + k * 0.025), stM, false); st.position.set((k - 1) * 0.008, 0.12 + k * 0.045, 0); cup.add(st); }
    cup.position.set(0.0, -0.1, 0.035); cup.visible = false; parts.L.wr.add(cup);
  } else if ((o.cup ?? (o.outfit === 'casual' && !wantsPhone && hsh > 0.12 && hsh < 0.3)) && o.height >= 1.4) {
    cup = new THREE.Group();
    const paper = mesh(lathe([[0, 0], [0.026, 0], [0.027, 0.004], [0.033, 0.1], [0.034, 0.104], [0, 0.104]], 20), mat(hsh > 0.2 ? '#f4f1ea' : '#e0d2b8', 0.75)); cup.add(paper);
    const sleeve = mesh(new THREE.CylinderGeometry(0.0322, 0.0292, 0.045, 20, 1, true), mat('#9a7448', 0.95, 0, { side: THREE.DoubleSide })); sleeve.position.y = 0.045; cup.add(sleeve);
    for (let k = 0; k < 6; k++) { const rib = mesh(new THREE.TorusGeometry(0.0296 + k * 0.00052, 0.0006, 3, 20), mat('#7e5c36', 0.95)); rib.rotation.x = Math.PI / 2; rib.position.y = 0.026 + k * 0.0075; cup.add(rib); }
    const lid = mesh(lathe([[0, 0.112], [0.022, 0.111], [0.031, 0.108], [0.036, 0.104], [0.036, 0.1], [0, 0.1]], 20), mat('#2a2a2a', 0.4)); cup.add(lid);
    const sip = mesh(new THREE.CapsuleGeometry(0.002, 0.008, 2, 6), mat('#101010', 0.4)); sip.rotation.z = Math.PI / 2; sip.position.set(0, 0.1125, 0.022); cup.add(sip);
    cup.position.set(0.0, -0.1, 0.035); cup.visible = false; parts.L.wr.add(cup);
  }
  return { phone, board, bottle, stopwatch, notebook, cup };
}

export function makeHead(o, skin) {
  const g = new THREE.Group();
  const st = TX.skin(o.skin || '#c58c66');
  const skinM = mat('#ffffff', 0.58, 0, { physical: true, map: st.map, normalMap: st.normalMap, sheen: 0.35, sheenColor: new THREE.Color('#ffb8a0'), color: new THREE.Color(o.skin || '#c58c66').lerp(new THREE.Color('#ffffff'), 0.55) });
  // the face gets its own painted skin: blush, lips, eye shadows, brows, stubble and age lines
  const ft = TX.face(o.skin || '#c58c66', { male: !o.female, stubble: o.stubble ?? (!o.female && o.height > 1.5), age: o.age ?? (o.height < 1.4 ? 0 : o.outfit === 'turnout' || o.outfit === 'instructor' ? 2 : 1), kid: o.height < 1.4, hair: o.hair, soot: o.soot ?? (o.outfit === 'turnout' ? 1 : 0), maskLine: o.outfit === 'turnout' && !!o.helmetOff, mole: o.mole ?? (o.height >= 1.4 && (((o.hair || '').charCodeAt(1) || 0) + ((o.skin || '').charCodeAt(5) || 0) + Math.round((o.height || 1.7) * 100)) % 5 === 0 ? 1 + (((o.skin || '').charCodeAt(3) || 0) % 4) : 0), freckles: o.freckles ?? (new THREE.Color(o.skin || '#c58c66').getHSL({}).l > 0.68 && ((o.hair || '').charCodeAt(2) + (o.skin || '').charCodeAt(4)) % 3 === 0) });
  const faceM = new THREE.MeshPhysicalMaterial({ map: ft.map, normalMap: ft.normalMap, roughness: 0.55, sheen: 0.4, sheenColor: new THREE.Color('#ffb8a0'), clearcoat: 0.08, clearcoatRoughness: 0.6, emissive: new THREE.Color(o.skin || '#c58c66').multiplyScalar(0.05), color: new THREE.Color('#ffffff').lerp(new THREE.Color(o.skin || '#c58c66'), 0.1) });
  const headG = headGeometry(o.female); g.add(mesh(headG, faceM));
  // facial hair on some grown men: a moustache, a short full beard or a goatee, as short strands set on the face.
  // Firefighters keep to a moustache at most, since a beard breaks the seal of an air mask.
  {
    const fk = ((o.hair || '').charCodeAt(1) + (o.skin || '').charCodeAt(5) + (o.height * 100 | 0)) % 5;
    let style = o.dummy ? null : o.beard ?? (o.female || o.height < 1.5 ? null : fk === 0 ? 'mustache' : fk === 1 ? 'beard' : fk === 2 ? 'goatee' : null);
    if ((o.outfit === 'turnout' || o.outfit === 'recruit') && style && style !== 'mustache') style = 'mustache';
    if (style) {
      const hp = headG.attributes.position, hn = headG.attributes.normal, picks = [];
      for (let i = 0; i < hp.count; i++) {
        const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i); if (z < 0.02) continue;
        const ax = Math.abs(x), mouth = ax < 0.024 && y < -0.041 && y > -0.058;
        const must = y > -0.046 && y < -0.034 && ax < 0.03 && z > 0.07;
        const chin = y < -0.06 && y > -0.11 && ax < 0.03 && z > 0.05;
        const jaw = y < -0.03 && y > -0.11 && z > 0.02 && ax < 0.085 && !(y > -0.06 && ax < 0.03 && !must);
        const ok = style === 'mustache' ? must : style === 'goatee' ? (must || chin) : (must || jaw || chin);
        if (ok && !mouth) picks.push([i, must ? 16 : style === 'beard' ? 3 : 4]);
      }
      const cnt = Math.min(1600, picks.reduce((a, b) => a + b[1], 0)), dens = Math.min(1, Math.max(0.4, DETAIL.v));
      const bhG = new THREE.CapsuleGeometry(0.0007, style === 'beard' ? 0.007 : 0.005, 2, 3); bhG.translate(0, 0.003, 0);
      const fcol = new THREE.Color(o.hair || '#2b1d14').multiplyScalar(0.85); if ((o.gray ?? (o.balding ? 0.75 : 0)) > 0.3) fcol.lerp(new THREE.Color('#b8b4ac'), 0.55);
      const beardM = new THREE.MeshStandardMaterial({ color: fcol, roughness: 0.85 });
      const im = new THREE.InstancedMesh(bhG, beardM, Math.max(1, cnt)), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), nn = new THREE.Vector3(), pp = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0);
      const fr = TX.rng(fk * 13 + 5); let k = 0;
      for (const [i, reps] of picks) for (let r = 0; r < reps && k < cnt; r++) {
        if (dens < 1 && fr() > dens) continue;
        nn.fromBufferAttribute(hn, i); pp.fromBufferAttribute(hp, i).addScaledVector(nn, 0.0004);
        pp.x += (fr() - 0.5) * 0.004; pp.y += (fr() - 0.5) * 0.004;
        const dir = nn.clone().lerp(down, 0.55 + fr() * 0.2).normalize(); dir.x += (fr() - 0.5) * 0.3; dir.normalize();
        q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); m4.compose(pp, q, new THREE.Vector3(1, 0.7 + fr() * 0.6, 1)); im.setMatrixAt(k++, m4);
      }
      im.count = k; g.add(im);
    }
  }
  // nostrils: two small dark openings on the underside of the nose, found from the face's own shape
  {
    const hp = headG.attributes.position, hn = headG.attributes.normal; let ti = 0;
    for (let i = 0; i < hp.count; i++) if (hp.getZ(i) > hp.getZ(ti) && Math.abs(hp.getX(i)) < 0.01 && hp.getY(i) < 0.02 && hp.getY(i) > -0.05) ti = i;
    const tx = hp.getX(ti), ty = hp.getY(ti), tz = hp.getZ(ti), nostM = mat('#2a1410', 0.9);
    for (const sx of [-1, 1]) {
      let best = -1, bs = -1e9;
      for (let i = 0; i < hp.count; i++) {
        const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i);
        if (Math.abs(x - (tx + sx * 0.0075)) > 0.004 || y > ty - 0.002 || y < ty - 0.018 || z < tz - 0.022) continue;
        const sc = -hn.getY(i) + z * 4; if (sc > bs) { bs = sc; best = i; }
      }
      if (best < 0) continue;
      const nv = new THREE.Vector3().fromBufferAttribute(hn, best), pv = new THREE.Vector3().fromBufferAttribute(hp, best).addScaledVector(nv, 0.0004);
      const ns = mesh(new THREE.CircleGeometry(0.0028, 12), nostM, false); ns.scale.set(1, 0.6, 1); ns.position.copy(pv); ns.lookAt(pv.clone().add(nv)); ns.rotateZ(sx * 0.5); g.add(ns);
    }
  }
  // tear tracks: thin wet streaks from the lower lids down the cheeks, laid on the face surface;
  // hidden until someone is crying (pose() shows them for frightened victims and family at the stretcher)
  const tears = [];
  {
    const hp = headG.attributes.position, surfZ = (x, y) => { let best = 0, bd = 1e9; for (let i = 0; i < hp.count; i++) { const z = hp.getZ(i); if (z < 0.03) continue; const d = (hp.getX(i) - x) ** 2 + (hp.getY(i) - y) ** 2; if (d < bd) { bd = d; best = z; } } return best; };
    const tearM = mat('#ffffff', 0.04, 0, { physical: true, clearcoat: 1, transparent: true, opacity: 0.35, depthWrite: false });
    for (const sx of [-1, 1]) {
      const pts = []; for (let k = 0; k <= 7; k++) { const t = k / 7, x = sx * (0.029 + t * 0.007 + Math.sin(t * 5) * 0.0015), y = 0.003 - t * 0.045; pts.push(new THREE.Vector3(x, y, surfZ(x, y) + 0.0009)); }
      const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.0011, 4); const tr = mesh(tg, tearM, false); tr.visible = false; g.add(tr); tears.push(tr);
    }
  }
  // some women wear a little make-up: a rose, berry or red lip with more shine
  const lipK = ((o.hair || '').charCodeAt(1) + (o.skin || '').charCodeAt(3) + (o.height * 100 | 0)) % 5;
  const lipstick = o.lipstick ?? (o.female && o.height >= 1.4 && o.outfit !== 'turnout' && o.outfit !== 'recruit' && !o.soot && lipK < 3 ? ['#b04a5a', '#8a2a3e', '#a8302c'][lipK] : null);
  const lips = lipstick ? mat(new THREE.Color(o.skin || '#c58c66').lerp(new THREE.Color(lipstick), 0.7).getStyle(), 0.25, 0, { physical: true, clearcoat: 0.8, clearcoatRoughness: 0.15 })
    : mat(new THREE.Color(o.skin || '#c58c66').lerp(new THREE.Color('#a0403a'), 0.3).getStyle(), 0.35, 0, { physical: true, clearcoat: 0.4, clearcoatRoughness: 0.3 });
  // lips: an upper lip with a cupid's bow and a fuller lower lip, each wrapped round the curve of the face
  const lipGeo = (upper) => {
    const sh = new THREE.Shape(), w = upper ? 0.021 : 0.018;
    if (upper) { sh.moveTo(-w, 0); sh.bezierCurveTo(-w * 0.6, 0.004, -w * 0.3, 0.0065, -w * 0.12, 0.0062); sh.quadraticCurveTo(0, 0.0045, w * 0.12, 0.0062); sh.bezierCurveTo(w * 0.3, 0.0065, w * 0.6, 0.004, w, 0); sh.quadraticCurveTo(0, -0.0015, -w, 0); }
    else { sh.moveTo(-w, 0.0005); sh.quadraticCurveTo(0, 0.0012, w, 0.0005); sh.bezierCurveTo(w * 0.7, -0.006, -w * 0.7, -0.006, -w, 0.0005); }
    const gg = new THREE.ExtrudeGeometry(sh, { depth: 0.003, bevelEnabled: true, bevelSize: 0.0022, bevelThickness: 0.0028, bevelSegments: 3, curveSegments: 14 });
    const pp = gg.attributes.position; for (let k = 0; k < pp.count; k++) { const xx = pp.getX(k); pp.setZ(k, pp.getZ(k) - xx * xx * 18); } gg.computeVertexNormals();
    return gg;
  };
  const up = mesh(lipGeo(true), lips); up.position.set(0, -0.046, 0.0975); g.add(up);
  const lo = mesh(lipGeo(false), lips); lo.position.set(0, -0.0515, 0.0965); g.add(lo);
  // a toddler with a dummy in: a soft oval shield over the lips, a little button in the middle and a ring handle that hangs and swings
  if (o.pacifier) {
    const pc = typeof o.pacifier === 'string' ? o.pacifier : '#7ac0e0';
    const pg = new THREE.Group(); pg.position.set(0, -0.049, 0.103); g.add(pg);
    const shield = mesh(new THREE.SphereGeometry(0.02, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(pc, 0.3, 0, { physical: true, clearcoat: 0.8, transparent: true, opacity: 0.92 })); shield.rotation.x = Math.PI / 2; shield.scale.set(1.3, 1, 0.3); pg.add(shield);
    const btn = mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.006, 12), mat('#f4f4f4', 0.35)); btn.rotation.x = Math.PI / 2; btn.position.z = 0.007; pg.add(btn);
    const ring = mesh(new THREE.TorusGeometry(0.011, 0.0022, 6, 18), mat(pc, 0.3, 0, { physical: true, clearcoat: 0.8 })); ring.position.set(0, -0.01, 0.011); pg.add(ring);
  }
  // eye colour varies from person to person: deep and warm browns on darker skin; on lighter skin also hazel, green, blue or grey
  const eyeCol = o.eyes || (() => { const lum = new THREE.Color(o.skin || '#c58c66').getHSL({}).l, k = (((o.hair || '').charCodeAt(2) || 7) * 7 + ((o.skin || '').charCodeAt(4) || 3) * 13 + Math.round((o.height || 1.7) * 100)) % 10;
    if (lum < 0.5) return ['#2a1a10', '#3a2416', '#4a2e18', '#2e1e14'][k % 4];
    return ['#4a3420', '#5a3c22', '#6a5a2a', '#4a6a3a', '#3a5a8a', '#5a7a9a', '#6a7078', '#4a3420', '#7a5a30', '#3a4a6a'][k]; })();
  const lids = [], globes = [], brows = [];
  for (const sx of [-1, 1]) {
    const eye = new THREE.Group(); eye.position.set(sx * 0.031, 0.017, 0.072); g.add(eye);
    const globe = new THREE.Group(); eye.add(globe); globes.push(globe);
    const ball = sphere(0.0135, mat('#f3efe9', 0.15, 0, { physical: true, clearcoat: 1 }), 16, 12); globe.add(ball);
    const iris = mesh(new THREE.CircleGeometry(0.0068, 24), new THREE.MeshStandardMaterial({ map: TX.iris(eyeCol), roughness: 0.3 })); iris.position.z = 0.0132; globe.add(iris);
    // pupils: wide open in the dark of a night call, smaller in daylight, and narrowed a little when frightened
    const pupil = mesh(new THREE.CircleGeometry(1, 16), new THREE.MeshBasicMaterial({ color: '#050404' }), false); const pr = o.day ? 0.0021 : 0.0031; pupil.scale.set(pr, pr, 1); pupil.position.z = 0.01325; globe.add(pupil); globe.userData.pupil = pupil; pupil.userData.r = pr;
    // clear cornea bulging over the iris catches the light like a real wet eye
    const cornea = mesh(new THREE.SphereGeometry(0.0078, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.4), new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.12, roughness: 0, clearcoat: 1, clearcoatRoughness: 0 }), false);
    cornea.rotation.x = Math.PI / 2; cornea.position.z = 0.0105; globe.add(cornea);
    // pink wet line in the inner corner
    const car = sphere(0.0022, mat('#d8888a', 0.2, 0, { physical: true, clearcoat: 1 }), 8, 6); car.position.set(-sx * 0.011, -0.001, 0.008); eye.add(car);
    const glint = mesh(new THREE.CircleGeometry(0.0012, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' })); glint.position.set(0.002, 0.002, 0.0136); globe.add(glint);
    // eyelids: an upper shell that closes over the ball
    const lid = mesh(new THREE.SphereGeometry(0.0145, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), skinM); lid.rotation.x = 0.25; eye.add(lid); lids.push(lid);
    const lower = mesh(new THREE.SphereGeometry(0.0143, 16, 8, 0, Math.PI * 2, Math.PI * 0.68, Math.PI * 0.2), skinM); eye.add(lower);
    // eyelashes: a curled fringe along the edge of the upper lid (moving with every blink) and a sparse lower row
    if (DETAIL.v >= 0.75) {
      const lashM = new THREE.MeshStandardMaterial({ color: lipstick ? new THREE.Color('#0c0a0a') : new THREE.Color(o.hair || '#2b1d14').multiplyScalar(0.45), roughness: 0.6 });
      const up = [], lo = [], tmpO = new THREE.Object3D(), lenU = o.female ? 0.0042 : 0.003;
      for (const [arr, theta, rr0, n, len, tilt] of [[up, Math.PI * 0.42, 0.0146, 18, lenU, -0.9], [lo, Math.PI * 0.68, 0.0144, 9, lenU * 0.5, 0.9]]) {
        for (let k = 0; k < n; k++) {
          const ph = Math.PI * (0.2 + 0.6 * k / (n - 1)), st = Math.sin(theta);
          const pos = new THREE.Vector3(-rr0 * Math.cos(ph) * st, rr0 * Math.cos(theta), rr0 * Math.sin(ph) * st);
          const out = pos.clone().normalize(); const dir = out.clone().add(new THREE.Vector3(0, -tilt * 0.6, 0)).normalize();
          tmpO.position.copy(pos).addScaledVector(dir, len * 0.5); tmpO.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); tmpO.updateMatrix();
          const cg = new THREE.CapsuleGeometry(0.00028, len * (0.75 + 0.5 * Math.sin(k * 2.1) ** 2), 1, 3); cg.applyMatrix4(tmpO.matrix); arr.push(cg);
        }
      }
      lid.add(new THREE.Mesh(mergeGeometries(up), lashM)); eye.add(new THREE.Mesh(mergeGeometries(lo), lashM));
    }
    // the fold of skin above the upper lid, and a soft bag under the eye that deepens with age
    const crease = mesh(new THREE.TorusGeometry(0.0158, 0.0011, 5, 18, Math.PI * 0.78), skinM); crease.rotation.z = Math.PI * 0.11; crease.position.set(0, 0.0012, 0.0075); crease.scale.set(1.05, 0.8, 1); eye.add(crease);
    const ageN = o.age ?? (o.outfit === 'turnout' || o.outfit === 'instructor' ? 2 : 1);
    if (ageN >= 1 && o.height >= 1.4) { const bag = mesh(new THREE.TorusGeometry(0.0152, 0.0009 + ageN * 0.0003, 5, 16, Math.PI * 0.62), skinM); bag.rotation.z = Math.PI * 1.19; bag.position.set(0, -0.0012, 0.0082); bag.scale.set(1.05, 0.7, 1); eye.add(bag); }
    // brows
    const browShape = new THREE.Shape(); browShape.moveTo(-0.019, -0.002); browShape.quadraticCurveTo(0, 0.005, 0.019, 0.001); browShape.lineTo(0.017, 0.005); browShape.quadraticCurveTo(0, 0.009, -0.018, 0.003);
    const brow = mesh(new THREE.ExtrudeGeometry(browShape, { depth: 0.0015, bevelEnabled: false }), mat(o.hair || '#2b1d14', 0.9, 0, { transparent: true, opacity: 0.55 }));
    brow.position.set(sx * 0.032, 0.036, 0.097); brow.scale.x = sx; brow.rotation.y = sx * 0.25; g.add(brow); brow.userData.sx = sx; brows.push(brow);
    // individual brow hairs angled outward
    const bh = new THREE.MeshStandardMaterial({ color: o.hair || '#2b1d14', roughness: 0.8 });
    const parts = [], tmp = new THREE.Object3D();
    // brows differ: finer and more arched on women, bushier with longer hairs on older men
    const oldM = !o.female && (o.balding || (o.age ?? 1) >= 3 || (o.gray ?? 0) >= 0.4), nB = o.female ? 12 : oldM ? 20 : 14, arch = o.female ? 0.0085 : 0.005, bLen = o.female ? 0.0045 : oldM ? 0.0085 : 0.006;
    for (let k2 = 0; k2 < nB; k2++) {
      const t = k2 / (nB - 1), hx = sx * (0.016 + t * 0.034), hy = 0.035 + Math.sin(t * Math.PI) * arch + (oldM ? (Math.sin(k2 * 7.3) * 0.0015) : 0);
      tmp.position.set(hx, hy, 0.098 - Math.abs(t - 0.4) * 0.006); tmp.rotation.set(0.3, sx * 0.25, -sx * (1.1 + t * 0.4)); tmp.updateMatrix();
      const hg = new THREE.CapsuleGeometry(o.female ? 0.00055 : 0.0007, bLen, 2, 3); hg.applyMatrix4(tmp.matrix); parts.push(hg);
    }
    const bhmG = mergeGeometries(parts).translate(-sx * 0.033, -0.036, -0.097);
    const bhm = new THREE.Mesh(bhmG, bh); bhm.position.set(sx * 0.033, 0.036, 0.097); bhm.userData.sx = sx; g.add(bhm); brows.push(bhm);
    // ears
    // ear: a flat outline (wide at the top, narrowing to a soft lobe) with a rolled rim, a hollow bowl and the tragus flap
    const earM = skinM.clone(); earM.side = THREE.DoubleSide;
    const es = new THREE.Shape(); es.moveTo(0, -0.022); es.bezierCurveTo(0.01, -0.024, 0.013, -0.012, 0.012, -0.002); es.bezierCurveTo(0.016, 0.012, 0.012, 0.026, 0.0, 0.027); es.bezierCurveTo(-0.01, 0.027, -0.012, 0.014, -0.008, 0.006); es.bezierCurveTo(-0.006, -0.004, -0.008, -0.016, 0, -0.022);
    const earG = new THREE.ExtrudeGeometry(es, { depth: 0.004, bevelEnabled: true, bevelSize: 0.0025, bevelThickness: 0.0025, bevelSegments: 3, curveSegments: 16 });
    { const ep = earG.attributes.position; for (let k = 0; k < ep.count; k++) { const ex = ep.getX(k), ey = ep.getY(k); ep.setZ(k, ep.getZ(k) + (ex * ex + ey * ey) * 9); } earG.computeVertexNormals(); }
    const ear = mesh(earG, earM); ear.position.set(sx * 0.084, 0.004, -0.008); ear.rotation.set(0, sx * (Math.PI / 2 - 0.35), 0); ear.scale.x = sx; g.add(ear);
    const bowl = sphere(0.0062, mat(new THREE.Color(o.skin || '#c58c66').multiplyScalar(0.62).getStyle(), 0.7), 10, 8); bowl.scale.set(0.45, 1.25, 1); bowl.position.set(sx * 0.0875, 0.0, -0.004); g.add(bowl);
    const tragus = sphere(0.0035, skinM, 8, 6); tragus.position.set(sx * 0.087, -0.001, 0.003); g.add(tragus);

  }
  // sweat on working firefighters: small glossy beads across the forehead and down the temples
  if ((o.outfit === 'turnout' || o.sweat) && DETAIL.v >= 1) {
    const bead = [], seed0 = (o.skin || '').charCodeAt(1) || 7;
    for (let k = 0; k < 16; k++) {
      const r1 = Math.sin((k + 1) * 12.9898 + seed0) * 43758.5453, r2 = Math.sin((k + 1) * 78.233 + seed0) * 12345.678;
      const u = r1 - Math.floor(r1), v = r2 - Math.floor(r2);
      const temple = k >= 11, sx2 = k % 2 ? 1 : -1;
      const d = temple ? new THREE.Vector3(sx2 * (0.72 + u * 0.12), 0.05 + v * 0.3, 0.6) : new THREE.Vector3((u - 0.5) * 1.1, 0.42 + v * 0.22, 0.88);
      d.normalize().multiplyScalar(0.0955);
      const bg = new THREE.SphereGeometry(0.0011 + v * 0.0011, 6, 5); bg.scale(1, 1.35, 0.6);
      const mm = new THREE.Matrix4().lookAt(new THREE.Vector3(), d, new THREE.Vector3(0, 1, 0)); mm.setPosition(d); bg.applyMatrix4(mm); bead.push(bg);
    }
    const bm = new THREE.Mesh(mergeGeometries(bead), mat('#ffffff', 0.05, 0, { physical: true, clearcoat: 1, opacity: 0.5, transparent: true, depthWrite: false })); g.add(bm);
  }
  // the mouth opening: a dark inside that shows between the lips when they part, with the upper front teeth under the top lip
  const bendZ = (gg, k) => { const pp = gg.attributes.position; for (let q = 0; q < pp.count; q++) { const xx = pp.getX(q); pp.setZ(q, pp.getZ(q) - xx * xx * k); } gg.computeVertexNormals(); return gg; };
  const gapG = bendZ(new THREE.CircleGeometry(1, 24).scale(0.0165, 1, 1), 18);
  const gap = mesh(gapG, mat('#2a0e0e', 0.9), false); gap.position.set(0, -0.049, 0.0962); gap.scale.y = 0.0005; g.add(gap);
  const teeth = mesh(bendZ(new THREE.PlaneGeometry(0.022, 0.0024, 12, 1), 18), mat('#ece6d6', 0.35, 0, { physical: true, clearcoat: 0.6 }), false); teeth.position.set(0, -0.0035, -0.0004); up.add(teeth);
  g.userData.lids = lids; g.userData.globes = globes; g.userData.brows = brows; g.userData.mouth = { up, lo, gap, upY: up.position.y, loY: lo.position.y }; g.userData.tears = tears;
  brows.forEach(b => { b.userData.y0 = b.position.y; });
  if ((o.outfit !== 'turnout' || o.helmetOff) && !o.dummy) { const hr = makeHair(o); g.add(hr); g.userData.hair = hr; }
  // reading glasses: thin wire frames, two lenses, a bridge and arms back to the ears
  // small gold or silver stud earrings on some women
  if (o.female && !o.dummy && o.outfit !== 'turnout' && (o.earrings ?? ((o.hair || '').length + (o.skin || '').charCodeAt(2)) % 3 !== 0)) {
    const em = mat(((o.skin || '').charCodeAt(3) % 2) ? '#e0c060' : '#d8dce0', 0.15, 1);
    for (const sx of [-1, 1]) { const st = sphere(0.0032, em, 8, 6); st.position.set(sx * 0.0905, -0.012, -0.002); g.add(st); }
  }
  // some adults wear glasses: thin metal or thicker dark frames; on sunny calls a few wear sunglasses instead
  const gh = ((o.hair || '').charCodeAt(4) + (o.skin || '').charCodeAt(6) + (o.shirt || '').charCodeAt(2) + (o.height * 100 | 0)) % 7;
  const casualAdult = (o.outfit === 'casual' || o.outfit === 'instructor') && o.height >= 1.4 && !o.vest;
  const glassesKind = o.dummy ? null : o.glasses ? 'clear' : (casualAdult && o.glasses !== false) ? (o.day && gh === 1 ? 'sun' : gh === 0 || gh === 4 ? 'clear' : null) : null;
  if (glassesKind) {
    const thick = !o.glasses && gh === 4;
    const wire = mat(o.glasses && o.glasses !== true ? o.glasses : glassesKind === 'sun' ? '#141414' : thick ? '#2a1e18' : '#8a7a5a', thick || glassesKind === 'sun' ? 0.45 : 0.3, thick || glassesKind === 'sun' ? 0 : 0.8);
    const lensM = glassesKind === 'sun' ? new THREE.MeshPhysicalMaterial({ color: '#101418', transparent: true, opacity: 0.88, roughness: 0.05, metalness: 0.4, clearcoat: 1 }) : new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.12, roughness: 0.02, clearcoat: 1 });
    const rimT = thick || glassesKind === 'sun' ? 0.0026 : 0.0012;
    for (const sx of [-1, 1]) {
      const rim = mesh(new THREE.TorusGeometry(0.0155, rimT, 5, 22), wire); rim.scale.set(1.15, 0.85, 1); rim.position.set(sx * 0.031, 0.016, 0.098); g.add(rim);
      const lens = mesh(new THREE.CircleGeometry(0.0152, 18), lensM, false); lens.scale.set(1.15, 0.85, 1); lens.position.set(sx * 0.031, 0.016, 0.0985); g.add(lens);
      // a soft highlight sweeps across each lens, a thin diagonal glint like light off real glass, plus nose pads on the inside of the frame
      const glint = mesh(new THREE.PlaneGeometry(0.004, 0.022), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: glassesKind === 'sun' ? 0.35 : 0.22, depthWrite: false }), false); glint.rotation.z = -0.6; glint.position.set(sx * 0.031 - 0.004, 0.019, 0.0992); g.add(glint);
      const glint2 = mesh(new THREE.PlaneGeometry(0.0018, 0.012), glint.material, false); glint2.rotation.z = -0.6; glint2.position.set(sx * 0.031 + 0.002, 0.021, 0.0992); g.add(glint2);
      const padN = mesh(new THREE.SphereGeometry(0.0028, 6, 4), new THREE.MeshPhysicalMaterial({ color: '#e8e8e8', transparent: true, opacity: 0.6, roughness: 0.1 })); padN.scale.set(0.5, 1, 0.8); padN.position.set(sx * 0.0115, 0.008, 0.094); g.add(padN);
      const arm = mesh(new THREE.CylinderGeometry(rimT * 0.75, rimT * 0.75, 0.1, 4), wire); arm.rotation.x = Math.PI / 2; arm.position.set(sx * 0.0505, 0.018, 0.05); arm.rotation.z = sx * 0.06; g.add(arm);
    }
    const br = mesh(new THREE.TorusGeometry(0.008, 0.001, 4, 10, Math.PI), wire); br.position.set(0, 0.018, 0.1); g.add(br);
  }
  // a teenager with wireless earbuds still in: a glossy white bud in each ear with a short stem pointing down
  if (o.earbuds) {
    const bm = mat('#f4f4f2', 0.18, 0, { physical: true, clearcoat: 1 });
    for (const sx of [-1, 1]) {
      const bud = mesh(new THREE.SphereGeometry(0.0062, 12, 10), bm); bud.scale.set(0.8, 1, 1); bud.position.set(sx * 0.087, 0.001, 0.0); g.add(bud);
      const stem = capsule(0.0021, 0.013, bm, 6); stem.position.set(sx * 0.0885, -0.009, 0.003); stem.rotation.z = sx * 0.12; stem.rotation.x = -0.15; g.add(stem);
    }
  }
  // older women with reading glasses keep them on a beaded chain that loops from both arms of the frame round the back of the neck
  if (glassesKind && glassesKind !== 'sun' && o.female && (o.age || 0) >= 3) {
    const pts = []; for (let k = 0; k <= 24; k++) { const u = k / 24, an = (u - 0.5) * Math.PI; pts.push(new THREE.Vector3(Math.sin(an) * 0.093, 0.005 - Math.sin(u * Math.PI) * 0.17, Math.cos(an) * -0.065 + 0.004)); }
    const cc = new THREE.CatmullRomCurve3(pts);
    const chainM = mat('#c8a860', 0.3, 0.8); g.add(mesh(new THREE.TubeGeometry(cc, 48, 0.0009, 4), chainM));
    const beadM = mat('#8ab0c8', 0.2, 0, { physical: true, clearcoat: 1 });
    for (let k = 1; k < 16; k++) { const bd = sphere(0.0024, k % 3 ? chainM : beadM, 6, 4); bd.position.copy(cc.getPoint(k / 16)); g.add(bd); }
  }
  // whoever carries the clipboard keeps a yellow pencil tucked behind the left ear: painted body, metal ferrule, pink eraser, sharpened point
  if (o.board && !o.police && o.outfit !== 'turnout') {
    const pc = new THREE.Group(); pc.position.set(-0.092, 0.03, -0.012); pc.rotation.set(0.25, -0.15, -(Math.PI / 2 - 0.35)); g.add(pc);
    const body = mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.12, 6), mat('#e8b820', 0.5)); pc.add(body);
    const fer = mesh(new THREE.CylinderGeometry(0.0037, 0.0037, 0.008, 8), mat('#c8c8b8', 0.3, 0.9)); fer.position.y = 0.064; pc.add(fer);
    const er = mesh(new THREE.CylinderGeometry(0.0034, 0.0034, 0.008, 8), mat('#e89090', 0.8)); er.position.y = 0.072; pc.add(er);
    const tip = mesh(new THREE.ConeGeometry(0.0035, 0.014, 6), mat('#d8b890', 0.8)); tip.rotation.x = Math.PI; tip.position.y = -0.067; pc.add(tip);
    const lead = mesh(new THREE.ConeGeometry(0.0012, 0.005, 5), mat('#2a2a2a', 0.5)); lead.rotation.x = Math.PI; lead.position.y = -0.0755; pc.add(lead);
  }
  // sunglasses pushed up on top of the head, resting in the hair above the forehead with the arms tucked back
  if (o.shadesUp) {
    const sg = new THREE.Group(); sg.position.set(0, 0.095, 0.055); sg.rotation.x = -1.05; g.add(sg);
    const fr = mat('#2a1a12', 0.3, 0.2), ln = new THREE.MeshPhysicalMaterial({ color: '#1a1a1e', roughness: 0.05, metalness: 0.3, clearcoat: 1, transparent: true, opacity: 0.9 });
    for (const sx of [-1, 1]) { const l = mesh(new THREE.CircleGeometry(0.019, 18), ln, false); l.scale.set(1.2, 0.85, 1); l.position.x = sx * 0.032; sg.add(l); const r = mesh(new THREE.TorusGeometry(0.019, 0.0025, 4, 20), fr); r.scale.set(1.2, 0.85, 1); r.position.x = sx * 0.032; sg.add(r);
      const arm = mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.1, 4), fr); arm.rotation.x = Math.PI / 2; arm.position.set(sx * 0.056, 0, -0.05); arm.rotation.z = sx * 0.12; sg.add(arm); }
    const br = mesh(new THREE.TorusGeometry(0.008, 0.002, 4, 10, Math.PI), fr); br.position.y = 0.004; sg.add(br);
  }
  // medics on the radio wear a clear acoustic earpiece in the right ear, its coiled tube curling down behind the ear toward the collar
  if (o.vest) {
    const clearM = new THREE.MeshPhysicalMaterial({ color: '#d8e4ec', roughness: 0.1, transparent: true, opacity: 0.55, clearcoat: 1 });
    const bud = mesh(new THREE.SphereGeometry(0.0055, 10, 8), clearM); bud.position.set(0.088, 0.0, 0.002); g.add(bud);
    const pts = []; for (let k = 0; k <= 50; k++) { const u = k / 50, an = u * Math.PI * 14; pts.push(new THREE.Vector3(0.094 + Math.cos(an) * 0.005 * (u > 0.15 ? 1 : 0) - u * 0.01, -0.005 - u * 0.15, -0.01 - u * 0.04 + Math.sin(an) * 0.005 * (u > 0.15 ? 1 : 0))); }
    g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.0016, 4), clearM));
  }
  // fluffy faux-fur earmuffs on a cold night: two plush puffs over the ears joined by a thin band across the top of the head
  if (o.earmuffs) {
    const em = mat(typeof o.earmuffs === 'string' ? o.earmuffs : '#e8dcd0', 1, 0, { physical: true, sheen: 1, sheenRoughness: 0.9, sheenColor: new THREE.Color('#ffffff') });
    for (const sx of [-1, 1]) { const puff = mesh(new THREE.IcosahedronGeometry(0.03, 3), em); puff.scale.set(0.7, 1, 1); puff.position.set(sx * 0.1, 0.0, -0.005); g.add(puff); }
    const band = mesh(new THREE.TorusGeometry(0.105, 0.005, 6, 24, Math.PI), mat('#d8d0c8', 0.4, 0.3)); band.position.set(0, 0.002, -0.005); band.scale.set(1, 1.12, 1); g.add(band);
  }
  // a hearing aid tucked behind one ear
  if (o.hearingAid) { const ha = capsule(0.004, 0.012, mat('#d8b8a0', 0.4), 6); ha.position.set(0.09, 0.008, -0.016); ha.rotation.x = 0.4; g.add(ha); }
  else if (o.stubble) { const st2 = mesh(headGeometry(false), mat(o.hair, 1, 0, { transparent: true, opacity: 0.25 })); st2.scale.setScalar(1.005); g.add(st2); }
  // a rescue manikin has a smooth moulded face: no painted features, eyes, brows, lips or lashes, just the canvas-covered head shape
  if (o.dummy) { g.children.forEach((c, i) => { if (i > 0) c.visible = false; }); if (g.children[0]) g.children[0].material = mat(o.skin || '#9b7b4e', 0.85, 0, { physical: true, sheen: 0.4 }); }
  g.userData.glasses = glassesKind;
  return g;
}

function makeHair(o) {
  if (o.towel && !o._wet) o = { ...o, _wet: true, hair: new THREE.Color(o.hair || '#2a1a12').multiplyScalar(0.7).getStyle() };
  const g = new THREE.Group();
  const ht = TX.hair(o.hair || '#2b1d14');
  const hm = mat('#ffffff', 0.55, 0, { physical: true, map: ht.map, normalMap: ht.normalMap, sheen: 0.8, sheenColor: new THREE.Color('#ffffff'), color: new THREE.Color(o.hair || '#2b1d14').lerp(new THREE.Color('#ffffff'), 0.25) });
  const mstyle = o.female || o.balding ? null : o.hairStyle ?? (o.outfit === 'recruit' ? 'buzz' : null) ?? ['short', 'short', 'buzz', 'curly'][((o.hair || '').charCodeAt(2) + (o.skin || '').charCodeAt(3) + (o.height * 100 | 0)) % 4];
  // balding men keep a horseshoe of hair round the sides and back, with a bare crown
  const geo = o.balding ? new THREE.SphereGeometry(0.104, 40, 28, 0, Math.PI * 2, Math.PI * 0.28, Math.PI * 0.27) : new THREE.SphereGeometry(0.104, 40, 28, 0, Math.PI * 2, 0, o.female ? Math.PI * 0.72 : Math.PI * 0.52);
  const pos = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = v.clone().normalize();
    // volume on top, tucked in at the hairline, a little lift at the front
    let k = 1 + 0.06 * Math.max(0, n.y) + 0.02 * Math.sin(n.x * 22 + n.z * 9) * Math.max(0, n.y);
    if (mstyle === 'buzz') k = 0.975 + 0.01 * Math.max(0, n.y);
    else if (mstyle === 'curly') k += 0.035 * Math.max(0, n.y + 0.2) + 0.012 * Math.sin(n.x * 61) * Math.sin(n.y * 57) * Math.sin(n.z * 53);
    if (n.z > 0.5 && n.y < 0.45) k -= 0.05;
    v.set(v.x * 0.9 * k, v.y * 1.08 * k, v.z * 1.0 * k);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const cap = mesh(geo, hm); cap.position.set(0, 0.012, -0.006); cap.rotation.x = -0.22; g.add(cap);
  // hair locks: strand cards laid over the cap, flowing back and down, so the outline is soft, not a shell
  const lockM = new THREE.MeshStandardMaterial({ map: TX.hairCard(), color: new THREE.Color(o.hair || '#2b1d14').lerp(new THREE.Color('#ffffff'), 0.12), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.5 });
  const lockLen = o.female ? 0.09 : mstyle === 'buzz' ? 0.012 : mstyle === 'curly' ? 0.03 : 0.04, lockW = o.female ? 0.035 : mstyle === 'curly' ? 0.022 : 0.028;
  const lg = new THREE.PlaneGeometry(lockW, lockLen, 1, 3); lg.translate(0, -lockLen / 2, 0);
  { const lp = lg.attributes.position, curl = mstyle === 'curly' ? 2.2 : 0.25; for (let i = 0; i < lp.count; i++) { const yy = lp.getY(i); lp.setZ(i, -curl * (yy * yy) / lockLen); } lg.computeVertexNormals(); }
  const count = Math.round((o.female ? 220 : o.balding ? 60 : mstyle === 'buzz' ? 60 : mstyle === 'curly' ? 260 : 140) * Math.min(1, Math.max(0.45, DETAIL.v)));
  const grayAmt = o.gray ?? (o.balding ? 0.75 : (o.age ?? 0) >= 3 ? 0.5 : 0);
  const hairCol = new THREE.Color(o.hair || '#2b1d14').lerp(new THREE.Color('#ffffff'), 0.12), grayCol = new THREE.Color('#bdbab4'), lockCol = new THREE.Color();
  if (grayAmt > 0 || o.soot) lockM.color.set('#ffffff');
  const locks = new THREE.InstancedMesh(lg, lockM, count);
  const rr = TX.rng(((o.hair || '').length * 31) + (o.female ? 7 : 3));
  const m4 = new THREE.Matrix4(), n = new THREE.Vector3(), flow = new THREE.Vector3(), side = new THREE.Vector3(), p0 = new THREE.Vector3();
  const capQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.22, 0, 0));
  let k = 0;
  for (let tries = 0; tries < count * 6 && k < count; tries++) {
    n.set(rr() * 2 - 1, rr() * 2 - 1, rr() * 2 - 1); if (n.lengthSq() > 1 || n.lengthSq() < 0.01) continue; n.normalize();
    const minY = o.female ? -0.35 : 0.05;
    if (n.y < minY) continue;
    if (o.balding && (n.y > 0.5 || n.z > 0.2)) continue;   // bare crown, nothing at the front
    if (n.z > 0.45 && n.y < 0.5) continue;              // keep the forehead and face clear
    if (!o.female && n.z < -0.6 && n.y < 0.2) continue; // short at the nape
    p0.set(n.x * 0.104 * 0.9, n.y * 0.104 * 1.08, n.z * 0.104).applyQuaternion(capQ).add(new THREE.Vector3(0, 0.012 + 0.004, -0.006));
    flow.set(0, -1, 0).addScaledVector(new THREE.Vector3(0, 0, -1), 0.6).addScaledVector(n, -flow.dot(n)).normalize();
    if (n.y > 0.85) flow.set(rr() - 0.5, 0, -1).normalize();
    if (mstyle === 'curly') flow.set(rr() - 0.5, rr() - 0.5, rr() - 0.5).addScaledVector(n, -0.2).normalize().addScaledVector(n, -flow.dot(n)).normalize();
    side.crossVectors(flow, n).normalize();
    m4.makeBasis(side, flow.clone().negate(), n); m4.setPosition(p0);
    const sc = 0.8 + rr() * 0.5; m4.scale(new THREE.Vector3(sc, sc * (o.female && n.y < 0.3 ? 1.4 : 1), 1));
    // graying: older people's locks go silver, most at the temples and over the ears
    if (o.soot) { lockCol.copy(hairCol).lerp(rr() < 0.18 ? new THREE.Color('#9a958e') : new THREE.Color('#2a2622'), rr() < 0.18 ? 0.7 : 0.35); locks.setColorAt(k, lockCol); }
    else if (grayAmt > 0) { const tmpl = Math.max(0, Math.abs(n.x) - 0.3) * 1.4 + Math.max(0, 0.4 - n.y); lockCol.copy(hairCol).lerp(grayCol, Math.min(1, grayAmt * (0.35 + tmpl) + (rr() < grayAmt * 0.4 ? 0.5 : 0))); locks.setColorAt(k, lockCol); }
    locks.setMatrixAt(k++, m4);
  }
  // a few loose flyaway strands lifting off the crown, so the outline never looks moulded
  if (!o.balding) for (let f = 0; f < 6 && k < count; f++) {
    n.set(rr() - 0.5, 0.75 + rr() * 0.25, rr() * 0.6 - 0.5).normalize();
    p0.set(n.x * 0.104 * 0.92, n.y * 0.104 * 1.1, n.z * 0.104).applyQuaternion(capQ).add(new THREE.Vector3(0, 0.018, -0.006));
    flow.set(rr() - 0.5, 0.35, -1).normalize(); side.crossVectors(flow, n).normalize();
    m4.makeBasis(side, flow.clone().negate(), n.clone().lerp(flow, 0.3).normalize()); m4.setPosition(p0); m4.scale(new THREE.Vector3(0.35, 1.3, 1));
    if (grayAmt > 0 || o.soot) locks.setColorAt(k, hairCol);
    locks.setMatrixAt(k++, m4);
  }
  locks.count = k; locks.castShadow = true; g.add(locks); g.userData.locks = locks;
  const hstyle = !o.female ? null : o.hairStyle ?? (o.outfit === 'turnout' || o.outfit === 'recruit' ? 'bun' : ['tail', 'bun', 'loose'][((o.hair || '').charCodeAt(3) + (o.skin || '').charCodeAt(2) + (o.height * 100 | 0)) % 3]);
  g.userData.hstyle = hstyle;
  if (hstyle === 'bun') {
    // a low twisted bun at the back of the head, wrapped strands and a tie
    const bun = mesh(new THREE.TorusKnotGeometry(0.026, 0.014, 48, 8, 2, 3), hm); bun.scale.set(1, 1, 0.7); bun.position.set(0, -0.005, -0.112); bun.rotation.x = 0.4; g.add(bun);
    const core = sphere(0.03, hm, 12, 10); core.scale.set(1, 0.9, 0.75); core.position.set(0, -0.005, -0.108); g.add(core);
    const tieB = mesh(new THREE.TorusGeometry(0.03, 0.004, 6, 16), mat('#202020', 0.6)); tieB.position.set(0, -0.004, -0.096); tieB.rotation.x = 0.4; g.add(tieB);
    // off duty, a bun is held with a tortoiseshell claw clip: two curved jaws gripping across the bun, each with a row of teeth
    if (o.outfit !== 'turnout' && o.outfit !== 'recruit' && o.outfit !== 'instructor' && !o.curlers && o.height >= 1.4) {
      const shellM = new THREE.MeshPhysicalMaterial({ color: ['#6a3a1a', '#2a1a14', '#c8a070'][((o.skin || '').charCodeAt(3) || 0) % 3], roughness: 0.2, clearcoat: 1, transparent: true, opacity: 0.92 });
      const cg = new THREE.Group(); cg.position.set(0, -0.004, -0.128); cg.rotation.x = 0.4; g.add(cg);
      for (const sy of [-1, 1]) {
        const jaw = mesh(new THREE.TorusGeometry(0.034, 0.006, 6, 18, Math.PI * 0.9), shellM); jaw.scale.set(1, 0.55, 1); jaw.rotation.set(Math.PI / 2, 0, Math.PI * 1.05); jaw.position.y = sy * 0.013; cg.add(jaw);
        for (let k = 0; k < 5; k++) { const a2 = (k / 4 - 0.5) * 2.2 - Math.PI / 2; const t = capsule(0.0025, 0.012, shellM, 4); t.position.set(Math.cos(a2) * 0.03, sy * 0.006, Math.sin(a2) * 0.017); cg.add(t); }
      }
      const spring = mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.03, 8), mat('#a8a8a8', 0.3, 0.9)); spring.rotation.z = Math.PI / 2; spring.position.set(0, 0, -0.012); cg.add(spring);
    }
  } else if (hstyle === 'loose') {
    // loose hair falling to the shoulders: a soft curtain behind the neck and down both sides
    const fall = mesh(new THREE.SphereGeometry(0.108, 30, 16, Math.PI * 0.88, Math.PI * 1.24, Math.PI * 0.42, Math.PI * 0.42), hm);
    fall.material = hm.clone(); fall.material.side = THREE.DoubleSide;
    const fp = fall.geometry.attributes.position; for (let i = 0; i < fp.count; i++) { const y = fp.getY(i); if (y < 0) { const k = 1 + (-y) * 1.2; fp.setXYZ(i, fp.getX(i) * k, y * 1.9 - 0.01, fp.getZ(i) * k); } }
    fall.geometry.computeVertexNormals(); fall.position.set(0, 0.0, -0.01); g.add(fall); g.userData.fall = fall;
  } else if (hstyle === 'braids') {
    // two plaited braids starting behind the ears and hanging forward over the shoulders, woven in crossing lobes, each tied off with a small band and a soft tuft
    g.userData.braids = [];
    for (const sx of [-1, 1]) {
      const bg = new THREE.Group(); bg.position.set(sx * 0.07, -0.02, -0.06); g.add(bg); g.userData.braids.push(bg);
      const pts = [new THREE.Vector3(sx * 0.07, -0.02, -0.06), new THREE.Vector3(sx * 0.09, -0.1, -0.04), new THREE.Vector3(sx * 0.1, -0.2, 0.0), new THREE.Vector3(sx * 0.105, -0.3, 0.04)];
      const cv = new THREE.CatmullRomCurve3(pts), n = 11;
      for (let k = 0; k < n; k++) { const u = k / (n - 1), pnt = cv.getPoint(u), tg = cv.getTangent(u); const lobe = mesh(new THREE.SphereGeometry(0.019 - u * 0.006, 10, 8), hm); lobe.scale.set(1, 1.5, 0.85); lobe.position.copy(pnt); lobe.position.x += (k % 2 ? 0.006 : -0.006); lobe.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tg); lobe.rotateZ(k % 2 ? 0.5 : -0.5); lobe.position.sub(bg.position); bg.add(lobe); }
      const end = cv.getPoint(1);
      const band = mesh(new THREE.TorusGeometry(0.011, 0.0035, 5, 12), mat('#c83a5a', 0.6)); band.position.copy(end); band.rotation.x = Math.PI / 2 - 0.4; band.position.sub(bg.position); bg.add(band);
      const tuft = mesh(new THREE.ConeGeometry(0.014, 0.04, 10), hm); tuft.position.set(end.x, end.y - 0.022, end.z + 0.008); tuft.rotation.x = Math.PI - 0.4; tuft.position.sub(bg.position); bg.add(tuft);
    }
  }
  // night-time hair rollers pinned in rows over the top of the head
  if (o.curlers) {
    const cm = mat(o.curlers === true ? '#e8a0b8' : o.curlers, 0.5), tmpC = new THREE.Object3D(), parts2 = [];
    // a grid of rollers over the crown, each sitting on the hair surface with its axis running ear to ear
    for (const z of [0.05, 0.015, -0.02, -0.055, -0.085]) for (const x of [-0.042, 0, 0.042]) {
      const nx = x / (0.104 * 0.92), nz = z / 0.104, ny2 = 1 - nx * nx - nz * nz; if (ny2 < 0.05) continue;
      const nv = new THREE.Vector3(nx, Math.sqrt(ny2), nz).normalize();
      tmpC.position.set(nv.x * 0.118 * 0.92, nv.y * 0.118 * 1.06 + 0.012, nv.z * 0.118 - 0.006);
      tmpC.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), nv); tmpC.updateMatrix();
      const cg = new THREE.CylinderGeometry(0.0135, 0.0135, 0.04, 10); cg.rotateZ(Math.PI / 2); cg.applyMatrix4(tmpC.matrix); parts2.push(cg);
    }
    g.add(new THREE.Mesh(mergeGeometries(parts2), cm));
  }
  if (hstyle === 'tail') {
    const tail = mesh(lathe([[0, 0], [0.03, 0.02], [0.042, 0.08], [0.035, 0.14], [0.015, 0.19], [0, 0.2]], 16), hm);
    tail.rotation.x = Math.PI - 0.35; tail.position.set(0, 0.02, -0.095);
    // the ponytail hangs from a pivot at the tie so it can swing
    const piv = new THREE.Group(); piv.position.set(0, 0.02, -0.095); tail.position.set(0, 0, 0); piv.add(tail); g.add(piv); g.userData.tail = piv;
    const kidTie = o.height < 1.4;
    // grown-ups use a plain black elastic; girls get a bright fabric scrunchie with a little bow on top
    const tieCol = kidTie ? (o.hairTie || ['#e05a8a', '#5a9ad8', '#f0c040', '#8ad05a'][((o.shirt || '').charCodeAt(2) || 0) % 4]) : '#202020';
    const tie = mesh(new THREE.TorusGeometry(kidTie ? 0.022 : 0.02, kidTie ? 0.011 : 0.005, 8, 18), mat(tieCol, kidTie ? 0.85 : 0.6, 0, kidTie ? { physical: true, sheen: 0.6 } : {})); tie.position.set(0, 0.005, -0.1); tie.rotation.x = 0.5; g.add(tie);
    if (kidTie) {
      for (const sx of [-1, 1]) { const lp = mesh(new THREE.SphereGeometry(0.016, 10, 8), mat(tieCol, 0.85, 0, { physical: true, sheen: 0.6 })); lp.scale.set(1.3, 0.75, 0.4); lp.position.set(sx * 0.02, 0.03, -0.1); lp.rotation.z = sx * 0.3; g.add(lp); }
      const knot = mesh(new THREE.SphereGeometry(0.008, 8, 6), mat(tieCol, 0.8)); knot.position.set(0, 0.03, -0.1); g.add(knot);
    }
  }
  return g;
}

// Bend an NPC hand: c = [index, middle, ring, little] curl 0..1, th = thumb tuck 0..1.
function handPose(wr, c, th = 0.3) {
  if (wr && wr.userData.mhFingers) {
    wr.userData.mhFingers.forEach((g, i) => { const a = c[i] ?? 0; g.segs[0].quaternion.setFromAxisAngle(g.axis, a * 1.25); g.segs[1].quaternion.setFromAxisAngle(g.axis, a * 1.45); g.segs[2].quaternion.setFromAxisAngle(g.axis, a * 0.9); });
    const T = wr.userData.mhThumb; T.segs[0].quaternion.setFromAxisAngle(T.axis, 0.15 + th * 0.5); T.segs[1].quaternion.setFromAxisAngle(T.axis, th * 0.6); T.segs[2].quaternion.setFromAxisAngle(T.axis, th * 0.5);
    return;
  }
  const f = wr && wr.userData.fingers; if (!f) return;
  f.forEach((g, i) => { g.base.rotation.x = -c[i] * 1.4; g.mid.rotation.x = -c[i] * 1.5; });
  wr.userData.thumb.rotation.x = 0.4 + th * 0.6;
}

// Poses: 'stand', 'point', 'lie', 'drag', 'arms_folded', 'sit_slump', 'frantic', 'wave', 'kneel', 'pump'.
// pose() keeps people alive: breathing, weight shifting, glancing about, talking with their hands
// (person.talk > 0), turning to look at the player (person.look = yaw offset), and a lying victim's
// shallow breaths and coughs. person.move (0..1) swings a dragged victim's legs and head.
export function pose(person, name, t = 0) {
  poseBase(person, name, t);
  if (person.mh) poseMH(person, name, t);
}
function poseBase(person, name, t = 0) {
  // light-up trainers flash in bursts as the child shifts about, cycling through the colours
  if (person.soleGlow) { const ph = (t * 1.3) % 3; person.soleGlow.emissiveIntensity = ph < 1 ? (Math.sin(ph * Math.PI * 6) > 0 ? (person.night ? 1.6 : 0.7) : 0.05) : 0.05; person.soleGlow.emissive.setHSL((Math.floor(t * 1.3) * 0.27) % 1, 1, 0.55); }
  const p = person.parts;
  // the contact shadow follows the hips, spreads under someone lying down and goes away when they're carried
  if (p.contact) { const c = p.contact, lying = name === 'lie' || name === 'drag', sitting = name === 'sit_curb' || name === 'sit_slump' || name === 'kneel';
    c.visible = name !== 'held'; const r = c.userData.r * (lying ? 1.7 : sitting ? 1.3 : 1); c.scale.set(r, r, 1); c.position.x = p.hips.position.x; c.position.z = p.hips.position.z; c.material.opacity = 0.55; }
  const reset = g => g.rotation.set(0, 0, 0);
  [p.hips, p.spine, p.neck, p.head, p.L.sh, p.L.el, p.R.sh, p.R.el, p.LL.hp, p.LL.kn, p.RL.hp, p.RL.kn, p.L.wr, p.R.wr, p.LL.an, p.RL.an].forEach(reset);
  p.hips.position.set(0, 0.95, 0);
  p.spine.scale.set(1, 1, 1);
  const seed = person.seed ?? (person.seed = Math.random() * 100);
  const tt = t + seed;
  const br = Math.sin(tt * 1.6);                         // breathing
  const sway = Math.sin(tt * 0.31) * 0.5 + Math.sin(tt * 0.13) * 0.5; // slow weight shift
  const talk = Math.min(1, person.talk || 0);
  const lids = p.head.userData.lids;
  // blinking: each person keeps their own rhythm, sometimes a quick double blink; scared people blink more,
  // and the lids close smoothly rather than snapping shut
  if (lids) {
    let blink = 1;
    if (name !== 'lie' && name !== 'drag') {
      const per = (name === 'frantic' ? 2.2 : 3.4) + (seed % 1.7), ph = tt % per, dbl = Math.floor(tt / per) % 3 === 0;
      const one = x => x < 0 || x > 0.16 ? 0 : Math.sin(x / 0.16 * Math.PI);
      blink = Math.max(one(ph), dbl ? one(ph - 0.22) : 0);
    }
    // in bright daylight people squint a little; older people's upper lids sit a touch lower
    const base = 0.25 + (person.night === false ? 0.16 : 0) + (person.elder ? 0.1 : 0);
    lids.forEach(l => { l.rotation.x = base + blink * (1.25 - base); });
  }
  // the face: mouth opens and closes while talking, eyes dart and settle on the player, brows lift when scared
  const fd = p.head.userData.face && p.head.userData.face.userData;
  if (fd && fd.mouth) {
    const open = talk > 0 ? talk * Math.max(0, Math.sin(tt * 11) * 0.6 + Math.sin(tt * 7.3) * 0.4) : 0;
    const gasp = name === 'frantic' ? 0.5 + Math.sin(tt * 2.6) * 0.3 : name === 'lie' ? 0.25 : 0;
    const m = Math.max(open, gasp);
    fd.mouth.lo.position.y = fd.mouth.loY - m * 0.008; fd.mouth.up.position.y = fd.mouth.upY + m * 0.0015;
    if (fd.mouth.gap) { fd.mouth.gap.scale.y = 0.0005 + m * 0.0042; fd.mouth.gap.position.y = (fd.mouth.upY + fd.mouth.loY) / 2 - m * 0.0033; }
    const sacc = Math.floor(tt * 0.7), jx = Math.sin(sacc * 12.9898) * 0.25, jy = Math.sin(sacc * 78.233) * 0.12;
    const lk = person.look ?? null;
    const gx = lk !== null ? Math.max(-0.5, Math.min(0.5, lk * 0.5)) : jx, gy = lk !== null ? 0.03 : jy;
    (fd.globes || []).forEach(gl => { gl.rotation.y += (gx - gl.rotation.y) * 0.35; gl.rotation.x += (-gy - gl.rotation.x) * 0.35; });
    const lift = name === 'frantic' ? 0.005 : talk > 0 ? talk * Math.max(0, Math.sin(tt * 2.3)) * 0.002 : 0;
    // worry pulls the inner ends of the brows up and together (scared, waving for help, or comforting someone)
    const worry = name === 'sit_curb' ? 0.8 : name === 'distress' ? 0.9 : name === 'frantic' ? 1 : name === 'comfort' ? 0.75 : name === 'wave' ? 0.5 : (person.worry || 0);
    const bw = (fd._bw ?? 0) + (worry - (fd._bw ?? 0)) * 0.08; fd._bw = bw;
    (fd.brows || []).forEach(b => { b.position.y = b.userData.y0 + lift; b.rotation.z = -(b.userData.sx || 1) * bw * 0.22; });
    if (fd.tears) { const cry = bw > 0.6 && !person.noTears; fd.tears.forEach(tr => { tr.visible = cry; }); }
  }
  // hair: the ponytail swings with head turns and steps and lifts in the breeze; locks stir a little
  if (fd && fd.hair) {
    const hr = fd.hair.userData, st = person._hair || (person._hair = { a: 0, v: 0, yaw: 0 });
    const yaw = p.head.rotation.y + p.neck.rotation.y, dyaw = yaw - st.yaw; st.yaw = yaw;
    st.v += (-st.a * 40 - st.v * 4 - dyaw * 60) * 0.016; st.a += st.v * 0.016; st.a = Math.max(-0.6, Math.min(0.6, st.a));
    const breeze = Math.sin(tt * 1.3) * 0.04 + Math.sin(tt * 3.1) * 0.015;
    if (hr.tail) { hr.tail.rotation.z = st.a + breeze; hr.tail.rotation.x = (name === 'frantic' ? Math.sin(tt * 5.2) * 0.15 : 0) + Math.abs(breeze) * 0.5; }
    if (hr.locks) hr.locks.rotation.z = breeze * 0.05;
    // scarf ends lift and flutter a little in the breeze
    { const stl = person.group && person.group.userData.scarfTails; if (stl) stl.forEach((pv, i) => { pv.rotation.x = -Math.abs(breeze) * 1.4 - 0.04 - Math.sin(tt * 2.1 + i) * 0.03; pv.rotation.y = breeze * 2; }); }
    // loose hair and braids sway gently too: they lag behind head turns and stir in the breeze off the fire
    if (hr.fall) { hr.fall.rotation.z = st.a * 0.12 + breeze * 0.25; hr.fall.rotation.x = Math.abs(breeze) * 0.2; }
    if (hr.braids) hr.braids.forEach((b, i) => { b.rotation.z = st.a * 0.5 + breeze * (i ? 1.2 : 0.9); b.rotation.x = -Math.abs(st.a) * 0.3 + (name === 'frantic' ? Math.sin(tt * 5.2 + i) * 0.12 : 0); });
  }
  // the contact shadow stretches out under someone lying down
  { const cs = person.group && person.group.userData.contact; if (cs) { const flat = name === 'lie' || name === 'drag' || name === 'pushup'; cs.scale.set(flat ? 0.58 : 0.62, flat ? 1.9 : 0.48, 1); cs.position.z = flat ? 0.1 : 0; } }
  // the PASS alarm's green lights blink every couple of seconds while the firefighter is moving about
  if (p.spine.userData.passLed) p.spine.userData.passLed.emissiveIntensity = ((tt * 0.55) % 1) < 0.08 ? 5.5 : 0.15;
  // the air mask hanging at a firefighter's chest swings a little as they breathe and move
  if (p.spine.userData.mask) { const mk = p.spine.userData.mask; mk.rotation.z = 0.12 + Math.sin(tt * 1.1) * 0.05 + (p.spine.rotation.z || 0) * -1.2; mk.rotation.x = -0.25 + Math.sin(tt * 1.6) * 0.03; }
  const upright = name === 'stand' || name === 'point' || name === 'arms_folded' || name === 'frantic' || name === 'wave' || name === 'pump' || name === 'comfort' || name === 'tend' || name === 'distress' || name === 'pace' || name === 'hip_carry' || name === 'hold_back';
  if (upright) {
    // weight on one leg: hips slide and tilt, the other knee softens
    p.hips.position.x = sway * 0.025; p.hips.rotation.z = -sway * 0.035;
    p.LL.hp.rotation.z = sway * 0.035; p.RL.hp.rotation.z = sway * 0.035;
    const soft = Math.max(0, sway), soft2 = Math.max(0, -sway);
    p.LL.hp.rotation.x = -soft * 0.08; p.LL.kn.rotation.x = soft * 0.16; p.LL.an.rotation.x = -soft * 0.08;
    p.RL.hp.rotation.x = -soft2 * 0.08; p.RL.kn.rotation.x = soft2 * 0.16; p.RL.an.rotation.x = -soft2 * 0.08;
    p.hips.position.y = 0.95 - (soft + soft2) * 0.008;
    p.spine.rotation.z = sway * 0.04; p.spine.rotation.x = br * 0.012;
    p.spine.scale.set(1 + br * 0.008, 1, 1 + br * 0.012);
    // glance around, or look toward the player when they are near
    const glance = Math.sin(tt * 0.4) * 0.3 + (Math.sin(tt * 2.1) > 0.97 ? 0.15 : 0);
    const look = person.look ?? null;
    const yaw = look !== null ? Math.max(-1.1, Math.min(1.1, look)) : glance;
    p.neck.rotation.y = yaw * 0.4; p.head.rotation.y = yaw * 0.6;
    p.head.rotation.x = Math.sin(tt * 0.23) * 0.05 + talk * Math.sin(tt * 7) * 0.05;
    p.head.rotation.z = -sway * 0.03;
    // relaxed arms that move with breath
    p.L.sh.rotation.set(br * 0.01, 0, 0.1 + br * 0.01); p.R.sh.rotation.set(br * 0.01, 0, -0.1 - br * 0.01);
    p.L.el.rotation.x = -0.22; p.R.el.rotation.x = -0.22;
    p.L.wr.rotation.x = -0.1; p.R.wr.rotation.x = -0.1;
    // a bystander filming: phone raised in both hands at chest height, screen toward the face, small drift as they track the fire
    if (person.phone) person.phone.visible = (name === 'stand' && talk < 0.3) || name === 'pace' || (name === 'frantic' && person.onCall);
    if (person.cup) person.cup.visible = name === 'stand';
    if (person.phone && person.phone.visible) {
      const drift = Math.sin(tt * 0.5) * 0.06;
      p.R.sh.rotation.set(-0.95 + drift * 0.3, 0, -0.18); p.R.el.rotation.set(-1.25, 0, 0); p.R.wr.rotation.set(0.15, 0, 0);
      p.L.sh.rotation.set(-0.85, 0, 0.32); p.L.el.rotation.set(-1.35, 0, 0); p.L.wr.rotation.set(0.1, 0, 0.3);
      p.head.rotation.x = 0.18; p.neck.rotation.y *= 0.3; p.head.rotation.y *= 0.3; p.spine.rotation.y = drift;
      // now and then the phone comes up to eye height to film the fire, held out at arm's length with both hands, head lifted to watch over it; the thumb flicks while scrolling
      if (name === 'stand') { const c = (tt + seed * 8) % 16; if (c < 4.5) { const e = Math.min(1, Math.sin(c / 4.5 * Math.PI) * 2.2);
        p.R.sh.rotation.set(-0.95 * (1 - e) - 1.45 * e, 0, -0.18 + 0.05 * e); p.R.el.rotation.set(-1.25 * (1 - e) - 0.35 * e, 0, 0); p.R.wr.rotation.set(0.15 + 0.25 * e, 0, 0);
        p.L.sh.rotation.set(-0.85 * (1 - e) - 1.4 * e, 0, 0.32 - 0.12 * e); p.L.el.rotation.set(-1.35 * (1 - e) - 0.45 * e, 0, 0);
        p.head.rotation.x = 0.18 * (1 - e) - 0.08 * e; p.spine.rotation.x -= 0.04 * e; }
        else p.R.wr.rotation.z = Math.max(0, Math.sin(tt * 3.4)) * 0.08; }
    } else if (person.cold && name === 'stand' && talk < 0.3 && !person.cup) {
      // out in the night in pyjamas: arms wrapped round themselves, shoulders up, a fine shiver
      const shv = Math.sin(tt * 31) * 0.012 + Math.sin(tt * 23) * 0.008;
      p.L.sh.rotation.set(-0.55, 0.25, -0.45); p.L.el.rotation.set(-1.95, 0, 0); p.L.wr.rotation.set(0, 0, -0.3);
      p.R.sh.rotation.set(-0.5, -0.25, 0.45); p.R.el.rotation.set(-1.9, 0, 0); p.R.wr.rotation.set(0, 0, 0.3);
      p.spine.rotation.z += shv; p.spine.rotation.x += 0.06; p.head.rotation.x = 0.12 + shv * 0.5; p.head.rotation.z = shv;
      // every so often they rub their upper arms hard for warmth and stamp from foot to foot
      { const c = (tt + seed * 9) % 10; if (c < 2.8) { const e = Math.min(1, Math.sin(c / 2.8 * Math.PI) * 2), r = Math.sin(tt * 9) * 0.22 * e;
        p.L.el.rotation.x += r; p.R.el.rotation.x -= r; p.L.sh.rotation.x += r * 0.4; p.R.sh.rotation.x -= r * 0.4;
        const st = Math.sin(tt * 5.5); p.LL.hp.rotation.x = -Math.max(0, st) * 0.3 * e; p.LL.kn.rotation.x = Math.max(0, st) * 0.55 * e; p.RL.hp.rotation.x = -Math.max(0, -st) * 0.3 * e; p.RL.kn.rotation.x = Math.max(0, -st) * 0.55 * e; } }
    } else if (person.cup && name === 'stand') {
      // holding the coffee at the waist, lifting it for a sip now and then; the cup stays level
      const cyc = (tt % 11) / 11, s2 = cyc > 0.82 ? Math.sin((cyc - 0.82) / 0.18 * Math.PI) : 0;
      const shx = -0.3 - s2 * 0.55, elx = -1.35 - s2 * 0.85;
      p.L.sh.rotation.set(shx, 0, 0.12 + s2 * 0.15); p.L.el.rotation.set(elx, 0, 0); p.L.wr.rotation.set(0, 0, 0);
      person.cup.rotation.set(-(shx + elx), 0, 0);
      if (s2 > 0.5) p.head.rotation.x = -0.12 * s2;
    } else if (name === 'stand' && talk < 0.3 && person.group && !person.kid) {
      const v = Math.floor(seed * 7) % 4;
      if (v === 0 && person.casual) {
        // a bystander caught by the sight of it: now and then a hand comes up over the mouth for a couple of seconds, head drawn back a little
        const cyc = (tt + seed * 13) % 15, e = cyc < 2.6 ? Math.sin(Math.min(1, cyc / 2.6) * Math.PI) : 0;
        const shade = person.night === false && (seed * 31) % 1 > 0.45;
        if (shade) {
          // in daylight, others shade their eyes with a flat hand at the brow to see past the glare and smoke, leaning in a little
          const c2 = (tt + seed * 7) % 12, e2 = c2 < 4 ? Math.sin(Math.min(1, c2 / 4) * Math.PI) : 0, k = Math.min(1, e2 * 1.8);
          if (k > 0) { p.R.sh.rotation.set(-1.75 * k, 0, -0.5 * k); p.R.el.rotation.set(-1.55 * k, 0, 0); p.R.wr.rotation.set(0.55 * k, 0, -0.5 * k); p.head.rotation.x += 0.05 * k; p.spine.rotation.x += 0.03 * k; }
        } else if (e > 0) { const k = Math.min(1, e * 1.6); p.R.sh.rotation.set(-1.15 * k, 0, -0.32 * k); p.R.el.rotation.set(-2.15 * k, 0, 0); p.R.wr.rotation.set(0.25 * k, 0, 0.2 * k); p.head.rotation.x -= 0.08 * k; p.spine.rotation.x -= 0.03 * k; }
      } else if (v === 1) { // hands on hips
        for (const [S, sgn] of [[p.L, 1], [p.R, -1]]) { S.sh.rotation.set(0.15, 0, sgn * 0.55); S.el.rotation.set(-1.5, 0, 0); S.wr.rotation.set(-0.3, 0, sgn * 0.3); }
        p.spine.rotation.x -= 0.03;
        // hands on hips, watching it burn: now and then a long heavy sigh, chest filling and shoulders rising, then everything dropping as the breath goes out and the head sags
        { const sc = (tt + seed * 59) % 13; if (sc < 3.2) { const k = sc / 3.2, inb = k < 0.45 ? Math.sin(k / 0.45 * Math.PI / 2) : Math.cos((k - 0.45) / 0.55 * Math.PI / 2), sag = k > 0.45 ? Math.sin((k - 0.45) / 0.55 * Math.PI) : 0;
          p.spine.scale.set(1 + 0.025 * inb, 1, 1 + 0.045 * inb); p.L.sh.rotation.z += 0.06 * inb; p.R.sh.rotation.z -= 0.06 * inb; p.spine.rotation.x += -0.04 * inb + 0.05 * sag;
          p.head.rotation.x += -0.06 * inb + 0.16 * sag; p.hips.position.y += 0.006 * inb - 0.005 * sag; } }
      } else if (v === 2 && person.hoodie) { // hands tucked into the hoodie's front pocket, elbows in, shoulders a little hunched
        for (const [S, sgn] of [[p.L, 1], [p.R, -1]]) { S.sh.rotation.set(-0.28, 0, sgn * 0.12); S.el.rotation.set(-0.95, sgn * 0.55, 0); S.wr.rotation.set(0, 0, sgn * -0.4); }
        p.spine.rotation.x += 0.04; p.head.rotation.x += 0.03;
        // on a cold night, hands jammed in the pocket: now and then a quick spell of bouncing on the spot on the balls of the feet to keep warm
        if (person.night) { const bc2 = (tt + seed * 71) % 14; if (bc2 < 3.5) { const e = Math.min(1, Math.sin(bc2 / 3.5 * Math.PI) * 2), b = Math.abs(Math.sin(tt * 7.5)) * e;
          p.hips.position.y += b * 0.022; p.LL.kn.rotation.x += (1 - b) * 0.12 * e; p.RL.kn.rotation.x += (1 - b) * 0.12 * e; p.LL.an.rotation.x -= b * 0.25; p.RL.an.rotation.x -= b * 0.25;
          p.spine.rotation.x += 0.03 * e; p.L.sh.rotation.z += 0.05 * e; p.R.sh.rotation.z -= 0.05 * e; } }
      } else if (v === 2) { // hands clasped behind the back
        for (const [S, sgn] of [[p.L, 1], [p.R, -1]]) { S.sh.rotation.set(0.45, 0, sgn * 0.12); S.el.rotation.set(-0.7, sgn * -0.5, 0); }
        p.spine.rotation.x -= 0.04; p.head.rotation.x -= 0.03;
        // waiting it out with hands behind the back: now and then a slow rock up onto the toes and back down onto the heels, a few times over
        { const rc = (tt + seed * 47) % 15; if (rc < 4.5) { const e = Math.min(1, Math.sin(rc / 4.5 * Math.PI) * 2), r = Math.sin(rc / 4.5 * Math.PI * 6) * e, up = Math.max(0, r), back = Math.max(0, -r);
          p.hips.position.y += up * 0.03 - back * 0.004; p.LL.an.rotation.x -= up * 0.38 - back * 0.12; p.RL.an.rotation.x -= up * 0.38 - back * 0.12; p.spine.rotation.x += up * 0.03 - back * 0.03; } }
      } else if (v === 3) { // one hand on the belt, weight on that hip
        p.R.sh.rotation.set(0.1, 0, -0.42); p.R.el.rotation.set(-1.2, 0, 0); p.R.wr.rotation.set(-0.4, 0, 0);
        p.hips.position.x += 0.02; p.hips.rotation.z -= 0.03; p.spine.rotation.z += 0.03;
        // puzzling over it, the free hand comes up now and then to scratch the top of the head, fingers working back and forth, head tipping a little
        { const hc = (tt + seed * 61) % 21; if (hc < 2.4) { const e = Math.min(1, Math.sin(hc / 2.4 * Math.PI) * 1.8), sc = Math.sin(tt * 11) * e;
          p.L.sh.rotation.set(-2.35 * e, -0.2 * e, 0.55 * e + 0.08); p.L.el.rotation.set(-2.05 * e + sc * 0.08, 0, 0); p.L.wr.rotation.set(0.6 * e + sc * 0.15, 0, 0);
          p.head.rotation.z = (p.head.rotation.z || 0) - 0.1 * e; p.head.rotation.x += 0.05 * e; } }
      }
      // watching it go on and on, a worried bystander now and then reaches back to rub the back of the neck, head dropping a little as the fingers knead
      if (v === 1 || v === 2 || v === 3) { const nc = (tt + seed * 11) % 19; if (nc < 3.4) { const e = Math.min(1, Math.sin(nc / 3.4 * Math.PI) * 1.8), kn = Math.sin(tt * 7.5) * 0.12 * e;
        p.R.sh.rotation.set(-2.25 * e + 0.1 * (1 - e), 0.35 * e, -0.95 * e); p.R.el.rotation.set(-2.25 * e, 0, 0); p.R.wr.rotation.set(0.35 * e, kn, 0.2 * e);
        p.head.rotation.x += 0.16 * e; p.head.rotation.z = (p.head.rotation.z || 0) - 0.06 * e + kn * 0.15; p.spine.rotation.x += 0.03 * e;
        handPose(p.R.wr, [0.35 + kn, 0.4 + kn, 0.45 + kn, 0.5], 0.3); } }
    }
    if (name === 'point') {
      // pointing, then dropping the arm to check the radio now and then
      const cyc = (tt * 0.12) % 1;
      if (cyc < 0.6) { p.R.sh.rotation.set(-1.35 + Math.sin(tt * 1.3) * 0.05, 0, -0.25); p.R.el.rotation.x = -0.12; p.spine.rotation.y = -0.15; if (person.board) { p.L.sh.rotation.set(-0.55, 0, 0.18); p.L.el.rotation.x = -1.25; } }
      else { p.L.sh.rotation.set(-0.9, 0, 0.5); p.L.el.rotation.x = -1.7; p.head.rotation.x = 0.25; p.head.rotation.y = 0.35; }
      // while pointing, the head follows the arm and the forearm gives two short chops to say "that way" every few seconds
      if (cyc < 0.6) { p.head.rotation.y = -0.25; p.neck.rotation.y = -0.1; const ch = (tt + seed * 2) % 4; if (ch < 0.8) { const e = Math.abs(Math.sin(ch / 0.8 * Math.PI * 2)); p.R.el.rotation.x -= 0.35 * e; p.R.sh.rotation.x += 0.12 * e; p.R.wr.rotation.z = -0.3 * e; } }
    }
    if (name === 'arms_folded') { p.L.sh.rotation.set(-0.5, 0, 0.35 + br * 0.02); p.L.el.rotation.set(-1.9, 0, 0); p.R.sh.rotation.set(-0.5, 0, -0.35 - br * 0.02); p.R.el.rotation.set(-1.9, 0, 0); }
    // arms folded and waiting: every so often the left arm unfolds to check the watch, the head dips to read it and gives a small shake, then the arms fold again
    if (name === 'arms_folded' && talk < 0.1 && !person.holdHand) { const c = (tt + seed * 11) % 18; if (c < 2.6) { const e = Math.min(1, Math.sin(c / 2.6 * Math.PI) * 2);
      p.L.sh.rotation.set(-0.5 * (1 - e) - 0.85 * e, 0, (0.35 + br * 0.02) * (1 - e) + 0.4 * e); p.L.el.rotation.set(-1.9 * (1 - e) - 1.75 * e, 0, 0); p.L.wr.rotation.set(0, 0, -0.9 * e);
      p.head.rotation.x += 0.3 * e; p.head.rotation.y = 0.25 * e + Math.sin(tt * 7) * 0.05 * e; } }
    // the oldest people's hands carry a faint, fast tremor, and their head nods very slightly with it
    if (person.elder && name !== 'lie' && name !== 'drag') { const tr = Math.sin(tt * 11.3) * 0.022 + Math.sin(tt * 17.1) * 0.01; p.L.wr.rotation.z += tr; p.R.wr.rotation.z -= tr * 0.8; p.L.wr.rotation.x += tr * 0.5; p.head.rotation.x += tr * 0.12; }
    // anxious bystanders with folded arms tap one foot in bursts: the heel stays down and the toe lifts and drops quickly
    if (name === 'arms_folded' && person.casual && p.RL && p.RL.an) { const cyc = (tt + seed * 9) % 7, on = cyc < 2.2 ? 1 : 0; p.RL.an.rotation.x = on ? -Math.max(0, Math.sin(tt * 9)) * 0.28 : 0; }
    if (name === 'frantic') {
      // a scared parent: hands to the head, then pointing at the house, pacing on the spot
      const cyc = (tt * 0.35) % 1;
      if (cyc < 0.45) { p.L.sh.rotation.set(-2.5, 0, 0.5); p.L.el.rotation.x = -1.9; p.R.sh.rotation.set(-2.5, 0, -0.5); p.R.el.rotation.x = -1.9; p.head.rotation.x = 0.15 + Math.sin(tt * 3) * 0.08; }
      else { p.R.sh.rotation.set(-1.45 + Math.sin(tt * 6) * 0.12, 0, -0.2); p.R.el.rotation.x = -0.1; p.L.sh.rotation.set(-0.6, 0, 0.3); p.L.el.rotation.x = -1.2; }
      const step = Math.sin(tt * 2.6); p.LL.hp.rotation.x = Math.max(0, step) * -0.35; p.LL.kn.rotation.x = Math.max(0, step) * 0.6;
      p.RL.hp.rotation.x = Math.max(0, -step) * -0.35; p.RL.kn.rotation.x = Math.max(0, -step) * 0.6;
      p.spine.rotation.x = 0.08 + br * 0.03;
      // hands on head: the head jerks side to side scanning the windows; pointing: the whole body lunges a half step toward the house, as if about to run in
      if (cyc < 0.45) p.head.rotation.y = Math.sin(tt * 2.3) * 0.45 + Math.sin(tt * 5.1) * 0.08;
      else { const lu = Math.sin((cyc - 0.45) / 0.55 * Math.PI); p.spine.rotation.x += 0.16 * lu; p.hips.position.z = 0.08 * lu; p.LL.hp.rotation.x = -0.5 * lu; p.LL.kn.rotation.x = 0.45 * lu; p.head.rotation.x = -0.1 * lu; p.head.rotation.y = -0.1; }
      // the arms ease between the two poses over a short moment rather than snapping
      { const d = Math.min(Math.abs(cyc - 0.45), Math.abs(cyc - 0.0), Math.abs(cyc - 1.0)); if (d < 0.05) { const w = 1 - d / 0.05; p.L.sh.rotation.x = p.L.sh.rotation.x * (1 - w * 0.5) - 1.5 * w * 0.5; p.R.sh.rotation.x = p.R.sh.rotation.x * (1 - w * 0.5) - 1.9 * w * 0.5; p.L.el.rotation.x *= 1 - w * 0.3; p.R.el.rotation.x *= 1 - w * 0.3; } }
    }
    if (name === 'pump') {
      // working the pump panel: eyes on the gauges, a hand on a discharge handle easing it in and out,
      // the other hand up at the radio mic now and then
      const cyc = (tt * 0.16) % 1, ease = Math.sin(tt * 0.9) * 0.08;
      p.R.sh.rotation.set(-1.05 + ease, 0, -0.12); p.R.el.rotation.x = -0.55 - ease * 1.5; p.R.wr.rotation.x = -0.2;
      if (cyc < 0.3) { p.L.sh.rotation.set(-0.9, 0, 0.55); p.L.el.rotation.x = -1.9; p.head.rotation.y = 0.25; }
      else { p.L.sh.rotation.set(-0.3, 0, 0.15); p.L.el.rotation.x = -0.6; }
      p.head.rotation.x = -0.18 + Math.sin(tt * 0.4) * 0.08; p.neck.rotation.y = 0; p.spine.rotation.x += 0.05;
      // now and then the pump operator turns to look back over the shoulder at the line and the building, checking the stream, then back to the gauges
      if (cyc > 0.58 && cyc < 0.72) { const e = Math.sin((cyc - 0.58) / 0.14 * Math.PI); p.neck.rotation.y = -0.6 * e; p.head.rotation.y = -0.55 * e; p.spine.rotation.y -= 0.25 * e; p.head.rotation.x += 0.15 * e; }
    }
    if (name === 'comfort') {
      // at the stretcher: leaning in, one hand resting on their loved one, the other at the mouth, breathing shakily
      const sob = Math.max(0, Math.sin(tt * 5.5)) * (((tt * 0.25) % 1) < 0.35 ? 1 : 0);
      p.spine.rotation.x = 0.32 + sob * 0.04; p.hips.rotation.x = 0.05;
      // the resting hand gently strokes their arm or hair, a slow back-and-forth, with a pause every so often
      const strk = ((tt * 0.18) % 1) < 0.7 ? Math.sin(tt * 1.7) : 0;
      p.R.sh.rotation.set(-0.95 + strk * 0.07, strk * 0.06, -0.1); p.R.el.rotation.x = -0.35 - strk * 0.1; p.R.wr.rotation.x = 0.25 + Math.sin(tt * 0.7) * 0.08 + strk * 0.06;
      p.L.sh.rotation.set(-1.1, 0, 0.45); p.L.el.rotation.x = -2.1; p.L.wr.rotation.x = 0.2;
      p.head.rotation.x = 0.35 + sob * 0.05; p.head.rotation.y = 0; p.neck.rotation.y = 0;
      p.LL.kn.rotation.x += 0.12; p.RL.kn.rotation.x += 0.12; p.hips.position.y -= 0.03;
      // every so often the hand comes down from the mouth and they straighten and look up across at the medic, asking how bad it is, then sink back in
      { const c = (tt + seed * 5) % 13; if (c < 3) { const e = Math.min(1, Math.sin(c / 3 * Math.PI) * 1.8);
        p.spine.rotation.x -= 0.18 * e; p.head.rotation.x = (0.35 + sob * 0.05) * (1 - e) - 0.12 * e; p.head.rotation.y = 0.45 * e; p.neck.rotation.y = 0.15 * e;
        p.L.sh.rotation.set(-1.1 * (1 - e) - 0.35 * e, 0, 0.45 * (1 - e) + 0.15 * e); p.L.el.rotation.x = -2.1 * (1 - e) - 0.9 * e; p.L.wr.rotation.x = 0.2 * (1 - e) - 0.3 * e; } }
    }
    if (name === 'hold_back') {
      // keeping people back: both arms out in front, palms open and facing out, easing them back now and then
      const push = Math.max(0, Math.sin(tt * 0.9)) * 0.15;
      p.L.sh.rotation.set(-1.25 - push, 0, 0.25); p.L.el.rotation.set(-0.35, 0, 0); p.L.wr.rotation.set(-1.2, 0, 0);
      p.R.sh.rotation.set(-1.25 - push, 0, -0.25); p.R.el.rotation.set(-0.35, 0, 0); p.R.wr.rotation.set(-1.2, 0, 0);
      p.head.rotation.y = Math.sin(tt * 0.5) * 0.35; p.spine.rotation.x = 0.03 + push * 0.2;
      // now and then one arm sweeps out to the side to send people across the street, head turning to follow it, then comes back to the line
      { const c = (tt + seed * 6) % 9; if (c < 2.2) { const e = Math.sin(c / 2.2 * Math.PI), k = Math.min(1, e * 1.4);
        p.R.sh.rotation.set(-1.25 * (1 - k) - 1.35 * k, 0, -0.25 * (1 - k) - 0.9 * k); p.R.el.rotation.set(-0.35 * (1 - k) - 0.05 * k, 0, 0); p.R.wr.rotation.set(-1.2 * (1 - k), 0, 0);
        p.head.rotation.y = p.head.rotation.y * (1 - k) - 0.7 * k; p.spine.rotation.y = -0.2 * k; } }
    }
    if (name === 'hip_carry') {
      // a parent with a toddler on the hip: hip pushed out under the child, one arm hooked under its seat, the other across its back
      p.hips.position.x = 0.05; p.hips.rotation.z = -0.08; p.spine.rotation.z = 0.1; p.spine.rotation.x = -0.04;
      p.L.sh.rotation.set(-0.35, 0, 0.25); p.L.el.rotation.set(-1.7, 0, 0); p.L.wr.rotation.set(0, 0, -0.3);
      p.R.sh.rotation.set(-0.9, 0, -0.55); p.R.el.rotation.set(-1.6, 0, 0); p.R.wr.rotation.set(0, 0, 0.5);
      p.head.rotation.y = 0.35 + Math.sin(tt * 0.4) * 0.1; p.head.rotation.x = 0.06; p.neck.rotation.y = 0.1;
      // soothing the child: a slow side-to-side sway with a little bounce in the knees, the hand on its back patting in time, and now and then the cheek lowers to the child's head
      const sw = Math.sin(tt * 1.6), bo = Math.abs(Math.sin(tt * 1.6)) * 0.015;
      p.hips.rotation.y = sw * 0.08; p.spine.rotation.y = -sw * 0.04; p.hips.position.y -= bo; p.LL.kn.rotation.x += bo * 6; p.RL.kn.rotation.x += bo * 6;
      p.R.wr.rotation.x = Math.max(0, Math.sin(tt * 3.2)) * 0.35; p.R.el.rotation.x -= Math.max(0, Math.sin(tt * 3.2)) * 0.08;
      { const c = (tt + seed * 4) % 11; if (c < 2.5) { const e = Math.sin(c / 2.5 * Math.PI); p.head.rotation.y = 0.55 * e + p.head.rotation.y * (1 - e); p.head.rotation.x += 0.22 * e; p.head.rotation.z = 0.15 * e; } }
    }
    if (name === 'pace') {
      // pacing up and down on a phone call: a steady walking stride, free arm swinging, phone held to the ear
      const ph = (person.walkPh ?? tt * 5.2), sw = Math.sin(ph);
      p.LL.hp.rotation.x = -sw * 0.42; p.RL.hp.rotation.x = sw * 0.42;
      p.LL.kn.rotation.x = Math.max(0, sw) * 0.7 + 0.05; p.RL.kn.rotation.x = Math.max(0, -sw) * 0.7 + 0.05;
      p.LL.an.rotation.x = -Math.max(0, -sw) * 0.25; p.RL.an.rotation.x = -Math.max(0, sw) * 0.25;
      p.hips.position.y = 0.95 - Math.abs(Math.cos(ph)) * 0.02; p.hips.rotation.y = sw * 0.06; p.spine.rotation.y = -sw * 0.08;
      p.L.sh.rotation.set(sw * 0.35, 0, 0.1); p.L.el.rotation.set(-0.3, 0, 0);
      // stressed on the call, the free hand comes up and rakes back through the hair every so often, then drops to swing again
      { const c = (tt + seed * 4) % 10; if (c < 2.4) { const e = Math.sin(c / 2.4 * Math.PI), k = Math.min(1, e * 1.5); p.L.sh.rotation.set(sw * 0.35 * (1 - k) - 2.6 * k, 0, 0.1 + 0.5 * k); p.L.el.rotation.set(-0.3 - 1.9 * k, 0, 0); p.L.wr.rotation.set(0.4 * k, 0, -0.3 * k); p.head.rotation.x -= 0.12 * e; } }
      p.R.sh.rotation.set(-0.35, 0, -0.95); p.R.el.rotation.set(-2.35, 0, 0); p.R.wr.rotation.set(0, 0, 0.9);
      p.head.rotation.z = 0.12; p.head.rotation.x = 0.1;
    }
    if (name === 'distress') {
      // the owner watching their car burn: both hands clasped on top of the head, slow disbelieving head shakes
      const shk = Math.sin(tt * 1.7) * 0.25 * (((tt * 0.2) % 1) < 0.5 ? 1 : 0.3);
      p.L.sh.rotation.set(-2.5, 0, 0.55); p.L.el.rotation.set(-2.2, 0, 0); p.L.wr.rotation.set(0.3, 0, -0.4);
      p.R.sh.rotation.set(-2.5, 0, -0.55); p.R.el.rotation.set(-2.2, 0, 0); p.R.wr.rotation.set(0.3, 0, 0.4);
      p.head.rotation.y = shk; p.head.rotation.x = 0.05; p.neck.rotation.y = 0; p.spine.rotation.x -= 0.04;
      // every so often it is too much to watch: the hands drop, they turn half away for a moment, then look back
      { const c = (tt + seed * 3) % 13; if (c < 3.2) { const e = Math.sin(c / 3.2 * Math.PI);
        p.L.sh.rotation.set(-2.5 * (1 - e) - 0.1 * e, 0, 0.55 * (1 - e) + 0.08 * e); p.L.el.rotation.set(-2.2 * (1 - e) - 0.2 * e, 0, 0);
        p.R.sh.rotation.set(-2.5 * (1 - e) - 0.1 * e, 0, -0.55 * (1 - e) - 0.08 * e); p.R.el.rotation.set(-2.2 * (1 - e) - 0.2 * e, 0, 0);
        p.spine.rotation.y = 0.55 * e; p.head.rotation.y = shk * (1 - e) + 0.35 * e; p.head.rotation.x = 0.05 + 0.2 * e; } }
    }
    if (name === 'tend') {
      // a medic at the stretcher: bent over the patient, two fingers on the pulse, glancing at the watch now and then
      const lph = (tt * 0.18) % 1, lk = lph < 0.3 ? Math.min(1, Math.sin(lph / 0.3 * Math.PI) * 2.2) : 0, look = lk > 0.5;
      p.spine.rotation.x = 0.42; p.hips.rotation.x = 0.08; p.hips.position.y -= 0.04; p.LL.kn.rotation.x += 0.16; p.RL.kn.rotation.x += 0.16;
      p.R.sh.rotation.set(-0.9, 0, -0.05); p.R.el.rotation.x = -0.5; p.R.wr.rotation.set(0.3, 0, 0);
      p.L.sh.rotation.set(look ? -1.0 : -0.75, 0, look ? 0.35 : 0.15); p.L.el.rotation.x = look ? -1.9 : -0.7; p.L.wr.rotation.set(look ? 0.6 : 0.2, 0, 0);
      // the watch glance now eases up and down instead of snapping
      p.L.sh.rotation.set(-0.75 - 0.25 * lk, 0, 0.15 + 0.2 * lk); p.L.el.rotation.x = -0.7 - 1.2 * lk; p.L.wr.rotation.set(0.2 + 0.4 * lk, 0, 0);
      p.head.rotation.x = 0.3 + 0.15 * lk; p.head.rotation.y = 0.35 * lk + Math.sin(tt * 0.3) * 0.1 * (1 - lk); p.neck.rotation.y = 0;
      // between checks the medic leans closer to the patient's face to talk them through it, with small reassuring nods
      if (lph > 0.5 && lph < 0.8) { const e = Math.sin((lph - 0.5) / 0.3 * Math.PI); p.spine.rotation.x += 0.12 * e; p.head.rotation.x += 0.1 * e + Math.sin(tt * 4.2) * 0.04 * e; p.head.rotation.y -= 0.25 * e; }
    }
    if (name === 'wave') {
      // waving someone over: big arm sweeps
      p.R.sh.rotation.set(-2.6, 0, -0.3 - Math.sin(tt * 5) * 0.4); p.R.el.rotation.x = -0.4 - Math.sin(tt * 5) * 0.3;
      // the wrist flaps with each sweep, the body leans into it and rises onto the toes, and every few seconds the other hand cups the mouth to shout
      p.R.wr.rotation.set(0, 0, Math.sin(tt * 5 + 0.6) * 0.35); p.spine.rotation.z = -0.06 - Math.sin(tt * 5) * 0.025; p.spine.rotation.x -= 0.04;
      const toe = Math.max(0, Math.sin(tt * 2.5)) * 0.03; p.hips.position.y += toe; p.LL.an.rotation.x = -toe * 8; p.RL.an.rotation.x = -toe * 8;
      { const c = (tt + seed * 3) % 5; if (c < 1.6) { const e = Math.sin(c / 1.6 * Math.PI), k = Math.min(1, e * 1.5); p.L.sh.rotation.set(-1.5 * k, 0, 0.1 + 0.35 * k); p.L.el.rotation.set(-2.3 * k, 0, 0); p.L.wr.rotation.set(0, 0, -0.5 * k); p.head.rotation.x -= 0.15 * e; p.spine.rotation.x -= 0.05 * e; } }
    }
    // talking: forearms rise and the hands gesture in time with speech
    if (talk > 0 && name !== 'frantic' && name !== 'wave') {
      const g1 = Math.sin(tt * 3.7), g2 = Math.sin(tt * 2.9 + 1.3);
      if (name !== 'point' && name !== 'arms_folded') {
        p.L.sh.rotation.x += (-0.35 + g1 * 0.12) * talk; p.L.el.rotation.x += (-0.9 + g2 * 0.25) * talk; p.L.sh.rotation.z += 0.12 * talk;
      }
      if (name !== 'arms_folded') { p.R.sh.rotation.x += (-0.25 + g2 * 0.1) * talk; p.R.el.rotation.x += (-0.8 + g1 * 0.3) * talk; }
      else { p.L.el.rotation.x += g1 * 0.15 * talk; }
      p.spine.rotation.y += g1 * 0.04 * talk;
      // the head nods on the stressed words, and every few seconds both forearms open out, palms up, in a little shrug
      p.head.rotation.x += Math.max(0, Math.sin(tt * 5.3)) * 0.06 * talk; p.head.rotation.y += g2 * 0.07 * talk;
      { const c = (tt + seed * 3) % 7; if (c < 1.2 && name !== 'arms_folded' && name !== 'point') { const e = Math.sin(c / 1.2 * Math.PI) * talk;
        p.L.sh.rotation.z += 0.25 * e; p.R.sh.rotation.z -= 0.25 * e; p.L.el.rotation.x += 0.25 * e; p.R.el.rotation.x += 0.25 * e;
        p.L.wr.rotation.z -= 0.9 * e; p.R.wr.rotation.z += 0.9 * e; p.head.rotation.z = 0.12 * e; p.spine.rotation.x -= 0.03 * e; } }
    }
    // people in glasses now and then push them back up the nose with one fingertip, chin dipping as the hand comes up
    let pushG = 0;
    if (p.head.userData.glasses && p.head.userData.glasses !== 'sun' && name === 'stand' && talk < 0.3 && !(person.phone && person.phone.visible) && !person.cup && !person.cold) {
      const gc = (tt + seed * 17) % 23; if (gc < 1.3) { pushG = Math.min(1, Math.sin(gc / 1.3 * Math.PI) * 1.7);
        p.R.sh.rotation.set(-1.3 * pushG, 0.15 * pushG, -0.28 * pushG); p.R.el.rotation.set(-2.35 * pushG, 0, 0); p.R.wr.rotation.set(0.45 * pushG, 0, 0.25 * pushG);
        p.head.rotation.x += 0.07 * pushG; p.head.rotation.y *= 1 - pushG; } }
    // it's late: now and then a bystander out in the night lets out a big yawn behind one hand, head tipping back and shoulders lifting, then settles again
    let yawn = 0;
    if (person.casual && person.night && pushG === 0 && name === 'stand' && talk < 0.3 && !(person.phone && person.phone.visible) && !person.cup && !person.cold && !person.holdHand) {
      const yc = (tt + seed * 37) % 31; if (yc < 2.6) { yawn = Math.min(1, Math.sin(yc / 2.6 * Math.PI) * 1.6); const hb = Math.sin(Math.min(1, yc / 2.6) * Math.PI);
        p.L.sh.rotation.set(-1.15 * yawn, 0, 0.3 * yawn + 0.06); p.L.el.rotation.set(-2.2 * yawn, 0, 0); p.L.wr.rotation.set(0.3 * yawn, 0, -0.25 * yawn);
        p.head.rotation.x -= 0.22 * hb; p.spine.rotation.x -= 0.05 * hb; p.R.sh.rotation.z -= 0.08 * hb; p.spine.scale.set(1 + 0.02 * hb, 1, 1 + 0.035 * hb); } }
    // with loose hair falling forward, a woman now and then tucks a strand back behind her left ear with two fingers, head tipping slightly the other way
    let tuck = 0;
    if (p.head.userData.hstyle === 'loose' && !person.kid && pushG === 0 && yawn === 0 && (name === 'stand' || name === 'arms_folded') && talk < 0.3 && !(person.phone && person.phone.visible) && !person.cup && !person.cold && !person.holdHand) {
      const hc = (tt + seed * 19) % 17; if (hc < 1.6) { tuck = Math.min(1, Math.sin(hc / 1.6 * Math.PI) * 1.6); const sl = Math.min(1, hc / 1.6) * 0.25;
        p.L.sh.rotation.set(-1.25 * tuck, -0.1 * tuck, 0.5 * tuck + 0.1); p.L.el.rotation.set(-2.3 * tuck, 0, 0); p.L.wr.rotation.set(0.25 * tuck, 0, -0.35 * tuck - sl * tuck);
        p.head.rotation.z = (p.head.rotation.z || 0) - 0.09 * tuck; p.head.rotation.y *= 1 - tuck * 0.6; } }
    // on a daytime call, standing in the heat coming off the fire, a bystander now and then fans their face with a flat hand, quick flaps at the wrist, chin lifted
    let fan = 0;
    if (person.casual && person.night === false && pushG === 0 && yawn === 0 && name === 'stand' && talk < 0.3 && !(person.phone && person.phone.visible) && !person.cup && !person.holdHand) {
      const fc = (tt + seed * 73) % 18; if (fc < 3) { fan = Math.min(1, Math.sin(fc / 3 * Math.PI) * 2); const f = Math.sin(tt * 10.5) * fan;
        p.R.sh.rotation.set(-1.25 * fan, 0.1 * fan, -0.4 * fan); p.R.el.rotation.set(-1.95 * fan, 0, 0); p.R.wr.rotation.set(0.15 * fan, f * 0.25, f * 0.55);
        p.head.rotation.x -= 0.08 * fan; } }
    // a bystander hears another siren coming or a shout from behind and turns to look back over the shoulder down the street, body twisting with it, then turns back to the fire
    if (person.casual && !person.kid && pushG === 0 && yawn === 0 && tuck === 0 && name === 'stand' && talk < 0.3 && !(person.phone && person.phone.visible) && !person.holdHand) {
      const bc = (tt + seed * 41) % 27; if (bc < 2.8) { const e = Math.min(1, Math.sin(bc / 2.8 * Math.PI) * 1.7), dir = seed * 53 % 1 > 0.5 ? 1 : -1;
        p.spine.rotation.y += 0.32 * e * dir; p.neck.rotation.y = 0.3 * e * dir; p.head.rotation.y = p.head.rotation.y * (1 - e) + 0.65 * e * dir; p.hips.rotation.y = (p.hips.rotation.y || 0) + 0.1 * e * dir;
        p.head.rotation.x -= 0.04 * e; } }
    // hands: relaxed curl by default, a pointing finger, fists when arms are folded, open while talking
    const relax = [0.35, 0.42, 0.5, 0.56];
    handPose(p.L.wr, relax, 0.3); handPose(p.R.wr, relax, 0.3);
    if (pushG > 0.3) handPose(p.R.wr, [0.05, 0.85, 0.95, 0.95], 0.75);
    if (person._clasp > 0.3 && name === 'stand') { handPose(p.L.wr, [0.7, 0.72, 0.75, 0.78], 0.5); handPose(p.R.wr, [0.7, 0.72, 0.75, 0.78], 0.5); }
    if (tuck > 0.3) handPose(p.L.wr, [0.1, 0.12, 0.8, 0.85], 0.4);
    if (yawn > 0.3) handPose(p.L.wr, [0.15, 0.18, 0.22, 0.28], 0.25);
    if (fan > 0.3) handPose(p.R.wr, [0.03, 0.03, 0.05, 0.07], 0.08);
    if (name === 'point') { const pointing = ((tt * 0.12) % 1) < 0.6; if (pointing) handPose(p.R.wr, [0, 0.95, 1, 1], 0.9); else handPose(p.L.wr, [0.7, 0.75, 0.8, 0.85], 0.6); }
    if (name === 'arms_folded') { handPose(p.L.wr, [0.6, 0.65, 0.7, 0.75], 0.5); handPose(p.R.wr, [0.6, 0.65, 0.7, 0.75], 0.5); }
    // impatient or anxious with arms folded: now and then the fingers of the top hand drum on the sleeve, one after another from little finger to index
    if (name === 'arms_folded' && talk < 0.1 && !person.holdHand) { const dc = (tt + seed * 23) % 14; if (dc < 3.2) { const e = Math.min(1, Math.sin(dc / 3.2 * Math.PI) * 2);
      const c = [0, 1, 2, 3].map(i => 0.65 - 0.5 * e * Math.max(0, Math.sin(tt * 13 - (3 - i) * 0.85)));
      handPose(p.R.wr, c, 0.5); p.R.wr.rotation.x += Math.max(0, Math.sin(tt * 13)) * 0.06 * e; } }
    if (name === 'frantic') { const o = Math.abs(Math.sin(tt * 3)) * 0.3; handPose(p.L.wr, [0.1 + o, 0.12 + o, 0.15 + o, 0.2 + o], 0.1); if (((tt * 0.35) % 1) >= 0.45) handPose(p.R.wr, [0, 0.9, 1, 1], 0.8); else handPose(p.R.wr, [0.1 + o, 0.12 + o, 0.15 + o, 0.2 + o], 0.1); }
    if (name === 'wave') handPose(p.R.wr, [0.05, 0.05, 0.08, 0.1], 0.1);
    if (name === 'pump') handPose(p.R.wr, [0.85, 0.9, 0.9, 0.85], 0.6);
    if (name === 'tend') handPose(p.R.wr, [0.05, 0.08, 0.7, 0.8], 0.2);
    if (name === 'hold_back') { handPose(p.L.wr, [0.02, 0.02, 0.04, 0.05], 0.05); handPose(p.R.wr, [0.02, 0.02, 0.04, 0.05], 0.05); }
    if (name === 'comfort') { handPose(p.R.wr, [0.15, 0.18, 0.2, 0.25], 0.15); handPose(p.L.wr, [0.55, 0.6, 0.65, 0.7], 0.4); }
    if (talk > 0.1 && name !== 'arms_folded' && name !== 'frantic') { const g = (Math.sin(tt * 3.3) * 0.5 + 0.5) * 0.25; handPose(p.L.wr, [0.1 + g, 0.15 + g, 0.2 + g, 0.25 + g], 0.2); if (name !== 'point') handPose(p.R.wr, [0.12 + g, 0.15 + g, 0.2 + g, 0.25 + g], 0.2); }
    // a firefighter talking on the radio keys the lapel mic on their chest, chin tucked toward it
    if (talk > 0.1 && p.spine.userData.mask && (name === 'stand' || name === 'point')) {
      p.R.sh.rotation.set(-0.75, 0.2, 0.62); p.R.el.rotation.set(-2.15, 0, 0); p.R.wr.rotation.set(0.2, 0, 0.4);
      handPose(p.R.wr, [0.55, 0.7, 0.8, 0.85], 0.15);
      p.head.rotation.y = 0.32; p.head.rotation.x = 0.2; p.neck.rotation.y = 0.1;
    }
    // neighbours watching now and then point at the fire for a moment, as if saying "look, up there"
    if (person.casual && name === 'stand' && talk < 0.3 && !(person.phone && person.phone.visible) && !person.cup) {
      const pc = ((tt + seed * 3) % 16) / 16, pt = pc > 0.88 ? Math.sin((pc - 0.88) / 0.12 * Math.PI) : 0;
      if (pt > 0) {
        p.R.sh.rotation.set(-1.45 * pt + p.R.sh.rotation.x * (1 - pt), 0, -0.12 * pt + p.R.sh.rotation.z * (1 - pt));
        p.R.el.rotation.set(-0.15 * pt + p.R.el.rotation.x * (1 - pt), 0, 0); p.R.wr.rotation.set(0, 0, 0);
        handPose(p.R.wr, [0.0, 0.85, 0.9, 0.9], 0.6);
        p.head.rotation.x = -0.18 * pt; p.head.rotation.y *= 1 - pt;
      }
    }
    // instructors glance at the stopwatch now and then, the second hand sweeping round
    if (person.stopwatch) {
      person.stopwatch.userData.hand.position.set(Math.sin(tt * 1.047) * 0.006, Math.cos(tt * 1.047) * 0.006, 0.0065); person.stopwatch.userData.hand.rotation.z = -tt * 1.047;
      const sc = ((tt + seed * 4) % 15) / 15, st2 = sc > 0.86 ? Math.sin((sc - 0.86) / 0.14 * Math.PI) : 0;
      if (st2 > 0 && talk < 0.1 && (name === 'arms_folded' || name === 'stand')) {
        p.R.sh.rotation.set(-0.85 * st2 + p.R.sh.rotation.x * (1 - st2), 0, -0.1 * st2 + p.R.sh.rotation.z * (1 - st2)); p.R.el.rotation.set(-1.8 * st2 + p.R.el.rotation.x * (1 - st2), 0, 0); p.R.wr.rotation.set(0.5 * st2, 0, 0);
        p.head.rotation.x = 0.4 * st2; p.head.rotation.y = -0.2 * st2;
      }
    }
    // recruits standing at the drill take notes: notebook held up in one hand, writing with the other, glancing up between lines
    if (person.notebook) {
      const on = name === 'stand' && talk < 0.3; person.notebook.visible = on; person.notebook.userData.pen.visible = on;
      if (on) {
        const writing = ((tt + seed) % 9) < 5, scr = writing ? Math.sin(tt * 9) * 0.05 : 0;
        p.L.sh.rotation.set(-0.7, 0, -0.25); p.L.el.rotation.set(-1.5, 0, 0); p.L.wr.rotation.set(0.2, 0, 0.5);
        p.R.sh.rotation.set(-0.6, 0, 0.3); p.R.el.rotation.set(-1.7 + scr, 0, 0); p.R.wr.rotation.set(0.3, scr, -0.3);
        p.head.rotation.x = writing ? 0.45 : 0.05; p.head.rotation.y *= writing ? 0.2 : 1;
      }
    }
    // on cold nights, neighbours now and then rub their hands together and blow into them for warmth
    if (person.casual && person.night && name === 'stand' && talk < 0.3 && !(person.phone && person.phone.visible) && !person.cup) {
      const wc = ((tt + seed * 7) % 19) / 19, wt = wc > 0.84 && wc < 0.97 ? Math.sin((wc - 0.84) / 0.13 * Math.PI) : 0;
      if (wt > 0) {
        const rub = Math.sin(tt * 14) * 0.15 * wt;
        p.L.sh.rotation.set(-0.95 * wt, 0, -0.35 * wt); p.L.el.rotation.set(-2.1 * wt, 0, 0); p.L.wr.rotation.set(0, rub, 0.5 * wt);
        p.R.sh.rotation.set(-0.95 * wt, 0, 0.35 * wt); p.R.el.rotation.set(-2.1 * wt, 0, 0); p.R.wr.rotation.set(0, -rub, -0.5 * wt);
        p.head.rotation.x = 0.2 * wt; p.head.rotation.y *= 1 - wt;
      }
    }
    // in rehab: the bottle comes up for a long drink every so often, head tipped back, then down again to catch a breath
    if (person.bottle && name === 'stand') {
      const dc = ((tt + seed) % 10) / 10, dr = dc > 0.7 ? Math.sin((dc - 0.7) / 0.3 * Math.PI) : 0;
      p.R.sh.rotation.set(-0.35 - dr * 1.0, 0, -0.1 + dr * 0.35); p.R.el.rotation.set(-1.4 - dr * 0.7, 0, 0); p.R.wr.rotation.set(0, 0, 0);
      person.bottle.rotation.x = -Math.PI / 2 + 0.2 - dr * 1.1;
      p.head.rotation.x = -0.35 * dr + 0.08 * (1 - dr); p.spine.scale.set(1 + Math.abs(br) * 0.02, 1, 1 + Math.abs(br) * 0.03);
      // right after each long drink, the back of the free hand wipes across the mouth and the shoulders drop with a breath out
      if (dc < 0.1) { const e = Math.sin(dc / 0.1 * Math.PI); p.L.sh.rotation.set(-1.0 * e, 0, 0.12 + 0.5 * e); p.L.el.rotation.set(-2.2 * e, 0, 0); p.L.wr.rotation.set(0, 0.5 * e, -0.6 * e + Math.sin(dc * 80) * 0.25 * e); p.head.rotation.y = 0.1 * e; p.spine.rotation.x += 0.04 * e; }
    }
    // firefighters standing by now and then glance down at the air gauge on their shoulder strap, or reach up to settle the helmet
    if (p.spine.userData.mask && name === 'stand' && talk < 0.1) {
      const gc = ((tt + seed * 5) % 21) / 21, gt = gc > 0.9 ? Math.sin((gc - 0.9) / 0.1 * Math.PI) : 0;
      const hc = ((tt + seed * 2) % 27) / 27, ht = hc > 0.93 ? Math.sin((hc - 0.93) / 0.07 * Math.PI) : 0;
      if (gt > 0) { p.L.sh.rotation.set(-0.7 * gt, 0, 0.15 - 0.5 * gt); p.L.el.rotation.set(-2.0 * gt, 0, 0); p.L.wr.rotation.set(0.3 * gt, 0, 0); p.head.rotation.x = 0.45 * gt; p.head.rotation.y = 0.35 * gt; p.neck.rotation.y = 0; }
      else if (ht > 0 && !person.bottle && !person.pike) { p.R.sh.rotation.set(-2.4 * ht, 0, -0.35 * ht); p.R.el.rotation.set(-1.6 * ht, 0, 0); p.R.wr.rotation.set(0.4 * ht, 0, 0); p.head.rotation.x = -0.08 * ht; }
      // hot work: now and then the turnout sleeve comes up and drags across the brow from one side to the other to wipe the sweat off, head tipped down into it
      else if (((tt + seed * 8) % 29) < 1.6 && !person.bottle && !person.pike && !person.board) { const wc = (tt + seed * 8) % 29, e = Math.min(1, Math.sin(wc / 1.6 * Math.PI) * 1.7), sw = Math.min(1, wc / 1.6) * 2 - 1;
        p.R.sh.rotation.set(-1.55 * e, 0.45 * e, -0.25 * e + sw * 0.22 * e); p.R.el.rotation.set(-2.25 * e, 0, 0); p.R.wr.rotation.set(0.2 * e, 0, 0.3 * e);
        p.head.rotation.x = 0.22 * e; p.head.rotation.y = -sw * 0.12 * e; p.neck.rotation.y = 0; }
      // before going back in: both gloved hands grab the SCBA shoulder straps at the chest and give them two sharp tugs down to cinch the pack tight, shoulders hitching
      else if (((tt + seed * 6) % 33) < 1.9 && !person.bottle && !person.pike && !person.board) { const sc = (tt + seed * 6) % 33, e = Math.min(1, Math.sin(sc / 1.9 * Math.PI) * 1.8), tug = Math.max(0, Math.sin(sc / 1.9 * Math.PI * 4)) * e;
        p.L.sh.rotation.set(-0.75 * e + 0.12 * tug, 0, 0.12 + 0.08 * e); p.L.el.rotation.set(-1.9 * e + 0.35 * tug, 0, 0); p.L.wr.rotation.set(0.2 * e, 0, -0.2 * e);
        p.R.sh.rotation.set(-0.75 * e + 0.12 * tug, 0, -0.12 - 0.08 * e); p.R.el.rotation.set(-1.9 * e + 0.35 * tug, 0, 0); p.R.wr.rotation.set(0.2 * e, 0, 0.2 * e);
        p.spine.rotation.x += 0.03 * tug; p.head.rotation.x = 0.18 * e; p.neck.rotation.y = 0; p.hips.position.y -= 0.008 * tug; }
      // stiff from the job: now and then the head tips slowly to one side then the other to stretch the neck, and the shoulders roll back under the coat
      else { const nc = (tt + seed * 4) % 15; if (nc < 3.6) { const e = Math.sin(nc / 3.6 * Math.PI), side = Math.sin(nc / 3.6 * Math.PI * 2);
        p.head.rotation.z = side * 0.32 * e; p.head.rotation.x = 0.1 * e; p.neck.rotation.y = 0;
        const roll = Math.sin(nc * 4.2) * 0.08 * e; p.L.sh.rotation.x += roll; p.R.sh.rotation.x += roll; p.L.sh.rotation.z += Math.abs(roll) * 0.6; p.R.sh.rotation.z -= Math.abs(roll) * 0.6; p.spine.rotation.x -= 0.03 * e; }
        // later in the cycle: hands on hips, head dropped, chest heaving as they get their breath back
        else if (nc > 6 && nc < 11.5 && !person.bottle && !person.pike && !person.board) { const e = Math.min(1, Math.sin((nc - 6) / 5.5 * Math.PI) * 2), hv = Math.sin(tt * 3.4);
          p.L.sh.rotation.set(-0.15 * e, 0, 0.15 + 0.55 * e); p.L.el.rotation.set(-1.5 * e, 0, 0); p.L.wr.rotation.set(0, 0, -0.5 * e);
          p.R.sh.rotation.set(-0.15 * e, 0, -0.15 - 0.55 * e); p.R.el.rotation.set(-1.5 * e, 0, 0); p.R.wr.rotation.set(0, 0, 0.5 * e);
          p.head.rotation.x = 0.35 * e - hv * 0.05 * e; p.spine.rotation.x += 0.08 * e + hv * 0.025 * e; p.spine.scale.set(1 + hv * 0.015 * e, 1, 1 + hv * 0.03 * e); }
        // hands cramped from gripping the nozzle: the arm drops loose and the gloved hand gets a quick shake out at the wrist, the head glancing down at it
        else if (nc > 12.2 && nc < 14 && !person.bottle && !person.pike && !person.board) { const e = Math.sin((nc - 12.2) / 1.8 * Math.PI), f = Math.sin(tt * 15) * e;
          p.R.sh.rotation.set(-0.25 * e, 0, -0.12 - 0.08 * e + f * 0.04); p.R.el.rotation.set(-0.55 * e + f * 0.18, 0, 0); p.R.wr.rotation.set(f * 0.55, 0, f * 0.15);
          p.head.rotation.x = 0.22 * e; p.head.rotation.y = -0.2 * e; p.neck.rotation.y = 0; } }
    }
    // listening in a group: while someone else talks, the head turns toward them, gives slow nods now and then and tips a little to one side
    if (person.group && !person.kid && talk < 0.05 && (name === 'stand' || name === 'arms_folded')) {
      const lc = (tt + seed * 7) % 9, nod = lc < 1.6 ? Math.max(0, Math.sin(lc / 1.6 * Math.PI * 2)) * Math.sin(lc / 1.6 * Math.PI) : 0;
      p.head.rotation.x += nod * 0.12; p.head.rotation.z = (p.head.rotation.z || 0) + Math.sin(tt * 0.27 + seed) * 0.06;
    }
    // a parent and child holding hands: the parent's arm angled down and out, the child's raised to meet it
    if (person.holdHand && (name === 'stand' || name === 'arms_folded')) {
      if (person.holdHand === 'L') { p.L.sh.rotation.set(0.05, 0, 0.32); p.L.el.rotation.set(-0.25, 0, 0); p.L.wr.rotation.set(0, 0, 0.2); handPose(p.L.wr, [0.5, 0.55, 0.6, 0.6], 0.4); }
      else { p.R.sh.rotation.set(-0.15, 0, -0.75); p.R.el.rotation.set(-0.2, 0, 0); p.R.wr.rotation.set(0, 0, -0.3); handPose(p.R.wr, [0.5, 0.55, 0.6, 0.6], 0.4); p.head.rotation.y = 0.25; }
      // a child holding a grown-up's hand points at the fire engine with the free arm every so often, leaning away and tugging on the held hand
      if (person.kid) { const c = (tt + seed * 6) % 12; if (c < 3) { const e = Math.min(1, Math.sin(c / 3 * Math.PI) * 2), tug = Math.max(0, Math.sin(tt * 7)) * 0.12 * e;
        if (person.holdHand === 'R') { p.L.sh.rotation.set(-1.5 * e, 0, 0.15 + 0.2 * e); p.L.el.rotation.set(-0.1, 0, 0); p.R.sh.rotation.z += tug; }
        else { p.R.sh.rotation.set(-1.5 * e, 0, -0.15 - 0.2 * e); p.R.el.rotation.set(-0.1, 0, 0); p.L.sh.rotation.z -= tug; }
        p.spine.rotation.z += (person.holdHand === 'R' ? 0.1 : -0.1) * e; p.head.rotation.x -= 0.15 * e; p.hips.position.y += Math.max(0, Math.sin(tt * 6)) * 0.02 * e; } }
    }
    // small children can't stand still: they sway side to side, bob up on their toes and look around quickly
    if (person.kid && name === 'stand') {
      const sw2 = Math.sin(tt * 1.4) * 0.06, bob = Math.max(0, Math.sin(tt * 3.1)) * (((tt * 0.3) % 1) < 0.35 ? 1 : 0);
      p.hips.position.x += sw2 * 0.4; p.hips.rotation.z += sw2 * 0.5; p.spine.rotation.z -= sw2 * 0.6; p.hips.position.y += bob * 0.025;
      p.LL.an.rotation.x -= bob * 0.35; p.RL.an.rotation.x -= bob * 0.35;
      p.head.rotation.y += Math.sin(tt * 0.9) * 0.3; p.head.rotation.x += person.holdHand ? -0.25 : 0;
      // up long past bedtime on a night call: a small child rubs one eye with a balled-up fist, head drooping toward it
      if (person.night && !person.hugsToy && talk < 0.3) { const sc2 = (tt + seed * 67) % 19; if (sc2 < 2.2) { const e = Math.min(1, Math.sin(sc2 / 2.2 * Math.PI) * 1.8), r = Math.sin(tt * 9) * e;
        const S = person.holdHand === 'R' ? p.L : p.R, sg = person.holdHand === 'R' ? 1 : -1;
        S.sh.rotation.set(-1.25 * e, -0.15 * sg * e, sg * (0.12 + 0.3 * e)); S.el.rotation.set(-2.4 * e + r * 0.06, 0, 0); S.wr.rotation.set(0.3 * e + r * 0.12, 0, r * 0.15);
        handPose(S.wr, [0.85, 0.9, 0.9, 0.9], 0.7); p.head.rotation.x += 0.12 * e; p.head.rotation.z = (p.head.rotation.z || 0) + sg * 0.08 * e; p.head.rotation.y *= 1 - e; } }
      // bored of standing: a small child twists from side to side at the waist, letting both arms fly out loose and slap back against the body
      if (!person.holdHand && !person.hugsToy && talk < 0.3) { const wc = (tt + seed * 43) % 16; if (wc < 4) { const e = Math.min(1, Math.sin(wc / 4 * Math.PI) * 2), tw = Math.sin(tt * 4.2) * e, fl = Math.abs(tw);
        p.spine.rotation.y += tw * 0.45; p.hips.rotation.y = (p.hips.rotation.y || 0) + tw * 0.15; p.head.rotation.y -= tw * 0.25;
        p.L.sh.rotation.set(-0.1 * fl - tw * 0.4, 0, 0.12 + 0.75 * fl * Math.max(0, -tw / (fl || 1))); p.L.el.rotation.set(-0.15 - 0.2 * fl, 0, 0);
        p.R.sh.rotation.set(-0.1 * fl + tw * 0.4, 0, -0.12 - 0.75 * fl * Math.max(0, tw / (fl || 1))); p.R.el.rotation.set(-0.15 - 0.2 * fl, 0, 0); } }
      // when the engine's air horn or the saws get loud, a small child clamps both hands over the ears, shoulders hunched and eyes screwed up
      if (!person.holdHand && !person.hugsToy && talk < 0.3) { const ec = (tt + seed * 31) % 18; if (ec < 2.6) { const e = Math.min(1, Math.sin(ec / 2.6 * Math.PI) * 2);
        p.L.sh.rotation.set(-0.85 * e, 0, 0.15 + 1.05 * e); p.L.el.rotation.set(-2.35 * e, 0, 0); p.L.wr.rotation.set(0, 0.4 * e, 0.3 * e);
        p.R.sh.rotation.set(-0.85 * e, 0, -0.15 - 1.05 * e); p.R.el.rotation.set(-2.35 * e, 0, 0); p.R.wr.rotation.set(0, -0.4 * e, -0.3 * e);
        p.spine.rotation.x += 0.08 * e; p.head.rotation.x += 0.12 * e; p.head.rotation.y *= 1 - e; p.hips.position.y -= 0.015 * e; } }
    }
    // older people stand with a gentle stoop: upper back rounded, head carried forward, knees a little soft
    if (person.elder && (name === 'stand' || name === 'arms_folded' || name === 'frantic' || name === 'wave' || name === 'comfort')) {
      p.spine.rotation.x += 0.12; p.neck.rotation.x = (p.neck.rotation.x || 0) + 0.1; p.head.rotation.x -= 0.12;
      p.LL.kn.rotation.x += 0.08; p.RL.kn.rotation.x += 0.08; p.hips.position.y -= 0.012;
      // worried for the neighbours: now and then an older bystander brings both hands together, fingers laced, and holds them up under the chin for a while
      if (name === 'stand' && talk < 0.3 && !person.cup && !person.cold && !person.holdHand && !(person.phone && person.phone.visible) && !person.group.userData.cane) {
        const cc = (tt + seed * 29) % 20; if (cc < 5) { const e = Math.min(1, Math.sin(cc / 5 * Math.PI) * 2.2), w = Math.sin(tt * 1.7) * 0.03 * e;
          p.L.sh.rotation.set(-0.95 * e, -0.25 * e, 0.32 * e + 0.08); p.L.el.rotation.set(-2.15 * e, 0, 0); p.L.wr.rotation.set(0.2 * e, 0, -0.45 * e);
          p.R.sh.rotation.set(-0.95 * e, 0.25 * e, -0.32 * e - 0.08); p.R.el.rotation.set(-2.15 * e, 0, 0); p.R.wr.rotation.set(0.2 * e, 0, 0.45 * e);
          p.head.rotation.x += (0.08 + w) * e; p.spine.rotation.x += 0.03 * e; person._clasp = e; } else person._clasp = 0; }
      // a stiff back from standing so long: now and then both hands press into the small of the back and the body arches slowly backward out of the stoop, then settles again
      if (name === 'stand' && talk < 0.3 && !person._clasp && !person.cup && !person.cold && !person.holdHand && !(person.phone && person.phone.visible) && !person.group.userData.cane) {
        const bc3 = (tt + seed * 79) % 24; if (bc3 < 3.4) { const e = Math.min(1, Math.sin(bc3 / 3.4 * Math.PI) * 1.9);
          for (const [S, sg] of [[p.L, 1], [p.R, -1]]) { S.sh.rotation.set(0.55 * e, 0, sg * (0.12 + 0.28 * e)); S.el.rotation.set(-1.55 * e, sg * -0.35 * e, 0); S.wr.rotation.set(-0.4 * e, 0, 0); }
          p.spine.rotation.x -= 0.24 * e; p.head.rotation.x -= 0.1 * e; p.hips.position.z = (p.hips.position.z || 0) + 0.015 * e; } }
    }
  } else if (name === 'sit_curb') {
    // sitting on the kerb, knees up, elbows on knees and face in the hands, shoulders rising with each slow breath
    p.hips.position.y = 0.2; p.spine.rotation.x = 0.55 + br * 0.02; p.neck.rotation.y = 0;
    p.LL.hp.rotation.set(-1.45, 0, 0.12); p.RL.hp.rotation.set(-1.45, 0, -0.12); p.LL.kn.rotation.x = 1.6; p.RL.kn.rotation.x = 1.6; p.LL.an.rotation.x = -0.1; p.RL.an.rotation.x = -0.1;
    p.L.sh.rotation.set(-1.05, 0, -0.12); p.L.el.rotation.set(-2.05, 0, 0); p.L.wr.rotation.set(0.3, 0, 0.2);
    p.R.sh.rotation.set(-1.05, 0, 0.12); p.R.el.rotation.set(-2.05, 0, 0); p.R.wr.rotation.set(0.3, 0, -0.2);
    p.head.rotation.x = 0.55 + Math.sin(tt * 0.6) * 0.04; p.head.rotation.y = 0;
    // a slow, self-soothing rock forward and back, and now and then the face lifts out of the hands to look at the building before sinking again
    const rock = Math.sin(tt * 0.95) * 0.05; p.spine.rotation.x += rock; p.hips.rotation.x = rock * 0.4;
    { const c = (tt + seed * 5) % 16; if (c < 3) { const e = Math.sin(c / 3 * Math.PI); p.head.rotation.x -= 0.75 * e; p.spine.rotation.x -= 0.25 * e; p.L.sh.rotation.x += 0.35 * e; p.R.sh.rotation.x += 0.35 * e; p.L.el.rotation.x += 0.5 * e; p.R.el.rotation.x += 0.5 * e; } }
    // smoke-stung eyes: now and then, face still in the hands, the heels of the palms rub slow circles into the eyes
    { const c2 = (tt + seed * 3) % 11; if (c2 > 4 && c2 < 6.4) { const e = Math.sin((c2 - 4) / 2.4 * Math.PI), a = tt * 8.5;
      p.L.wr.rotation.z += Math.sin(a) * 0.14 * e; p.L.wr.rotation.x += Math.cos(a) * 0.09 * e; p.R.wr.rotation.z -= Math.sin(a + 0.6) * 0.14 * e; p.R.wr.rotation.x += Math.cos(a + 0.6) * 0.09 * e;
      p.L.el.rotation.x -= 0.06 * e; p.R.el.rotation.x -= 0.06 * e; p.head.rotation.x += 0.06 * e; } }
  } else if (name === 'held') {
    // a toddler carried on a parent's hip: legs straddling, one arm round the parent's neck, head turned to watch
    p.hips.position.y = 0.0; p.hips.rotation.y = -0.4;
    p.LL.hp.rotation.set(-1.25, 0, 0.55); p.RL.hp.rotation.set(-1.25, 0, -0.55); p.LL.kn.rotation.x = 1.3; p.RL.kn.rotation.x = 1.3;
    p.R.sh.rotation.set(-1.6, 0, 0.7); p.R.el.rotation.set(-1.4, 0, 0); p.L.sh.rotation.set(-0.5, 0, 0.2); p.L.el.rotation.set(-1.2, 0, 0);
    p.head.rotation.y = -0.6 + Math.sin(tt * 0.5) * 0.25; p.head.rotation.x = 0.05 + br * 0.01;
    // the toddler's dangling feet kick idly, a thumb goes to the mouth for a while, and when it gets too much the face hides in the parent's shoulder
    p.LL.kn.rotation.x = 1.3 + Math.max(0, Math.sin(tt * 2.2 + seed)) * 0.35; p.RL.kn.rotation.x = 1.3 + Math.max(0, Math.sin(tt * 1.9 + seed + 2)) * 0.35;
    { const c = (tt + seed * 3) % 15;
      if (c < 5) { const k = Math.min(1, Math.sin(c / 5 * Math.PI) * 2.5); p.L.sh.rotation.set(-0.5 - 0.9 * k, 0, 0.2 - 0.1 * k); p.L.el.rotation.set(-1.2 - 1.1 * k, 0, 0); p.L.wr.rotation.set(0, 0, -0.4 * k); p.head.rotation.x += 0.08 * k; }
      else if (c > 9 && c < 12.5) { const e = Math.sin((c - 9) / 3.5 * Math.PI); p.head.rotation.y = p.head.rotation.y * (1 - e) + 0.5 * e; p.head.rotation.x += 0.3 * e; p.spine.rotation.x = 0.2 * e; } }
  } else if (name === 'pushup') {
    // a recruit doing push-ups at the academy: straight plank, arms pressing up and lowering in a steady rhythm
    const u = 0.5 + 0.5 * Math.sin(tt * 2.6), tilt = 0.12 + 0.2 * u;
    p.hips.position.y = 0.2 + 0.17 * u; p.hips.rotation.x = Math.PI / 2 - tilt;
    p.spine.rotation.x = 0; p.head.rotation.x = -0.35; p.neck.rotation.y = 0;
    for (const S of [p.L, p.R]) { S.sh.rotation.set(-Math.PI / 2 + tilt - 0.35 + u * 0.35, 0, 0); S.el.rotation.set(-1.25 * (1 - u), 0, 0); S.wr.rotation.set(1.2 - u * 0.3, 0, 0); }
    p.L.sh.rotation.z = 0.45; p.R.sh.rotation.z = -0.45;
    p.LL.hp.rotation.set(-0.02, 0, 0.05); p.RL.hp.rotation.set(-0.02, 0, -0.05); p.LL.an.rotation.x = 1.3; p.RL.an.rotation.x = 1.3;
    // arms tremble at the bottom of each rep, and every set ends with a short rest on the knees, head hanging, shaking out one arm before going again
    const tremble = (1 - u) * Math.sin(tt * 23) * 0.025; p.L.el.rotation.x += tremble; p.R.el.rotation.x -= tremble;
    { const c = (tt + seed * 3) % 17; if (c < 3.4) { const e = Math.min(1, Math.sin(c / 3.4 * Math.PI) * 2);
      p.hips.position.y = 0.37 * (1 - e) + 0.42 * e; p.hips.rotation.x = (Math.PI / 2 - tilt) * (1 - e) + 0.25 * e; p.head.rotation.x = -0.35 * (1 - e) + 0.55 * e;
      p.LL.hp.rotation.x = -1.5 * e; p.RL.hp.rotation.x = -1.5 * e; p.LL.kn.rotation.x = 1.6 * e; p.RL.kn.rotation.x = 1.6 * e; p.LL.an.rotation.x = 1.3 * (1 - e) + 0.4 * e; p.RL.an.rotation.x = 1.3 * (1 - e) + 0.4 * e;
      p.L.sh.rotation.set(-0.3 * e - (1 - e) * 1.2, 0, 0.45 * (1 - e) + 0.1 * e); p.L.el.rotation.set(-0.1 * e, 0, 0);
      p.R.sh.rotation.set(-0.3 * e - (1 - e) * 1.2, 0, -0.45 * (1 - e) - 0.2 * e); p.R.el.rotation.set(-0.15 * e, 0, 0); p.R.wr.rotation.set(Math.sin(tt * 14) * 0.5 * e, 0, Math.sin(tt * 14) * 0.3 * e); } }
  } else if (name === 'kneel') {
    p.hips.position.y = 0.5; p.spine.rotation.x = 0.35 + br * 0.02;
    p.LL.hp.rotation.x = -1.5; p.LL.kn.rotation.x = 1.5; p.RL.hp.rotation.x = 0.2; p.RL.kn.rotation.x = 1.9; p.RL.an.rotation.x = 0.6;
    p.L.sh.rotation.set(-0.9 + Math.sin(tt * 1.2) * 0.1, 0, 0.1); p.L.el.rotation.x = -0.5; p.R.sh.rotation.set(-0.8, 0, -0.1); p.R.el.rotation.x = -0.6 + Math.sin(tt * 1.7) * 0.1;
    p.head.rotation.x = 0.4; p.head.rotation.y = Math.sin(tt * 0.5) * 0.2;
    // kneeling gets uncomfortable: the weight shifts from knee to foot and back, and now and then a forearm wipes sweat off the brow
    const sh = Math.sin(tt * 0.35 + seed) * 0.5 + 0.5; p.hips.position.y = 0.5 + sh * 0.03; p.hips.rotation.z = (sh - 0.5) * 0.06; p.spine.rotation.z = -(sh - 0.5) * 0.05;
    { const c = (tt + seed * 7) % 14; if (c < 2) { const e = Math.sin(c / 2 * Math.PI), k = Math.min(1, e * 1.6); p.R.sh.rotation.set(-0.8 * (1 - k) - 2.1 * k, 0, -0.1 * (1 - k) + 0.35 * k); p.R.el.rotation.x = (-0.6) * (1 - k) - 2.2 * k; p.R.wr.rotation.set(0, 0, 0.6 * k); p.head.rotation.x = 0.4 - 0.45 * k; p.head.rotation.y *= (1 - k); } }
  } else if (name === 'lie') {
    handPose(p.L.wr, [0.3, 0.35, 0.4, 0.45], 0.2); handPose(p.R.wr, [0.25, 0.3, 0.35, 0.4], 0.2);
    p.hips.position.y = 0.12; p.hips.rotation.x = -Math.PI / 2;
    // shallow breaths, a cough now and then that jerks the chest and head
    const coughing = (tt % 7) < 0.6 && !person.still;
    const c = coughing ? Math.abs(Math.sin(tt * 18)) : 0;
    const shallow = Math.sin(tt * 2.6);
    p.spine.scale.set(1 + shallow * 0.012, 1, 1 + shallow * 0.03 + c * 0.03);
    p.spine.rotation.x = shallow * 0.01 - c * 0.08;
    p.head.rotation.y = 0.5; p.head.rotation.x = -c * 0.2;
    p.L.sh.rotation.set(-0.3, 0, 0.6); p.R.sh.rotation.set(0.2, 0, -0.9); p.R.el.rotation.x = -0.8;
    p.R.wr.rotation.x = c * 0.3; p.L.el.rotation.x = -0.2 - c * 0.15;
    // a dazed patient isn't still: now and then a hand drifts weakly up to the chest and slides back down, and the head rolls a little toward whoever is talking
    if (!person.still) { const k = (tt + seed * 5) % 12; if (k > 2 && k < 5.5) { const e = Math.sin((k - 2) / 3.5 * Math.PI); p.L.sh.rotation.set(-0.3 - 0.7 * e, 0, 0.6 - 0.75 * e); p.L.el.rotation.x = -0.2 - 1.5 * e; p.L.wr.rotation.set(0.3 * e, 0, -0.4 * e); }
      p.head.rotation.y = 0.5 - Math.max(0, Math.sin(tt * 0.23 + seed)) * 0.4; }
    p.LL.hp.rotation.x = -0.1; p.LL.kn.rotation.x = 0.35; p.RL.hp.rotation.set(0.05, 0, -0.08);
    p.LL.an.rotation.x = 0.5; p.RL.an.rotation.x = 0.6;
    // a child lying with a teddy keeps it hugged to the chest, both arms wrapped round it
    if (person.kid && person.hugsToy) { p.R.sh.rotation.set(-0.55, 0, 0.55); p.R.el.rotation.set(-1.95, 0, 0); p.R.wr.rotation.set(0.2, 0, 0); p.L.sh.rotation.set(-0.45, 0, -0.5); p.L.el.rotation.set(-1.9, 0, 0); }
  } else if (name === 'drag') {
    handPose(p.L.wr, [0.15, 0.2, 0.25, 0.3], 0.1); handPose(p.R.wr, [0.15, 0.2, 0.25, 0.3], 0.1);
    // pulled by the collar: arms trail up over the head, legs and head sway with each step
    const m = person.move || 0, ph = (person.dragPhase || 0);
    const sw = Math.sin(ph) * m;
    p.hips.position.y = 0.16; p.hips.rotation.x = -Math.PI / 2 + 0.3; p.hips.rotation.z = sw * 0.06;
    p.head.rotation.x = 0.4 + Math.abs(Math.sin(ph * 0.5)) * 0.15 * m; p.head.rotation.y = sw * 0.3;
    p.L.sh.rotation.set(-2.8, 0, 0.2 + sw * 0.1); p.R.sh.rotation.set(-2.8, 0, -0.2 + sw * 0.1);
    p.L.el.rotation.x = -0.2; p.R.el.rotation.x = -0.25;
    p.LL.hp.rotation.set(0.05 + sw * 0.1, 0, 0.06); p.RL.hp.rotation.set(0.05 - sw * 0.1, 0, -0.06);
    p.LL.kn.rotation.x = 0.1 + Math.max(0, sw) * 0.2; p.RL.kn.rotation.x = 0.2 + Math.max(0, -sw) * 0.2;
    p.LL.an.rotation.x = 0.8; p.RL.an.rotation.x = 0.8;
    // limp feet fall outward and the heels catch and bump along the floor, the limp hands roll loosely at the wrist, and the jaw hangs slack
    p.LL.an.rotation.z = 0.35 + Math.abs(Math.sin(ph * 1.3)) * 0.1 * m; p.RL.an.rotation.z = -0.4 - Math.abs(Math.sin(ph * 1.1 + 0.7)) * 0.1 * m;
    p.LL.hp.rotation.y = 0.18; p.RL.hp.rotation.y = -0.2;
    p.LL.an.rotation.x += Math.max(0, Math.sin(ph * 2)) * 0.12 * m; p.RL.an.rotation.x += Math.max(0, Math.sin(ph * 2 + 1.6)) * 0.12 * m;
    p.L.wr.rotation.z = 0.3 + sw * 0.2; p.R.wr.rotation.z = -0.3 + sw * 0.2; p.L.el.rotation.x -= Math.abs(sw) * 0.15; p.R.el.rotation.x -= Math.abs(sw) * 0.12;
    if (p.jaw) p.jaw.rotation.x = 0.12;
  } else if (name === 'sit_slump') {
    p.hips.position.y = 0.2; p.LL.hp.rotation.x = -1.4; p.RL.hp.rotation.x = -1.3; p.spine.rotation.x = 0.4 + br * 0.02; p.head.rotation.x = 0.5;
    p.L.sh.rotation.z = 0.3; p.R.sh.rotation.z = -0.3; p.LL.kn.rotation.x = 1.3; p.RL.kn.rotation.x = 1.2;
    // worn out after getting out: forearms resting on the knees, hands hanging loose, chest heaving with deep breaths and a hacking cough now and then
    const hv = Math.sin(tt * 2.1) * 0.5 + 0.5;
    p.L.sh.rotation.set(-0.95, 0, 0.18); p.L.el.rotation.set(-0.75, 0, 0); p.L.wr.rotation.set(0.5, 0, 0);
    p.R.sh.rotation.set(-0.9, 0, -0.18); p.R.el.rotation.set(-0.8, 0, 0); p.R.wr.rotation.set(0.45, 0, 0);
    p.spine.rotation.x = 0.5 - hv * 0.06; p.head.rotation.x = 0.35 - hv * 0.12;
    { const c = (tt + seed * 2) % 6.5; if (c < 0.9 && !person.still) { const e = Math.sin(c / 0.9 * Math.PI * 3) * Math.sin(c / 0.9 * Math.PI); p.spine.rotation.x += 0.18 * Math.abs(e); p.head.rotation.x += 0.2 * Math.abs(e); p.R.sh.rotation.x = -1.6; p.R.el.rotation.x = -2.0; p.R.wr.rotation.set(0, 0, -0.4); } }
  }
}

export function makeHelmet(color = '#151515', num = '01', light = false, name = null) {
  const g = new THREE.Group();
  const hw = TX.helmetWear(color);
  const shell = mat('#ffffff', 0.3, 0.05, { physical: true, map: hw.map, roughnessMap: hw.roughnessMap, normalMap: hw.normalMap, normalScale: new THREE.Vector2(0.6, 0.6), clearcoatNormalMap: hw.normalMap, clearcoatNormalScale: new THREE.Vector2(0.45, 0.45), clearcoat: 0.8, clearcoatRoughness: 0.25 });
  // traditional style: dome plus long rear brim
  const dome = mesh(lathe([[0.128, -0.01], [0.13, 0], [0.125, 0.05], [0.1, 0.1], [0.06, 0.125], [0, 0.13]], 32), shell);
  dome.scale.set(1, 1, 1.12); g.add(dome);
  const brimShape = new THREE.Shape();
  brimShape.absellipse(0, -0.02, 0.17, 0.22, 0, Math.PI * 2);
  const hole = new THREE.Path(); hole.absellipse(0, 0, 0.122, 0.142, 0, Math.PI * 2, true); brimShape.holes.push(hole);
  const brimGeo = new THREE.ExtrudeGeometry(brimShape, { depth: 0.012, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 40 });
  // the brim curves down at the sides and sweeps down at the back, like a real leather-style helmet
  { const p = brimGeo.attributes.position; for (let i = 0; i < p.count; i++) { const bx = p.getX(i), by = p.getY(i); const side = Math.max(0, Math.abs(bx) - 0.12) * 0.5, back = Math.max(0, -by - 0.12) * 0.35; p.setZ(i, p.getZ(i) + side + back); } brimGeo.computeVertexNormals(); }
  const brim = mesh(brimGeo, shell);
  brim.rotation.x = Math.PI / 2; brim.position.set(0, -0.004, -0.02); g.add(brim);
  for (let i = -3; i <= 3; i++) { const rib = capsule(0.008, 0.16, shell, 6); at(rib, i * 0.03, 0.118 - Math.abs(i) * 0.014, 0, Math.PI / 2, 0, 0); rib.scale.set(1, 1, 0.6); g.add(rib); }
  // reflective tape squares around the dome
  const tape = mat('#d8f040', 0.4, 0, { emissive: '#3a4a00', emissiveIntensity: 0.35 });
  for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI]) { const t = mesh(new THREE.CylinderGeometry(0.1315, 0.1295, 0.022, 8, 1, true, a - 0.22, 0.44), tape); t.scale.z = 1.12; t.position.y = 0.025; g.add(t); }
  // brass bracket and a shaped leather front shield with the company number
  const brass = mat('#c4a050', 0.3, 1);
  const brk = mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.125, 0.03), new THREE.Vector3(0, 0.13, 0.12), new THREE.Vector3(0, 0.1, 0.15)), 12, 0.006, 6), brass); g.add(brk);
  const sh = new THREE.Shape(); sh.moveTo(-0.045, 0.03); sh.quadraticCurveTo(0, 0.058, 0.045, 0.03); sh.lineTo(0.042, -0.012); sh.quadraticCurveTo(0.03, -0.04, 0, -0.048); sh.quadraticCurveTo(-0.03, -0.04, -0.042, -0.012); sh.closePath();
  const lt = TX.leather();
  const shieldM = mat('#7e1016', 0.55, 0, { physical: true, normalMap: lt.normalMap, clearcoat: 0.4 });
  const shield = mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.008, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.003, bevelSegments: 2, curveSegments: 16 }), shieldM);
  at(shield, 0, 0.065, 0.143, -0.25); g.add(shield);
  const rim = mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.004, bevelEnabled: false, curveSegments: 16 }), mat('#e8e2d0', 0.5)); rim.scale.set(1.08, 1.08, 1); at(rim, 0, 0.063, 0.141, -0.25); g.add(rim);
  const nt = TX.label([num], { w: 128, h: 96, fg: '#f4ecd0', bg: '#7e1016', size: 60 });
  const np = mesh(new THREE.PlaneGeometry(0.05, 0.036), new THREE.MeshStandardMaterial({ map: nt, roughness: 0.5, transparent: true, opacity: 0.98 }), false); at(np, 0, 0.068, 0.157, -0.25); g.add(np);
  // a black rubber band round the base of the dome with two wooden door chocks tucked in on the right side, the way crews carry them
  const bandM = mat('#141414', 0.85);
  const band = mesh(new THREE.CylinderGeometry(0.1322, 0.1325, 0.011, 30, 1, true), bandM); band.scale.z = 1.12; band.position.y = 0.007; g.add(band);
  const chockShape = new THREE.Shape(); chockShape.moveTo(0, 0); chockShape.lineTo(0.017, 0); chockShape.quadraticCurveTo(0.012, 0.05, 0.004, 0.1); chockShape.lineTo(0, 0.1); chockShape.lineTo(0, 0);
  const chockGeo = new THREE.ExtrudeGeometry(chockShape, { depth: 0.032, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 1, curveSegments: 6 }); chockGeo.translate(0, 0, -0.016);
  const woodM = mat('#b08a5a', 0.75, 0, { physical: true, sheen: 0.2 });
  for (const [zz, ry, rz] of [[0.035, 0.12, 0.42], [-0.02, -0.05, 0.36]]) { const ch = mesh(chockGeo, woodM); ch.position.set(0.131, -0.012, zz * 1.12); ch.rotation.set(0, ry, rz); g.add(ch); }
  // the crew member's surname in reflective letters on a curved strip across the back of the dome
  if (name && !/^(Engineer|Captain|Officer|EMT)$/.test(name)) {
    const nt = TX.label([String(name).toUpperCase().slice(0, 9)], { w: 256, h: 56, fg: '#f2ead0', bg: 'rgba(0,0,0,0)', weight: 800 });
    const nm = mesh(new THREE.CylinderGeometry(0.1168, 0.1262, 0.03, 20, 1, true, Math.PI - 0.6, 1.2), new THREE.MeshStandardMaterial({ map: nt, transparent: true, roughness: 0.4, emissive: '#2a2a22', emissiveMap: nt, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), false);
    nm.scale.z = 1.12; nm.position.y = 0.062; g.add(nm);
  }
  // a helmet that has seen fires: a few soft soot smudges and scuffs scattered over the dome, darker toward the back where smoke rolls over
  { const smM = new THREE.MeshStandardMaterial({ color: '#0e0c0a', roughness: 0.95, transparent: true, opacity: color === '#f2f2f0' ? 0.28 : 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    let sd = 0; for (const ch of String(num) + String(name || '')) sd += ch.charCodeAt(0);
    const rAt = y => y < 0.05 ? 0.13 - y * 0.1 : 0.125 - (y - 0.05) * 0.5;
    for (let k = 0; k < 7; k++) { const a = ((sd * 0.37 + k * 2.1) % (Math.PI * 2)), y = 0.012 + ((sd + k * 13) % 7) * 0.012, r = 0.012 + ((sd + k * 5) % 4) * 0.006, rr = rAt(y) + 0.0015;
      const sm = mesh(new THREE.CircleGeometry(r, 10), smM, false); sm.position.set(Math.sin(a) * rr, y, Math.cos(a) * rr * 1.12);
      sm.lookAt(sm.position.x * 2, y + (y > 0.05 ? 0.06 : 0.01), sm.position.z * 2); sm.scale.set(1.6, 1, 1); g.add(sm); } }
  // flip-up eye shields: two curved amber lenses folded up against the front of the dome, each on a small black hinge
  const lensM = mat('#d89a30', 0.08, 0, { physical: true, clearcoat: 1, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
  const edgeM = mat('#141414', 0.5);
  for (const sx of [-1, 1]) {
    const a0 = Math.PI / 2 + (sx > 0 ? -0.82 : 0.34), al = 0.48;
    const lensG = new THREE.SphereGeometry(0.1345, 12, 5, a0, al, 1.18, 0.34); const ls = mesh(lensG, lensM, false); ls.scale.z = 1.12; g.add(ls);
    const edgeG = new THREE.SphereGeometry(0.1342, 12, 1, a0 - 0.02, al + 0.04, 1.17, 0.025); const ed = mesh(edgeG, edgeM, false); ed.scale.z = 1.12; g.add(ed);
    const ha = sx > 0 ? a0 : a0 + al, hinge = mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.006, 10), mat('#2a2a2a', 0.4, 0.6));
    hinge.position.set(-Math.cos(ha) * 0.137, 0.03, Math.sin(ha) * 0.137 * 1.12); hinge.lookAt(hinge.position.clone().multiplyScalar(2)); hinge.rotateX(Math.PI / 2); g.add(hinge);
  }
  // chin strap hanging under the brim, with a buckle
  const strapM = mat('#1a1a1a', 0.7);
  const strap = mesh(new THREE.TorusGeometry(0.1, 0.006, 4, 20, Math.PI), strapM); strap.rotation.set(0, Math.PI / 2, Math.PI); strap.scale.set(1, 1.25, 1); strap.position.set(0, -0.01, 0.01); g.add(strap);
  const buckle = rbox(0.02, 0.014, 0.006, 0.003, mat('#888', 0.35, 0.8)); at(buckle, 0.0, -0.135, 0.02, 0, 0); buckle.rotation.y = Math.PI / 2; buckle.position.x = 0.1; g.add(buckle);
  // a right-angle helmet light clipped to the left side of the brim, lens glowing
  if (light) {
    const body = capsule(0.013, 0.05, mat('#1c1c1e', 0.5, 0.2), 8); body.rotation.x = Math.PI / 2; body.position.set(-0.118, 0.02, 0.05); g.add(body);
    const clip = mesh(new THREE.TorusGeometry(0.012, 0.003, 4, 8, Math.PI), mat('#2a2a2a', 0.5, 0.5)); clip.position.set(-0.122, 0.0, 0.03); clip.rotation.y = Math.PI / 2; g.add(clip);
    const lens = mesh(new THREE.CircleGeometry(0.011, 14), new THREE.MeshStandardMaterial({ color: '#fff6dc', emissive: '#fff0c8', emissiveIntensity: 2.2 }), false); lens.position.set(-0.118, 0.02, 0.083); g.add(lens);
    const glowS = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow(), color: '#fff0c8', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    glowS.scale.set(0.14, 0.14, 1); glowS.position.set(-0.118, 0.02, 0.092); g.add(glowS);
  }
  return g;
}

// ---------------------------------------------------------------- first person gear
// A gloved hand with jointed fingers. curl() bends the fingers around a grip (0 open, 1 fist).
// Structural firefighting glove: three-jointed fingers and thumb, padded knuckle guard,
// reinforced palm patch, stitched seams and a gauntlet cuff with reflective tape and a pull tab.
// userData.curl(c, thumb, spread) bends the hand; c may be a single value or one value per finger.
function leatherWrinkle(geo, amt = 0.0012, freq = 140) {
  const pos = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = Math.sin(v.x * freq + v.y * 31) * Math.sin(v.z * freq * 0.8 + v.x * 17) + Math.sin(v.y * freq * 1.3) * 0.5;
    const l = Math.hypot(v.x, v.z) || 1;
    pos.setXYZ(i, v.x + (v.x / l) * n * amt, v.y, v.z + (v.z / l) * n * amt);
  }
  geo.computeVertexNormals(); return geo;
}
export function makeGlove(side = 1) {
  const g = new THREE.Group();
  const lt = TX.leather();
  const leatherM = mat('#c9a46a', 0.6, 0, { physical: true, map: lt.map, normalMap: lt.normalMap, sheen: 0.35, sheenColor: new THREE.Color('#8a6a4a') });
  const darkM = mat('#3a2e24', 0.55, 0, { physical: true, map: lt.map, normalMap: lt.normalMap, sheen: 0.3, sheenColor: new THREE.Color('#5a4a3a') });
  const seamM = mat('#e2c27a', 0.6);
  const sootM = mat('#1e1a16', 0.95);
  // back of the hand: domed, with leather creases
  const palmGeo = leatherWrinkle(lathe([[0, -0.056], [0.03, -0.055], [0.043, -0.04], [0.047, -0.01], [0.046, 0.025], [0.039, 0.05], [0, 0.057]], 22));
  const palm = mesh(palmGeo, leatherM); palm.rotation.x = Math.PI / 2; palm.scale.set(1, 1, 0.5); palm.position.z = -0.045; g.add(palm);
  // reinforced palm patch underneath
  const patch = mesh(new THREE.SphereGeometry(0.044, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), darkM); patch.rotation.x = Math.PI / 2; patch.scale.set(1.0, 1.2, 0.32); patch.position.set(0, -0.006, -0.05); g.add(patch);
  // padded knuckle guard across the back of the hand
  const guard = mesh(new THREE.CapsuleGeometry(0.011, 0.07, 4, 12), darkM); guard.rotation.z = Math.PI / 2; guard.scale.set(1, 1, 0.75); guard.position.set(0, 0.022, -0.088); g.add(guard);
  const seam = mesh(new THREE.TorusGeometry(0.039, 0.0018, 4, 30, Math.PI * 1.2), seamM); seam.position.set(0, 0.024, -0.05); seam.rotation.x = Math.PI / 2; g.add(seam);
  for (let k = 0; k < 3; k++) { const st = capsule(0.0012, 0.05, seamM, 4); st.rotation.x = Math.PI / 2; st.position.set((-0.018 + k * 0.018) * side, 0.0235, -0.06); g.add(st); }
  // light soot smudges on the back of the hand
  for (let k = 0; k < 4; k++) { const sm = mesh(new THREE.CircleGeometry(0.006 + k * 0.002, 10), sootM); sm.position.set((-0.02 + k * 0.013) * side, 0.0245, -0.03 - k * 0.012); sm.rotation.x = -Math.PI / 2; sm.material = sootM.clone(); sm.material.transparent = true; sm.material.opacity = 0.35; g.add(sm); }
  const fingers = [];
  const fx = [-0.031, -0.0105, 0.0105, 0.031], fl = [0.03, 0.036, 0.034, 0.027];
  for (let i = 0; i < 4; i++) {
    const base = new THREE.Group(); base.position.set(fx[i] * side, 0.002, -0.1); g.add(base);
    const knuck = sphere(0.0118, leatherM, 12, 8); base.add(knuck);
    const p1 = capsule(0.0108, fl[i], leatherM, 10); p1.rotation.x = Math.PI / 2; p1.position.z = -fl[i] / 2 - 0.004; base.add(p1);
    const pad = capsule(0.0085, fl[i] * 0.7, darkM, 8); pad.rotation.x = Math.PI / 2; pad.position.set(0, -0.0045, -fl[i] / 2 - 0.004); base.add(pad);
    const mid = new THREE.Group(); mid.position.z = -fl[i] - 0.009; base.add(mid);
    const j1 = sphere(0.0104, leatherM, 10, 8); mid.add(j1);
    const p2 = capsule(0.0101, fl[i] * 0.62, leatherM, 10); p2.rotation.x = Math.PI / 2; p2.position.z = -fl[i] * 0.31 - 0.004; mid.add(p2);
    const tip = new THREE.Group(); tip.position.z = -fl[i] * 0.62 - 0.009; mid.add(tip);
    const j2 = sphere(0.0098, leatherM, 10, 8); tip.add(j2);
    const p3 = capsule(0.0095, fl[i] * 0.45, darkM, 10); p3.rotation.x = Math.PI / 2; p3.position.z = -fl[i] * 0.22 - 0.004; tip.add(p3);
    const ts = mesh(new THREE.TorusGeometry(0.0097, 0.0011, 4, 14), seamM); ts.position.z = -0.002; tip.add(ts);
    fingers.push({ base, mid, tip });
  }
  const thumbBase = new THREE.Group(); thumbBase.position.set(-0.041 * side, -0.006, -0.05); thumbBase.rotation.set(0.2, side * 0.7, side * 0.5); g.add(thumbBase);
  const tm = sphere(0.016, leatherM, 12, 8); tm.scale.set(1, 0.8, 1.3); tm.position.z = 0.004; thumbBase.add(tm);
  const t1 = capsule(0.0128, 0.032, leatherM, 10); t1.rotation.x = Math.PI / 2; t1.position.z = -0.018; thumbBase.add(t1);
  const thumbMid = new THREE.Group(); thumbMid.position.z = -0.038; thumbBase.add(thumbMid);
  const tj = sphere(0.0118, leatherM, 10, 8); thumbMid.add(tj);
  const t2 = capsule(0.0115, 0.022, leatherM, 10); t2.rotation.x = Math.PI / 2; t2.position.z = -0.014; thumbMid.add(t2);
  const thumbTip = new THREE.Group(); thumbTip.position.z = -0.028; thumbMid.add(thumbTip);
  const t3 = capsule(0.0108, 0.016, darkM, 10); t3.rotation.x = Math.PI / 2; t3.position.z = -0.01; thumbTip.add(t3);
  // gauntlet cuff: flared leather, reflective band, pull tab, and the knit wristlet inside
  const gaunt = mesh(leatherWrinkle(lathe([[0.047, 0], [0.056, 0.035], [0.064, 0.08], [0.068, 0.105], [0.062, 0.108]], 26), 0.0016, 90), leatherM);
  gaunt.rotation.x = -Math.PI / 2; gaunt.scale.set(1, 1, 0.82); g.add(gaunt);
  const tape = mesh(new THREE.CylinderGeometry(0.0645, 0.06, 0.016, 26, 1, true), M.reflect); tape.rotation.x = Math.PI / 2; tape.position.z = 0.07; tape.scale.set(1, 1, 0.82); g.add(tape);
  const hem = mesh(new THREE.TorusGeometry(0.066, 0.004, 6, 26), darkM); hem.position.z = 0.106; hem.scale.set(1, 0.82, 1); g.add(hem);
  const tab = rbox(0.016, 0.004, 0.04, 0.002, darkM); tab.position.set(-0.03 * side, 0.054, 0.12); tab.rotation.x = 0.4; g.add(tab);
  const knit = mesh(new THREE.TorusGeometry(0.05, 0.012, 8, 22), mat('#3a352f', 1)); knit.position.z = 0.1; knit.scale.set(1, 0.82, 1); g.add(knit);
  g.userData.fingers = fingers; g.userData.thumb = { thumbBase, thumbMid, thumbTip };
  g.userData.wearMats = [{ m: leatherM, c: leatherM.color.clone(), r: leatherM.roughness }, { m: darkM, c: darkM.color.clone(), r: darkM.roughness }];
  g.userData.curl = (c, thumb, spread = 0) => {
    const cs = Array.isArray(c) ? c : [c, c, c, c];
    const th = thumb === undefined ? cs[1] : thumb;
    fingers.forEach((f, i) => {
      const v = cs[i];
      f.base.rotation.x = -v * (1.15 + i * 0.06);
      f.mid.rotation.x = -v * 1.4; f.tip.rotation.x = -v * 0.9;
      f.base.rotation.y = (i - 1.5) * spread * 0.18 * side;
    });
    thumbBase.rotation.set(0.2 - th * 0.55, side * (0.7 - th * 0.25), side * (0.5 + th * 0.3));
    thumbMid.rotation.x = -th * 0.6; thumbTip.rotation.x = -th * 0.7;
  };
  g.userData.curl(0.3);
  return g;
}

function sleeve(side) {
  const g = new THREE.Group();
  // coat sleeve: tapered, with soft folds pressed into it
  const geo = lathe([[0.062, 0], [0.068, 0.06], [0.074, 0.2], [0.08, 0.42], [0.085, 0.5]], 22);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const a = Math.atan2(z, x), fold = 1 + Math.sin(y * 38 + a * 2) * 0.035 * Math.min(1, y * 6) + Math.sin(a * 5 + y * 9) * 0.02;
    pos.setXYZ(i, x * fold, y, z * fold);
  }
  geo.computeVertexNormals();
  const s = mesh(geo, M.turnout); s.rotation.x = Math.PI / 2; s.position.z = 0.08; g.add(s);
  const cuff = mesh(new THREE.TorusGeometry(0.063, 0.014, 8, 24), M.turnoutDark); cuff.position.z = 0.085; g.add(cuff);
  // triple trim band: yellow, silver, yellow
  [[0.24, M.reflect, 0.012], [0.262, M.silverTape, 0.009], [0.284, M.reflect, 0.012]].forEach(([z, m, w]) => {
    const b = mesh(new THREE.CylinderGeometry(0.078, 0.078, w * 2, 24, 1, true), m); b.rotation.x = Math.PI / 2; b.position.z = z; g.add(b);
  });
  const glove = makeGlove(side); glove.position.z = -0.02; g.add(glove);
  g.userData.glove = glove;
  return g;
}

export function makeViewModel() {
  const root = new THREE.Group();
  const right = sleeve(1), left = sleeve(-1);
  root.add(right, left);

  // Combination nozzle: pistol grip, bale shutoff, rotating fog ring with rubber bumper
  const nozzle = new THREE.Group();
  const gun = mat('#2b2e33', 0.38, 0.75);
  const body = mesh(lathe([[0.028, 0], [0.033, 0.01], [0.033, 0.05], [0.036, 0.055], [0.036, 0.1], [0.032, 0.12], [0.03, 0.2]], 24), gun);
  body.rotation.x = -Math.PI / 2; nozzle.add(body);
  for (let i = 0; i < 3; i++) { const groove = mesh(new THREE.TorusGeometry(0.0335, 0.002, 4, 24), mat('#1a1c1f', 0.5, 0.5)); groove.position.z = -0.015 - i * 0.012; nozzle.add(groove); }
  // the fog ring, bumper and studs turn together as one piece when the pattern changes
  const ringG = new THREE.Group(); nozzle.add(ringG); nozzle.userData.ring = ringG;
  const ring = mesh(lathe([[0.03, 0], [0.044, 0.01], [0.047, 0.05], [0.045, 0.075], [0.038, 0.09]], 28), M.chrome);
  ring.rotation.x = -Math.PI / 2; ring.position.z = -0.2; ringG.add(ring);
  const bumper = mesh(new THREE.TorusGeometry(0.046, 0.012, 10, 28), M.rubber); bumper.position.z = -0.29; ringG.add(bumper);
  for (let i = 0; i < 12; i++) {
    const stud = sphere(0.009, M.rubber, 8, 6); const a = (i / 12) * Math.PI * 2;
    stud.position.set(Math.cos(a) * 0.056, Math.sin(a) * 0.056, -0.29); ringG.add(stud);
  }
  for (let i = 0; i < 6; i++) { const rib = mesh(new THREE.CapsuleGeometry(0.0035, 0.053, 3, 6), M.chrome); rib.geometry.rotateX(Math.PI / 2); const a = i / 6 * Math.PI * 2; rib.position.set(Math.cos(a) * 0.0465, Math.sin(a) * 0.0465, -0.235); rib.rotation.z = a; ringG.add(rib); }
  const mouth = mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.01, 20), mat('#0c0c0c', 0.4, 0.4)); mouth.rotation.x = Math.PI / 2; mouth.position.z = -0.296; nozzle.add(mouth);
  const marks = mesh(new THREE.CylinderGeometry(0.0455, 0.0455, 0.008, 28, 1, true), mat('#c9a22a', 0.5, 0.6)); marks.rotation.x = Math.PI / 2; marks.position.z = -0.24; nozzle.add(marks);
  // bale handle: a bent tube that swings back to open
  const bale = new THREE.Group(); bale.position.set(0, 0.03, -0.1); nozzle.add(bale);
  const baleCurve = new THREE.CatmullRomCurve3([V3(-0.04, 0, 0), V3(-0.05, 0.05, 0.02), V3(-0.02, 0.09, 0.05), V3(0.02, 0.09, 0.05), V3(0.05, 0.05, 0.02), V3(0.04, 0, 0)]);
  bale.add(mesh(new THREE.TubeGeometry(baleCurve, 24, 0.007, 8), mat('#b0141c', 0.35, 0.3, { physical: true, clearcoat: 0.6 })));
  const knob = sphere(0.016, mat('#b0141c', 0.35, 0.3, { physical: true, clearcoat: 0.6 })); knob.position.set(0, 0.095, 0.055); bale.add(knob);
  nozzle.userData.bale = bale;
  // pistol grip with finger grooves
  const gripGeo = lathe([[0.02, 0], [0.024, 0.02], [0.02, 0.035], [0.024, 0.05], [0.02, 0.065], [0.024, 0.08], [0.022, 0.1], [0, 0.11]], 16);
  const grip = mesh(gripGeo, M.rubber); grip.position.set(0, -0.12, 0.04); grip.rotation.x = 0.28; grip.scale.set(1, 1, 0.8); nozzle.add(grip);
  // swivel coupling with rocker lugs
  const brass = mat('#a88a4a', 0.3, 0.9);
  const coupling = mesh(lathe([[0.034, 0], [0.043, 0.008], [0.043, 0.05], [0.036, 0.058]], 24), brass); coupling.rotation.x = -Math.PI / 2; coupling.position.z = 0.065; nozzle.add(coupling);
  for (let i = 0; i < 3; i++) { const a = i * 2.094; const lug = mesh(new THREE.CapsuleGeometry(0.0075, 0.026, 4, 8), brass); lug.geometry.rotateX(Math.PI / 2); lug.scale.x = 0.8; lug.position.set(Math.cos(a) * 0.048, Math.sin(a) * 0.048, 0.04); lug.rotation.z = a; nozzle.add(lug); }
  const hj = TX.hoseJacket();
  const hoseM = mat('#ffffff', 0.85, 0, { map: hj.map, normalMap: hj.normalMap });
  hoseM.map.repeat.set(1, 14);
  const hoseCurve = new THREE.CatmullRomCurve3([V3(0, 0, 0.12), V3(0.02, -0.04, 0.4), V3(0.06, -0.28, 0.62), V3(0.12, -0.85, 0.55)]);
  const vHose = mesh(new THREE.TubeGeometry(hoseCurve, 32, 0.034, 12), hoseM); nozzle.add(vHose); nozzle.userData.hose = vHose;
  // water leaving the tip: a tight jet for straight stream or a wide spinning cone for fog
  const mistMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { time: { value: 0 }, alpha: { value: 0 }, fog: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float time, alpha, fog; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        float along = 1.0 - vUv.y;
        float streaks = n(vec2(vUv.x * (fog > 0.5 ? 40.0 : 14.0), along * 6.0 - time * 14.0));
        float a = alpha * smoothstep(0.0, 0.08, along) * (1.0 - along) * (0.35 + 0.65 * streaks);
        gl_FragColor = vec4(vec3(0.88, 0.94, 1.0), a * 0.8);
      }`,
  });
  const mist = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 24, 1, true), mistMat);
  mist.rotation.x = Math.PI / 2; mist.position.z = -0.3; mist.renderOrder = 7; nozzle.add(mist); nozzle.userData.mist = mist;
  root.add(nozzle);

  // Flathead axe: fiberglass handle with a rubber grip, painted head with a bare steel edge
  const axe = new THREE.Group();
  const fiber = mat('#d9b326', 0.35, 0, { physical: true, clearcoat: 0.7, clearcoatRoughness: 0.2 });
  axe.add(mesh(lathe([[0.015, 0], [0.019, 0.02], [0.018, 0.1], [0.016, 0.5], [0.018, 0.74], [0.021, 0.8], [0.017, 0.84]], 14), fiber));
  const ag = mesh(lathe([[0.021, 0], [0.022, 0.02], [0.021, 0.2], [0.019, 0.22]], 14), M.rubber); ag.position.y = 0.02; axe.add(ag);
  for (let i = 0; i < 10; i++) { const r = mesh(new THREE.TorusGeometry(0.0215, 0.002, 4, 14), mat('#0a0a0a', 0.9)); r.rotation.x = Math.PI / 2; r.position.y = 0.05 + i * 0.018; axe.add(r); }
  const headShape = new THREE.Shape();
  headShape.moveTo(-0.07, 0.035); headShape.lineTo(-0.035, 0.05); headShape.lineTo(0.06, 0.05); headShape.quadraticCurveTo(0.12, 0.06, 0.175, 0.105);
  headShape.lineTo(0.185, -0.085); headShape.quadraticCurveTo(0.12, -0.04, 0.06, -0.02); headShape.lineTo(-0.035, -0.02); headShape.lineTo(-0.07, -0.005);
  const head = mesh(new THREE.ExtrudeGeometry(headShape, { depth: 0.022, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.008, bevelSegments: 3 }), mat('#a8121a', 0.42, 0.35, { physical: true, clearcoat: 0.5 }));
  head.position.set(0, 0.765, -0.011); axe.add(head);
  const edgeShape = new THREE.Shape(); edgeShape.moveTo(0.16, 0.098); edgeShape.lineTo(0.185, 0.105); edgeShape.lineTo(0.195, -0.09); edgeShape.lineTo(0.17, -0.078);
  const edge = mesh(new THREE.ExtrudeGeometry(edgeShape, { depth: 0.01, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.008, bevelSegments: 2 }), mat('#c9ced4', 0.2, 1));
  edge.position.set(0, 0.765, -0.005); axe.add(edge);
  root.add(axe);

  // Halligan: knurled bar, curved fork, adze and pike
  const halligan = new THREE.Group();
  const forged = mat('#5f636a', 0.32, 0.9);
  const kn = TX.knurl();
  const bar = mesh(lathe([[0.0145, 0], [0.0165, 0.03], [0.0165, 0.7], [0.0145, 0.74]], 12), mat('#ffffff', 0.35, 0.9, { map: kn.map }));
  halligan.add(bar);
  const forkShape = new THREE.Shape();
  forkShape.moveTo(-0.022, 0); forkShape.lineTo(-0.03, -0.09); forkShape.quadraticCurveTo(-0.02, -0.12, -0.006, -0.125); forkShape.lineTo(-0.004, -0.08);
  forkShape.lineTo(0.004, -0.08); forkShape.lineTo(0.006, -0.125); forkShape.quadraticCurveTo(0.02, -0.12, 0.03, -0.09); forkShape.lineTo(0.022, 0);
  const fork = mesh(new THREE.ExtrudeGeometry(forkShape, { depth: 0.012, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 }), forged);
  fork.rotation.set(-0.25, 0, 0); fork.position.set(0, 0.01, -0.006); halligan.add(fork);
  const adzeShape = new THREE.Shape(); adzeShape.moveTo(0, -0.02); adzeShape.lineTo(0.11, -0.012); adzeShape.quadraticCurveTo(0.13, 0, 0.11, 0.012); adzeShape.lineTo(0, 0.02);
  const adze = mesh(new THREE.ExtrudeGeometry(adzeShape, { depth: 0.035, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }), forged);
  adze.rotation.y = Math.PI / 2; adze.position.set(-0.0175, 0.74, 0); halligan.add(adze);
  const pike = mesh(new THREE.ConeGeometry(0.014, 0.12, 10), forged); pike.rotation.x = -Math.PI / 2; pike.position.set(0, 0.74, 0.07); halligan.add(pike);
  root.add(halligan);

  root.traverse(c => { if (c.isMesh) { c.castShadow = false; c.receiveShadow = false; } });
  // per-finger poses: right hand then left hand, [fingers], thumb, spread
  const grips = {
    nozzle: { r: [[0.78, 0.85, 0.9, 0.95], 0.7, 0.1], l: [[0.55, 0.6, 0.66, 0.72], 0.45, 0.25] },
    axe: { r: [[0.92, 0.95, 0.97, 1.0], 0.95, 0], l: [[0.9, 0.93, 0.96, 0.98], 0.9, 0] },
    hands: { r: [[0.2, 0.28, 0.34, 0.4], 0.25, 0.35], l: [[0.22, 0.3, 0.36, 0.42], 0.25, 0.35] },
  };
  const setGrip = (tool) => {
    const g = grips[tool] || grips.hands;
    right.userData.glove.userData.curl(...g.r);
    left.userData.glove.userData.curl(...g.l);
  };
  return { root, right, left, nozzle, axe, halligan, setGrip };
}
function V3(x, y, z) { return new THREE.Vector3(x, y, z); }

// Handheld thermal imaging camera: rugged yellow body, big handle, screen on the back.
export function makeThermalCam() {
  const g = new THREE.Group();
  const shell = mat('#e0b118', 0.45, 0.05, { physical: true, clearcoat: 0.4 });
  const rubber = mat('#1b1c1e', 0.8);
  const body = softBox(0.15, 0.11, 0.09, 0.03, shell, 0.006, 4); g.add(body);
  const bump = softBox(0.16, 0.12, 0.03, 0.02, rubber, 0.004, 5); bump.position.z = -0.045; g.add(bump);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.03, 18), mat('#111', 0.2, 0.6)); lens.rotation.x = Math.PI / 2; lens.position.set(0.03, 0.01, -0.065); g.add(lens);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.019, 18), mat('#2a1a3a', 0.05, 0.8)); glass.position.set(0.03, 0.01, -0.081); glass.rotation.y = Math.PI; g.add(glass);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.016, 10, 20, Math.PI), rubber); handle.position.set(0, -0.055, 0); handle.rotation.set(0, Math.PI / 2, Math.PI); g.add(handle);
  // a moulded rubber frame round the screen: a rounded rectangle with a cut-out, softly bevelled, and a small power button and status light beside it
  const bzs = new THREE.Shape(), bw = 0.065, bh = 0.0475, br = 0.014; bzs.moveTo(-bw + br, -bh); bzs.lineTo(bw - br, -bh); bzs.quadraticCurveTo(bw, -bh, bw, -bh + br); bzs.lineTo(bw, bh - br); bzs.quadraticCurveTo(bw, bh, bw - br, bh); bzs.lineTo(-bw + br, bh); bzs.quadraticCurveTo(-bw, bh, -bw, bh - br); bzs.lineTo(-bw, -bh + br); bzs.quadraticCurveTo(-bw, -bh, -bw + br, -bh);
  const hole = new THREE.Path(), hw = 0.056, hh = 0.04, hr = 0.006; hole.moveTo(-hw + hr, -hh); hole.lineTo(hw - hr, -hh); hole.quadraticCurveTo(hw, -hh, hw, -hh + hr); hole.lineTo(hw, hh - hr); hole.quadraticCurveTo(hw, hh, hw - hr, hh); hole.lineTo(-hw + hr, hh); hole.quadraticCurveTo(-hw, hh, -hw, hh - hr); hole.lineTo(-hw, -hh + hr); hole.quadraticCurveTo(-hw, -hh, -hw + hr, -hh); bzs.holes.push(hole);
  const bezel = new THREE.Mesh(new THREE.ExtrudeGeometry(bzs, { depth: 0.006, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 3, curveSegments: 8 }), rubber); bezel.position.z = 0.046; g.add(bezel);
  const pwr = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 12), mat('#c81a1a', 0.5)); pwr.rotation.x = Math.PI / 2; pwr.position.set(0.058, -0.052, 0.047); g.add(pwr);
  const sled = new THREE.Mesh(new THREE.SphereGeometry(0.0025, 6, 4), new THREE.MeshBasicMaterial({ color: '#3aff6a' })); sled.position.set(0.045, -0.052, 0.048); g.add(sled);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.112, 0.08), new THREE.MeshBasicMaterial({ color: '#000000', toneMapped: false })); screen.position.z = 0.053; g.add(screen);
  const hud = new THREE.Mesh(new THREE.PlaneGeometry(0.112, 0.08), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, depthWrite: false })); hud.position.z = 0.0535; g.add(hud);
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.006, 5, 16, Math.PI), rubber); strap.position.set(-0.08, 0, 0); strap.rotation.y = Math.PI / 2; g.add(strap);
  g.userData.screen = screen; g.userData.hud = hud;
  g.traverse(c => { if (c.isMesh) { c.castShadow = false; c.receiveShadow = false; } });
  return g;
}

// ---------------------------------------------------------------- fire engine
// ambient occlusion under a vehicle: the ground beneath the body gets little light from the sky or the room, so a soft
// dark patch sits under it, darkest under the middle, which grounds the truck even where no shadow falls
function groundShade(g, pad = 0.5, op = 0.6) {
  const b = new THREE.Box3().setFromObject(g), sz = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: TX.contactRect(), transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2; m.position.set(c.x, 0.012, c.z); m.scale.set(sz.x + pad * 2, sz.z + pad * 2, 1); m.renderOrder = 1; g.add(m);
  return m;
}

export function makeEngine(opts = {}) {
  const g = new THREE.Group();
  const red = M.engineRed;
  const W = 2.5;
  const extrude = (shape, depth, material, bevel = 0.06) => {
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 12 });
    geo.translate(0, 0, -depth / 2);
    return mesh(geo, material);
  };
  // cab side profile
  const cab = new THREE.Shape();
  cab.moveTo(2.7, 0.95); cab.lineTo(5.1, 0.95); cab.lineTo(5.15, 1.9);
  cab.quadraticCurveTo(5.15, 2.35, 5.0, 2.75); cab.quadraticCurveTo(4.9, 3.0, 4.6, 3.02); cab.lineTo(2.9, 3.02); cab.quadraticCurveTo(2.7, 3.0, 2.7, 2.8);
  const cabMesh = extrude(cab, W - 0.12, red); g.add(cabMesh);
  // body
  const body = new THREE.Shape();
  body.moveTo(-5.1, 0.95); body.lineTo(2.62, 0.95); body.lineTo(2.62, 2.55); body.quadraticCurveTo(2.62, 2.7, 2.45, 2.7); body.lineTo(-4.95, 2.7); body.quadraticCurveTo(-5.1, 2.7, -5.1, 2.55);
  g.add(extrude(body, W - 0.12, red));
  // windshield and windows
  const ws = rbox(0.06, 0.75, 2.2, 0.04, M.glass); at(ws, 5.08, 2.4, 0, 0, 0, 0.18); g.add(ws);
  for (const sz of [-1, 1]) {
    const win = rbox(1.0, 0.62, 0.04, 0.05, M.glass); at(win, 4.35, 2.45, sz * (W / 2 + 0.005)); g.add(win);
    const win2 = rbox(0.9, 0.62, 0.04, 0.05, M.glass); at(win2, 3.25, 2.45, sz * (W / 2 + 0.005)); g.add(win2);
    const doorLabel = mesh(new THREE.PlaneGeometry(0.85, 0.42), new THREE.MeshStandardMaterial({ map: TX.label(['HARLAN', 'FIRE DEPT'], { bg: '#a50d12', fg: '#f3d36b', border: '#f3d36b', w: 256, h: 128 }), roughness: 0.4, transparent: false }));
    at(doorLabel, 4.3, 1.62, sz * (W / 2 + 0.04), 0, sz > 0 ? 0 : Math.PI); g.add(doorLabel);
    // compartments with roll-up doors
    for (let i = 0; i < 4; i++) {
      const roll = rbox(1.55, 1.3, 0.05, 0.04, mat('#c9ccd1', 0.3, 0.9)); at(roll, -4.1 + i * 1.75, 1.82, sz * (W / 2 + 0.02)); g.add(roll);
      for (let k = 0; k < 8; k++) { const slat = capsule(0.008, 1.48, mat('#8d9096', 0.35, 0.9), 6); slat.rotation.z = Math.PI / 2; at(slat, -4.1 + i * 1.75, 1.25 + k * 0.16, sz * (W / 2 + 0.05)); g.add(slat); }
      const handle = capsule(0.015, 0.25, M.chrome, 6); handle.rotation.z = Math.PI / 2; at(handle, -4.1 + i * 1.75, 1.28, sz * (W / 2 + 0.07)); g.add(handle);
    }
    // stripe
    const stripe = rbox(9.9, 0.08, 0.02, 0.01, mat('#f3d36b', 0.3, 0.6, { emissive: '#302506', emissiveIntensity: 0.6 })); at(stripe, 0, 1.05, sz * (W / 2 + 0.06)); g.add(stripe);
    const rail = capsule(0.02, 2.6, M.chrome, 8); rail.rotation.z = Math.PI / 2; at(rail, -1.2, 2.82, sz * (W / 2 - 0.06)); g.add(rail);
  }
  // pump panel (left side, between cab and body)
  const pump = mesh(new THREE.PlaneGeometry(1.0, 0.5), new THREE.MeshStandardMaterial({ map: TX.pumpPanel(), roughness: 0.3, metalness: 0.6 }));
  at(pump, 2.2, 1.9, -(W / 2 + 0.07), 0, Math.PI); g.add(pump);
  // bumper, grille, lights
  const bumper = rbox(0.3, 0.32, W + 0.1, 0.1, M.chrome); at(bumper, 5.25, 0.85, 0); g.add(bumper);
  const grille = rbox(0.05, 0.6, 1.3, 0.03, mat('#bfc3c9', 0.25, 1)); at(grille, 5.17, 1.45, 0); g.add(grille);
  for (let k = 0; k < 6; k++) { const bar = capsule(0.01, 1.2, M.black, 6); bar.rotation.x = Math.PI / 2; at(bar, 5.2, 1.22 + k * 0.09, 0); g.add(bar); }
  const flashers = [];
  for (const sz of [-1, 1]) {
    const hl = mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 20), mat('#fffbe8', 0.1, 0, { emissive: '#fff6d8', emissiveIntensity: 1.4 }));
    hl.rotation.z = Math.PI / 2; at(hl, 5.2, 1.3, sz * 0.95); g.add(hl);
    const fl = rbox(0.05, 0.12, 0.28, 0.03, mat(sz > 0 ? '#ff1a1a' : '#ff1a1a', 0.2, 0, { emissive: '#ff1010', emissiveIntensity: 2 }).clone());
    at(fl, 5.2, 1.75, sz * 0.95); g.add(fl); flashers.push(fl);
  }
  // light bar
  const lb = rbox(0.32, 0.14, 2.1, 0.06, M.black); at(lb, 4.65, 3.12, 0); g.add(lb);
  for (let i = 0; i < 6; i++) {
    const c = i % 2 ? '#ff1515' : (i === 2 || i === 3 ? '#ffffff' : '#ff1515');
    const lens = rbox(0.3, 0.12, 0.32, 0.05, new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2, roughness: 0.15, transparent: true, opacity: 0.92 }));
    at(lens, 4.65, 3.14, -0.85 + i * 0.34); g.add(lens); flashers.push(lens);
  }
  // ladder on top
  for (const sz of [-0.42, 0.42]) { const r = capsule(0.035, 7.4, mat('#cfd2d6', 0.3, 0.9), 8); r.rotation.z = Math.PI / 2; at(r, -1.2, 2.95, sz); g.add(r); }
  for (let i = 0; i < 20; i++) { const rung = capsule(0.018, 0.8, mat('#cfd2d6', 0.3, 0.9), 6); rung.rotation.x = Math.PI / 2; at(rung, -4.8 + i * 0.37, 2.95, 0); g.add(rung); }
  // hose bed (rear): flaked double-jacket hose loaded accordion style; the folds show at the back
  {
    const hj = TX.hoseJacket();
    const hm = mat('#ffffff', 0.85, 0, { map: hj.map, normalMap: hj.normalMap });
    const cols = 19, layers = 14, runLen = 1.1, xEnd = -5.22, y0 = 1.48, dy = 0.045, dz = 0.1;
    const runGeo = new THREE.CapsuleGeometry(0.045, runLen, 3, 10); runGeo.rotateZ(Math.PI / 2); runGeo.scale(1, 0.4, 1);
    const bendGeo = new THREE.TorusGeometry(dy / 2, 0.018, 6, 10, Math.PI); bendGeo.rotateZ(Math.PI / 2); bendGeo.scale(1, 1, 2.5);
    const runs = new THREE.InstancedMesh(runGeo, hm, cols * layers);
    const bends = new THREE.InstancedMesh(bendGeo, hm, cols * Math.ceil(layers / 2));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), ps = new THREE.Vector3();
    const red = new THREE.Color('#c7261d'), yel = new THREE.Color('#e6c21f');
    let ri = 0, bi = 0;
    for (let c = 0; c < cols; c++) {
      const z = (c - (cols - 1) / 2) * dz, col = c < cols / 2 ? red : yel;
      for (let l = 0; l < layers; l++) {
        ps.set(xEnd + runLen / 2 + 0.03, y0 + l * dy, z); m4.compose(ps, q, sc); runs.setMatrixAt(ri, m4); runs.setColorAt(ri++, col);
        if (l % 2 === 0 && l + 1 < layers) { ps.set(xEnd + 0.03, y0 + (l + 0.5) * dy, z); m4.compose(ps, q, sc); bends.setMatrixAt(bi, m4); bends.setColorAt(bi++, col); }
      }
    }
    runs.count = ri; bends.count = bi; g.add(runs); g.add(bends);
    // hose bed dividers and the brass couplings tucked in at the back
    for (const z of [-1.0, 0, 1.0]) { const dv = rbox(0.5, 0.72, 0.02, 0.01, M.chrome); at(dv, xEnd + 0.22, y0 + 0.3, z); g.add(dv); }
    for (const z of [-0.55, 0.5]) { const cp = cyl(0.055, 0.055, 0.1, mat('#b8862e', 0.3, 1), 14); at(cp, xEnd - 0.02, y0 + layers * dy + 0.04, z, 0, 0, Math.PI / 2); g.add(cp); }
  }
  // tailboard and rear steps in diamond plate, rear lights, grab rails, mud flaps
  const dp = TX.diamondPlate();
  const plateM = mat('#ffffff', 0.35, 0.9, { map: dp.map, normalMap: dp.normalMap });
  const tail = rbox(0.55, 0.08, W + 0.05, 0.02, plateM); at(tail, -5.3, 0.88, 0); g.add(tail);
  for (const y of [0.55]) { const st = rbox(0.35, 0.05, 1.2, 0.015, plateM); at(st, -5.42, y, 0); g.add(st); }
  for (const sz of [-1, 1]) {
    const tl = rbox(0.04, 0.22, 0.14, 0.02, mat('#ff2020', 0.2, 0, { emissive: '#ff1010', emissiveIntensity: 0.9 })); at(tl, -5.12, 1.25, sz * 1.05); g.add(tl);
    const amb = rbox(0.04, 0.12, 0.14, 0.02, mat('#ffae2a', 0.2, 0, { emissive: '#ff9010', emissiveIntensity: 0.7 })); at(amb, -5.12, 1.5, sz * 1.05); g.add(amb);
    const rfl = rbox(0.04, 0.22, 0.14, 0.02, mat('#ff1a1a', 0.2, 0, { emissive: '#ff1010', emissiveIntensity: 2 }).clone()); at(rfl, -5.12, 2.45, sz * 1.05); g.add(rfl); flashers.push(rfl);
    const grab = capsule(0.018, 1.1, M.chrome, 8); at(grab, -5.14, 1.7, sz * 0.75); g.add(grab);
    for (const wx of [3.4, -4.4]) { const flap = rbox(0.02, 0.45, 0.42, 0.01, M.rubber); at(flap, wx, 0.35, sz * 1.08); g.add(flap); }
    // cab steps, grab handle and door handle
    for (const [y, x] of [[0.55, 3.8], [0.8, 3.8]]) { const st = rbox(0.6, 0.04, 0.22, 0.012, plateM); at(st, x, y, sz * (W / 2 + 0.04)); g.add(st); }
    const cgrab = capsule(0.016, 0.7, M.chrome, 8); at(cgrab, 4.95, 1.9, sz * (W / 2 + 0.05)); g.add(cgrab);
    const dh = capsule(0.012, 0.12, M.chrome, 6); dh.rotation.z = Math.PI / 2; at(dh, 3.85, 1.75, sz * (W / 2 + 0.05)); g.add(dh);
    // west-coast mirror on a chrome arm
    const arm1 = capsule(0.014, 0.35, M.chrome, 6); arm1.rotation.x = Math.PI / 2; at(arm1, 4.85, 2.55, sz * (W / 2 + 0.17)); g.add(arm1);
    const arm2 = capsule(0.014, 0.35, M.chrome, 6); arm2.rotation.x = Math.PI / 2; at(arm2, 4.85, 1.95, sz * (W / 2 + 0.17)); g.add(arm2);
    const mirror = rbox(0.06, 0.55, 0.2, 0.025, M.black); at(mirror, 4.85, 2.25, sz * (W / 2 + 0.34)); g.add(mirror);
    const glassM = rbox(0.01, 0.5, 0.17, 0.01, mat('#cfd8de', 0.02, 1)); at(glassM, 4.81, 2.25, sz * (W / 2 + 0.34)); g.add(glassM);
    // LED scene lights on each rear corner
    const sl = rbox(0.06, 0.12, 0.35, 0.02, mat('#f4f6ff', 0.1, 0, { emissive: '#ffffff', emissiveIntensity: 1.1 })); at(sl, -4.9, 2.78, sz * (W / 2 + 0.03)); g.add(sl);
  }
  // front: chrome mechanical siren, air horns and a front intake on the bumper
  const siren = mesh(lathe([[0, -0.11], [0.11, -0.1], [0.12, 0], [0.11, 0.1], [0, 0.11]], 22), M.chrome); at(siren, 5.38, 0.95, 0.35, 0, 0, Math.PI / 2); g.add(siren);
  const grilleS = mesh(new THREE.CircleGeometry(0.1, 20), M.black); at(grilleS, 5.5, 0.95, 0.35, 0, Math.PI / 2); g.add(grilleS);
  for (const z of [-0.45, -0.7]) { const horn = mesh(lathe([[0.02, -0.3], [0.03, -0.1], [0.06, 0.05], [0.09, 0.1]], 16), M.chrome); at(horn, 5.38, 0.95, z, 0, 0, -Math.PI / 2); g.add(horn); }
  const intake = cyl(0.07, 0.07, 0.12, M.chrome, 16); at(intake, 5.42, 0.82, -1.0, 0, 0, Math.PI / 2); g.add(intake);
  const intakeCap = cyl(0.09, 0.09, 0.04, mat('#b8862e', 0.3, 1), 16); at(intakeCap, 5.5, 0.82, -1.0, 0, 0, Math.PI / 2); g.add(intakeCap);
  // exhaust stack behind the cab
  const stack = cyl(0.06, 0.06, 1.4, M.chrome, 14); at(stack, 2.66, 2.3, 1.05); g.add(stack);
  // pump panel hardware: gauges, discharge valves with pull handles, large intake with cap
  {
    const pz = -(W / 2 + 0.09);
    for (let i = 0; i < 4; i++) {
      const gb = cyl(0.06, 0.06, 0.03, M.chrome, 18); at(gb, 1.85 + i * 0.22, 2.05, pz, Math.PI / 2); g.add(gb);
      const face = mesh(new THREE.CircleGeometry(0.05, 18), mat('#f4f2ea', 0.4, 0, { emissive: '#3a3a30', emissiveIntensity: 0.3 })); at(face, 1.85 + i * 0.22, 2.05, pz - 0.017, 0, Math.PI); g.add(face);
      const needle = rbox(0.004, 0.04, 0.003, 0.001, M.black); at(needle, 1.85 + i * 0.22, 2.06, pz - 0.02, 0, 0, 0.6 - i * 0.4); g.add(needle);
    }
    for (let i = 0; i < 4; i++) {
      const rod = capsule(0.012, 0.18, M.chrome, 6); rod.rotation.x = Math.PI / 2; at(rod, 1.85 + i * 0.22, 1.72, pz - 0.08); g.add(rod);
      const tee = capsule(0.018, 0.12, mat(['#d8261d', '#2a6fd8', '#e6c21f', '#2ea84a'][i], 0.4), 6); tee.rotation.z = Math.PI / 2; at(tee, 1.85 + i * 0.22, 1.72, pz - 0.17); g.add(tee);
    }
    const steamer = cyl(0.13, 0.13, 0.16, M.chrome, 22); at(steamer, 2.0, 1.25, pz - 0.05, Math.PI / 2); g.add(steamer);
    const cap = cyl(0.16, 0.16, 0.06, mat('#b8862e', 0.3, 1), 22); at(cap, 2.0, 1.25, pz - 0.15, Math.PI / 2); g.add(cap);
    for (let k = 0; k < 3; k++) { const lug = capsule(0.02, 0.07, mat('#b8862e', 0.3, 1), 6); const a = k / 3 * Math.PI * 2; at(lug, 2.0 + Math.cos(a) * 0.17, 1.25 + Math.sin(a) * 0.17, pz - 0.15, 0, 0, a); g.add(lug); }
    for (const x of [2.5, 1.6]) { const d = cyl(0.06, 0.06, 0.12, M.chrome, 16); at(d, x, 1.3, pz - 0.03, Math.PI / 2); g.add(d); const dc = cyl(0.075, 0.075, 0.04, mat('#b8862e', 0.3, 1), 16); at(dc, x, 1.3, pz - 0.1, Math.PI / 2); g.add(dc); }
    // crosslay preconnect hose bundled above the panel
    const hj = TX.hoseJacket();
    for (let i = 0; i < 3; i++) { const cl = capsule(0.045, W - 0.3, mat(i % 2 ? '#e6c21f' : '#2a6fd8', 0.85, 0, { map: hj.map }), 8); cl.rotation.x = Math.PI / 2; cl.scale.set(1, 1, 0.55); at(cl, 2.2 + (i - 1) * 0.1, 2.58, 0); g.add(cl); }
  }
  // wheels
  const wheel = () => {
    const w = new THREE.Group();
    const t = TX.tread(); t.map.repeat.set(1, 6);
    const tire = mesh(lathe([[0.32, -0.17], [0.47, -0.17], [0.52, -0.12], [0.53, 0], [0.52, 0.12], [0.47, 0.17], [0.32, 0.17]], 36), mat('#ffffff', 0.9, 0, { map: t.map }));
    tire.rotation.x = Math.PI / 2; w.add(tire);
    const rim = mesh(lathe([[0, 0.12], [0.2, 0.13], [0.3, 0.16], [0.33, 0.16]], 24), M.chrome); rim.rotation.x = -Math.PI / 2; w.add(rim);
    for (let i = 0; i < 8; i++) { const lug = cyl(0.02, 0.02, 0.05, M.chrome, 8); const a = i / 8 * Math.PI * 2; lug.rotation.x = Math.PI / 2; at(lug, Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.15); lug.rotation.x = Math.PI / 2; w.add(lug); }
    return w;
  };
  for (const [x, z] of [[4.1, 1], [4.1, -1], [-2.6, 1], [-2.6, -1], [-3.75, 1], [-3.75, -1]]) {
    const w = wheel(); at(w, x, 0.53, z * 1.08); if (z < 0) w.rotation.y = Math.PI; g.add(w);
    const well = mesh(new THREE.TorusGeometry(0.62, 0.06, 8, 24, Math.PI), M.black); at(well, x, 0.6, z * 1.26); g.add(well);
  }
  const frame = rbox(10, 0.3, 1.2, 0.08, M.black); at(frame, 0, 0.7, 0); g.add(frame);
  // side scene lights
  const scene = rbox(0.4, 0.15, 0.06, 0.05, mat('#ffffff', 0.1, 0, { emissive: '#ffffff', emissiveIntensity: 1.5 })); at(scene, 0, 2.85, -(W / 2 + 0.06)); g.add(scene);
  g.userData.flashers = flashers;
  g.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
  groundShade(g);
  return g;
}

export function animateFlashers(engine, t) {
  const f = engine.userData.flashers; if (!f) return;
  f.forEach((m, i) => { const on = ((t * 3 + (i % 2) * 0.5) % 1) < 0.5; m.material.emissiveIntensity = on ? 4 : 0.15; });
  // the light bar throws pulsing red light onto the street, walls, smoke and people around it (computers only; phones and the Quest keep the glow on the lenses)
  if (!MOBILE && f.length) {
    let L = engine.userData.barLight;
    if (!L) { const c = new THREE.Vector3(); f.forEach(m => c.add(m.position)); c.divideScalar(f.length); c.y += 0.35;
      L = engine.userData.barLight = new THREE.PointLight('#ff2414', 0, 16, 2); L.position.copy(c); engine.add(L); }
    const ph = (t * 3) % 1; L.intensity = (ph < 0.5 ? 1 : 0.35) * (6 + Math.sin(t * 40) * 0.8);
  }
}

// ---------------------------------------------------------------- car
// Push an extruded side profile into a rounded car body: sides curve in toward the top
// (tumblehome), and the nose and tail taper in plan view.
function sculptBody(geo, { yMid = 0.6, yTop = 0.95, tumble = 0.1, xFront = 2.3, xBack = -2.3, taper = 0.12, halfW = 0.81 } = {}) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i); let z = pos.getZ(i);
    const ty = Math.max(0, (y - yMid) / (yTop - yMid)), by = Math.max(0, (yMid - 0.45 - y) / 0.25);
    const fx = Math.max(0, (x - (xFront - 0.6)) / 0.6), bx = Math.max(0, ((xBack + 0.5) - x) / 0.5);
    const k = 1 - tumble * ty * ty - 0.05 * by * by - taper * (fx * fx + bx * bx);
    pos.setZ(i, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

export function makeCar(color = '#4b5d6e') {
  const g = new THREE.Group();
  const fl = TX.paintFlake();
  const paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.28, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.05, normalMap: fl.normalMap, normalScale: new THREE.Vector2(0.14, 0.14), roughnessMap: fl.roughnessMap });
  const trim = mat('#16181b', 0.55, 0.1);
  const chromeT = M.chrome;
  const side = new THREE.Shape();
  side.moveTo(-2.25, 0.32); side.lineTo(2.2, 0.32); side.quadraticCurveTo(2.35, 0.34, 2.33, 0.55);
  side.quadraticCurveTo(2.3, 0.82, 1.9, 0.86); side.lineTo(0.85, 0.92); side.lineTo(-1.35, 0.92); side.lineTo(-2.0, 0.88);
  side.quadraticCurveTo(-2.3, 0.84, -2.3, 0.6); side.quadraticCurveTo(-2.3, 0.38, -2.25, 0.32);
  const bgeo = new THREE.ExtrudeGeometry(side, { depth: 1.62, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.12, bevelSegments: 5, curveSegments: 18, steps: 1 });
  bgeo.translate(0, 0, -0.81);
  sculptBody(bgeo, { yMid: 0.62, yTop: 1.0, tumble: 0.08, xFront: 2.35, xBack: -2.3, taper: 0.1 });
  const bodyMesh = mesh(bgeo, paint); g.add(bodyMesh);
  // greenhouse: tinted glass, narrower toward the roof
  const top = new THREE.Shape();
  top.moveTo(0.95, 0.9); top.quadraticCurveTo(0.55, 1.3, 0.2, 1.36); top.lineTo(-0.9, 1.36); top.quadraticCurveTo(-1.35, 1.3, -1.6, 0.9);
  const tgeo = new THREE.ExtrudeGeometry(top, { depth: 1.3, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.1, bevelSegments: 5, curveSegments: 16 });
  tgeo.translate(0, 0, -0.65);
  { const pos = tgeo.attributes.position; for (let i = 0; i < pos.count; i++) { const t = Math.max(0, (pos.getY(i) - 0.9) / 0.5); pos.setZ(i, pos.getZ(i) * (1 - 0.16 * t)); } tgeo.computeVertexNormals(); }
  const glassM = new THREE.MeshPhysicalMaterial({ color: '#0e1419', roughness: 0.04, metalness: 0.3, clearcoat: 1, envMapIntensity: 1.4 });
  const cabin = mesh(tgeo, glassM); g.add(cabin);
  // roof skin and pillars in body colour so the glass reads as separate windows
  const roofG = new THREE.CapsuleGeometry(0.56, 0.1, 6, 20); roofG.rotateZ(Math.PI / 2); roofG.scale(1, 0.09, 1.0);
  const roof = mesh(roofG, paint); at(roof, -0.35, 1.44, 0); roof.scale.set(1.62, 1, 1.0); g.add(roof);
  for (const sz of [-1, 1]) {
    const zs = sz * 0.6;
    const aP = capsule(0.035, 0.56, paint, 8); at(aP, 0.6, 1.13, zs * 1.02, 0, 0, 0.92); g.add(aP);
    const bP = capsule(0.04, 0.42, paint, 8); at(bP, -0.28, 1.14, zs * 0.98); g.add(bP);
    const cP = capsule(0.05, 0.6, paint, 8); at(cP, -1.25, 1.13, zs * 1.02, 0, 0, -0.75); g.add(cP);
    // window trim, door seams, handles, side skirt
    const sill = capsule(0.012, 2.2, chromeT, 6); sill.rotation.z = Math.PI / 2; at(sill, -0.3, 0.93, sz * 0.84); g.add(sill);
    for (const x of [0.85, -0.28, -1.4]) { const seam = rbox(0.008, 0.5, 0.008, 0.002, trim); at(seam, x, 0.64, sz * 0.865); g.add(seam); }
    for (const x of [0.35, -0.75]) { const hd = capsule(0.014, 0.12, chromeT, 6); hd.rotation.z = Math.PI / 2; at(hd, x, 0.83, sz * 0.87); g.add(hd); }
    const skirt = rbox(2.3, 0.08, 0.04, 0.02, trim); at(skirt, 0.02, 0.36, sz * 0.84); g.add(skirt);
    const mirror = sphere(0.075, paint); mirror.scale.set(0.55, 0.65, 1.25); at(mirror, 0.78, 0.99, sz * 0.98); g.add(mirror);
    const mglass = mesh(new THREE.CircleGeometry(0.05, 14), mat('#cfd8de', 0.02, 1)); mglass.scale.set(1.3, 1, 1); at(mglass, 0.74, 0.99, sz * 0.98, 0, -Math.PI / 2); g.add(mglass);
  }
  const wheel = () => {
    const w = new THREE.Group();
    const t = TX.tread();
    const tire = mesh(lathe([[0.2, -0.11], [0.3, -0.11], [0.33, -0.07], [0.34, 0], [0.33, 0.07], [0.3, 0.11], [0.2, 0.11]], 32), mat('#ffffff', 0.9, 0, { map: t.map }));
    tire.rotation.x = Math.PI / 2; w.add(tire);
    const alloy = mat('#c3c7cc', 0.22, 1);
    const barrel = mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.2, 24, 1, true), mat('#6d7277', 0.4, 1)); barrel.rotation.x = Math.PI / 2; w.add(barrel);
    const lip = mesh(new THREE.TorusGeometry(0.2, 0.012, 6, 28), alloy); lip.position.z = 0.095; w.add(lip);
    const hub = cyl(0.05, 0.055, 0.05, alloy, 16); hub.rotation.x = Math.PI / 2; hub.position.z = 0.08; w.add(hub);
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      const sp = capsule(0.018, 0.13, alloy, 6); sp.position.set(Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0.075); sp.rotation.z = a - Math.PI / 2; sp.scale.set(1.6, 1, 0.7); w.add(sp);
    }
    const disc = cyl(0.15, 0.15, 0.015, mat('#55585c', 0.5, 0.9), 24); disc.rotation.x = Math.PI / 2; disc.position.z = 0.01; w.add(disc);
    const caliper = rbox(0.08, 0.06, 0.05, 0.015, mat('#9a1a14', 0.4)); caliper.position.set(0.1, 0.08, 0.03); w.add(caliper);
    return w;
  };
  g.userData.wheels = [];
  for (const [x, z] of [[1.45, 0.83], [1.45, -0.83], [-1.4, 0.83], [-1.4, -0.83]]) {
    const w = wheel(); at(w, x, 0.34, z); if (z < 0) w.rotation.y = Math.PI; g.add(w); g.userData.wheels.push(w);
    const arch = mesh(new THREE.TorusGeometry(0.39, 0.035, 6, 22, Math.PI), trim); at(arch, x, 0.34, z * 1.03); g.add(arch);
  }
  // nose: shaped headlamps with reflectors, grille with chrome surround, black lower bumper, plates
  for (const z of [-0.58, 0.58]) {
    const housing = sphere(0.12, mat('#0c0e10', 0.1, 0.4), 16, 10); housing.scale.set(0.35, 0.55, 1.5); at(housing, 2.34, 0.67, z); g.add(housing);
    const refl = sphere(0.055, chromeT, 12, 8); refl.scale.set(0.4, 1, 1); at(refl, 2.36, 0.67, z + Math.sign(z) * 0.06); g.add(refl);
    const lamp = sphere(0.038, mat('#fffbe8', 0.1, 0, { emissive: '#fff3c8', emissiveIntensity: 0.9 }), 12, 8); at(lamp, 2.38, 0.67, z - Math.sign(z) * 0.05); g.add(lamp);
    const lens = sphere(0.12, new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: 0.9, roughness: 0.02, thickness: 0.02, transparent: true, opacity: 0.35 }), 16, 10); lens.scale.set(0.36, 0.56, 1.52); at(lens, 2.35, 0.67, z); g.add(lens);
    const tlh = sphere(0.12, mat('#7a0808', 0.15, 0.2, { emissive: '#ff1010', emissiveIntensity: 0.45 }), 16, 10); tlh.scale.set(0.3, 0.5, 1.6); at(tlh, -2.36, 0.72, z); g.add(tlh);
    const fog = cyl(0.035, 0.035, 0.02, mat('#f2f0e6', 0.1, 0, { emissive: '#fff', emissiveIntensity: 0.2 }), 12); at(fog, 2.36, 0.42, z * 1.05, 0, 0, Math.PI / 2); g.add(fog);
  }
  const grille = rbox(0.04, 0.16, 0.7, 0.04, mat('#0b0c0d', 0.4, 0.5)); at(grille, 2.36, 0.6, 0); g.add(grille);
  for (let k = 0; k < 4; k++) { const bar = capsule(0.006, 0.66, chromeT, 5); bar.rotation.x = Math.PI / 2; at(bar, 2.385, 0.54 + k * 0.04, 0); g.add(bar); }
  const surround = mesh(new THREE.TorusGeometry(0.36, 0.01, 5, 24), chromeT); surround.scale.set(0.01, 0.26, 1); at(surround, 2.38, 0.6, 0, 0, Math.PI / 2); surround.rotation.y = Math.PI / 2; g.add(surround);
  const fBump = rbox(0.12, 0.12, 1.72, 0.05, trim); at(fBump, 2.33, 0.38, 0); g.add(fBump);
  const rBump = rbox(0.12, 0.12, 1.72, 0.05, trim); at(rBump, -2.3, 0.4, 0); g.add(rBump);
  for (const [x, ry] of [[2.41, 0], [-2.39, Math.PI]]) {
    const plate = mesh(new THREE.PlaneGeometry(0.32, 0.16), new THREE.MeshStandardMaterial({ map: TX.label(['HRL 4417'], { bg: '#f4f2ea', fg: '#1a2a5a', border: '#1a2a5a', w: 256, h: 128 }), roughness: 0.4, metalness: 0.2 }));
    at(plate, x, 0.5, 0, 0, Math.PI / 2 + ry); g.add(plate);
  }
  const exhaust = cyl(0.03, 0.03, 0.12, chromeT, 12); at(exhaust, -2.35, 0.3, -0.5, 0, 0, Math.PI / 2); g.add(exhaust);
  const wipers = capsule(0.008, 0.5, trim, 5); at(wipers, 1.05, 0.95, -0.15, 0, 0.3, Math.PI / 2 - 0.15); g.add(wipers);
  const wipers2 = wipers.clone(); wipers2.position.z = 0.35; g.add(wipers2);
  const hood = new THREE.Group(); hood.position.set(0.95, 0.94, 0); g.add(hood);
  const hgeo = new THREE.CapsuleGeometry(0.62, 0.1, 6, 24); hgeo.rotateZ(Math.PI / 2); hgeo.scale(1.05, 0.06, 1.25);
  const hoodPanel = mesh(hgeo, paint); hoodPanel.position.set(0.65, 0, 0); hood.add(hoodPanel);
  const hoodUnder = rbox(1.2, 0.02, 1.5, 0.01, mat('#2a2c2e', 0.8)); hoodUnder.position.set(0.65, -0.03, 0); hood.add(hoodUnder);
  g.userData.hood = hood; g.userData.paint = paint;
  g.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
  groundShade(g);
  return g;
}

// Box ambulance: a van cab with a rounded patient module behind it, light bars, stripes and rear doors.
export function makeAmbulance() {
  const g = new THREE.Group();
  const wfl = TX.paintFlake();
  const white = new THREE.MeshPhysicalMaterial({ color: '#f4f4f2', roughness: 0.3, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08, normalMap: wfl.normalMap, normalScale: new THREE.Vector2(0.08, 0.08), roughnessMap: wfl.roughnessMap });
  const red = mat('#c3141b', 0.35, 0.2);
  const trim = mat('#16181b', 0.55, 0.1);
  const glassM = new THREE.MeshPhysicalMaterial({ color: '#0e1419', roughness: 0.04, metalness: 0.3, clearcoat: 1 });
  // cab profile
  const cab = new THREE.Shape();
  cab.moveTo(1.2, 0.4); cab.lineTo(3.1, 0.4); cab.quadraticCurveTo(3.3, 0.42, 3.3, 0.7); cab.lineTo(3.25, 1.15);
  cab.quadraticCurveTo(3.0, 1.25, 2.6, 1.35); cab.quadraticCurveTo(2.3, 2.1, 1.9, 2.15); cab.lineTo(1.2, 2.15);
  const cgeo = new THREE.ExtrudeGeometry(cab, { depth: 1.8, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 4, curveSegments: 16 });
  cgeo.translate(0, 0, -0.9); sculptBody(cgeo, { yMid: 1.0, yTop: 2.2, tumble: 0.06, xFront: 3.3, xBack: 1.0, taper: 0.05, halfW: 0.9 });
  g.add(mesh(cgeo, white));
  const ws = rbox(0.05, 0.7, 1.7, 0.06, glassM); at(ws, 2.3, 1.75, 0, 0, 0, 0.75); g.add(ws);
  for (const sz of [-1, 1]) { const sw = rbox(0.75, 0.5, 0.03, 0.05, glassM); at(sw, 1.75, 1.75, sz * 0.985); g.add(sw); }
  // patient module: big rounded box
  const mod = rbox(3.6, 2.35, 2.25, 0.14, white); at(mod, -0.6, 1.62, 0); g.add(mod);
  const chassis = rbox(5.0, 0.25, 1.5, 0.05, trim); at(chassis, 0.6, 0.45, 0); g.add(chassis);
  for (const sz of [-1, 1]) {
    const stripe = rbox(5.4, 0.22, 0.02, 0.01, red); at(stripe, 0.2, 1.0, sz * 1.13); g.add(stripe);
    const stripe2 = rbox(3.5, 0.06, 0.02, 0.01, red); at(stripe2, -0.6, 2.55, sz * 1.13); g.add(stripe2);
    const word = mesh(new THREE.PlaneGeometry(1.9, 0.38), new THREE.MeshStandardMaterial({ map: TX.label(['AMBULANCE'], { bg: '#f4f4f2', fg: '#c3141b', w: 512, h: 100 }), roughness: 0.4 }));
    at(word, -0.6, 1.6, sz * 1.131, 0, sz > 0 ? 0 : Math.PI); g.add(word);
    const star = mesh(new THREE.CircleGeometry(0.28, 6), mat('#1f56c3', 0.4)); at(star, -1.9, 1.6, sz * 1.132, 0, sz > 0 ? 0 : Math.PI); g.add(star);
    const sideDoor = rbox(0.9, 1.85, 0.02, 0.04, white); if (sz > 0) { at(sideDoor, 0.6, 1.4, 1.135); g.add(sideDoor); const win = rbox(0.6, 0.45, 0.02, 0.05, glassM); at(win, 0.6, 1.95, 1.14); g.add(win); }
    for (const [x, y] of [[1.05, 2.72], [-2.3, 2.72], [1.05, 0.9], [-2.3, 0.9]]) { const fl = rbox(0.04, 0.12, 0.25, 0.02, mat('#ff1a1a', 0.2, 0, { emissive: '#ff1010', emissiveIntensity: 2 }).clone()); at(fl, x, y, sz * 1.13); fl.rotation.y = Math.PI / 2; g.add(fl); (g.userData.flashers = g.userData.flashers || []).push(fl); }
    const mirror = rbox(0.06, 0.35, 0.16, 0.03, trim); at(mirror, 2.15, 1.65, sz * 1.15); g.add(mirror);
  }
  // rear doors with windows and grab bar
  for (const sz of [-1, 1]) { const d = rbox(0.03, 1.9, 1.05, 0.05, white); at(d, -2.42, 1.45, sz * 0.54); g.add(d); const w = rbox(0.02, 0.5, 0.6, 0.05, glassM); at(w, -2.44, 1.95, sz * 0.54); g.add(w); }
  const bar = capsule(0.018, 1.6, M.chrome, 8); at(bar, -2.48, 1.45, 0, Math.PI / 2); g.add(bar);
  const step = rbox(0.35, 0.05, 1.5, 0.015, mat('#a9aeb4', 0.35, 0.9)); at(step, -2.55, 0.5, 0); g.add(step);
  // roof light bars front and back
  for (const x of [1.05, -2.3]) for (let i = 0; i < 5; i++) {
    const c = i === 2 ? '#ffffff' : '#ff1515';
    const lens = rbox(0.2, 0.12, 0.34, 0.04, new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2, roughness: 0.15 }));
    at(lens, x, 2.86, -0.72 + i * 0.36); g.add(lens); g.userData.flashers.push(lens);
  }
  // headlights, grille, bumper
  for (const z of [-0.62, 0.62]) { const hl = sphere(0.1, mat('#fffbe8', 0.1, 0, { emissive: '#fff3c8', emissiveIntensity: 1.1 }), 14, 10); hl.scale.set(0.35, 0.7, 1.4); at(hl, 3.27, 0.95, z); g.add(hl); }
  const grille = rbox(0.04, 0.3, 1.0, 0.04, trim); at(grille, 3.28, 0.75, 0); g.add(grille);
  const bump = rbox(0.18, 0.2, 2.0, 0.06, trim); at(bump, 3.3, 0.45, 0); g.add(bump);
  // wheels (dual rears)
  const t = TX.tread();
  const wheel = () => {
    const w = new THREE.Group();
    const tire = mesh(lathe([[0.24, -0.13], [0.36, -0.13], [0.4, -0.08], [0.41, 0], [0.4, 0.08], [0.36, 0.13], [0.24, 0.13]], 30), mat('#ffffff', 0.9, 0, { map: t.map })); tire.rotation.x = Math.PI / 2; w.add(tire);
    const rim = mesh(lathe([[0, 0.1], [0.18, 0.11], [0.24, 0.13], [0.25, 0.13]], 22), mat('#c3c7cc', 0.25, 1)); rim.rotation.x = -Math.PI / 2; w.add(rim);
    return w;
  };
  for (const [x, z] of [[2.5, 0.92], [2.5, -0.92], [-1.4, 0.95], [-1.4, -0.95]]) { const w = wheel(); at(w, x, 0.41, z); if (z < 0) w.rotation.y = Math.PI; g.add(w); }
  g.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
  groundShade(g);
  return g;
}

// ---------------------------------------------------------------- furniture
export function makeSofa(color = '#6b5a4a', w = 2.0) {
  const g = new THREE.Group();
  const c = new THREE.Color(color);
  const ft = TX.fabric([c.r * 255 | 0, c.g * 255 | 0, c.b * 255 | 0], 61);
  const fab = mat('#ffffff', 0.95, 0, { physical: true, map: ft.map, normalMap: ft.normalMap, sheen: 0.6, sheenColor: new THREE.Color('#ffffff') });
  const base = softBox(w, 0.34, 0.9, 0.06, fab, 0.012, 3); at(base, 0, 0.27, 0); g.add(base);
  const back = softBox(w, 0.52, 0.22, 0.08, fab, 0.02, 4); at(back, 0, 0.64, -0.34, -0.12); g.add(back);
  for (const sx of [-1, 1]) {
    const arm = softBox(0.2, 0.3, 0.9, 0.06, fab, 0.012, 5 + sx); at(arm, sx * (w / 2 - 0.08), 0.5, 0); g.add(arm);
    // rolled arm top
    const roll = capsule(0.09, 0.78, fab, 14); roll.rotation.x = Math.PI / 2; at(roll, sx * (w / 2 - 0.05), 0.67, 0.02, Math.PI / 2); roll.scale.set(1.05, 1, 0.9); g.add(roll);
  }
  const n = Math.max(1, Math.round(w / 0.7));
  for (let i = 0; i < n; i++) {
    const cw = (w - 0.36) / n;
    const cush = softBox(cw - 0.015, 0.16, 0.68, 0.06, fab, 0.035, i + 7); at(cush, -w / 2 + 0.18 + cw * (i + 0.5), 0.52, 0.06); g.add(cush);
    const bc = softBox(cw - 0.03, 0.44, 0.17, 0.07, fab, 0.04, i + 11); at(bc, -w / 2 + 0.18 + cw * (i + 0.5), 0.78, -0.2, -0.17); g.add(bc);
  }
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const f = mesh(lathe([[0.0, 0], [0.018, 0], [0.025, 0.09], [0.0, 0.1]], 10), M.wood); at(f, x * (w / 2 - 0.1), 0.0, z * 0.36); g.add(f); }
  if (w > 1.3) {
    const pillow = softBox(0.4, 0.38, 0.1, 0.05, mat('#b7a17e', 0.95, 0, { physical: true, sheen: 0.5 }), 0.05, 21); at(pillow, -w / 2 + 0.4, 0.77, -0.05, -0.25, 0.3, 0.12); g.add(pillow);
    const throwB = softBox(0.6, 0.03, 0.5, 0.01, mat('#d8cdb4', 1, 0, { physical: true, sheen: 0.8 }), 0.01, 22); at(throwB, w / 2 - 0.55, 0.66, 0.1, 0.05, 0.4, -0.06); g.add(throwB);
  }
  return g;
}

export function makeCoffeeTable() {
  const g = new THREE.Group();
  const top = rbox(1.1, 0.05, 0.6, 0.02, mat('#5a3d27', 0.45)); at(top, 0, 0.42, 0); g.add(top);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const l = cyl(0.022, 0.018, 0.4, mat('#4a321f', 0.5), 10); at(l, x * 0.48, 0.2, z * 0.24); g.add(l); }
  const shelf = rbox(1.0, 0.03, 0.5, 0.012, mat('#5a3d27', 0.45)); at(shelf, 0, 0.12, 0); g.add(shelf);
  const mag = rbox(0.28, 0.015, 0.2, 0.005, mat('#8aa0b4', 0.7)); at(mag, 0.2, 0.455, 0.05, 0, 0.3); g.add(mag);
  const mug = mesh(lathe([[0, 0], [0.04, 0], [0.042, 0.09], [0.038, 0.09], [0.036, 0.01], [0, 0.01]], 16), mat('#e8e0d0', 0.3)); at(mug, -0.25, 0.445, -0.05); g.add(mug);
  return g;
}

export function makeTV() {
  const g = new THREE.Group();
  const stand = rbox(1.6, 0.5, 0.45, 0.04, mat('#2c2622', 0.5)); at(stand, 0, 0.25, 0); g.add(stand);
  for (const x of [-0.4, 0.4]) { const d = rbox(0.75, 0.38, 0.02, 0.01, mat('#3b332d', 0.45)); at(d, x, 0.25, 0.226); g.add(d); const k = sphere(0.015, M.chrome); at(k, x + (x > 0 ? -0.3 : 0.3), 0.25, 0.24); g.add(k); }
  const tv = rbox(1.3, 0.75, 0.05, 0.015, M.black); at(tv, 0, 0.95, -0.05); g.add(tv);
  const screen = mesh(new THREE.PlaneGeometry(1.24, 0.69), mat('#05070a', 0.08, 0.3)); at(screen, 0, 0.95, -0.02); g.add(screen);
  const foot = rbox(0.35, 0.03, 0.2, 0.01, M.black); at(foot, 0, 0.515, -0.05); g.add(foot);
  return g;
}

export function makeBookshelf() {
  const g = new THREE.Group();
  const wood = mat('#6b4a30', 0.55);
  for (const x of [-0.42, 0.42]) { const s = rbox(0.03, 1.8, 0.32, 0.01, wood); at(s, x, 0.9, 0); g.add(s); }
  for (let i = 0; i < 6; i++) { const sh = rbox(0.86, 0.025, 0.32, 0.008, wood); at(sh, 0, 0.02 + i * 0.355, 0); g.add(sh); }
  const back = rbox(0.86, 1.8, 0.01, 0.003, mat('#4a3424', 0.7)); at(back, 0, 0.9, -0.155); g.add(back);
  const r = TX.rng(9);
  const cols = ['#7a2a24', '#2d4a6b', '#c8b48a', '#3a5a3a', '#5a3a5a', '#bfae8a', '#222'];
  for (let i = 0; i < 5; i++) {
    let x = -0.39;
    while (x < 0.36) {
      const bw = 0.025 + r() * 0.03, bh = 0.2 + r() * 0.1;
      const b = rbox(bw, bh, 0.22, 0.005, mat(cols[(r() * cols.length) | 0], 0.7));
      at(b, x + bw / 2, 0.035 + i * 0.355 + bh / 2, 0.02, 0, 0, r() < 0.1 ? 0.2 : 0); g.add(b); x += bw + 0.003;
    }
  }
  return g;
}

export function makeBed(color = '#5c708a', w = 1.5) {
  const g = new THREE.Group();
  const wood = mat('#4e3a2a', 0.5);
  const frame = rbox(w + 0.08, 0.26, 2.1, 0.03, wood); at(frame, 0, 0.18, 0); g.add(frame);
  const head = new THREE.Shape(); head.moveTo(-(w + 0.08) / 2, 0); head.lineTo((w + 0.08) / 2, 0); head.lineTo((w + 0.08) / 2, 0.85); head.quadraticCurveTo(0, 1.12, -(w + 0.08) / 2, 0.85);
  const hg = new THREE.ExtrudeGeometry(head, { depth: 0.06, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 3, curveSegments: 16 });
  const hb = mesh(hg, wood); at(hb, 0, 0.1, -1.08); g.add(hb);
  for (const sx of [-1, 1]) { const post = mesh(lathe([[0.0, 0], [0.04, 0], [0.04, 0.95], [0.05, 1.0], [0.0, 1.06]], 12), wood); at(post, sx * (w / 2 + 0.04), 0.05, -1.05); g.add(post); }
  const matt = softBox(w, 0.24, 2.0, 0.08, mat('#e9e6df', 0.9), 0.012, 31); at(matt, 0, 0.44, 0); g.add(matt);
  // duvet that drapes over the sides, turned down at the top
  const dt = TX.fabric([0, 0, 0].map((_, k) => (new THREE.Color(color))['rgb'[k]] * 255 | 0), 77);
  const duvM = mat('#ffffff', 0.95, 0, { physical: true, map: dt.map, normalMap: dt.normalMap, sheen: 0.6 });
  const duvet = softBox(w + 0.1, 0.1, 1.45, 0.05, duvM, 0.03, 32); at(duvet, 0, 0.6, 0.3, 0.02); g.add(duvet);
  for (const sx of [-1, 1]) {
    const geo = new THREE.PlaneGeometry(1.45, 0.32, 24, 4); const p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) { const u = p.getX(k), v = p.getY(k); p.setZ(k, Math.sin(u * 9 + sx) * 0.018 * (0.5 - v / 0.32 + 0.5)); }
    geo.computeVertexNormals();
    const drape = mesh(geo, duvM.clone()); drape.material.side = THREE.DoubleSide; at(drape, sx * (w / 2 + 0.05), 0.45, 0.3, 0, sx * Math.PI / 2); g.add(drape);
  }
  const fold = softBox(w + 0.1, 0.09, 0.26, 0.04, mat('#f2efe8', 0.9), 0.03, 33); at(fold, 0, 0.62, -0.42); g.add(fold);
  for (const x of [-w / 4, w / 4]) { const p = softBox(Math.min(0.62, w / 2 - 0.08), 0.13, 0.4, 0.06, mat('#f5f3ee', 0.9, 0, { physical: true, sheen: 0.4 }), 0.05, 40 + x); at(p, w > 1.2 ? x : 0, 0.64, -0.75, -0.2); g.add(p); if (w <= 1.2) break; }
  return g;
}

export function makeDresser() {
  const g = new THREE.Group();
  const wood = mat('#7a5a3c', 0.5);
  const body = rbox(1.2, 0.85, 0.5, 0.025, wood); at(body, 0, 0.43, 0); g.add(body);
  for (let r = 0; r < 3; r++) for (const x of [-0.29, 0.29]) {
    const d = rbox(0.55, 0.24, 0.02, 0.01, mat('#86664a', 0.45)); at(d, x, 0.17 + r * 0.26, 0.255); g.add(d);
    const k = capsule(0.008, 0.08, M.chrome, 6); k.rotation.z = Math.PI / 2; at(k, x, 0.17 + r * 0.26, 0.275); g.add(k);
  }
  const lamp = makeLamp(); lamp.scale.setScalar(0.7); at(lamp, 0.4, 0.86, 0); g.add(lamp);
  return g;
}

export function makeLamp() {
  const g = new THREE.Group();
  const base = mesh(lathe([[0, 0], [0.09, 0], [0.1, 0.02], [0.05, 0.05], [0.07, 0.2], [0.04, 0.32], [0.012, 0.34], [0.012, 0.42]], 20), mat('#b79a6a', 0.3, 0.6)); g.add(base);
  const shade = mesh(new THREE.CylinderGeometry(0.1, 0.17, 0.22, 24, 1, true), mat('#efe6d2', 0.9, 0, { side: THREE.DoubleSide, emissive: '#6a5a3a', emissiveIntensity: 0.15 })); at(shade, 0, 0.5, 0); g.add(shade);
  return g;
}

export function makeKitchen(len = 3) {
  const g = new THREE.Group();
  const cab = mat('#e9e4da', 0.5), top = mat('#3d3a37', 0.25, 0.1, { physical: true, clearcoat: 0.8 });
  const base = rbox(len, 0.86, 0.6, 0.02, cab); at(base, 0, 0.43, 0); g.add(base);
  const counter = rbox(len + 0.04, 0.04, 0.64, 0.015, top); at(counter, 0, 0.88, 0.02); g.add(counter);
  const n = Math.round(len / 0.6);
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + 0.3 + i * (len / n);
    const door = rbox(len / n - 0.03, 0.62, 0.02, 0.01, mat('#f2eee6', 0.45)); at(door, x, 0.38, 0.305); g.add(door);
    const dr = rbox(len / n - 0.03, 0.14, 0.02, 0.01, mat('#f2eee6', 0.45)); at(dr, x, 0.78, 0.305); g.add(dr);
    const h = capsule(0.007, 0.1, M.chrome, 6); h.rotation.z = Math.PI / 2; at(h, x, 0.78, 0.325); g.add(h);
  }
  const upper = rbox(len, 0.7, 0.34, 0.02, cab); at(upper, 0, 1.85, -0.13); g.add(upper);
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + 0.3 + i * (len / n);
    const ud = rbox(len / n - 0.03, 0.64, 0.02, 0.01, mat('#f2eee6', 0.45)); at(ud, x, 1.85, 0.045); g.add(ud);
    const inset = rbox(len / n - 0.16, 0.5, 0.012, 0.006, mat('#ebe6dc', 0.45)); at(inset, x, 1.85, 0.058); g.add(inset);
    const uk = sphere(0.012, M.chrome); at(uk, x + (i % 2 ? -1 : 1) * (len / n / 2 - 0.06), 1.6, 0.065); g.add(uk);
    const inset2 = rbox(len / n - 0.16, 0.48, 0.012, 0.006, mat('#ebe6dc', 0.45)); at(inset2, x, 0.38, 0.318); g.add(inset2);
  }
  const back = rbox(len, 0.62, 0.015, 0.004, mat('#e8e4dc', 0.3, 0, { physical: true, clearcoat: 0.5 })); at(back, 0, 1.2, -0.29); g.add(back);
  for (let row = 0; row < 8; row++) { const line = rbox(len, 0.003, 0.003, 0.001, mat('#c8c2b6', 0.6)); at(line, 0, 0.92 + row * 0.075, -0.28); g.add(line); }
  // range hood over the stove
  const hood = mesh(lathe([[0.45, 0], [0.42, 0.06], [0.14, 0.3], [0.12, 0.7]], 4), mat('#c8cbcf', 0.25, 0.9)); hood.rotation.y = Math.PI / 4; hood.scale.set(1, 1, 0.75); at(hood, len / 2 + 0.33, 1.6, -0.08); hood.rotation.y = Math.PI / 4; g.add(hood);
  // stove at the end
  const stove = rbox(0.62, 0.9, 0.62, 0.02, mat('#d9dadc', 0.3, 0.7)); at(stove, len / 2 + 0.33, 0.45, 0); g.add(stove);
  const glassTop = rbox(0.6, 0.02, 0.6, 0.008, mat('#0c0c0e', 0.1, 0.2, { physical: true, clearcoat: 1 })); at(glassTop, len / 2 + 0.33, 0.91, 0); g.add(glassTop);
  for (const [dx, dz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) { const b = mesh(new THREE.TorusGeometry(0.07, 0.006, 6, 24), mat('#3a1a14', 0.3, 0, { emissive: '#ff3010', emissiveIntensity: 0.2 })); b.rotation.x = Math.PI / 2; at(b, len / 2 + 0.33 + dx, 0.925, dz); g.add(b); }
  const pan = mesh(lathe([[0, 0], [0.12, 0], [0.13, 0.05], [0.125, 0.05], [0.115, 0.008], [0, 0.008]], 20), mat('#2a2a2a', 0.4, 0.8)); at(pan, len / 2 + 0.19, 0.92, 0.14); g.add(pan);
  const ph = capsule(0.012, 0.16, M.black, 6); ph.rotation.z = Math.PI / 2; at(ph, len / 2 + 0.03, 0.96, 0.14); g.add(ph);
  // fridge at the other end
  const fridge = softBox(0.8, 1.8, 0.7, 0.06, mat('#d4d6d9', 0.22, 0.85, { physical: true, clearcoat: 0.6 }), 0.008, 9); at(fridge, -len / 2 - 0.42, 0.9, 0.05); g.add(fridge);
  for (let k = 0; k < 4; k++) { const mag = rbox(0.06, 0.05, 0.01, 0.004, mat(['#d8402a', '#2a6fd8', '#e6c21f', '#2ea84a'][k], 0.5)); at(mag, -len / 2 - 0.55 + k * 0.08, 1.45 - (k % 2) * 0.1, 0.41); g.add(mag); }
  const drawing = mesh(new THREE.PlaneGeometry(0.2, 0.15), new THREE.MeshStandardMaterial({ map: TX.painting(7), roughness: 0.8 })); at(drawing, -len / 2 - 0.5, 1.4, 0.402, 0, 0, 0.05); g.add(drawing);
  const fh = capsule(0.012, 0.5, M.chrome, 6); at(fh, -len / 2 - 0.12, 1.15, 0.42); g.add(fh);
  const seam = rbox(0.78, 0.01, 0.01, 0.003, M.black); at(seam, -len / 2 - 0.42, 1.25, 0.405); g.add(seam);
  // sink
  const sink = mesh(lathe([[0, 0], [0.22, 0], [0.24, 0.16]], 4), mat('#c0c4c8', 0.2, 1)); sink.rotation.y = Math.PI / 4; at(sink, -len / 4, 0.74, 0.02); sink.scale.set(1.4, 1, 1); g.add(sink);
  const faucet = mesh(new THREE.TorusGeometry(0.1, 0.012, 8, 16, Math.PI), M.chrome); at(faucet, -len / 4, 0.92, -0.2); g.add(faucet);
  return g;
}

export function makeTable() {
  const g = new THREE.Group();
  const top = mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.04, 40), mat('#6a4b31', 0.45)); at(top, 0, 0.75, 0); g.add(top);
  const ped = mesh(lathe([[0.3, 0], [0.32, 0.02], [0.08, 0.08], [0.05, 0.4], [0.07, 0.72], [0.0, 0.73]], 20), mat('#5a3e28', 0.5)); g.add(ped);
  for (let i = 0; i < 4; i++) { const ch = makeChair(); const a = i * Math.PI / 2 + 0.3; at(ch, Math.cos(a) * 0.75, 0, Math.sin(a) * 0.75, 0, -a - Math.PI / 2); g.add(ch); }
  return g;
}

export function makeChair() {
  const g = new THREE.Group();
  const w = mat('#5a3e28', 0.5);
  const seat = rbox(0.42, 0.04, 0.42, 0.015, w); at(seat, 0, 0.45, 0); g.add(seat);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const l = cyl(0.016, 0.014, 0.45, w, 8); at(l, x * 0.18, 0.225, z * 0.18); g.add(l); }
  for (const x of [-0.18, 0.18]) { const p = cyl(0.015, 0.015, 0.5, w, 8); at(p, x, 0.7, -0.19); g.add(p); }
  const rail = rbox(0.42, 0.1, 0.03, 0.012, w); at(rail, 0, 0.9, -0.19); g.add(rail);
  return g;
}

export function makeRug(w, d, color) {
  const m = rbox(w, 0.012, d, 0.005, mat(color, 1, 0, { physical: true, sheen: 0.7 }), 2); m.position.y = 0.006; return m;
}

export function makeToys() {
  const g = new THREE.Group();
  const bear = new THREE.Group();
  const fur = mat('#8a5a34', 1, 0, { physical: true, sheen: 1, sheenColor: new THREE.Color('#d0a070') });
  const b = sphere(0.09, fur); b.scale.set(1, 1.2, 0.9); b.position.y = 0.1; bear.add(b);
  const h = sphere(0.065, fur); h.position.y = 0.25; bear.add(h);
  for (const s of [-1, 1]) { const e = sphere(0.025, fur); at(e, s * 0.05, 0.3, 0); bear.add(e); }
  g.add(bear);
  const ball = sphere(0.1, mat('#d8402a', 0.4, 0, { physical: true, clearcoat: 0.6 })); at(ball, 0.4, 0.1, 0.2); g.add(ball);
  return g;
}

// ---------------------------------------------------------------- doors and windows
// Door leaf on a hinge group. Returns {group, leaf, hinge}. width default 0.9.
export function makeDoor(opts = {}) {
  const o = Object.assign({ w: 0.92, h: 2.05, color: '#f1ede4', exterior: false, wall: 0.16 }, opts);
  const g = new THREE.Group();
  const trim = mat('#f4f1ea', 0.5);
  for (const sx of [-1, 1]) { const j = rbox(0.08, o.h + 0.06, o.wall + 0.04, 0.015, trim); at(j, sx * (o.w / 2 + 0.04), o.h / 2, 0); g.add(j); }
  const head = rbox(o.w + 0.24, 0.1, o.wall + 0.04, 0.015, trim); at(head, 0, o.h + 0.05, 0); g.add(head);
  const hinge = new THREE.Group(); hinge.position.set(-o.w / 2, 0, 0); g.add(hinge);
  const leafMat = o.exterior ? mat(o.color, 0.35, 0.1, { physical: true, clearcoat: 0.7 }) : mat(o.color, 0.55);
  const leaf = new THREE.Group(); leaf.position.set(o.w / 2, 0, 0); hinge.add(leaf);
  const slab = rbox(o.w - 0.02, o.h - 0.02, 0.045, 0.012, leafMat); slab.position.y = o.h / 2; leaf.add(slab);
  // raised panels
  for (const [py, ph] of [[0.55, 0.75], [1.45, 0.75]]) for (const px of [-0.2, 0.2]) {
    for (const sz of [-1, 1]) { const p = rbox(0.3, ph, 0.02, 0.02, leafMat); at(p, px * (o.w / 0.92), py * (o.h / 2.05), sz * 0.025); leaf.add(p); }
  }
  for (const sz of [-1, 1]) {
    const knob = sphere(0.032, mat('#b89a5c', 0.25, 1)); at(knob, o.w / 2 - 0.09, 1.0, sz * 0.06); leaf.add(knob);
    const rose = cyl(0.03, 0.03, 0.02, mat('#b89a5c', 0.25, 1), 16); rose.rotation.x = Math.PI / 2; at(rose, o.w / 2 - 0.09, 1.0, sz * 0.03); leaf.add(rose);
    if (o.exterior) { const db = cyl(0.025, 0.025, 0.02, mat('#b89a5c', 0.25, 1), 16); db.rotation.x = Math.PI / 2; at(db, o.w / 2 - 0.09, 1.2, sz * 0.032); leaf.add(db); }
  }
  if (o.exterior) {
    // brass kick plate, peephole, mail slot and a threshold
    const brass = mat('#b8975a', 0.28, 1);
    const kick = rbox(o.w - 0.1, 0.2, 0.004, 0.002, brass); at(kick, 0, 0.12, 0.026); leaf.add(kick);
    const peep = cyl(0.009, 0.009, 0.01, brass, 12); peep.rotation.x = Math.PI / 2; at(peep, 0, 1.55, 0.026); leaf.add(peep);
    const slot = rbox(0.28, 0.06, 0.006, 0.004, brass); at(slot, 0, 0.92, 0.026); leaf.add(slot);
    const thr = rbox(o.w + 0.04, 0.02, o.wall + 0.06, 0.005, mat('#8a7a5a', 0.4, 0.6)); at(thr, 0, 0.01, 0); g.add(thr);
  }
  g.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
  return { group: g, leaf, hinge, slab };
}

export function makeWindow(w = 1.1, h = 1.2, opts = {}) {
  const g = new THREE.Group();
  const frame = mat(opts.frame || '#f4f1ea', 0.45);
  const depth = opts.wall || 0.18;
  for (const sx of [-1, 1]) { const s = rbox(0.06, h, depth, 0.012, frame); at(s, sx * (w / 2), 0, 0); g.add(s); }
  for (const sy of [-1, 1]) { const s = rbox(w + 0.06, 0.06, depth, 0.012, frame); at(s, 0, sy * (h / 2), 0); g.add(s); }
  const mid = rbox(w, 0.04, 0.06, 0.01, frame); g.add(mid);
  // muntins split each sash into panes, and a head casing caps the window outside
  const mun = mat(opts.frame || '#f4f1ea', 0.45);
  for (const fx of [-1 / 6, 1 / 6]) { const m = rbox(0.022, h - 0.06, 0.03, 0.006, mun); at(m, fx * w * 1.5 / 1.5, 0, 0.02); m.position.x = fx * w; g.add(m); }
  const head = rbox(w + 0.22, 0.09, 0.05, 0.015, frame); at(head, 0, h / 2 + 0.07, depth / 2 + 0.02); g.add(head);
  for (const sx of [-1, 1]) { const cas = rbox(0.08, h + 0.06, 0.03, 0.01, frame); at(cas, sx * (w / 2 + 0.07), 0, depth / 2 + 0.012); g.add(cas); }
  const sill = rbox(w + 0.2, 0.04, depth + 0.1, 0.012, frame); at(sill, 0, -h / 2 - 0.03, 0.04); g.add(sill);
  const glassMat = opts.dark
    ? new THREE.MeshPhysicalMaterial({ color: '#1c140e', roughness: 0.25, metalness: 0, transparent: true, opacity: 0.92, clearcoat: 1 })
    : new THREE.MeshPhysicalMaterial({ color: '#9fb4c2', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.28, clearcoat: 1 });
  const glass = mesh(new THREE.PlaneGeometry(w - 0.04, h - 0.04), glassMat, false); g.add(glass);
  g.userData.glass = glass;
  // the two sashes: rails and stiles set at different depths, a lock on the meeting rail, lift handles
  for (const [sy, sz] of [[h / 4, -0.025], [-h / 4, 0.025]]) {
    for (const yy of [-1, 1]) { const rl = rbox(w - 0.04, yy === -1 && sy < 0 ? 0.07 : 0.045, 0.035, 0.008, frame); at(rl, 0, sy + yy * (h / 4 - 0.03), sz); g.add(rl); }
    for (const xx of [-1, 1]) { const st = rbox(0.045, h / 2 - 0.04, 0.035, 0.008, frame); at(st, xx * (w / 2 - 0.045), sy, sz); g.add(st); }
  }
  const brass = mat('#b8975a', 0.3, 1);
  const lock = rbox(0.06, 0.012, 0.03, 0.004, brass); at(lock, 0, 0.025, 0.04); g.add(lock);
  for (const sx of [-0.25, 0.25]) { const lift = mesh(new THREE.TorusGeometry(0.012, 0.003, 4, 10, Math.PI), brass); at(lift, sx * w, -h / 2 + 0.07, 0.05); lift.rotation.z = Math.PI; g.add(lift); }
  // blinds half drawn, or curtains, behind the glass
  if (opts.blinds) {
    const slatM = mat('#e9e4d8', 0.6); const drop = (h - 0.1) * opts.blinds, n = Math.floor(drop / 0.035);
    const slatGeo = new THREE.BoxGeometry(w - 0.12, 0.004, 0.03);
    const slats = new THREE.InstancedMesh(slatGeo, slatM, Math.max(1, n)); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0, 0));
    for (let k = 0; k < n; k++) { m4.compose(new THREE.Vector3(0, h / 2 - 0.06 - k * 0.035, -depth / 2 - 0.02), q, new THREE.Vector3(1, 1, 1)); slats.setMatrixAt(k, m4); }
    g.add(slats);
    const rail = rbox(w - 0.1, 0.03, 0.04, 0.008, slatM); at(rail, 0, h / 2 - 0.05 - drop, -depth / 2 - 0.02); g.add(rail);
  }
  if (opts.curtains) { const cu = makeCurtains(w + 0.1, h + 0.1, ['#b9a487', '#8a9aa8', '#a88a7a', '#d8d0c0'][Math.floor((w * 100 + h * 37) % 4)]); cu.position.set(0, -0.05, -depth / 2 - 0.07); g.add(cu); }
  return g;
}

// ---------------------------------------------------------------- interior detail
// Pair of curtain panels on a rod, gathered into soft folds.
export function makeCurtains(w = 1.4, h = 1.8, color = '#b9a487') {
  const g = new THREE.Group();
  const cm = mat(color, 0.95, 0, { physical: true, sheen: 0.7, sheenColor: new THREE.Color('#ffffff'), side: THREE.DoubleSide });
  for (const sx of [-1, 1]) {
    const pw = w * 0.32;
    const geo = new THREE.PlaneGeometry(pw, h, 28, 10); const p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const u = p.getX(k), v = p.getY(k);
      const gather = 1 - (v + h / 2) / h * 0.15; // fuller at the bottom
      p.setZ(k, Math.sin((u / pw) * Math.PI * 7) * 0.035 * gather + 0.04);
    }
    geo.computeVertexNormals();
    const c = mesh(geo, cm); at(c, sx * (w / 2 - pw / 2 + 0.12), -h / 2, 0); g.add(c);
  }
  const rod = capsule(0.012, w + 0.3, M.chrome, 8); rod.rotation.z = Math.PI / 2; rod.position.set(0, 0.03, 0.04); g.add(rod);
  for (const sx of [-1, 1]) { const fin = sphere(0.025, M.chrome); at(fin, sx * (w / 2 + 0.17), 0.03, 0.04); g.add(fin); }
  return g;
}
// Framed picture.
export function makeFrame(w = 0.6, h = 0.45, seed = 1) {
  const g = new THREE.Group();
  const fm = mat(['#3a2a1c', '#d8c9a8', '#1a1a1a'][seed % 3], 0.5, seed % 3 === 1 ? 0.5 : 0);
  for (const sx of [-1, 1]) { const s = rbox(0.04, h + 0.04, 0.03, 0.008, fm); at(s, sx * w / 2, 0, 0); g.add(s); }
  for (const sy of [-1, 1]) { const s = rbox(w + 0.04, 0.04, 0.03, 0.008, fm); at(s, 0, sy * h / 2, 0); g.add(s); }
  const matB = mesh(new THREE.PlaneGeometry(w, h), mat('#f2efe6', 0.9)); matB.position.z = -0.005; g.add(matB);
  const art = mesh(new THREE.PlaneGeometry(w - 0.1, h - 0.1), new THREE.MeshStandardMaterial({ map: TX.painting(seed), roughness: 0.6 })); art.position.z = 0.002; g.add(art);
  return g;
}
// Ceiling smoke alarm with a status light; returns {group, led}.
export function makeSmokeAlarm() {
  const g = new THREE.Group();
  const body = mesh(lathe([[0, -0.045], [0.06, -0.045], [0.07, -0.03], [0.075, 0]], 24), mat('#f2f2ee', 0.5)); g.add(body);
  for (let k = 1; k <= 3; k++) { const r = mesh(new THREE.TorusGeometry(0.018 * k, 0.002, 4, 20), mat('#d8d8d2', 0.5)); r.rotation.x = Math.PI / 2; r.position.y = -0.046; g.add(r); }
  const led = sphere(0.005, new THREE.MeshStandardMaterial({ color: '#ff2a1a', emissive: '#ff2a1a', emissiveIntensity: 0 })); at(led, 0.04, -0.047, 0); g.add(led);
  return { group: g, led };
}
// Ceiling fan with light kit; returns {group, blades}.
export function makeCeilingFan() {
  const g = new THREE.Group();
  const metal = mat('#8a7a62', 0.35, 0.8);
  const rod = cyl(0.012, 0.012, 0.25, metal, 8); rod.position.y = -0.125; g.add(rod);
  const canopy = mesh(lathe([[0, -0.06], [0.07, -0.02], [0.075, 0]], 18), metal); g.add(canopy);
  const motor = mesh(lathe([[0, -0.42], [0.08, -0.4], [0.11, -0.33], [0.1, -0.26], [0, -0.24]], 22), metal); g.add(motor);
  const blades = new THREE.Group(); blades.position.y = -0.34; g.add(blades);
  for (let i = 0; i < 5; i++) {
    const arm = rbox(0.18, 0.012, 0.04, 0.005, metal); arm.position.x = 0.16; const bl = softBox(0.55, 0.012, 0.13, 0.005, mat('#5a3e28', 0.5), 0.002, i); bl.position.x = 0.5; bl.rotation.x = 0.12;
    const holder = new THREE.Group(); holder.add(arm); holder.add(bl); holder.rotation.y = i / 5 * Math.PI * 2; blades.add(holder);
  }
  const bowl = mesh(lathe([[0, -0.55], [0.08, -0.52], [0.11, -0.45], [0.1, -0.42]], 20), mat('#f2ead8', 0.3, 0, { emissive: '#ffe0a8', emissiveIntensity: 0.6, transparent: true, opacity: 0.92 })); g.add(bowl);
  return { group: g, blades };
}
// Wall plate for an outlet (kind 'outlet') or a light switch.
export function makeWallPlate(kind = 'outlet') {
  const g = new THREE.Group();
  const plate = rbox(0.07, 0.115, 0.008, 0.003, mat('#f2f0ea', 0.4)); g.add(plate);
  if (kind === 'outlet') for (const y of [-0.025, 0.025]) { const f = rbox(0.035, 0.035, 0.006, 0.01, mat('#ece9e2', 0.4)); at(f, 0, y, 0.005); g.add(f); for (const x of [-0.006, 0.006]) { const sl = rbox(0.002, 0.008, 0.003, 0.0005, M.black); at(sl, x, y + 0.004, 0.009); g.add(sl); } }
  else { const t = rbox(0.012, 0.025, 0.012, 0.004, mat('#ece9e2', 0.4)); at(t, 0, 0.004, 0.008, -0.3); g.add(t); }
  return g;
}

// ---------------------------------------------------------------- fire station pieces
// A firefighter's gear as it hangs in the station: coat on a hook with the sleeves down,
// pants pushed down over the boots, helmet on the shelf, air pack on its bracket.
export function makeGearSet(helmetColor = '#151515', seed = 1) {
  const g = new THREE.Group();
  const tm = M.turnout;
  // coat: hollow shell with collar, hanging from the hook
  const coat = mesh(lathe([[0.18, 0], [0.2, 0.1], [0.19, 0.35], [0.17, 0.55], [0.1, 0.66], [0.07, 0.7]], 22), tm);
  coat.material = tm; coat.scale.set(0.62, 1, 1); coat.position.y = 0.95; g.add(coat);
  for (const y of [0.08, 0.36]) { const b = mesh(new THREE.TorusGeometry(0.192, 0.014, 6, 26), M.reflect); b.rotation.x = Math.PI / 2; b.scale.set(0.62, 1, 1); b.position.y = 0.95 + y; g.add(b); }
  const flap = rbox(0.03, 0.62, 0.06, 0.01, tm); at(flap, 0.12, 1.25, 0.0); g.add(flap);
  for (const sz of [-1, 1]) {
    const sl = capsule(0.055, 0.5, tm, 10); at(sl, 0.02, 1.32, sz * 0.2, sz * 0.12); g.add(sl);
    for (const [y, m] of [[1.12, M.reflect], [1.105, M.silverTape], [1.09, M.reflect]]) { const bnd = mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.014, 14, 1, true), m); at(bnd, 0.02 + 0.0, y, sz * 0.225, sz * 0.12); g.add(bnd); }
    const cuff = mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 14), mat('#2a2622', 0.9)); cuff.rotation.x = Math.PI / 2; at(cuff, 0.02, 1.04, sz * 0.23); g.add(cuff);
  }
  const hook = mesh(new THREE.TorusGeometry(0.04, 0.008, 6, 12, Math.PI * 1.4), M.chrome); at(hook, -0.08, 1.68, 0, 0, Math.PI / 2); g.add(hook);
  // pants bunkered down around the boots, suspenders hanging out
  for (const sz of [-0.12, 0.12]) {
    const boot = mesh(lathe([[0.0, 0], [0.06, 0], [0.065, 0.04], [0.06, 0.32], [0.065, 0.36], [0.0, 0.37]], 16), M.rubber); at(boot, 0.25, 0, sz); g.add(boot);
    const toe = sphere(0.06, M.rubber, 12, 8); toe.scale.set(1.6, 0.7, 1); at(toe, 0.33, 0.05, sz); g.add(toe);
    const bunch = mesh(lathe([[0.0, 0.2], [0.11, 0.22], [0.13, 0.3], [0.12, 0.4], [0.135, 0.48], [0.11, 0.56], [0.0, 0.58]], 16), tm); at(bunch, 0.25, 0, sz); g.add(bunch);
    for (const [y, m] of [[0.34, M.reflect], [0.36, M.silverTape], [0.38, M.reflect]]) { const bnd = mesh(new THREE.CylinderGeometry(0.128, 0.13, 0.014, 16, 1, true), m); at(bnd, 0.25, y, sz); g.add(bnd); }
  }
  const sus = mesh(new THREE.TorusGeometry(0.16, 0.012, 5, 18, Math.PI), mat('#b3261e', 0.7)); at(sus, 0.3, 0.6, 0, 0, Math.PI / 2, Math.PI); g.add(sus);
  // helmet on the shelf and the air pack on its bracket
  const helm = makeHelmet(helmetColor); helm.position.set(0.15, 2.0, 0); helm.rotation.y = -Math.PI / 2; g.add(helm);
  const pack = new THREE.Group();
  const plate = softBox(0.06, 0.55, 0.3, 0.02, mat('#202224', 0.5), 0.004, seed); pack.add(plate);
  const bottle = capsule(0.085, 0.45, mat('#2c2f33', 0.3, 0.65, { physical: true, clearcoat: 0.6 }), 16); at(bottle, 0.1, 0, 0); pack.add(bottle);
  const valve = cyl(0.025, 0.025, 0.06, M.chrome, 10); at(valve, 0.1, -0.31, 0); pack.add(valve);
  for (const sz of [-0.11, 0.11]) { const strap = mesh(new THREE.TorusGeometry(0.2, 0.014, 5, 16, Math.PI), M.black); at(strap, -0.02, 0.1, sz, 0, Math.PI / 2, 0); strap.scale.set(1, 1.3, 1); pack.add(strap); }
  const mask = sphere(0.08, mat('#1a1a1a', 0.5), 14, 10); mask.scale.set(0.7, 1.1, 0.9); at(mask, 0.12, -0.42, 0.12); pack.add(mask);
  const lensM = sphere(0.075, new THREE.MeshPhysicalMaterial({ color: '#cfd8de', transmission: 0.7, roughness: 0.05, transparent: true, opacity: 0.5 }), 14, 10); lensM.scale.set(0.5, 1.0, 0.85); at(lensM, 0.16, -0.41, 0.12); pack.add(lensM);
  pack.position.set(0.2, 1.4, 0.48); g.add(pack);
  const name = mesh(new THREE.PlaneGeometry(0.3, 0.08), new THREE.MeshStandardMaterial({ map: TX.label([['PROBIE', 'ORTIZ', 'KANE', 'BELL', 'NOVAK', 'DAWES'][seed % 6]], { bg: '#e8e2d0', fg: '#1a1a1a', w: 256, h: 64 }), roughness: 0.6 }));
  at(name, 0.36, 2.25, 0, 0, Math.PI / 2); g.add(name);
  g.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
  return g;
}
// Sectional overhead door, mostly raised, with window panels; for station bays.
export function makeBayDoor(w = 4.2, h = 4.4, open = 0.8) {
  const g = new THREE.Group();
  const panelM = mat('#d8dadc', 0.4, 0.6);
  const n = 5, ph = h / n, shown = Math.max(1, Math.round(n * (1 - open)));
  for (let i = 0; i < shown; i++) {
    const p = rbox(w, ph - 0.02, 0.05, 0.015, panelM); at(p, 0, h - ph * (i + 0.5), 0); g.add(p);
    if (i === shown - 1) for (let k = 0; k < 4; k++) { const win = rbox(w / 5, ph * 0.45, 0.02, 0.01, mat('#9fb4c2', 0.05, 0.1, { emissive: '#dfe8ee', emissiveIntensity: 0.5 })); at(win, -w / 2 + w / 5 * (k + 0.75), h - ph * (i + 0.5), 0.03); g.add(win); }
  }
  for (const sx of [-1, 1]) { const track = rbox(0.06, h + 0.2, 0.08, 0.01, mat('#7a7e83', 0.4, 0.8)); at(track, sx * (w / 2 + 0.05), h / 2, 0); g.add(track); }
  return g;
}
// Exhaust extraction hose hanging from a ceiling rail down to an engine tailpipe.
export function makeExhaustHose(len = 4) {
  const g = new THREE.Group();
  const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.2, -len * 0.4, 0.1), new THREE.Vector3(0.1, -len * 0.75, 0.3), new THREE.Vector3(0, -len, 0.6)];
  const tube = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.08, 12), mat('#b3261e', 0.7, 0, { map: TX.hoseJacket().map }));
  g.add(tube);
  for (let k = 0; k < 14; k++) { const r = mesh(new THREE.TorusGeometry(0.083, 0.007, 4, 14), mat('#1a1a1a', 0.7)); const p = new THREE.CatmullRomCurve3(pts).getPoint(k / 14); r.position.copy(p); r.rotation.x = Math.PI / 2; g.add(r); }
  const nozzle = mesh(lathe([[0.08, -0.15], [0.1, -0.05], [0.08, 0.0]], 14), mat('#2a2a2a', 0.5, 0.4)); nozzle.position.copy(pts[3]); g.add(nozzle);
  return g;
}
// Wall-mounted fire extinguisher.
export function makeExtinguisher() {
  const g = new THREE.Group();
  const body = mesh(lathe([[0.0, 0], [0.075, 0], [0.08, 0.04], [0.08, 0.42], [0.06, 0.48], [0.02, 0.5], [0.0, 0.51]], 18), mat('#c3141b', 0.3, 0.3, { physical: true, clearcoat: 0.8 })); g.add(body);
  const head = rbox(0.06, 0.06, 0.12, 0.01, M.chrome); at(head, 0, 0.54, 0.02); g.add(head);
  const hose = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.52, 0.06), new THREE.Vector3(0.05, 0.4, 0.1), new THREE.Vector3(0.08, 0.15, 0.09)]), 12, 0.01, 6), M.black); g.add(hose);
  const tag = rbox(0.05, 0.07, 0.003, 0.002, mat('#f2e8a0', 0.6)); at(tag, 0.04, 0.5, 0.08); g.add(tag);
  return g;
}

// ---------------------------------------------------------------- house exterior pieces
// Louvered shutter.
export function makeShutter(h = 1.3, w = 0.42, color = '#2c3a33') {
  const g = new THREE.Group(); const m = mat(color, 0.55);
  for (const sx of [-1, 1]) { const st = rbox(0.06, h, 0.035, 0.01, m); at(st, sx * (w / 2 - 0.03), 0, 0); g.add(st); }
  for (const sy of [-1, 0, 1]) { const r = rbox(w, 0.06, 0.035, 0.01, m); at(r, 0, sy * (h / 2 - 0.03), 0); g.add(r); }
  const n = Math.floor(h / 0.055);
  for (let i = 0; i < n; i++) { const l = rbox(w - 0.1, 0.045, 0.012, 0.005, m); at(l, 0, -h / 2 + 0.06 + i * ((h - 0.12) / n), 0, -0.6); g.add(l); }
  return g;
}
// Outdoor AC condenser: round-cornered cabinet with coil fins, top fan grille and service panel.
export function makeCondenser() {
  const g = new THREE.Group();
  const cab = mat('#cfd2cc', 0.5, 0.3);
  const pad = rbox(0.95, 0.08, 0.95, 0.02, mat('#9a968c', 0.9)); at(pad, 0, 0.04, 0); g.add(pad);
  const body = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.72, 4, 1, true), mat('#4a4e50', 0.6, 0.6)); body.rotation.y = Math.PI / 4; body.position.y = 0.48; g.add(body);
  for (let i = 0; i < 4; i++) { const post = capsule(0.035, 0.7, cab, 8); const a = i / 4 * Math.PI * 2 + Math.PI / 4; at(post, Math.cos(a) * 0.42, 0.48, Math.sin(a) * 0.42); g.add(post); }
  for (let k = 0; k < 14; k++) { const ring = mesh(new THREE.TorusGeometry(0.43, 0.004, 4, 4), cab); ring.rotation.set(Math.PI / 2, 0, Math.PI / 4); ring.position.y = 0.16 + k * 0.047; g.add(ring); }
  const top = rbox(0.66, 0.05, 0.66, 0.025, cab); at(top, 0, 0.86, 0); g.add(top);
  const grille = mesh(new THREE.CircleGeometry(0.26, 28), mat('#151617', 0.6)); at(grille, 0, 0.89, 0, -Math.PI / 2); g.add(grille);
  for (let k = 1; k <= 4; k++) { const r = mesh(new THREE.TorusGeometry(0.065 * k, 0.004, 4, 28), mat('#2a2b2c', 0.5, 0.5)); r.rotation.x = Math.PI / 2; r.position.y = 0.895; g.add(r); }
  const hubC = cyl(0.04, 0.04, 0.03, mat('#2a2b2c', 0.5, 0.5), 14); hubC.position.y = 0.9; g.add(hubC);
  const panel = rbox(0.22, 0.32, 0.02, 0.01, cab); at(panel, 0.18, 0.6, 0.305, 0, Math.PI / 4); g.add(panel);
  const lines = capsule(0.018, 0.5, mat('#1a1a1a', 0.8), 6); at(lines, -0.25, 0.45, -0.3, 0, 0, 0.1); g.add(lines);
  const disc = rbox(0.18, 0.26, 0.08, 0.015, mat('#8d9196', 0.5, 0.5)); at(disc, -0.25, 1.0, -0.45); g.add(disc);
  return g;
}
// Electric meter and its round glass.
export function makeMeter() {
  const g = new THREE.Group();
  const base = rbox(0.28, 0.4, 0.1, 0.03, mat('#8d9196', 0.45, 0.6)); g.add(base);
  const glass = mesh(lathe([[0, 0.12], [0.09, 0.11], [0.1, 0.05], [0.1, 0]], 18), new THREE.MeshPhysicalMaterial({ color: '#e8eef2', transmission: 0.8, roughness: 0.05, transparent: true, opacity: 0.5 }));
  glass.rotation.x = Math.PI / 2; at(glass, 0, 0.03, 0.05); glass.rotation.x = Math.PI / 2; g.add(glass);
  const conduit = capsule(0.025, 0.9, mat('#8d9196', 0.45, 0.6), 8); at(conduit, 0, -0.65, 0); g.add(conduit);
  return g;
}
// Brick chimney with a flue cap.
export function makeChimney(h = 2.2) {
  const g = new THREE.Group();
  const b = TX.brick();
  const bm = mat('#ffffff', 0.85, 0, { map: b.map, normalMap: b.normalMap });
  const stack = rbox(0.7, h, 0.6, 0.02, bm); stack.position.y = h / 2; g.add(stack);
  const crown = rbox(0.82, 0.08, 0.72, 0.02, mat('#8a8780', 0.85)); crown.position.y = h + 0.04; g.add(crown);
  const flue = cyl(0.1, 0.1, 0.25, mat('#6a6e72', 0.5, 0.6), 14); flue.position.y = h + 0.2; g.add(flue);
  const cap = mesh(new THREE.ConeGeometry(0.2, 0.08, 16), mat('#4a4e52', 0.5, 0.7)); cap.position.y = h + 0.38; g.add(cap);
  return g;
}

// ---------------------------------------------------------------- outdoor props
export function makeHydrant() {
  const g = new THREE.Group();
  const y = mat('#d9b21c', 0.4, 0.3, { physical: true, clearcoat: 0.6 });
  const body = mesh(lathe([[0, 0], [0.16, 0], [0.16, 0.06], [0.12, 0.08], [0.11, 0.55], [0.13, 0.58], [0.13, 0.62], [0.1, 0.66], [0.04, 0.78], [0, 0.8]], 24), y); g.add(body);
  for (const a of [0, Math.PI / 2, -Math.PI / 2]) {
    const port = cyl(0.05, 0.05, 0.12, y, 16); port.rotation.z = Math.PI / 2; port.rotation.y = a; at(port, Math.cos(a) * 0.12, 0.42, -Math.sin(a) * 0.12); port.rotation.set(0, a, Math.PI / 2); g.add(port);
    const cap = cyl(0.06, 0.06, 0.04, mat('#c0141c', 0.4), 6); at(cap, Math.cos(a) * 0.19, 0.42, -Math.sin(a) * 0.19); cap.rotation.set(0, a, Math.PI / 2); g.add(cap);
  }
  const nut = cyl(0.03, 0.03, 0.05, mat('#c0141c', 0.4), 5); nut.position.y = 0.82; g.add(nut);
  g.traverse(c => { if (c.isMesh) c.castShadow = true; });
  return g;
}

export function makeCone() {
  const g = new THREE.Group();
  const c = mesh(lathe([[0, 0.02], [0.17, 0.02], [0.16, 0.04], [0.03, 0.69], [0, 0.7]], 20), mat('#ff5a14', 0.5)); g.add(c);
  const band = mesh(lathe([[0.1, 0.3], [0.08, 0.42]], 20), mat('#eeeeee', 0.3, 0.2, { emissive: '#333', side: THREE.DoubleSide })); g.add(band);
  const base = rbox(0.4, 0.03, 0.4, 0.04, mat('#222', 0.8)); base.position.y = 0.015; g.add(base);
  return g;
}

export function makePallets(n = 6) {
  const g = new THREE.Group();
  const w = mat('#8a6a46', 0.85);
  for (let i = 0; i < n; i++) {
    const p = new THREE.Group();
    for (let k = 0; k < 5; k++) { const b = rbox(1.1, 0.025, 0.14, 0.008, w); at(b, 0, 0.11, -0.45 + k * 0.225); p.add(b); }
    for (const z of [-0.45, 0, 0.45]) { const b = rbox(1.1, 0.09, 0.1, 0.01, w); at(b, 0, 0.05, z); p.add(b); }
    p.position.y = i * 0.13; p.rotation.y = (i % 2) * 0.08 - 0.04; g.add(p);
  }
  return g;
}

export function makeBurnPan() {
  const g = new THREE.Group();
  const pan = mesh(lathe([[0, 0.02], [1.3, 0.02], [1.35, 0.25], [1.4, 0.25], [1.35, 0.0], [0, 0]], 40), mat('#3a3633', 0.6, 0.7, { side: THREE.DoubleSide })); g.add(pan);
  const sootM = mat('#141210', 1); const soot = mesh(new THREE.CircleGeometry(1.3, 32), sootM); soot.rotation.x = -Math.PI / 2; soot.position.y = 0.04; g.add(soot);
  return g;
}

export function makeDumpster() {
  const g = new THREE.Group();
  const green = mat('#24533a', 0.55, 0.3);
  const shape = new THREE.Shape();
  shape.moveTo(-1, 0.15); shape.lineTo(1, 0.15); shape.lineTo(1.1, 1.3); shape.lineTo(-1.1, 1.3); shape.lineTo(-1, 0.15);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.3, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 });
  geo.translate(0, 0, -0.65);
  g.add(mesh(geo, green));
  const lid = rbox(2.25, 0.06, 0.7, 0.03, mat('#1c1c1c', 0.6)); at(lid, 0, 1.36, -0.35, -0.12); g.add(lid);
  for (const x of [-0.9, 0.9]) for (const z of [-0.5, 0.5]) { const w = cyl(0.08, 0.08, 0.06, M.rubber, 14); w.rotation.x = Math.PI / 2; at(w, x, 0.08, z); g.add(w); }
  return g;
}

// Cobra-head street light with a soft halo and a cone of light through the night air.
const GLOW_TEX = (() => { let t = null; return () => t || (t = TX.glow()); })();
export function makeStreetLight() {
  const g = new THREE.Group();
  const steel = mat('#6a6e73', 0.45, 0.7);
  const pole = mesh(lathe([[0.0, -0.01], [0.13, 0], [0.12, 0.1], [0.09, 0.32], [0.07, 5.5], [0.06, 6.2], [0.0, 6.22]], 16), steel); g.add(pole);
  const base = mesh(lathe([[0.0, 0], [0.2, 0], [0.19, 0.06], [0.13, 0.12], [0.0, 0.13]], 16), mat('#8a8780', 0.85)); g.add(base);
  const arm = mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 6.1, 0), new THREE.Vector3(0, 6.6, 0.4), new THREE.Vector3(0, 6.5, 1.55)), 20, 0.045, 8), steel); g.add(arm);
  // cobra head: a stretched, flattened teardrop with a glass bowl under it
  const head = mesh(lathe([[0.0, -0.36], [0.1, -0.32], [0.15, -0.15], [0.16, 0.05], [0.12, 0.25], [0.0, 0.34]], 20), mat('#4a4e54', 0.45, 0.6));
  head.rotation.x = Math.PI / 2; head.scale.set(1, 1, 0.45); at(head, 0, 6.5, 1.75); head.rotation.x = Math.PI / 2; g.add(head);
  const bowl = sphere(0.14, mat('#fff1cc', 0.15, 0, { emissive: '#ffd890', emissiveIntensity: 3.2 }), 18, 10); bowl.scale.set(0.9, 0.35, 1.7); at(bowl, 0, 6.43, 1.78); g.add(bowl);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW_TEX(), color: '#ffcf86', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  halo.scale.set(2.2, 2.2, 1); halo.position.set(0, 6.38, 1.78); g.add(halo);
  // faint cone of light through the air and a warm pool on the ground
  const cone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 6.2, 24, 1, true), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { color: { value: new THREE.Color('#ffcf86') }, time: WIND.time },
    vertexShader: 'varying float vY; varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ vY = position.y; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * mv; }',
    // the lit haze drifts: slow 3D noise moving with the breeze makes the cone thicken and thin like real night air
    fragmentShader: 'uniform vec3 color; uniform float time; varying float vY; varying vec3 vN; varying vec3 vV; varying vec3 vW; float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); } float n3(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1.0,0.0,0.0)), f.x), mix(h3(i + vec3(0.0,1.0,0.0)), h3(i + vec3(1.0,1.0,0.0)), f.x), f.y), mix(mix(h3(i + vec3(0.0,0.0,1.0)), h3(i + vec3(1.0,0.0,1.0)), f.x), mix(h3(i + vec3(0.0,1.0,1.0)), h3(i + vec3(1.0,1.0,1.0)), f.x), f.y), f.z); } void main(){ float t = clamp(vY / 6.2 + 0.5, 0.0, 1.0); float edge = pow(abs(dot(vN, vV)), 2.0); vec3 q = vW * 0.7 + vec3(time * 0.18, -time * 0.05, time * 0.1); float d = 0.5 + 0.9 * (n3(q) * 0.65 + n3(q * 2.4) * 0.35); float a = 0.05 * t * t * edge * d; gl_FragColor = vec4(color * a, a); }',
  }));
  cone.position.set(0, 6.38 - 3.1, 1.78); g.add(cone);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ map: GLOW_TEX(), color: '#ffcf86', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 }));
  pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.02, 1.78); g.add(pool);
  [cone, pool, halo].forEach(m => { m.userData.noShadow = true; m.renderOrder = 4; });
  g.traverse(c => { if (c.isMesh && !c.userData.noShadow) c.castShadow = true; });
  return g;
}

// Wooden utility pole with crossarm, insulators and a transformer can. Wires are strung by the level.
export function makeUtilityPole(transformer = false) {
  const g = new THREE.Group();
  const wood = mat('#5a4636', 0.95);
  const pole = mesh(lathe([[0.0, -0.01], [0.16, 0], [0.13, 4], [0.11, 8.6], [0.0, 8.62]], 14), wood); g.add(pole);
  const arm = rbox(2.2, 0.1, 0.1, 0.02, wood); at(arm, 0, 8.1, 0); g.add(arm);
  for (const x of [-0.9, -0.3, 0.3, 0.9]) {
    const ins = mesh(lathe([[0.0, 0], [0.04, 0], [0.05, 0.03], [0.03, 0.06], [0.05, 0.09], [0.03, 0.12], [0.0, 0.13]], 12), mat('#3f6a4a', 0.2, 0, { physical: true, clearcoat: 1 }));
    at(ins, x, 8.15, 0); g.add(ins);
  }
  if (transformer) {
    const can = mesh(lathe([[0.0, -0.4], [0.26, -0.4], [0.27, 0.35], [0.24, 0.42], [0.0, 0.44]], 18), mat('#7d8288', 0.5, 0.5)); at(can, 0, 6.9, -0.36); g.add(can);
    for (const x of [-0.08, 0.08]) { const b = mesh(lathe([[0.0, 0], [0.03, 0], [0.025, 0.12], [0.0, 0.13]], 10), mat('#5a5e64', 0.3, 0.2)); at(b, x, 7.34, -0.36); g.add(b); }
  }
  const tag = rbox(0.12, 0.08, 0.01, 0.003, mat('#d9b21c', 0.5)); at(tag, 0, 2.2, 0.15); g.add(tag);
  g.traverse(c => { if (c.isMesh) c.castShadow = true; });
  return g;
}
// Manhole cover and curb-side storm drain.
export function makeManhole() {
  const m = mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.02, 28), mat('#3a3836', 0.6, 0.7));
  const g = new THREE.Group(); g.add(m);
  for (let k = 1; k <= 3; k++) { const r = mesh(new THREE.TorusGeometry(0.09 * k, 0.008, 4, 28), mat('#2a2826', 0.6, 0.7)); r.rotation.x = Math.PI / 2; r.position.y = 0.012; g.add(r); }
  return g;
}
export function makeStormDrain() {
  const g = new THREE.Group();
  const grate = rbox(0.9, 0.02, 0.45, 0.01, mat('#2a2826', 0.6, 0.7)); g.add(grate);
  for (let k = 0; k < 9; k++) { const slot = rbox(0.05, 0.022, 0.38, 0.005, M.black); at(slot, -0.36 + k * 0.09, 0.002, 0); g.add(slot); }
  return g;
}

// Detail level for scattered things (grass, leaves), set from the Graphics setting.
export const DETAIL = { v: 1 };
export function setDetail(v) { DETAIL.v = v; }
// Freeze an object that never moves so three.js stops recomputing its matrices every frame.
export function freeze(obj) { obj.updateMatrixWorld(true); obj.traverse(o => { o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = true; }); return obj; }

// Shared wind clock for foliage; the game advances WIND.time each frame.
export const WIND = { time: { value: 0 } };
function windy(material, strength = 0.06) {
  material.onBeforeCompile = (sh) => {
    sh.uniforms.windTime = WIND.time;
    sh.vertexShader = 'uniform float windTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 wp = (instanceMatrix * vec4(position, 1.0)).xyz;
      #else
        vec3 wp = position;
      #endif
      float sway = sin(windTime * 1.7 + wp.x * 0.7 + wp.z * 0.5) * 0.6 + sin(windTime * 3.1 + wp.y * 2.0) * 0.4;
      transformed.x += sway * ${strength.toFixed(3)} * max(0.0, uv.y);
      transformed.z += cos(windTime * 1.3 + wp.x * 0.4) * ${(strength * 0.6).toFixed(3)} * max(0.0, uv.y);`);
    foliageFrag(sh);
  };
  material.customProgramCacheKey = () => 'windy' + strength + 'L';
  return material;
}
const leafMats = {};
function leafMat(hue, seed) {
  const k = hue + ':' + seed;
  return leafMats[k] || (leafMats[k] = windy(new THREE.MeshStandardMaterial({ map: TX.leafCard(hue, seed), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8 }), 0.05));
}
// Scatter leaf cards over a set of cluster spheres as one instanced mesh.
function leafClusters(clusters, count, size, m, r) {
  const geo = new THREE.PlaneGeometry(size, size);
  const inst = new THREE.InstancedMesh(geo, m, count);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const col = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const c = clusters[(r() * clusters.length) | 0];
    const u = r() * 2 - 1, th = r() * Math.PI * 2, rad = c.r * Math.cbrt(0.35 + r() * 0.65);
    const sq = Math.sqrt(1 - u * u);
    p.set(c.x + Math.cos(th) * sq * rad, c.y + u * rad * 0.8, c.z + Math.sin(th) * sq * rad);
    e.set(r() * Math.PI, r() * Math.PI * 2, r() * Math.PI); q.setFromEuler(e);
    const s = 0.7 + r() * 0.6; sc.set(s, s, s);
    m4.compose(p, q, sc); inst.setMatrixAt(i, m4);
    // darker toward the inside and the bottom of each cluster, as light would fall
    const shade = 0.55 + 0.45 * Math.min(1, (rad / c.r) * 0.6 + (u * 0.5 + 0.5) * 0.5);
    inst.setColorAt(i, col.setRGB(shade, shade, shade * 0.95));
  }
  inst.castShadow = true; inst.receiveShadow = true;
  inst.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: m.map, alphaTest: 0.45 });
  return inst;
}

export function makeTree(seed = 1, scale = 1) {
  const g = new THREE.Group();
  const r = TX.rng(seed * 13 + 1);
  const bk = TX.bark();
  const barkM = mat('#ffffff', 0.95, 0, { map: bk.map, normalMap: bk.normalMap });
  const trunk = mesh(lathe([[0.0, -0.02], [0.3, 0], [0.22, 0.25], [0.17, 0.8], [0.14, 2.2], [0.1, 3.0], [0.0, 3.1]], 14), barkM); g.add(trunk);
  // roots flaring at the base
  for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + r(); const root = capsule(0.07, 0.5, barkM, 8); at(root, Math.cos(a) * 0.25, 0.04, Math.sin(a) * 0.25, 0, -a, Math.PI / 2 - 0.25); root.rotation.order = 'YXZ'; root.rotation.set(0, -a, 0); root.rotateZ(Math.PI / 2 - 0.2); g.add(root); }
  // main limbs and their branches, each ending in a leaf cluster
  const clusters = [];
  const limb = (from, dir, len, rad, depth) => {
    const to = from.clone().addScaledVector(dir, len);
    const mid = from.clone().lerp(to, 0.5).add(new THREE.Vector3((r() - 0.5) * 0.3, 0.1, (r() - 0.5) * 0.3));
    const tube = mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, mid, to), 8, rad, 7), barkM); g.add(tube);
    if (depth === 0) { clusters.push({ x: to.x, y: to.y + 0.2, z: to.z, r: 0.9 + r() * 0.5 }); return; }
    const n = depth === 2 ? 4 : 2 + (r() < 0.5 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const a = r() * Math.PI * 2;
      const nd = dir.clone().multiplyScalar(0.6).add(new THREE.Vector3(Math.cos(a) * 0.8, 0.5 + r() * 0.4, Math.sin(a) * 0.8)).normalize();
      limb(to, nd, len * (0.6 + r() * 0.2), rad * 0.6, depth - 1);
    }
  };
  limb(new THREE.Vector3(0, 2.6, 0), new THREE.Vector3(0, 1, 0), 1.2, 0.1, 2);
  clusters.push({ x: 0, y: 4.4, z: 0, r: 1.5 });
  const hue = 0.24 + r() * 0.06;
  // a dark core so the crown reads as full from a distance
  const coreM = mat('#2c4420', 0.95);
  for (const c of clusters.slice(0, 6)) { const b = mesh(new THREE.IcosahedronGeometry(c.r * 0.55, 1), coreM); b.position.set(c.x, c.y, c.z); g.add(b); }
  g.add(leafClusters(clusters, Math.round(420 * Math.min(1.2, Math.max(0.5, DETAIL.v))), 0.9 / Math.sqrt(Math.min(1, Math.max(0.5, DETAIL.v))), leafMat(hue, seed % 3), r));
  g.scale.setScalar(scale);
  return g;
}

export function makeBush(seed = 3) {
  const g = new THREE.Group(); const r = TX.rng(seed);
  const clusters = [];
  for (let i = 0; i < 4; i++) clusters.push({ x: (r() - 0.5) * 0.7, y: 0.35 + r() * 0.2, z: (r() - 0.5) * 0.4, r: 0.35 + r() * 0.15 });
  const core = mesh(new THREE.IcosahedronGeometry(0.4, 1), mat('#26391c', 0.95)); core.position.y = 0.35; core.scale.set(1.2, 0.8, 0.9); g.add(core);
  g.add(leafClusters(clusters, 90, 0.42, leafMat(0.27, (seed % 3) + 3), r));
  // a few flowers on some bushes
  if (seed % 2 === 0) for (let i = 0; i < 10; i++) { const f = sphere(0.035, mat(['#e8e2f0', '#d84a6a', '#f2d24a'][seed % 3], 0.6), 8, 6); const c = clusters[i % clusters.length]; f.position.set(c.x + (r() - 0.5) * c.r * 1.6, c.y + r() * c.r * 0.8, c.z + c.r * 0.8); g.add(f); }
  return g;
}

// Instanced grass tufts (crossed blade cards) scattered over a rectangle, skipping any box in avoid.
export function makeGrassField(x1, x2, z1, z2, count = 800, avoid = [], seed = 5) {
  const r = TX.rng(seed);
  count = Math.max(50, Math.round(count * DETAIL.v));
  const m = windy(new THREE.MeshStandardMaterial({ map: TX.grassBlades(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.95, color: '#c8d0b0' }), 0.08);
  const geo = new THREE.PlaneGeometry(0.5, 0.32); geo.translate(0, 0.16, 0);
  const g2 = geo.clone(); g2.rotateY(Math.PI / 2);
  const merged = new THREE.BufferGeometry();
  // merge the two crossed cards by hand
  const pa = [...geo.attributes.position.array, ...g2.attributes.position.array];
  const na = [...geo.attributes.normal.array, ...g2.attributes.normal.array];
  const ua = [...geo.attributes.uv.array, ...g2.attributes.uv.array];
  const ia = [...geo.index.array, ...g2.index.array.map(v => v + geo.attributes.position.count)];
  merged.setAttribute('position', new THREE.Float32BufferAttribute(pa, 3)); merged.setAttribute('normal', new THREE.Float32BufferAttribute(na, 3)); merged.setAttribute('uv', new THREE.Float32BufferAttribute(ua, 2)); merged.setIndex(ia);
  const inst = new THREE.InstancedMesh(merged, m, count);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  let n = 0;
  for (let i = 0; i < count * 2 && n < count; i++) {
    const x = x1 + r() * (x2 - x1), z = z1 + r() * (z2 - z1);
    if (avoid.some(a => x > a[0] && x < a[1] && z > a[2] && z < a[3])) continue;
    p.set(x, 0, z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * Math.PI);
    const s = 0.6 + r() * 0.8; sc.set(s, s * (0.7 + r() * 0.6), s);
    m4.compose(p, q, sc); inst.setMatrixAt(n, m4); const sh = 0.75 + r() * 0.35; inst.setColorAt(n, col.setRGB(sh, sh, sh * 0.9)); n++;
  }
  inst.count = n; inst.receiveShadow = true;
  return inst;
}

// Orange EMS trauma bag: padded soft bag with zipped side pockets, reflective strip and carry straps.
export function makeTraumaBag() {
  const g = new THREE.Group();
  const nylon = mat('#d8601a', 0.75, 0, { physical: true, sheen: 0.4, sheenColor: new THREE.Color('#ffb080') });
  const body = softBox(0.55, 0.3, 0.32, 0.06, nylon, 0.02, 21); body.position.y = 0.15; g.add(body);
  for (const sx of [-1, 1]) { const pk = softBox(0.08, 0.2, 0.26, 0.03, nylon, 0.012, 22 + sx); pk.position.set(sx * 0.3, 0.13, 0); g.add(pk); }
  const strip = mesh(new THREE.PlaneGeometry(0.5, 0.025), M.silverTape); strip.position.set(0, 0.2, 0.162); g.add(strip);
  const cross = mesh(new THREE.PlaneGeometry(0.07, 0.07), new THREE.MeshStandardMaterial({ map: TX.label(['+'], { bg: '#d8601a', fg: '#ffffff', w: 64, h: 64 }), roughness: 0.6 })); cross.position.set(-0.16, 0.12, 0.163); g.add(cross);
  for (const sz of [-0.07, 0.07]) { const h = mesh(new THREE.TorusGeometry(0.09, 0.009, 5, 16, Math.PI), M.black); h.position.set(0, 0.3, sz); g.add(h); }
  g.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
  return g;
}

// A neighbour's dog: a medium short-haired mutt built from smooth shapes (deep chest, tucked waist, long snout,
// soft drop ears, a curled tail). update(t) wags the tail, pants, and turns the head to watch the fire.
export function makeDog(coat = '#7a5230', opt = {}) {
  const g = new THREE.Group();
  const fur = mat(coat, 0.85, 0, { physical: true, sheen: 0.7, sheenColor: new THREE.Color(coat).lerp(new THREE.Color('#ffffff'), 0.4) });
  const light = mat(new THREE.Color(coat).lerp(new THREE.Color('#f2e6d4'), 0.65).getStyle(), 0.85, 0, { physical: true, sheen: 0.5 });
  const body = mesh(lathe([[0, -0.3], [0.06, -0.29], [0.1, -0.24], [0.115, -0.12], [0.12, 0.02], [0.14, 0.14], [0.13, 0.24], [0.08, 0.3], [0, 0.31]], 20), fur);
  body.rotation.x = Math.PI / 2; body.scale.set(0.85, 1, 1.05); body.position.y = 0.46; g.add(body);
  const chest = sphere(0.1, light, 14, 10); chest.scale.set(0.8, 1, 0.7); chest.position.set(0, 0.42, 0.24); g.add(chest);
  const legs = [];
  for (const [x, z] of [[-0.06, 0.2], [0.06, 0.2], [-0.065, -0.2], [0.065, -0.2]]) {
    const hip = new THREE.Group(); hip.position.set(x, 0.44, z); g.add(hip);
    const up = capsule(0.032, 0.16, fur, 8); up.position.y = -0.1; up.scale.set(1, 1, 1.25); hip.add(up);
    const low = capsule(0.022, 0.16, z > 0 ? light : fur, 8); low.position.set(0, -0.28, z > 0 ? 0.01 : -0.02); hip.add(low);
    const paw = sphere(0.028, light, 10, 8); paw.scale.set(1, 0.6, 1.4); paw.position.set(0, -0.385, 0.015); hip.add(paw);
    legs.push(hip);
  }
  const neck = new THREE.Group(); neck.position.set(0, 0.55, 0.26); g.add(neck);
  const nk = capsule(0.055, 0.1, fur, 10); nk.rotation.x = -0.7; nk.position.set(0, 0.04, 0.03); neck.add(nk);
  const head = new THREE.Group(); head.position.set(0, 0.11, 0.07); neck.add(head);
  const skull = sphere(0.075, fur, 16, 12); skull.scale.set(0.9, 0.85, 1); head.add(skull);
  const snout = mesh(lathe([[0, 0], [0.04, 0.004], [0.042, 0.05], [0.032, 0.1], [0.02, 0.115], [0, 0.118]], 14), light); snout.rotation.x = Math.PI / 2; snout.position.set(0, -0.025, 0.04); snout.scale.set(1, 1, 0.8); head.add(snout);
  const nose = sphere(0.016, mat('#141010', 0.25, 0, { physical: true, clearcoat: 1 }), 10, 8); nose.scale.set(1.2, 0.8, 0.9); nose.position.set(0, -0.012, 0.158); head.add(nose);
  const jaw = new THREE.Group(); jaw.position.set(0, -0.05, 0.05); head.add(jaw);
  const jw = capsule(0.022, 0.07, light, 8); jw.rotation.x = Math.PI / 2; jw.position.z = 0.05; jw.scale.set(1.2, 0.7, 1); jaw.add(jw);
  const tongue = capsule(0.016, 0.04, mat('#d0606a', 0.35, 0, { physical: true, clearcoat: 0.6 }), 8); tongue.rotation.x = Math.PI / 2 + 0.5; tongue.scale.set(1.2, 1, 0.35); tongue.position.set(0, -0.012, 0.1); jaw.add(tongue);
  for (const sx of [-1, 1]) {
    const eye = sphere(0.011, mat('#1a120c', 0.1, 0, { physical: true, clearcoat: 1 }), 10, 8); eye.position.set(sx * 0.036, 0.018, 0.058); head.add(eye);
    const ear = mesh(lathe([[0, 0], [0.03, 0.01], [0.034, 0.05], [0.02, 0.08], [0, 0.085]], 10), fur); ear.scale.set(1, 1, 0.25);
    if (opt.ears === 'up') { ear.scale.set(0.8, 1.05, 0.25); ear.position.set(sx * 0.042, 0.05, -0.012); ear.rotation.set(-0.15, sx * 0.25, -sx * 0.35); const inner = mesh(lathe([[0, 0], [0.018, 0.01], [0.02, 0.04], [0.01, 0.065], [0, 0.07]], 8), mat('#e0b8a0', 0.9)); inner.scale.set(0.8, 1, 0.2); inner.position.set(sx * 0.042, 0.054, -0.006); inner.rotation.copy(ear.rotation); head.add(inner); }
    else { ear.position.set(sx * 0.055, 0.04, -0.01); ear.rotation.set(0, sx * 0.3, sx * (Math.PI - 0.5)); }
    head.add(ear);
  }
  const collar = mesh(new THREE.TorusGeometry(0.058, 0.009, 6, 18), mat('#b0281e', 0.5)); collar.rotation.x = Math.PI / 2 - 0.7; collar.position.set(0, 0.0, 0.02); neck.add(collar);
  const tag = mesh(new THREE.CircleGeometry(0.01, 10), mat('#d8c060', 0.3, 1, { side: THREE.DoubleSide })); tag.position.set(0, -0.06, 0.07); neck.add(tag);
  const tail = new THREE.Group(); tail.position.set(0, 0.5, -0.29); g.add(tail);
  const tseg = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.06, -0.08), new THREE.Vector3(0, 0.16, -0.12), new THREE.Vector3(0, 0.22, -0.08)]), 12, 0.018, 6), fur); tail.add(tseg);
  const collarPt = new THREE.Object3D(); collarPt.position.set(0, -0.05, 0.06); neck.add(collarPt);
  // a dog walked on a harness instead of just the collar: a padded band round the chest behind the front legs, a strap over the back and a metal D-ring on top
  if (opt && opt.harness) {
    const hm2 = mat(typeof opt.harness === 'string' ? opt.harness : '#2a6a3a', 0.7, 0, { physical: true, sheen: 0.3 });
    const girth = mesh(new THREE.TorusGeometry(0.15, 0.016, 6, 24), hm2); girth.scale.set(0.85, 1.05, 1); girth.position.set(0, 0.46, 0.16); g.add(girth);
    const yoke = mesh(new THREE.TorusGeometry(0.14, 0.013, 6, 22, Math.PI), hm2); yoke.rotation.x = -0.9; yoke.scale.set(0.85, 1, 1); yoke.position.set(0, 0.5, 0.25); g.add(yoke);
    const back = mesh(new THREE.CapsuleGeometry(0.018, 0.08, 3, 8), hm2); back.rotation.x = Math.PI / 2; back.scale.x = 1.8; back.scale.y = 0.4; back.position.set(0, 0.613, 0.2); g.add(back);
    const dr = mesh(new THREE.TorusGeometry(0.014, 0.003, 5, 12, Math.PI * 1.3), mat('#c8c8c8', 0.3, 0.9)); dr.position.set(0, 0.633, 0.18); g.add(dr);
  }
  // a dog in a neckerchief: a soft triangle of patterned cotton tied under the collar, point hanging down the chest, with the knot at the back of the neck
  if (opt && opt.bandana) {
    const bc = typeof opt.bandana === 'string' ? opt.bandana : '#b0281e';
    const sh = new THREE.Shape(); sh.moveTo(-0.065, 0); sh.quadraticCurveTo(0, 0.008, 0.065, 0); sh.quadraticCurveTo(0.02, -0.05, 0, -0.095); sh.quadraticCurveTo(-0.02, -0.05, -0.065, 0);
    const bg = new THREE.ExtrudeGeometry(sh, { depth: 0.003, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2, curveSegments: 10 });
    const bp = bg.attributes.position; for (let k = 0; k < bp.count; k++) { const xx = bp.getX(k); bp.setZ(k, bp.getZ(k) - xx * xx * 6); } bg.computeVertexNormals();
    const bm = mesh(bg, mat(bc, 0.9, 0, { physical: true, sheen: 0.5 })); bm.position.set(0, -0.025, 0.07); bm.rotation.x = 0.55; neck.add(bm);
    const dotM = mat('#f2ece0', 0.9);
    for (const [dx, dy] of [[-0.03, -0.012], [0.03, -0.012], [0, -0.03], [-0.012, -0.055], [0.012, -0.055], [0, -0.075]]) { const dt = mesh(new THREE.CircleGeometry(0.0045, 8), dotM, false); dt.position.set(dx, dy, 0.0055 - dx * dx * 6); bm.add(dt); }
    const knot = sphere(0.014, mat(bc, 0.9), 8, 6); knot.position.set(0, 0.045, -0.045); neck.add(knot);
    for (const sx of [-1, 1]) { const end = capsule(0.008, 0.025, mat(bc, 0.9), 6); end.position.set(sx * 0.014, 0.035, -0.06); end.rotation.set(0.8, 0, sx * 0.6); neck.add(end); }
  }
  const ds = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#000000', map: TX.glow(), transparent: true, opacity: 0.38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  ds.rotation.x = -Math.PI / 2; ds.position.y = 0.012; ds.scale.set(0.42, 0.95, 1); g.add(ds);
  const seed = Math.random() * 10;
  const update = (t) => {
    const tt = t + seed;
    if (opt.cat) { tail.rotation.y = Math.sin(tt * 1.3) * 0.25; tail.rotation.z = Math.sin(tt * 2.1) * 0.08; } else { tail.rotation.y = Math.sin(tt * 11) * 0.5; tail.rotation.x = -0.1 + Math.sin(tt * 0.7) * 0.05; }
    const pant = opt.cat ? 0 : Math.max(0, Math.sin(tt * 7));
    jaw.rotation.x = 0.12 + pant * 0.18; body.scale.x = 0.85 + pant * 0.02;
    const glance = Math.sin(tt * 0.35) * 0.5 + (Math.sin(tt * 1.7) > 0.95 ? 0.3 : 0);
    neck.rotation.y = glance * 0.5; head.rotation.y = glance * 0.5; head.rotation.z = Math.sin(tt * 0.23) * 0.15;
    legs[0].rotation.x = Math.sin(tt * 0.5) * 0.03; legs[3].rotation.x = -Math.sin(tt * 0.5) * 0.03;
  };
  if (opt.cat) {
    // a cat: smaller and lighter, short muzzle, no collar tag jingling, and the tail held up in a curve
    g.scale.setScalar(0.48); snout.scale.set(0.9, 0.9, 0.45); nose.position.z = 0.1; jaw.visible = false; collar.visible = false; tag.visible = false;
    body.scale.set(0.7, 1, 0.9); tail.scale.set(0.7, 2.0, 0.7); tail.rotation.x = 0.3;
    // a cat's face: a small pink nose, fine white whiskers fanning from the muzzle, and darker tabby stripes over the head and along the back
    nose.material = mat('#d88a94', 0.4); nose.scale.set(0.8, 0.6, 0.7);
    const whM = new THREE.MeshBasicMaterial({ color: '#f4f0e8', transparent: true, opacity: 0.8 });
    for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) { const w = mesh(new THREE.CylinderGeometry(0.0012, 0.0006, 0.13, 3), whM, false); w.rotation.set(0, 0, sx * (Math.PI / 2 - 0.12 + k * 0.14)); w.position.set(sx * 0.07, -0.02 - k * 0.008, 0.13); head.add(w); }
    const stripeM = mat(new THREE.Color(coat).multiplyScalar(0.55).getStyle(), 0.9);
    for (let k = 0; k < 3; k++) { const st = mesh(new THREE.TorusGeometry(0.074, 0.006, 4, 12, Math.PI * 0.7), stripeM); st.rotation.set(-0.3 + k * 0.35, 0, Math.PI * 0.15); st.position.set(0, 0.02, -0.01 + k * 0.01); head.add(st); }
    for (let k = 0; k < 5; k++) { const st = mesh(new THREE.TorusGeometry(0.12, 0.012, 4, 14, Math.PI * 0.8), stripeM); st.rotation.set(0, 0, Math.PI * 0.1); st.scale.set(0.76, 0.95, 1); st.position.set(0, 0.46, -0.2 + k * 0.09); g.add(st); }
  }
  return { group: g, update, collarPt };
}

// A wool blanket tucked over a patient lying on the stretcher: draped over chest and legs, rising over the feet,
// hanging down at the sides in soft folds, with a stitched border.
export function addBlanket(person, color = '#9a2e2a') {
  const W = 0.62, Lb = 1.34, g = new THREE.PlaneGeometry(W, Lb, 24, 40); g.translate(0, -0.33, 0);
  const pp = g.attributes.position;
  for (let i = 0; i < pp.count; i++) {
    const x = pp.getX(i), y = pp.getY(i);
    const top = y > 0.02 ? 0.155 : y > -0.12 ? 0.13 : 0.1 + Math.max(0, -0.85 - y) * 0.8 * (y < -0.95 ? 0.4 : 1) + (y < -0.82 && y > -0.98 ? 0.03 : 0);
    const side = Math.max(0, Math.abs(x) - 0.13);
    const z = top - side * side * 9 - side * 0.4 + Math.sin(y * 23 + x * 4) * 0.004 * (1 + side * 6);
    pp.setXYZ(i, x * (1 - side * 0.25), y, z);
  }
  g.computeVertexNormals();
  const bm = mat(color, 0.97, 0, { physical: true, sheen: 0.6, sheenColor: new THREE.Color('#ffd0c0'), side: THREE.DoubleSide });
  const bl = mesh(g, bm); person.parts.hips.add(bl);
  const edge = mesh(new THREE.TorusGeometry(0.15, 0.004, 4, 24, Math.PI), mat(new THREE.Color(color).multiplyScalar(0.6).getStyle(), 0.9));
  edge.rotation.set(0, 0, 0); edge.scale.set(1.2, 0.12, 1); edge.position.set(0, 0.335, 0.14); person.parts.hips.add(edge);
  person.blanket = bl; return bl;
}

// Oxygen for a rescued patient: a clear non-rebreather mask over nose and mouth, an elastic strap,
// the reservoir bag under the chin, green tubing to a small cylinder set beside them.
export function addOxygen(person, bottleParent, bottlePos) {
  const head = person.parts.head, face = head.userData.face;
  // a blood pressure cuff wrapped round the left upper arm: navy nylon with a hook-and-loop seam, the grey tube running down to a round dial gauge clipped to the cuff
  { const sh = person.parts.L.sh, cg = new THREE.Group(); cg.position.y = -0.13; sh.add(cg);
    const cuffM = mat('#1e2a48', 0.8, 0, { physical: true, sheen: 0.3 });
    const cuffB = mesh(new THREE.CylinderGeometry(0.058, 0.056, 0.11, 18, 1, true), cuffM); cuffB.scale.z = 0.9; cg.add(cuffB);
    for (const y of [-0.055, 0.055]) { const rim = mesh(new THREE.TorusGeometry(0.057, 0.004, 5, 18), cuffM); rim.rotation.x = Math.PI / 2; rim.scale.y = 0.9; rim.position.y = y; cg.add(rim); }
    const seam = mesh(new THREE.CylinderGeometry(0.0592, 0.0592, 0.1, 6, 1, true, -0.25, 0.5), mat('#2a3658', 0.95)); seam.scale.z = 0.9; cg.add(seam);
    const gauge = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 18), mat('#e8e8e8', 0.3, 0.2)); gauge.rotation.z = Math.PI / 2; gauge.position.set(-0.066, 0.0, 0.0); cg.add(gauge);
    const dial = mesh(new THREE.CircleGeometry(0.018, 18), new THREE.MeshStandardMaterial({ color: '#f8f8f4', roughness: 0.3 }), false); dial.rotation.y = -Math.PI / 2; dial.position.set(-0.0725, 0, 0); cg.add(dial);
    const needle = mesh(new THREE.PlaneGeometry(0.0015, 0.014), new THREE.MeshBasicMaterial({ color: '#c81a1a' }), false); needle.rotation.set(0, -Math.PI / 2, 0.7); needle.position.set(-0.0732, 0.003, 0.003); cg.add(needle);
    const tubeB = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-0.05, -0.05, 0.02), new THREE.Vector3(-0.04, -0.12, 0.05), new THREE.Vector3(-0.02, -0.2, 0.04)]), 14, 0.0025, 5), mat('#8a8a8a', 0.6)); cg.add(tubeB); }
  // a pulse oximeter clipped on the index finger: grey clip, a red glow through the fingertip, and its thin cable
  { const fw = person.parts.R.wr.userData.fingers; if (fw && fw[0]) {
    const tip = fw[0].tip, clip = new THREE.Group(); tip.add(clip);
    const body = mesh(new THREE.CapsuleGeometry(0.011, 0.014, 4, 8), mat('#5a6068', 0.5)); body.scale.set(1, 1, 1.1); body.position.y = -0.008; clip.add(body);
    const glow = mesh(new THREE.SphereGeometry(0.004, 8, 6), new THREE.MeshStandardMaterial({ color: '#400000', emissive: '#ff2010', emissiveIntensity: 1.8 }), false); glow.position.set(0, -0.01, 0.011); clip.add(glow);
    const cable = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.004, 0), new THREE.Vector3(0.01, 0.05, -0.01), new THREE.Vector3(0.03, 0.12, -0.02)]), 10, 0.0016, 4), mat('#2a2a2a', 0.6)); clip.add(cable);
  } }
  const clear = new THREE.MeshPhysicalMaterial({ color: '#e8f4ee', transparent: true, opacity: 0.45, roughness: 0.15, clearcoat: 1 });
  const mask = mesh(new THREE.SphereGeometry(0.045, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), clear, false);
  mask.rotation.x = Math.PI / 2; mask.scale.set(0.9, 1.15, 0.75); mask.position.set(0, -0.035, 0.112); (face || head).add(mask);
  const rim = mesh(new THREE.TorusGeometry(0.041, 0.003, 5, 20), mat('#cfe0d8', 0.4)); rim.scale.set(0.9, 1.15, 1); rim.position.set(0, -0.035, 0.1); (face || head).add(rim);
  const strap = mesh(new THREE.TorusGeometry(0.1, 0.0025, 4, 24), mat('#3a8a5a', 0.6)); strap.rotation.y = Math.PI / 2; strap.rotation.z = 0.15; strap.position.set(0, -0.005, 0.005); strap.scale.set(1, 0.92, 1.1); (face || head).add(strap);
  const bag = mesh(new THREE.SphereGeometry(0.035, 12, 8), new THREE.MeshPhysicalMaterial({ color: '#9fd0b0', transparent: true, opacity: 0.55, roughness: 0.3 }), false);
  bag.scale.set(1, 1.4, 0.7); bag.position.set(0, -0.11, 0.12); (face || head).add(bag);
  if (bottleParent) {
    const b = new THREE.Group();
    const cyl = mesh(lathe([[0, 0], [0.045, 0.005], [0.05, 0.03], [0.05, 0.36], [0.035, 0.42], [0.012, 0.44], [0, 0.45]], 16), mat('#2a8a4a', 0.35, 0.3, { physical: true, clearcoat: 0.6 })); b.add(cyl);
    const top = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.06, 10), M.chrome); top.position.y = 0.48; b.add(top);
    const gauge = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.01, 14), mat('#f0f0e8', 0.3)); gauge.rotation.x = Math.PI / 2; gauge.position.set(0, 0.5, 0.02); b.add(gauge);
    b.position.copy(bottlePos); b.rotation.z = Math.PI / 2 - 0.15; bottleParent.add(b);
  }
}

export function makeMannequin() {
  // Rescue dummy: heavy tan canvas body with straps, simplified face.
  const p = makePerson({ outfit: 'casual', shirt: '#9b7b4e', pants: '#7d633f', skin: '#9b7b4e', hair: '#5d4a30', dummy: true, phone: false, cup: false, bag: false, style: 'plain', freckles: false, lipstick: null, beanie: false, scarf: false, gloves: false });
  return p;
}
