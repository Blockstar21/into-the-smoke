// One input state fed by keyboard + mouse, touch, Bluetooth controllers and VR controllers.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.move = { x: 0, y: 0 };
    this.look = { x: 0, y: 0 };
    this.held = { spray: false, sprint: false, act: false };
    this.edges = new Set();
    this.lastDevice = 'keyboard';
    this.sens = 1; this.invertY = false;
    this.touch = { joyId: null, joyStart: null, joyVec: { x: 0, y: 0 }, lookId: null, lookLast: null, btn: {} };
    this.pointerLocked = false;
    this.mouseLookDrag = false;
    this.pad = { prev: [] , connected: false };
    this.enabled = true;
    this.bind();
  }
  press(name) { this.edges.add(name); }
  take(name) { if (this.edges.has(name)) { this.edges.delete(name); return true; } return false; }
  clearEdges() { this.edges.clear(); }

  bind() {
    const keymap = { KeyE: 'act', KeyQ: 'tool', Tab: 'tool', KeyC: 'crouch', ControlLeft: 'crouch', KeyF: 'pattern', KeyM: 'mayday', Escape: 'pause', KeyP: 'pause', KeyR: 'radio', KeyV: 'wipe', KeyT: 'tic', Enter: 'confirm' };
    addEventListener('keydown', e => {
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      this.lastDevice = 'keyboard';
      if (!this.keys.has(e.code) && keymap[e.code]) this.press(keymap[e.code]);
      if (e.code === 'ArrowUp') this.press('up'); if (e.code === 'ArrowDown') this.press('down');
      this.keys.add(e.code);
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && this.enabled) e.preventDefault();
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.held.spray = false; });

    const c = this.canvas;
    c.addEventListener('mousedown', e => {
      if (!this.enabled) return;
      this.lastDevice = 'keyboard';
      if (e.button === 0) {
        if (!this.pointerLocked && this.wantLock && !this.lockFailed) {
          try { const p = c.requestPointerLock(); if (p && p.catch) p.catch(() => { this.lockFailed = true; }); } catch (err) { this.lockFailed = true; }
        }
        if (this.lockFailed) this.mouseLookDrag = true; else if (this.pointerLocked) this.mouseSpray = true;
      }
      if (e.button === 2 || (this.lockFailed && e.button === 0 && e.shiftKey)) this.mouseLookDrag = true;
    });
    addEventListener('mouseup', e => { if (e.button === 0) { this.mouseSpray = false; if (this.lockFailed) this.mouseLookDrag = false; } if (e.button === 2) this.mouseLookDrag = false; });
    document.addEventListener('pointerlockerror', () => { this.lockFailed = true; });
    c.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { this.pointerLocked = document.pointerLockElement === c; });
    addEventListener('mousemove', e => {
      if (!this.enabled) return;
      if (this.pointerLocked || this.mouseLookDrag) {
        this.look.x += e.movementX * 0.0022 * this.sens;
        this.look.y += e.movementY * 0.0022 * this.sens * (this.invertY ? -1 : 1);
      }
    });
    c.addEventListener('wheel', e => { if (this.enabled) { this.press(e.deltaY > 0 ? 'toolNext' : 'tool'); } }, { passive: true });

    // touch: left half joystick, right half look, buttons separate
    const tz = document.getElementById('touchLayer');
    if (tz) {
      tz.addEventListener('touchstart', e => this.onTouch(e, 'start'), { passive: false });
      tz.addEventListener('touchmove', e => this.onTouch(e, 'move'), { passive: false });
      tz.addEventListener('touchend', e => this.onTouch(e, 'end'), { passive: false });
      tz.addEventListener('touchcancel', e => this.onTouch(e, 'end'), { passive: false });
    }
    document.querySelectorAll('[data-btn]').forEach(b => {
      const name = b.dataset.btn;
      const down = e => { e.preventDefault(); e.stopPropagation(); this.lastDevice = 'touch'; b.classList.add('on'); this.touch.btn[name] = true; this.press(name); if (navigator.vibrate) try { navigator.vibrate(8); } catch (x) {} };
      const up = e => { e.preventDefault(); b.classList.remove('on'); this.touch.btn[name] = false; };
      b.addEventListener('touchstart', down, { passive: false });
      if (name === 'spray') {
        // while SPRAY is held, sliding the same thumb aims the nozzle
        const last = {};
        b.addEventListener('touchstart', e => { for (const t of e.changedTouches) last[t.identifier] = { x: t.clientX, y: t.clientY }; }, { passive: false });
        b.addEventListener('touchmove', e => {
          e.preventDefault(); e.stopPropagation();
          for (const t of e.changedTouches) {
            const l = last[t.identifier]; if (!l) continue;
            this.look.x += (t.clientX - l.x) * 0.0058 * this.sens;
            this.look.y += (t.clientY - l.y) * 0.0058 * this.sens * (this.invertY ? -1 : 1);
            last[t.identifier] = { x: t.clientX, y: t.clientY };
          }
        }, { passive: false });
        b.addEventListener('touchend', e => { for (const t of e.changedTouches) delete last[t.identifier]; });
      }
      b.addEventListener('touchend', up, { passive: false });
      b.addEventListener('touchcancel', up, { passive: false });
      b.addEventListener('mousedown', down); b.addEventListener('mouseup', up); b.addEventListener('mouseleave', up);
    });
  }

  onTouch(e, phase) {
    if (!this.enabled) return;
    e.preventDefault();
    this.lastDevice = 'touch';
    const T = this.touch;
    const joy = document.getElementById('joy'), knob = document.getElementById('joyKnob');
    for (const t of e.changedTouches) {
      const left = t.clientX < innerWidth * 0.42;
      if (phase === 'start') {
        if (left && T.joyId === null) {
          T.joyId = t.identifier; T.joyStart = { x: t.clientX, y: t.clientY };
          if (joy) { joy.style.left = t.clientX + 'px'; joy.style.top = t.clientY + 'px'; joy.classList.add('on'); }
        } else if (!left && T.lookId === null) { T.lookId = t.identifier; T.lookLast = { x: t.clientX, y: t.clientY }; }
      } else if (phase === 'move') {
        if (t.identifier === T.joyId) {
          const R = 56; let dx = t.clientX - T.joyStart.x, dy = t.clientY - T.joyStart.y;
          const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; }
          T.joyVec = { x: dx / R, y: -dy / R };
          if (knob) knob.style.transform = `translate(${dx}px,${dy}px)`;
        } else if (t.identifier === T.lookId) {
          const dx = t.clientX - T.lookLast.x, dy = t.clientY - T.lookLast.y;
          T.lookLast = { x: t.clientX, y: t.clientY };
          this.look.x += dx * 0.0058 * this.sens;
          this.look.y += dy * 0.0058 * this.sens * (this.invertY ? -1 : 1);
        }
      } else {
        if (t.identifier === T.joyId) { T.joyId = null; T.joyVec = { x: 0, y: 0 }; if (knob) knob.style.transform = ''; if (joy) joy.classList.remove('on'); }
        if (t.identifier === T.lookId) T.lookId = null;
      }
    }
  }

  pollGamepad(dt) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let p = null; for (const g of pads) if (g && g.connected && g.mapping !== 'xr-standard' && !/xr|oculus|quest/i.test(g.id)) { p = g; break; }
    this.pad.connected = !!p;
    if (!p) return { x: 0, y: 0, lx: 0, ly: 0, spray: false, sprint: false, act: false };
    const dz = v => (Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85);
    const b = i => !!(p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.4));
    const prev = this.pad.prev;
    const edge = (i, name) => { if (b(i) && !prev[i]) { this.press(name); this.lastDevice = 'pad'; } };
    edge(0, 'act'); edge(0, 'confirm'); edge(1, 'crouch'); edge(1, 'back'); edge(2, 'tool'); edge(3, 'pattern');
    edge(8, 'mayday'); edge(9, 'pause'); edge(12, 'up'); edge(13, 'down'); edge(14, 'left'); edge(15, 'right'); edge(5, 'radio'); edge(5, 'wipe'); edge(12, 'tic');
    this.pad.prev = p.buttons.map((_, i) => b(i));
    const lx = dz(p.axes[0] || 0), ly = dz(p.axes[1] || 0), rx = dz(p.axes[2] || 0), ry = dz(p.axes[3] || 0);
    if (Math.abs(lx) + Math.abs(ly) + Math.abs(rx) + Math.abs(ry) > 0.1) this.lastDevice = 'pad';
    // menu navigation with the stick
    this.pad.navT = (this.pad.navT || 0) - dt;
    if (Math.abs(ly) > 0.6 && this.pad.navT <= 0) { this.press(ly > 0 ? 'down' : 'up'); this.pad.navT = 0.25; }
    return { x: lx, y: -ly, lx: rx * 2.6 * dt * this.sens, ly: ry * 2.0 * dt * this.sens * (this.invertY ? -1 : 1), spray: b(7), sprint: b(4) || b(10), act: b(0) };
  }

  // Gather the frame's input. Returns an object the game reads.
  frame(dt) {
    const k = this.keys;
    let mx = 0, my = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) my += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) my -= 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
    const g = this.pollGamepad(dt);
    mx += this.touch.joyVec.x + g.x; my += this.touch.joyVec.y + g.y;
    const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
    const out = {
      mx, my,
      lx: this.look.x + g.lx, ly: this.look.y + g.ly,
      spray: !!(k.has('Space') || this.mouseSpray || this.touch.btn.spray || g.spray),
      sprint: !!(k.has('ShiftLeft') || k.has('ShiftRight') || g.sprint || this.touch.btn.sprint),
      act: !!(k.has('KeyE') || this.touch.btn.act || g.act),
    };
    this.look.x = 0; this.look.y = 0;
    return out;
  }
}
