(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});

  const KEYS = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    KeyZ: 'act', KeyJ: 'act', Space: 'act', Enter: 'act',
    KeyX: 'magic', KeyK: 'magic',
    KeyC: 'roll', KeyL: 'roll', ShiftLeft: 'roll', ShiftRight: 'roll',
    KeyE: 'next', KeyV: 'next', Tab: 'next',
    KeyQ: 'prev',
    Escape: 'pause', KeyP: 'pause',
    KeyI: 'journal',
    KeyM: 'mute',
    KeyF: 'full',
    Digit1: 'g1', Digit2: 'g2', Digit3: 'g3', Digit4: 'g4',
  };

  // Standard-mapping gamepad buttons.
  const PAD = { 0: 'act', 1: 'roll', 2: 'magic', 3: 'next', 4: 'prev', 5: 'next', 8: 'journal', 9: 'pause', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };

  const held = {};
  const queued = {};
  const pressed = {};
  const released = {};
  const padHeld = {};
  const simHeld = {};
  const repeatT = {};
  let anyQueued = false;
  let any = false;

  const input = (G.input = {
    device: 'keys',
    init() {
      if (typeof window === 'undefined' || !window.addEventListener) return;
      window.addEventListener('keydown', (e) => {
        const a = KEYS[e.code];
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (a) {
          e.preventDefault();
          if (!e.repeat) {
            if (!held[a]) queued[a] = true;
            held[a] = (held[a] || 0) + 1;
            held['k:' + e.code] = true;
          }
        }
        if (!e.repeat) anyQueued = true;
        input.device = 'keys';
        if (G.audio && G.audio.unlock) G.audio.unlock();
      });
      window.addEventListener('keyup', (e) => {
        const a = KEYS[e.code];
        if (a && held['k:' + e.code]) {
          held['k:' + e.code] = false;
          held[a] = Math.max(0, (held[a] || 0) - 1);
        }
      });
      window.addEventListener('blur', () => {
        for (const k of Object.keys(held)) held[k] = k.startsWith('k:') ? false : 0;
      });
      const unlock = () => {
        if (G.audio && G.audio.unlock) G.audio.unlock();
      };
      window.addEventListener('pointerdown', () => {
        anyQueued = true;
        unlock();
      });
      // Some mobile browsers only let sound start from the end of a touch, not the start of one.
      for (const name of ['pointerup', 'touchend', 'click']) window.addEventListener(name, unlock);
    },

    pollPad() {
      const now = {};
      if (typeof navigator !== 'undefined' && navigator.getGamepads) {
        const pads = navigator.getGamepads();
        for (const p of pads) {
          if (!p || !p.connected) continue;
          for (const idx of Object.keys(PAD)) {
            const b = p.buttons[idx];
            if (b && (b.pressed || b.value > 0.5)) now[PAD[idx]] = true;
          }
          const ax = p.axes[0] || 0;
          const ay = p.axes[1] || 0;
          if (ax < -0.45) now.left = true;
          if (ax > 0.45) now.right = true;
          if (ay < -0.45) now.up = true;
          if (ay > 0.45) now.down = true;
        }
      }
      for (const a of Object.keys(now)) {
        if (!padHeld[a]) {
          queued[a] = true;
          anyQueued = true;
          input.device = 'pad';
          if (G.audio && G.audio.unlock) G.audio.unlock();
        }
      }
      for (const a of Object.keys(padHeld)) if (!now[a]) padHeld[a] = false;
      for (const a of Object.keys(now)) padHeld[a] = true;
    },

    // Called once per fixed step so that taps shorter than a frame are never lost.
    update() {
      input.pollPad();
      for (const a of Object.keys(pressed)) pressed[a] = false;
      for (const a of Object.keys(released)) released[a] = false;
      for (const a of Object.keys(queued)) {
        if (queued[a]) pressed[a] = true;
        queued[a] = false;
      }
      any = anyQueued;
      anyQueued = false;
      for (const a of Object.keys(repeatT)) {
        if (input.down(a)) repeatT[a]++;
        else {
          if (repeatT[a] > 0) released[a] = true;
          repeatT[a] = 0;
        }
      }
    },

    down(a) {
      if (repeatT[a] === undefined) repeatT[a] = 0;
      return !!(held[a] > 0 || padHeld[a] || simHeld[a]);
    },
    pressed(a) {
      return !!pressed[a];
    },
    released(a) {
      if (repeatT[a] === undefined) repeatT[a] = 0;
      return !!released[a];
    },
    // Auto-repeat for menus: fires on press, then after a short delay at a steady rate.
    repeat(a) {
      if (pressed[a]) return true;
      if (repeatT[a] === undefined) repeatT[a] = 0;
      const t = repeatT[a];
      return input.down(a) && t > 22 && (t - 22) % 7 === 0;
    },
    any() {
      return any;
    },
    consume(a) {
      pressed[a] = false;
    },
    clear() {
      for (const a of Object.keys(pressed)) pressed[a] = false;
      for (const a of Object.keys(queued)) queued[a] = false;
      any = false;
      anyQueued = false;
    },
    axis() {
      let x = 0;
      let y = 0;
      if (input.down('left')) x -= 1;
      if (input.down('right')) x += 1;
      if (input.down('up')) y -= 1;
      if (input.down('down')) y += 1;
      if (x && y) {
        x *= Math.SQRT1_2;
        y *= Math.SQRT1_2;
      }
      return { x, y };
    },
    // Scripted input for tests and attract-mode; mirrors a physical key being held or tapped.
    sim(a, isDown) {
      if (isDown && !simHeld[a]) queued[a] = true;
      simHeld[a] = !!isDown;
    },
    tap(a) {
      queued[a] = true;
      anyQueued = true;
    },
    // Human-readable name of the primary binding, for on-screen prompts.
    label(a) {
      const pad = { act: 'A', roll: 'B', magic: 'X', next: 'Y', prev: 'LB', pause: 'START', journal: 'SELECT' };
      const touch = { act: 'A', roll: 'B', magic: 'X', next: 'Y', prev: 'Y', pause: 'MENU', journal: 'MENU' };
      const keys = { act: 'Z', magic: 'X', roll: 'C', next: 'E', prev: 'Q', pause: 'ESC', journal: 'I', mute: 'M', full: 'F' };
      return (input.device === 'pad' ? pad : input.device === 'touch' ? touch : keys)[a] || a.toUpperCase();
    },
    // Short phrases for tutorial text, so that hints always match what is in the player's hands.
    hint(what) {
      const d = input.device;
      if (what === 'move') return d === 'pad' ? 'the stick or the D-pad' : d === 'touch' ? 'the pad on the left' : 'the arrow keys or WASD';
      if (what === 'swap') return d === 'pad' ? 'Y or the bumpers' : d === 'touch' ? 'Y' : 'Q and E';
      return '';
    },
  });
})();
