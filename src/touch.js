(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});

  // On-screen controls for phones and tablets, painted with the game's own pixels and typeface.
  // Nothing is built until a finger is seen, so players with a keyboard never get an overlay.

  const PAD = 64; // logical size of the thumb pad
  const NUB = 22;
  const BTN = 26;
  const REACH = 19; // how far the nub travels from the centre
  const DEAD = 0.26; // dead zone, as a fraction of the pad radius
  const MARGIN = 10; // forgiving border around the buttons that still counts as a press

  // Laid out like the face of a gamepad, so prompts read the same on both.
  const BUTTONS = [
    { a: 'act', label: 'A', x: 1, y: 2, ring: 'au3', text: 'au4' },
    { a: 'roll', label: 'B', x: 2, y: 1, ring: 'st3', text: 'st5' },
    { a: 'magic', label: 'X', x: 0, y: 1, ring: 'bl3', text: 'bl4' },
    { a: 'next', label: 'Y', x: 1, y: 0, ring: 'st3', text: 'st5' },
  ];
  const DIRS = ['right', 'down', 'left', 'up'];
  // Octant (clockwise from east, y down) -> the directions it holds.
  const OCT = [['right'], ['right', 'down'], ['down'], ['down', 'left'], ['left'], ['left', 'up'], ['up'], ['up', 'right']];

  function el(tag, cls, parent) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  }

  // Keep receiving a finger's events after it slides off the control. Losing capture is harmless, so never fatal.
  function capture(target, e) {
    try {
      if (target.setPointerCapture) target.setPointerCapture(e.pointerId);
    } catch (err) {
      /* the pointer is already gone */
    }
  }

  function sized(canvas, cls, parent) {
    canvas.className = cls;
    canvas.style.width = 'calc(' + canvas.width + 'px * var(--k))';
    canvas.style.height = 'calc(' + canvas.height + 'px * var(--k))';
    if (parent) parent.appendChild(canvas);
    return canvas;
  }

  function paintButton(canvas, b, lit) {
    const p = new G.Pix(BTN, BTN);
    const c = (BTN - 1) / 2;
    p.ell(c, c, 12.4, 12.4, 'ink');
    p.ell(c, c, 11.4, 11.4, b.ring);
    p.ell(c, c, 9.6, 9.6, lit ? b.ring : 'ink1');
    if (!lit) p.ell(c, c, 9.6, 9.6, (x, y, nx, ny) => (nx + ny < -0.95 ? 'ink2' : null));
    const ctx = G.ctxOf(canvas);
    ctx.clearRect(0, 0, BTN, BTN);
    ctx.drawImage(p.canvas(), 0, 0);
    G.text(ctx, b.label, BTN / 2 + 1, 6, { align: 'center', big: true, color: lit ? 'ink' : b.text });
  }

  function paintPad(canvas, on) {
    const p = new G.Pix(PAD, PAD);
    const c = (PAD - 1) / 2;
    p.ell(c, c, 31.4, 31.4, 'ink');
    p.ell(c, c, 30.4, 30.4, 'st1');
    // A dithered well: the game stays visible through the pad.
    p.ell(c, c, 28.6, 28.6, (x, y) => ((x + y) & 1 ? 'ink1' : null));
    p.ell(c, c, 10.5, 10.5, 'ink1');
    const arrow = (dx, dy, lit) => {
      const col = lit ? 'au3' : 'st2';
      for (let i = 0; i < 5; i++) {
        for (let j = -i; j <= i; j++) {
          const along = 26 - i;
          p.set(Math.round(c + dx * along + (dx ? 0 : j)), Math.round(c + dy * along + (dy ? 0 : j)), col);
        }
      }
    };
    arrow(1, 0, on.right);
    arrow(0, 1, on.down);
    arrow(-1, 0, on.left);
    arrow(0, -1, on.up);
    const ctx = G.ctxOf(canvas);
    ctx.clearRect(0, 0, PAD, PAD);
    ctx.drawImage(p.canvas(), 0, 0);
  }

  function paintNub(canvas, lit) {
    const p = new G.Pix(NUB, NUB);
    const c = (NUB - 1) / 2;
    p.ell(c, c, 10.4, 10.4, 'ink');
    p.ell(c, c, 9.4, 9.4, lit ? 'au2' : 'st1');
    p.ell(c, c, 7.6, 7.6, lit ? 'au3' : 'st2');
    p.ell(c - 2, c - 2, 3, 3, lit ? 'au4' : 'st3');
    const ctx = G.ctxOf(canvas);
    ctx.clearRect(0, 0, NUB, NUB);
    ctx.drawImage(p.canvas(), 0, 0);
  }

  function paintLabel(str, color, padX) {
    const w = G.font.measure(G.font.tokens(str)) + padX * 2;
    const c = G.makeCanvas(w, 13);
    const ctx = G.ctxOf(c);
    if (padX) {
      ctx.fillStyle = G.hex('ink');
      ctx.fillRect(1, 0, w - 2, 13);
      ctx.fillRect(0, 1, w, 11);
      ctx.fillStyle = G.hex('st1');
      ctx.fillRect(1, 1, w - 2, 11);
      ctx.fillStyle = G.hex('ink1');
      ctx.fillRect(2, 2, w - 4, 9);
    }
    G.text(ctx, str, padX, 3, { color });
    return c;
  }

  const touch = (G.touch = {
    built: false,
    shown: false,
    root: null,
    k: 2,

    init() {
      if (typeof window === 'undefined' || !window.addEventListener || typeof document === 'undefined') return;
      const seen = (e) => {
        if (e.pointerType && e.pointerType !== 'touch') return;
        touch.wake();
        // Outside the controls a tap turns the page: it advances text and picks menu entries, but never swings the blade.
        if (!(touch.root && touch.root.contains(e.target)) && touch.passive()) G.input.tap('act');
      };
      if (window.PointerEvent) window.addEventListener('pointerdown', seen, true);
      else window.addEventListener('touchstart', seen, true);
      for (const name of ['contextmenu', 'gesturestart', 'dblclick']) {
        window.addEventListener(name, (e) => {
          if (touch.shown) e.preventDefault();
        });
      }
      if (window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches) touch.wake();
    },

    // True whenever the hero is not under direct control (title, cutscenes, dialogue, menus).
    passive() {
      if (G.sceneName !== 'game') return true;
      return (G.game && G.game.mode !== 'play') || (G.dialog && G.dialog.active) || (G.script && G.script.busy);
    },

    wake() {
      G.input.device = 'touch';
      if (!touch.built) touch.build();
    },

    build() {
      touch.built = true;
      const root = (touch.root = el('div', '', document.body));
      root.id = 'touch';

      // Thumb pad.
      const zone = el('div', 'zone', root);
      const padCanvas = sized(G.makeCanvas(PAD, PAD), 'padface', zone);
      const nub = sized(G.makeCanvas(NUB, NUB), 'nub', zone);
      const on = {};
      let owner = null;
      const aim = (e) => {
        const r = padCanvas.getBoundingClientRect();
        const rad = r.width / 2;
        let dx = (e.clientX - (r.left + rad)) / rad;
        let dy = (e.clientY - (r.top + rad)) / rad;
        const d = Math.hypot(dx, dy);
        const want = {};
        if (d > DEAD) for (const dir of OCT[Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) & 7]) want[dir] = true;
        const lim = (REACH * 2) / PAD;
        if (d > lim) {
          dx *= lim / d;
          dy *= lim / d;
        }
        steer(want, dx * rad, dy * rad);
      };
      const steer = (want, nx, ny) => {
        let changed = false;
        for (const dir of DIRS) {
          if (!!want[dir] !== !!on[dir]) {
            on[dir] = !!want[dir];
            G.input.sim(dir, on[dir]);
            changed = true;
          }
        }
        if (changed) paintPad(padCanvas, on);
        nub.style.transform = 'translate(' + nx.toFixed(1) + 'px,' + ny.toFixed(1) + 'px)';
      };
      const lift = (e) => {
        if (e.pointerId !== owner) return;
        owner = null;
        steer({}, 0, 0);
        paintNub(nub, false);
      };
      zone.addEventListener('pointerdown', (e) => {
        if (owner !== null) return;
        owner = e.pointerId;
        capture(zone, e);
        paintNub(nub, true);
        aim(e);
        e.preventDefault();
      });
      zone.addEventListener('pointermove', (e) => {
        if (e.pointerId === owner) aim(e);
      });
      zone.addEventListener('pointerup', lift);
      zone.addEventListener('pointercancel', lift);
      paintPad(padCanvas, on);
      paintNub(nub, false);

      // Face buttons. The whole cluster is one target and each finger presses whichever button is nearest,
      // so a thumb can slide from blade to roll without lifting.
      const cluster = el('div', 'cluster', root);
      const faces = BUTTONS.map((b) => {
        const c = sized(G.makeCanvas(BTN, BTN), 'btn', cluster);
        c.style.left = 'calc(' + (MARGIN + b.x * (BTN - 3)) + 'px * var(--k))';
        c.style.top = 'calc(' + (MARGIN + b.y * (BTN - 3)) + 'px * var(--k))';
        paintButton(c, b, false);
        return c;
      });
      const fingers = {};
      const downNow = {};
      const nearest = (e) => {
        let best = -1;
        let bd = Infinity;
        faces.forEach((c, i) => {
          const r = c.getBoundingClientRect();
          const d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
          if (d < bd) {
            bd = d;
            best = i;
          }
        });
        return best;
      };
      const refresh = () => {
        BUTTONS.forEach((b, i) => {
          let held = false;
          for (const id of Object.keys(fingers)) if (fingers[id] === i) held = true;
          if (held !== !!downNow[b.a]) {
            downNow[b.a] = held;
            G.input.sim(b.a, held);
            paintButton(faces[i], b, held);
          }
        });
      };
      const press = (e) => {
        fingers[e.pointerId] = nearest(e);
        refresh();
      };
      const release = (e) => {
        delete fingers[e.pointerId];
        refresh();
      };
      cluster.addEventListener('pointerdown', (e) => {
        capture(cluster, e);
        press(e);
        e.preventDefault();
      });
      cluster.addEventListener('pointermove', (e) => {
        if (fingers[e.pointerId] !== undefined) press(e);
      });
      cluster.addEventListener('pointerup', release);
      cluster.addEventListener('pointercancel', release);

      // Menu.
      const menu = sized(paintLabel('MENU', 'st4', 5), 'menu', root);
      menu.addEventListener('pointerdown', (e) => {
        G.input.tap('pause');
        e.preventDefault();
      });

      sized(paintLabel('Turn sideways for a larger view', 'st2', 0), 'turn', root);

      touch.release = () => {
        owner = null;
        steer({}, 0, 0);
        for (const id of Object.keys(fingers)) delete fingers[id];
        refresh();
      };
      window.addEventListener('blur', touch.release);
      touch.layout();
    },

    // Whole-number scaling keeps the overlay as crisp as the game.
    layout() {
      if (!touch.root) return;
      touch.k = Math.min(window.innerWidth, window.innerHeight) >= 640 ? 3 : 2;
      touch.root.style.setProperty('--k', touch.k);
    },

    // The overlay steps aside whenever a keyboard or gamepad takes over, and returns at a touch.
    update() {
      if (!touch.built) return;
      const show = G.input.device === 'touch';
      if (show === touch.shown) return;
      touch.shown = show;
      touch.root.classList.toggle('on', show);
      if (!show && touch.release) touch.release();
      G.main.resize();
    },
  });
})();
