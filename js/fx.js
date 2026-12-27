// Fire, smoke, steam, water and ember effects.
import * as THREE from 'three';
import * as TX from './textures.js';

// ------------------------------------------------------------ particle layer
// Camera-facing quads drawn in one instanced call.
const PV = `
attribute vec3 offset; attribute vec4 pdata; attribute vec3 tint;
varying vec2 vUv; varying float vA; varying vec3 vTint; varying float vDepth; varying vec3 vW;
void main(){
  vUv = uv; vA = pdata.y; vTint = tint; vW = offset;
  vec4 mv = modelViewMatrix * vec4(offset, 1.0);
  float c = cos(pdata.z), s = sin(pdata.z);
  vec2 p = vec2(c*position.x - s*position.y, s*position.x + c*position.y) * pdata.x;
  p.y *= pdata.w;
  mv.xy += p;
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const PF = `
uniform sampler2D map; uniform float nearFade; uniform vec4 fireL[4]; uniform float lit; uniform float boost; uniform float sparkle;
varying vec2 vUv; varying float vA; varying vec3 vTint; varying float vDepth; varying vec3 vW;
void main(){
  vec4 t = texture2D(map, vUv);
  float a = t.a * vA * smoothstep(0.05, nearFade, vDepth);
  if (a < 0.003) discard;
  // smoke and steam are lit from inside by the flames nearby: an orange glow that falls off with distance from each fire
  vec3 glow = vec3(0.0);
  if (lit > 0.0) { float g = 0.0; for (int i = 0; i < 4; i++) { vec3 d = fireL[i].xyz - vW; g += fireL[i].w / (1.0 + dot(d, d) * 0.35); } glow = vec3(1.0, 0.45, 0.15) * min(g * 0.06, 1.5) * lit; }
  // embers and flame tongues run brighter than white so they bloom
  // water droplets and glass bits glint: as each one tumbles through the air it flashes bright now and then
  float tw = sparkle > 0.0 ? sparkle * pow(fract(sin(dot(floor(vW * 37.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453), 24.0) * 3.0 : 0.0;
  gl_FragColor = vec4(vTint * t.rgb * (boost + tw) + t.rgb * glow, a);
}`;

// the four strongest fires (position and light intensity), shared by every particle layer
export const FIRE_L = { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] };

export class ParticleLayer {
  constructor(max, opts = {}) {
    this.max = max; this.list = [];
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index; g.attributes.position = base.attributes.position; g.attributes.uv = base.attributes.uv;
    this.offset = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.pdata = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('offset', this.offset); g.setAttribute('pdata', this.pdata); g.setAttribute('tint', this.tint);
    g.instanceCount = 0;
    this.geo = g;
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: opts.map || TX.puff() }, nearFade: { value: opts.nearFade ?? 0.6 }, fireL: FIRE_L, lit: { value: opts.lit || 0 }, boost: { value: opts.boost || 1 }, sparkle: { value: opts.sparkle || 0 } },
      vertexShader: PV, fragmentShader: PF, transparent: true, depthWrite: false,
      blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = opts.order || 5;
  }
  spawn(p) {
    if (this.list.length >= this.max) this.list.shift();
    p.age = 0; p.rot = p.rot ?? Math.random() * 6.28; p.spin = p.spin ?? (Math.random() - 0.5) * 0.6;
    p.stretch = p.stretch ?? 1;
    this.list.push(p); return p;
  }
  update(dt, hook) {
    const L = this.list; let n = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.age += dt;
      if (p.age >= p.life || p.dead) continue;
      p.vel.y += (p.gravity || 0) * dt;
      if (p.drag) p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.pos.addScaledVector(p.vel, dt);
      p.rot += p.spin * dt;
      if (hook && hook(p, dt) === false) continue;
      L[n++] = p;
    }
    L.length = n;
    const o = this.offset.array, d = this.pdata.array, t = this.tint.array;
    for (let i = 0; i < n; i++) {
      const p = L[i], k = p.age / p.life;
      o[i * 3] = p.pos.x; o[i * 3 + 1] = p.pos.y; o[i * 3 + 2] = p.pos.z;
      d[i * 4] = p.size0 + (p.size1 - p.size0) * k;
      const fadeIn = p.fadeIn ? Math.min(1, p.age / p.fadeIn) : 1;
      d[i * 4 + 1] = p.alpha * fadeIn * (1 - Math.pow(k, p.fadePow || 2));
      d[i * 4 + 2] = p.rot; d[i * 4 + 3] = p.stretch;
      const c = p.color;
      if (p.color1) { const c1 = p.color1; t[i * 3] = c.r + (c1.r - c.r) * k; t[i * 3 + 1] = c.g + (c1.g - c.g) * k; t[i * 3 + 2] = c.b + (c1.b - c.b) * k; }
      else { t[i * 3] = c.r; t[i * 3 + 1] = c.g; t[i * 3 + 2] = c.b; }
    }
    this.geo.instanceCount = n;
    this.offset.needsUpdate = this.pdata.needsUpdate = this.tint.needsUpdate = true;
  }
  clear() { this.list.length = 0; this.geo.instanceCount = 0; }
}

// ------------------------------------------------------------ flame shader
const FLAME_V = `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const FLAME_F = `
uniform float time; uniform float intensity; uniform float seed;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x), u.y); }
float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<5;i++){ v+=a*noise(p); p*=2.03; a*=0.5; } return v; }
void main(){
  vec2 uv = vUv;
  float t = time * 1.7 + seed * 17.0;
  // domain-warped noise rising upward, faster near the top
  vec2 q = vec2(uv.x * 2.6, uv.y * 1.6 - t * (0.9 + uv.y * 0.6));
  vec2 w = vec2(fbm(q * 1.2 + vec2(0.0, t * 0.2)), fbm(q * 1.2 + vec2(5.2, -t * 0.15)));
  float n = fbm(q + w * 1.6);
  // several tongues: the flame splits as it rises
  float x = (uv.x - 0.5) * 2.0 + (w.x - 0.5) * 0.7 * uv.y;
  float tongues = 0.5 + 0.5 * sin(x * 7.0 + seed * 6.0 + n * 4.0);
  float width = mix(0.92, 0.12, pow(uv.y, 0.7)) * mix(1.0, 0.55 + 0.45 * tongues, smoothstep(0.25, 0.8, uv.y));
  float body = 1.0 - smoothstep(width * 0.45, width, abs(x));
  float top = 1.0 - smoothstep(0.25, 1.0, uv.y + (n - 0.5) * 0.75);
  float bottom = smoothstep(0.0, 0.06, uv.y);
  float f = body * top * bottom;
  f *= 0.55 + n * 0.95;
  f *= intensity;
  // colour by temperature: white-yellow core at the base, orange body, deep red tips
  float heat = f * (1.25 - uv.y * 0.65);
  vec3 col = mix(vec3(0.55, 0.05, 0.0), vec3(1.0, 0.36, 0.04), smoothstep(0.08, 0.42, heat));
  col = mix(col, vec3(1.0, 0.72, 0.28), smoothstep(0.42, 0.8, heat));
  col = mix(col, vec3(1.0, 0.95, 0.78), smoothstep(0.8, 1.2, heat));
  // a hint of blue where fuel meets air at the very base
  col = mix(col, vec3(0.25, 0.4, 1.0), (1.0 - smoothstep(0.0, 0.07, uv.y)) * body * 0.5);
  float a = clamp(f * 1.25, 0.0, 1.0);
  if (a < 0.01) discard;
  gl_FragColor = vec4(col * (0.62 + heat * 0.55), a);
}`;

function flameMaterial(seed) {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, intensity: { value: 1 }, seed: { value: seed } },
    vertexShader: FLAME_V, fragmentShader: FLAME_F,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

// ------------------------------------------------------------ smoke layer shader (ceiling smoke banking down)
const LAYER_F = `
uniform float time; uniform float density; uniform vec3 tint; uniform vec3 glow;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x), u.y); }
float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<4;i++){ v+=a*noise(p); p*=2.1; a*=0.5; } return v; }
void main(){
  vec2 p = vUv * 6.0;
  // domain warp: a slow, larger flow bends the detail so the layer rolls and curls instead of sliding like a texture
  vec2 w = vec2(noise(p * 0.55 + time * 0.03), noise(p * 0.55 + 5.2 - time * 0.025)) - 0.5;
  float n = fbm(p + w * 1.8 + vec2(time * 0.08, time * 0.05)) * 0.6 + fbm(p * 1.7 + w - vec2(time * 0.05, -time * 0.07)) * 0.4;
  float a = clamp(density * (0.75 + n * 0.5), 0.0, 0.97);
  // thick billows read darker; the thinner gaps between them let the fire's glow through from below
  float gap = pow(1.0 - n, 2.0);
  vec3 c = tint * (0.55 + n * 0.7) + glow * (n * 0.7 + gap * 0.45);
  gl_FragColor = vec4(c, a);
}`;
export function smokeLayerMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, density: { value: 0 }, tint: { value: new THREE.Color('#1a1816') }, glow: { value: new THREE.Color('#000000') } },
    vertexShader: FLAME_V, fragmentShader: LAYER_F, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
}

// ------------------------------------------------------------ fire system
const CHAR_C = new THREE.Color('#120e0b'), EMBER_C = new THREE.Color('#ff5a14');

export class FireSystem {
  constructor(scene, audio) {
    this.scene = scene; this.audio = audio;
    this.fires = [];
    this.group = new THREE.Group(); scene.add(this.group);
    this.smoke = new ParticleLayer(700, { nearFade: 0.9, order: 6, lit: 1 });
    this.steam = new ParticleLayer(300, { nearFade: 0.5, order: 7, lit: 0.6 });
    this.embers = new ParticleLayer(400, { map: TX.glow(), additive: true, nearFade: 0.1, order: 8, boost: 2.2 });
    this.water = new ParticleLayer(700, { map: TX.glow(), nearFade: 0.05, order: 4, lit: 0.5, sparkle: 1 });
    this.burst = new ParticleLayer(260, { map: TX.puff(), additive: true, nearFade: 0.3, order: 9 });
    this.glass = new ParticleLayer(120, { map: TX.glow(), nearFade: 0.05, order: 4, lit: 0.4, sparkle: 1.5 });
    this.licks = new ParticleLayer(260, { map: TX.flameTongue(), additive: true, nearFade: 0.2, order: 4, boost: 1.4 });
    for (const l of [this.smoke, this.steam, this.embers, this.water, this.burst, this.glass, this.licks]) this.group.add(l.mesh);
    this.lights = [];
    for (let i = 0; i < 4; i++) {
      const l = new THREE.PointLight('#ff7a2a', 0, 14, 1.6);
      this.group.add(l); this.lights.push(l);
    }
    this.time = 0;
    this.tmp = new THREE.Vector3();
    this.smokeColor = new THREE.Color('#2a2724');
  }

  // f: {pos: Vector3, radius, height, intensity (0..1), regrow, room, fuel, hidden, kind, smokeRate, smokeColor}
  add(f) {
    const fire = Object.assign({ radius: 0.6, height: 1.4, intensity: 1, max: 1, regrow: 0.04, smokeRate: 1, out: false, hidden: false, kind: 'A', steamT: 0, wetT: 0, protectedBy: null }, f);
    fire.pos = fire.pos.clone();
    fire.max = Math.max(fire.max, fire.intensity);
    fire.group = new THREE.Group(); fire.group.position.copy(fire.pos); this.group.add(fire.group);
    fire.quads = [];
    const n = Math.max(3, Math.round(fire.radius * 5));
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flameMaterial(Math.random()));
      m.renderOrder = 3;
      const a = (i / n) * Math.PI * 2 + Math.random(), r = i === 0 ? 0 : fire.radius * (0.25 + Math.random() * 0.55);
      m.userData.off = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
      m.userData.s = (i === 0 ? 1 : 0.5 + Math.random() * 0.45);
      m.userData.ph = Math.random() * 10;
      fire.group.add(m); fire.quads.push(m);
    }
    // warm glow cast on the floor around the fire, and a scorch mark that grows while it burns
    fire.glow = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ map: TX.glow(), color: '#ff6a20', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    fire.glow.rotation.x = -Math.PI / 2; fire.glow.position.y = 0.03 - fire.pos.y + 0.0; fire.glow.renderOrder = 1;
    fire.group.add(fire.glow);
    { // burnt floor: soot blotches over cracked char that keeps an ember glow in the cracks while it's hot
      const cc = TX.charCracks();
      fire.scorch = new THREE.Mesh(new THREE.CircleGeometry(1, 28), new THREE.MeshStandardMaterial({ map: TX.char(), color: '#1a1512', roughness: 0.95, roughnessMap: cc.roughnessMap, normalMap: cc.normalMap, normalScale: new THREE.Vector2(0.9, 0.9), emissive: '#ff4a12', emissiveMap: cc.emissiveMap, emissiveIntensity: 0, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    }
    fire.scorch.rotation.x = -Math.PI / 2; fire.scorch.position.y = 0.025 - fire.pos.y; fire.scorch.renderOrder = 1;
    this.group.add(fire.scorch); fire.scorch.position.set(fire.pos.x, 0.025, fire.pos.z);
    fire.burnT = 0;
    // things that char as this fire burns them: their materials darken, glow with embers, then cool
    if (fire.burns) {
      fire.burnMats = []; const seen = new Map();
      fire.burns.traverse(o => {
        if (!o.isMesh || !o.material || o.material.isShaderMaterial || Array.isArray(o.material)) return;
        const m0 = o.material;
        if ((m0.transparent && m0.opacity < 0.9) || (m0.emissiveIntensity || 0) > 0.3 || !m0.color) return;
        let m = seen.get(m0);
        if (!m) { m = m0.clone(); seen.set(m0, m); fire.burnMats.push({ m, c: m0.color.clone(), r: m0.roughness ?? 1, ph: Math.random() * 6 }); }
        o.material = m;
      });
    }
    // V-shaped burn pattern on the wall behind the fire
    if (fire.wallMark) {
      const wm = fire.wallMark;
      fire.vmark = new THREE.Mesh(new THREE.PlaneGeometry(wm.w || 2.4, wm.h || 2.4), new THREE.MeshStandardMaterial({ map: TX.vBurn(), color: '#ffffff', roughness: 1, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
      fire.vmark.position.copy(wm.pos); fire.vmark.rotation.y = wm.ry || 0; fire.vmark.renderOrder = 1; this.group.add(fire.vmark);
    }
    this.fires.push(fire);
    return fire;
  }

  remove(fire) { this.group.remove(fire.group); this.fires = this.fires.filter(f => f !== fire); }

  clear() {
    if (this.shards) { this.shards.count = 0; this.shardN = 0; }
    if (this.debris) { for (const m of this.debris) { this.group.remove(m); m.geometry.dispose(); } this.debris = []; }
    for (const f of this.fires) { this.group.remove(f.group); if (f.scorch) this.group.remove(f.scorch); if (f.vmark) this.group.remove(f.vmark); }
    this.fires = [];
    for (const l of [this.smoke, this.steam, this.embers, this.water, this.burst, this.glass, this.licks]) l.clear();
    for (const f of this.fires) { if (f.scorch) this.group.remove(f.scorch); if (f.vmark) this.group.remove(f.vmark); }
  }

  // Ignite or reignite.
  ignite(fire, amount = 1) { fire.out = false; fire.intensity = Math.max(fire.intensity, amount); fire.max = Math.max(fire.max, amount); }

  // Water arrives at a fire. power ~ litres per second share.
  wet(fire, power) {
    if (fire.out) return;
    const resist = fire.protectedBy ? 0.08 : 1;     // fire under a hood or panel can't be reached
    fire.intensity -= power * resist / (fire.toughness || 1);
    fire.wetT = 0.6;
    fire.steamT += power;
    if (fire.intensity <= 0) {
      fire.intensity = 0; fire.out = true; fire.emberT = 1; fire.smolder = Math.min(45, fire.burnT * 1.5);
      for (let i = 0; i < 14; i++) this.spawnSteam(fire.pos, 1.4);
      if (fire.onOut) fire.onOut(fire);
    }
  }

  spawnSteam(pos, strength = 1) {
    this.steam.spawn({
      pos: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.3 + Math.random() * 0.6, (Math.random() - 0.5) * 0.8)),
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.8, 1.2 + Math.random() * 1.4 * strength, (Math.random() - 0.5) * 0.8),
      life: 1.6 + Math.random() * 1.2, size0: 0.5, size1: 2.4 * strength, alpha: 0.35, color: new THREE.Color('#e6e6e6'), drag: 0.6, fadeIn: 0.2,
    });
  }

  spawnSmokeAt(pos, vel, opts = {}) {
    const p = this.smoke.spawn(Object.assign({
      pos: pos.clone(), vel: vel.clone(), life: 4 + Math.random() * 2, size0: 0.6, size1: 3.2,
      alpha: 0.55, color: this.smokeColor.clone().multiplyScalar(0.8 + Math.random() * 0.4), drag: 0.35, fadeIn: 0.5, spin: (Math.random() - 0.5) * 0.35,
    }, opts));
    // smoke thins out and turns greyer as it cools and mixes with air
    if (!p.color1) p.color1 = p.color.clone().lerp(new THREE.Color('#6d6a66'), 0.45);
    return p;
  }

  // Fireball for backdraft / flashover.
  fireball(origin, dir, power = 1) {
    this.lastFireball = { t: this.time, pos: origin.clone(), power };
    for (let i = 0; i < 160 * power; i++) {
      const v = dir.clone().multiplyScalar(6 + Math.random() * 10).add(new THREE.Vector3((Math.random() - 0.5) * 6, (Math.random() - 0.2) * 5, (Math.random() - 0.5) * 6));
      this.burst.spawn({ pos: origin.clone(), vel: v, life: 0.7 + Math.random() * 0.9, size0: 0.6, size1: 3.6, alpha: 0.9, color: new THREE.Color().setHSL(0.06 + Math.random() * 0.06, 1, 0.5 + Math.random() * 0.2), drag: 2.2, fadePow: 1.5 });
    }
    for (let i = 0; i < 60 * power; i++) this.spawnSmokeAt(origin, dir.clone().multiplyScalar(3 + Math.random() * 4).add(new THREE.Vector3(0, 1.5, 0)), { size1: 4.5, alpha: 0.7, life: 3 + Math.random() * 2 });
  }

  // Chunks of ceiling drywall that break loose in a flashover or backdraft, fall and stay on the floor.
  dropDebris(center, spread = 2, count = 14, ceiling = 2.6) {
    if (!this.debris) this.debris = [];
    if (!this.debrisM) this.debrisM = [new THREE.MeshStandardMaterial({ color: '#d8d4cc', roughness: 0.95 }), new THREE.MeshStandardMaterial({ color: '#3a332c', roughness: 1 })];
    for (let i = 0; i < count; i++) {
      const sh = new THREE.Shape(); const n = 5 + (Math.random() * 3 | 0), r = 0.08 + Math.random() * 0.18;
      for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, rr = r * (0.6 + Math.random() * 0.5); k ? sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.013, bevelEnabled: false }); geo.rotateX(Math.PI / 2);
      const m = new THREE.Mesh(geo, this.debrisM[Math.random() < 0.4 ? 1 : 0]); m.castShadow = true; m.receiveShadow = true;
      m.position.set(center.x + (Math.random() - 0.5) * spread * 2, ceiling - 0.05, center.z + (Math.random() - 0.5) * spread * 2);
      m.userData = { vy: -Math.random() * 0.5, delay: Math.random() * 0.8, spin: new THREE.Vector3((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 6), rest: false };
      this.group.add(m); this.debris.push(m);
      if (this.debris.length > 80) { const old = this.debris.shift(); this.group.remove(old); old.geometry.dispose(); }
    }
    for (let i = 0; i < 10; i++) this.spawnSmokeAt(new THREE.Vector3(center.x + (Math.random() - 0.5) * spread, ceiling - 0.2, center.z + (Math.random() - 0.5) * spread), new THREE.Vector3(0, -0.4, 0), { ceiling, color: new THREE.Color('#b8b2a8'), life: 2.5 });
  }
  updateDebris(dt) {
    if (!this.debris) return;
    for (const m of this.debris) {
      const u = m.userData; if (u.rest) continue;
      if (u.delay > 0) { u.delay -= dt; continue; }
      u.vy -= 9.8 * dt; m.position.y += u.vy * dt;
      m.rotation.x += u.spin.x * dt; m.rotation.y += u.spin.y * dt; m.rotation.z += u.spin.z * dt;
      if (m.position.y <= 0.02) { m.position.y = 0.012 + Math.random() * 0.01; m.rotation.x = (Math.random() - 0.5) * 0.2; m.rotation.z = (Math.random() - 0.5) * 0.2; u.rest = true; }
    }
  }

  // Broken glass that stays on the floor and glints in your light.
  addShard(pos) {
    if (!this.shards) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.05, 0, 0.012, 0.018, 0, 0.045], 3)); g.computeVertexNormals();
      g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
      this.shards = new THREE.InstancedMesh(g, new THREE.MeshPhysicalMaterial({ color: '#d8e8f0', roughness: 0.02, metalness: 0.1, clearcoat: 1, transparent: true, opacity: 0.75, side: THREE.DoubleSide }), 400);
      this.shards.count = 0; this.shards.frustumCulled = false; this.group.add(this.shards); this.shardN = 0;
    }
    if (pos.y > 0.4) return;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler((Math.random() - 0.5) * 0.3, Math.random() * 6.28, (Math.random() - 0.5) * 0.3)), s = 0.5 + Math.random() * 1.2;
    m4.compose(new THREE.Vector3(pos.x, 0.022, pos.z), q, new THREE.Vector3(s, 1, s));
    const i = this.shardN % 400; this.shards.setMatrixAt(i, m4); this.shardN++; this.shards.count = Math.min(400, this.shardN); this.shards.instanceMatrix.needsUpdate = true;
  }

  shatterGlass(pos, normal) {
    for (let i = 0; i < 60; i++) {
      this.glass.spawn({
        pos: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1, (Math.random() - 0.5) * 1, (Math.random() - 0.5) * 0.2)),
        vel: normal.clone().multiplyScalar(1 + Math.random() * 3).add(new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2)),
        life: 1.2, size0: 0.05, size1: 0.04, alpha: 0.9, color: new THREE.Color('#cfe6f2'), gravity: -9.8, stretch: 2, shard: true,
      });
    }
  }

  update(dt, camera, ctx = {}) {
    this.time += dt;
    const t = this.time;
    const camPos = camera.getWorldPosition(this.tmp).clone();
    const camQ = camera.getWorldQuaternion(new THREE.Quaternion());
    // flames
    for (const f of this.fires) {
      if (!f.out && f.regrow && f.wetT <= 0 && f.intensity < f.max) f.intensity = Math.min(f.max, f.intensity + f.regrow * dt * (f.protectedBy ? 3 : 1));
      if (f.wetT > 0) f.wetT -= dt;
      if (f.steamT > 0.25 && Math.random() < 0.6) { this.spawnSteam(f.pos, 0.8); f.steamT = 0; }
      const vis = !f.out && f.intensity > 0.01 && !f.hidden;
      f.group.visible = vis;
      if (f.scorch) { if (vis) f.burnT += dt * f.intensity; f.scorch.material.opacity = Math.min(0.85, f.burnT / 25); const sc = f.radius * (1.2 + Math.min(1, f.burnT / 40)); f.scorch.scale.set(sc, sc, sc); f.scorch.visible = f.pos.y < 1.3 && !f.noScorch;
        // the cracks glow as embers while the fire is on them and fade slowly after it's knocked down, flickering
        const want = f.out ? 0 : (f.intensity || 0) * Math.min(1, f.burnT / 12); f.scorchHeat = (f.scorchHeat || 0) + (want - (f.scorchHeat || 0)) * Math.min(1, dt * (want > (f.scorchHeat || 0) ? 0.6 : 0.06));
        const m = f.scorch.material; if (m.emissiveMap) m.emissiveIntensity = f.scorchHeat * (1.6 + Math.sin(f.burnT * 9.1 + f.pos.x) * 0.35 + Math.sin(f.burnT * 4.3) * 0.25);
        // once the flames are knocked down, the still-hot char keeps letting a few sparks drift up off the floor
        if (f.out && f.scorchHeat > 0.15 && f.scorch.visible && Math.random() < dt * f.scorchHeat * 4) { const rr = f.scorch.scale.x * 0.6, a = Math.random() * 6.283;
          this.embers.spawn({ pos: new THREE.Vector3(f.pos.x + Math.cos(a) * rr * Math.random(), 0.05, f.pos.z + Math.sin(a) * rr * Math.random()), vel: new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.25 + Math.random() * 0.4, (Math.random() - 0.5) * 0.2), life: 0.8 + Math.random() * 1.2, size0: 0.02 + Math.random() * 0.02, size1: 0.006, alpha: 0.9, color: new THREE.Color('#ff7a26') }); } }
      if (f.vmark) f.vmark.material.opacity = Math.min(0.92, f.burnT / 28);
      if (f.burnMats) {
        const k = Math.min(1, f.burnT / 40);
        if (f.out && f.emberT > 0) f.emberT = Math.max(0, f.emberT - dt / 35);
        const ember = vis ? f.intensity : (f.out ? (f.emberT || 0) * 0.6 : 0);
        for (const b of f.burnMats) {
          b.m.color.copy(b.c).lerp(CHAR_C, k * 0.92);
          if (b.m.roughness !== undefined) b.m.roughness = b.r + (1 - b.r) * k;
          if (b.m.sheen !== undefined) b.m.sheen = Math.max(0, (b.m.sheen || 0) * (1 - k * 0.05));
          if (b.m.emissive) { b.m.emissive.copy(EMBER_C); b.m.emissiveIntensity = k * ember * 0.7 * (0.7 + 0.3 * Math.sin(t * 2.3 + b.ph)); }
        }
      }
      // after knockdown a charred fuel package keeps smouldering for a while: thin grey wisps
      if (f.out && f.smolder > 0) {
        f.smolder -= dt;
        if (Math.random() < dt * 3 * (0.25 + f.smolder / 45)) {
          const p = f.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * f.radius * 1.2, 0.1, (Math.random() - 0.5) * f.radius * 1.2));
          this.spawnSmokeAt(p, new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.45 + Math.random() * 0.4, (Math.random() - 0.5) * 0.2), { ceiling: f.room && f.room.ceiling ? f.room.ceiling : 30, color: new THREE.Color('#7d7872').multiplyScalar(0.7 + Math.random() * 0.3), life: 4 });
        }
        if (f.emberT > 0.3 && Math.random() < dt * 1.2) this.embers.spawn({ pos: f.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * f.radius, 0.15, (Math.random() - 0.5) * f.radius)), vel: new THREE.Vector3(0, 0.6 + Math.random() * 0.6, 0), life: 0.8, size0: 0.025, size1: 0.01, alpha: 1, color: new THREE.Color('#ff7a2a'), drag: 0.4 });
      }
      if (!vis) continue;
      const I = f.intensity;
      f.quads.forEach((q, i) => {
        const s = q.userData.s, ph = q.userData.ph;
        const h = f.height * s * (0.45 + I * 0.65) * (0.88 + Math.sin(t * 6.3 + ph) * 0.07 + Math.sin(t * 13.1 + ph * 2) * 0.04);
        const w = (f.radius * 2 * s * (0.65 + I * 0.45) + 0.2) * 0.72;
        q.scale.set(w, h, 1);
        q.position.copy(q.userData.off); q.position.y = h * 0.5 - 0.05;
        q.position.x += Math.sin(t * 2.1 + ph) * 0.04 * f.radius; q.position.z += Math.cos(t * 1.7 + ph) * 0.04 * f.radius;
        q.quaternion.copy(camQ);
        // sit the flame sheets a little behind the fuel's middle (as seen from you), so the front of a pallet stack or a sofa shows in front of the fire's base
        { const bx = f.pos.x + q.position.x - camPos.x, bz = f.pos.z + q.position.z - camPos.z, bl = Math.hypot(bx, bz) || 1; q.position.x += bx / bl * f.radius * 0.35; q.position.z += bz / bl * f.radius * 0.35; }
        q.material.uniforms.time.value = t;
        q.material.uniforms.intensity.value = Math.min(1.25, 0.5 + I * 0.75);
      });
      if (f.glow) { const gs = f.radius * (2.2 + I * 1.5); f.glow.scale.set(gs, gs, gs); f.glow.material.opacity = (0.32 + Math.sin(t * 11 + f.radius) * 0.06) * I; f.glow.visible = f.pos.y < 1.3; }
      // tongues of flame that break off and rise
      if (Math.random() < dt * 22 * I * (0.5 + f.radius)) {
        const p = f.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * f.radius * 1.0, f.height * (0.45 + Math.random() * 0.35) * (0.45 + I * 0.65), (Math.random() - 0.5) * f.radius * 1.0));
        this.licks.spawn({ pos: p, vel: new THREE.Vector3((Math.random() - 0.5) * 0.4, 1.0 + Math.random() * 1.0, (Math.random() - 0.5) * 0.4), life: 0.22 + Math.random() * 0.2, size0: 0.14 + f.radius * 0.22, size1: 0.04, alpha: 0.6, color: new THREE.Color().setHSL(0.045 + Math.random() * 0.04, 1, 0.45), drag: 0.5, rot: (Math.random() - 0.5) * 0.4, spin: (Math.random() - 0.5) * 0.8, stretch: 1.6, fadePow: 1.3 });
      }
      // smoke from flames
      const room = f.room;
      const ceiling = room && room.ceiling ? room.ceiling : 30;
      if (Math.random() < dt * 6 * f.smokeRate * (0.3 + I)) {
        const p = f.pos.clone(); p.y += f.height * 0.8;
        this.spawnSmokeAt(p, new THREE.Vector3((Math.random() - 0.5) * 0.6, 1.4 + Math.random(), (Math.random() - 0.5) * 0.6), {
          ceiling, color: (f.smokeColor || this.smokeColor).clone().multiplyScalar(0.7 + Math.random() * 0.5), life: room && room.ceiling ? 3.5 : 7,
        });
      }
      if (Math.random() < dt * 14 * I) {
        const p = f.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * f.radius, f.height * 0.5, (Math.random() - 0.5) * f.radius));
        this.embers.spawn({ pos: p, vel: new THREE.Vector3((Math.random() - 0.5) * 1.2, 1.5 + Math.random() * 2.5, (Math.random() - 0.5) * 1.2), life: 1 + Math.random() * 2, size0: 0.035 + Math.random() * 0.04, size1: 0.012, alpha: 1, color: new THREE.Color().setHSL(0.06 + Math.random() * 0.06, 1, 0.55 + Math.random() * 0.2), drag: 0.25, ceiling, stretch: 1.8, spin: (Math.random() - 0.5) * 6 });
      }
    }
    // fire lights: brightest nearby fires
    const lit = this.fires.filter(f => !f.out && !f.hidden && f.intensity > 0.02)
      .map(f => ({ f, d: f.pos.distanceToSquared(camPos) / (0.3 + f.intensity * f.radius) }))
      .sort((a, b) => a.d - b.d);
    this.lights.forEach((l, i) => {
      const e = lit[i];
      if (!e) { l.intensity = 0; return; }
      l.position.copy(e.f.pos); l.position.y += e.f.height * 0.5;
      l.intensity = (6 + e.f.radius * 10) * e.f.intensity * (0.8 + Math.sin(t * 13 + i) * 0.12 + Math.sin(t * 29 + i * 2) * 0.08) * (ctx.lightScale || 1);
      l.distance = 6 + e.f.radius * 8;
    });
    // hand the same four fires to the smoke shader so the haze around them glows
    this.lights.forEach((l, i) => { const v = FIRE_L.value[i]; v.set(l.position.x, l.position.y, l.position.z, l.intensity); });
    // smoke spreads under ceilings
    this.smoke.update(dt, (p, dt) => {
      if (p.ceiling && p.pos.y > p.ceiling - 0.4) { p.pos.y = p.ceiling - 0.4; p.vel.y = 0; p.vel.x += (Math.random() - 0.5) * 3 * dt; p.vel.z += (Math.random() - 0.5) * 3 * dt; }
      if (ctx.smokeHook) return ctx.smokeHook(p, dt);
    });
    this.steam.update(dt);
    this.embers.update(dt, p => { if (p.ceiling && p.pos.y > p.ceiling - 0.1) return false; });
    this.burst.update(dt);
    this.licks.update(dt);
    this.updateDebris(dt);
    this.glass.update(dt, p => { if (p.pos.y < 0.02) { if (p.shard && !p.landed) { p.landed = true; this.addShard(p.pos); } p.pos.y = 0.02; p.vel.set(0, 0, 0); } });
  }
}

// ------------------------------------------------------------ water stream
export class Stream {
  constructor(fx) { this.fx = fx; this.carry = 0; }
  // origin, dir: Vector3. pattern 'straight'|'fog'. Returns nothing; particles live in fx.water.
  emit(dt, origin, dir, pattern) {
    const straight = pattern === 'straight';
    const rate = straight ? 260 : 340;
    this.carry += rate * dt;
    const n = Math.floor(this.carry); this.carry -= n;
    const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(right, dir).normalize();
    for (let i = 0; i < n; i++) {
      const spread = straight ? 0.025 : 0.45;
      const a = Math.random() * Math.PI * 2, r = (straight ? Math.random() : Math.sqrt(Math.random())) * spread;
      const d = dir.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
      const speed = straight ? 21 + Math.random() * 3 : 11 + Math.random() * 4;
      this.fx.water.spawn({
        pos: origin.clone().addScaledVector(d, Math.random() * 0.3), vel: d.multiplyScalar(speed),
        life: straight ? 1.6 : 0.85, size0: straight ? 0.06 : 0.08, size1: straight ? 0.14 : 0.35, alpha: straight ? 0.75 : 0.32,
        color: new THREE.Color('#d6e6f0'), gravity: straight ? -6 : -3, drag: straight ? 0.15 : 1.6, fadePow: 4, water: true, power: straight ? 1 : 0.6, pattern, rot: 0, spin: 0,
      });
    }
  }
}
