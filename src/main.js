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
      if (G.audio && G.audio.init) G.audio.init();

      // Paint one frame of "loading" before the art is generated, so the page never looks dead.
      const ctx = main.ctx;
      ctx.fillStyle = G.hex('ink');
      ctx.fillRect(0, 0, G.W, G.H);
      G.text(ctx, 'Trimming the wick\u2026', G.W / 2, G.H / 2 - 4, { align: 'center', color: 'au3' });

      setTimeout(() => {
        if (G.art && G.art.build) G.art.build();
        if (G.boot) G.boot();
        main.ready = true;
        main.last = performance.now();
        requestAnimationFrame(main.frame);
      }, 30);
    },

    resize() {
      const s = Math.min(window.innerWidth / G.W, window.innerHeight / G.H);
      main.scale = s >= 1 ? Math.floor(s) : s;
      main.canvas.style.width = Math.round(G.W * main.scale) + 'px';
      main.canvas.style.height = Math.round(G.H * main.scale) + 'px';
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
        if (G.toast) G.toast(muted ? 'Sound off' : 'Sound on');
      }
      if (G.input.pressed('full')) main.toggleFullscreen();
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
      const dt = Math.min(0.1, (now - main.last) / 1000);
      main.last = now;
      if (dt > 0) main.fps = main.fps * 0.95 + (1 / dt) * 0.05;
      main.acc += dt;
      let steps = 0;
      while (main.acc >= G.DT && steps < 4) {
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
