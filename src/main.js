(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});

  G.scenes = G.scenes || {};
  G.scene = null;
  G.sceneName = '';

  G.setScene = function (name, args) {
    const next = G.scenes[name];
    if (!next) throw new Error('Unknown scene: ' + name);
    if (G.scene && G.scene.exit) G.scene.exit();
    G.scene = next;
    G.sceneName = name;
    if (next.enter) next.enter(args || {});
  };

  const main = (G.main = {
    canvas: null,
    ctx: null,
    scale: 1,
    ready: false,
    debug: false,
    fps: 60,

    init() {
      const canvas = (main.canvas = document.getElementById('game'));
      canvas.width = G.W;
      canvas.height = G.H;
      main.ctx = G.ctxOf(canvas);
      main.debug = /[?&]debug\b/.test(location.search);
      main.resize();
      window.addEventListener('resize', main.resize);
      G.input.init();
      if (G.touch) G.touch.init();
      // Looking away should never cost a heart: open the satchel when the window loses focus mid-play.
      const away = () => {
        const free = G.sceneName === 'game' && G.game.mode === 'play' && !G.script.busy && !G.dialog.active && !(G.cine && G.cine.active);
        if (free && main.ready) G.menu.open(0);
      };
      window.addEventListener('blur', away);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) away();
      });
      if (G.audio && G.audio.init) G.audio.init();

      // Paint one frame of "loading" before the art is generated, so the page never looks dead.
      const ctx = main.ctx;
      ctx.fillStyle = G.hex('ink');
      ctx.fillRect(0, 0, G.W, G.H);
      G.text(ctx, 'Trimming the wick\u2026', G.W / 2, G.H / 2 - 4, { align: 'center', color: 'au3' });

      setTimeout(() => {
        if (G.art && G.art.build) G.art.build();
        main.favicon();
        if (G.boot) G.boot();
        main.ready = true;
        main.last = performance.now();
        requestAnimationFrame(main.frame);
      }, 30);
    },

    // Scale by a whole number of *device* pixels: crisp at any zoom level and on high-density screens.
    resize() {
      const dpr = window.devicePixelRatio || 1;
      const fit = Math.min(window.innerWidth / G.W, window.innerHeight / G.H);
      const whole = Math.floor(fit * dpr + 1e-6);
      const fingers = !!(G.touch && G.touch.shown);
      // A phone held upright has no room to spare, so there the picture simply fills the width.
      const fill = fingers && window.innerHeight > window.innerWidth && dpr >= 2;
      main.scale = whole >= 1 && !fill ? whole / dpr : fit;
      const w = G.W * main.scale;
      const h = G.H * main.scale;
      main.canvas.style.width = w.toFixed(3) + 'px';
      main.canvas.style.height = h.toFixed(3) + 'px';
      document.documentElement.style.setProperty('--gh', h.toFixed(1) + 'px');
      // With on-screen controls, any spare height goes below the picture, where the thumbs are.
      document.body.classList.toggle('lift', fingers && window.innerHeight - h > window.innerWidth - w);
      if (G.touch) G.touch.layout();
    },

    // The tab icon is Wick herself, drawn from the same sprite the game uses.
    favicon() {
      try {
        const c = G.makeCanvas(32, 32);
        const x = c.getContext('2d');
        x.imageSmoothingEnabled = false;
        x.fillStyle = G.hex('ink1');
        x.fillRect(0, 0, 32, 32);
        x.drawImage(G.spr.wick[0], 5, 2, 21, 27);
        let link = document.getElementById('icon');
        if (!link) {
          link = document.createElement('link');
          link.rel = 'icon';
          document.head.appendChild(link);
        }
        link.type = 'image/png';
        link.href = c.toDataURL('image/png');
      } catch (e) {
        /* a missing favicon is not worth failing over */
      }
    },

    toggleFullscreen() {
      const el = document.documentElement;
      if (!document.fullscreenElement) {
        if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
      } else if (document.exitFullscreen) document.exitFullscreen();
    },

    step() {
      G.input.update();
      if (G.input.pressed('mute') && G.audio && G.audio.toggleMute) {
        const muted = G.audio.toggleMute();
        if (G.toast) G.toast(muted ? G.t('Sound off') : G.t('Sound on'));
      }
      if (G.input.pressed('full')) main.toggleFullscreen();
      if (G.touch) G.touch.update();
      if (G.scene && G.scene.update) G.scene.update();
      G.frame++;
      G.time += G.DT;
    },

    draw() {
      const ctx = main.ctx;
      if (G.scene && G.scene.draw) G.scene.draw(ctx);
      if (main.debug) G.text(ctx, main.fps.toFixed(0), G.W - 2, 2, { align: 'right', color: 'gr5', outline: 'ink' });
    },

    acc: 0,
    last: 0,
    frame(now) {
      requestAnimationFrame(main.frame);
      let dt = Math.min(0.1, (now - main.last) / 1000);
      main.last = now;
      if (dt > 0) main.fps = main.fps * 0.95 + (1 / dt) * 0.05;
      // Displays seldom tick at exactly 60 Hz. Treating a near miss as a hit keeps one step per frame, with no judder.
      if (Math.abs(dt - G.DT) < 0.0025) dt = G.DT;
      main.acc += dt;
      let steps = 0;
      while (main.acc >= G.DT - 0.0005 && steps < 4) {
        main.step();
        main.acc -= G.DT;
        steps++;
      }
      if (steps === 4) main.acc = 0;
      main.draw();
    },
  });

  if (typeof window !== 'undefined' && window.addEventListener && !globalThis.__LL_HEADLESS__) {
    window.addEventListener('load', () => {
      if (document.getElementById('game')) main.init();
    });
  }
})();
