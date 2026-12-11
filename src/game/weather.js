(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const U = G.U;

  let fog = null;
  let vignette = null;

  function pnoise(x, y, px, py, seed) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = U.smooth(x - xi);
    const fy = U.smooth(y - yi);
    const h = (i, j) => U.hash2(((i % px) + px) % px, ((j % py) + py) % py, seed);
    const a = h(xi, yi);
    const b = h(xi + 1, yi);
    const c = h(xi, yi + 1);
    const d = h(xi + 1, yi + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }

  function buildFog() {
    const w = 256;
    const h = 128;
    fog = G.makeCanvas(w, h);
    const ctx = fog.getContext('2d');
    const img = ctx.createImageData(w, h);
    const col = G.rgb('bl5');
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const v = 0.6 * pnoise(x / 32, y / 16, 8, 8, 5) + 0.4 * pnoise(x / 16, y / 8, 16, 16, 6);
        const d = (v - 0.58) * 2.6;
        if (d > U.bayer(x, y)) {
          const i = (y * w + x) * 4;
          img.data[i] = col[0];
          img.data[i + 1] = col[1];
          img.data[i + 2] = col[2];
          img.data[i + 3] = 255;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  function buildVignette() {
    vignette = G.makeCanvas(G.W, G.H);
    const ctx = vignette.getContext('2d');
    const img = ctx.createImageData(G.W, G.H);
    const col = G.rgb('ink0');
    for (let y = 0; y < G.H; y++) {
      for (let x = 0; x < G.W; x++) {
        const nx = (x - G.W / 2) / (G.W / 2);
        const ny = (y - G.H / 2) / (G.H / 2);
        const d = Math.sqrt(nx * nx * 0.85 + ny * ny * 0.95);
        const v = (d - 0.78) * 2.4;
        if (v > U.bayer(x, y)) {
          const i = (y * G.W + x) * 4;
          img.data[i] = col[0];
          img.data[i + 1] = col[1];
          img.data[i + 2] = col[2];
          img.data[i + 3] = 150;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  const PAD = 24;
  const SPAN_X = G.W + PAD * 2;
  const SPAN_Y = G.H + PAD * 2;
  const wrap = (v, span) => ((v % span) + span) % span;

  const weather = (G.weather = {
    kind: null,
    list: [],
    shafts: false,
    bolt: 6,
    fogX: 0,
    lastCx: 0,
    lastCy: 0,

    set(kind, theme) {
      if (typeof kind === 'function') kind = kind();
      weather.kind = kind || null;
      weather.shafts = !!(theme && theme.shafts);
      weather.list = [];
      weather.bolt = 4 + Math.random() * 6;
      weather.gustT = 3 + Math.random() * 5;
      weather.gustAge = 9;
      weather.gust = 0;
      const n = { leaves: 12, fireflies: 18, motes: 24, mist: 10, storm: 70, gloam: 30 }[kind] || 0;
      for (let i = 0; i < n; i++) {
        weather.list.push({ x: Math.random() * SPAN_X, y: Math.random() * SPAN_Y, vx: 0, vy: 0, ph: Math.random() * 100, k: i });
      }
      weather.lastCx = G.world.cam.x;
      weather.lastCy = G.world.cam.y;
    },

    update() {
      const dt = G.DT;
      const k = weather.kind;
      const cx = G.world.cam.x;
      const cy = G.world.cam.y;
      const dx = cx - weather.lastCx;
      const dy = cy - weather.lastCy;
      weather.lastCx = cx;
      weather.lastCy = cy;
      weather.fogX += dt * 5;
      for (const p of weather.list) {
        p.ph += dt;
        if (k === 'leaves') {
          p.vx = 16 + Math.sin(p.ph * 1.3 + p.k) * 10;
          p.vy = 9 + Math.cos(p.ph * 2.1 + p.k) * 6;
        } else if (k === 'fireflies') {
          p.vx += (Math.random() - 0.5) * 40 * dt;
          p.vy += (Math.random() - 0.5) * 40 * dt;
          p.vx *= 0.98;
          p.vy *= 0.98;
        } else if (k === 'motes' || k === 'mist') {
          p.vx = Math.sin(p.ph * 0.5 + p.k) * 4;
          p.vy = -2 - (p.k % 3);
        } else if (k === 'storm') {
          p.vx = -70 - weather.gust * 120;
          p.vy = 250 + (p.k % 5) * 14;
        } else if (k === 'gloam') {
          p.vx = Math.sin(p.ph * 0.8 + p.k) * 5;
          p.vy = -7 - (p.k % 4) * 2;
        }
        p.x = wrap(p.x + p.vx * dt - dx, SPAN_X);
        p.y = wrap(p.y + p.vy * dt - dy, SPAN_Y);
      }
      if (k === 'storm' && G.game.mode !== 'pause') {
        // Now and then the wind leans on the rain.
        weather.gustT -= dt;
        if (weather.gustT <= 0) {
          weather.gustT = 6 + Math.random() * 9;
          weather.gustAge = 0;
          if (G.audio && G.audio.sfx) G.audio.sfx('wind_gust', { vol: 0.7 });
        }
        weather.gustAge += dt;
        weather.gust = weather.gustAge < 1.8 ? Math.sin((weather.gustAge / 1.8) * Math.PI) : 0;
        weather.bolt -= dt;
        if (weather.bolt <= 0) {
          weather.bolt = 5 + Math.random() * 9;
          G.world.flash = 0.55;
          G.world.flashCol = 'bl5';
          if (G.audio && G.audio.sfx) G.audio.sfx('thunder', { vol: 0.8 });
        }
      }
    },

    draw(ctx, phase) {
      const k = weather.kind;
      if (phase === 'pre') {
        if (k === 'leaves') {
          for (const p of weather.list) {
            ctx.fillStyle = G.hex(['au2', 're3', 'gr4', 'au3'][p.k % 4]);
            const fl = Math.sin(p.ph * 6 + p.k) > 0;
            ctx.fillRect(Math.round(p.x - PAD), Math.round(p.y - PAD), fl ? 2 : 1, fl ? 1 : 2);
          }
        } else if (k === 'storm') {
          ctx.fillStyle = G.hex('bl3');
          for (const p of weather.list) {
            const x = Math.round(p.x - PAD);
            const y = Math.round(p.y - PAD);
            ctx.fillRect(x, y, 1, 3);
            ctx.fillRect(x - (weather.gust > 0.4 ? 2 : 1), y + 3, 1, 2);
          }
        }
        return;
      }
      // after lighting
      if (weather.shafts) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = G.rgba('bl4', 0.055);
        for (let i = 0; i < 4; i++) {
          const x0 = wrap(i * 104 + Math.sin(G.time * 0.13 + i * 2) * 18 - weather.lastCx * 0.35, G.W + 160) - 80;
          const w = 22 + (i % 2) * 16;
          ctx.beginPath();
          ctx.moveTo(x0 + 60, 0);
          ctx.lineTo(x0 + 60 + w, 0);
          ctx.lineTo(x0 + w - 10, G.H);
          ctx.lineTo(x0 - 30, G.H);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      if (k === 'fireflies') {
        for (const p of weather.list) {
          const b = Math.sin(p.ph * 2.2 + p.k * 1.7);
          if (b < -0.3) continue;
          ctx.fillStyle = G.hex(b > 0.5 ? 'au4' : 'gr5');
          ctx.fillRect(Math.round(p.x - PAD), Math.round(p.y - PAD), 1, 1);
        }
      } else if (k === 'motes') {
        ctx.fillStyle = G.rgba('sa5', 0.5);
        for (const p of weather.list) if (Math.sin(p.ph + p.k) > -0.2) ctx.fillRect(Math.round(p.x - PAD), Math.round(p.y - PAD), 1, 1);
      } else if (k === 'gloam') {
        for (const p of weather.list) {
          ctx.fillStyle = G.hex(p.k % 3 ? 'vi3' : 'vi4');
          if (Math.sin(p.ph * 1.5 + p.k) > -0.4) ctx.fillRect(Math.round(p.x - PAD), Math.round(p.y - PAD), 1, 1);
        }
      } else if (k === 'mist') {
        if (!fog) buildFog();
        for (let layer = 0; layer < 2; layer++) {
          ctx.globalAlpha = layer ? 0.14 : 0.22;
          const ox = -wrap(weather.fogX * (layer ? 1.7 : 1) + weather.lastCx * (layer ? 0.9 : 0.6), 256);
          const oy = -wrap(weather.lastCy * (layer ? 0.9 : 0.6) + layer * 50, 128);
          for (let y = oy; y < G.H; y += 128) for (let x = ox; x < G.W; x += 256) ctx.drawImage(fog, x, y);
        }
        ctx.globalAlpha = 1;
      }
      if (!vignette) buildVignette();
      ctx.drawImage(vignette, 0, 0);
    },

    light(L) {
      if (weather.kind !== 'fireflies') return;
      for (const p of weather.list) {
        const b = Math.sin(p.ph * 2.2 + p.k * 1.7);
        if (b > 0) L.add(p.x - PAD, p.y - PAD, 16, 'green', b * 0.5);
      }
    },
  });
})();
