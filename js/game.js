// Game core: renderer, player, tools, hose, hazards, missions and the HUD.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Lens pass: heat shimmer, a little colour fringing when hurt, vignette and fine film grain.
const LensShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, heat: { value: 0 }, hurt: { value: 0 }, aspect: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time, heat, hurt, aspect; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
    void main(){
      vec2 uv = vUv;
      // rising heat shimmer, strongest low in the view where the hot gas rolls
      float w = heat * 0.0035;
      uv.x += sin(uv.y * 38.0 + time * 6.0) * w + sin(uv.y * 91.0 - time * 9.0) * w * 0.4;
      uv.y += cos(uv.x * 30.0 + time * 4.5) * w * 0.6;
      vec2 c = uv - 0.5; c.x *= aspect;
      float ca = hurt * 0.006 + heat * 0.0015;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + c * ca).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - c * ca).b;
      float v = smoothstep(1.15, 0.35, length(c));
      col *= mix(0.72, 1.0, v);
      col += (h(uv * 900.0 + fract(time) * 37.0) - 0.5) * 0.018;
      gl_FragColor = vec4(col, 1.0);
    }`,
};
import * as MD from './models.js';
import { SKIN_LIGHT } from './people.js';
import * as TX from './textures.js';
import { World } from './world.js';
import { FireSystem, Stream } from './fx.js';
import { LEVELS } from './levels.js';
import { GFX, MOBILE, PlanarReflection, puddleMaterial, revertAll, wetWallMaterial, streamMaterial } from './gfx.js';

const $ = id => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const STAND = 1.66, CROUCH = 0.98;
const SOOT_C = new THREE.Color('#1e1a16');

const SKY_V = `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; gl_Position.z = gl_Position.w; }`;
const SKY_F = `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; uniform float stars; varying vec3 vW;
float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
void main(){ vec3 d = normalize(vW - cameraPosition); float y = d.y;
  vec3 c = y > 0.0 ? mix(mid, top, pow(y, 0.6)) : mix(mid, bot, pow(-y, 0.5));
  if (stars > 0.0 && y > 0.05) { vec3 g = floor(d * 380.0); float s = step(0.9965, h(g)); c += vec3(s) * stars * (0.5 + 0.5 * h(g + 1.0)); }
  gl_FragColor = vec4(c, 1.0); }`;

export class Game {
  constructor(opts) {
    this.opts = opts;
    this.save = opts.save; this.audio = opts.audio; this.input = opts.input; this.ui = opts.ui;
    const canvas = opts.canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.xr.enabled = true;
    this.quality = 1;
    // if a device can't compile the newer shader touches (rim light, skin, fog pockets, puddles), drop them all and carry on
    this.renderer.debug.onShaderError = (gl, program, vs, fs) => {
      try { console.warn('shader error, using plain materials', gl.getShaderInfoLog(fs) || gl.getShaderInfoLog(vs) || gl.getProgramInfoLog(program)); } catch (e) { /* ignore */ }
      if (!GFX.broken) { GFX.broken = true; this.gfxRevert = true; }
    };
    this.refl = MOBILE ? null : new PlanarReflection();
    this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    this.camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 400);
    this.rig = new THREE.Group(); this.rig.add(this.camera); this.scene.add(this.rig);
    this.fog = new THREE.FogExp2('#000000', 0.004); this.scene.fog = this.fog;
    // sky dome
    this.skyU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, stars: { value: 0 } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: SKY_V, fragmentShader: SKY_F, side: THREE.BackSide, depthWrite: false, fog: false }));
    this.sky.renderOrder = -10; this.scene.add(this.sky);
    this.hemi = new THREE.HemisphereLight('#cfd8e0', '#4a4238', 0.6); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff2dc', 2); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03;
    const sc = this.sun.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 120;
    this.scene.add(this.sun); this.scene.add(this.sun.target);
    // daylight bounce: soft light from the side away from the sun, so the shaded sides of people and walls keep their detail
    this.fill = new THREE.DirectionalLight('#c8d6e8', 0); this.scene.add(this.fill);
    this.helmetLight = new THREE.SpotLight('#fff6e6', 0, 16, 0.42, 0.55, 1.4);
    this.helmetLight.position.set(0.1, 0.12, 0); this.camera.add(this.helmetLight); this.camera.add(this.helmetLight.target);
    this.helmetLight.target.position.set(0, -0.6, -5);
    this.vm = MD.makeViewModel(); this.camera.add(this.vm.root);
    // soft close-range fill so your own gloves and tools stay readable in dark smoke
    this.handFill = new THREE.PointLight('#ffe9d2', 0.9, 1.3, 2); this.handFill.position.set(0.05, 0.12, -0.15); this.camera.add(this.handFill);
    { // attack line: woven jacket texture that repeats along its length, glossier when wet
      const hj = TX.hoseJacket(); const map = hj.map.clone(); map.needsUpdate = true; map.wrapS = map.wrapT = THREE.RepeatWrapping;
      const nmap = hj.normalMap ? hj.normalMap.clone() : null; if (nmap) { nmap.needsUpdate = true; nmap.wrapS = nmap.wrapT = THREE.RepeatWrapping; }
      this.hoseMat = new THREE.MeshPhysicalMaterial({ color: '#c42a20', roughness: 0.82, map, normalMap: nmap, clearcoat: 0, clearcoatRoughness: 0.35 });
      this.couplingMat = new THREE.MeshStandardMaterial({ color: '#b8862e', roughness: 0.3, metalness: 1 });
    }
    this.stream = null;
    this.clock = new THREE.Clock();
    this.running = false; this.paused = true;
    this.levelIndex = 0;
    this.xr = { session: null, right: null, left: null, grips: [], snapT: 0 };
    this.setupXR();
    this.setupPost();
    addEventListener('resize', () => this.resize());
    this.resize();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  // ------------------------------------------------------------ setup
  resize() {
    const w = innerWidth, h = innerHeight;
    const pr = Math.min(devicePixelRatio || 1, this.quality > 1 ? 2 : this.quality < 1 ? 1 : 1.6) * (this.dynScale || 1);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    if (this.composer) { this.composer.setPixelRatio(pr); this.composer.setSize(w, h); if (this.bloom) this.bloom.resolution.set(w * pr * 0.5, h * pr * 0.5); if (this.lens) this.lens.uniforms.aspect.value = w / h; }
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 82 : 70;
    this.camera.updateProjectionMatrix();
  }
  setQuality(q) {
    this.quality = q; this.renderer.shadowMap.enabled = q >= 1;
    // High: a finer shadow map, so the soft shadow edges stay crisp up close; Fast: no skin scattering
    const ms = q > 1 ? 4096 : 2048; if (this.sun.shadow.mapSize.x !== ms) { this.sun.shadow.mapSize.set(ms, ms); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } }
    GFX.sss.value = q < 1 ? 0 : 1;
    // High on a computer: your helmet light casts its own soft shadows, so chair legs, door frames and people throw shadows down the beam
    const hs = q > 1 && !MOBILE;
    if (this.helmetLight.castShadow !== hs) {
      this.helmetLight.castShadow = hs; if (this.vm) this.vm.root.traverse(o => { if (o.isMesh) o.castShadow = false; }); const sh = this.helmetLight.shadow; sh.mapSize.set(1024, 1024); sh.bias = -0.0006; sh.normalBias = 0.02; sh.radius = 3; sh.camera.near = 0.2; sh.camera.far = 16;
      this.scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.needsUpdate = true; }); });
    }
    MD.setDetail(q < 1 ? 0.35 : q > 1 ? 1.3 : 1); this.postSlow = false; this.resize(); }

  // Glow around flames, lights and hot embers, plus the lens pass. Skipped in VR and on the Fast setting,
  // and switched off for good if the device can't run it.
  setupPost() {
    try {
      const size = new THREE.Vector2(innerWidth, innerHeight);
      const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: this.renderer.capabilities.isWebGL2 ? 2 : 0 });
      this.composer = new EffectComposer(this.renderer, rt);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(size.clone().multiplyScalar(0.5), 0.55, 0.45, 0.82);
      this.composer.addPass(this.bloom);
      this.lens = new ShaderPass(LensShader);
      this.composer.addPass(this.lens);
      this.composer.addPass(new OutputPass());
    } catch (e) { console.warn('post effects off', e); this.composer = null; }
  }
  // After a level is built, stop per-frame matrix updates on pieces that never move.
  freezeStatic() {
    const live = new Set();
    const mark = o => { if (o && !o.isObject3D && o.group && o.group.isObject3D) o = o.group; if (!o || !o.isObject3D) return; let p = o; while (p && p !== this.W.root) { live.add(p); p = p.parent; } o.traverse(c => live.add(c)); };
    for (const d of this.W.doors || []) { mark(d.group); mark(d.obj); mark(d.leaf); mark(d.hinge); }
    for (const n of this.W.npcs || []) mark(n.group);
    // flames, smoke, water and their lights move every frame
    if (this.fx && this.fx.group) mark(this.fx.group);
    if (this.V && this.V.obj) mark(this.V.obj.group || this.V.obj);
    for (const w of this.W.windows || []) mark(w.obj);
    for (const r of this.W.rooms || []) { mark(r.layerMesh); mark(r.layerMesh2); }
    [this.engine, this.ambulance, this.car].forEach(mark);
    if (this.level && this.level.def && this.level.def.dynamic) this.level.def.dynamic(this).forEach(mark);
    let n = 0;
    for (const c of this.W.root.children) {
      if (live.has(c)) continue;
      let moving = false; c.traverse(x => { if (live.has(x) || x.isLight || x.isSprite === undefined && false) moving = moving || live.has(x); });
      if (moving) continue;
      if (c.userData.dynamic) continue;
      c.updateMatrixWorld(true); c.traverse(x => { x.matrixAutoUpdate = false; }); n++;
    }
    this.frozen = n;
  }
  usePost() { return this.composer && !this.postBroken && !this.postSlow && !this.renderer.xr.isPresenting && this.quality >= 1; }

  setupXR() {
    const r = this.renderer;
    for (let i = 0; i < 2; i++) {
      const grip = r.xr.getControllerGrip(i);
      grip.addEventListener('connected', e => { grip.userData.hand = e.data.handedness; grip.userData.src = e.data; this.assignHands(); });
      grip.addEventListener('disconnected', () => { grip.userData.hand = null; this.assignHands(); });
      this.rig.add(grip); this.xr.grips.push(grip);
    }
    r.xr.addEventListener('sessionstart', () => { this.xr.session = r.xr.getSession(); this.assignHands(); this.ui.inVR(true); });
    r.xr.addEventListener('sessionend', () => { this.xr.session = null; this.camera.add(this.vm.root); this.layoutVM(); this.ui.inVR(false); if (this.wrist) this.wrist.visible = false; });
  }
  assignHands() {
    if (!this.xr.session) return;
    this.xr.right = this.xr.grips.find(g => g.userData.hand === 'right') || this.xr.grips[0];
    this.xr.left = this.xr.grips.find(g => g.userData.hand === 'left') || this.xr.grips[1];
    this.xr.right.add(this.vm.root);
    this.vm.root.position.set(0, 0, 0); this.vm.root.rotation.set(0, 0, 0);
    if (!this.wrist) {
      this.wristCanvas = document.createElement('canvas'); this.wristCanvas.width = 512; this.wristCanvas.height = 256;
      this.wristTex = new THREE.CanvasTexture(this.wristCanvas); this.wristTex.colorSpace = THREE.SRGBColorSpace;
      this.wrist = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.08), new THREE.MeshBasicMaterial({ map: this.wristTex, transparent: true }));
      this.wrist.position.set(0, 0.04, 0.05); this.wrist.rotation.set(-1.0, 0, 0);
    }
    if (this.xr.left) { this.xr.left.add(this.wrist); this.wrist.visible = true; }
    // gloved hands on both controllers, with a short coat cuff
    if (!this.xrHands) {
      const mk = side => {
        const g = new THREE.Group();
        const glove = MD.makeGlove(side); glove.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2; glove.position.set(0, -0.01, 0.07); g.add(glove);
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.12, 20, 1, true), MD.M.turnout); cuff.rotation.x = Math.PI / 2; cuff.position.set(0, -0.01, 0.2); g.add(cuff);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.02, 20, 1, true), MD.M.reflect); band.rotation.x = Math.PI / 2; band.position.set(0, -0.01, 0.23); g.add(band);
        g.userData.glove = glove; return g;
      };
      this.xrHands = { r: mk(1), l: mk(-1) };
    }
    if (this.xr.right) this.xr.right.add(this.xrHands.r);
    if (this.xr.left) this.xr.left.add(this.xrHands.l);
    this.layoutVM();
  }
  // In VR the gloves follow the controllers: trigger bends the index finger, grip closes the rest.
  updateXRHands(dt) {
    const s = this.xr.session; if (!s || !this.xrHands) return;
    for (const src of s.inputSources) {
      const gp = src.gamepad; if (!gp) continue;
      const hand = src.handedness === 'left' ? this.xrHands.l : this.xrHands.r;
      const v = i => (gp.buttons[i] ? gp.buttons[i].value || (gp.buttons[i].pressed ? 1 : 0) : 0);
      const holding = src.handedness !== 'left' && (this.P.tool === 'nozzle' || this.P.tool === 'axe');
      const trig = holding ? Math.max(0.75, v(0)) : v(0), sq = holding ? 0.95 : v(1);
      const touchThumb = gp.buttons[3] && gp.buttons[3].touched || gp.buttons[4] && gp.buttons[4].touched || gp.buttons[5] && gp.buttons[5].touched;
      hand.userData.cur = hand.userData.cur || { t: 0, q: 0, th: 0 };
      const c = hand.userData.cur, k = Math.min(1, dt * 18);
      c.t += (trig - c.t) * k; c.q += (sq - c.q) * k; c.th += ((touchThumb || holding ? 0.8 : 0.15) - c.th) * k;
      hand.userData.glove.userData.curl([0.1 + c.t * 0.85, 0.1 + c.q * 0.88, 0.12 + c.q * 0.88, 0.14 + c.q * 0.86], c.th, 0.25 * (1 - c.q));
    }
  }
  async enterVR() {
    if (!navigator.xr) return false;
    try {
      const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
      this.renderer.xr.setReferenceSpaceType('local-floor');
      await this.renderer.xr.setSession(s);
      return true;
    } catch (e) { return false; }
  }

  // ------------------------------------------------------------ level API
  env(o) {
    const night = o.sky === 'night';
    this.night = night; this.indoor = !!o.indoor;
    if (night) {
      this.skyU.top.value.set('#03060d'); this.skyU.mid.value.set('#141a26'); this.skyU.bot.value.set('#07080a'); this.skyU.stars.value = 0.9;
      this.hemi.color.set('#6a7aa0'); this.hemi.groundColor.set('#1a1612'); this.hemi.intensity = 0.32;
      this.sun.color.set('#9fb4e0'); this.sun.intensity = 0.35; this.sun.position.set(-20, 40, 15);
      this.baseFog = { color: new THREE.Color('#0b0d12'), d: 0.018 };
      this.renderer.toneMappingExposure = 1.15;
      this.scene.environment = null;
      if (this.fill) this.fill.intensity = 0;
    } else {
      this.skyU.top.value.set('#5d86b5'); this.skyU.mid.value.set('#c9d6e0'); this.skyU.bot.value.set('#6f6a60'); this.skyU.stars.value = 0;
      this.hemi.color.set('#d6e2ee'); this.hemi.groundColor.set('#5a5246'); this.hemi.intensity = o.ambient ?? 0.7;
      this.sun.color.set('#fff0d8'); this.sun.intensity = o.sun ?? 2; this.sun.position.set(25, 40, 18);
      this.baseFog = { color: new THREE.Color('#b8c2c8'), d: o.indoor ? 0.004 : 0.006 };
      this.renderer.toneMappingExposure = 1.0;
      this.scene.environment = this.envTex;
      if (this.fill) { this.fill.position.set(-25, 12, -18); this.fill.intensity = o.indoor ? 0.3 : 0.9; }
    }
    this.helmetLight.intensity = night || o.indoor ? 26 : 0;
    this.fog.color.copy(this.baseFog.color); this.fog.density = this.baseFog.d;
  }
  lamp(list, color = '#ffd29a', intensity = 30) {
    for (const p of list) { const l = new THREE.PointLight(color, intensity, 26, 1.6); l.position.copy(p); this.W.root.add(l); }
  }
  flashLight(pos) {
    const a = new THREE.PointLight('#ff2010', 0, 24, 1.5), b = new THREE.PointLight('#f0f0ff', 0, 20, 1.5);
    a.position.copy(pos); b.position.copy(pos).add(V(0, 0, 1.5));
    this.W.root.add(a, b); this.flash = [a, b];
  }
  npc(o, x, z, ry, poseName) {
    if (o.day === undefined) o = Object.assign({ day: !this.night }, o);
    const p = MD.makePerson(o); MD.pose(p, poseName);
    // stand on the sidewalk, not sunk into it
    let gy = 0; for (const w of this.W.walks || []) if (x > w[0] && x < w[1] && z > w[2] && z < w[3]) gy = Math.max(gy, w[4]);
    this.W.add(p.group, x, gy, z, ry); p.poseName = poseName; p.name = o.name || null; p.talk = 0; this.W.npcs.push(p);
    this.W.collider(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 'npc');
    return p;
  }
  label(p, text) { p.labelText = text; }
  spawn(x, z, yaw) { this.P.pos.set(x, 0, z); this.P.yaw = yaw; this.P.pitch = -0.05; this.spawnPos = V(x, 0, z); }
  obj(id, text, o = {}) { this.objectives.push(Object.assign({ id, text, done: false }, o)); this.ui.objectives(this.objectives); }
  done(id) { const o = this.objectives.find(x => x.id === id); if (o && !o.done) { o.done = true; o.doneAt = this.time; this.ui.objectives(this.objectives); this.audio.ding(); } }
  isDone(id) { const o = this.objectives.find(x => x.id === id); return !!(o && o.done); }
  radio(who, text) {
    this.audio.radio(); this.ui.radio(who, text);
    // the speaker, if standing on scene, talks with their hands for as long as the line lasts
    for (const n of (this.W ? this.W.npcs : [])) if (n.name && n.name === who) n.talkT = 1.5 + String(text).length / 16;
  }
  animatePeople(dt) {
    const cam = this.P.pos;
    for (const n of this.W.npcs) {
      n.talkT = Math.max(0, (n.talkT || 0) - dt);
      n.talk += ((n.talkT > 0 ? 1 : 0) - n.talk) * Math.min(1, dt * 4);
      // turn the head toward the player when they come close
      const gp = n.group.position, dx = cam.x - gp.x, dz = cam.z - gp.z, d = Math.hypot(dx, dz);
      if (d < 7 && !this.preview) {
        let a = Math.atan2(dx, dz) - n.group.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a));
        n.lookT = Math.abs(a) < 1.6 ? a : null;
      } else n.lookT = null;
      // neighbours standing together chat now and then: they turn to each other and talk for a few seconds
      if (n.casual && !n.lookT && !this.preview) {
        if (n.chatMate === undefined) { n.chatMate = null; let bd = 2.2; for (const m of this.W.npcs) { if (m === n || !m.casual) continue; const dd = Math.hypot(m.group.position.x - gp.x, m.group.position.z - gp.z); if (dd < bd) { bd = dd; n.chatMate = m; } } n.chatSeed = Math.random() * 20; }
        const mt = n.chatMate;
        if (mt && ((this.time + n.chatSeed) % 14) < 3.5 && (n.poseName === 'stand' || n.poseName === 'arms_folded')) {
          const mp = mt.group.position; let a = Math.atan2(mp.x - gp.x, mp.z - gp.z) - n.group.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a));
          if (Math.abs(a) < 1.6) { n.lookT = a; if (((this.time + n.chatSeed) % 14) < 1.8 && n.talkT <= 0) n.talk = Math.max(n.talk, 0.35); }
        }
      }
      const target = n.lookT ?? null;
      if (target === null) n.look = n.look === undefined || n.look === null ? null : (Math.abs(n.look) < 0.03 ? null : n.look * (1 - Math.min(1, dt * 2)));
      else n.look = (n.look ?? 0) + (target - (n.look ?? 0)) * Math.min(1, dt * 3);
      MD.pose(n, n.poseName, this.time);
      // firefighters standing out in the cold night give off faint wisps of steam from their shoulders and helmet
      if (this.night && !this.preview && n.parts && n.parts.spine.userData.mask && d < 18) {
        n.steamT = (n.steamT ?? Math.random()) - dt * 1.4;
        if (n.steamT <= 0) {
          n.steamT = 1;
          const sp = n.parts.spine.localToWorld(new THREE.Vector3((Math.random() - 0.5) * 0.36, 0.52 + Math.random() * 0.12, (Math.random() - 0.5) * 0.15));
          if (!this.roomOf || !this.roomOf(sp)) this.fx.spawnSmokeAt(sp, new THREE.Vector3((Math.random() - 0.5) * 0.05, 0.22 + Math.random() * 0.12, (Math.random() - 0.5) * 0.05), { size0: 0.04, size1: 0.32, life: 1.8, alpha: 0.1, color: new THREE.Color('#e8eaec') });
        }
      }
      // on cold nights people outside breathe out little clouds of vapour (faster when they're scared or talking)
      if (this.night && !this.preview && n.parts && n.poseName !== 'lie' && d < 22) {
        const rate = n.poseName === 'frantic' ? 0.9 : n.talk > 0.2 ? 0.6 : 0.3;
        n.breathT = (n.breathT ?? Math.random() * 3) - dt * rate;
        if (n.breathT <= 0) {
          n.breathT = 1;
          const hp = n.parts.head.getWorldPosition(new THREE.Vector3()), fw = new THREE.Vector3(0, 0, 1).applyQuaternion(n.parts.head.getWorldQuaternion(new THREE.Quaternion()));
          if (!this.roomOf || !this.roomOf(hp)) {
            const mouth = hp.addScaledVector(fw, 0.13); mouth.y += 0.02;
            for (let k = 0; k < 2; k++) this.fx.spawnSmokeAt(mouth.clone(), fw.clone().multiplyScalar(0.35 + Math.random() * 0.2).add(new THREE.Vector3(0, 0.12, 0)), { size0: 0.03, size1: 0.28, life: 1.3, alpha: 0.18, color: new THREE.Color('#d8dee4') });
          }
        }
      }
    }
    const v = this.V;
    if (v && v.obj && v.obj.parts) {
      if (v.dragging) { v.obj.move = Math.min(1, (this.P.speedNow || 0) / 1.1); v.obj.dragPhase = (v.obj.dragPhase || 0) + dt * 6 * v.obj.move; MD.pose(v.obj, 'drag', this.time); }
      else if (!v.saved || v.lying) MD.pose(v.obj, 'lie', this.time);
    }
  }
  tip(text, sec = 3) { this.ui.tip(text, sec); }
  act(a) {
    // pick a hand movement from what the action says, unless it names one
    if (!a.anim && typeof a.label === 'string') {
      const l = a.label.toLowerCase();
      if (/pull the (attack )?(hose|line)|hose line/.test(l)) a.anim = 'pull';
      else if (/mask|turnout gear/.test(l)) a.anim = 'mask';
      else if (/open .*door|door open/.test(l)) a.anim = 'push';
    }
    this.W.interact.push(Object.assign({ r: 1.5, priority: 0 }, a));
  }
  zone(z) { this.W.zones.push(Object.assign({ inside: false }, z)); }
  after(sec, fn) { this.timers.push({ t: this.time + sec, fn }); }
  fmt(t) { const m = Math.floor(t / 60), s = Math.floor(t % 60); return `${m}:${String(s).padStart(2, '0')}`; }
  setGearStep(i, n) { this.ui.gearSteps(i, n); }
  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a); }
  roomOf(p) { p = p || this.P.pos; return this.W.roomAt(p.x, p.z); }
  flameSheet() {
    return new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, intensity: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float time; uniform float intensity; varying vec2 vUv;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),u.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x), u.y); }
        float fbm(vec2 p){ float v=0.0,a=0.5; for(int i=0;i<5;i++){ v+=a*noise(p); p*=2.0; a*=0.5; } return v; }
        void main(){ vec2 p = vUv*vec2(5.0,3.5); float n = fbm(p + vec2(time*0.6, time*0.25)) * fbm(p*1.6 - vec2(time*0.3, -time*0.4)) * 2.2;
          float f = smoothstep(0.55 - intensity*0.3, 0.95, n) * intensity; vec3 c = mix(vec3(0.9,0.2,0.0), vec3(1.0,0.75,0.3), f);
          gl_FragColor = vec4(c*1.6, f*0.85); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
  }
  hurt(amount, reason) {
    if (this.over) return;
    this.P.health -= amount; this.P.hurtT = 0.6; this.lastHurt = reason;
    if (amount > 5) { this.shake(Math.min(1, amount / 40)); this.ui.flash(); }
    if (this.P.health <= 0) { this.P.health = 0; this.fail(`${reason || 'You went down'}. Firefighter down.`); }
  }
  swing(strike = false) { this.vmAnim = { kind: 'swing', t: 0, strike }; if (this.P.onAir) this.P.air -= 30; this.T.swings++; setTimeout(() => this.audio.axe(true), 230); }
  // Which button does what, in words for the device being used right now.
  ctl(k) {
    const d = this.xr.session ? 'xr' : this.input.lastDevice === 'pad' ? 'pad' : this.input.lastDevice === 'touch' ? 'touch' : 'keyboard';
    const map = {
      move: { keyboard: 'W A S D', pad: 'the left stick', touch: 'your left thumb on the left side of the screen', xr: 'the left stick' },
      look: { keyboard: 'the mouse (click the game first, or drag if the mouse can\'t lock)', pad: 'the right stick', touch: 'your right thumb on the right side of the screen', xr: 'your head, or the right stick to turn' },
      runHint: { keyboard: 'Hold Shift to run.', pad: 'Hold LB to run.', touch: 'Hold RUN to run.', xr: '' },
      crouch: { keyboard: 'C', pad: 'B', touch: 'the LOW button', xr: 'crouching for real' },
      act: { keyboard: 'E', pad: 'A', touch: 'the ACT button', xr: 'the right grip' },
      tool: { keyboard: 'Q', pad: 'X', touch: 'the TOOL button', xr: 'A on the right controller' },
      spray: { keyboard: 'Space or the left mouse button', pad: 'RT', touch: 'the SPRAY button', xr: 'the right trigger' },
      pattern: { keyboard: 'F', pad: 'Y', touch: 'the FOG button', xr: 'B on the right controller' },
      wipe: { keyboard: 'V', pad: 'RB', touch: 'the WIPE MASK button', xr: '' },
      tic: { keyboard: 'T', pad: 'up on the D-pad', touch: 'the TIC button', xr: '' },
      mayday: { keyboard: 'M', pad: 'the View button', touch: 'the MAYDAY button', xr: 'X on the left controller' },
    };
    return (map[k] || {})[d] || '';
  }

  pullLine(origin, max) {
    const h = { origin: origin.clone(), max, points: [V(origin.x, 0.06, origin.z)], len: 0, mesh: null };
    this.P.hose = h;
    if (!this.P.tools.includes('nozzle')) this.P.tools.unshift('nozzle');
    this.setTool('nozzle');
    this.audio.click();
    this.rebuildHose();
    this.tip('Line pulled. Hold SPRAY (Space / click / RT / trigger) to flow water. Switch pattern with F / Y / FOG.', 5);
    // back at the engine you can stretch more line, up to three extra 50-foot lengths
    this.act({ pos: origin.clone(), r: 2.6, priority: 1, when: () => this.P.hose === h && (h.extra || 0) < 3 && h.len > h.max * 0.4,
      label: 'Add 50 ft of hose', on: () => { h.max += 15; h.extra = (h.extra || 0) + 1; this.audio.click(); this.tip(`Another length added. You have ${Math.round(h.max * 3.28)} ft of line now. Walk back toward the engine to take up slack.`, 4); } });
  }
  rebuildHose() {
    const h = this.P.hose; if (!h) return;
    if (h.mesh) { this.W.root.remove(h.mesh); h.mesh.geometry.dispose(); }
    const pts = [h.origin.clone(), ...h.points];
    if (pts.length < 2) return;
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    h.mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.min(400, pts.length * 4), 0.045, 10), this.hoseMat);
    h.mesh.castShadow = true; h.mesh.receiveShadow = true; this.W.root.add(h.mesh);
    const L = curve.getLength();
    if (this.hoseMat.map) this.hoseMat.map.repeat.set(L / 0.35, 1); if (this.hoseMat.normalMap) this.hoseMat.normalMap.repeat.set(L / 0.35, 1);
    // brass couplings every 50 feet of line
    h.couplings = h.couplings || [];
    const need = Math.floor(L / 15);
    while (h.couplings.length < need) {
      const c = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.12, 16), this.couplingMat); body.rotation.z = Math.PI / 2; c.add(body);
      for (const sx of [-0.045, 0.045]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.008, 6, 16), this.couplingMat); r.rotation.y = Math.PI / 2; r.position.x = sx; c.add(r); }
      for (let k = 0; k < 2; k++) { const lug = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.03, 3, 6), this.couplingMat); lug.position.set(0, Math.cos(k * Math.PI) * 0.068, Math.sin(k * Math.PI) * 0.068); c.add(lug); }
      c.traverse(o => { if (o.isMesh) o.castShadow = true; });
      this.W.root.add(c); h.couplings.push(c);
    }
    h.couplings.forEach((c, i) => {
      const u = Math.min(1, (i + 1) * 15 / L); const p = curve.getPointAt(u), tng = curve.getTangentAt(u);
      c.position.copy(p); c.position.y = Math.max(c.position.y, 0.06); c.quaternion.setFromUnitVectors(V(1, 0, 0), tng.normalize()); c.visible = i < need;
    });
    if (!h.tail) { const tg = new THREE.CylinderGeometry(0.045, 0.045, 1, 8); tg.translate(0, 0.5, 0); h.tail = new THREE.Mesh(tg, this.hoseMat); h.tail.castShadow = true; this.W.root.add(h.tail); }
  }

  victim(person, o) {
    this.V = Object.assign({ obj: person, found: false, dragging: false, condition: 100 }, o);
    const V_ = this.V;
    this.act({
      pos: o.pos.clone().add(V(0, 0.4, 0)), r: 1.6, priority: 3, follow: person.group,
      when: () => !V_.dragging && !V_.saved,
      label: () => `Grab ${V_.name} and drag`,
      anim: 'grab', on: () => { V_.found = true; V_.dragging = true; this.prevTool = this.P.tool; this.setTool('hands'); this.audio.thud(); MD.pose(person, 'drag'); this.tip('Dragging. Back out toward the exit. Press ACT to set down.', 4); },
    });
  }
  drop() {
    const v = this.V; if (!v || !v.dragging) return;
    v.dragging = false; MD.pose(v.obj, 'lie');
    this.setTool(this.prevTool && this.P.tools.includes(this.prevTool) ? this.prevTool : this.P.tools[0] || 'hands');
  }

  forcibleEntry(door, cb) {
    const labels = ['Set the halligan in the gap by the lock', 'Drive the halligan in (strike with the axe)', 'Drive it deeper (strike)', 'One more strike', 'Pry the door open (hold)'];
    door.feStage = 0;
    this.act({
      pos: door.pos.clone().add(V(0, 0, 0.75)), r: 1.5, tool: 'axe', priority: 1, fe: door,
      when: () => door.locked && (!door.mustFeel || door.felt),
      label: () => labels[door.feStage], hold: () => (door.feStage === 4 ? 1.2 : 0),
      on: () => {
        if (door.feStage === 0) { this.audio.axe(true); this.vmAnim = { kind: 'set', t: 0 }; }
        else if (door.feStage < 4) { this.swing(true); }
        else { door.locked = false; door.setOpen(1); this.audio.pop(); this.shake(0.3); cb && cb(); return; }
        door.feStage++;
      },
    });
  }
  feelDoor(door, hot) {
    door.mustFeel = true;
    this.act({
      pos: door.pos.clone().add(V(0, 0, door.name === 'bedroom door' ? 0.6 : 0.75)), r: 1.5, priority: 2,
      when: () => !door.felt && door.target === 0, anim: 'feel',
      label: 'Feel the door with the back of your glove',
      on: () => {
        door.felt = true; this.S.feltDoors = (this.S.feltDoors || 0) + 1;
        this.tip(hot ? 'HOT. Heavy fire behind this door. Smoke is puffing in and out at the gap.' : 'Warm, not hot. The fire is not right behind this door.', 4);
        if (hot) { this.audio.burst({ type: 'highpass', freq: 3000, gain: 0.2, decay: 0.5 }); this.hurt(3, 'Hot door'); }
      },
    });
  }

  win() {
    if (this.over) return;
    this.over = true; this.won = true;
    const L = this.level.def;
    const stars = Math.max(1, Math.min(3, L.rate ? L.rate(this) : 2));
    const res = { id: L.id, stars, time: this.time, air: Math.round(this.P.air), health: Math.round(this.P.health), S: this.S, objectives: this.objectives };
    this.after(1.6, () => { this.paused = true; this.ui.debrief(true, res, this); });
    this.audio.ding();
    if (this.onResult) this.onResult(res);
  }
  fail(msg) {
    if (this.over) return;
    this.over = true; this.won = false;
    this.audio.fail();
    this.after(1.4, () => { this.paused = true; this.ui.debrief(false, { msg, id: this.level.def.id, time: this.time }, this); });
  }

  // ------------------------------------------------------------ level lifecycle
  load(index) {
    this.unload();
    this.levelIndex = index;
    const def = LEVELS[index];
    this.W = new World(this.scene);
    this.fx = new FireSystem(this.W.root, this.audio);
    this.stream = new Stream(this.fx);
    this.P = { pos: V(0, 0, 0), yaw: 0, pitch: 0, crouch: false, eye: STAND, air: 4500, health: 100, masked: false, onAir: false, tools: [], tool: 'hands', hose: null, pattern: 'straight', stillT: 0, breathT: 0, hurtT: 0, lowAir: false };
    this.ambulance = null; this.ticOn = false; this.wetMarks = []; this.gloveWear = { wet: 0, soot: 0, dripT: 0, lastWet: -1, lastSoot: -1 };
    this.visorHits = 0; this.visorBreath = 0; this.visorWipe = false; if (this.ui && this.ui.visorReset) this.ui.visorReset();
    this.S = {}; this.V = null; this.objectives = []; this.timers = []; this.time = 0;
    this.puddles = []; this.streamMesh = null;
    this.T = { look: 0, moved: 0, crouch: 0, swings: 0, swaps: 0, pattern: 0, mayday: 0, spray: 0 };
    this.over = false; this.won = false; this.shakeAmt = 0; this.flash = null; this.engine = null; this.house = null;
    this.level = { def, update: null };
    this.ui.objectives([]);
    def.build(this);
    this.freezeStatic();
    if (!this.P.tools.length) this.P.tools = [];
    this.setTool(this.P.tools.includes('nozzle') ? 'nozzle' : (this.P.tools[0] || 'hands'));
    this.sun.target.position.set(this.P.pos.x, 0, this.P.pos.z);
    this.ui.levelTitle(def);
    this.applyPlayer();
    this.paused = false; this.running = true; this.preview = false;
    this.layoutVM();
  }
  unload() {
    if (this.W) { this.fx.clear(); this.W.dispose(); }
    this.W = null;
  }
  setTool(t) {
    this.P.tool = t;
    const vm = this.vm;
    vm.nozzle.visible = t === 'nozzle'; vm.axe.visible = t === 'axe'; vm.halligan.visible = t === 'axe';
    if (vm.setGrip) vm.setGrip(t);
    this.ui.tool(t, this.P.pattern);
    this.layoutVM();
    this.vmSwap = { t: 0 }; // bring the new tool up from below the view
  }
  layoutVM() {
    const vm = this.vm, t = this.P ? this.P.tool : 'hands';
    const inXR = !!this.xr.session;
    vm.left.visible = !inXR; vm.right.visible = !inXR;
    if (inXR) {
      vm.root.rotation.set(0, 0, 0); vm.root.position.set(0, 0, 0);
      vm.nozzle.position.set(0, -0.02, -0.06); vm.nozzle.rotation.set(-0.5, 0, 0);
      vm.axe.position.set(0, -0.05, 0.05); vm.axe.rotation.set(-1.0, 0, 0);
      vm.halligan.visible = false;
      return;
    }
    if (t === 'nozzle') {
      vm.nozzle.position.set(0.1, -0.22, -0.48); vm.nozzle.rotation.set(0.04, 0.02, 0);
      vm.right.position.set(0.12, -0.3, -0.43); vm.right.rotation.set(0.5, 0.25, 0.1);
      vm.left.position.set(0.06, -0.2, -0.66); vm.left.rotation.set(0.35, -0.4, -0.4);
    } else if (t === 'axe') {
      vm.axe.position.set(0.3, -0.42, -0.42); vm.axe.rotation.set(-0.25, 0.25, -0.35);
      vm.right.position.set(0.3, -0.37, -0.42); vm.right.rotation.set(0.3, 0.2, 0.1);
      vm.halligan.position.set(-0.3, -0.5, -0.5); vm.halligan.rotation.set(-0.35, -0.1, 0.3);
      vm.left.position.set(-0.3, -0.36, -0.47); vm.left.rotation.set(0.3, -0.2, -0.1);
    } else {
      vm.right.position.set(0.18, -0.38, -0.5); vm.right.rotation.set(0.9, 0.15, 0.1);
      vm.left.position.set(-0.18, -0.38, -0.5); vm.left.rotation.set(0.9, -0.15, -0.1);
    }
    vm.base = { n: vm.nozzle.position.clone(), a: vm.axe.position.clone(), ar: vm.axe.rotation.clone(), r: vm.right.position.clone(), l: vm.left.position.clone(), rr: vm.right.rotation.clone(), lr: vm.left.rotation.clone(), h: vm.halligan.position.clone() };
    this.gripT = -1; vm.root.rotation.set(0, 0, 0); vm.root.position.set(0, 0, 0);
  }
  applyPlayer() {
    const P = this.P;
    this.rig.position.copy(P.pos);
    if (!this.xr.session) {
      this.rig.rotation.set(0, P.yaw, 0);
      this.camera.position.set(0, P.eye, 0);
      this.camera.rotation.set(P.pitch, 0, 0, 'YXZ');
    }
    this.updateBodyModel();
  }

  // Your own body under the camera: turnout coat, air pack straps, radio, pants and boots.
  // You see it when you look down, and it casts your shadow. Legs step as you walk and fold when you stay low.
  updateBodyModel() {
    if (!this.bodyModel) {
      const b = MD.makePerson({ outfit: 'turnout', skin: '#c58c66', height: 1.8, worn: true, build: 1, tools: false, helmetOff: false, noContact: true });
      const p = b.parts;
      // on the real body the head and arms are folded away to nothing (the gloved arms you see are the view model's)
      if (b.mh) { p.neck.scale.setScalar(0.001); p.L.sh.scale.setScalar(0.001); p.R.sh.scale.setScalar(0.001); }
      else { p.head.visible = false; p.neck.visible = false; p.L.sh.visible = false; p.R.sh.visible = false; }
      // regulator hose from the mask down to the pack's waist strap (shown once the mask is on)
      const hoseM = MD.mat('#1a1a1a', 0.7);
      const regG = new THREE.Group();
      const reg = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.04, 0.5, 0.12), V(0.1, 0.36, 0.17), V(0.15, 0.12, 0.15), V(0.14, -0.08, 0.1)]), 20, 0.014, 8), hoseM);
      regG.add(reg);
      for (let k = 0; k < 10; k++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.0155, 0.003, 4, 10), hoseM); const pt = reg.geometry.parameters.path.getPoint(k / 10); r.position.copy(pt); regG.add(r); }
      p.spine.add(regG); p.spine.userData.regOn = regG;
      b.group.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
      b.group.rotation.y = Math.PI;
      this.rig.add(b.group);
      this.bodyModel = b;
    }
    const b = this.bodyModel, p = b.parts, P = this.P;
    b.group.visible = !this.xr.session && !this.preview && !!this.W;
    if (!b.group.visible) return;
    // before you go on air the mask hangs at your chest and the hood sits at your neck; once masked they're on your face
    const sd = p.spine.userData;
    if (sd.mask) sd.mask.visible = !P.masked; if (sd.lpHose) sd.lpHose.visible = !P.masked; if (sd.hood) sd.hood.visible = !P.masked;
    if (sd.regOn) sd.regOn.visible = !!P.masked;
    // your own PASS unit on the shoulder strap: a green blink while you move, flashing red as it pre-alarms when you stand still too long
    if (sd.passLed) { const t = this.time || 0, st = P.stillT || 0; if (st > 16) { sd.passLed.emissive.set('#ff2a1a'); sd.passLed.emissiveIntensity = (t * (st > 24 ? 6 : 3)) % 1 < 0.5 ? 3 : 0.2; } else { sd.passLed.emissive.set('#30ff60'); sd.passLed.emissiveIntensity = (t * 0.55) % 1 < 0.08 ? 2.6 : 0.15; } }
    if (sd.mask && !P.masked) { const t = this.time || 0, mv = Math.min(1, (P.speedNow || 0) / 2.6); sd.mask.rotation.z = 0.12 + Math.sin((this.bobT || 0) * 0.5) * 0.12 * mv + Math.sin(t * 1.1) * 0.03; }
    const ck = Math.max(0, Math.min(1, (STAND - P.eye) / (STAND - CROUCH)));
    const moving = (P.speedNow || 0) > 0.2, ph = (this.bobT || 0) * 0.5, k = moving ? Math.min(1, P.speedNow / 2.6) : 0;
    const sw = Math.sin(ph) * 0.55 * k;
    // body sits a little behind the eyes, and further back as you crouch so the knees stay out of the view
    b.group.position.set(0, 0, 0.12 + ck * 0.14);
    p.hips.position.y = b.mh ? b.mh.hipsRest.y * (1 - ck * 0.5 / 0.95) : 0.95 - ck * 0.5;
    p.hips.rotation.set(0, 0, 0);
    p.spine.rotation.set(ck * 0.5 + (P.pitch < -0.6 ? 0.05 : 0), 0, 0);
    p.LL.hp.rotation.set(-sw - ck * 1.25, 0, 0.04); p.RL.hp.rotation.set(sw - ck * 1.25, 0, -0.04);
    p.LL.kn.rotation.set(Math.max(0, sw) * 0.9 + ck * 1.75, 0, 0); p.RL.kn.rotation.set(Math.max(0, -sw) * 0.9 + ck * 1.75, 0, 0);
    if (p.LL.an) { p.LL.an.rotation.set(-ck * 0.5, 0, 0); p.RL.an.rotation.set(-ck * 0.5, 0, 0); }
  }

  // ------------------------------------------------------------ shader touches
  // Rim light colour and strength follow the scene: warm near flames, cool at night, gentle in daylight, stronger in smoke
  // so people's outlines read. Puddle ripples settle, and the puddle reflection renders when there are puddles to show it.
  updateGfx(dt) {
    // the helmet light comes on whenever you are inside a building, day missions included, so dark smoky rooms are never pitch black
    if (this.W && this.P && !this.preview) { const inside = this.night || this.indoor || !!(this.W.roomAt && this.W.roomAt(this.P.pos.x, this.P.pos.z)); const want = inside ? 26 : 0; this.helmetLight.intensity += (want - this.helmetLight.intensity) * Math.min(1, dt * 4); if (this.helmetLight.intensity < 0.05) this.helmetLight.intensity = 0; }
    const room = this.roomOf ? this.roomOf() : null, smoke = room ? room.smoke || 0 : 0;
    let burning = 0; if (this.fx && this.fx.fires) for (const f of this.fx.fires) if (!f.out && !f.hidden) burning = Math.max(burning, f.intensity || 0);
    const target = this.night ? 0.2 : 0.11;
    GFX.rim.value += ((target + smoke * 0.12 + burning * 0.06) - GFX.rim.value) * Math.min(1, dt * 2);
    const want = burning > 0.2 ? '#ffa565' : this.night ? '#9cb3e0' : '#fff1dc';
    if (this._rimHex !== want) { this._rimHex = want; this._rimTo = new THREE.Color(want); }
    if (this._rimTo) GFX.rimColor.value.lerp(this._rimTo, Math.min(1, dt * 1.5));
    // faces in shade: skin takes more of the soft sky light in daylight, little at night and less again in smoke
    { const inRoom = this.indoor || !!(this.W && this.W.roomAt && this.P && this.W.roomAt(this.P.pos.x, this.P.pos.z)); const base = this.night ? 1.25 : inRoom ? 1.9 : 2.3, want = base - (base - 1) * Math.min(1, smoke * 0.9);
      SKIN_LIGHT.amb.value += (want - SKIN_LIGHT.amb.value) * Math.min(1, dt * 2);
      const clear = 1 - Math.min(0.85, smoke * 0.9), fillW = (this.night ? 0.08 : inRoom ? 0.38 : 0.5) * clear, rimW = (this.night ? 0.55 : 0.1) * clear;
      SKIN_LIGHT.fill.value += (fillW - SKIN_LIGHT.fill.value) * Math.min(1, dt * 2); SKIN_LIGHT.rim.value += (rimW - SKIN_LIGHT.rim.value) * Math.min(1, dt * 2); }
    // windows of a burning room glow orange from the fire inside and flicker; smoke inside darkens the glass first
    if (this.W.windows && this.W.windows.length && this.fx && this.fx.fires) {
      this._winT = (this._winT || 0) - dt;
      if (this._winT <= 0) { this._winT = 0.25;
        for (const w of this.W.windows) { const g = w.obj.userData.glass; if (!g || !g.material || !g.material.isMeshPhysicalMaterial) continue;
          let heat = 0; for (const f of this.fx.fires) { if (f.out || !f.pos) continue; const d = f.pos.distanceTo(w.pos); if (d < 7) heat = Math.max(heat, (f.intensity || 0) * (1 - d / 7)); }
          const rm = this.W.roomAt(w.pos.x - w.normal.x * 0.6, w.pos.z - w.normal.z * 0.6); w._heat = heat; w._smoke = rm ? rm.smoke || 0 : 0;
          if (!g.userData.c0) g.userData.c0 = g.material.color.clone(); }
      }
      const tt = this.time || 0;
      for (const w of this.W.windows) { const g = w.obj.userData.glass; if (!g || !g.material || !g.material.isMeshPhysicalMaterial || !g.userData.c0 || w.broken) continue;
        const h = w._heat || 0, fl = 0.8 + Math.sin(tt * 11.3 + w.pos.x) * 0.12 + Math.sin(tt * 5.7 + w.pos.z) * 0.08;
        g.material.emissive.setRGB(1, 0.42, 0.1); g.material.emissiveIntensity = h * 2.2 * fl;
        g.material.color.copy(g.userData.c0).multiplyScalar(1 - Math.min(0.8, (w._smoke || 0) * 0.9)); }
    }
    if (this.puddles) for (const q of this.puddles) { const f = q.material.userData.fresh; if (f && f.value > 0) f.value = Math.max(0, f.value - dt * 0.35); }
    // a level with a street outside at night keeps the mirror image on for the wet road; otherwise it runs only once there are puddles
    if (this._streetW !== this.W) { this._streetW = this.W; let st = false, gl = false; this.W.root.traverse(o => { const g = o.material && o.material.userData && o.material.userData.gfx; if (g === 5) st = true; if (g === 6) gl = true; }); this._street = st; this._glossy = gl; }
    // varnished wood floors mirror the flames too, so the pass also runs while a fire burns in a level with them
    const reflWant = (this.puddles && this.puddles.length) || (this._street && this.night && !this.indoor) || (this._glossy && burning > 0.2);
    const useRefl = this.refl && !GFX.broken && reflWant && this.quality >= 1 && !this.xr.session && !this.postSlow && !this.ticOn && !this.preview;
    if (useRefl) {
      try { this.refl.update(this.renderer, this.scene, this.camera, [this.vm.root, this.beam, this.streamMesh, ...(this.puddles || [])]); }
      catch (e) { console.warn('puddle reflections off', e); this.refl = null; GFX.reflOn.value = 0; }
    } else GFX.reflOn.value = 0;
  }

  // ------------------------------------------------------------ frame
  frame() {
    const dt = Math.min(0.05, this.clock.getDelta());
    MD.WIND.time.value += dt;
    if (this.running && !this.paused && this.W) this.step(dt);
    else { this.input.frame(dt); if (this.preview && this.W) this.previewStep(dt); }
    if (this.W && this.ticOn && this.running && !this.xr.session) this.renderThermal(dt);
    GFX.time.value = (GFX.time.value + dt) % 1000;
    if (this.gfxRevert) { this.gfxRevert = false; revertAll(this.scene); if (this.refl) { this.refl = null; } }
    if (this.W) this.updateGfx(dt);
    // on a phone held upright the view is narrow, so the hands and tools are drawn closer to the middle
    // (only for this frame's picture; the game keeps their real places)
    const vmKids = this.vm && this.camera.aspect < 0.95 && !this.xr.session ? this.vm.root.children : null, vmK = Math.max(this.P && this.P.tool === 'hands' ? 0.62 : 0.35, Math.min(1, this.camera.aspect * 0.8)), vmY = (1 - vmK) * 0.08;
    if (vmKids) { for (const c of vmKids) { c.userData.px = c.position.x; c.userData.py = c.position.y; c.userData.rz = c.rotation.z; c.position.x *= vmK; c.position.y -= vmY; }
      // the axe and halligan stand more upright so their heads stay in the narrow view
      this.vm.axe.rotation.z += 0.55 * (1 - vmK); this.vm.axe.position.x -= 0.12 * (1 - vmK); this.vm.right.position.x -= 0.12 * (1 - vmK); this.vm.halligan.rotation.z -= 0.3 * (1 - vmK); }
    if (this.W) {
      if (this.usePost()) {
        try {
          const P = this.P || {};
          const u = this.lens.uniforms;
          u.time.value = (u.time.value + dt) % 1000;
          u.heat.value = Math.max(0, Math.min(1, ((P.headT || 20) - 120) / 380));
          u.hurt.value = Math.max(0, Math.min(1, (P.hurtT || 0) / 0.6));
          // stronger glow at night and in dark smoky rooms, gentler in daylight
          this.bloom.strength = this.night ? 0.75 : 0.5;
          // emissive lights, flames and embers cross the glow threshold more easily at night and in smoke, where real glare spreads
          { const rm = this.roomOf ? this.roomOf() : null, sm = rm ? rm.smoke || 0 : 0; this.bloom.threshold = (this.night ? 0.72 : 0.82) - Math.min(0.12, sm * 0.15); this.bloom.strength += Math.min(0.2, sm * 0.25); this.bloom.radius = 0.45 + Math.min(0.25, sm * 0.3); }
          this.composer.render(dt);
        } catch (e) { console.warn('post effects failed, using plain rendering', e); this.postBroken = true; this.renderer.setRenderTarget(null); this.renderer.render(this.scene, this.camera); }
      } else this.renderer.render(this.scene, this.camera);
    }
    if (vmKids) for (const c of vmKids) { c.position.x = c.userData.px; c.position.y = c.userData.py; c.rotation.z = c.userData.rz; }
    this.perf(dt);
  }
  perf(dt) {
    // simple adaptive resolution
    this.ft = (this.ft || 0.016) * 0.95 + dt * 0.05;
    this.perfT = (this.perfT || 0) + dt;
    if (this.perfT > 3 && !this.xr.session) {
      this.perfT = 0;
      const ds = this.dynScale || 1;
      if (this.ft > 0.04 && ds > 0.6) { this.dynScale = ds - 0.15; this.resize(); }
      else if (this.ft > 0.045 && ds <= 0.6 && !this.postSlow && this.usePost()) { this.postSlow = true; GFX.sss.value = 0; console.info('Glow effects, reflections and skin scattering paused to keep the game smooth'); }
      else if (this.ft < 0.022 && ds < 1) { this.dynScale = Math.min(1, ds + 0.1); this.resize(); }
    }
  }

  previewStep(dt) {
    this.time += dt;
    this.W.update(dt);
    if (this.level.update) this.level.update(dt, this.time);
    if (this.engine) MD.animateFlashers(this.engine, this.time);
    if (this.ambulance) MD.animateFlashers(this.ambulance, this.time + 0.25);
    if (this.flash) { const on = (this.time * 3) % 1 < 0.5; this.flash[0].intensity = on ? 40 : 4; this.flash[1].intensity = on ? 3 : 25; }
    this.animatePeople(dt);
    this.P.yaw = -0.45 + Math.sin(this.time * 0.08) * 0.25; this.P.pitch = 0.08;
    this.applyPlayer();
    this.fx.update(dt, this.camera, { lightScale: 1 });
    this.updateRoomsVisual(dt);
  }

  step(dt) {
    this.time += dt;
    const P = this.P, I = this.input.frame(dt), inXR = !!this.xr.session;
    let xr = null; if (inXR) { xr = this.readXR(dt); this.updateXRHands(dt); }
    // edges
    if (this.input.take('pause')) { this.ui.pause(); return; }
    if (this.input.take('tool') || this.input.take('toolNext') || (xr && xr.tool)) this.cycleTool();
    if (this.input.take('crouch') || (xr && xr.crouch)) { P.crouch = !P.crouch; this.T.crouch++; }
    if (this.input.take('pattern') || (xr && xr.pattern)) { P.pattern = P.pattern === 'straight' ? 'fog' : 'straight'; this.T.pattern++; this.audio.click(); this.ui.tool(P.tool, P.pattern); if (P.tool === 'nozzle') this.handAnim = { kind: 'twist', t: 0, dur: 0.55, dir: P.pattern === 'fog' ? 1 : -1 }; }
    if (this.input.take('mayday') || (xr && xr.mayday)) this.mayday();
    if (this.input.take('tic') && P.masked && !this.xr.session) { this.ticOn = !this.ticOn; this.audio.click(); this.T.tic = (this.T.tic || 0) + 1; if (this.ticOn && !this.ticTipped) { this.ticTipped = true; this.tip('Thermal camera up. Hot gas glows white near the ceiling, and people show up warm through the smoke.', 5); } }
    if (this.input.take('wipe') && P.masked && !this.xr.session) {
      this.handAnim = { kind: 'wipe', t: 0, dur: 0.7 }; this.audio.click(); this.T.wipe = (this.T.wipe || 0) + 1;
    }
    this.input.take('radio'); this.input.take('confirm'); this.input.take('up'); this.input.take('down'); this.input.take('back');
    const actPress = this.input.take('act') || (xr && xr.act);
    const actHeld = I.act || (xr && xr.actHeld);
    const spray = I.spray || (xr && xr.spray);

    // look
    if (!inXR) {
      P.yaw -= I.lx; P.pitch = Math.max(-1.35, Math.min(1.3, P.pitch - I.ly));
      this.T.look += Math.abs(I.lx) + Math.abs(I.ly);
    } else { if (xr.turn) P.yaw -= xr.turn; this.T.look += Math.abs(xr.turn || 0) + dt * 0.3; }
    if (inXR) this.rig.rotation.set(0, P.yaw, 0);

    // move
    const fwd = V(0, 0, 0); this.camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    const right = V(-fwd.z, 0, fwd.x);
    const mx = inXR ? xr.mx : I.mx, my = inXR ? xr.my : I.my;
    const dragging = this.V && this.V.dragging;
    let speed = P.crouch ? 1.35 : (I.sprint ? 4.0 : 2.6);
    if (dragging) speed = 1.15 / (this.V.weight || 1);
    const mv = fwd.clone().multiplyScalar(my).addScaledVector(right, mx);
    if (mv.lengthSq() > 1) mv.normalize();
    const old = P.pos.clone();
    P.pos.addScaledVector(mv, speed * dt);
    this.W.collide(P.pos, 0.32);
    // hose length limit
    if (P.hose) {
      const h = P.hose, last = h.points[h.points.length - 1];
      const d = Math.hypot(P.pos.x - last.x, P.pos.z - last.z);
      if (h.len + d > h.max) {
        const k = Math.max(0, h.max - h.len) / d; P.pos.x = last.x + (P.pos.x - last.x) * k; P.pos.z = last.z + (P.pos.z - last.z) * k;
        if (!this.hoseWarnT || this.time > this.hoseWarnT) { this.tip((h.extra || 0) < 3 ? 'Out of hose. Go back to the engine and press ACT to add another length.' : 'Out of hose. The line won\'t reach any further.', 3); this.hoseWarnT = this.time + 4; }
      } else if (d > 0.8) {
        h.points.push(V(P.pos.x, 0.06, P.pos.z)); h.len += d; this.rebuildHose();
      } else if (h.points.length > 1) {
        // walking back toward the engine takes the slack up: you don't have to retrace the line exactly,
        // just head back roughly along it and the line behind you shortens
        let changed = false;
        for (let guard = 0; guard < 6 && h.points.length > 1; guard++) {
          const L2 = h.points[h.points.length - 1], prev = h.points[h.points.length - 2];
          const dPrev = Math.hypot(P.pos.x - prev.x, P.pos.z - prev.z), dLast = Math.hypot(P.pos.x - L2.x, P.pos.z - L2.z);
          const seg = Math.hypot(L2.x - prev.x, L2.z - prev.z) || 1;
          if (dPrev < seg + 0.35 && dPrev < dLast + 0.6 && dPrev < 2.2) { h.points.pop(); h.len = Math.max(0, h.len - seg); changed = true; }
          else break;
        }
        if (changed) { h.points.push(V(P.pos.x, 0.06, P.pos.z)); h.len += Math.hypot(P.pos.x - h.points[h.points.length - 2].x, P.pos.z - h.points[h.points.length - 2].z); this.rebuildHose(); }
      }
    }
    if (P.hose && P.hose.tail) {
      const last = P.hose.points[P.hose.points.length - 1], tail = P.hose.tail;
      const hand = V(P.pos.x + fwd.x * 0.35 + right.x * 0.12, P.pos.y + P.eye - 0.55, P.pos.z + fwd.z * 0.35 + right.z * 0.12);
      const d = hand.clone().sub(last); const len = d.length();
      tail.position.copy(last); tail.scale.set(1, Math.max(0.01, len), 1);
      tail.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
      tail.visible = P.tool === 'nozzle' && !this.xr.session;
    }
    const moved = old.distanceTo(P.pos);
    this.T.moved += moved;
    const moving = moved > 0.002; P.speedNow = dt > 0 ? moved / dt : 0;
    // eye height
    const targetEye = P.crouch ? CROUCH : STAND;
    P.eye += (targetEye - P.eye) * Math.min(1, dt * 8);
    this.bobT = (this.bobT || 0) + (moving ? dt * speed * 3.2 : 0);
    // dragging victim
    if (dragging) {
      const g = this.V.obj.group;
      const back = P.pos.clone().addScaledVector(fwd, -0.15);
      const desired = back.clone().addScaledVector(fwd, 0.9);
      g.position.lerp(V(desired.x, 0, desired.z), Math.min(1, dt * 8));
      g.rotation.y = Math.atan2(-fwd.x, -fwd.z) + Math.PI;
      if (actPress && !this.currentAct) { this.drop(); }
    }
    this.applyPlayer();
    if (inXR) { const head = V(); this.camera.getWorldPosition(head); P.eye = head.y - P.pos.y; P.crouch = P.eye < 1.2; }

    // timers and zones
    for (const t of this.timers) if (!t.done && this.time >= t.t) { t.done = true; t.fn(); }
    this.timers = this.timers.filter(t => !t.done);
    for (const z of this.W.zones) {
      const inside = P.pos.x > z.x1 && P.pos.x < z.x2 && P.pos.z > z.z1 && P.pos.z < z.z2;
      if (inside && !z.inside && z.on) z.on(); z.inside = inside;
    }

    // interactables
    this.updateInteract(dt, actPress, actHeld, fwd);

    // spray
    this.spraying = false;
    if (spray && P.tool === 'nozzle' && P.hose && !dragging) {
      this.spraying = true;
      const tip = V(), dir = V();
      if (inXR) { this.vm.nozzle.localToWorld(tip.set(0, 0, -0.32)); this.vm.nozzle.getWorldDirection(dir).negate(); }
      else { this.vm.nozzle.localToWorld(tip.set(0, 0, -0.32)); this.camera.getWorldDirection(dir); dir.y += 0.03; dir.normalize(); }
      this.stream.emit(dt, tip, dir, P.pattern);
      this.streamVisual(tip, dir, P.pattern);
      this.sprayKick = Math.min(1, (this.sprayKick || 0) + dt * 6);
    } else { this.sprayKick = Math.max(0, (this.sprayKick || 0) - dt * 6); this.streamVisual(null); }
    if (spray && P.tool === 'axe' && !this.vmAnim && !this.currentAct) this.swing();
    this.updateWater(dt);

    // world
    this.W.update(dt);
    if (this.level.update && !this.over) this.level.update(dt, this.time);
    if (this.engine) MD.animateFlashers(this.engine, this.time);
    if (this.ambulance) MD.animateFlashers(this.ambulance, this.time + 0.25);
    if (this.flash) { const on = (this.time * 3) % 1 < 0.5; this.flash[0].intensity = on ? 40 : 4; this.flash[1].intensity = on ? 3 : 25; }
    this.animatePeople(dt);
    this.fx.update(dt, this.camera, { lightScale: 1 });
    this.updateRoomsVisual(dt);

    // hazards, air, PASS
    this.updateBody(dt, moving, I.sprint, dragging);
    this.sprintNow = !!I.sprint && moving; this.updateVM(dt, moving);
    this.updateAudio(dt, moving);
    this.ui.hud(this);
    if (inXR) this.updateWrist();

    // shake
    if (this.shakeAmt > 0 && !inXR) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeAmt * 0.06;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeAmt * 0.06;
      this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.5);
    }
    this.sun.target.position.set(P.pos.x, 0, P.pos.z); this.sun.position.set(P.pos.x + (this.night ? -20 : 25), 40, P.pos.z + (this.night ? 15 : 18));
  }

  cycleTool() {
    const P = this.P;
    if (this.V && this.V.dragging) { this.tip('Hands full. Set the victim down first.', 2); return; }
    if (!P.tools.length) return;
    const i = P.tools.indexOf(P.tool);
    this.setTool(P.tools[(i + 1) % P.tools.length]);
    this.T.swaps++;
    this.audio.click();
  }

  updateInteract(dt, press, held, fwd) {
    const P = this.P;
    const eye = V(P.pos.x, P.pos.y + P.eye, P.pos.z);
    let best = null, bestScore = 1e9;
    for (const a of this.W.interact) {
      if (a.when && !a.when()) continue;
      const pos = a.follow ? V(a.follow.position.x, 0.4, a.follow.position.z) : a.pos;
      const dx = pos.x - P.pos.x, dz = pos.z - P.pos.z, d = Math.hypot(dx, dz);
      if (d > a.r) continue;
      const facing = d < 0.6 ? 1 : (dx * fwd.x + dz * fwd.z) / d;
      if (facing < 0.2) continue;
      const score = d - facing - (a.priority || 0) * 0.6;
      if (score < bestScore) { bestScore = score; best = a; }
    }
    if (this.V && this.V.dragging) best = best && best.tool ? null : best;
    this.currentAct = best;
    if (!best) {
      this.holdT = 0; this.holdFrac = 0;
      if (this.V && this.V.dragging) this.ui.prompt(`Set down ${this.V.name}`, 0, this.input.lastDevice);
      else this.ui.prompt(null);
      return;
    }
    const label = typeof best.label === 'function' ? best.label() : best.label;
    const needTool = best.tool && P.tool !== best.tool && P.tools.includes(best.tool);
    const hold = typeof best.hold === 'function' ? best.hold() : (best.hold || 0);
    if (needTool) {
      this.ui.prompt(`${label}: switch to the ${best.tool === 'axe' ? 'axe and halligan' : best.tool} first`, 0, this.input.lastDevice, 'tool');
      if (press) this.cycleTool();
      return;
    }
    if (hold > 0) {
      if (held) { this.holdT = (this.holdT || 0) + dt; P.exert = 1.5; }
      else this.holdT = Math.max(0, (this.holdT || 0) - dt * 2);
      this.ui.prompt(label, Math.min(1, this.holdT / hold), this.input.lastDevice);
      this.holdFrac = Math.min(1, this.holdT / hold);
      if (this.holdT >= hold) { this.holdT = 0; best.on(this); }
    } else {
      this.holdFrac = 0;
      this.ui.prompt(label, 0, this.input.lastDevice);
      if (press) { if (!this.handAnim) this.handAnim = { kind: best.anim || 'reach', t: 0, dur: ({ feel: 1.1, pull: 0.9, push: 0.6 })[best.anim] || 0.55 }; best.on(this); }
    }
  }

  updateWater(dt) {
    this.dryWalls(dt);
    const W = this.W, fires = this.fx.fires;
    this.fx.water.update(dt, (p) => {
      if (p.pos.y < 0.03) {
        for (const f of fires) if (!f.out && f.pos.y < 0.4 && Math.hypot(p.pos.x - f.pos.x, p.pos.z - f.pos.z) < f.radius + 0.2) this.fx.wet(f, p.power * 0.004);
        this.splash(p, V(0, 1, 0));
        if (Math.random() < 0.15) this.wetFloor(p.pos.x, p.pos.z);
        return false;
      }
      const c = W.inside(p.pos.x, p.pos.z, p.pos.y);
      if (c) {
        this.splash(p, p.vel.clone().normalize().negate());
        if (Math.random() < 0.35) this.wetWall(p.pos, c);
        if (c.tag === 'door') { const d = W.doors.find(d => d.collider === c); if (d && d.hot && Math.random() < 0.08) { this.fx.spawnSteam(p.pos, 0.5); d.steamed = true; } }
        return false;
      }
      if (p.pos.y > 2.65 && W.roomAt(p.pos.x, p.pos.z)) return false;
      for (const f of fires) {
        if (f.out || f.hidden) continue;
        const dx = p.pos.x - f.pos.x, dz = p.pos.z - f.pos.z;
        const reach = f.radius + (p.pattern === 'fog' ? 0.6 : 0.25);
        if (dx * dx + dz * dz < reach * reach && p.pos.y > f.pos.y - 0.6 && p.pos.y < f.pos.y + f.height + (p.pattern === 'fog' ? 0.4 : 0)) {
          this.fx.wet(f, p.power * 0.004 * (p.pattern === 'fog' ? 1.6 : 1));
          return false;
        }
      }
      const r = W.roomAt(p.pos.x, p.pos.z);
      if (r && r.temp > 60) {
        const layer = this.layerY(r);
        if (p.pos.y > layer - 0.3) { r.temp -= p.pattern === 'fog' ? 0.32 : 0.05; if (p.pattern === 'fog' && Math.random() < 0.02) this.fx.spawnSteam(p.pos, 0.6); }
      }
    });
  }

  // Spray of droplets and a little mist where water hits something.
  splash(p, n) {
    // spray bouncing back at the face beads up on the mask lens
    if (this.P.masked) { const P = this.P, d = Math.hypot(p.pos.x - P.pos.x, p.pos.y - P.eye, p.pos.z - P.pos.z); if (d < 1.7 && Math.random() < 0.3 * (1.7 - d)) this.visorHits = (this.visorHits || 0) + 1; }
    if (Math.random() > 0.35) return;
    const fx = this.fx;
    for (let i = 0; i < 2; i++) {
      const v = n.clone().multiplyScalar(1 + Math.random() * 2.2).add(V((Math.random() - 0.5) * 2.4, Math.random() * 1.6, (Math.random() - 0.5) * 2.4));
      fx.glass.spawn({ pos: p.pos.clone().add(V(0, 0.03, 0)), vel: v, life: 0.5 + Math.random() * 0.3, size0: 0.035, size1: 0.02, alpha: 0.7, color: new THREE.Color('#cfe2ee'), gravity: -9.8, stretch: 1.6 });
    }
    if (Math.random() < 0.25) fx.steam.spawn({ pos: p.pos.clone(), vel: V((Math.random() - 0.5) * 1.5, 0.4 + Math.random() * 0.4, (Math.random() - 0.5) * 1.5), life: 0.6, size0: 0.15, size1: 0.8, alpha: 0.22, color: new THREE.Color('#e3edf3') });
  }
  // Dark wet patches that spread on walls where the stream hits, run down a little and dry slowly.
  // A hot wall steams where the water lands.
  wetWall(pos, c) {
    if (!this.wetMarks) this.wetMarks = [];
    const dx = Math.min(Math.abs(pos.x - c.minX), Math.abs(pos.x - c.maxX)), dz = Math.min(Math.abs(pos.z - c.minZ), Math.abs(pos.z - c.maxZ));
    let n, face;
    if (dx < dz) { const left = Math.abs(pos.x - c.minX) < Math.abs(pos.x - c.maxX); n = V(left ? -1 : 1, 0, 0); face = left ? c.minX : c.maxX; }
    else { const near = Math.abs(pos.z - c.minZ) < Math.abs(pos.z - c.maxZ); n = V(0, 0, near ? -1 : 1); face = near ? c.minZ : c.maxZ; }
    const at = V(n.x ? face + n.x * 0.012 : pos.x, Math.max(0.15, pos.y), n.z ? face + n.z * 0.012 : pos.z);
    let best = null;
    for (const m of this.wetMarks) if (m.userData.n.equals(n) && m.position.distanceTo(at) < 0.45) { best = m; break; }
    const room = this.W.roomAt(at.x - n.x * 0.3, at.z - n.z * 0.3);
    if (room && room.temp > 140 && Math.random() < 0.12) this.fx.spawnSteam(at, 0.5);
    if (best) {
      const sc = Math.min(1.6, best.scale.x + 0.01); best.scale.set(sc, Math.min(2.4, best.scale.y + 0.016), 1);
      best.userData.wet = Math.min(1, best.userData.wet + 0.05); return;
    }
    if (!this.wetTex) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d');
      const g = x.createRadialGradient(32, 26, 2, 32, 30, 30); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.7, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      for (let k = 0; k < 6; k++) { x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(14 + k * 7 + Math.random() * 4, 30, 2.5, 20 + Math.random() * 14); }
      this.wetTex = new THREE.CanvasTexture(cv);
    }
    if (this.wetMarks.length > 48) { const old = this.wetMarks.shift(); this.W.root.remove(old); old.material.dispose(); }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.8), wetWallMaterial(new THREE.MeshPhysicalMaterial({ color: '#000000', roughness: 0.15, clearcoat: 1, transparent: true, opacity: 0.0, alphaMap: this.wetTex, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })));
    m.position.copy(at); m.position.y -= 0.15; m.lookAt(at.clone().add(n)); m.scale.set(0.5, 0.5, 1);
    m.userData = { n, wet: 0.3 }; m.renderOrder = 1;
    this.W.root.add(m); this.wetMarks.push(m);
  }
  dryWalls(dt) {
    if (!this.wetMarks) return;
    for (const m of this.wetMarks) { m.userData.wet = Math.max(0, m.userData.wet - dt * 0.012); m.material.opacity = 0.42 * Math.min(1, m.userData.wet * 1.6); }
  }

  // Puddles that spread where the water lands.
  wetFloor(x, z) {
    if (!this.puddles) this.puddles = [];
    let best = null, bd = 0.7;
    for (const q of this.puddles) { const d = Math.hypot(q.position.x - x, q.position.z - z); if (d < bd) { bd = d; best = q; } }
    if (best) { const r = Math.min(1.6, best.scale.x + 0.012); best.scale.set(r, r, r); best.material.opacity = Math.min(0.55, best.material.opacity + 0.004); if (best.material.userData.fresh) best.material.userData.fresh.value = 1; return; }
    if (!this.puddleMat) this.puddleMat = new THREE.MeshPhysicalMaterial({ color: '#0d1014', roughness: 0.04, metalness: 0.1, clearcoat: 1, transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
    let q;
    if (this.puddles.length >= 40) { q = this.puddles.shift(); }
    else {
      const geo = new THREE.CircleGeometry(1, 20);
      const pos = geo.attributes.position;
      for (let i = 1; i < pos.count; i++) { const k = 0.75 + Math.random() * 0.4; pos.setXY(i, pos.getX(i) * k, pos.getY(i) * k); }
      q = new THREE.Mesh(geo, puddleMaterial(this.puddleMat)); q.rotation.x = -Math.PI / 2; q.renderOrder = 1; q.receiveShadow = true;
    }
    q.position.set(x, 0.022, z); q.scale.setScalar(0.25); q.material.opacity = 0.3; if (q.material.userData.fresh) q.material.userData.fresh.value = 1; q.rotation.z = Math.random() * 6.28;
    this.W.root.add(q); this.puddles.push(q);
  }
  // The solid rope of water for a straight stream, and the cone of mist for fog.
  streamVisual(tip, dir, pattern) {
    if (!this.streamMesh) {
      this.streamMat = streamMaterial(new THREE.MeshStandardMaterial({ color: '#dceaf3', roughness: 0.15, metalness: 0, transparent: true, opacity: 0.42, emissive: '#22303a', depthWrite: false }));
      this.streamMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.streamMat); this.streamMesh.frustumCulled = false; this.streamMesh.renderOrder = 4;
      this.fogCone = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 32, 1, true), new THREE.ShaderMaterial({
        uniforms: { time: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `uniform float time; varying vec2 vUv;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
          float n(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),u.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),u.x), u.y); }
          void main(){ float k = n(vec2(vUv.x * 24.0, vUv.y * 6.0 + time * 9.0)) * n(vec2(vUv.x * 9.0, vUv.y * 3.0 + time * 5.0));
            float a = k * 0.55 * smoothstep(0.0, 0.25, 1.0 - vUv.y) * smoothstep(0.0, 0.6, vUv.y);
            gl_FragColor = vec4(vec3(0.9, 0.95, 1.0), a); }` }));
      this.fogCone.renderOrder = 4;
    }
    const sm = this.streamMesh, fc = this.fogCone;
    if (sm.parent !== this.W.root) { this.W.root.add(sm, fc); }
    if (!tip) { sm.visible = false; fc.visible = false; return; }
    if (pattern === 'fog') {
      sm.visible = false; fc.visible = true;
      fc.material.uniforms.time.value = this.time;
      fc.position.copy(tip).addScaledVector(dir, 1.6);
      fc.quaternion.setFromUnitVectors(V(0, -1, 0), dir);
      fc.scale.set(1.45, 3.2, 1.45);
      return;
    }
    fc.visible = false; sm.visible = true;
    // trace the stream's arc until it hits something
    const pts = []; const p = tip.clone(), v = dir.clone().multiplyScalar(22);
    for (let i = 0; i < 40; i++) {
      pts.push(p.clone());
      v.y -= 6 * 0.03; v.multiplyScalar(1 - 0.15 * 0.03); p.addScaledVector(v, 0.03);
      if (p.y < 0.02 || this.W.inside(p.x, p.z, p.y) || (p.y > 2.65 && this.W.roomAt(p.x, p.z))) { pts.push(p.clone()); break; }
    }
    if (pts.length < 3) { sm.visible = false; return; }
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, Math.min(48, pts.length * 2), 0.022, 7);
    // the stream fattens and breaks up as it travels
    const pos = geo.attributes.position, segs = Math.min(48, pts.length * 2);
    for (let i = 0; i <= segs; i++) {
      const c = curve.getPointAt(i / segs), k = 1 + (i / segs) * 2.2 + Math.sin(this.time * 40 + i) * 0.15 * (i / segs);
      for (let j = 0; j <= 7; j++) { const idx = i * 8 + j; if (idx >= pos.count) break; pos.setXYZ(idx, c.x + (pos.getX(idx) - c.x) * k, c.y + (pos.getY(idx) - c.y) * k, c.z + (pos.getZ(idx) - c.z) * k); }
    }
    sm.geometry.dispose(); sm.geometry = geo;
  }

  layerY(r) { return r.ceiling - Math.min(1, r.smoke) * (r.ceiling - 0.45); }

  updateRoomsVisual(dt) {
    const P = this.P;
    const eyeY = P.pos.y + P.eye;
    for (const r of this.W.rooms) {
      if (!r.layerMesh) continue;
      // soot slowly stains the ceiling of any room that holds smoke, and stays after it clears
      if (!r.training && r.maxX !== undefined) {
        r.stain = Math.min(0.75, (r.stain || 0) + dt * 0.006 * Math.max(0, r.smoke - 0.2) * (1 + Math.max(0, r.temp - 150) / 300));
        if (r.stain > 0.01 && !r.stainMesh) {
          r.stainMesh = new THREE.Mesh(new THREE.PlaneGeometry(r.maxX - r.minX - 0.1, r.maxZ - r.minZ - 0.1), new THREE.MeshStandardMaterial({ color: '#100d0b', roughness: 1, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
          r.stainMesh.rotation.x = Math.PI / 2; r.stainMesh.position.set((r.minX + r.maxX) / 2, r.ceiling - 0.012, (r.minZ + r.maxZ) / 2); this.W.root.add(r.stainMesh);
        }
        if (r.stainMesh) r.stainMesh.material.opacity = r.stain;
      }
      const vis = r.smoke > 0.05;
      r.layerMesh.visible = vis;
      if (r.layerMesh2) r.layerMesh2.visible = vis;
      if (!vis) continue;
      r.layerMesh.position.y = this.layerY(r);
      const u = r.layerMesh.material.uniforms;
      u.time.value = this.time; u.density.value = Math.min(0.96, 0.35 + r.smoke * 0.7);
      u.tint.value.set(r.training ? '#5e5b57' : '#1d1a17');
      // as the gas layer nears rollover it starts to glow brighter than white in rolling, flickering patches, so the warning blooms through the smoke
      const roll = Math.max(0, Math.min(1, (r.temp - 450) / 300)), fl = 0.8 + Math.sin(this.time * 7.3 + r.ceiling * 3) * 0.12 + Math.sin(this.time * 12.9) * 0.08;
      u.glow.value.setRGB(Math.min(0.6, Math.max(0, (r.temp - 250) / 600)) + roll * 1.6 * fl, Math.min(0.2, Math.max(0, (r.temp - 250) / 1500)) + roll * 0.5 * fl, roll * 0.04);
      if (r.layerMesh2) {
        const m2 = r.layerMesh2; m2.position.y = this.layerY(r) - 0.28;
        const u2 = m2.material.uniforms; u2.time.value = this.time * 1.3 + 7; u2.density.value = Math.min(0.6, r.smoke * 0.45);
        u2.tint.value.copy(u.tint.value).multiplyScalar(1.4); u2.glow.value.copy(u.glow.value).multiplyScalar(0.6);
      }
    }
    // helmet light beam shows up in smoke
    if (!this.beam) {
      const g = new THREE.ConeGeometry(1, 1, 24, 1, true); g.translate(0, -0.5, 0); g.rotateX(-Math.PI / 2);
      this.beam = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: { strength: { value: 0 }, time: GFX.time }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ vP = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * mv; }',
        // the beam is lit smoke, so it thickens and thins with drifting noise in world space as you sweep it around
        fragmentShader: 'uniform float strength; uniform float time; varying vec3 vP; varying vec3 vN; varying vec3 vV; varying vec3 vW; float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); } float n3(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1.0,0.0,0.0)), f.x), mix(h3(i + vec3(0.0,1.0,0.0)), h3(i + vec3(1.0,1.0,0.0)), f.x), f.y), mix(mix(h3(i + vec3(0.0,0.0,1.0)), h3(i + vec3(1.0,0.0,1.0)), f.x), mix(h3(i + vec3(0.0,1.0,1.0)), h3(i + vec3(1.0,1.0,1.0)), f.x), f.y), f.z); } void main(){ float along = clamp(-vP.z, 0.0, 1.0); float edge = pow(abs(dot(vN, vV)), 1.5); vec3 q = vW * 1.3 + vec3(time * 0.12, time * 0.25, -time * 0.08); float dens = 0.55 + 0.75 * (n3(q) * 0.65 + n3(q * 2.3) * 0.35); float a = strength * edge * (1.0 - along) * smoothstep(0.0, 0.08, along) * dens; gl_FragColor = vec4(vec3(1.0, 0.96, 0.86) * a, a); }',
      }));
      this.beam.renderOrder = 6; this.beam.frustumCulled = false;
      this.beam.position.set(0.1, 0.1, -0.05); this.beam.scale.set(2.6, 2.6, 7);
      this.beam.rotation.x = -0.12;
      this.camera.add(this.beam);
    }
    const here = this.roomOf(); const smokeHere = here ? here.smoke : 0;
    // steam from your own spray hangs in the air too, and the beam lights it up the same way smoke does
    let steamNear = 0;
    if (this.fx && this.fx.steam && this.helmetLight.intensity > 0) { const ep = this.camera.getWorldPosition(this._beamEye || (this._beamEye = new THREE.Vector3())); for (const p of this.fx.steam.list) if (p.pos && p.pos.distanceToSquared(ep) < 16) steamNear++; }
    const haze = Math.max(smokeHere, Math.min(0.8, steamNear / 40));
    this.beam.visible = this.helmetLight.intensity > 0 && haze > 0.1;
    this.beam.material.uniforms.strength.value = Math.min(0.22, haze * 0.2);
    // fine ash and dust hang in the air: inside your beam the specks catch the light and glint as they drift
    if (this.beam.visible && this.fx && this.fx.glass && Math.random() < dt * 8) {
      const ep = this.camera.getWorldPosition(this._ashEye || (this._ashEye = new THREE.Vector3())), fw = this.camera.getWorldDirection(this._ashDir || (this._ashDir = new THREE.Vector3()));
      const d = 1 + Math.random() * 4, sp = d * 0.3;
      this.fx.glass.spawn({ pos: ep.clone().addScaledVector(fw, d).add(V((Math.random() - 0.5) * sp, (Math.random() - 0.5) * sp - 0.15, (Math.random() - 0.5) * sp)), vel: V((Math.random() - 0.5) * 0.06, -0.02 - Math.random() * 0.03, (Math.random() - 0.5) * 0.06), life: 2.5 + Math.random() * 1.5, size0: 0.012 + Math.random() * 0.01, size1: 0.01, alpha: 0.45 * Math.min(1, haze * 2), fadeIn: 0.6, fadePow: 2, color: new THREE.Color('#d9d3c8') });
    }
    // fog from where the eye is
    const room = this.roomOf();
    let target = this.baseFog.d, col = this.baseFog.color.clone();
    if (room && room.smoke > 0.02) {
      const layer = this.layerY(room);
      const smokeCol = new THREE.Color(room.training ? '#4a4744' : '#120f0d');
      if (eyeY > layer) { target = 0.28 + room.smoke * 0.75; col = smokeCol; }
      else { const k = 1 - Math.min(1, (layer - eyeY) / 1.4); target = 0.035 + room.smoke * (0.06 + 0.3 * k); col = smokeCol.lerp(this.baseFog.color, 0.3); }
      const heatGlow = Math.max(0, Math.min(1, (room.temp - 200) / 500));
      col.lerp(new THREE.Color('#5a2208'), heatGlow * 0.6);
    }
    // open flames light up the smoke and haze around them: the fog takes on a flickering orange glow that grows as you get closer
    if (this.fx && this.fx.fires) {
      let glow = 0; const ep = this.camera.getWorldPosition(this._fogEye || (this._fogEye = new THREE.Vector3()));
      for (const f of this.fx.fires) { if (f.out || f.hidden || !f.pos) continue; const d = ep.distanceTo(f.pos); if (d < 9) glow = Math.max(glow, (f.intensity || 0) * (1 - d / 9)); }
      if (glow > 0.01) { const fl = 0.85 + Math.sin(this.time * 13.7) * 0.08 + Math.sin(this.time * 7.1) * 0.07; col.lerp(this._fireFog || (this._fireFog = new THREE.Color('#7a3410')), Math.min(0.55, glow * 0.6 * fl)); }
    }
    this.fog.density += (target - this.fog.density) * Math.min(1, dt * 3);
    this.fog.color.lerp(col, Math.min(1, dt * 3));
    this.sky.visible = !(room && room.smoke > 0.3);
  }

  updateBody(dt, moving, sprint, dragging) {
    const P = this.P;
    // exertion
    let ex = moving ? (sprint ? 1.6 : 0.8) : 0.2;
    if (dragging) ex = 1.8;
    if (this.spraying) ex += 0.4;
    if (P.exert) { ex = Math.max(ex, P.exert); P.exert = 0; }
    P.exertion = (P.exertion || 0) + (ex - (P.exertion || 0)) * Math.min(1, dt * 1.5);
    if (P.onAir) {
      P.air -= (5.5 + P.exertion * 6.5) * dt;
      if (P.air < 1500 && !P.lowAir) { P.lowAir = true; this.radio('You', 'Low air alarm. I need to start heading out.'); }
      if (P.air <= 0) { P.air = 0; this.hurt(14 * dt, 'You ran out of air'); }
    }
    // heat
    const room = this.roomOf();
    const eyeY = P.pos.y + P.eye;
    let headT = this.night ? 10 : 22;
    if (room) { const layer = this.layerY(room); headT = eyeY > layer ? room.temp : 22 + (room.temp - 22) * (0.35 + 0.25 * Math.max(0, 1 - (layer - eyeY) / 1.2)); }
    for (const f of this.fx.fires) {
      if (f.out || f.hidden || f.intensity < 0.05) continue;
      const d = Math.hypot(P.pos.x - f.pos.x, P.pos.z - f.pos.z) - f.radius;
      const rad = f.intensity * (f.heat ? 700 : 420) / Math.max(0.35, (d + 0.6) * (d + 0.6));
      headT += rad * (P.crouch ? 0.7 : 1);
      if (d < 0.25 && eyeY - 1 < f.pos.y + f.height) this.hurt(22 * f.intensity * dt, 'Burned');
    }
    P.headT = (P.headT || 22) + (headT - (P.headT || 22)) * Math.min(1, dt * 2);
    const limit = 260;
    if (P.headT > limit) { this.hurt((P.headT - limit) / 32 * dt, 'Heat exposure'); P.hot = true; }
    else P.hot = false;
    if (P.hurtT > 0) P.hurtT -= dt;
    else if (P.health < 100 && !P.hot) P.health = Math.min(100, P.health + dt * 1.5);
    // PASS device
    if (P.onAir) {
      P.stillT = moving || this.spraying ? 0 : P.stillT + dt;
      const lvl = P.stillT > 24 ? 2 : P.stillT > 16 ? 1 : 0;
      this.passT = (this.passT || 0) - dt;
      if (lvl && this.passT <= 0) { this.audio.pass(lvl); this.passT = lvl === 2 ? 0.7 : 1.2; }
      P.passLevel = lvl;
    }
    if (P.lowAir) { this.lowAirT = (this.lowAirT || 0) - dt; if (this.lowAirT <= 0) { this.audio.lowAir(); this.lowAirT = 2.2; } }
  }

  mayday() {
    this.handAnim = { kind: 'radio', t: 0, dur: 1.6 };
    if (this.over) return;
    this.T.mayday++;
    if (!this.level.practiceMayday) this.S.mayday = true;
    this.radio('You', `Mayday, mayday, mayday. Engine 3 probie, ${this.roomOf() ? this.roomOf().name || 'inside' : 'outside'}, ${Math.round(this.P.air)} psi.`);
    this.after(2, () => this.level.practiceMayday ? this.radio('Reyes', 'Good mayday. Who you are, where you are, how much air. Stay calm, follow the green arrows along your hose to get out.') : this.radio('Hale', 'Copy your mayday. Stay calm, slow your breathing. Follow your hose line out: the arrows show the way. RIT is coming.'));
    const P = this.P;
    const path = P.hose ? [...P.hose.points].reverse() : [P.pos.clone(), this.spawnPos.clone()];
    if (this.arrows) this.W.root.remove(this.arrows);
    const g = new THREE.Group(); const am = new THREE.MeshBasicMaterial({ color: '#7dff6a', transparent: true, opacity: 0.85, depthTest: false });
    const shape = new THREE.Shape(); shape.moveTo(0, 0.18); shape.lineTo(0.14, -0.05); shape.lineTo(0.05, -0.05); shape.lineTo(0.05, -0.18); shape.lineTo(-0.05, -0.18); shape.lineTo(-0.05, -0.05); shape.lineTo(-0.14, -0.05);
    const geo = new THREE.ShapeGeometry(shape);
    for (let i = 0; i < path.length - 1; i += 2) {
      const a = path[i], b = path[Math.min(path.length - 1, i + 2)];
      const m = new THREE.Mesh(geo, am); m.position.set(a.x, 0.12, a.z); m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(-(b.x - a.x), -(b.z - a.z)) + Math.PI; m.renderOrder = 20; g.add(m);
    }
    this.arrows = g; this.W.root.add(g);
    this.P.air = Math.max(this.P.air, 900); // the crew brings a bottle
  }

  updateVM(dt, moving) {
    const vm = this.vm, b = vm.base; if (!b || this.xr.session) { this.handAnim = null; return; }
    const P = this.P;
    const bob = Math.sin(this.bobT || 0), bob2 = Math.cos((this.bobT || 0) * 0.5);
    const k = moving ? (this.sprintNow ? 1.8 : 1) : 0.2;
    const off = V(bob2 * 0.012 * k, Math.abs(bob) * 0.012 * k, 0);
    // the arms lag a touch behind quick looks, then settle
    const dy = this.lastYaw === undefined ? 0 : Math.atan2(Math.sin(P.yaw - this.lastYaw), Math.cos(P.yaw - this.lastYaw));
    const dp = this.lastPitch === undefined ? 0 : P.pitch - this.lastPitch;
    this.lastYaw = P.yaw; this.lastPitch = P.pitch;
    this.vmLag = this.vmLag || { y: 0, p: 0 };
    this.vmLag.y = Math.max(-0.12, Math.min(0.12, this.vmLag.y * Math.pow(0.0008, dt) + dy * 0.6));
    this.vmLag.p = Math.max(-0.1, Math.min(0.1, this.vmLag.p * Math.pow(0.0008, dt) + dp * 0.5));
    // breathing, sprint carry and tool swap
    const t = this.time, ex = P.exertion || 0;
    const breath = Math.sin(t * (1.4 + ex * 0.9)) * (0.0035 + ex * 0.003);
    this.sprintBlend = (this.sprintBlend || 0) + ((this.sprintNow ? 1 : 0) - (this.sprintBlend || 0)) * Math.min(1, dt * 6);
    let swapY = 0;
    if (this.vmSwap) { this.vmSwap.t += dt; const u = Math.min(1, this.vmSwap.t / 0.38); swapY = -0.32 * (1 - u) * (1 - u); if (u >= 1) this.vmSwap = null; }
    const sb = this.sprintBlend;
    vm.root.rotation.set(this.vmLag.p * 0.8 + sb * 0.18, this.vmLag.y, sb * 0.12 + bob2 * 0.02 * sb);
    const ck = Math.max(0, Math.min(1, (STAND - P.eye) / (STAND - CROUCH)));
    // shaky hands when you're exhausted, low on air or hurt
    const shake = Math.min(1, Math.max(0, ex - 1.2) * 0.6 + (P.lowAir ? 0.5 : 0) + Math.max(0, 40 - P.health) / 60);
    const tr = shake > 0.02 ? V(Math.sin(t * 31) * 0.0025, Math.sin(t * 37 + 1) * 0.0025, 0).multiplyScalar(shake) : V();
    vm.root.position.set(sb * 0.03 + tr.x, breath + swapY - sb * 0.05 - ck * 0.025 + tr.y, sb * 0.02 + ck * 0.02);

    const kick = (this.sprayKick || 0) * 0.02 * (P.pattern === 'straight' ? 1 : 0.6);
    vm.nozzle.position.copy(b.n).add(off).add(V((Math.random() - 0.5) * kick * 0.3, (Math.random() - 0.5) * kick * 0.3, kick));
    vm.right.position.copy(b.r).add(off); vm.left.position.copy(b.l).add(off);
    if (vm.nozzle.userData.bale) { const bl = vm.nozzle.userData.bale; bl.rotation.x += ((this.spraying ? 0.95 : 0) - bl.rotation.x) * Math.min(1, dt * 14); }
    if (vm.nozzle.userData.mist) {
      // water at the tip, and the hose in your hands stiffens and shudders when it's flowing
      const m = vm.nozzle.userData.mist, u2 = m.material.uniforms, fog = P.pattern === 'fog';
      this.mistA = (this.mistA || 0) + ((this.spraying ? 1 : 0) - (this.mistA || 0)) * Math.min(1, dt * 12);
      m.visible = this.mistA > 0.02; u2.alpha.value = this.mistA; u2.time.value = this.time; u2.fog.value = fog ? 1 : 0;
      const L = fog ? 0.55 : 0.9, R = fog ? 0.32 : 0.035;
      m.scale.set(R, L, R); m.position.z = -0.3 - L / 2; m.rotation.y += dt * (fog ? 9 : 0);
      const hs = vm.nozzle.userData.hose; if (hs) { const k2 = 1 + this.mistA * 0.08; hs.scale.set(k2 + (Math.random() - 0.5) * 0.02 * this.mistA, k2, 1); }
    }
    if (vm.nozzle.userData.ring) { const rg = vm.nozzle.userData.ring, tgt = P.pattern === 'fog' ? 1.1 : 0; const turning = this.handAnim && this.handAnim.kind === 'twist' && this.handAnim.t / this.handAnim.dur > 0.3; if (turning || !this.handAnim) rg.rotation.z += (tgt - rg.rotation.z) * Math.min(1, dt * (turning ? 9 : 20)); }
    vm.axe.position.copy(b.a).add(off); vm.axe.rotation.copy(b.ar); vm.halligan.position.copy(b.h).add(off);

    // hands stay on the tool: right hand on the pistol grip, left hand on the bale
    if (P.tool === 'nozzle' && vm.nozzle.visible) {
      // advancing the line: the nozzle drops to a carry at the hip and the left hand takes the hose;
      // it snaps back up the moment you open it
      this.carryIdle = moving && !this.spraying ? (this.carryIdle || 0) + dt : 0;
      const wantCarry = this.carryIdle > 0.45 && !this.handAnim ? 1 : 0;
      this.carryBlend = (this.carryBlend || 0) + (wantCarry - (this.carryBlend || 0)) * Math.min(1, dt * (wantCarry ? 4 : 12));
      const cb = this.carryBlend;
      vm.nozzle.position.add(V(0.04 * cb, -0.13 * cb, 0.12 * cb));
      vm.nozzle.rotation.set(0.04 - 0.55 * cb + Math.sin(this.bobT || 0) * 0.03 * cb, 0.02 + 0.22 * cb, -0.15 * cb);
      const nq = vm.nozzle.quaternion;
      const grip = V(0.0, -0.075, 0.055).applyQuaternion(nq).add(vm.nozzle.position);
      const bl = vm.nozzle.userData.bale;
      const knob = V(0, 0.065, 0.055).applyAxisAngle(V(1, 0, 0), bl ? bl.rotation.x : 0).add(V(0, 0.03, -0.1)).applyQuaternion(nq).add(vm.nozzle.position);
      const palmR = V(0, -0.03, -0.1).applyQuaternion(vm.right.quaternion);
      const palmL = V(0, -0.03, -0.1).applyQuaternion(vm.left.quaternion);
      vm.right.position.copy(grip).sub(palmR);
      const hoseGrip = V(0.012, -0.03, 0.3).applyQuaternion(nq).add(vm.nozzle.position);
      vm.left.position.copy(knob.lerp(hoseGrip, this.carryBlend || 0)).sub(palmL);
      // the left wrist rolls back as it pulls the bale open, and the fingers tighten under pressure
      const open = bl ? bl.rotation.x / 0.95 : 0;
      vm.left.rotation.set(b.lr.x - open * 0.35, b.lr.y, b.lr.z + open * 0.15);
      if (vm.right.userData.glove && this.gripT !== open) {
        this.gripT = open;
        vm.right.userData.glove.userData.curl([0.82 + open * 0.1, 0.88 + open * 0.08, 0.92 + open * 0.06, 0.96], 0.72 + open * 0.15, 0.1);
        vm.left.userData.glove.userData.curl([0.55 + open * 0.3, 0.6 + open * 0.3, 0.66 + open * 0.25, 0.72 + open * 0.2], 0.45 + open * 0.4, 0.25 - open * 0.15);
      }
    } else if (P.tool === 'hands') {
      // empty hands swing a little with each step and the fingers flex now and then
      const sw = bob * 0.04 * k;
      if (!this.handAnim && !(this.V && this.V.dragging)) {
        const f = Math.max(0, Math.sin(t * 0.7)) ** 6, f2 = Math.max(0, Math.sin(t * 0.53 + 2)) ** 6;
        const gr = vm.right.userData.glove, gl = vm.left.userData.glove;
        if (gr) gr.userData.curl([0.2 + f * 0.4, 0.28 + f * 0.35, 0.34 + f * 0.3, 0.4 + f * 0.25], 0.25 + f * 0.2, 0.35 - f * 0.2);
        if (gl) gl.userData.curl([0.22 + f2 * 0.4, 0.3 + f2 * 0.35, 0.36 + f2 * 0.3, 0.42 + f2 * 0.25], 0.25 + f2 * 0.2, 0.35 - f2 * 0.2);
      }
      vm.right.position.z = b.r.z + sw; vm.left.position.z = b.l.z - sw;
      vm.right.rotation.set(b.rr.x + sw * 1.5, b.rr.y, b.rr.z); vm.left.rotation.set(b.lr.x - sw * 1.5, b.lr.y, b.lr.z);
    }
    this.vmOff = off;
    // thermal camera held up in the left hand, screen toward you
    this.ticBlend = (this.ticBlend || 0) + ((this.ticOn ? 1 : 0) - (this.ticBlend || 0)) * Math.min(1, dt * 8);
    if (!this.ticCam) { this.ticCam = MD.makeThermalCam(); vm.root.add(this.ticCam); }
    this.ticCam.visible = this.ticBlend > 0.02;
    if (this.ticCam.visible) {
      const tb = this.ticBlend;
      this.ticCam.position.set(-0.13, -0.12 - (1 - tb) * 0.3 + Math.sin(t * 1.3) * 0.003, -0.36);
      this.ticCam.rotation.set(0.08, 0.22, 0.04);
      const hq = this.ticCam.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 + 0.25, 0, 0)));
      const target = V(0, -0.085, 0.01).applyQuaternion(this.ticCam.quaternion).add(this.ticCam.position);
      vm.left.quaternion.slerp(hq, tb); vm.left.position.lerp(target.sub(V(0, -0.03, -0.1).applyQuaternion(vm.left.quaternion)), tb);
      if (vm.left.userData.glove && tb > 0.5 && !this.ticGrip) { this.ticGrip = true; vm.left.userData.glove.userData.curl([0.85, 0.9, 0.92, 0.95], 0.7, 0); }
      if (P.tool === 'axe') vm.halligan.visible = tb < 0.5;
    }
    if (!this.ticOn && this.ticGrip && this.ticBlend < 0.1) { this.ticGrip = false; if (vm.setGrip) vm.setGrip(P.tool); this.gripT = -1; if (P.tool === 'axe') vm.halligan.visible = true; }
    // dragging a victim: both fists locked on the collar and air-pack straps, tugging with every step
    if (this.V && this.V.dragging && P.tool === 'hands') {
      const ph = this.bobT || 0, tug = moving ? Math.max(0, Math.sin(ph)) : 0, strain = (Math.random() - 0.5) * 0.004 * (moving ? 1 : 0.3);
      const Q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
      for (const [arm, sd] of [[vm.left, -1], [vm.right, 1]]) {
        const q = Q(0.95 - tug * 0.25, sd * 0.18, -sd * 0.25);
        const target = V(sd * 0.11, -0.56 + tug * 0.03 + strain, -0.5 + tug * 0.07 + (sd > 0 ? 0.01 : 0));
        arm.quaternion.copy(q); arm.position.copy(target).sub(V(0, 0, -0.085).applyQuaternion(q));
      }
      if (!this.dragGrip) { this.dragGrip = true; vm.left.userData.glove.userData.curl([0.9, 0.95, 0.97, 1.0], 0.9, 0); vm.right.userData.glove.userData.curl([0.9, 0.95, 0.97, 1.0], 0.9, 0); }
      vm.root.rotation.x += 0.12; // look down a little at the victim
    } else if (this.dragGrip) { this.dragGrip = false; if (vm.setGrip) vm.setGrip(P.tool); this.gripT = -1; }
    // a line at full stretch pulls back on your arms
    if (P.tool === 'nozzle' && P.hose && P.hose.max && P.hose.len > P.hose.max - 2.5) {
      const k = Math.min(1, (P.hose.len - (P.hose.max - 2.5)) / 2.5), j = (Math.random() - 0.5) * 0.006 * k;
      vm.nozzle.position.z += 0.06 * k; vm.nozzle.position.x += j;
      vm.right.position.z += 0.06 * k; vm.left.position.z += 0.06 * k; vm.right.position.x += j; vm.left.position.x += j;
    }
    if (P.tool === 'axe' && vm.axe.visible) this.animateAxe(dt, b);
    else if (this.vmAnim) { this.vmAnim.t += dt; if (this.vmAnim.t > 0.7) this.vmAnim = null; }
    if (this.currentAct && this.currentAct.anim === 'mask' && (this.holdFrac || 0) > 0) {
      // putting on the mask: both hands bring the facepiece up and pull the straps back
      const f = this.holdFrac, Q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
      for (const [arm, sd] of [[vm.left, -1], [vm.right, 1]]) {
        const q = Q(Math.PI / 2 - 0.2 + f * 0.6, sd * (0.5 + f * 0.6), 0);
        const target = V(sd * (0.09 + f * 0.05), -0.08 + f * 0.08, -0.26 + f * 0.12);
        arm.quaternion.slerp(q, Math.min(1, f * 3)); arm.position.lerp(target.sub(V(0, 0, -0.085).applyQuaternion(arm.quaternion)), Math.min(1, f * 3));
        if (arm.userData.glove) arm.userData.glove.userData.curl(0.6 + f * 0.3, 0.6, 0);
      }
      this.maskDon = true;
    } else if (this.maskDon) { this.maskDon = false; if (vm.setGrip) vm.setGrip(P.tool); this.gripT = -1; }
    // flinch: the left forearm comes up across the face when heat spikes or fire rolls at you
    {
      const fb = this.fx.lastFireball, recent = fb && this.fx.time - fb.t < 1.4 && fb.pos.distanceTo(this.P.pos) < 9;
      const hot = (P.headT || 0) > 320 && !this.spraying;
      this.flinch = (this.flinch || 0) + (((recent || hot) && !this.handAnim ? 1 : 0) - (this.flinch || 0)) * Math.min(1, dt * ((recent || hot) ? 14 : 4));
      if (this.flinch > 0.02) {
        const f = this.flinch, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15, -Math.PI / 2, Math.PI / 2, 'YXZ'));
        const target = V(0.1, -0.06 + Math.sin(t * 20) * 0.004 * f, -0.27);
        vm.left.quaternion.slerp(q, f); vm.left.position.lerp(target.sub(V(0, 0, -0.085).applyQuaternion(vm.left.quaternion)), f);
        if (vm.left.userData.glove) vm.left.userData.glove.userData.curl(0.35, 0.3, 0.1);
        this.flinchOn = true;
      } else if (this.flinchOn) { this.flinchOn = false; if (vm.setGrip) vm.setGrip(P.tool); this.gripT = -1; }
    }
    this.applyHandAnim(dt);
    this.updateGloveWear(dt);
  }

  // Gloves get soaked when you flow water and blackened by smoke as a fire goes on, steam in
  // high heat when wet, and drip. Reset at the start of each mission.
  updateGloveWear(dt) {
    const P = this.P, w = this.gloveWear || (this.gloveWear = { wet: 0, soot: 0, dripT: 0 });
    const room = this.roomOf ? this.roomOf() : null;
    const smoke = room ? room.smoke : 0, heat = P.headT || 20;
    if (this.spraying) w.wet = Math.min(1, w.wet + dt * 0.12);
    w.wet = Math.max(0, w.wet - dt * (0.004 + Math.max(0, heat - 60) / 9000));
    w.soot = Math.min(0.85, w.soot + dt * (smoke * 0.006 + (heat > 120 ? 0.004 : 0)));
    if (this.hoseMat) { this.hoseMat.clearcoat = w.wet * 0.7; this.hoseMat.roughness = 0.82 - w.wet * 0.4; }
    const wm = this.vm.right.userData.glove && this.vm.right.userData.glove.userData.wearMats;
    if (wm && (Math.abs((w.lastWet || 0) - w.wet) > 0.01 || Math.abs((w.lastSoot || 0) - w.soot) > 0.01)) {
      w.lastWet = w.wet; w.lastSoot = w.soot;
      for (const g of [this.vm.right.userData.glove, this.vm.left.userData.glove]) for (const it of g.userData.wearMats) {
        it.m.color.copy(it.c).lerp(SOOT_C, w.soot * 0.8).multiplyScalar(1 - w.wet * 0.35);
        it.m.roughness = Math.max(0.18, it.r + w.soot * 0.25 - w.wet * 0.42);
        if (it.m.clearcoat !== undefined) { it.m.clearcoat = w.wet * 0.8; it.m.clearcoatRoughness = 0.3; }
      }
    }
    // steam rising off wet gloves in the heat, and drips falling from them
    if (!this.xr.session && this.vm.root.parent) {
      if (w.wet > 0.25 && heat > 140 && Math.random() < dt * 6 * w.wet) {
        const p = this.vm.left.userData.glove.getWorldPosition(V());
        this.fx.steam.spawn({ pos: p, vel: V((Math.random() - 0.5) * 0.2, 0.4 + Math.random() * 0.3, (Math.random() - 0.5) * 0.2), life: 0.9, size0: 0.04, size1: 0.22, alpha: 0.25, color: new THREE.Color('#e8eef2') });
      }
      w.dripT -= dt;
      if (w.wet > 0.4 && w.dripT <= 0) {
        w.dripT = 0.4 + Math.random() * (2.2 - w.wet * 1.6);
        const g = Math.random() < 0.5 ? this.vm.left.userData.glove : this.vm.right.userData.glove;
        const p = g.localToWorld(V(0, -0.015, -0.13));
        this.fx.glass.spawn({ pos: p, vel: V(0, -0.2, 0), life: 0.7, size0: 0.012, size1: 0.01, alpha: 0.7, color: new THREE.Color('#cfe2ee'), gravity: -9.8, stretch: 2.2 });
      }
    }
  }

  // Thermal imaging: render the scene with a heat shader into the camera's screen, about 15 times a second.
  // Hot gas layers, fires and anything near them glow white to yellow; people show warm; smoke is invisible.
  renderThermal(dt) {
    this.ticT = (this.ticT || 0) - dt; if (this.ticT > 0 || !this.ticCam) return; this.ticT = 1 / 15;
    if (!this.ticRT) {
      this.ticRT = new THREE.WebGLRenderTarget(192, 144);
      this.ticCam.userData.screen.material.map = this.ticRT.texture; this.ticCam.userData.screen.material.color.set('#ffffff'); this.ticCam.userData.screen.material.needsUpdate = true;
      this.ticMat = new THREE.ShaderMaterial({
        uniforms: { fires: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, nf: { value: 0 }, layerY: { value: 99 }, roomTemp: { value: 20 }, box: { value: new THREE.Vector4(-1e3, 1e3, -1e3, 1e3) }, ambient: { value: 20 }, body: { value: 0 }, time: { value: 0 } },
        vertexShader: 'varying vec3 wp; void main(){ vec4 w = modelMatrix * vec4(position,1.0); wp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform vec4 fires[8]; uniform int nf; uniform float layerY, roomTemp, ambient, body, time; uniform vec4 box; varying vec3 wp;
          vec3 pal(float t){ t = clamp(t, 0.0, 1.0); vec3 c = vec3(t); if (t > 0.72) c = mix(vec3(1.0), vec3(1.0, 0.85, 0.2), (t - 0.72) / 0.14); if (t > 0.86) c = mix(vec3(1.0, 0.85, 0.2), vec3(1.0, 0.25, 0.05), (t - 0.86) / 0.14); return c; }
          void main(){
            float temp = ambient;
            bool inRoom = wp.x > box.x && wp.x < box.y && wp.z > box.z && wp.z < box.w;
            if (inRoom) { float k = smoothstep(layerY - 0.6, layerY + 0.2, wp.y); temp += (roomTemp - ambient) * (0.15 + 0.85 * k); }
            for (int i = 0; i < 8; i++) { if (i >= nf) break; vec4 f = fires[i]; float d = distance(wp, f.xyz); temp += f.w * 650.0 * exp(-d * d / 1.4); }
            temp = max(temp, body);
            float t = temp < 80.0 ? (temp - 15.0) / 90.0 : 0.72 + (temp - 80.0) / 1400.0;
            float n = fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453);
            gl_FragColor = vec4(pal(t) + (n - 0.5) * 0.04, 1.0);
          }`,
      });
      this.ticBody = this.ticMat.clone(); this.ticBody.uniforms = THREE.UniformsUtils.clone(this.ticMat.uniforms);
      this.ticHudCanvas = document.createElement('canvas'); this.ticHudCanvas.width = 192; this.ticHudCanvas.height = 144;
      this.ticHudTex = new THREE.CanvasTexture(this.ticHudCanvas); this.ticCam.userData.hud.material.map = this.ticHudTex; this.ticCam.userData.hud.material.needsUpdate = true;
    }
    const u = this.ticMat.uniforms, fires = this.fx.fires.filter(f => !f.out && !f.hidden && f.intensity > 0.02).slice(0, 8);
    fires.forEach((f, i) => u.fires.value[i].set(f.pos.x, f.pos.y + f.height * 0.4, f.pos.z, f.intensity * Math.min(1.5, f.radius + 0.3)));
    u.nf.value = fires.length; u.time.value = this.time;
    const room = this.roomOf();
    if (room && room.maxX !== undefined) { u.layerY.value = this.layerY(room); u.roomTemp.value = room.temp; u.box.value.set(room.minX, room.maxX, room.minZ, room.maxZ); }
    else { u.layerY.value = 99; u.roomTemp.value = 20; u.box.value.set(1e3, -1e3, 1e3, -1e3); }
    u.ambient.value = this.night ? 12 : 22;
    for (const k of ['fires', 'nf', 'layerY', 'roomTemp', 'box', 'ambient', 'time']) this.ticBody.uniforms[k].value = u[k].value;
    this.ticBody.uniforms.body.value = 36;
    // people get the warm-body version of the shader
    const people = []; const addP = o => o && o.traverse(c => { if (c.isMesh) people.push([c, c.material]); });
    for (const n of this.W.npcs) addP(n.group); if (this.V && this.V.obj) addP(this.V.obj.group || this.V.obj);
    for (const [m] of people) m.material = this.ticBody;
    const hide = [this.vm.root, this.fx.group, this.bodyModel && this.bodyModel.group, this.sky].filter(Boolean);
    this.scene.traverse(o => { if ((o.isSprite || o.isPoints || o.isInstancedMesh || (o.material && o.material.isShaderMaterial && o.material !== this.ticBody)) && o.visible) hide.push(o); });
    const vis = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; });
    const fog = this.scene.fog, bg = this.scene.background, ov = this.scene.overrideMaterial;
    this.scene.fog = null; this.scene.background = new THREE.Color('#050505'); this.scene.overrideMaterial = this.ticMat;
    const fov = this.camera.fov; this.camera.fov = 50; this.camera.updateProjectionMatrix();
    const tm = this.renderer.toneMapping; this.renderer.toneMapping = THREE.NoToneMapping;
    const prevRT = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.ticRT);
    // people keep their own (warm) material, so skip the override for them by rendering twice
    this.renderer.render(this.scene, this.camera);
    this.scene.overrideMaterial = null;
    const others = []; this.scene.traverse(o => { if (o.isMesh && o.visible && o.material !== this.ticBody) { others.push(o); o.visible = false; } });
    this.renderer.autoClear = false; this.renderer.render(this.scene, this.camera); this.renderer.autoClear = true;
    others.forEach(o => { o.visible = true; });
    this.renderer.setRenderTarget(prevRT);
    this.renderer.toneMapping = tm; this.camera.fov = fov; this.camera.updateProjectionMatrix();
    this.scene.fog = fog; this.scene.background = bg; this.scene.overrideMaterial = ov;
    hide.forEach((o, i) => { o.visible = vis[i]; });
    for (const [m, mt] of people) m.material = mt;
    // readout: temperature where you're aiming, and a crosshair
    const x = this.ticHudCanvas.getContext('2d'); x.clearRect(0, 0, 192, 144);
    const aim = V(0, 0, -3).applyQuaternion(this.camera.getWorldQuaternion(new THREE.Quaternion())).add(this.camera.getWorldPosition(V()));
    let tc = u.ambient.value; if (room && room.maxX !== undefined) tc += (room.temp - tc) * (aim.y > u.layerY.value ? 1 : 0.15);
    for (const f of fires) { const d = aim.distanceTo(f.pos); tc += f.intensity * 650 * Math.exp(-d * d / 1.4); }
    x.strokeStyle = 'rgba(120,255,140,0.9)'; x.lineWidth = 2; x.strokeRect(86, 62, 20, 20);
    x.fillStyle = 'rgba(120,255,140,0.95)'; x.font = 'bold 18px Arial'; x.fillText(Math.round(tc * 9 / 5 + 32) + '°F', 8, 22);
    const bar = x.createLinearGradient(178, 136, 178, 10); bar.addColorStop(0, '#000'); bar.addColorStop(0.6, '#fff'); bar.addColorStop(0.8, '#ffd84a'); bar.addColorStop(1, '#ff4010');
    x.fillStyle = bar; x.fillRect(176, 10, 8, 126);
    this.ticHudTex.needsUpdate = true;
  }

  // One-shot hand movements: reaching for things, feeling a door with the back of the glove,
  // wiping the mask lens, keying the radio for a mayday, grabbing a victim.
  applyHandAnim(dt) {
    const h = this.handAnim; if (!h) return;
    h.t += dt; const u = Math.min(1, h.t / h.dur);
    const vm = this.vm;
    const env = u < 0.3 ? Math.sin(u / 0.3 * Math.PI / 2) : u > 0.75 ? Math.cos((u - 0.75) / 0.25 * Math.PI / 2) : 1;
    const place = (arm, target, q, w) => {
      const pos = target.clone().sub(V(0, 0, -0.085).applyQuaternion(q));
      arm.position.lerp(pos, w); arm.quaternion.slerp(q, w);
    };
    const Q = (x, y, z, o = 'YXZ') => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, o));
    const gl = vm.left.userData.glove, gr = vm.right.userData.glove;
    if (h.kind === 'feel') {
      // back of the left glove pressed flat to the door, fingers up
      const press = Math.min(1, u * 3) * (u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1);
      place(vm.left, V(-0.04, -0.02, -0.46 + press * 0.03), Q(Math.PI / 2, Math.PI, 0.08), env);
      if (gl) gl.userData.curl(0.08, 0.1, 0.2);
    } else if (h.kind === 'wipe') {
      // palm sweeps across the lens from right to left
      const x = 0.2 - u * 0.48, y = -0.03 + Math.sin(u * Math.PI) * 0.04;
      place(vm.left, V(x, y, -0.2), Q(Math.PI / 2, Math.PI, 0.3 - u * 0.6), env);
      if (gl) gl.userData.curl(0.15, 0.2, 0.1);
      if (!h.cleaned && u > 0.5) { h.cleaned = true; this.visorWipe = true; }
    } else if (h.kind === 'radio') {
      // left hand up to the lapel mic, thumb on the talk button
      place(vm.left, V(-0.13, -0.3, -0.2), Q(1.15, -0.4, 0.7), env);
      if (gl) gl.userData.curl([0.7, 0.8, 0.85, 0.9], 0.2, 0);
    } else if (h.kind === 'twist') {
      // left hand slides forward to the fog ring, grips it and turns it
      const nq = vm.nozzle.quaternion;
      const tw = u < 0.3 ? 0 : Math.min(1, (u - 0.3) / 0.4);
      const target = V(0, 0.035, -0.245).applyQuaternion(nq).add(vm.nozzle.position);
      const q = nq.clone().multiply(Q(Math.PI / 2 + 0.2, 0, -h.dir * (0.5 - tw * 1.0)));
      place(vm.left, target, q, env);
      if (gl) gl.userData.curl(0.55 + tw * 0.3, 0.6 + tw * 0.2, 0.05);
      h.ring0 = h.ring0 ?? (vm.nozzle.userData.ring ? vm.nozzle.userData.ring.rotation.z : 0);
    } else if (h.kind === 'pull') {
      // both hands reach up into the hose bed, grab the line and haul it back over the shoulder
      const reach = u < 0.4 ? u / 0.4 : 1, haul = u < 0.4 ? 0 : (u - 0.4) / 0.6;
      const z = -0.62 + reach * 0.05 + haul * 0.5, y = -0.12 + reach * 0.08 - haul * 0.1;
      place(vm.left, V(-0.1, y, z), Q(0.2 + haul * 0.6, 0.15, -0.2), env);
      place(vm.right, V(0.1, y + 0.03, z - 0.04), Q(0.2 + haul * 0.6, -0.15, 0.2), env);
      const c = u < 0.35 ? 0.2 : 0.9;
      if (gl) gl.userData.curl(c, c * 0.9, 0.05); if (gr) gr.userData.curl(c, c * 0.9, 0.05);
      if (haul > 0) this.shakeAmt = Math.max(this.shakeAmt || 0, 0.02);
    } else if (h.kind === 'push') {
      // flat palm pushes the door open
      const p2 = u < 0.45 ? u / 0.45 : 1;
      place(vm.right, V(0.06, -0.06, -0.55 - p2 * 0.08), Q(Math.PI / 2, 0, 0.1), env);
      if (gr) gr.userData.curl(0.08, 0.15, 0.3);
    } else if (h.kind === 'grab') {
      // both hands reach down and close on the victim's collar
      const c = Math.min(1, u * 2);
      place(vm.left, V(-0.12, -0.5, -0.5), Q(0.5, 0.1, -0.2), env);
      place(vm.right, V(0.12, -0.5, -0.5), Q(0.5, -0.1, 0.2), env);
      if (gl) gl.userData.curl(0.2 + c * 0.7, 0.3 + c * 0.5, 0.1);
      if (gr) gr.userData.curl(0.2 + c * 0.7, 0.3 + c * 0.5, 0.1);
    } else {
      // reach forward with the free hand and close the fingers on whatever it is
      const arm = this.P.tool === 'nozzle' ? vm.left : vm.right, glove = arm.userData.glove;
      const side = arm === vm.left ? -1 : 1;
      place(arm, V(side * 0.06, -0.14, -0.56), Q(0.25, side * 0.1, 0), env);
      if (glove) { const c = u < 0.5 ? 0.15 : 0.15 + (u - 0.5) * 1.4; glove.userData.curl(Math.min(0.85, c), Math.min(0.8, c), 0.2); }
    }
    if (u >= 1) { this.handAnim = null; if (this.vm.setGrip) this.vm.setGrip(this.P.tool); this.gripT = -1; }
  }

  // Axe and halligan: wind-up, strike, impact and recovery; forcible entry holds the halligan
  // in the door gap and pries it; both hands stay on the tools.
  animateAxe(dt, b) {
    const vm = this.vm;
    const fe = this.currentAct && this.currentAct.fe && this.currentAct.fe.feStage >= 1 ? this.currentAct.fe : null;
    this.feBlend = (this.feBlend || 0) + ((fe ? 1 : 0) - (this.feBlend || 0)) * Math.min(1, dt * 7);
    const fb = this.feBlend;
    // halligan: carried at the side, or driven fork-first into the door gap
    const pry = fe && fe.feStage >= 4 ? (this.holdFrac || 0) : 0;
    const hpCarry = vm.base.h, hpDoor = V(-0.06, -0.3, -0.98);
    vm.halligan.position.lerpVectors(hpCarry, hpDoor, fb).addScaledVector(this.vmOff || V(), 1 - fb);
    const hrC = new THREE.Euler(-0.35, -0.1, 0.3), hrD = new THREE.Euler(Math.PI / 2 - 0.12, -pry * 0.7, 0.05 + pry * 0.2);
    vm.halligan.rotation.set(hrC.x + (hrD.x - hrC.x) * fb, hrC.y + (hrD.y - hrC.y) * fb, hrC.z + (hrD.z - hrC.z) * fb);
    // axe swing curve
    let s = 0, lift = 0, push = 0, a = this.vmAnim;
    if (a && a.kind === 'swing') {
      a.t += dt;
      const T = 0.62, u = a.t / T;
      const ease = x => x * x * (3 - 2 * x);
      if (u < 0.32) { const k = ease(u / 0.32); s = 0.95 * k; lift = 0.08 * k; push = 0.05 * k; }
      else if (u < 0.5) { const k = Math.pow((u - 0.32) / 0.18, 2.2); s = 0.95 - 2.35 * k; lift = 0.08 - 0.12 * k; push = 0.05 - 0.17 * k; }
      else if (u < 0.58) { const k = (u - 0.5) / 0.08; s = -1.4 + Math.sin(k * Math.PI) * (a.strike ? 0.28 : 0.1); lift = -0.04; push = -0.12; if (!a.hitDone) { a.hitDone = true; this.shake(a.strike ? 0.12 : 0.05); if (a.strike) this.axeSparks(); } }
      else { const k = ease(Math.min(1, (u - 0.58) / 0.42)); s = -1.4 * (1 - k); lift = -0.04 * (1 - k); push = -0.12 * (1 - k); }
      if (u >= 1) this.vmAnim = null;
    } else if (a && a.kind === 'set') {
      a.t += dt; const k = Math.sin(Math.min(1, a.t / 0.45) * Math.PI);
      vm.halligan.position.z -= k * 0.18; vm.halligan.position.y += k * 0.04;
      if (a.t > 0.45) this.vmAnim = null;
    }
    // in forcible entry the axe comes from above and to the right to hit the halligan's end
    const axeBase = b.a.clone().lerp(V(0.16, -0.3, -0.5), fb);
    vm.axe.position.copy(axeBase).add(V(0, lift, push)).addScaledVector(this.vmOff || V(), 1 - fb);
    vm.axe.rotation.set(b.ar.x + s + fb * 0.35, b.ar.y - fb * 0.4, b.ar.z + fb * 0.2);
    if (pry > 0) vm.axe.position.y -= 0.12 * fb; // axe tucked down while both hands pry
    // right hand on the axe handle near the knob, left hand on the halligan bar
    const rq = vm.right.quaternion, lq = vm.left.quaternion;
    vm.right.rotation.set(b.rr.x + s * 0.75, b.rr.y, b.rr.z);
    const gripR = V(0, 0.12, 0).applyQuaternion(vm.axe.quaternion).add(vm.axe.position);
    vm.right.position.copy(gripR).sub(V(0, -0.03, -0.1).applyQuaternion(rq));
    vm.left.rotation.set(b.lr.x + fb * 0.4 - pry * 0.3, b.lr.y + fb * 0.3 - pry * 0.5, b.lr.z);
    const gripL = V(0, 0.5 + fb * 0.12, 0).applyQuaternion(vm.halligan.quaternion).add(vm.halligan.position);
    vm.left.position.copy(gripL).sub(V(0, -0.03, -0.1).applyQuaternion(lq));
  }
  axeSparks() {
    const tip = this.vm.halligan.localToWorld(V(0, 0.74, 0));
    for (let i = 0; i < 14; i++) this.fx.embers.spawn({ pos: tip.clone(), vel: V((Math.random() - 0.5) * 3, Math.random() * 2.5, (Math.random() - 0.5) * 3), life: 0.25 + Math.random() * 0.3, size0: 0.012, size1: 0.004, alpha: 1, color: new THREE.Color().setHSL(0.1, 1, 0.7), drag: 0.6, gravity: -6, stretch: 2.5 });
  }

  updateAudio(dt, moving) {
    if (!this.audio.ready) return;
    const P = this.P;
    let fireLoud = 0; const cam = V(); this.camera.getWorldPosition(cam);
    for (const f of this.fx.fires) if (!f.out) fireLoud += f.intensity * f.radius / Math.max(1, f.pos.distanceTo(cam) * 0.5);
    this.audio.setLoop('fire', Math.min(0.9, fireLoud * 0.5), 500 + Math.min(1, fireLoud) * 900);
    this.audio.setLoop('spray', this.spraying ? (P.pattern === 'fog' ? 0.35 : 0.25) : 0, P.pattern === 'fog' ? 3200 : 1900);
    if (P.masked && P.onAir) {
      P.breathT -= dt;
      if (P.breathT <= 0) { this.audio.breath(Math.min(1, P.exertion / 1.6)); this.visorBreath = 0.3 + Math.min(1, P.exertion / 1.6); P.breathT = 3.2 - Math.min(1.6, P.exertion) * 0.9; }
    }
  }

  readXR(dt) {
    const out = { mx: 0, my: 0, turn: 0 };
    const s = this.xr.session; if (!s) return out;
    const prev = this.xr.prev || {}; const now = {};
    for (const src of s.inputSources) {
      const gp = src.gamepad; if (!gp) continue;
      const h = src.handedness;
      const ax = gp.axes.length >= 4 ? [gp.axes[2], gp.axes[3]] : [gp.axes[0], gp.axes[1]];
      const pr = i => !!(gp.buttons[i] && gp.buttons[i].pressed);
      if (h === 'left') {
        out.mx = Math.abs(ax[0]) > 0.15 ? ax[0] : 0; out.my = Math.abs(ax[1]) > 0.15 ? -ax[1] : 0;
        now.lx = pr(4); now.ly = pr(5); now.lt = pr(0);
        if (now.lx && !prev.lx) out.mayday = true;
        if (now.ly && !prev.ly) this.ui.pause();
        if (now.lt && !prev.lt) out.pattern = true;
      } else {
        out.spray = pr(0); out.actHeld = pr(1);
        now.rsq = pr(1); now.ra = pr(4); now.rb = pr(5);
        if (now.rsq && !prev.rsq) out.act = true;
        if (now.ra && !prev.ra) out.tool = true;
        if (now.rb && !prev.rb) out.pattern = true;
        this.xr.snapT -= dt;
        if (Math.abs(ax[0]) > 0.7 && this.xr.snapT <= 0) { out.turn = Math.sign(ax[0]) * Math.PI / 6; this.xr.snapT = 0.3; }
        if (Math.abs(ax[0]) < 0.3) this.xr.snapT = 0;
      }
    }
    this.xr.prev = now;
    return out;
  }
  updateWrist() {
    this.wristT = (this.wristT || 0) + 1;
    if (this.wristT % 10 || !this.wrist) return;
    const c = this.wristCanvas.getContext('2d'), P = this.P;
    c.fillStyle = 'rgba(10,12,14,0.85)'; c.fillRect(0, 0, 512, 256);
    c.fillStyle = P.air < 1500 ? '#ff4a3a' : '#7dff6a'; c.font = 'bold 64px Arial'; c.fillText(`${Math.round(P.air)} psi`, 20, 80);
    c.fillStyle = P.hot ? '#ffb040' : '#e8e8e8'; c.font = 'bold 44px Arial'; c.fillText(`${Math.round(P.headT * 9 / 5 + 32)}°F  HP ${Math.round(P.health)}`, 20, 150);
    c.fillStyle = '#ccc'; c.font = '32px Arial'; const o = this.objectives.find(x => !x.done && !x.optional); c.fillText(o ? o.text.slice(0, 30) : 'All done', 20, 220);
    this.wristTex.needsUpdate = true;
  }
}
