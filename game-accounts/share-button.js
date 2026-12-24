// Share Button, version 1 (2026-12-24)
// A "Share" button for every one of Blake's games and apps. Plain ES module, no build step.
//
//   import { shareButton } from './game-accounts/share-button.js';
//   menuEl.appendChild(shareButton({ appName: 'Wildmere', url: 'https://blockstar21.github.io/wildmere/' }));
//
// - Phones: opens the phone's own share sheet (texts, Messenger, AirDrop and so on).
// - No share sheet (most computers, some frames): copies the link and says "Link copied".
// - Copying blocked too: shows the link in a box, selected and ready to copy.
// Always pass the PUBLIC link as url. Never use location.href: it can be a private or framed address.

export async function shareApp({ appName, url, text }) {
  if (!/^https:\/\//.test(url || '')) throw new Error('shareApp needs the public https link');
  const data = { title: appName, text: text || 'Check out ' + appName, url };
  if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
    try { await navigator.share(data); return 'shared'; }
    catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; } // closed the sheet: not an error
  }
  try { await navigator.clipboard.writeText(url); toast('Link copied'); return 'copied'; }
  catch (e) { showLink(appName, url); return 'shown'; }
}

export function shareButton(opts) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = opts.className || 'share-app-button';
  b.setAttribute('aria-label', 'Share ' + opts.appName);
  b.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3"/><path d="M7.5 7.5 12 3l4.5 4.5"/><path d="M8 10.5H6.5A1.5 1.5 0 0 0 5 12v7.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V12a1.5 1.5 0 0 0-1.5-1.5H16"/></svg><span>Share</span>';
  // Pass className to use the game's own button style instead.
  if (!opts.className) b.style.cssText = 'display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 18px;border:0;border-radius:22px;font:600 16px system-ui,sans-serif;cursor:pointer;color:' + (opts.color || '#fff') + ';background:' + (opts.accent || '#2b6cb0');
  let busy = false;
  b.addEventListener('click', async e => {
    e.stopPropagation();
    if (busy) return;
    busy = true;
    try { const how = await shareApp(opts); if (opts.onShare) opts.onShare(how); } finally { busy = false; }
  });
  return b;
}

function toast(msg) {
  const t = document.createElement('div');
  t.setAttribute('role', 'status');
  t.textContent = msg;
  t.style.cssText = 'position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147483000;padding:12px 20px;border-radius:22px;background:rgba(15,18,28,.94);color:#fff;font:600 15px system-ui,sans-serif';
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}

function showLink(appName, url) {
  const wrap = document.createElement('div');
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-label', 'Share ' + appName);
  wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.6)';
  const card = document.createElement('div');
  card.style.cssText = 'width:min(420px,100%);box-sizing:border-box;padding:20px;border-radius:18px;background:#141824;color:#fff;font:16px system-ui,sans-serif';
  const p = document.createElement('p'); p.textContent = 'Copy this link to share ' + appName + ':'; p.style.margin = '0 0 12px';
  const i = document.createElement('input'); i.readOnly = true; i.value = url;
  i.style.cssText = 'width:100%;box-sizing:border-box;padding:12px;border:1px solid #556;border-radius:10px;background:#0c0f18;color:#fff;font-size:16px;user-select:text;-webkit-user-select:text';
  const c = document.createElement('button'); c.type = 'button'; c.textContent = 'Close';
  c.style.cssText = 'margin-top:14px;min-height:44px;padding:0 18px;border:0;border-radius:22px;background:#fff;color:#111;font:600 16px system-ui,sans-serif';
  const close = () => wrap.remove();
  c.onclick = close; wrap.onclick = e => { if (e.target === wrap) close(); };
  wrap.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') close(); };
  card.append(p, i, c); wrap.append(card); document.body.append(wrap); i.focus(); i.select();
}
