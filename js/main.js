// Boot, menus, HUD and saving.
import { Game } from './game.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { LEVELS } from './levels.js';
import { Visor } from './visor.js';
import { shareApp } from '../game-accounts/share-button.js';
import { loadPeople } from './people.js';
const PUBLIC_URL = 'https://blockstar21.github.io/into-the-smoke/';

const $ = id => document.getElementById(id);
const SAVE_KEY = 'into-the-smoke:save';
const SAVE_VERSION = 1;
const BUILD = 'Update 337';

// ------------------------------------------------------------ saves (never lose progress across updates)
function blankSave() {
  return { v: SAVE_VERSION, best: {}, settings: { sens: 1, vol: 0.8, invert: false, quality: 1, touch: 'auto' }, lastLevel: 0, created: Date.now() };
}
function fixSave(s) {
  const b = blankSave();
  if (!s || typeof s !== 'object') return b;
  s.v = SAVE_VERSION;
  s.best = s.best && typeof s.best === 'object' ? s.best : {};
  s.settings = Object.assign({}, b.settings, s.settings || {});
  if (typeof s.lastLevel !== 'number') s.lastLevel = 0;
  return s;
}
const store = {
  accounts: null,
  data: blankSave(),
  readDevice() { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { return null; } },
  writeDevice(d) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(d)); } catch (e) {} },
  async load() {
    let d = null;
    if (this.accounts) { try { d = await this.accounts.load('main'); } catch (e) { d = null; } }
    if (!d) d = this.readDevice();
    this.data = fixSave(d);
    return this.data;
  },
  save() {
    this.data.updated = Date.now();
    if (this.accounts) { try { this.accounts.save(this.data, 'main'); return; } catch (e) {} }
    this.writeDevice(this.data);
  },
};

// Accounts: the shared game-accounts kit runs on the GitHub site. The claude.ai link keeps device saves.
async function setupAccounts() {
  const onClaude = /claude\.(ai|site)$|claudeusercontent/.test(location.hostname) || window.parent !== window;
  if (onClaude) return;
  try {
    const kit = await import('../game-accounts/game-accounts.js');
    const { firebaseConfig } = await import('../game-accounts/firebase-config.js');
    const accounts = await kit.createGameAccounts({
      gameId: 'into-the-smoke', gameName: 'Into the Smoke', firebaseConfig, slots: ['main'],
      localSave: { read: () => store.readDevice(), write: (slot, d) => store.writeDevice(d), clear: () => { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} } },
      describe: s => s ? `${Object.keys(s.best || {}).length} missions done` : '',
      score: s => Object.values((s && s.best) || {}).reduce((a, b) => a + (b.stars || 0), 0),
      theme: { accent: '#ff6a1a', accent2: '#d4470f' },
    });
    store.accounts = accounts;
    $('acctSlot').appendChild(accounts.accountButton());
    $('saveNote').textContent = 'Sign in to save your career to your account.';
    let who = accounts.user && accounts.user.uid;
    accounts.onChange(async s => { if ((s.user && s.user.uid) !== who) { who = s.user && s.user.uid; await store.load(); renderMissions(); } });
  } catch (e) { /* kit not present: device saves */ }
  try {
    const hs = await import('../game-accounts/home-screen.js');
    if (hs.showHomeScreenTip) hs.showHomeScreenTip({ appName: 'Into the Smoke', icon: 'icons/apple-touch-icon.png', accent: '#ff6a1a', accent2: '#d4470f' });
  } catch (e) {}
}

// ------------------------------------------------------------ UI
let game, input, audio;
const screens = ['loading', 'menu', 'missions', 'brief', 'pause', 'debrief', 'settings', 'how'];
let screenStack = [];
function show(id, push = true) {
  for (const s of screens) $(s).classList.toggle('show', s === id);
  if (push) screenStack.push(id);
  $('hud').classList.toggle('hidden', !!id); $('hudFx').classList.toggle('hidden', !!id);
  updateTouch();
  if (input) input.enabled = !id;
  if (id) { if (document.pointerLockElement) document.exitPointerLock(); focusFirst(id); }
}
function back() {
  screenStack.pop();
  const prev = screenStack.pop();
  if (prev) show(prev); else show(game && game.running && !game.over ? null : 'menu');
}
function focusFirst(id) {
  const btns = [...$(id).querySelectorAll('button:not([hidden]), .mcard')];
  btns.forEach(b => b.classList.remove('focus'));
  navIndex = 0;
  if (input && input.lastDevice === 'pad' && btns[0]) btns[0].classList.add('focus');
}
let navIndex = 0;
function menuNav() {
  const cur = screens.find(s => $(s).classList.contains('show'));
  if (!cur || cur === 'loading' || !input) return;
  const btns = [...$(cur).querySelectorAll('button:not([hidden]), .mcard')].filter(b => b.offsetParent);
  if (!btns.length) return;
  let moved = false;
  if (input.take('down') || input.take('right')) { navIndex = (navIndex + 1) % btns.length; moved = true; }
  if (input.take('up') || input.take('left')) { navIndex = (navIndex - 1 + btns.length) % btns.length; moved = true; }
  if (moved) { btns.forEach(b => b.classList.remove('focus')); btns[navIndex].classList.add('focus'); btns[navIndex].scrollIntoView({ block: 'nearest' }); }
  if (input.take('confirm')) { const b = btns[navIndex]; if (b) { audio.start(); b.click(); } }
  if (input.take('back')) { if (cur === 'pause') resume(); else if (cur !== 'menu') back(); }
  if (input.take('pause') && cur === 'pause') resume();
  input.take('act'); input.take('crouch'); input.take('tool'); input.take('pattern'); input.take('mayday');
}

function isTouch() {
  const s = store.data.settings.touch;
  if (s === 'on') return true; if (s === 'off') return false;
  return input ? input.lastDevice === 'touch' || (matchMedia('(pointer:coarse)').matches && input.lastDevice !== 'pad' && input.lastDevice !== 'keyboard') : matchMedia('(pointer:coarse)').matches;
}
function updateTouch() {
  const playing = !screens.some(s => $(s).classList.contains('show'));
  const t = isTouch() && playing && !(game && game.xr.session);
  $('touchLayer').classList.toggle('hidden', !t);
  document.body.classList.toggle('touch', t);
}

let radioTimer = 0, tipTimer = 0, lastHint = '';
let visor = null, sootTipShown = false;
const ui = {
  visorReset() { if (!visor && document.getElementById('visor')) visor = new Visor(document.getElementById('visor')); if (visor) visor.reset(); sootTipShown = false; },
  objectives(list) {
    $('objList').innerHTML = list.filter(o => !o.hidden).map(o => `<li class="${o.done ? 'done' : ''} ${o.optional ? 'opt' : ''}">${esc(o.text)}${o.optional ? ' (bonus)' : ''}</li>`).join('');
  },
  radio(who, text) {
    $('radioWho').textContent = who === 'You' ? 'You (radio)' : who; $('radioText').textContent = text;
    $('radio').classList.remove('hidden'); clearTimeout(radioTimer);
    radioTimer = setTimeout(() => $('radio').classList.add('hidden'), Math.max(4500, text.length * 70));
  },
  tip(text, sec) {
    $('tip').textContent = text; $('tip').classList.remove('hidden'); clearTimeout(tipTimer);
    tipTimer = setTimeout(() => $('tip').classList.add('hidden'), sec * 1000);
  },
  gearSteps(i, n) {
    $('gearSteps').innerHTML = i >= n ? '' : Array.from({ length: n }, (_, k) => `<i class="${k < i ? 'on' : ''}"></i>`).join('');
  },
  flash() { const v = $('hurtVig'); v.style.opacity = 1; setTimeout(() => v.style.opacity = 0, 250); },
  levelTitle(def) { $('levelName').textContent = def.name; },
  tool(t, pat) {
    $('toolName').textContent = t === 'nozzle' ? 'Nozzle' : t === 'axe' ? 'Axe + halligan' : 'Hands';
    $('patName').textContent = t === 'nozzle' ? (pat === 'fog' ? 'Fog pattern' : 'Straight stream') : '';
    const pb = document.querySelector('[data-btn=pattern]'); if (pb) pb.textContent = pat === 'fog' ? 'STRT' : 'FOG';
    const sb = document.querySelector('[data-btn=spray]'); if (sb) sb.textContent = t === 'axe' ? 'SWING' : 'SPRAY';
  },
  prompt(label, prog, device, kind) {
    if (!label) { $('prompt').classList.add('hidden'); return; }
    $('prompt').classList.remove('hidden');
    const key = kind === 'tool' ? ({ keyboard: 'Q', pad: 'X', touch: 'TOOL' }[device] || 'TOOL') : ({ keyboard: 'E', pad: 'A', touch: 'ACT' }[device] || 'ACT');
    $('promptKey').textContent = game && game.xr.session ? 'GRIP' : key;
    if (lastHint !== label) { $('promptText').textContent = label; lastHint = label; }
    $('holdBar').classList.toggle('on', prog > 0);
    $('holdFill').style.width = (prog * 100).toFixed(0) + '%';
  },
  hud(g) {
    const P = g.P;
    $('maskFrame').classList.toggle('on', !!P.masked);
    // out in the open air and cool, the face piece edge fades well back
    { const rm = g.W && g.W.roomAt ? g.W.roomAt(P.pos.x, P.pos.z) : null; $('maskFrame').classList.toggle('out', !rm && (P.headT || 70) < 110); }
    if (!visor && document.getElementById('visor')) visor = new Visor(document.getElementById('visor'));
    if (visor) {
      if (g.visorHits) { visor.splash(Math.min(6, g.visorHits)); g.visorHits = 0; }
      if (g.visorBreath) { if (P.masked) visor.breathe(g.visorBreath); g.visorBreath = 0; }
      if (g.visorWipe) { visor.wipe(); g.visorWipe = false; }
      const room = g.W && g.roomOf ? g.roomOf() : null;
      const eyeSmoke = room && g.layerY ? (P.eye > g.layerY(room) - 0.2 ? room.smoke : room.smoke * 0.25) : 0;
      visor.update({ masked: !!P.masked && !g.preview, inVR: !!(g.xr && g.xr.session), smoke: eyeSmoke, heat: P.headT || 20 });
      const dirty = P.masked && !g.preview && visor.sootAmt > 0.3;
      $('wipeBtn') && $('wipeBtn').classList.toggle('hidden', !(dirty && document.body.classList.contains('touch') && !$('touchLayer').classList.contains('hidden')));
      if (dirty && !sootTipShown && !(g.xr && g.xr.session)) { sootTipShown = true; g.tip(`Soot is building up on your mask. Wipe it with your glove: ${g.ctl('wipe')}.`, 5); }
    }
    const showAir = P.onAir;
    $('gauges').querySelector('.air').style.display = showAir ? '' : 'none';
    $('gauges').querySelector('.leds').style.display = showAir ? '' : 'none';
    $('passDot').style.display = showAir ? '' : 'none';
    const air = Math.max(0, P.air), frac = air / 4500;
    $('airVal').textContent = Math.round(air / 50) * 50;
    $('airBar').style.width = (frac * 100).toFixed(1) + '%';
    $('airBar').style.background = frac > 0.5 ? '#7dff6a' : frac > 0.33 ? '#ffd24a' : '#ff3a2a';
    const leds = $('gauges').querySelectorAll('.leds i');
    leds.forEach((l, i) => { const on = frac > i * 0.25; l.className = on ? (frac > 0.5 ? 'on' : frac > 0.33 ? 'y' : 'r') : ''; });
    const f = Math.round((P.headT || 20) * 9 / 5 + 32);
    const hv = $('heatVal'); hv.textContent = f + '°F'; hv.className = P.headT > 260 ? 'crit' : P.headT > 150 ? 'hot' : '';
    $('hpBar').style.width = Math.max(0, P.health) + '%';
    $('hpBar').style.background = P.health > 60 ? '#7dff6a' : P.health > 30 ? '#ffd24a' : '#ff3a2a';
    $('timeVal').textContent = g.fmt(g.time);
    $('passDot').className = P.passLevel === 2 ? 'l2' : P.passLevel === 1 ? 'l1' : '';
    $('heatVig').style.opacity = Math.max(0, Math.min(0.9, ((P.headT || 0) - 150) / 220));
  },
  pause() { if (!game || game.over) return; game.paused = true; show('pause'); },
  inVR(on) { updateTouch(); if (on) { $('hud').classList.add('hidden'); $('hudFx').classList.add('hidden'); } },
  debrief(win, res, g) {
    const def = LEVELS[g.levelIndex];
    $('dbChap').textContent = def.chapter + ' · ' + def.name;
    $('dbTitle').textContent = win ? (g.levelIndex === 2 ? 'Graduated' : 'Mission complete') : 'Mission failed';
    $('dbStars').innerHTML = win ? [1, 2, 3].map(i => `<span class="${i <= res.stars ? '' : 'off'}">★</span>`).join('') : '';
    const st = [];
    st.push(['Time', g.fmt(res.time)]);
    if (g.P.onAir) st.push(['Air left', Math.round(g.P.air) + ' psi']);
    st.push(['Body', Math.round(g.P.health) + '%']);
    if (g.S.childCondition != null) st.push(['Boy', g.S.childCondition + '%']);
    $('dbStats').innerHTML = st.map(([a, b]) => `<div><b>${esc(String(b))}</b><span>${esc(a)}</span></div>`).join('');
    const notes = [];
    if (!win) notes.push(['bad', res.msg]);
    const S = g.S;
    if (S.feltDoors) notes.push(['good', 'You felt doors before opening them.']);
    if (S.vented) notes.push(['good', 'You vented the starved room before entry.']);
    if (S.backdraft) notes.push(['bad', 'Backdraft. A closed, hot, puffing room needs venting from outside first.']);
    if (S.flashover) notes.push(['bad', 'Flashover. Cool the ceiling with short fog bursts when fire rolls overhead.']);
    if (S.unsafe) notes.push(['bad', 'You stood in line with a bumper on a burning car.']);
    if (S.mayday) notes.push(['bad', 'You called a mayday. Better to call it early than late.']);
    if (g.isDone('walk')) notes.push(['good', 'You did a 360 size-up.']);
    if (win && g.P.air > 1500 && g.P.onAir) notes.push(['good', 'You kept your air above the low air alarm.']);
    $('dbNotes').innerHTML = notes.map(([c, t]) => `<li class="${c}">${esc(t)}</li>`).join('');
    $('btnNext').hidden = !win || g.levelIndex >= LEVELS.length - 1;
    if (win) {
      const b = store.data.best[def.id];
      if (!b || res.stars > b.stars || (res.stars === b.stars && res.time < b.time)) store.data.best[def.id] = { stars: res.stars, time: Math.round(res.time), at: Date.now() };
      store.data.lastLevel = Math.min(LEVELS.length - 1, g.levelIndex + 1);
      store.save();
    }
    if (g.xr.session) { g.xr.session.end().catch(() => {}); }
    screenStack = ['menu'];
    show('debrief');
    renderMissions();
  },
};
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function renderMissions() {
  $('missionList').innerHTML = LEVELS.map((L, i) => {
    const b = store.data.best[L.id];
    const st = [1, 2, 3].map(k => `<span class="${b && k <= b.stars ? '' : 'off'}">★</span>`).join('');
    return `<button class="mcard" data-level="${i}"><span class="c">${esc(L.chapter)} · ${i + 1}</span><span class="n">${esc(L.name)}</span><span class="s">${esc(L.sub)}</span><span class="stars">${st}</span></button>`;
  }).join('');
  $('missionList').querySelectorAll('.mcard').forEach(c => c.onclick = () => openBrief(+c.dataset.level));
  const any = Object.keys(store.data.best).length;
  $('btnPlay').textContent = any ? 'Continue career' : 'Start career';
}

let pendingLevel = 0;
function openBrief(i) {
  pendingLevel = i;
  const L = LEVELS[i];
  $('briefChap').textContent = L.chapter + ' · Mission ' + (i + 1);
  $('briefName').textContent = L.name; $('briefSub').textContent = L.sub;
  $('briefList').innerHTML = L.brief.map(t => `<li>${esc(t)}</li>`).join('');
  $('btnSkip').hidden = L.chapter !== 'Fire Academy';
  const dev = input.lastDevice;
  $('briefControls').textContent = dev === 'pad' ? 'Controller: left stick move, right stick look, RT spray or swing, A act, X tool, B crouch, Y nozzle pattern, View mayday.'
    : dev === 'touch' ? 'Touch: left thumb moves, right thumb looks. Turn sideways for the widest view.'
    : 'Keyboard: WASD move, mouse look, click or Space to spray or swing, E act, Q tool, C crouch, F pattern, M mayday.';
  show('brief');
}
function startLevel(i) {
  audio.start();
  game.load(i);
  screenStack = [];
  show(null);
  input.wantLock = !isTouch();
  $('hud').classList.remove('hidden'); $('hudFx').classList.remove('hidden');
  updateTouch();
}
function resume() { screenStack = []; show(null); game.paused = false; game.clock.getDelta(); }

function applySettings() {
  const s = store.data.settings;
  input.sens = s.sens; input.invertY = s.invert; audio.setVolume(s.vol); game.setQuality(s.quality);
  $('setSens').value = s.sens; $('setVol').value = s.vol; $('setInvert').checked = s.invert; $('setQuality').value = String(s.quality); $('setTouch').value = s.touch;
}

async function boot() {
  const peopleReady = loadPeople(new URL('../people/', import.meta.url).href + '');
  const fill = p => { $('loadFill').style.width = p + '%'; };
  fill(20);
  audio = new Audio();
  input = new Input($('view'));
  await setupAccounts();
  await store.load();
  fill(50);
  $('loadText').textContent = 'Building the scene…';
  await peopleReady;
  game = new Game({ canvas: $('view'), audio, input, ui, save: store });
  fill(90);
  applySettings();
  renderMissions();
  $('ver').textContent = BUILD;
  // preview scene behind the menu
  game.load(4); game.paused = true; game.running = false; game.over = true; game.preview = true; game.applyPlayer();
  { // drifting embers behind the menu
    const box = $('menuEmbers');
    if (box) for (let i = 0; i < 26; i++) { const e = document.createElement('i'); e.style.left = (Math.random() * 100).toFixed(1) + '%'; e.style.setProperty('--dx', ((Math.random() - 0.5) * 160).toFixed(0) + 'px'); e.style.animationDuration = (6 + Math.random() * 8).toFixed(1) + 's'; e.style.animationDelay = (-Math.random() * 12).toFixed(1) + 's'; const sz = 2 + Math.random() * 4; e.style.width = e.style.height = sz.toFixed(1) + 'px'; box.appendChild(e); }
  }
  setTimeout(() => { fill(100); show('menu'); }, 150);
  if (navigator.xr && navigator.xr.isSessionSupported) navigator.xr.isSessionSupported('immersive-vr').then(ok => { $('btnVR').hidden = !ok; }).catch(() => {});

  document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => { audio.start(); back(); });
  $('btnPlay').onclick = () => { audio.start(); const i = Object.keys(store.data.best).length ? store.data.lastLevel : 0; openBrief(i); };
  $('btnMissions').onclick = () => { audio.start(); show('missions'); };
  $('btnHow').onclick = () => show('how');
  $('btnSettings').onclick = () => show('settings');
  $('btnPauseSettings').onclick = () => show('settings');
  // Share always sends the public GitHub link (phone share sheet, else copy, else a box to copy from)
  for (const id of ['btnShare', 'btnPauseShare']) $(id).onclick = () => { shareApp({ appName: 'Into the Smoke', url: PUBLIC_URL, text: 'Try Into the Smoke, a realistic firefighting game' }).catch(() => {}); };
  $('btnGo').onclick = () => startLevel(pendingLevel);
  $('btnSkip').onclick = () => {
    const first = LEVELS.findIndex(L => L.chapter !== 'Fire Academy');
    store.data.academySkipped = true; store.data.lastLevel = Math.max(store.data.lastLevel || 0, first); store.save();
    screenStack = ['menu']; openBrief(first);
  };
  $('btnResume').onclick = resume;
  $('btnRestart').onclick = () => startLevel(game.levelIndex);
  $('btnQuit').onclick = () => { game.paused = true; game.running = false; screenStack = []; show('menu'); };
  $('btnNext').onclick = () => openBrief(Math.min(LEVELS.length - 1, game.levelIndex + 1));
  $('btnRetry').onclick = () => startLevel(game.levelIndex);
  $('btnMenu').onclick = () => { screenStack = []; show('menu'); };
  $('pauseBtn').onclick = () => ui.pause();
  $('btnVR').onclick = async () => {
    audio.start();
    const i = Object.keys(store.data.best).length ? store.data.lastLevel : 0;
    startLevel(i);
    const ok = await game.enterVR();
    if (!ok) ui.tip('VR could not start here. On Quest, open the game link in the Quest browser.', 5);
  };
  const setS = (k, v) => { store.data.settings[k] = v; applySettings(); store.save(); };
  $('setSens').oninput = e => setS('sens', +e.target.value);
  $('setVol').oninput = e => setS('vol', +e.target.value);
  $('setInvert').onchange = e => setS('invert', e.target.checked);
  $('setQuality').onchange = e => setS('quality', +e.target.value);
  $('setTouch').onchange = e => { setS('touch', e.target.value); updateTouch(); };
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && game.running && !game.paused && !game.over && input.wantLock && !isTouch()) ui.pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && game.running && !game.paused && !game.over && !game.xr.session) ui.pause(); });
  addEventListener('touchstart', () => { if (input.lastDevice !== 'touch') { input.lastDevice = 'touch'; updateTouch(); } }, { passive: true });
  addEventListener('keydown', () => updateTouch());
  setInterval(() => { menuNav(); }, 50);
  setInterval(updateTouch, 1000);
}

window.claude?.hot?.ready?.(() => {});
boot().catch(e => {
  $('loadText').textContent = 'Something went wrong while loading: ' + (e && e.message ? e.message : e);
  console.error(e);
});
