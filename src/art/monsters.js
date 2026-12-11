(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const U = G.U;
  const Pix = G.Pix;

  const GLOAM = {
    rest: [
      '....vvvvvv....',
      '..vvVVvvvvvv..',
      '.vvVVvvvvvvvv.',
      '.vVvvvvvvvvvv.',
      'vvvvvvvvvvvvvv',
      'vvwwvvvvvvwwvv',
      'vvwWvvvvvvwWvv',
      'vvvvvvvvvvvvvv',
      'vvvvvvvvvvvvvv',
      'vuvvvvvvvvvvuv',
      '.uuvvuuvvuuvu.',
      '..u..uu..uu...',
    ],
    squash: [
      '....vvvvvvvv....',
      '..vvVVVvvvvvvv..',
      '.vvVvvvvvvvvvvv.',
      'vvvvvvvvvvvvvvvv',
      'vvvwwvvvvvvwwvvv',
      'vvvwWvvvvvvwWvvv',
      'vvvvvvvvvvvvvvvv',
      'uuvvvuuvvuuvvvuu',
      '.uu.uu.uu.uu.uu.',
    ],
    stretch: [
      '....vvvv....',
      '...vVVvvv...',
      '..vVVvvvvv..',
      '..vVvvvvvv..',
      '.vvvvvvvvvv.',
      '.vwwvvvvwwv.',
      '.vwWvvvvwWv.',
      '.vvvvvvvvvv.',
      '.vvvvvvvvvv.',
      '..vvvvvvvv..',
      '..uvvvvvvu..',
      '...uvvvvu...',
      '...u.uu.u...',
      '....u..u....',
    ],
  };

  const MOTH = [
    [
      '.ww..........ww.',
      'wWWw..a..a..wWWw',
      'wWoWw..bb..wWoWw',
      'wWWWWwbeebwWWWWw',
      '.wWWWWbBBbWWWWw.',
      '..wwwwbBBbwwww..',
      '......bBBb......',
      '.......bb.......',
    ],
    [
      '......a..a......',
      '.......bb.......',
      '..wwwwbeebwwww..',
      '.wWWWWbBBbWWWWw.',
      'wWWoWWbBBbWWoWWw',
      'wWWWw.bBBb.wWWWw',
      '.www...bb...www.',
    ],
  ];

  const TOME = [
    [
      'pp............pp',
      'pPpp........ppPp',
      'pPPPpp....ppPPPp',
      'cpPPPPpccpPPPPpc',
      '.cpPPPPeePPPPpc.',
      '..cppPPccPPppc..',
      '...ccpPccPpcc...',
      '.....cccccc.....',
    ],
    [
      '.....cccccc.....',
      '...ccpPeePpcc...',
      '..cpPPPccPPPpc..',
      '.cpPPPPccPPPPpc.',
      'cpPPPpp..ppPPPpc',
      'cPPpp......ppPPc',
      'cpp..........ppc',
    ],
  ];

  const THORN = [
    '.......rr.......',
    '......rRRr......',
    '......rRRr......',
    '.......ss.......',
    '....ggggsggg....',
    '...gGGGgggggg...',
    '..gGGgggggggdg..',
    '..gGyygggyyggd..',
    '.tgGykgggykggdt.',
    '.tggggggggggdd..',
    '..gkkwkwkwkkgd..',
    '..ggkkkkkkkgdd.t',
    't..gggggggddd...',
    '.lLl.ggddd.lLl..',
    'lLLLl.....lLLLl.',
    '.lll.......lll..',
  ];

  const BOG = [
    '...ee......ee...',
    '..eYYe....eYYe..',
    '..eYke....ekYe..',
    '.bbbbbbbbbbbbbb.',
    'bBBBBBBBBBBBBBBb',
    'bBBbBBBBBBBbBBBb',
    'bkkkkkkkkkkkkkkb',
    'bkwkwkwkwkwkwkkb',
    'bBkkkkkkkkkkkkBb',
    'bBBBBBBBBBBBBBBb',
    '.bBBBBBBBBBBBBb.',
    '..bbb......bbb..',
  ];

  const ball = (p, cx, cy, rx, ry, ramp, dz) => G.art.ball(p, cx, cy, rx, ry, ramp, dz);

  function thornmother(open, hurt) {
    const p = new Pix(56, 56);
    const gr = hurt ? ['gr1', 'gr2', 'gr3', 'gr4', 'gr5'] : ['gr0', 'gr1', 'gr2', 'gr3', 'gr4'];
    // leaf skirt
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.1 + (i / 6) * 0.8);
      const lx = 28 + Math.cos(a) * 21;
      const ly = 42 + Math.sin(a) * 7;
      ball(p, lx, ly, 7, 4, ['gr0', 'gr1', 'gr2', 'gr3'], 0.8);
    }
    ball(p, 28, 36, 20, 14, gr, 1);
    ball(p, 28, 27, 15, 12, gr, 1);
    // thorn collar
    for (let i = 0; i < 9; i++) {
      const x = 10 + i * 4.5;
      const y = 22 + Math.abs(i - 4) * 1.8;
      p.set(x, y, 'sa5').set(x, y + 1, 'sa4').set(x - 1, y + 2, 'sa3').set(x + 1, y + 2, 'sa3');
    }
    // face
    for (const s of [-1, 1]) {
      const ex = 28 + s * 8;
      p.rect(ex - 3, 31, 6, 4, 'ink').rect(ex - 2, 32, 4, 2, hurt ? 'wh0' : 'au4').set(ex - s, 33, 'ink').set(ex - s, 32, 'ink');
      p.line(ex - 4 * s, 28, ex + 3 * s, 30, 'ink');
    }
    for (let x = 18; x <= 38; x++) {
      const y = 41 + Math.round(Math.sin((x - 18) * 0.9) * 1.2) + (hurt ? 1 : 0);
      p.set(x, y, 'ink').set(x, y + 1, (x & 1) ? 'sa5' : 'ink').set(x, y + 2, 'ink');
    }
    // bud / bloom
    if (!open) {
      ball(p, 28, 11, 9, 10, ['ro0', 'ro0', 'ro1', 'ro2'], 0.9);
      p.line(28, 2, 26, 20, 'ro0').line(23, 5, 22, 18, 'ro0').line(33, 5, 34, 18, 'ro0');
      p.rect(27, 0, 2, 2, 'ro2');
    } else {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * U.TAU + 0.3;
        ball(p, 28 + Math.cos(a) * 10, 12 + Math.sin(a) * 7, 6, 5, ['ro0', 'ro1', 'ro2', 'sk3'], 0.9);
      }
      ball(p, 28, 12, 6, 5, ['au2', 'au3', 'au4', 'wh0'], 0.6);
      p.set(27, 11, 'wh0').set(28, 12, 'wh0');
    }
    p.rect(25, 19, 6, 4, 'gr2').rect(25, 19, 2, 4, 'gr3');
    return p.outline('ink');
  }

  function vineSeg(r, tip) {
    const p = new Pix(r * 2 + 3, r * 2 + 3);
    ball(p, r + 1, r + 1, r, r, ['gr0', 'gr1', 'gr2', 'gr3'], 0.8);
    if (tip) p.set(r + 1, 1, 'sa5').set(r + 1, 2, 'sa4').set(1, r + 1, 'sa5').set(r * 2 + 1, r + 1, 'sa5').set(r + 1, r * 2 + 1, 'sa4');
    return p.outline('ink');
  }

  function tollmaw(frame, exposed) {
    const p = new Pix(60, 58);
    const lift = exposed ? 9 : 0;
    const legs = ['vi0', 'vi1', 'vi2'];
    // legs
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const step = (frame + i) % 2 ? 2 : 0;
        const x0 = 30 + s * (10 + i * 3);
        const y0 = 43;
        const x1 = 30 + s * (20 + i * 4);
        const y1 = 40 + i * 2 - step;
        const x2 = 30 + s * (25 + i * 2);
        const y2 = 53 - (i === 1 ? 1 : 0) - step;
        for (let k = 0; k < 2; k++) p.line(x0, y0 + k, x1, y1 + k, legs[1]).line(x1, y1 + k, x2, y2 + k, legs[k ? 0 : 2]);
        p.set(x2, y2 + 2, 'sa5');
      }
      // claw
      const cx = 30 + s * 23;
      ball(p, cx, 36 - (frame % 2), 6, 5, ['vi0', 'vi1', 'vi2', 'vi3'], 0.8);
      p.rect(cx + s * 3 - 1, 31 - (frame % 2), 3, 2, 'ink').set(cx + s * 5, 32 - (frame % 2), 'sa5').set(cx + s * 5, 34 - (frame % 2), 'sa5');
    }
    // soft body under the bell
    ball(p, 30, 44, 15, 8, ['vi0', 'vi1', 'vi2', 'vi3'], 0.9);
    if (exposed) {
      ball(p, 30, 38, 11, 9, ['vi1', 'vi2', 'vi3', 'vi4'], 0.9);
      p.rect(23, 37, 4, 4, 'ink').rect(33, 37, 4, 4, 'ink').rect(24, 38, 2, 2, 'wa5').rect(34, 38, 2, 2, 'wa5');
      p.rect(27, 44, 6, 1, 'ink').set(27, 43, 'ink').set(32, 43, 'ink');
    } else {
      p.rect(22, 43, 4, 3, 'wa5').rect(34, 43, 4, 3, 'wa5').rect(23, 44, 2, 1, 'wh0').rect(35, 44, 2, 1, 'wh0');
    }
    // the bell
    const br = ['br1', 'au0', 'au1', 'au2', 'au3', 'au4'];
    for (let y = 0; y < 36; y++) {
      const t = y / 35;
      const half = y < 5 ? 5 + y : Math.round(9 + 9 * Math.pow(t, 1.5) + (y > 30 ? (y - 30) * 0.9 : 0));
      for (let x = -half; x <= half; x++) {
        const u = (x + half) / (2 * half);
        let k = u < 0.1 ? 2 : u < 0.28 ? 4 : u < 0.36 ? 5 : u < 0.6 ? 3 : u < 0.82 ? 2 : 1;
        if (y > 31) k = Math.max(0, k - 1);
        if (y === 31 || y === 8 || y === 9) k = Math.min(5, k + 1);
        const n = U.fbm((x + 40) / 9, y / 9, 31, 2);
        let col = br[k];
        if ((n - 0.58) * 6 > U.bayer(x + 40, y)) col = u > 0.6 ? 'wa1' : 'wa2';
        p.set(30 + x, 5 + y - lift, col);
      }
    }
    p.rect(27, 1 - lift < 0 ? 0 : 1 - lift, 6, 5, 'au1').rect(28, Math.max(0, 2 - lift), 4, 3, 'ink');
    // crack
    p.line(36, 14 - lift, 34, 20 - lift, 'br0').line(34, 20 - lift, 37, 26 - lift, 'br0').line(37, 26 - lift, 35, 31 - lift, 'br0');
    return p.outline('ink');
  }

  // Large armoured boss figure, always facing the player. opts: crown, cape, plume, pal
  function knight(o) {
    const p = new Pix(44, 54);
    const M = o.metal || ['ink2', 'st0', 'st1', 'st2', 'st3'];
    const Gd = o.gold || ['au0', 'au1', 'au2', 'au3'];
    const cx = 22;
    if (o.cape) {
      for (let y = 16; y < 50; y++) {
        const half = 9 + Math.round((y - 16) * 0.28);
        for (let x = -half; x <= half; x++) {
          if (y > 44 && (x + y * 3) % 5 < (y - 44)) continue;
          const fold = (x + 40) % 6;
          p.set(cx + x, y, fold === 0 ? o.cape[0] : fold < 3 ? o.cape[1] : o.cape[2]);
        }
      }
    }
    // legs + boots
    for (const s of [-1, 1]) {
      const lx = cx + s * 4 - 2;
      p.rect(lx, 36, 5, 10, M[2]).rect(lx, 36, 1, 10, M[3]).rect(lx + 4, 36, 1, 10, M[1]);
      p.rect(lx - 1, 46, 7, 4, M[3]).rect(lx - 1, 46, 7, 1, M[4]).rect(lx + 4, 47, 2, 3, M[1]).rect(lx, 40, 5, 1, Gd[1]);
    }
    // torso
    p.rect(cx - 8, 19, 17, 18, M[2]);
    for (let y = 19; y < 37; y++) {
      p.set(cx - 8, y, M[3]).set(cx - 7, y, M[3]).set(cx + 7, y, M[1]).set(cx + 8, y, M[0]);
    }
    p.rect(cx - 8, 33, 17, 2, Gd[1]).rect(cx - 8, 33, 17, 1, Gd[2]).rect(cx - 1, 32, 3, 4, Gd[3]);
    // lamp sigil
    p.rect(cx - 2, 22, 5, 6, Gd[1]).rect(cx - 1, 23, 3, 4, o.sigil || 'vi4').rect(cx - 1, 21, 3, 1, Gd[2]).set(cx, 20, Gd[2]);
    for (let y = 29; y < 33; y++) p.rect(cx - 6, y, 13, 1, y % 2 ? M[1] : M[2]);
    // pauldrons + arms
    for (const s of [-1, 1]) {
      ball(p, cx + s * 11, 20, 6, 5, [M[1], M[2], M[3], M[4]], 0.7);
      p.rect(cx + s * 11 - 5, 23, 11, 1, Gd[1]);
      const ax = cx + s * 12 - 2;
      p.rect(ax, 25, 5, 9, M[2]).rect(ax, 25, 1, 9, M[3]).rect(ax + 4, 25, 1, 9, M[1]).rect(ax - 1, 34, 7, 4, M[3]).rect(ax - 1, 34, 7, 1, Gd[2]);
    }
    // helm
    ball(p, cx, 11, 8, 8, [M[1], M[2], M[3], M[4]], 0.7);
    p.rect(cx - 7, 13, 15, 6, M[2]).rect(cx - 7, 13, 2, 6, M[3]).rect(cx + 6, 13, 2, 6, M[1]);
    p.rect(cx - 6, 11, 13, 4, 'ink0').rect(cx - 1, 15, 3, 4, 'ink0');
    p.rect(cx - 5, 12, 3, 2, o.eye || 'vi5').rect(cx + 3, 12, 3, 2, o.eye || 'vi5');
    p.rect(cx - 7, 9, 15, 2, Gd[1]).rect(cx - 7, 9, 15, 1, Gd[2]);
    if (o.crown) {
      for (let i = 0; i < 5; i++) {
        const x = cx - 8 + i * 4;
        const hgt = i === 2 ? 7 : i % 2 ? 4 : 5;
        p.rect(x, 9 - hgt, 2, hgt, Gd[2]).set(x, 9 - hgt, Gd[3]).set(x + 1, 9 - hgt - 1 + 1, Gd[3]);
        p.set(x, 8 - hgt, i === 2 ? 'vi5' : Gd[3]);
      }
      p.rect(cx - 8, 7, 17, 2, Gd[2]).rect(cx - 8, 7, 17, 1, Gd[3]);
    }
    if (o.plume) {
      for (let y = 0; y < 8; y++) p.rect(cx - 1 - (y > 3 ? 1 : 0), y, 3 + (y > 3 ? 1 : 0) + (y > 5 ? 1 : 0), 1, y < 2 ? o.plume[2] : y < 5 ? o.plume[1] : o.plume[0]);
    }
    return p.outline('ink');
  }

  // The Gloam itself: a heap of darkness with too many eyes. `seed` varies the eyes between frames.
  function gloamMass(frame) {
    const p = new Pix(96, 80);
    const r = U.rng(77);
    const ramp = ['ink0', 'vi0', 'vi1', 'vi2'];
    const blobs = [[48, 52, 40, 24], [30, 44, 22, 20], [66, 44, 22, 20], [48, 34, 26, 22], [38, 22, 14, 14], [60, 24, 13, 13], [48, 14, 10, 10]];
    for (const [x, y, rx, ry] of blobs) ball(p, x, y + Math.sin(frame * 1.5 + x) * 1.5, rx, ry, ramp, 1.2);
    for (let i = 0; i < 9; i++) {
      const x = 14 + i * 9 + r.int(-2, 2);
      const len = 6 + r.int(0, 8) + ((frame + i) % 2) * 2;
      for (let k = 0; k < len; k++) p.set(x + Math.round(Math.sin(k * 0.6 + i + frame) * 1.5), 72 + k - len + 4, k > len - 3 ? 'vi1' : 'vi0').set(x + 1 + Math.round(Math.sin(k * 0.6 + i + frame) * 1.5), 72 + k - len + 4, 'ink0');
    }
    for (let i = 0; i < 11; i++) {
      const ex = r.int(18, 76);
      const ey = r.int(14, 56);
      if (!p.get(ex, ey) || !p.get(ex + 4, ey)) continue;
      const open = (i + frame) % 4 !== 0;
      const big = i < 3;
      if (open) {
        p.rect(ex, ey, big ? 5 : 3, big ? 3 : 2, 'vi5').set(ex + (big ? 2 : 1), ey + (big ? 1 : 0), 'ink0');
        if (big) p.set(ex + 1, ey, 'wh0');
      } else p.rect(ex, ey + 1, big ? 5 : 3, 1, 'vi3');
    }
    return p.outline('vi2');
  }

  function everlamp(lit) {
    const p = new Pix(52, 84);
    const gd = ['au0', 'au1', 'au2', 'au3', 'au4'];
    G.art.masonry(p, 6, 70, 40, 12, ['st0', 'st1', 'st1'], 'ink2', 2, 4, 9);
    p.rect(6, 70, 40, 1, 'au1').rect(10, 64, 32, 6, 'st1').rect(10, 64, 32, 1, 'au2');
    G.art.column(p, 20, 48, 12, 16, ['ink2', 'st0', 'st1', 'st2']);
    p.rect(8, 10, 36, 38, lit === 'dawn' ? 'au4' : lit ? 'vi2' : 'ink1');
    for (let y = 12; y < 46; y++) {
      for (let x = 10; x < 42; x++) {
        const d = Math.hypot(x - 26, (y - 29) * 0.9);
        if (lit === 'dawn') p.set(x, y, d < 9 ? 'wh0' : d < 15 ? 'au4' : 'au3');
        else if (lit) p.set(x, y, d < 5 ? 'wh0' : d < 9 ? 'vi5' : d < 14 ? 'vi4' : (x + y) % 3 ? 'vi2' : 'vi3');
        else p.set(x, y, (x * 7 + y * 3) % 23 === 0 ? 'vi1' : 'ink1');
      }
    }
    for (const x of [8, 15, 22, 29, 36, 43]) p.rect(x, 10, 1, 38, gd[1]);
    for (const y of [10, 22, 35, 47]) p.rect(8, y, 36, 1, gd[y === 10 ? 3 : 1]);
    for (let i = 0; i < 9; i++) p.rect(6 + i * 2, 9 - i, 40 - i * 4, 1, i % 2 ? gd[1] : gd[2]);
    p.rect(24, 0, 4, 2, gd[3]).rect(6, 9, 40, 1, gd[3]).rect(6, 48, 40, 2, gd[1]).rect(6, 48, 40, 1, gd[2]);
    // the crack
    p.line(30, 12, 27, 22, 'ink0').line(27, 22, 31, 30, 'ink0').line(31, 30, 28, 40, 'ink0').line(28, 40, 30, 47, 'ink0');
    return p.pad(1).outline('ink');
  }

  G.art.add(function buildMonsters() {
    const m = (G.spr.mon = {});
    const gl = { v: 'vi1', V: 'vi2', u: 'vi0', w: 'vi5', W: 'wh0' };
    const mist = { v: 'bl1', V: 'bl2', u: 'bl0', w: 'bl5', W: 'wh0' };
    const cinder = { v: 're1', V: 're2', u: 're0', w: 're5', W: 'wh0' };
    const mk = (legend, outline) => ({
      rest: G.sprite(GLOAM.rest, legend).pad(1).outline(outline).canvas(),
      squash: G.sprite(GLOAM.squash, legend).pad(1).outline(outline).canvas(),
      stretch: G.sprite(GLOAM.stretch, legend).pad(1).outline(outline).canvas(),
    });
    m.gloamling = mk(gl, 'vi3');
    m.mistling = mk(mist, 'bl3');
    m.cinderling = mk(cinder, 're3');
    const big = (legend, outline) => ({
      rest: G.sprite(GLOAM.rest, legend).scale(2).pad(1).outline(outline).canvas(),
      squash: G.sprite(GLOAM.squash, legend).scale(2).pad(1).outline(outline).canvas(),
      stretch: G.sprite(GLOAM.stretch, legend).scale(2).pad(1).outline(outline).canvas(),
    });
    m.brute = big(gl, 'vi3');
    const mothL = { w: 'vi2', W: 'vi3', o: 'au3', b: 'ink2', B: 'vi1', e: 'vi5', a: 'vi3' };
    m.moth = MOTH.map((rows) => G.sprite(rows, mothL).pad(1).outline('ink').canvas());
    m.stormmoth = MOTH.map((rows) => G.sprite(rows, { w: 'bl1', W: 'bl2', o: 'bl5', b: 'ink2', B: 'bl0', e: 'wh0', a: 'bl3' }).pad(1).outline('ink').canvas());
    m.tome = TOME.map((rows) => G.sprite(rows, { p: 'sa4', P: 'sa5', c: 're1', e: 'vi5' }).pad(1).outline('ink').canvas());
    const thornL = { g: 'gr2', G: 'gr3', d: 'gr1', y: 'au4', k: 'ink', w: 'sa5', t: 'sa4', r: 'ro1', R: 'ro2', s: 'gr3', l: 'gr1', L: 'gr2' };
    m.thornling = [G.sprite(THORN, thornL).pad(1).outline('ink').canvas(), G.sprite(THORN, Object.assign({}, thornL, { y: 'wh0', r: 're3', R: 're4' })).pad(1).outline('ink').canvas()];
    const bogL = { b: 'wa1', B: 'wa2', e: 'wa1', Y: 'au3', k: 'ink', w: 'sa5' };
    m.bogjaw = G.sprite(BOG, bogL).pad(1).outline('ink').canvas();
    m.bogEyes = G.sprite(BOG.slice(0, 3), bogL).pad(1).outline('ink').canvas();

    const b = (G.spr.boss = {});
    b.thornmother = { closed: thornmother(false, false).canvas(), open: thornmother(true, false).canvas(), hurt: thornmother(true, true).canvas() };
    b.vine = vineSeg(3, false).canvas();
    b.vineTip = vineSeg(4, true).canvas();
    b.tollmaw = { walk: [tollmaw(0, false).canvas(), tollmaw(1, false).canvas()], exposed: [tollmaw(0, true).canvas(), tollmaw(1, true).canvas()] };
    b.tarn = knight({ plume: ['re1', 're2', 're4'], sigil: 're3', eye: 're5', metal: ['ink2', 'st0', 'st1', 'st2', 'st3'] }).canvas();
    b.king = knight({ crown: true, cape: ['vi0', 'vi1', 'vi2'], sigil: 'vi4', eye: 'vi5', metal: ['ink1', 'ink2', 'st0', 'st1', 'st2'] }).canvas();
    b.kingFree = knight({ crown: true, cape: ['re0', 're1', 're2'], sigil: 'au4', eye: 'au4', metal: ['st0', 'st1', 'st2', 'st3', 'st4'] }).canvas();
    b.gloam = [0, 1, 2, 3].map((f) => gloamMass(f).canvas());
    b.everlamp = { dark: everlamp(false).canvas(), gloam: everlamp(true).canvas(), dawn: everlamp('dawn').canvas() };
  });
})();
