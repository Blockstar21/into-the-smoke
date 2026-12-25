// Level-building helpers: floors, walls with openings, doors, windows, rooms and collision.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as MD from './models.js';
import * as TX from './textures.js';
import { streetMaterial } from './gfx.js';
import { smokeLayerMaterial } from './fx.js';

function scaleUV(geo, su, sv) {
  const uv = geo.attributes.uv; if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  uv.needsUpdate = true; return geo;
}

export function surfaceMat(set, color = '#ffffff', rough = 0.85, extra = {}) {
  const m = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough, map: set.map, normalMap: set.normalMap || null, roughnessMap: set.roughnessMap || null, aoMap: set.aoMap || null, aoMapIntensity: 0.9 }, extra));
  return m;
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group(); scene.add(this.root);
    this.colliders = []; this.rooms = []; this.interact = []; this.doors = []; this.windows = [];
    this.zones = []; this.updaters = []; this.npcs = []; this.lights = [];
  }
  dispose() {
    this.scene.remove(this.root);
    this.root.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }
  add(o, x = 0, y = 0, z = 0, ry = 0) { o.position.set(x, y, z); o.rotation.y = ry; this.root.add(o); return o; }

  collider(minX, maxX, minZ, maxZ, tag) { const c = { minX, maxX, minZ, maxZ, tag, active: true }; this.colliders.push(c); return c; }
  // Collider from an object's footprint (for furniture).
  solid(o, pad = 0) {
    o.updateWorldMatrix(true, true);
    const b = new THREE.Box3().setFromObject(o);
    return this.collider(b.min.x - pad, b.max.x + pad, b.min.z - pad, b.max.z + pad, 'prop');
  }

  floor(x1, z1, x2, z2, material, y = 0, tile = 2) {
    const w = x2 - x1, d = z2 - z1;
    const geo = scaleUV(new THREE.PlaneGeometry(w, d), w / tile, d / tile);
    const m = new THREE.Mesh(geo, material); m.rotation.x = -Math.PI / 2; m.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
    m.receiveShadow = true; this.root.add(m); return m;
  }
  ceiling(x1, z1, x2, z2, h, material) {
    const w = x2 - x1, d = z2 - z1;
    const geo = scaleUV(new THREE.PlaneGeometry(w, d), w / 2, d / 2);
    const m = new THREE.Mesh(geo, material); m.rotation.x = Math.PI / 2; m.position.set((x1 + x2) / 2, h, (z1 + z2) / 2);
    this.root.add(m); return m;
  }

  // Axis-aligned wall from (x1,z1) to (x2,z2). openings: [{at: distance from start to centre, w, h, y0}]
  wall(x1, z1, x2, z2, o = {}) {
    const H = o.h ?? 2.6, T = o.t ?? 0.14;
    const alongX = Math.abs(z2 - z1) < 1e-6;
    const len = alongX ? Math.abs(x2 - x1) : Math.abs(z2 - z1);
    const dir = alongX ? Math.sign(x2 - x1) : Math.sign(z2 - z1);
    const ops = (o.openings || []).map(p => ({ a: p.at - p.w / 2, b: p.at + p.w / 2, y0: p.y0 || 0, h: p.h ?? 2.1 })).sort((a, b) => a.a - b.a);
    const pieces = [];
    let cur = 0;
    for (const p of ops) {
      if (p.a > cur) pieces.push({ a: cur, b: p.a, y0: 0, y1: H, solid: true });
      if (p.y0 > 0) pieces.push({ a: p.a, b: p.b, y0: 0, y1: p.y0, solid: true, sill: true });
      if (p.y0 + p.h < H) pieces.push({ a: p.a, b: p.b, y0: p.y0 + p.h, y1: H, solid: false });
      if (p.y0 > 0.3) pieces.push({ a: p.a, b: p.b, y0: 0, y1: 0, solid: true, colliderOnly: true });
      cur = p.b;
    }
    if (cur < len) pieces.push({ a: cur, b: len, y0: 0, y1: H, solid: true });
    const layers = o.outer ? [{ m: o.inner, off: -T / 4, t: T / 2 }, { m: o.outer, off: T / 4, t: T / 2 }] : [{ m: o.inner || o.mat, off: 0, t: T }];
    const side = o.outerSide || 1; // which normal side the outer layer is on
    for (const pc of pieces) {
      const pl = pc.b - pc.a, ph = pc.y1 - pc.y0;
      const cA = pc.a + pl / 2;
      const cx = alongX ? x1 + dir * cA : x1, cz = alongX ? z1 : z1 + dir * cA;
      if (!pc.colliderOnly && ph > 0.01 && pl > 0.01) {
        for (const L of layers) {
          const w = alongX ? pl : L.t, d = alongX ? L.t : pl;
          const geo = scaleUV(new RoundedBoxGeometry(w, ph, d, 2, Math.min(0.015, L.t / 3)), Math.max(w, d) / 2.2, ph / 2.2);
          const m = new THREE.Mesh(geo, L.m);
          const off = L.off * side;
          m.position.set(cx + (alongX ? 0 : off), pc.y0 + ph / 2, cz + (alongX ? off : 0));
          m.castShadow = true; m.receiveShadow = true; this.root.add(m);
        }
      }
      if (pc.solid && o.collide !== false && (pc.colliderOnly || pc.y0 === 0)) {
        const hw = alongX ? pl / 2 : T / 2 + 0.02, hd = alongX ? T / 2 + 0.02 : pl / 2;
        this.collider(cx - hw, cx + hw, cz - hd, cz + hd, 'wall');
      }
      // baseboard trim on solid floor pieces: a tall board, a rounded cap and a shoe moulding at the floor
      if (o.trim !== false && pc.solid && pc.y0 === 0 && !pc.colliderOnly && !pc.sill) {
        const tm = this.trimMat || (this.trimMat = MD.mat('#f1eee6', 0.38, 0, { physical: true, clearcoat: 0.3, clearcoatRoughness: 0.5 }));
        for (const s of (o.outer ? [-side] : [-1, 1])) {
          const put = (thick, hh, y, out) => {
            const tb = MD.rbox(alongX ? pl : thick, hh, alongX ? thick : pl, Math.min(0.006, thick / 2.2), tm, 1);
            tb.castShadow = false;
            tb.position.set(cx + (alongX ? 0 : s * (T / 2 + out)), y, cz + (alongX ? s * (T / 2 + out) : 0));
            this.root.add(tb);
          };
          put(0.018, 0.12, 0.06, 0.009);
          put(0.012, 0.016, 0.124, 0.01);
          put(0.014, 0.018, 0.009, 0.022);
          // ambient occlusion where wall meets floor: a soft dark band on the floor along the wall, fading out into the room
          { const am = this.cornerAO || (this.cornerAO = new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: TX.cornerGradient(), transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
            const st = new THREE.Mesh(new THREE.PlaneGeometry(pl, 0.42), am); st.rotation.order = 'YXZ'; st.rotation.x = -Math.PI / 2;
            st.rotation.y = alongX ? (s > 0 ? 0 : Math.PI) : (s > 0 ? Math.PI / 2 : -Math.PI / 2);
            st.position.set(cx + (alongX ? 0 : s * (T / 2 + 0.21)), 0.006, cz + (alongX ? s * (T / 2 + 0.21) : 0)); st.renderOrder = 1; this.root.add(st); }
          // crown moulding where the wall meets the ceiling
          if (pc.y1 === H && H < 3.4) {
            const cr = MD.rbox(alongX ? pl : 0.09, 0.012, alongX ? 0.09 : pl, 0.005, tm, 1); cr.castShadow = false;
            cr.position.set(cx + (alongX ? 0 : s * (T / 2 + 0.03)), H - 0.03, cz + (alongX ? s * (T / 2 + 0.03) : 0));
            if (alongX) cr.rotation.x = s * Math.PI / 4; else cr.rotation.z = -s * Math.PI / 4;
            this.root.add(cr);
          }
        }
      }
    }
  }

  room(def) {
    const r = Object.assign({ smoke: 0, temp: 22, vented: false, ceiling: 2.6, sealed: false, fires: [], name: '' }, def);
    if (r.ceiling && r.layer !== false) {
      const geo = new THREE.PlaneGeometry(r.maxX - r.minX, r.maxZ - r.minZ);
      const mm = smokeLayerMaterial();
      const m = new THREE.Mesh(geo, mm); m.rotation.x = Math.PI / 2;
      m.position.set((r.minX + r.maxX) / 2, r.ceiling - 0.05, (r.minZ + r.maxZ) / 2);
      m.renderOrder = 2; m.visible = false; this.root.add(m); r.layerMesh = m;
      // a thinner second sheet under the first gives the smoke layer depth
      const m2 = new THREE.Mesh(geo, smokeLayerMaterial()); m2.rotation.x = Math.PI / 2;
      m2.position.copy(m.position); m2.renderOrder = 2; m2.visible = false; this.root.add(m2); r.layerMesh2 = m2;
    }
    this.rooms.push(r); return r;
  }
  roomAt(x, z) {
    for (const r of this.rooms) if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) return r;
    return null;
  }

  // Door in a wall opening. axis 'x' means the wall runs along x.
  door(x, z, axis, o = {}) {
    const d = MD.makeDoor({ w: o.w || 0.92, exterior: o.exterior, color: o.color || (o.exterior ? '#7a1f1c' : '#f1ede4'), wall: o.wall || 0.16 });
    d.group.position.set(x, 0, z);
    d.group.rotation.y = axis === 'x' ? 0 : Math.PI / 2;
    if (o.flip) d.group.rotation.y += Math.PI;
    this.root.add(d.group);
    const hw = (o.w || 0.92) / 2;
    const col = axis === 'x' ? this.collider(x - hw, x + hw, z - 0.08, z + 0.08, 'door') : this.collider(x - 0.08, x + 0.08, z - hw, z + hw, 'door');
    const door = Object.assign({ obj: d, collider: col, open: 0, target: 0, locked: !!o.locked, forced: false, hot: !!o.hot, pos: new THREE.Vector3(x, 1, z), axis, stage: 0, swing: o.swing || 1, name: o.name || 'door' }, o);
    door.setOpen = (v) => { door.target = v; };
    this.doors.push(door);
    this.updaters.push(dt => {
      door.open += (door.target - door.open) * Math.min(1, dt * 4);
      d.hinge.rotation.y = -door.open * 1.6 * door.swing;
      door.collider.active = door.open < 0.3;
    });
    return door;
  }

  window(x, y, z, axis, o = {}) {
    const w = MD.makeWindow(o.w || 1.1, o.h || 1.2, { dark: o.dark, wall: o.wall || 0.18 });
    w.position.set(x, y, z); w.rotation.y = axis === 'x' ? 0 : Math.PI / 2; this.root.add(w);
    const win = Object.assign({ obj: w, broken: false, pos: new THREE.Vector3(x, y, z), axis, normal: axis === 'x' ? new THREE.Vector3(0, 0, o.outSign || 1) : new THREE.Vector3(o.outSign || 1, 0, 0) }, o);
    win.breakGlass = (fx) => { if (win.broken) return; win.broken = true; w.userData.glass.visible = false; if (fx) fx.shatterGlass(win.pos, win.normal.clone().negate()); };
    this.windows.push(win); return win;
  }

  on(fn) { this.updaters.push(fn); }
  update(dt) { for (const u of this.updaters) u(dt); }

  // Push a circle at p (x,z) out of active colliders.
  collide(p, r) {
    for (const c of this.colliders) {
      if (!c.active) continue;
      const nx = Math.max(c.minX, Math.min(p.x, c.maxX)), nz = Math.max(c.minZ, Math.min(p.z, c.maxZ));
      const dx = p.x - nx, dz = p.z - nz, d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
        else {
          const l = p.x - c.minX, rr = c.maxX - p.x, t = p.z - c.minZ, b = c.maxZ - p.z, m = Math.min(l, rr, t, b);
          if (m === l) p.x = c.minX - r; else if (m === rr) p.x = c.maxX + r; else if (m === t) p.z = c.minZ - r; else p.z = c.maxZ + r;
        }
      }
    }
  }
  // Does a segment hit a collider (for water)? Returns true if point is inside any.
  inside(x, z, y = 1) {
    for (const c of this.colliders) if (c.active && c.tag !== 'prop' && x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ && y < (c.h || 2.6)) return c;
    return null;
  }
}

// Shared material sets
export const SURF = {
  drywall: (c = '#d9d3c7') => surfaceMat(TX.drywall(c), '#ffffff', 1),
  siding: (c = '#b9c4c0') => surfaceMat(TX.siding(c), '#ffffff', 0.6),
  brick: () => surfaceMat(TX.brick(), '#ffffff', 1),
  wood: () => streetMaterial(surfaceMat(TX.woodFloor(), '#ffffff', 0.7), 0.45, 6),
  carpet: (c) => surfaceMat(TX.carpet(c), '#ffffff', 1),
  concrete: (t = 150, s = 5) => surfaceMat(TX.concrete(t, s), '#ffffff', 0.92),
  asphalt: () => streetMaterial(surfaceMat(TX.asphalt(), '#ffffff', 0.9)),
  grass: () => surfaceMat(TX.grass(), '#ffffff', 1),
  roof: () => surfaceMat(TX.roofShingles(), '#ffffff', 0.85),
  ceiling: () => surfaceMat(TX.ceilingKnock('#eeeae2'), '#ffffff', 0.95),
};
