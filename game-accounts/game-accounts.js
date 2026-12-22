// Game Accounts Kit, version 1 (2026-12-21)
// Drop-in sign-in and cloud saves for Blake's browser games, on one shared Firebase project.
// Plain ES module, no build step. Loads the Firebase web SDK from Google's CDN when first used.
//
//   import { createGameAccounts } from './game-accounts/game-accounts.js';
//   import { firebaseConfig } from './game-accounts/firebase-config.js';
//   const accounts = await createGameAccounts({ gameId: 'wildmere', gameName: 'Wildmere', firebaseConfig });
//   const save = await accounts.load('1');        // slot '1'; null if nothing saved yet
//   accounts.save(newSave, '1');                   // device right away, account a moment later
//   accounts.openPanel();                          // sign in / account screen
//
// Saves live at Firestore players/{uid}/saves/{gameId} (slot "main") or {gameId}~{slot}.
// Signed out, everything saves on the device exactly like before. On sign-in, progress made
// on the device is moved into the account; if the account already has progress too, the
// player picks which to keep (or the game's own merge/score function decides). The copy
// that isn't kept is saved as a backup, never thrown away.
// See README.md for the full guide.

const KIT_VERSION = 1;
const DEFAULT_SDK_VERSION = '13.5.1';
const DEFAULT_SDK_BASE = 'https://www.gstatic.com/firebasejs/';
const MAX_JSON = 900000; // stays under Firestore's 1 MB document limit (matches firestore.rules)
const BACKUPS_PER_SLOT = 3;

// ---------------------------------------------------------------- small helpers

function isConfigured(cfg) {
  return !!(cfg && cfg.apiKey && cfg.projectId && cfg.appId &&
    !/PASTE_HERE/.test(cfg.apiKey + cfg.projectId + cfg.appId));
}

const memoryStore = new Map();
const store = {
  get(key) {
    try { const v = localStorage.getItem(key); return v == null ? null : JSON.parse(v); }
    catch (e) { return memoryStore.has(key) ? JSON.parse(memoryStore.get(key)) : null; }
  },
  set(key, value) {
    const s = JSON.stringify(value);
    try { localStorage.setItem(key, s); } catch (e) { memoryStore.set(key, s); }
  },
  remove(key) {
    try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
    memoryStore.delete(key);
  },
  keys(prefix) {
    const out = new Set();
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(prefix)) out.add(k); } }
    catch (e) { /* ignore */ }
    for (const k of memoryStore.keys()) if (k.startsWith(prefix)) out.add(k);
    return [...out];
  }
};

function cleanSlot(slot) {
  const s = slot == null || slot === '' ? 'main' : String(slot);
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(s)) throw new Error('GameAccounts: slot names use letters, numbers, - and _ only (got "' + s + '")');
  return s;
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function timeAgo(ms) {
  if (!ms) return 'unknown time';
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 90) return 'just now';
  if (s < 3600) return Math.round(s / 60) + ' minutes ago';
  if (s < 86400 * 2) return Math.round(s / 3600) + ' hours ago';
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function friendlyError(err) {
  const code = (err && err.code) || '';
  switch (code) {
    case 'auth/invalid-email': return 'That email doesn\'t look right.';
    case 'auth/missing-password': return 'Type a password.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials': return 'That email and password don\'t match. Check them, or tap Forgot password.';
    case 'auth/email-already-in-use': return 'There\'s already an account with that email. Tap Sign in instead.';
    case 'auth/weak-password': return 'Use at least 6 characters for the password.';
    case 'auth/too-many-requests': return 'Too many tries. Wait a few minutes and try again.';
    case 'auth/network-request-failed': return 'No internet connection right now.';
    case 'auth/unauthorized-domain': return 'Sign-in isn\'t allowed on ' + location.hostname + ' yet. In Firebase, add it under Authentication, Settings, Authorized domains.';
    case 'auth/operation-not-allowed': return 'This sign-in method is turned off in Firebase.';
    case 'auth/requires-recent-login': return 'For safety, sign out, sign back in, then try again.';
    case 'auth/popup-blocked': return 'The Google window was blocked. Allow pop-ups for this site, or use email.';
    case 'auth/operation-not-supported-in-this-environment':
    case 'auth/web-storage-unsupported': return 'Google sign-in doesn\'t work in this browser window. Use email, or open the game in its own browser tab.';
    case 'permission-denied': return 'The account couldn\'t save. The Firebase rules may not be published yet.';
    case 'unavailable': return 'Can\'t reach the account right now. Progress is safe on this device.';
    default: return 'Something went wrong. Try again.' + (code ? ' (' + code + ')' : '');
  }
}

const GOOGLE_G = '<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

// ---------------------------------------------------------------- styles

function injectStyles(theme) {
  const id = 'ga-kit-style';
  let el = document.getElementById(id);
  if (!el) { el = document.createElement('style'); el.id = id; document.head.appendChild(el); }
  const t = Object.assign({
    accent: '#6d5dfc', accent2: '#22c1c3', text: '#1b1d2a', muted: '#6b7088', card: '#ffffff',
    field: '#f3f4fa', backdrop: 'rgba(12,14,28,0.55)', font: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
  }, theme || {});
  el.textContent = `
.ga-root{--ga-accent:${t.accent};--ga-accent2:${t.accent2};--ga-text:${t.text};--ga-muted:${t.muted};--ga-card:${t.card};--ga-field:${t.field};
  position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;
  background:${t.backdrop};backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);font-family:${t.font};
  opacity:0;transition:opacity .22s ease;-webkit-tap-highlight-color:transparent}
.ga-root.ga-show{opacity:1}
.ga-card{position:relative;width:100%;max-width:400px;max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);overflow:auto;
  background:var(--ga-card);color:var(--ga-text);border-radius:28px;padding:26px 22px 20px;box-sizing:border-box;
  box-shadow:0 24px 60px rgba(10,12,40,.35),0 2px 0 rgba(255,255,255,.6) inset;transform:translateY(14px) scale(.97);
  transition:transform .28s cubic-bezier(.2,.9,.3,1.2)}
.ga-root.ga-show .ga-card{transform:none}
.ga-card::before{content:"";position:absolute;inset:0 0 auto 0;height:120px;border-radius:28px 28px 60% 60%/28px 28px 40px 40px;
  background:radial-gradient(120% 140% at 10% 0%,var(--ga-accent) 0%,transparent 60%),radial-gradient(120% 140% at 100% 0%,var(--ga-accent2) 0%,transparent 55%);
  opacity:.22;pointer-events:none}
.ga-card *{box-sizing:border-box}
.ga-x{position:absolute;top:12px;right:12px;width:40px;height:40px;border-radius:50%;border:0;background:rgba(0,0,0,.06);color:var(--ga-text);
  font-size:22px;line-height:40px;cursor:pointer}
.ga-h{position:relative;margin:4px 0 6px;font-size:23px;font-weight:750;letter-spacing:-.01em}
.ga-p{position:relative;margin:0 0 16px;color:var(--ga-muted);font-size:15px;line-height:1.45}
.ga-btn{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:50px;margin:0 0 10px;padding:12px 18px;
  border-radius:999px;border:0;font:inherit;font-size:16px;font-weight:650;cursor:pointer;transition:transform .12s ease,box-shadow .2s ease,filter .2s}
.ga-btn:active{transform:scale(.98)}
.ga-primary{color:#fff;background:linear-gradient(135deg,var(--ga-accent),var(--ga-accent2));box-shadow:0 8px 20px -8px var(--ga-accent)}
.ga-google{color:#1f1f1f;background:#fff;box-shadow:0 0 0 1.5px #dadce0 inset}
.ga-soft{color:var(--ga-text);background:var(--ga-field)}
.ga-danger{color:#b3261e;background:#fdecea}
.ga-link{display:block;width:100%;min-height:44px;margin:2px 0;border:0;background:none;color:var(--ga-accent);font:inherit;font-size:15px;font-weight:600;cursor:pointer;border-radius:14px}
.ga-or{display:flex;align-items:center;gap:10px;margin:6px 0 14px;color:var(--ga-muted);font-size:13px}
.ga-or::before,.ga-or::after{content:"";flex:1;height:1px;background:rgba(0,0,0,.1)}
.ga-field{display:block;margin:0 0 10px}
.ga-field span{display:block;margin:0 0 5px 6px;font-size:13px;font-weight:600;color:var(--ga-muted)}
.ga-field input{width:100%;min-height:50px;padding:12px 16px;border-radius:16px;border:1.5px solid transparent;background:var(--ga-field);
  color:var(--ga-text);font:inherit;font-size:16px;outline:none;transition:border-color .2s,background .2s}
.ga-field input:focus{border-color:var(--ga-accent);background:#fff}
.ga-msg{min-height:20px;margin:0 0 10px;font-size:14px;line-height:1.4;color:#b3261e}
.ga-msg.ga-ok{color:#1e7d46}
.ga-who{position:relative;display:flex;align-items:center;gap:12px;margin:0 0 16px;padding:12px;border-radius:20px;background:var(--ga-field)}
.ga-av{flex:none;width:46px;height:46px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:750;font-size:19px;
  background:linear-gradient(135deg,var(--ga-accent),var(--ga-accent2));overflow:hidden}
.ga-av img{width:100%;height:100%;object-fit:cover}
.ga-who b{display:block;font-size:16px}
.ga-who small{display:block;color:var(--ga-muted);font-size:13px;word-break:break-all}
.ga-choice{display:block;width:100%;text-align:left;margin:0 0 10px;padding:14px 16px;border-radius:20px;border:1.5px solid rgba(0,0,0,.08);background:var(--ga-field);
  color:var(--ga-text);font:inherit;cursor:pointer}
.ga-choice b{display:block;font-size:16px;margin-bottom:3px}
.ga-choice small{color:var(--ga-muted);font-size:13px}
.ga-root button:focus-visible,.ga-root .ga-pad-focus{outline:3px solid var(--ga-accent);outline-offset:3px}
.ga-chip{display:inline-flex;align-items:center;gap:8px;min-height:40px;padding:4px 14px 4px 4px;border-radius:999px;border:0;cursor:pointer;
  background:rgba(255,255,255,.92);color:#1b1d2a;font:600 14px system-ui,-apple-system,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.18)}
.ga-chip .ga-av{width:32px;height:32px;font-size:14px}
.ga-chip.ga-out{padding:4px 16px}
.ga-toast{position:fixed;left:50%;bottom:22px;transform:translate(-50%,20px);z-index:2147483001;padding:10px 18px;border-radius:999px;
  background:rgba(20,22,40,.88);color:#fff;font:600 14px system-ui,-apple-system,sans-serif;opacity:0;transition:opacity .25s,transform .25s;pointer-events:none}
.ga-toast.ga-show{opacity:1;transform:translate(-50%,0)}
@media (prefers-reduced-motion: reduce){.ga-root,.ga-card,.ga-toast{transition:none}}
@media (max-height:520px){.ga-card{padding:18px 18px 12px}.ga-h{font-size:20px}.ga-p{margin-bottom:10px}}
`;
}

// ---------------------------------------------------------------- SDK loader

async function loadSdk(opts) {
  if (opts.sdk) return opts.sdk; // tests or a game that already bundles Firebase
  const base = (opts.sdkBase || DEFAULT_SDK_BASE) + (opts.sdkVersion || DEFAULT_SDK_VERSION) + '/';
  const [app, auth, firestore] = await Promise.all([
    import(base + 'firebase-app.js'),
    import(base + 'firebase-auth.js'),
    import(base + 'firebase-firestore.js')
  ]);
  return { app, auth, firestore };
}

// ---------------------------------------------------------------- main

export async function createGameAccounts(options) {
  const opts = Object.assign({
    mode: 'player', providers: ['google', 'email'], saveDelayMs: 1500, toasts: true, slots: []
  }, options || {});
  if (!opts.gameId || !/^[a-z0-9][a-z0-9-]{0,39}$/.test(opts.gameId)) {
    throw new Error('GameAccounts: gameId must be lower-case letters, numbers and dashes, like "wildmere"');
  }
  const parent = opts.mode === 'parent';
  if (opts.gate == null) opts.gate = 'none';
  const G = opts.gameId;
  const gameName = opts.gameName || G;

  const listeners = new Set();
  const state = { configured: isConfigured(opts.firebaseConfig), available: false, ready: false, signedIn: false, user: null,
    syncing: false, offline: false, panelOpen: false, lastSync: 0, message: '' };
  let sdk = null, app = null, auth = null, db = null;
  let uid = null;
  const pending = new Map(); // slot -> data waiting to go to the cloud
  let timer = null;
  let panel = null;
  let reconcileRun = null;

  function emit() { const snap = Object.assign({}, state); listeners.forEach(cb => { try { cb(snap); } catch (e) { console.error(e); } }); }
  function set(patch) { Object.assign(state, patch); emit(); }

  // ---- device storage
  const K = {
    guest: s => 'ga:' + G + ':guest:' + s,
    guestMeta: s => 'ga:' + G + ':guestmeta:' + s,
    cache: (u, s) => 'ga:' + G + ':u:' + u + ':' + s,
    backup: (s, ts) => 'ga:' + G + ':backup:' + s + ':' + ts
  };
  const adapter = opts.localSave || null; // the game's own existing device save, used for signed-out play

  function readGuest(slot) {
    const meta = store.get(K.guestMeta(slot)) || {};
    if (adapter) {
      let data = null;
      try { data = adapter.read(slot); } catch (e) { console.warn('GameAccounts: localSave.read failed', e); }
      if (data == null) return null;
      return { data, at: meta.at || 0, claimedBy: meta.claimedBy || null };
    }
    const rec = store.get(K.guest(slot));
    if (!rec) return null;
    return { data: rec.data, at: rec.at || 0, claimedBy: meta.claimedBy || null };
  }
  function writeGuest(slot, data) {
    const at = Date.now();
    if (adapter) { try { adapter.write(slot, data); } catch (e) { console.warn('GameAccounts: localSave.write failed', e); } }
    else store.set(K.guest(slot), { data, at });
    store.set(K.guestMeta(slot), { at, claimedBy: null }); // new device progress can be moved into an account again
  }
  function guestSlots() {
    const set = new Set(opts.slots.map(String));
    set.add('main');
    const pre = 'ga:' + G + ':guest' + (adapter ? 'meta' : '') + ':';
    store.keys(pre).forEach(k => set.add(k.slice(pre.length)));
    return [...set].filter(s => /^[A-Za-z0-9_-]{1,40}$/.test(s));
  }
  function readCache(slot) { return uid ? store.get(K.cache(uid, slot)) : null; }
  function writeCache(slot, data, at, synced) { if (uid) store.set(K.cache(uid, slot), { data, at, synced: !!synced }); }
  function keepBackup(slot, data, from) {
    try {
      const ts = Date.now();
      store.set(K.backup(slot, ts), { data, from, at: ts });
      const keys = store.keys('ga:' + G + ':backup:' + slot + ':').sort();
      while (keys.length > BACKUPS_PER_SLOT) store.remove(keys.shift());
    } catch (e) { /* backups are best effort */ }
  }

  // ---- cloud storage
  const docId = slot => slot === 'main' ? G : G + '~' + slot;
  const F = () => sdk.firestore;
  function ref(slot, suffix) { return F().doc(db, 'players', uid, 'saves', docId(slot) + (suffix || '')); }

  async function getCloud(slot) {
    const snap = await F().getDoc(ref(slot));
    if (!snap.exists()) return null;
    const d = snap.data();
    let data = null;
    try { data = JSON.parse(d.json); } catch (e) { return null; }
    return { data, at: d.clientAt || 0 };
  }
  async function putCloud(slot, data, at, suffix, kind) {
    const json = JSON.stringify(data);
    if (json == null) return;
    if (json.length > MAX_JSON) throw Object.assign(new Error('Save is too big for the account (over 900 KB).'), { code: 'too-big' });
    const body = { game: G, slot, json, v: KIT_VERSION, clientAt: Math.round(at || Date.now()), updatedAt: F().serverTimestamp() };
    if (kind) body.kind = kind;
    await F().setDoc(ref(slot, suffix), body);
  }

  // ---- choosing between device progress and account progress
  async function chooseBetween(slot, device, cloud) {
    if (typeof opts.merge === 'function') {
      return { data: await opts.merge(device.data, cloud.data, { slot }), keep: 'merged' };
    }
    if (typeof opts.score === 'function') {
      const a = Number(opts.score(device.data)) || 0, b = Number(opts.score(cloud.data)) || 0;
      if (a > b) return { data: device.data, keep: 'device' };
      return { data: cloud.data, keep: 'account' };
    }
    if (JSON.stringify(device.data) === JSON.stringify(cloud.data)) return { data: cloud.data, keep: 'account' };
    const pick = await askWhichToKeep(slot, device, cloud);
    return pick === 'device' ? { data: device.data, keep: 'device' } : { data: cloud.data, keep: 'account' };
  }

  async function reconcile() {
    // Moves signed-out progress on this device into the account that just signed in.
    const me = uid;
    for (const slot of guestSlots()) {
      if (uid !== me) return;
      const device = readGuest(slot);
      if (!device || device.claimedBy) continue;
      let cloud;
      try { cloud = await getCloud(slot); } catch (e) { set({ offline: true, message: friendlyError(e) }); return; } // try again next sign-in
      try {
        if (!cloud) {
          await putCloud(slot, device.data, device.at || Date.now());
          writeCache(slot, device.data, device.at || Date.now(), true);
        } else {
          const choice = await chooseBetween(slot, device, cloud);
          if (uid !== me) return;
          if (choice.keep !== 'account') {
            await putCloud(slot, cloud.data, cloud.at, '~bak', 'backup'); // account copy kept as a backup
            await putCloud(slot, choice.data, Date.now());
          }
          if (choice.keep !== 'device') keepBackup(slot, device.data, 'device-before-sign-in');
          writeCache(slot, choice.data, Date.now(), true);
        }
        store.set(K.guestMeta(slot), Object.assign({}, store.get(K.guestMeta(slot)) || {}, { at: device.at, claimedBy: me }));
      } catch (e) {
        console.warn('GameAccounts: could not move device progress for slot', slot, e);
        set({ offline: true, message: friendlyError(e) });
      }
    }
    set({ lastSync: Date.now() });
  }

  // ---- public save / load
  async function load(slot) {
    slot = cleanSlot(slot);
    if (!uid) { const g = readGuest(slot); return g ? g.data : null; }
    if (reconcileRun) { try { await reconcileRun; } catch (e) { /* handled inside */ } }
    if (pending.has(slot)) return pending.get(slot);
    const cache = readCache(slot);
    let cloud = null;
    try { cloud = await getCloud(slot); set({ offline: false }); }
    catch (e) { set({ offline: true }); return cache ? cache.data : null; }
    if (!cloud) {
      if (cache) { queue(slot, cache.data); return cache.data; } // account cache that never reached the cloud
      return null;
    }
    if (cache && !cache.synced && (cache.at || 0) > (cloud.at || 0)) { queue(slot, cache.data); return cache.data; } // offline play on this device is newer
    writeCache(slot, cloud.data, cloud.at, true);
    return cloud.data;
  }

  function queue(slot, data) {
    pending.set(slot, data);
    clearTimeout(timer);
    timer = setTimeout(flush, opts.saveDelayMs);
  }

  function save(data, slot) {
    slot = cleanSlot(slot);
    if (data === undefined) return;
    if (!uid) { writeGuest(slot, data); return; }
    writeCache(slot, data, Date.now(), false);
    queue(slot, data);
  }

  async function flush() {
    clearTimeout(timer); timer = null;
    if (!uid || !pending.size) return;
    const batch = [...pending.entries()];
    pending.clear();
    set({ syncing: true });
    let ok = true;
    for (const [slot, data] of batch) {
      try {
        const c = readCache(slot);
        await putCloud(slot, data, c && c.at);
        const now = readCache(slot);
        if (now && now.data === data) writeCache(slot, data, now.at, true);
        else if (now && JSON.stringify(now.data) === JSON.stringify(data)) writeCache(slot, data, now.at, true);
      } catch (e) {
        ok = false;
        if (e && e.code === 'too-big') { console.error('GameAccounts:', e.message); set({ message: e.message }); continue; }
        if (!pending.has(slot)) pending.set(slot, data); // retry later
        set({ message: friendlyError(e) });
      }
    }
    set({ syncing: false, offline: !ok, lastSync: ok ? Date.now() : state.lastSync });
    if (!ok && pending.size) { clearTimeout(timer); timer = setTimeout(flush, 20000); }
  }

  async function listSlots() {
    if (!uid) return guestSlots().map(slot => { const g = readGuest(slot); return g ? { slot, at: g.at, where: 'device' } : null; }).filter(Boolean);
    const q = F().query(F().collection(db, 'players', uid, 'saves'), F().where('game', '==', G));
    const snaps = await F().getDocs(q);
    const out = [];
    snaps.forEach(s => { const d = s.data(); if (d.kind !== 'backup') out.push({ slot: d.slot, at: d.clientAt || 0, where: 'account' }); });
    return out;
  }

  async function deleteSlot(slot) {
    slot = cleanSlot(slot);
    pending.delete(slot);
    if (!uid) {
      if (adapter && adapter.clear) { try { adapter.clear(slot); } catch (e) { /* ignore */ } } else store.remove(K.guest(slot));
      store.remove(K.guestMeta(slot));
      return;
    }
    store.remove(K.cache(uid, slot));
    await F().deleteDoc(ref(slot));
    try { await F().deleteDoc(ref(slot, '~bak')); } catch (e) { /* ignore */ }
  }

  // ---- auth actions
  async function signInGoogle() {
    const A = sdk.auth;
    const provider = new A.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try { await A.signInWithPopup(auth, provider); }
    catch (e) {
      if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) {
        await A.signInWithRedirect(auth, provider); return;
      }
      throw e;
    }
  }
  async function signOut() {
    try { await flush(); } catch (e) { /* keep going */ }
    if (auth) await sdk.auth.signOut(auth);
  }
  async function deleteAccount() {
    const user = auth && auth.currentUser;
    if (!user) return;
    const snaps = await F().getDocs(F().collection(db, 'players', user.uid, 'saves'));
    const dels = [];
    snaps.forEach(s => dels.push(F().deleteDoc(s.ref)));
    await Promise.all(dels);
    store.keys('ga:' + G + ':u:' + user.uid + ':').forEach(k => store.remove(k));
    await sdk.auth.deleteUser(user);
  }

  // ---- toast
  let toastEl = null, toastTimer = null;
  function toast(text) {
    if (!opts.toasts || typeof document === 'undefined') return;
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'ga-toast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.textContent = text;
    requestAnimationFrame(() => toastEl.classList.add('ga-show'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('ga-show'), 2600);
  }

  // ---------------------------------------------------------------- the panel
  let resolveChoice = null, currentChoice = null;
  let padRaf = 0, padLast = {}, padNext = 0;

  function focusables() {
    if (!panel) return [];
    return [...panel.querySelectorAll('button, input, a[href]')].filter(el => !el.disabled && el.getClientRects().length > 0);
  }
  function moveFocus(dir) {
    const list = focusables(); if (!list.length) return;
    const i = list.indexOf(document.activeElement);
    const next = list[(i + dir + list.length) % list.length] || list[0];
    list.forEach(el => el.classList.remove('ga-pad-focus'));
    next.classList.add('ga-pad-focus');
    next.focus({ preventScroll: false });
    if (next.scrollIntoView) next.scrollIntoView({ block: 'nearest' });
  }
  function padLoop() {
    padRaf = requestAnimationFrame(padLoop);
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    const now = performance.now();
    for (const p of pads) {
      const b = i => !!(p.buttons[i] && p.buttons[i].pressed);
      const ax = p.axes || [];
      const up = b(12) || ax[1] < -0.6, down = b(13) || ax[1] > 0.6, left = b(14) || ax[0] < -0.6, right = b(15) || ax[0] > 0.6;
      const a = b(0), back = b(1);
      const last = padLast[p.index] || {};
      if ((up || left) && (!last.up || now > padNext)) { moveFocus(-1); padNext = now + (last.up ? 140 : 380); }
      if ((down || right) && (!last.down || now > padNext)) { moveFocus(1); padNext = now + (last.down ? 140 : 380); }
      if (a && !last.a) { const el = document.activeElement; if (el && panel && panel.contains(el)) { if (el.tagName === 'INPUT') el.focus(); else el.click(); } }
      if (back && !last.back) { goBack(); }
      padLast[p.index] = { up: up || left, down: down || right, a, back };
    }
  }

  let view = 'start', viewStack = [];
  function goBack() {
    if (view === 'choose') return; // must pick one
    if (viewStack.length) { view = viewStack.pop(); render(); } else closePanel();
  }
  function go(v) { viewStack.push(view); view = v; render(); }

  function initials(u) {
    const n = (u && (u.name || u.email)) || '?';
    return esc(n.trim().charAt(0).toUpperCase());
  }
  function avatar(u) {
    return '<div class="ga-av">' + (u && u.photo ? '<img alt="" referrerpolicy="no-referrer" src="' + esc(u.photo) + '">' : initials(u)) + '</div>';
  }

  function render(msg, ok) {
    if (!panel) return;
    const card = panel.querySelector('.ga-card');
    const L = parent ? {
      title: 'Grown-ups: save progress',
      lead: 'Sign in with your own account to keep ' + esc(gameName) + ' progress safe and use it on other devices. Nothing is asked of your child.',
      who: 'Signed in as the grown-up'
    } : {
      title: 'Save your progress',
      lead: 'Sign in to keep your progress in ' + esc(gameName) + ' safe and play on any device.',
      who: 'Signed in'
    };
    let h = '';
    const closeBtn = view === 'choose' ? '' : '<button class="ga-x" data-act="close" aria-label="Close">×</button>';
    if (!state.configured) {
      h = '<h2 class="ga-h">Accounts are coming soon</h2><p class="ga-p">For now your progress saves on this device.</p>' +
        '<button class="ga-btn ga-primary" data-act="close">OK</button>';
    } else if (!state.available) {
      h = '<h2 class="ga-h">Can\'t reach accounts</h2><p class="ga-p">' + esc(state.message || 'Accounts can\'t load right now.') + ' Your progress is still saving on this device.</p>' +
        '<button class="ga-btn ga-primary" data-act="close">OK</button>';
    } else if (view === 'gate') {
      const a = 3 + Math.floor(Math.random() * 6), b = 4 + Math.floor(Math.random() * 5), ans = a + b;
      const opts3 = [ans, ans + 2, ans - 3].sort(() => Math.random() - .5);
      h = '<h2 class="ga-h">Grown-ups only</h2><p class="ga-p">What is ' + a + ' + ' + b + '?</p>' +
        opts3.map(n => '<button class="ga-btn ga-soft" data-act="gate" data-v="' + (n === ans ? 1 : 0) + '">' + n + '</button>').join('');
    } else if (view === 'choose') {
      const c = currentChoice;
      h = '<h2 class="ga-h">Which progress should we keep?</h2><p class="ga-p">This device and your account both have ' +
        esc(gameName) + ' progress' + (c.slot !== 'main' ? ' in save ' + esc(c.slot) : '') + '. The other one is kept as a backup.</p>' +
        '<button class="ga-choice" data-act="pick" data-v="account"><b>Keep my account\'s progress</b><small>Saved ' + esc(timeAgo(c.cloud.at)) +
        (c.cloudText ? ' · ' + esc(c.cloudText) : '') + '</small></button>' +
        '<button class="ga-choice" data-act="pick" data-v="device"><b>Keep this device\'s progress</b><small>Saved ' + esc(timeAgo(c.device.at)) +
        (c.deviceText ? ' · ' + esc(c.deviceText) : '') + '</small></button>';
    } else if (state.signedIn) {
      if (view === 'delete') {
        h = '<h2 class="ga-h">Delete account?</h2><p class="ga-p">This deletes the account and its saves in every game that uses it. Progress on this device stays. This can\'t be undone.</p>' +
          '<div class="ga-msg" role="alert"></div>' +
          '<button class="ga-btn ga-danger" data-act="delete-yes">Delete account</button><button class="ga-btn ga-soft" data-act="back">Keep it</button>';
      } else {
        const u = state.user;
        const status = state.offline ? 'Offline right now. Progress is safe on this device and will sync.' :
          state.syncing ? 'Saving…' : 'Progress saves to this account automatically.';
        h = '<h2 class="ga-h">' + (parent ? 'Grown-ups account' : 'Your account') + '</h2>' +
          '<div class="ga-who">' + avatar(u) + '<div><b>' + esc(u.name || L.who) + '</b><small>' + esc(u.email || '') + '</small></div></div>' +
          '<p class="ga-p">' + esc(status) + '</p><div class="ga-msg" role="alert"></div>' +
          '<button class="ga-btn ga-primary" data-act="close">Done</button>' +
          '<button class="ga-btn ga-soft" data-act="signout">Sign out</button>' +
          '<button class="ga-link" data-act="go" data-v="delete">Delete account</button>';
      }
    } else if (view === 'email-in' || view === 'email-up' || view === 'reset') {
      const up = view === 'email-up', reset = view === 'reset';
      h = '<h2 class="ga-h">' + (reset ? 'Reset password' : up ? 'Create account' : 'Sign in with email') + '</h2>' +
        (reset ? '<p class="ga-p">We\'ll email you a link to make a new password.</p>' : '') +
        '<form data-form="' + view + '" novalidate>' +
        (up && !parent ? '<label class="ga-field"><span>Player name (optional)</span><input name="player" autocomplete="nickname" maxlength="24"></label>' : '') +
        '<label class="ga-field"><span>Email</span><input name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" required></label>' +
        (reset ? '' : '<label class="ga-field"><span>Password' + (up ? ' (6 or more characters)' : '') + '</span><input name="password" type="password" autocomplete="' + (up ? 'new-password' : 'current-password') + '" required minlength="6"></label>') +
        '<div class="ga-msg" role="alert"></div>' +
        '<button class="ga-btn ga-primary" type="submit">' + (reset ? 'Send reset link' : up ? 'Create account' : 'Sign in') + '</button></form>' +
        (view === 'email-in' ? '<button class="ga-link" data-act="swap" data-v="reset">Forgot password?</button><button class="ga-link" data-act="swap" data-v="email-up">New here? Create an account</button>' : '') +
        (up ? '<button class="ga-link" data-act="swap" data-v="email-in">Already have an account? Sign in</button>' : '') +
        '<button class="ga-link" data-act="back">Back</button>';
    } else {
      const g = opts.providers.includes('google'), e = opts.providers.includes('email');
      h = '<h2 class="ga-h">' + L.title + '</h2><p class="ga-p">' + L.lead + '</p><div class="ga-msg" role="alert"></div>' +
        (g ? '<button class="ga-btn ga-google" data-act="google">' + GOOGLE_G + 'Continue with Google</button>' : '') +
        (g && e ? '<div class="ga-or">or</div>' : '') +
        (e ? '<button class="ga-btn ga-soft" data-act="go" data-v="email-in">Sign in with email</button><button class="ga-link" data-act="go" data-v="email-up">Create an account</button>' : '') +
        '<button class="ga-link" data-act="close">' + (parent ? 'Not now' : 'Keep playing on this device') + '</button>';
    }
    card.innerHTML = closeBtn + h;
    if (msg) { const m = card.querySelector('.ga-msg'); if (m) { m.textContent = msg; m.classList.toggle('ga-ok', !!ok); } }
    const first = card.querySelector('input, .ga-btn, .ga-choice');
    if (first) setTimeout(() => { try { first.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 30);
  }

  async function busy(btn, fn) {
    const card = panel && panel.querySelector('.ga-card');
    const buttons = card ? [...card.querySelectorAll('button')] : [];
    buttons.forEach(b => b.disabled = true);
    const label = btn ? btn.innerHTML : '';
    if (btn) btn.textContent = 'One moment…';
    try { await fn(); }
    catch (e) {
      if (e && (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request')) { render(); return; }
      if (!(e && /^auth\//.test(e.code || ''))) console.warn('GameAccounts:', e);
      if (panel) render(friendlyError(e));
      return;
    } finally {
      if (panel && btn && btn.isConnected) { btn.innerHTML = label; buttons.forEach(b => b.disabled = false); }
    }
  }

  async function onClick(ev) {
    const btn = ev.target.closest('button[data-act]');
    if (!btn || !panel) return;
    const act = btn.dataset.act, v = btn.dataset.v;
    if (act === 'close') return closePanel();
    if (act === 'back') return goBack();
    if (act === 'go') return go(v);
    if (act === 'swap') { view = v; return render(); }
    if (act === 'gate') { if (v === '1') { view = 'start'; viewStack = []; render(); } else closePanel(); return; }
    if (act === 'pick') { const r = resolveChoice; resolveChoice = null; currentChoice = null; view = 'start'; viewStack = []; if (r) r(v); return render(); }
    if (act === 'google') return busy(btn, signInGoogle);
    if (act === 'signout') return busy(btn, async () => { await signOut(); closePanel(); toast('Signed out. Progress saves on this device.'); });
    if (act === 'delete-yes') return busy(btn, async () => { await deleteAccount(); closePanel(); toast('Account deleted.'); });
  }

  async function onSubmit(ev) {
    const form = ev.target.closest('form[data-form]');
    if (!form) return;
    ev.preventDefault();
    const kind = form.dataset.form, A = sdk.auth;
    const field = n => form.elements.namedItem(n);
    const email = ((field('email') || {}).value || '').trim(), pw = field('password') ? field('password').value : '';
    const btn = form.querySelector('button[type=submit]');
    if (!email) return render('Type your email.');
    await busy(btn, async () => {
      if (kind === 'reset') {
        await A.sendPasswordResetEmail(auth, email);
        view = 'email-in'; render('If there\'s an account for that email, a reset link is on its way.', true);
      } else if (kind === 'email-up') {
        const cred = await A.createUserWithEmailAndPassword(auth, email, pw);
        const name = field('player') ? field('player').value.trim() : '';
        if (name) { try { await A.updateProfile(cred.user, { displayName: name }); set({ user: Object.assign({}, state.user, { name }) }); } catch (e) { /* name is optional */ } }
      } else {
        await A.signInWithEmailAndPassword(auth, email, pw);
      }
    });
  }

  function onKey(ev) {
    if (!panel) return;
    ev.stopPropagation(); // keep the game from reacting to typing in the panel
    if (ev.key === 'Escape') { ev.preventDefault(); goBack(); return; }
    const inInput = ev.target && ev.target.tagName === 'INPUT';
    if (!inInput && (ev.key === 'ArrowDown' || ev.key === 'ArrowRight')) { ev.preventDefault(); moveFocus(1); }
    if (!inInput && (ev.key === 'ArrowUp' || ev.key === 'ArrowLeft')) { ev.preventDefault(); moveFocus(-1); }
    if (ev.key === 'Tab') { // keep focus inside the panel
      const list = focusables(); if (!list.length) return;
      const i = list.indexOf(document.activeElement);
      if (ev.shiftKey && i <= 0) { ev.preventDefault(); list[list.length - 1].focus(); }
      else if (!ev.shiftKey && i === list.length - 1) { ev.preventDefault(); list[0].focus(); }
    }
  }

  function openPanel(startView) {
    if (typeof document === 'undefined') return;
    injectStyles(opts.theme);
    if (!panel) {
      panel = document.createElement('div');
      panel.className = 'ga-root';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      panel.setAttribute('aria-label', parent ? 'Grown-ups account' : 'Account');
      panel.innerHTML = '<div class="ga-card"></div>';
      panel.addEventListener('click', ev => { if (ev.target === panel && view !== 'choose') closePanel(); else onClick(ev); });
      panel.addEventListener('submit', onSubmit);
      panel.addEventListener('keydown', onKey);
      panel.addEventListener('keyup', ev => ev.stopPropagation());
      (opts.container || document.body).appendChild(panel);
      requestAnimationFrame(() => panel && panel.classList.add('ga-show'));
      padLast = {}; padNext = 0;
      padRaf = requestAnimationFrame(padLoop);
      set({ panelOpen: true });
    }
    viewStack = [];
    view = startView || (parent && opts.gate === 'math' && !state.signedIn ? 'gate' : 'start');
    render();
  }

  function closePanel() {
    if (!panel) return;
    if (resolveChoice) return; // a keep-which choice is waiting
    const p = panel; panel = null;
    cancelAnimationFrame(padRaf);
    p.classList.remove('ga-show');
    setTimeout(() => p.remove(), 220);
    set({ panelOpen: false });
  }

  function askWhichToKeep(slot, device, cloud) {
    return new Promise(resolve => {
      if (typeof document === 'undefined') return resolve('account');
      const describe = typeof opts.describe === 'function' ? d => { try { return String(opts.describe(d) || ''); } catch (e) { return ''; } } : () => '';
      currentChoice = { slot, device, cloud, deviceText: describe(device.data), cloudText: describe(cloud.data) };
      resolveChoice = resolve;
      openPanel('choose');
    });
  }

  // ---- small account button a game can put in its menu (player games)
  function accountButton() {
    if (typeof document === 'undefined') return null;
    injectStyles(opts.theme);
    const b = document.createElement('button');
    b.type = 'button';
    const paint = s => {
      if (s.signedIn && s.user) { b.className = 'ga-chip'; b.innerHTML = avatar(s.user) + '<span>' + esc((s.user.name || s.user.email || 'Account').split(/[ @]/)[0]) + '</span>'; b.setAttribute('aria-label', 'Account'); }
      else { b.className = 'ga-chip ga-out'; b.textContent = parent ? 'Grown-ups sign in' : 'Sign in to save'; }
    };
    paint(state);
    const off = onChange(paint);
    b.addEventListener('click', () => openPanel());
    b._gaOff = off;
    return b;
  }

  function onChange(cb) { listeners.add(cb); return () => listeners.delete(cb); }

  // ---------------------------------------------------------------- start up
  if (typeof window !== 'undefined') {
    const flushNow = () => { if (pending.size) flush(); };
    window.addEventListener('pagehide', flushNow);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushNow(); });
    window.addEventListener('online', () => { set({ offline: false }); flushNow(); });
  }

  let firstAuth;
  const authReady = new Promise(r => { firstAuth = r; });

  if (state.configured) {
    try {
      sdk = await loadSdk(opts);
      const existing = sdk.app.getApps().find(a => a.name === 'game-accounts');
      app = existing || sdk.app.initializeApp(opts.firebaseConfig, 'game-accounts');
      auth = sdk.auth.getAuth(app);
      db = sdk.firestore.getFirestore(app);
      state.available = true;
      sdk.auth.getRedirectResult(auth).catch(e => { if (e && e.code !== 'auth/no-auth-event') set({ message: friendlyError(e) }); });
      let firstCall = true;
      sdk.auth.onAuthStateChanged(auth, async user => {
        const was = uid;
        if (was && (!user || user.uid !== was)) { try { await flush(); } catch (e) { /* ignore */ } pending.clear(); }
        uid = user ? user.uid : null;
        const info = user ? { uid: user.uid, name: user.displayName || '', email: user.email || '', photo: user.photoURL || '' } : null;
        set({ signedIn: !!user, user: info, message: '' });
        if (user) {
          reconcileRun = reconcile().catch(e => console.warn('GameAccounts:', e)).finally(() => { reconcileRun = null; });
          if (!firstCall) {
            toast(parent ? 'Signed in. Progress saves to your account.' : 'Signed in. Your progress is saved to your account.');
            if (panel && view !== 'choose') { view = 'start'; viewStack = []; render(); }
          }
        } else if (panel && !firstCall) { view = 'start'; viewStack = []; render(); }
        if (firstCall) { firstCall = false; firstAuth(); } // load() waits for any move of device progress
        if (opts.onAuthChange) { try { opts.onAuthChange(info); } catch (e) { console.error(e); } }
      });
    } catch (e) {
      console.warn('GameAccounts: Firebase could not load, saving on this device only.', e);
      state.available = false; state.message = 'Accounts can\'t load right now.';
      firstAuth();
    }
  } else {
    firstAuth();
  }
  await authReady;
  set({ ready: true });

  return {
    get state() { return Object.assign({}, state); },
    get user() { return state.user; },
    get signedIn() { return state.signedIn; },
    get configured() { return state.configured; },
    mode: opts.mode,
    gameId: G,
    load, save, saveNow: flush, listSlots, deleteSlot,
    openPanel: () => openPanel(), closePanel, signOut, accountButton, onChange,
    kitVersion: KIT_VERSION
  };
}

// Also offered as a global for games that use plain <script> tags:
//   <script type="module" src="game-accounts/game-accounts.js"></script>  then  window.GameAccounts.create({...})
if (typeof window !== 'undefined') {
  window.GameAccounts = { create: createGameAccounts, version: KIT_VERSION };
  try { window.dispatchEvent(new Event('gameaccounts:ready')); } catch (e) { /* ignore */ }
}
