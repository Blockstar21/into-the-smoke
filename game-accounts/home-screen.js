// Home Screen Tip, version 1 (2026-12-21)
// Shows players how to put the game's icon on their home screen, right after they open the link.
// Plain ES module, no build step. Import it early (in <head>) so it can catch Android's install prompt.
//
//   import { showHomeScreenTip } from './game-accounts/home-screen.js';
//   showHomeScreenTip({ appName: 'Wildmere', icon: 'icons/icon-192.png', accent: '#e0a030' });
//
// What it does:
// - Skips itself when the game is already running from the home screen.
// - iPhone / iPad: Safari steps (Share, then Add to Home Screen), with an arrow pointing at Share on iPhone.
//   Chrome or Edge on iPhone get their own steps. Facebook/Instagram/TikTok in-app browsers are told to
//   open the link in Safari first, since those can't add to the home screen.
// - Android: a one-tap Install button when Chrome offers it, otherwise the menu steps.
// - Computers and VR headsets: hidden unless showOnDesktop is true.
// - Hidden inside a frame (like the claude.ai link) unless showInFrame is true, since a framed page
//   would put Claude's page on the home screen, not the game.
// - "Not now" hides it for remindDays (default 7); "Don't show again" hides it for good on that device.

const VERSION = 1;
let deferredPrompt = null;
let installedFlag = false;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; window.dispatchEvent(new Event('hstip:installable')); });
  window.addEventListener('appinstalled', () => { installedFlag = true; deferredPrompt = null; });
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function store(key, val) {
  try { if (val === undefined) return JSON.parse(localStorage.getItem(key) || 'null'); localStorage.setItem(key, JSON.stringify(val)); }
  catch (e) { return null; }
}

export function isRunningFromHomeScreen() {
  try {
    if (window.navigator.standalone === true) return true; // iPhone / iPad
    return ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay'].some(m => window.matchMedia('(display-mode: ' + m + ')').matches);
  } catch (e) { return false; }
}

export function detectDevice(ua, maxTouch, platform) {
  ua = ua || navigator.userAgent || '';
  maxTouch = maxTouch == null ? (navigator.maxTouchPoints || 0) : maxTouch;
  platform = platform || navigator.platform || '';
  const iPadOS = /Macintosh/.test(ua) && maxTouch > 1; // iPads ask for desktop sites by default
  const ios = /iPhone|iPod|iPad/.test(ua) || iPadOS;
  const ipad = /iPad/.test(ua) || iPadOS;
  const android = /Android/.test(ua);
  const vr = /OculusBrowser|Quest|Pico/.test(ua);
  const inApp = /FBAN|FBAV|FB_IAB|Instagram|Line\/|Snapchat|musical_ly|TikTok|BytedanceWebview|Twitter|LinkedInApp|Messenger/.test(ua);
  let browser = 'other';
  if (ios) browser = /CriOS/.test(ua) ? 'chrome' : /EdgiOS/.test(ua) ? 'edge' : /FxiOS/.test(ua) ? 'firefox' : /GSA\//.test(ua) ? 'google' : 'safari';
  else if (android) browser = /SamsungBrowser/.test(ua) ? 'samsung' : /EdgA/.test(ua) ? 'edge' : /Firefox/.test(ua) ? 'firefox' : /OPR|Opera/.test(ua) ? 'opera' : /Chrome/.test(ua) ? 'chrome' : 'other';
  const os = ios ? 'ios' : android ? 'android' : vr ? 'vr' : 'desktop';
  return { os, ipad, browser, inApp };
}

const ICON_SHARE = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3"/><path d="M7.5 7.5 12 3l4.5 4.5"/><path d="M8 10.5H6.5A1.5 1.5 0 0 0 5 12v7.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V12a1.5 1.5 0 0 0-1.5-1.5H16"/></svg>';
const ICON_ADD = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/></svg>';
const ICON_DOTS_V = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5.5" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="12" cy="18.5" r="1.9"/></svg>';
const ICON_DOTS_H = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><circle cx="5.5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="18.5" cy="12" r="1.9"/></svg>';
const ICON_MENU = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h14"/></svg>';
const ICON_COMPASS = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/></svg>';

function stepsFor(d, appName, canInstall) {
  const n = esc(appName);
  const s = (icon, html) => ({ icon, html });
  if (d.inApp) return { title: 'Open in your browser first', steps: [
    s(d.os === 'ios' ? ICON_DOTS_H : ICON_DOTS_V, 'Tap the <b>•••</b> or <b>⋮</b> menu in this app'),
    s(ICON_COMPASS, 'Pick <b>Open in ' + (d.os === 'ios' ? 'Safari' : 'Chrome') + '</b> (or Open in browser)'),
    s(ICON_ADD, 'Then you can add ' + n + ' to your home screen')] };
  if (d.os === 'ios') {
    if (d.browser === 'chrome' || d.browser === 'edge') return { title: 'Add ' + n + ' to your home screen', steps: [
      s(ICON_SHARE, 'Tap <b>Share</b> ' + ICON_SHARE + ' in the address bar'),
      s(ICON_ADD, 'Tap <b>Add to Home Screen</b> (you may need to scroll or tap More)'),
      s(null, 'Tap <b>Add</b>. The ' + n + ' icon will be on your home screen.')] };
    if (d.browser !== 'safari') return { title: 'Open in Safari to add the icon', steps: [
      s(ICON_COMPASS, 'Open this page in <b>Safari</b>'),
      s(ICON_SHARE, 'Tap <b>Share</b>, then <b>Add to Home Screen</b>')] };
    return { title: 'Add ' + n + ' to your home screen', steps: [
      s(ICON_SHARE, 'Tap <b>Share</b> ' + ICON_SHARE + (d.ipad ? ' at the top of Safari' : ' at the bottom of Safari') + ' (or <b>•••</b> first, then Share)'),
      s(ICON_ADD, 'Scroll down and tap <b>Add to Home Screen</b>'),
      s(null, 'Tap <b>Add</b>. ' + n + ' will open full screen from its icon.')] };
  }
  if (d.os === 'android') {
    if (canInstall) return { title: 'Put ' + n + ' on your home screen', install: true, steps: [
      s(ICON_ADD, 'Tap <b>Install</b> below, then <b>Install</b> again to confirm')] };
    if (d.browser === 'samsung') return { title: 'Add ' + n + ' to your home screen', steps: [
      s(ICON_MENU, 'Tap the <b>menu</b> ' + ICON_MENU + ' at the bottom'),
      s(ICON_ADD, 'Tap <b>Add page to</b>, then <b>Home screen</b>')] };
    if (d.browser === 'firefox') return { title: 'Add ' + n + ' to your home screen', steps: [
      s(ICON_DOTS_V, 'Tap the <b>menu</b> ' + ICON_DOTS_V),
      s(ICON_ADD, 'Tap <b>Add app to Home screen</b> or <b>Install</b>')] };
    return { title: 'Add ' + n + ' to your home screen', steps: [
      s(ICON_DOTS_V, 'Tap the <b>menu</b> ' + ICON_DOTS_V + ' at the top right'),
      s(ICON_ADD, 'Tap <b>Add to Home screen</b> or <b>Install app</b>'),
      s(null, 'Tap <b>Install</b> or <b>Add</b> to finish')] };
  }
  if (canInstall) return { title: 'Install ' + n, install: true, steps: [s(ICON_ADD, 'Click <b>Install</b> to open ' + n + ' in its own window')] };
  return { title: 'Keep ' + n + ' handy', steps: [s(ICON_ADD, 'Use your browser\'s menu to <b>Install</b> or bookmark this page')] };
}

function injectStyles(accent, accent2) {
  if (document.getElementById('hstip-style')) return;
  const el = document.createElement('style');
  el.id = 'hstip-style';
  el.textContent = `
.hstip{--hs-a:${accent};--hs-b:${accent2};position:fixed;left:50%;bottom:max(14px,env(safe-area-inset-bottom));z-index:2147482990;width:min(420px,calc(100% - 24px));
  transform:translate(-50%,130%);transition:transform .45s cubic-bezier(.2,.9,.25,1.15);font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1b1d2a}
.hstip.hs-on{transform:translate(-50%,0)}
.hstip.hs-ipad{bottom:auto;top:max(14px,env(safe-area-inset-top));transform:translate(-50%,-140%)}
.hstip.hs-ipad.hs-on{transform:translate(-50%,0)}
.hs-card{position:relative;overflow:hidden;border-radius:26px;padding:16px 16px 12px;background:rgba(255,255,255,.96);
  box-shadow:0 18px 50px rgba(10,12,40,.35),0 0 0 1px rgba(255,255,255,.7) inset;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}
.hs-card::before{content:"";position:absolute;inset:-40% -20% auto -20%;height:140px;background:radial-gradient(closest-side,var(--hs-a),transparent),radial-gradient(closest-side at 80% 50%,var(--hs-b),transparent);opacity:.18;pointer-events:none}
.hs-top{position:relative;display:flex;align-items:center;gap:12px;margin-bottom:10px}
.hs-icon{flex:none;width:52px;height:52px;border-radius:14px;object-fit:cover;box-shadow:0 4px 12px rgba(0,0,0,.2);background:linear-gradient(135deg,var(--hs-a),var(--hs-b))}
.hs-title{font-size:17px;font-weight:750;line-height:1.25;padding-right:30px}
.hs-sub{font-size:13px;color:#6b7088;margin-top:2px}
.hs-x{position:absolute;top:-4px;right:-4px;width:38px;height:38px;border:0;border-radius:50%;background:rgba(0,0,0,.06);color:#1b1d2a;font-size:21px;line-height:38px;cursor:pointer}
.hs-steps{position:relative;list-style:none;margin:0 0 8px;padding:0;counter-reset:hs}
.hs-steps li{display:flex;align-items:center;gap:10px;padding:8px 10px;margin-bottom:6px;border-radius:16px;background:#f3f4fa;font-size:14.5px;line-height:1.35}
.hs-steps li::before{counter-increment:hs;content:counter(hs);flex:none;width:24px;height:24px;border-radius:50%;display:flex;align-items:center;justify-content:center;
  background:linear-gradient(135deg,var(--hs-a),var(--hs-b));color:#fff;font-size:13px;font-weight:750}
.hs-steps .hs-g{flex:none;display:flex;color:var(--hs-a)}
.hs-steps b svg,.hs-steps li>span svg{width:17px;height:17px;vertical-align:-3px;color:var(--hs-a)}
.hs-row{position:relative;display:flex;gap:8px}
.hs-btn{flex:1;min-height:44px;border:0;border-radius:999px;font:inherit;font-size:15px;font-weight:650;cursor:pointer}
.hs-main{color:#fff;background:linear-gradient(135deg,var(--hs-a),var(--hs-b));box-shadow:0 8px 18px -8px var(--hs-a)}
.hs-soft{color:#1b1d2a;background:#eceef6}
.hs-quiet{flex:none;padding:0 12px;color:#6b7088;background:none;font-size:13px}
.hs-btn:focus-visible,.hs-x:focus-visible{outline:3px solid var(--hs-a);outline-offset:2px}
.hs-arrow{position:fixed;left:50%;bottom:4px;z-index:2147482991;width:34px;height:34px;margin-left:-17px;color:#fff;opacity:0;pointer-events:none;
  filter:drop-shadow(0 2px 6px rgba(0,0,0,.45));transition:opacity .3s}
.hs-arrow.hs-on{opacity:1;animation:hsBob 1.1s ease-in-out infinite}
@keyframes hsBob{0%,100%{transform:translateY(0)}50%{transform:translateY(7px)}}
@media (max-height:480px){.hs-card{padding:10px 12px 8px}.hs-icon{width:40px;height:40px}.hs-steps li{padding:5px 8px;margin-bottom:4px;font-size:13.5px}.hs-sub{display:none}}
@media (prefers-reduced-motion:reduce){.hstip{transition:none}.hs-arrow.hs-on{animation:none}}
`;
  document.head.appendChild(el);
}

export function showHomeScreenTip(options) {
  const o = Object.assign({ appName: document.title || 'this game', icon: '', accent: '#6d5dfc', accent2: '#22c1c3', delayMs: 1200,
    remindDays: 7, showOnDesktop: false, showInFrame: false, force: false, storageKey: null, onShow: null, onHide: null }, options || {});
  const key = o.storageKey || ('hstip:' + location.pathname.replace(/\/[^/]*$/, '/'));
  const d = detectDevice();
  const framed = (() => { try { return window.top !== window.self; } catch (e) { return true; } })();
  if (!o.force) {
    if (isRunningFromHomeScreen() || installedFlag) return { shown: false, reason: 'already-installed' };
    if (framed && !o.showInFrame) return { shown: false, reason: 'in-frame' };
    if ((d.os === 'desktop' || d.os === 'vr') && !o.showOnDesktop) return { shown: false, reason: 'desktop' };
    const saved = store(key);
    if (saved && (saved.never || (saved.until && Date.now() < saved.until))) return { shown: false, reason: 'dismissed' };
  }

  let root = null, arrow = null, done = false;
  const hide = (how) => {
    if (done) return; done = true;
    if (how === 'never') store(key, { never: true });
    else if (how === 'later') store(key, { until: Date.now() + o.remindDays * 86400000 });
    else if (how === 'installed') store(key, { never: true });
    window.removeEventListener('hstip:installable', refresh);
    if (root) { root.classList.remove('hs-on'); const r = root; setTimeout(() => r.remove(), 450); }
    if (arrow) { arrow.classList.remove('hs-on'); const a = arrow; setTimeout(() => a.remove(), 350); }
    if (o.onHide) try { o.onHide(how); } catch (e) { /* ignore */ }
  };

  function build() {
    const plan = stepsFor(d, o.appName, !!deferredPrompt);
    const iconHtml = o.icon ? '<img class="hs-icon" alt="" src="' + esc(o.icon) + '">' : '<div class="hs-icon"></div>';
    root.innerHTML = '<div class="hs-card"><div class="hs-top">' + iconHtml + '<div><div class="hs-title">' + plan.title + '</div>' +
      '<div class="hs-sub">Opens full screen with its own icon, like an app.</div></div>' +
      '<button class="hs-x" data-hs="later" aria-label="Close">×</button></div>' +
      '<ol class="hs-steps">' + plan.steps.map(s => '<li>' + (s.icon ? '<span class="hs-g">' + s.icon + '</span>' : '') + '<span>' + s.html + '</span></li>').join('') + '</ol>' +
      '<div class="hs-row">' + (plan.install ? '<button class="hs-btn hs-main" data-hs="install">Install</button>' : '<button class="hs-btn hs-main" data-hs="later">Got it</button>') +
      '<button class="hs-btn hs-quiet" data-hs="never">Don\'t show again</button></div></div>';
    const wantArrow = d.os === 'ios' && !d.ipad && d.browser === 'safari' && !d.inApp;
    if (wantArrow && !arrow) {
      arrow = document.createElement('div');
      arrow.className = 'hs-arrow';
      arrow.innerHTML = '<svg viewBox="0 0 24 24" width="34" height="34" fill="currentColor"><path d="M12 21 4.5 12.5h5V3h5v9.5h5z"/></svg>';
      document.body.appendChild(arrow);
      requestAnimationFrame(() => arrow && arrow.classList.add('hs-on'));
    }
  }
  function refresh() { if (root && !done) build(); }

  const start = () => {
    if (done) return;
    if (!o.force && (isRunningFromHomeScreen() || installedFlag)) return;
    injectStyles(o.accent, o.accent2);
    root = document.createElement('div');
    root.className = 'hstip' + (d.os === 'ios' && d.ipad ? ' hs-ipad' : '');
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Add to home screen');
    build();
    root.addEventListener('click', async ev => {
      const b = ev.target.closest('[data-hs]'); if (!b) return;
      const act = b.dataset.hs;
      if (act === 'install' && deferredPrompt) {
        const p = deferredPrompt; deferredPrompt = null;
        try { await p.prompt(); const r = await p.userChoice; hide(r && r.outcome === 'accepted' ? 'installed' : 'later'); }
        catch (e) { refresh(); }
        return;
      }
      hide(act);
    });
    document.body.appendChild(root);
    window.addEventListener('hstip:installable', refresh);
    requestAnimationFrame(() => requestAnimationFrame(() => root && root.classList.add('hs-on')));
    if (o.onShow) try { o.onShow(d); } catch (e) { /* ignore */ }
  };
  const timer = setTimeout(start, Math.max(0, o.delayMs));
  return { shown: true, device: d, hide: (how) => { clearTimeout(timer); hide(how || 'later'); } };
}

if (typeof window !== 'undefined') window.HomeScreenTip = { show: showHomeScreenTip, isRunningFromHomeScreen, detectDevice, version: VERSION };
