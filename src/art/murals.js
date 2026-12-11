(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const U = G.U;
  const Pix = G.Pix;
  const W = 320;
  const H = 180;

  // ---------------------------------------------------------------- shared brushes
  function sky(p, colors, h) {
    return G.ditherGradient(p, 0, 0, W, h || H, colors);
  }

  function stars(p, n, seed, maxY, cols) {
    const r = U.rng(seed);
    for (let i = 0; i < n; i++) {
      const x = r.int(0, W - 1);
      const y = r.int(0, maxY);
      p.set(x, y, r.pick(cols || ['wh0', 'bl4', 'bl4', 'st4', 'au4']));
      if (r.chance(0.07)) p.set(x + 1, y, 'bl4').set(x - 1, y, 'bl4').set(x, y - 1, 'bl4').set(x, y + 1, 'bl4');
    }
  }

  // Silhouette ridge: fills everything below a noise profile.
  function ridge(p, baseY, amp, seed, col, freq, hi) {
    for (let x = 0; x < W; x++) {
      const y = Math.round(baseY - U.fbm(x / (freq || 70), seed * 3.1, seed, 3) * amp);
      for (let yy = y; yy < H; yy++) p.set(x, yy, yy === y && hi ? hi : col);
    }
  }

  function glowDisc(p, cx, cy, r, cols) {
    for (let y = Math.floor(cy - r * 3); y <= cy + r * 3; y++) {
      for (let x = Math.floor(cx - r * 3); x <= cx + r * 3; x++) {
        const d = Math.hypot(x - cx, y - cy) / r;
        if (d <= 1) p.set(x, y, cols[0]);
        else if (d < 3 && (3 - d) / 2.4 > U.bayer(x, y) + 0.25) p.set(x, y, cols[1]);
      }
    }
  }

  // Aurel skyline: domes, spires and little windows.
  function skyline(p, baseY, seed, col, lit, dark) {
    const r = U.rng(seed);
    let x = -4;
    while (x < W) {
      const w = r.int(9, 20);
      const h = r.int(14, 46);
      p.rect(x, baseY - h, w, h + 40, col);
      const kind = r.int(0, 2);
      if (kind === 0) p.ell(x + w / 2, baseY - h, w / 2, w / 2.4, col);
      else if (kind === 1) for (let i = 0; i < w / 2; i++) p.rect(x + i, baseY - h - i * 2, w - i * 2, 2, col);
      else p.rect(x + w / 2 - 1, baseY - h - 8, 2, 8, col);
      for (let wy = baseY - h + 5; wy < baseY - 2; wy += 6) {
        for (let wx = x + 3; wx < x + w - 2; wx += 4) {
          if (r.chance(0.55)) p.rect(wx, wy, 1, 2, lit ? (r.chance(0.2) ? 'wh0' : 'au4') : dark || 'ink0');
        }
      }
      x += w + r.int(-2, 5);
    }
  }

  // Robed figure in the flat style of an Aurel mural. o: lamp ('lit'|'dark'|null), crown, small, cols
  function figure(p, x, y, h, o) {
    o = o || {};
    const c = o.cols || ['au1', 'au2', 'au3'];
    const hw = Math.max(3, Math.round(h * 0.26));
    const head = Math.max(2, Math.round(h * 0.14));
    for (let i = 0; i < h - head * 2; i++) {
      const w = Math.round(2 + (hw - 2) * (i / (h - head * 2)));
      p.rect(x - w, y - h + head * 2 + i, w * 2 + 1, 1, i % 5 === 4 ? c[0] : c[1]);
      p.set(x - w, y - h + head * 2 + i, c[2]);
    }
    p.ell(x, y - h + head, head, head, c[2]);
    if (o.crown) {
      p.rect(x - head, y - h - 1, head * 2 + 1, 2, 'au3');
      for (let i = -head; i <= head; i += 2) p.set(x + i, y - h - 2, 'au4');
    }
    if (o.lamp) {
      const lx = x + (o.side || 1) * (hw + 4);
      const ly = y - h + head * 2 + 2;
      p.line(x + (o.side || 1) * 2, ly + 3, lx, ly + 2, c[1]);
      p.rect(lx - 2, ly - 1, 5, 6, o.lamp === 'lit' ? 'au4' : 'st1').rect(lx - 1, ly - 3, 3, 2, 'au1');
      if (o.lamp === 'lit') {
        p.set(lx, ly + 1, 'wh0');
        glowDisc(p, lx, ly + 1, 2, ['au4', 'au2']);
        p.rect(lx - 2, ly - 1, 5, 6, 'au4').set(lx, ly + 1, 'wh0').set(lx, ly + 2, 'wh0');
      }
    }
    return p;
  }

  function border(p) {
    p.frame(0, 0, W, H, 'ink0').frame(3, 3, W - 6, H - 6, 'au1').frame(5, 5, W - 10, H - 10, 'ink2');
    for (const [x, y] of [[3, 3], [W - 8, 3], [3, H - 8], [W - 8, H - 8]]) {
      p.rect(x, y, 5, 5, 'ink0');
      p.set(x + 2, y, 'au3').set(x + 1, y + 1, 'au3').set(x + 3, y + 1, 'au3').set(x, y + 2, 'au3').set(x + 4, y + 2, 'au3').set(x + 1, y + 3, 'au3').set(x + 3, y + 3, 'au3').set(x + 2, y + 4, 'au3').set(x + 2, y + 2, 'au4');
    }
    for (let x = 16; x < W - 16; x += 8) p.set(x, 3, 'au3').set(x, H - 4, 'au3');
    return p;
  }

  function bigLamp(p, x, y, w, h, state) {
    const body = state === 'lit' ? 'au4' : state === 'gloam' ? 'vi3' : 'ink2';
    p.rect(x - w / 2, y - h, w, h, body);
    if (state === 'lit') {
      p.ell(x, y - h / 2, w / 3, h / 3, 'wh0');
    } else if (state === 'gloam') p.ell(x, y - h / 2, w / 4, h / 4, 'vi5');
    for (let i = 0; i <= 4; i++) p.rect(x - w / 2 + Math.round((i * (w - 1)) / 4), y - h, 1, h, 'au1');
    p.rect(x - w / 2, y - h, w, 1, 'au2').rect(x - w / 2, y - 1, w, 1, 'au2').rect(x - w / 2, y - h / 2, w, 1, 'au1');
    for (let i = 0; i < w / 2 + 2; i += 2) p.rect(x - w / 2 - 2 + i, y - h - 2 - i, w + 4 - i * 2, 2, i % 4 ? 'au1' : 'au2');
    p.rect(x - 3, y, 6, 6, 'st1').rect(x - w / 2, y + 6, w, 3, 'st2').rect(x - w / 2, y + 6, w, 1, 'au1');
  }

  function rain(p, n, seed, col) {
    const r = U.rng(seed);
    for (let i = 0; i < n; i++) {
      const x = r.int(8, W - 8);
      const y = r.int(8, H - 12);
      p.set(x, y, col).set(x - 1, y + 1, col).set(x - 1, y + 2, col);
    }
  }

  // ---------------------------------------------------------------- the title vista (also the ending's dawn)
  function vista(dawn) {
    const p = new Pix(W, H);
    if (dawn) sky(p, ['bl2', 'bl3', 'bl4', 'bl5', 'ro2', 'sk3', 'au4', 'au4'], 132);
    else sky(p, ['ink0', 'ink1', 'ink1', 'bl0', 'vi1', 'vi2', 'ro0', 'ro1', 're4'], 132);
    if (!dawn) {
      stars(p, 110, 4, 78);
      for (let y = 18; y < 42; y++) {
        for (let x = 248; x < 276; x++) {
          if (Math.hypot(x - 262, y - 30) <= 9 && Math.hypot(x - 257, y - 27) > 8.6) p.set(x + 26, y + 62, Math.hypot(x - 262, y - 30) > 7.6 ? 'wh0' : 'sa5');
        }
      }
    } else {
      glowDisc(p, 196, 121, 13, ['wh0', 'au4']);
      for (let i = 0; i < 9; i++) {
        const a = Math.PI + (i / 8) * Math.PI;
        for (let k = 22; k < 60; k += 2) if ((k + i) % 4 < 2) p.set(196 + Math.cos(a) * k, 121 + Math.sin(a) * k, 'au4');
      }
    }
    // far range with the citadel of Solenne on its shoulder
    ridge(p, 122, 44, 3, dawn ? 'bl2' : 'vi1', 90, dawn ? 'bl4' : 'vi2');
    const cx = 84;
    const cy = 86;
    const cc = dawn ? 'bl1' : 'vi0';
    p.rect(cx - 14, cy, 28, 30, cc).rect(cx - 4, cy - 22, 8, 22, cc).rect(cx - 12, cy - 9, 5, 9, cc).rect(cx + 8, cy - 12, 5, 12, cc);
    for (let i = 0; i < 5; i++) p.rect(cx - 4 + i, cy - 22 - i * 2, 8 - i * 2, 2, cc);
    p.rect(cx - 13, cy - 11, 7, 2, cc).rect(cx + 7, cy - 14, 7, 2, cc);
    p.rect(cx - 1, cy - 17, 2, 3, dawn ? 'wh0' : 'vi4');
    if (!dawn) glowDisc(p, cx, cy - 16, 1, ['vi5', 'vi2']);
    ridge(p, 134, 26, 9, dawn ? 'wa2' : 'ink2', 60, dawn ? 'wa3' : 'vi0');
    // aqueduct striding across the valley
    const ac = dawn ? 'wa1' : 'ink1';
    for (let x = 150; x < W; x++) {
      const sx = (x - 150) % 34;
      for (let y = 112; y < 150; y++) {
        const arch = sx > 6 && Math.hypot(sx - 20, (y - 132) * 0.9) < 13;
        if (y < 117 || sx <= 6 || (!arch && y < 132) || (y >= 132 && sx <= 6)) p.set(x, y, y === 112 ? (dawn ? 'wa3' : 'vi0') : ac);
      }
    }
    ridge(p, 152, 16, 14, dawn ? 'gr1' : 'ink1', 44, dawn ? 'gr2' : 'ink2');
    // the valley's lamps
    const r = U.rng(21);
    for (let i = 0; i < (dawn ? 26 : 9); i++) {
      const x = r.int(130, 312);
      const y = r.int(138, 160);
      p.set(x, y, 'au4').set(x, y + 1, 'au2');
      if (dawn || i < 5) p.set(x - 1, y, 'au2').set(x + 1, y, 'au2');
    }
    // near cliff
    for (let x = 0; x < W; x++) {
      const top = Math.round(150 - 26 * Math.max(0, 1 - x / 190) - U.fbm(x / 30, 2, 5, 2) * 8);
      for (let y = top; y < H; y++) p.set(x, y, y === top ? (dawn ? 'gr3' : 'gr0') : y < top + 3 && U.bayer(x, y) > 0.5 ? (dawn ? 'gr2' : 'ink2') : dawn ? 'gr1' : 'ink0');
      if (x % 3 === 0 && U.hash2(x, 1, 2) > 0.4) p.set(x, top - 1, dawn ? 'gr4' : 'gr0').set(x + (x % 2), top - 2, dawn ? 'gr3' : 'gr0');
    }
    return p;
  }

  // The lamplighter on the cliff, drawn separately so the title can animate scarf and flame.
  function watcher(frame, dawn) {
    const p = new Pix(40, 46);
    const k = dawn ? 'ink1' : 'ink0';
    // waylamp
    p.rect(30, 12, 2, 30, k).rect(27, 40, 8, 3, k).rect(27, 4, 8, 9, k).rect(28, 2, 6, 2, k).rect(30, 0, 2, 2, k);
    p.rect(28, 5, 6, 7, 'au4').rect(30, 7, 2, 3, 'wh0');
    // figure
    p.ell(13, 17, 5, 5, k).rect(9, 21, 9, 13, k).rect(8, 24, 11, 8, k).rect(10, 34, 3, 8, k).rect(14, 34, 3, 8, k).rect(9, 41, 4, 2, k).rect(14, 41, 4, 2, k);
    p.set(14, 11, k).set(15, 10, k).set(15, 11, k);
    // scarf
    const sc = dawn ? 'au3' : 'au2';
    p.rect(9, 21, 9, 2, sc);
    for (let i = 0; i < 9; i++) p.set(8 - i, 22 + Math.round(Math.sin(i * 0.8 + frame * 1.6) * 1.5) + (i > 5 ? 1 : 0), sc).set(8 - i, 23 + Math.round(Math.sin(i * 0.8 + frame * 1.6) * 1.5) + (i > 5 ? 1 : 0), i < 6 ? sc : 0);
    // lantern in hand, with Wick
    p.rect(19, 25, 3, 1, k).rect(21, 26, 1, 3, k).rect(19, 29, 5, 6, 'au1').rect(20, 30, 3, 4, 'au4').set(21, 31 + (frame % 2), 'wh0');
    return p;
  }

  // ---------------------------------------------------------------- mural panels
  const MURALS = {
    intro1(p) {
      sky(p, ['ink0', 'ink1', 'bl0', 'bl0', 'vi1']);
      stars(p, 70, 2, 70);
      skyline(p, 132, 5, 'ink2', true);
      skyline(p, 150, 9, 'ink1', true);
      p.rect(0, 150, W, 30, 'ink0');
      for (let i = 0; i < 9; i++) figure(p, 28 + i * 33, 170, 20 + (i % 3) * 3, { lamp: 'lit', side: i % 2 ? 1 : -1 });
    },
    intro2(p) {
      sky(p, ['ink1', 'bl0', 'bl1', 'vi1', 'ink1']);
      const icons = ['kindle', 'rime', 'gale'];
      figure(p, 160, 156, 58, { cols: ['au1', 'au2', 'au4'] });
      glowDisc(p, 160, 70, 6, ['wh0', 'au3']);
      for (let i = 0; i < 3; i++) {
        const a = Math.PI * (1.15 + i * 0.35);
        const x = 160 + Math.cos(a) * 92;
        const y = 96 + Math.sin(a) * 62;
        for (let k = 12; k < 86; k += 3) p.set(160 + Math.cos(a) * k, 78 + Math.sin(a) * k * 0.7, k % 6 ? 'au2' : 'au4');
        glowDisc(p, x, y, 9, ['ink2', ['re1', 'bl1', 'wa1'][i]]);
        p.icons = p.icons || [];
        p.icons.push([icons[i], Math.round(x - 7), Math.round(y - 7)]);
      }
      p.rect(0, 156, W, 24, 'ink0');
      for (let x = 20; x < W; x += 26) p.rect(x, 150 + (x % 3), 3, 7, 'ink0');
    },
    intro3(p) {
      sky(p, ['ink0', 'ink0', 'ink1', 'ink1', 'ink2']);
      skyline(p, 132, 5, 'ink1', false, 'ink0');
      skyline(p, 150, 9, 'ink0', false, 'ink1');
      p.rect(0, 150, W, 30, 'ink0');
      for (let i = 0; i < 9; i++) {
        const x = 28 + i * 33;
        p.rect(x - 2, 164, 5, 6, 'st0').rect(x - 1, 162, 3, 2, 'ink2');
      }
      for (let i = 0; i < 40; i++) p.set(20 + ((i * 53) % 280), 20 + ((i * 31) % 100), 'vi1');
    },
    intro4(p) {
      sky(p, ['ink1', 'bl0', 'vi1', 'vi2', 'ro0', 'ro1']);
      stars(p, 40, 8, 50);
      ridge(p, 128, 30, 4, 'vi0', 80);
      ridge(p, 146, 14, 6, 'ink1', 40);
      for (let i = 0; i < 6; i++) {
        const x = 26 + i * 54;
        const y = 150 + Math.round(Math.sin(i * 1.3) * 3);
        const lit = i < 3;
        p.rect(x, y - 24, 2, 24, 'ink0').rect(x - 2, y - 30, 6, 7, lit ? 'au4' : 'st0').rect(x - 3, y - 32, 8, 2, 'ink0');
        if (lit) glowDisc(p, x + 1, y - 27, 2, ['wh0', 'au2']);
      }
      p.rect(0, 152, W, 28, 'ink0');
      figure(p, 150, 166, 26, { lamp: 'lit', cols: ['wa1', 'wa2', 'wa3'] });
    },
    mem1(p) {
      sky(p, ['br0', 'br1', 'br1', 'br0']);
      p.rect(96, 26, 128, 96, 'bl0').frame(96, 26, 128, 96, 'br3').rect(159, 26, 2, 96, 'br3').rect(96, 72, 128, 2, 'br3');
      rain(p, 150, 3, 'bl2');
      p.rect(86, 122, 148, 5, 'br3').rect(86, 122, 148, 1, 'br4');
      p.rect(150, 104, 13, 16, 'au4').rect(153, 108, 7, 8, 'wh0').rect(152, 100, 9, 4, 'au1').frame(150, 104, 13, 16, 'au1');
      glowDisc(p, 156, 112, 5, ['wh0', 'au2']);
      p.rect(150, 104, 13, 16, 'au4').rect(153, 108, 7, 8, 'wh0').frame(150, 104, 13, 16, 'au1');
      figure(p, 64, 172, 74, { cols: ['br2', 'sa2', 'sa4'] });
      p.rect(222, 140, 80, 26, 'sa4').rect(222, 150, 80, 16, 'bl2').rect(222, 150, 80, 2, 'bl3').rect(226, 142, 18, 8, 'wh0');
      p.ell(236, 141, 5, 5, 'sk3').rect(231, 137, 11, 3, 'au3');
      p.rect(0, 172, W, 8, 'br0');
    },
    mem2(p) {
      sky(p, ['ink1', 'bl0', 'bl1', 'wa1', 'wa0']);
      stars(p, 30, 11, 40);
      p.rect(0, 108, W, 72, 'wa0');
      for (let y = 112; y < 176; y += 5) for (let x = (y * 7) % 23; x < W; x += 23) p.rect(x, y, 7, 1, y % 2 ? 'wa1' : 'wa2');
      p.rect(0, 100, 150, 12, 'ink1').rect(0, 100, 150, 1, 'ink2');
      for (let i = 0; i < 6; i++) figure(p, 18 + i * 22, 106, 26 + (i % 2) * 3, { cols: ['bl1', 'bl2', 'bl4'] });
      p.rect(172, 118, 44, 6, 'br2').rect(172, 118, 44, 1, 'br4').rect(180, 112, 26, 6, 'wh0').rect(180, 115, 26, 3, 'bl3');
      for (const x of [174, 212]) {
        p.rect(x, 110, 2, 8, 'au1');
        glowDisc(p, x + 1, 108, 1, ['wh0', 'au3']);
      }
      for (let i = 0; i < 5; i++) p.set(194 + i * 9, 132 + i * 4, 'au3').set(196 + i * 9, 134 + i * 4, 'au2');
      figure(p, 282, 106, 34, { crown: true, lamp: 'dark', side: -1, cols: ['vi0', 'vi1', 'st3'] });
      p.rect(250, 100, 70, 12, 'ink1').rect(250, 100, 70, 1, 'ink2');
    },
    mem3(p) {
      sky(p, ['ink0', 'ink1', 'vi0', 'vi1', 'ro0']);
      skyline(p, 150, 13, 'ink1', true);
      p.rect(0, 150, W, 30, 'ink0');
      p.rect(140, 70, 40, 84, 'ink2').rect(140, 70, 2, 84, 'st0');
      bigLamp(p, 160, 64, 34, 40, 'lit');
      glowDisc(p, 160, 44, 10, ['wh0', 'au3']);
      bigLamp(p, 160, 64, 34, 40, 'lit');
      for (let i = 0; i < 8; i++) {
        const x = 20 + i * 40 + (i > 3 ? 4 : 0);
        if (Math.abs(x - 160) < 26) continue;
        figure(p, x, 172, 22, { cols: ['st0', 'st1', 'st3'] });
        for (let k = 0; k < 1; k += 0.035) {
          const lx = U.lerp(x, 160, k);
          const ly = U.lerp(148, 46, k) - Math.sin(k * Math.PI) * 26;
          if (Math.floor(k * 28) % 2) p.set(lx, ly, k > 0.6 ? 'wh0' : 'au3');
        }
      }
      figure(p, 196, 154, 30, { crown: true, cols: ['vi0', 'vi2', 'sa4'] });
      p.line(190, 132, 178, 112, 'au3');
    },
    end1(p) {
      sky(p, ['ink0', 'ink1', 'bl0', 'bl1', 'vi2', 'ro1']);
      stars(p, 190, 17, 120, ['wh0', 'au4', 'au4', 'bl5', 'au3']);
      skyline(p, 156, 13, 'ink1', false, 'ink2');
      p.rect(0, 156, W, 24, 'ink0');
      p.rect(140, 76, 40, 84, 'ink2');
      bigLamp(p, 160, 70, 34, 40, 'dark');
      p.line(166, 30, 160, 44, 'ink0').line(160, 44, 168, 56, 'ink0').line(168, 56, 162, 69, 'ink0');
      for (let i = 0; i < 26; i++) {
        const a = -Math.PI / 2 + (i / 25 - 0.5) * 2.4;
        for (let k = 26; k < 150; k += 5) if ((k + i * 3) % 15 < 5) p.set(160 + Math.cos(a) * k, 46 + Math.sin(a) * k * 0.8, k < 70 ? 'wh0' : 'au4');
      }
      figure(p, 128, 172, 24, { crown: true, cols: ['st1', 'st2', 'sa4'] });
      figure(p, 144, 172, 12, { cols: ['au2', 'au3', 'au4'] });
      glowDisc(p, 144, 160, 3, ['wh0', 'au3']);
      figure(p, 144, 172, 12, { cols: ['au2', 'au3', 'au4'] });
    },
  };

  function mural(name) {
    const p = new Pix(W, H);
    MURALS[name](p);
    border(p);
    const c = p.canvas();
    if (p.icons) {
      const ctx = c.getContext('2d');
      for (const [k, x, y] of p.icons) ctx.drawImage(G.spr.ui.glyph[k], x, y);
    }
    return c;
  }

  G.art.add(function buildMurals() {
    const m = (G.spr.mural = {});
    // Built lazily: these are large and only a few are needed in any one sitting.
    const lazy = (key, make) => Object.defineProperty(m, key, { enumerable: true, configurable: true, get() { const v = make(); Object.defineProperty(m, key, { value: v, enumerable: true }); return v; } });
    for (const name of Object.keys(MURALS)) lazy(name, () => mural(name));
    lazy('title', () => vista(false).canvas());
    lazy('dawn', () => vista(true).canvas());
    lazy('watcher', () => [0, 1, 2, 3].map((f) => watcher(f, false).canvas()));
    lazy('watcherDawn', () => [0, 1, 2, 3].map((f) => watcher(f, true).canvas()));

    // The logotype: Wickhand, rounded twice, in three bands of lampgold.
    lazy('logo', () => {
      const word = 'LAMPLIGHTER';
      const w = G.font.measure(word) * 4 + 8;
      const c = G.makeCanvas(w, 46);
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      const base = G.makeCanvas(G.font.measure(word) + 2, 9);
      G.text(base.getContext('2d'), word, 1, 0, { color: 'wh0' });
      const src = base.getContext('2d').getImageData(0, 0, base.width, base.height);
      let pix = new Pix(base.width, base.height);
      pix.d.set(new Uint32Array(src.data.buffer));
      pix = pix.epx().epx();
      const out = new Pix(pix.w + 4, pix.h + 6);
      for (let y = 0; y < pix.h; y++) {
        for (let x = 0; x < pix.w; x++) {
          if (!pix.d[y * pix.w + x]) continue;
          const band = y < 8 ? 'au4' : y < 11 ? 'wh0' : y < 19 ? 'au3' : 'au2';
          out.set(x + 2, y + 1, band);
        }
      }
      const outlined = out.outline('br0', true);
      // drop shadow
      const fin = new Pix(outlined.w, outlined.h + 2);
      for (let y = 0; y < outlined.h; y++) for (let x = 0; x < outlined.w; x++) if (outlined.d[y * outlined.w + x]) fin.set(x, y + 2, 'ink0');
      fin.blit(outlined, 0, 0);
      ctx.drawImage(fin.canvas(), 0, 0);
      c.logoW = fin.w;
      c.logoH = fin.h;
      return c;
    });
  });
})();
