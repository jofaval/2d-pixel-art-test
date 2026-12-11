(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const U = G.U;
  const Pix = G.Pix;

  // Prop definitions: sprite(s) + anchor + collider. Sprites are drawn so that (ax, ay) sits on the prop's foot point.
  // box = [x, y, w, h] relative to the foot point; cells = footprint in tiles for large structures.
  const PROPS = (G.PROPS = {});

  function reg(name, pix, o) {
    o = o || {};
    const frames = Array.isArray(pix) ? pix : [pix];
    PROPS[name] = Object.assign(
      { name, frames: frames.map((p) => p.canvas()), w: frames[0].w, h: frames[0].h, ax: frames[0].w >> 1, ay: frames[0].h - 2, box: null, shadow: null },
      o
    );
    G.spr.props[name] = PROPS[name].frames;
    return PROPS[name];
  }

  // Sphere-ish shaded ellipse lit from the top-left; ramp runs dark -> light.
  function ball(p, cx, cy, rx, ry, ramp, dither) {
    const n = ramp.length;
    const dz = dither === undefined ? 0.9 : dither;
    p.ell(cx, cy, rx, ry, (x, y, nx, ny) => {
      const l = (-nx * 0.5 - ny * 0.72 + 1) / 2;
      return ramp[U.clamp(Math.floor(l * n + (U.bayer(x, y) - 0.5) * dz), 0, n - 1)];
    });
    return p;
  }

  // Vertical cylinder: light on the left third, core shadow on the right.
  function column(p, x, y, w, h, ramp) {
    for (let i = 0; i < w; i++) {
      const t = i / (w - 1 || 1);
      const k = t < 0.15 ? 2 : t < 0.4 ? 3 : t < 0.65 ? 2 : t < 0.85 ? 1 : 0;
      p.rect(x + i, y, 1, h, ramp[Math.min(ramp.length - 1, k)]);
    }
    return p;
  }

  // Coursed masonry fill.
  function masonry(p, x0, y0, w, h, tones, mortar, seed, bh, bw) {
    bh = bh || 6;
    bw = bw || 10;
    for (let y = 0; y < h; y++) {
      const row = Math.floor(y / bh);
      const off = (row & 1) * (bw >> 1) + ((U.hash2(row, seed, 7) * 3) | 0);
      for (let x = 0; x < w; x++) {
        const xx = x + off;
        const col = Math.floor(xx / bw);
        let tone = tones[(U.hash2(col, row, seed) * tones.length) | 0];
        if (y % bh === bh - 1 || xx % bw === bw - 1) tone = mortar;
        p.set(x0 + x, y0 + y, tone);
      }
    }
    return p;
  }

  function flamePix(w, h, f, cols) {
    const p = new Pix(w, h);
    const cx = (w - 1) / 2;
    for (let y = 0; y < h; y++) {
      const ny = 1 - y / (h - 1);
      const sway = Math.sin(f * 2.1 + ny * 3.2) * ny * w * 0.16;
      const hw = Math.pow(1 - ny, 0.62) * (0.92 + 0.12 * Math.sin(f * 1.7 + ny * 5)) * (w / 2) * (ny < 0.12 ? 0.75 + ny * 2 : 1);
      for (let x = 0; x < w; x++) {
        const d = Math.abs(x - cx - sway);
        if (d > hw) continue;
        const k = d / Math.max(0.5, hw) + ny * 0.75;
        p.set(x, y, k < 0.42 ? cols[3] : k < 0.72 ? cols[2] : k < 1.05 ? cols[1] : cols[0]);
      }
    }
    return p;
  }

  function tree(seed, ramp, trunk) {
    const r = U.rng(seed);
    const p = new Pix(36, 48);
    trunk = trunk || ['br1', 'br2', 'br3'];
    for (let y = 27; y <= 45; y++) {
      const w = y > 42 ? 5 + (y - 42) * 2 : 5;
      const x0 = 18 - (w >> 1);
      for (let i = 0; i < w; i++) p.set(x0 + i, y, i === 0 ? trunk[2] : i >= w - 2 ? trunk[0] : trunk[1]);
      if (y % 5 === 2) p.set(x0 + 2, y, trunk[0]);
    }
    const blobs = [
      [18, 26, 11, 6], [9, 22, 8, 7], [27, 22, 8, 7], [18, 18, 13, 11], [12, 13, 8, 7], [24, 13, 8, 7], [18, 9, 9, 7],
    ];
    for (const [bx, by, rx, ry] of blobs) ball(p, bx + r.int(-1, 1), by + r.int(-1, 1), rx + r.int(-1, 0), ry + r.int(-1, 0), ramp, 1.1);
    const lit = G.u32(ramp[ramp.length - 1]);
    const mid = G.u32(ramp[ramp.length - 2]);
    const dk = G.u32(ramp[0]);
    for (let i = 0; i < 46; i++) {
      const x = r.int(3, 32);
      const y = r.int(3, 30);
      const v = p.get(x, y);
      if (!v) continue;
      if (v === mid && p.get(x + 1, y) === mid) {
        p.set(x, y, lit);
        p.set(x + 1, y, lit);
        if (r.chance(0.5)) p.set(x + 1, y - 1, lit);
      } else if (v !== lit && v !== mid && p.get(x - 1, y + 1)) {
        p.set(x, y, dk);
        p.set(x - 1, y + 1, dk);
      }
    }
    return p.outline('ink1');
  }

  function pine(seed, ramp) {
    const r = U.rng(seed);
    const p = new Pix(28, 52);
    p.rect(12, 42, 4, 8, 'br2').rect(15, 42, 1, 8, 'br1').rect(12, 42, 1, 8, 'br3');
    const tiers = 5;
    for (let t = tiers - 1; t >= 0; t--) {
      const top = 2 + t * 8;
      const hw = 4 + t * 2.1;
      const hgt = 13;
      for (let y = 0; y < hgt; y++) {
        const half = Math.round(1 + (hw * y) / hgt + (y === hgt - 1 ? 1 : 0));
        for (let x = -half; x <= half; x++) {
          const l = (-x / (half + 1)) * 0.6 + (1 - y / hgt) * 0.5;
          let k = l > 0.45 ? 3 : l > 0.05 ? 2 : l > -0.3 ? 1 : 0;
          if (y === hgt - 1 && (x + t + seed) % 3 === 0) continue;
          if (U.bayer(14 + x, top + y) > 0.7 && k > 0) k--;
          p.set(14 + x, top + y, ramp[Math.min(k, ramp.length - 1)]);
        }
      }
    }
    if (r.chance(0.5)) p.set(14, 1, ramp[ramp.length - 1]);
    return p.outline('ink1');
  }

  function deadTree(seed) {
    const r = U.rng(seed);
    const p = new Pix(32, 44);
    const limb = (x0, y0, x1, y1, w) => {
      for (let i = 0; i < w; i++) p.line(x0 + i, y0, x1 + i, y1, i === 0 ? 'st2' : i === w - 1 ? 'ink2' : 'st1');
    };
    limb(14, 42, 14, 18, 4);
    p.rect(12, 40, 8, 3, 'st1').rect(12, 40, 2, 3, 'st2');
    limb(15, 22, 6 + r.int(-1, 1), 10, 2);
    limb(16, 20, 25 + r.int(-1, 1), 8, 2);
    limb(15, 18, 16, 4, 2);
    limb(8, 13, 3, 8, 1);
    limb(23, 11, 28, 5, 1);
    limb(23, 11, 21, 4, 1);
    limb(10, 12, 11, 5, 1);
    return p.outline('ink');
  }

  function bush(seed, ramp, berries) {
    const r = U.rng(seed);
    const p = new Pix(18, 15);
    ball(p, 5, 9, 4, 4, ramp, 1);
    ball(p, 12, 9, 5, 4, ramp, 1);
    ball(p, 8, 6, 6, 5, ramp, 1);
    if (berries) for (let i = 0; i < 4; i++) p.set(r.int(4, 13), r.int(5, 11), berries);
    return p.outline('ink1');
  }

  function rock(w, h, ramp, seed) {
    const r = U.rng(seed);
    const p = new Pix(w + 2, h + 2);
    ball(p, w / 2 + 0.5, h * 0.62 + 1, w / 2 - 0.5, h * 0.4, ramp, 0.8);
    ball(p, w * 0.42 + 1, h * 0.42 + 1, w * 0.34, h * 0.36, ramp, 0.8);
    for (let i = 0; i < 3; i++) {
      const x = r.int(3, w - 3);
      const y = r.int(4, h - 3);
      if (p.get(x, y)) p.set(x, y, ramp[0]).set(x + 1, y + 1, ramp[0]);
    }
    return p.outline('ink');
  }

  function tallGrass(f) {
    const p = new Pix(16, 14);
    const blades = [[2, 7], [4, 10], [6, 8], [8, 11], [10, 8], [12, 10], [14, 7], [5, 6], [9, 7], [11, 6]];
    blades.forEach(([bx, len], i) => {
      const lean = f === 0 ? 0 : f === 1 ? 1 : -1;
      for (let k = 0; k < len; k++) {
        const x = bx + Math.round((lean * k * k) / (len * 5)) + (k > len - 3 && i % 2 ? 1 : 0);
        p.set(x, 13 - k, k > len - 3 ? 'gr5' : i % 3 === 0 ? 'gr2' : k > len / 2 ? 'gr4' : 'gr3');
      }
    });
    return p;
  }

  function pillar(h, broken, seed, ramp) {
    const r = U.rng(seed);
    ramp = ramp || ['sa1', 'sa2', 'sa3', 'sa4', 'sa5'];
    const p = new Pix(18, h + 2);
    const top = 1;
    column(p, 3, top + (broken ? 0 : 5), 12, h - 9 + (broken ? 5 : 0), ramp);
    for (let x = 5; x < 14; x += 3) p.rect(x, top + 6, 1, h - 12, ramp[1]);
    if (!broken) {
      p.rect(1, top, 16, 2, ramp[3]).rect(1, top + 2, 16, 1, ramp[1]).rect(2, top + 3, 14, 2, ramp[2]);
      p.rect(1, top, 16, 1, ramp[4]).rect(15, top, 2, 3, ramp[1]);
    } else {
      for (let x = 3; x < 15; x++) {
        const cut = 1 + ((U.hash2(x, seed, 3) * 5) | 0) + (x > 9 ? 2 : 0);
        p.rect(x, top, 1, cut, 0);
        p.set(x, top + cut, ramp[4]);
      }
    }
    p.rect(2, h - 5, 14, 2, ramp[2]).rect(1, h - 3, 16, 3, ramp[3]).rect(1, h - 1, 16, 1, ramp[1]).rect(14, h - 5, 3, 5, ramp[1]);
    for (let i = 0; i < 7; i++) {
      const x = r.int(3, 14);
      const y = h - 2 - r.int(0, 9);
      if (p.get(x, y)) p.set(x, y, i % 2 ? 'gr2' : 'gr3');
    }
    const cx = r.int(5, 11);
    p.set(cx, top + 12, ramp[0]).set(cx + 1, top + 13, ramp[0]).set(cx + 1, top + 14, ramp[0]).set(cx, top + 15, ramp[0]);
    return p.outline('ink');
  }

  const STATUE = [
    '......aaa.......',
    '.....aLLLa......',
    '.....aLLLa......',
    '......aaa.......',
    '.......h........',
    '.......h..22....',
    '......hh.2332...',
    '......h..2342...',
    '.....hh..2332...',
    '.....h....22....',
    '.....h...2222...',
    '....hh..233332..',
    '....h3..234432..',
    '....h33.233332..',
    '.....333333332..',
    '.....2333333321.',
    '.....2334433321.',
    '.....2334433221.',
    '....22334433221.',
    '....23334433221.',
    '....23344433221.',
    '....23344433221.',
    '...223344433221.',
    '...233344432221.',
    '...233444432211.',
    '...233444332211.',
    '..2233444332211.',
    '..2334444332211.',
    '..2222222222211.',
    '.33333333333322.',
    '.34444444444321.',
    '.33333333333221.',
    '.22222222222211.',
  ];

  const STELE = [
    '....3333....',
    '..33444433..',
    '.3444444432.',
    '.3444444432.',
    '.34gg4gg432.',
    '.3444444432.',
    '.34g4ggg432.',
    '.3444444432.',
    '.34ggg4g432.',
    '.3444444432.',
    '.34g4g4g432.',
    '.3444444432.',
    '.3444444432.',
    '.3333333322.',
    '333333333322',
    '344444444321',
    '222222222211',
  ];

  const CHEST = {
    closed: [
      '..bbbbbbbbbbbb..',
      '.bBBBBBBBBBBBBb.',
      'bBBgBBBBBBBBgBBb',
      'bBBgBBBBBBBBgBBd',
      'bbbgbbbbbbbbgbbd',
      'gggggggYYgggggg.',
      'bBBgBBByyBBBgBBd',
      'bBBgBBBByBBBgBBd',
      'bBBgBBBBBBBBgBBd',
      'bBBgBBBBBBBBgBBd',
      'bbbgbbbbbbbbgbbd',
      '.dddddddddddddd.',
    ],
    open: [
      '..bbbbbbbbbbbb..',
      '.bddddddddddddb.',
      'bdBBgBBBBBBgBBdb',
      'bdBBgBBBBBBgBBdb',
      'bddddddddddddddb',
      'bkkkkkkkkkkkkkkb',
      'bkkkkkkkkkkkkkkd',
      'gggggggggggggggd',
      'bBBgBBBBBBBBgBBd',
      'bBBgBBBBBBBBgBBd',
      'bBBgBBBBBBBBgBBd',
      'bbbgbbbbbbbbgbbd',
      '.dddddddddddddd.',
    ],
  };

  const POT = ['...3333...', '..344443..', '...3223...', '..344443..', '.34444432.', '.34554432.', '.34544432.', '.34444432.', '.33444322.', '..333322..', '...2222...'];
  const BARREL = ['..bbbbbbbb..', '.bBBbBBbBBb.', 'ssssssssssss', 'bBBbBBbBBbBd', 'bBBbBBbBBbBd', 'bBBbBBbBBbBd', 'ssssssssssss', 'bBBbBBbBBbBd', 'bBBbBBbBBbBd', 'ssssssssssss', '.bBbBBbBBbd.', '..dddddddd..'];
  const CRATE = ['bbbbbbbbbbbbbb', 'bBBBBBBBBBBBBd', 'bBdBBBBBBBBdBd', 'bBBdBBBBBBdBBd', 'bBBBdBBBBdBBBd', 'bBBBBdBBdBBBBd', 'bBBBBBddBBBBBd', 'bBBBBdBBdBBBBd', 'bBBBdBBBBdBBBd', 'bBBdBBBBBBdBBd', 'bBdBBBBBBBBdBd', 'bBBBBBBBBBBBBd', 'dddddddddddddd'];
  const SIGN = ['.bbbbbbbbbbbb.', 'bBBBBBBBBBBBBd', 'bBddddBdddBBBd', 'bBBBBBBBBBBBBd', 'bBdddBBddddBBd', 'bBBBBBBBBBBBBd', '.dddddbbdddddd', '......bB......', '......bB......', '......bB......', '.....dbBd.....'];
  const BRAZIER = ['.mmmmmmmmmmmm.', 'mMkkkkkkkkkkMn', 'mMMkkkkkkkkMMn', '.mMMMMMMMMMMn.', '..mmMMMMMMnn..', '....mMMMMn....', '.....mMMn.....', '.....mMMn.....', '....mmMMnn....', '...mMMMMMMn...', '..mmmmmmmmnn..'];
  const BLOCK = [
    '.3333333333333.',
    '344444444444443',
    '344444444444432',
    '344443333444432',
    '344434444344432',
    '344434444344432',
    '344443333444432',
    '344444444444432',
    '333333333333322',
    '233333333333321',
    '233332222333321',
    '233323333233321',
    '233323333233321',
    '233332222333321',
    '233333333333321',
    '222222222222211',
    '.1111111111111.',
  ];
  const PLATE = ['.33333333333.', '3444444444432', '3433333333432', '3434444443432', '3434333343432', '3434344343432', '3434344343432', '3434333343432', '3434444443432', '3433333333432', '3444444444432', '.22222222222.'];
  const BRAMBLE = [
    '....g..t....g...',
    '..tgG.gGg..gGt..',
    '.gGGgtgGGggGGg..',
    'tgGdGGGdgGGdGgt.',
    '.gGGdgGGGdGGGg..',
    'gGdGGGrGdGGdGGgt',
    'gGGdgGGGGgdGGGg.',
    '.gdGGdGGdGGGdGg.',
    'tgGGGdGrGGdGGgt.',
    '.gGdGGGdGGGdGGg.',
    'gGGGdGGGdgGGGdgt',
    '.gdGGgdGGGdGrGg.',
    '.tgGdGGGdGGGdg..',
    '..ggdgGgdgGdgg..',
    '...d.dd.d.dd.d..',
  ];
  const CRYSTAL = ['....c....', '...cCc...', '..cCWCc..', '..cCWCd..', '.cCCWCCd.', '.cCWCCCd.', '.cCCCCdd.', '..cCCdd..', '..sssss..', '.sSSSSSs.', 'sSSSSSSSd', '.ddddddd.'];
  const SHROOM = ['..cc......', '.cCCc.....', 'cCWCCc.cc.', 'cCCCCccCCc', '.cwwc.cWCc', '..ww..cwwc', '..ww...ww.', '..ww...ww.'];
  const TORCH = ['.mm.', 'mMMm', 'mMMm', '.mm.', '.bb.', '.bb.', '.bb.', '.dd.'];
  const KEYHOLE_DOOR = [
    '..333333333333..',
    '.34444444444443.',
    '3442222222222443',
    '342bBBbBBbBBbb43',
    '342BBBbBBbBBBb43',
    '342BBBbBBbBBBb43',
    '342BBBbBBbBBBb43',
    '342BBBgggbBBBb43',
    '342BBBgkgbBBBb43',
    '342BBBgkgbBBBb43',
    '342BBBgggbBBBb43',
    '342BBBbBBbBBBb43',
    '342BBBbBBbBBBb43',
    '342BBBbBBbBBBb43',
    '342BBBbBBbBBBb43',
    '342bbbbbbbbbbb43',
  ];
  const GATE = [
    '3333333333333333',
    '2222222222222222',
    '.m..m..m..m..m..',
    '.m..m..m..m..m..',
    'mMmmMmmMmmMmmMmm',
    '.m..m..m..m..m..',
    '.m..m..m..m..m..',
    '.m..m..m..m..m..',
    '.m..m..m..m..m..',
    '.m..m..m..m..m..',
    'mMmmMmmMmmMmmMmm',
    '.m..m..m..m..m..',
    '.m..m..m..m..m..',
    '.m..m..m..m..m..',
    '.M..M..M..M..M..',
    '.n..n..n..n..n..',
  ];
  const BOOKSHELF = [
    'bbbbbbbbbbbbbbbb',
    'bddddddddddddddb',
    'brRwgGvbuUrwgvdb',
    'brRwgGvbuUrwgvdb',
    'brRwgGvbuUrwg.db',
    'bBBBBBBBBBBBBBBb',
    'bddddddddddddddb',
    'bgvVrbuUwrRgGbdb',
    'bgvVrbuUwrRgGbdb',
    'bg.VrbuUwr.gGbdb',
    'bBBBBBBBBBBBBBBb',
    'bddddddddddddddb',
    'buUrgwvVbrRuwgdb',
    'buUrgwvVbrRuwgdb',
    'buUr.wvVbrR.wgdb',
    'bBBBBBBBBBBBBBBb',
    'bbbbbbbbbbbbbbbb',
    'dddddddddddddddd',
  ];
  const BANNER = ['mmmmmmmmmm', 'aAAAAAAAAd', 'aAAAAAAAAd', 'aAAAggAAAd', 'aAAgAAgAAd', 'aAAgAAgAAd', 'aAAAggAAAd', 'aAAAggAAAd', 'aAAAAAAAAd', 'aAAAAAAAAd', 'aAAAAAAAAd', 'aAAAAAAAAd', 'aAAA..AAAd', 'aAA....AAd', 'aA......Ad', 'a........d'];
  const WELL_BUCKET = ['.mmmm.', 'm....m', 'bBBBBd', 'bBBBBd', '.bbdd.'];

  const ST = { 1: 'st1', 2: 'st2', 3: 'st3', 4: 'st4', 5: 'st5' };
  const SA = { 1: 'sa1', 2: 'sa2', 3: 'sa3', 4: 'sa4', 5: 'sa5' };
  const WOOD = { b: 'br2', B: 'br3', d: 'br1', k: 'ink', g: 'au2', y: 'au3', Y: 'au4', s: 'st2' };
  const IRON = { m: 'st2', M: 'st3', n: 'st0', k: 'ink1', b: 'br2', B: 'br3', d: 'br1' };

  function lampPost(lit) {
    const p = new Pix(16, 40);
    p.rect(3, 34, 10, 3, 'st2').rect(3, 34, 10, 1, 'st3').rect(11, 34, 2, 3, 'st1').rect(4, 31, 8, 3, 'st2').rect(4, 31, 8, 1, 'st3').rect(10, 31, 2, 3, 'st1');
    column(p, 6, 14, 4, 17, ['st0', 'st1', 'st2', 'st3']);
    p.rect(5, 20, 6, 1, 'au1').rect(5, 13, 6, 1, 'au2');
    p.rect(3, 12, 10, 1, 'au1').rect(4, 4, 8, 8, lit ? 'au3' : 'st0').rect(4, 4, 1, 8, 'au1').rect(11, 4, 1, 8, 'au1').rect(7, 4, 2, 8, lit ? 'au4' : 'st1');
    if (lit) p.rect(6, 6, 4, 4, 'au4').rect(7, 7, 2, 2, 'wh0');
    else p.rect(7, 4, 2, 8, 'st1').set(6, 9, 'st2');
    p.rect(3, 3, 10, 1, 'au2').rect(4, 2, 8, 1, 'au1').rect(5, 1, 6, 1, 'au2').rect(7, 0, 2, 1, 'au3');
    return p.pad(1).outline('ink');
  }

  function wardlamp(lit) {
    const p = new Pix(46, 70);
    const s = ['sa1', 'sa2', 'sa3', 'sa4', 'sa5'];
    masonry(p, 2, 58, 42, 10, ['sa2', 'sa3', 'sa3'], 'sa1', 3, 5, 9);
    p.rect(2, 58, 42, 1, 'sa5').rect(2, 67, 42, 1, 'sa0');
    masonry(p, 7, 50, 32, 8, ['sa2', 'sa3', 'sa4'], 'sa1', 4, 4, 8);
    p.rect(7, 50, 32, 1, 'sa5');
    column(p, 16, 30, 14, 20, s);
    p.rect(13, 28, 20, 2, 'au1').rect(13, 28, 20, 1, 'au2');
    for (let i = 0; i < 3; i++) p.rect(19 + i * 3, 34, 2, 12, 'sa1');
    p.rect(10, 8, 26, 20, lit ? 'au3' : 'ink2');
    if (lit) {
      p.rect(13, 10, 20, 16, 'au4');
      p.rect(17, 12, 12, 12, 'wh0');
    } else {
      p.rect(13, 10, 20, 16, 'st0');
      for (let i = 0; i < 9; i++) p.set(15 + ((i * 7) % 17), 12 + ((i * 5) % 12), 'vi1');
    }
    for (const x of [10, 16, 22, 23, 29, 35]) p.rect(x, 8, 1, 20, 'au1');
    p.rect(10, 8, 26, 1, 'au2').rect(10, 27, 26, 1, 'au1').rect(10, 17, 26, 1, 'au1');
    for (let i = 0; i < 6; i++) p.rect(8 + i * 2, 7 - i, 30 - i * 4, 1, i % 2 ? 'au1' : 'au2');
    p.rect(21, 0, 4, 2, 'au3').rect(22, 0, 2, 1, 'au4');
    p.rect(8, 7, 30, 1, 'au3');
    for (let i = 0; i < 16; i++) {
      const x = 3 + ((i * 13) % 40);
      const y = 52 + ((i * 7) % 15);
      if (p.get(x, y)) p.set(x, y, i % 3 ? 'gr2' : 'gr3');
    }
    return p.pad(1).outline('ink');
  }

  // Arch set into a two-tile wall face.
  function doorway(kind) {
    const p = new Pix(20, 34);
    const fr = kind === 'gold' ? ['au1', 'au2', 'au3'] : kind === 'blue' ? ['st1', 'st3', 'st4'] : ['sa1', 'sa3', 'sa4'];
    for (let y = 0; y < 34; y++) {
      for (let x = 0; x < 20; x++) {
        const dx = x - 9.5;
        const arch = y < 12 ? Math.sqrt(Math.max(0, 81 - (12 - y) * (12 - y) * 0.9)) : 9;
        const a = Math.abs(dx);
        if (a <= arch - 2.2) p.set(x, y, y > 28 ? 'ink1' : 'ink0');
        else if (a <= arch) p.set(x, y, dx < 0 ? fr[2] : fr[1]);
        else if (a <= arch + 1) p.set(x, y, fr[0]);
      }
    }
    p.rect(8, 1, 4, 3, fr[2]).rect(9, 2, 2, 1, 'au3');
    return p;
  }

  function house(o) {
    const w = o.w * 16;
    const roofH = 36;
    const wallH = 28;
    const p = new Pix(w + 4, roofH + wallH + 10);
    const oy = 10;
    const R = o.roof || ['re0', 're1', 're2', 're3'];
    p.rect(2, oy + roofH, w, wallH, 'sa4');
    for (let y = 0; y < wallH; y++) {
      for (let x = 0; x < w; x++) {
        const n = U.vnoise((x + o.seed * 31) / 9, y / 9, 5);
        if ((n - 0.66) * 6 > U.bayer(x, y)) p.set(2 + x, oy + roofH + y, 'sa3');
        else if (U.hash2(x, y, o.seed) > 0.985) p.set(2 + x, oy + roofH + y, 'sa5');
      }
    }
    masonry(p, 2, oy + roofH + wallH - 6, w, 6, ['st2', 'st3', 'st3'], 'st1', o.seed, 3, 7);
    p.rect(2, oy + roofH + wallH - 6, w, 1, 'st4');
    const beam = (x, y, bw, bh) => p.rect(x, y, bw, bh, 'br2').rect(x, y, bw, 1, 'br3').rect(x + bw - 1, y, 1, bh, 'br1');
    beam(2, oy + roofH, w, 3);
    beam(2, oy + roofH, 3, wallH - 6);
    beam(w - 1, oy + roofH, 3, wallH - 6);
    for (let t = 1; t < o.w; t++) if (t !== o.door && t !== o.door + 1) beam(2 + t * 16 - 1, oy + roofH + 3, 2, wallH - 9);
    // Scalloped shingles, lighter towards the ridge.
    for (let y = 0; y < roofH; y++) {
      const row = Math.floor(y / 5);
      const ly = y % 5;
      const inset = Math.max(0, 3 - Math.floor(y / 2));
      for (let x = -2 + inset; x < w + 2 - inset; x++) {
        const xx = x + (row & 1) * 3 + 60;
        const sh = Math.floor(xx / 6);
        const lx = xx % 6;
        const h = U.hash2(sh, row, o.seed + 3);
        let k = row < 2 ? 3 : row < 5 ? 2 : 1;
        if (h < 0.18) k = Math.max(0, k - 1);
        else if (h > 0.86) k = Math.min(3, k + 1);
        if (ly === 4) k = 0;
        else if (ly === 3 && (lx === 0 || lx === 5)) k = 0;
        else if (lx === 5) k = Math.max(0, k - 1);
        p.set(2 + x, oy + y, R[k]);
      }
    }
    p.rect(3, oy, w - 2, 2, R[3]).rect(3, oy, w - 2, 1, 'sa4');
    p.rect(0, oy + roofH - 2, w + 4, 2, R[0]);
    for (let x = 0; x < w; x++) for (let y = 0; y < 4; y++) if ((4 - y) / 5 > U.bayer(x, y)) p.set(2 + x, oy + roofH + 3 + y, 'sa2');
    if (o.moss) {
      for (let i = 0; i < 60; i++) {
        const x = 2 + ((U.hash2(i, 1, o.seed) * w) | 0);
        const y = oy + 6 + ((U.hash2(i, 2, o.seed) * (roofH - 10)) | 0);
        if (U.vnoise(x / 12, y / 12, o.seed) > 0.55) p.set(x, y, 'gr2').set(x + 1, y, 'gr3');
      }
    }
    const cx = 2 + (o.chimney === undefined ? w - 22 : o.chimney);
    masonry(p, cx, oy - 8, 9, 16, ['st2', 'st3'], 'st1', o.seed + 9, 4, 5);
    p.rect(cx - 1, oy - 9, 11, 2, 'st4').rect(cx - 1, oy - 8, 11, 1, 'st1').rect(cx + 7, oy - 7, 2, 15, 'st1');
    const dx = 2 + o.door * 16 + 1;
    const dy = oy + roofH + wallH - 22;
    p.rect(dx, dy + 2, 14, 20, 'br1').rect(dx + 1, dy + 1, 12, 1, 'br1').rect(dx + 2, dy, 10, 1, 'br1');
    p.rect(dx + 1, dy + 3, 12, 19, 'br3').rect(dx + 2, dy + 2, 10, 1, 'br3').rect(dx + 3, dy + 1, 8, 1, 'br3');
    for (let i = 0; i < 3; i++) p.rect(dx + 4 + i * 3, dy + 2, 1, 20, 'br2');
    p.rect(dx + 1, dy + 8, 12, 1, 'br2').rect(dx + 1, dy + 16, 12, 1, 'br2').set(dx + 10, dy + 12, 'au3').set(dx + 10, dy + 13, 'au2');
    p.rect(dx - 1, dy + 22, 16, 2, 'st3').rect(dx - 1, dy + 23, 16, 1, 'st1');
    for (const t of o.windows || []) {
      const wx = 2 + t * 16 + 3;
      const wy = oy + roofH + 5;
      p.rect(wx - 1, wy - 1, 12, 12, 'br1').rect(wx, wy, 10, 10, o.lit ? 'au3' : 'wa0');
      if (o.lit) p.rect(wx + 1, wy + 1, 8, 5, 'au4').rect(wx + 2, wy + 2, 3, 2, 'wh0');
      else p.rect(wx + 1, wy + 1, 3, 2, 'wa1');
      p.rect(wx + 4, wy, 2, 10, 'br1').rect(wx, wy + 4, 10, 2, 'br1');
      p.rect(wx - 2, wy + 11, 14, 3, 'br2').rect(wx - 2, wy + 11, 14, 1, 'br3');
      for (let i = 0; i < 6; i++) p.set(wx - 1 + i * 2 + (i % 2), wy + 10, i % 3 === 0 ? 'ro1' : i % 3 === 1 ? 'gr4' : 'ro2').set(wx + i * 2, wy + 11, 'gr3');
    }
    if (o.sign) {
      const sx = dx + 17;
      const sy = dy - 2;
      p.rect(sx, sy, 1, 4, 'ink2').rect(sx - 4, sy + 3, 11, 9, 'br1').rect(sx - 3, sy + 4, 9, 7, 'br3');
      if (o.sign === 'moth') p.set(sx, sy + 6, 'au3').set(sx - 2, sy + 6, 'au3').set(sx + 2, sy + 6, 'au3').set(sx - 1, sy + 7, 'au4').set(sx + 1, sy + 7, 'au4').set(sx, sy + 8, 'au2').set(sx - 2, sy + 8, 'au2').set(sx + 2, sy + 8, 'au2');
      else p.rect(sx - 1, sy + 6, 4, 3, 'st4').rect(sx - 2, sy + 7, 1, 1, 'st4');
    }
    return p.outline('ink');
  }

  function lamphouse(lit) {
    const p = new Pix(52, 106);
    const s = ['st1', 'st2', 'st3', 'st4', 'st5'];
    for (let y = 40; y < 102; y++) {
      for (let x = 0; x < 40; x++) {
        const t = x / 39;
        const k = t < 0.12 ? 2 : t < 0.38 ? 3 : t < 0.62 ? 2 : t < 0.84 ? 1 : 0;
        const row = Math.floor(y / 6);
        const xx = x + (row & 1) * 5;
        let col = s[k];
        if (y % 6 === 5 || xx % 10 === 9) col = s[Math.max(0, k - 1)];
        else if (U.hash2(Math.floor(xx / 10), row, 5) < 0.2) col = s[Math.max(0, k - 1)];
        p.set(6 + x, y, col);
      }
    }
    p.rect(4, 98, 44, 5, 'st2').rect(4, 98, 44, 1, 'st4').rect(42, 99, 6, 4, 'st1');
    p.rect(2, 36, 48, 5, 'br2').rect(2, 36, 48, 1, 'br3').rect(2, 40, 48, 1, 'br1');
    for (let x = 3; x < 50; x += 4) p.rect(x, 30, 1, 6, 'br2');
    p.rect(2, 29, 48, 1, 'br3');
    p.rect(12, 14, 28, 22, lit ? 'au3' : 'wa0');
    if (lit) p.rect(15, 16, 22, 18, 'au4').rect(20, 19, 12, 12, 'wh0');
    else p.rect(15, 16, 8, 6, 'wa1');
    for (const x of [12, 19, 26, 32, 39]) p.rect(x, 14, 1, 22, 'au1');
    p.rect(12, 24, 28, 1, 'au1');
    for (let y = 0; y < 14; y++) {
      const half = 2 + Math.round(y * 1.5);
      for (let x = -half; x <= half; x++) {
        const l = -x / (half + 1);
        p.set(26 + x, y, (x + y * 3) % 5 === 0 ? 'wa0' : l > 0.3 ? 'wa3' : l > -0.2 ? 'wa2' : 'wa1');
      }
    }
    p.rect(25, 0, 2, 1, 'au3');
    p.rect(8, 13, 36, 2, 'wa1').rect(8, 13, 36, 1, 'wa3');
    p.rect(19, 82, 14, 20, 'br1').rect(20, 83, 12, 19, 'br3').rect(21, 81, 10, 2, 'br1');
    for (let i = 0; i < 3; i++) p.rect(23 + i * 3, 83, 1, 19, 'br2');
    p.set(29, 92, 'au3');
    for (const [wx, wy] of [[14, 52], [32, 66]]) {
      p.rect(wx, wy, 6, 9, 'ink1').rect(wx + 1, wy + 1, 4, 7, lit ? 'au3' : 'wa0');
      if (lit) p.rect(wx + 2, wy + 2, 2, 4, 'au4');
    }
    for (let i = 0; i < 40; i++) {
      const x = 6 + ((U.hash2(i, 3, 2) * 40) | 0);
      const y = 70 + ((U.hash2(i, 4, 2) * 30) | 0);
      if (U.vnoise(x / 8, y / 8, 4) > 0.55 && p.get(x, y)) p.set(x, y, i % 2 ? 'gr2' : 'gr3');
    }
    return p.outline('ink');
  }

  function aqueduct(spans, brokenEnd) {
    const span = 64;
    const w = spans * span + 20;
    const h = 88;
    const p = new Pix(w, h);
    const tones = ['sa2', 'sa3', 'sa3', 'sa4'];
    for (let y = 0; y < h - 2; y++) {
      for (let x = 0; x < w; x++) {
        const sx = x % span;
        const inPier = sx < 20;
        const ax = sx - 20 - 22;
        const archTop = 26;
        const open = !inPier && y > archTop && (y > archTop + 22 || ax * ax + (y - archTop - 22) * (y - archTop - 22) < 22 * 22);
        if (open && x < w - 20) continue;
        if (brokenEnd && x > w - 34 - ((U.hash2(y >> 2, 3, 9) * 14) | 0) && y < 60) continue;
        const row = Math.floor(y / 6);
        const xx = x + (row & 1) * 6;
        let col = tones[(U.hash2(Math.floor(xx / 12), row, 11) * tones.length) | 0];
        if (y % 6 === 5 || xx % 12 === 11) col = 'sa1';
        if (y < 3) col = y === 0 ? 'sa5' : y === 1 ? 'sa4' : 'sa1';
        if (y >= 10 && y < 13) col = y === 10 ? 'sa4' : y === 11 ? 'sa3' : 'sa1';
        if (!inPier && !open && y > archTop) {
          const rr = Math.sqrt(ax * ax + (y - archTop - 22) * (y - archTop - 22));
          if (rr < 25 && y <= archTop + 22) col = Math.floor((Math.atan2(y - archTop - 22, ax) * 9) / Math.PI) % 2 ? 'sa4' : 'sa3';
        }
        const n = U.fbm(x / 21, y / 27, 13, 2);
        if ((n - 0.56 - (y / h) * 0.05) * 5 > U.bayer(x, y)) col = 'gr2';
        else if (inPier && sx > 15) col = col === 'sa1' ? 'sa0' : 'sa2';
        p.set(x, y, col);
      }
    }
    for (let i = 0; i < spans * 9; i++) {
      const x = (U.hash2(i, 1, 15) * w) | 0;
      const len = 6 + ((U.hash2(i, 2, 15) * 22) | 0);
      for (let k = 0; k < len; k++) if (p.get(x, 12 + k)) p.set(x + (k % 7 === 3 ? 1 : 0), 12 + k, k % 3 ? 'gr3' : 'gr4');
    }
    return p.outline('ink');
  }

  function stall() {
    const p = new Pix(40, 38);
    for (let y = 0; y < 12; y++) for (let x = 0; x < 38; x++) p.set(1 + x, 1 + y, Math.floor((x + (y > 9 ? 2 : 0)) / 5) % 2 ? (y < 2 ? 'wh0' : 'sa5') : y < 2 ? 'ro2' : 'ro1');
    for (let x = 0; x < 38; x++) if (x % 5 !== 2) p.set(1 + x, 13, 'ro0');
    p.rect(1, 12, 38, 1, 'ro0');
    p.rect(2, 13, 2, 22, 'br2').rect(36, 13, 2, 22, 'br2').rect(37, 13, 1, 22, 'br1');
    p.rect(1, 24, 38, 3, 'br3').rect(1, 24, 38, 1, 'br4').rect(1, 27, 38, 8, 'br2');
    for (let x = 4; x < 38; x += 5) p.rect(x, 27, 1, 8, 'br1');
    const goods = ['re2', 're3', 'au3', 'gr4', 'ro1', 'au2', 'gr3'];
    for (let i = 0; i < 9; i++) p.rect(5 + i * 3.4, 21 + (i % 2), 3, 3, goods[i % goods.length]).set(6 + i * 3.4, 21 + (i % 2), 'wh0');
    return p.outline('ink');
  }

  function well() {
    const p = new Pix(28, 34);
    masonry(p, 3, 20, 22, 11, ['st2', 'st3', 'st3', 'st4'], 'st1', 4, 4, 7);
    p.rect(2, 18, 24, 3, 'st4').rect(2, 20, 24, 1, 'st2').rect(5, 19, 18, 1, 'wa1').rect(21, 21, 4, 10, 'st1');
    p.rect(4, 4, 2, 15, 'br2').rect(22, 4, 2, 15, 'br2').rect(23, 4, 1, 15, 'br1');
    for (let y = 0; y < 6; y++) p.rect(1 + (y < 2 ? 2 - y : 0), y, 26 - (y < 2 ? 4 - y * 2 : 0), 1, y % 2 ? 're1' : 're2');
    p.rect(1, 5, 26, 1, 're0');
    p.rect(13, 6, 1, 8, 'sa2');
    p.grid(WELL_BUCKET, IRON, 11, 13);
    return p.outline('ink');
  }

  function fence(kind) {
    const p = new Pix(16, 14);
    if (kind !== 'v') p.rect(0, 5, 16, 2, 'br3').rect(0, 6, 16, 1, 'br2').rect(0, 9, 16, 2, 'br3').rect(0, 10, 16, 1, 'br2');
    if (kind !== 'h') p.rect(6, 1, 3, 12, 'br3').rect(8, 1, 1, 12, 'br2').rect(6, 0, 3, 1, 'br4');
    else p.rect(1, 2, 2, 11, 'br3').rect(2, 2, 1, 11, 'br2').rect(13, 2, 2, 11, 'br3').rect(14, 2, 1, 11, 'br2');
    return p.pad(1).outline('ink');
  }

  function iceFloe(f) {
    const p = new Pix(16, 16);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const edge = Math.min(x, y, 15 - x, 15 - y);
        const n = U.hash2(x >> 1, y >> 1, 77);
        if (edge === 0 && (n < 0.35 || f > 0)) continue;
        if (f === 2 && (edge < 3 || n < 0.4)) continue;
        if (f === 1 && edge < 2 && n < 0.6) continue;
        p.set(x, y, edge <= 1 ? 'bl3' : (x * 3 + y * 5) % 17 === 0 ? 'wh0' : (x + y * 2) % 11 === 0 ? 'bl3' : n > 0.8 ? 'bl5' : 'bl4');
      }
    }
    return p;
  }

  function windWheel(f) {
    const p = new Pix(22, 30);
    p.rect(10, 12, 2, 16, 'st2').rect(11, 12, 1, 16, 'st1').rect(7, 27, 8, 2, 'st2').rect(7, 27, 8, 1, 'st3');
    const a0 = (f * Math.PI) / 8;
    for (let b = 0; b < 4; b++) {
      const a = a0 + (b * Math.PI) / 2;
      for (let k = 2; k <= 9; k++) {
        const x = 10.5 + Math.cos(a) * k;
        const y = 10.5 + Math.sin(a) * k;
        p.set(x, y, 'au3');
        p.set(x + Math.cos(a + 1.3) * 1.2, y + Math.sin(a + 1.3) * 1.2, k > 4 ? 'sa5' : 'au2');
        if (k > 5) p.set(x + Math.cos(a + 1.3) * 2.4, y + Math.sin(a + 1.3) * 2.4, 'sa4');
      }
    }
    p.rect(10, 10, 2, 2, 'au4');
    return p.outline('ink');
  }

  function furniture() {
    const out = {};
    let p = new Pix(30, 20);
    p.rect(1, 2, 28, 9, 'br3').rect(1, 2, 28, 1, 'br4').rect(1, 10, 28, 2, 'br2').rect(3, 12, 3, 7, 'br2').rect(24, 12, 3, 7, 'br2').rect(26, 12, 1, 7, 'br1');
    for (let x = 6; x < 28; x += 7) p.rect(x, 3, 1, 7, 'br2');
    p.rect(8, 4, 5, 3, 'sa5').rect(9, 5, 3, 1, 'sa3').rect(18, 4, 3, 4, 're2').rect(18, 4, 3, 1, 're3');
    out.table = p.outline('ink');
    p = new Pix(12, 14);
    p.rect(1, 3, 10, 4, 'br3').rect(1, 3, 10, 1, 'br4').rect(2, 7, 2, 6, 'br2').rect(8, 7, 2, 6, 'br2');
    out.stool = p.outline('ink');
    p = new Pix(18, 32);
    p.rect(1, 1, 16, 5, 'br2').rect(1, 1, 16, 1, 'br3').rect(1, 6, 16, 22, 'sa5').rect(1, 14, 16, 14, 'bl2').rect(1, 14, 16, 2, 'bl3').rect(3, 7, 12, 5, 'wh0').rect(3, 11, 12, 1, 'sa4');
    p.rect(1, 28, 16, 3, 'br2').rect(1, 28, 16, 1, 'br3');
    for (let y = 17; y < 27; y += 4) for (let x = 3; x < 16; x += 4) p.set(x + ((y >> 2) & 1) * 2, y, 'bl1');
    out.bed = p.outline('ink');
    p = new Pix(34, 34);
    masonry(p, 1, 1, 32, 32, ['st2', 'st3', 'st3'], 'st1', 6, 5, 8);
    p.rect(0, 0, 34, 3, 'st4').rect(0, 2, 34, 1, 'st1');
    for (let y = 12; y < 33; y++) {
      for (let x = 7; x < 27; x++) {
        const dx = x - 16.5;
        if (y > 20 || dx * dx + (y - 21) * (y - 21) < 90) p.set(x, y, 'ink0');
      }
    }
    p.rect(9, 29, 16, 3, 'br1').rect(11, 28, 5, 2, 'br2').rect(17, 28, 6, 2, 'br2');
    out.hearth = p.outline('ink');
    p = new Pix(16, 22);
    p.rect(0, 4, 16, 17, 'br2').rect(0, 4, 16, 3, 'br3').rect(0, 4, 16, 1, 'br4').rect(0, 7, 16, 1, 'br1');
    for (let x = 3; x < 16; x += 5) p.rect(x, 8, 1, 13, 'br1');
    out.counter = p;
    p = new Pix(16, 14);
    p.rect(0, 5, 16, 2, 'br3').rect(0, 6, 16, 1, 'br1').rect(0, 12, 16, 2, 'br3').rect(0, 13, 16, 1, 'br1');
    const bottles = ['wa3', 're3', 'au3', 'vi3', 'gr4', 'bl3'];
    for (let i = 0; i < 5; i++) {
      p.rect(1 + i * 3, 2, 2, 3, bottles[i]).set(1 + i * 3, 1, 'sa5');
      p.rect(2 + i * 3, 9, 2, 3, bottles[(i + 3) % 6]).set(2 + i * 3, 8, 'sa5');
    }
    out.shelf = p;
    p = new Pix(14, 18);
    ball(p, 7, 5, 6, 5, ['gr1', 'gr2', 'gr3', 'gr4'], 1);
    p.rect(3, 10, 8, 7, 're1').rect(3, 10, 8, 1, 're2').rect(9, 11, 2, 6, 're0').rect(4, 16, 6, 1, 're0');
    out.plant = p.outline('ink');
    return out;
  }

  G.art.add(function buildProps() {
    G.spr.props = {};
    const GREEN = ['gr0', 'gr1', 'gr2', 'gr3', 'gr4'];
    const DEEP = ['ink1', 'gr0', 'gr1', 'gr2', 'gr3'];
    const GOLD = ['br1', 'au0', 'au1', 'au2', 'au3'];
    const RUST = ['re0', 're1', 're2', 're3', 're4'];
    const treeBox = { box: [-5, -6, 10, 7], shadow: [15, 7], ay: 45 };
    reg('tree1', tree(11, GREEN), treeBox);
    reg('tree2', tree(23, GREEN), treeBox);
    reg('tree3', tree(37, GREEN), treeBox);
    reg('treeGold', tree(41, GOLD), treeBox);
    reg('treeRust', tree(43, RUST), treeBox);
    reg('dtree1', tree(51, DEEP, ['ink1', 'br1', 'br2']), treeBox);
    reg('dtree2', tree(53, DEEP, ['ink1', 'br1', 'br2']), treeBox);
    reg('dtree3', tree(59, DEEP, ['ink1', 'br1', 'br2']), treeBox);
    reg('pine1', pine(3, ['wa0', 'gr1', 'gr2', 'gr3']), { box: [-4, -6, 8, 7], shadow: [11, 6], ay: 50 });
    reg('pine2', pine(4, ['ink1', 'gr0', 'gr1', 'gr2']), { box: [-4, -6, 8, 7], shadow: [11, 6], ay: 50 });
    reg('deadtree', deadTree(5), { box: [-4, -5, 8, 6], shadow: [9, 4], ay: 42 });
    reg('deadtree2', deadTree(8), { box: [-4, -5, 8, 6], shadow: [9, 4], ay: 42 });
    reg('bush', bush(1, ['gr1', 'gr2', 'gr3', 'gr4']), { box: [-7, -7, 14, 8], shadow: [9, 4] });
    reg('bushBerry', bush(2, ['gr1', 'gr2', 'gr3', 'gr4'], 're3'), { box: [-7, -7, 14, 8], shadow: [9, 4] });
    reg('bushDark', bush(3, ['gr0', 'gr1', 'gr2', 'gr3'], 'vi4'), { box: [-7, -7, 14, 8], shadow: [9, 4] });
    reg('rock', rock(14, 11, ['st1', 'st2', 'st3', 'st4'], 1), { box: [-7, -7, 14, 8], shadow: [8, 3] });
    reg('rock2', rock(11, 9, ['st1', 'st2', 'st3', 'st4'], 2), { box: [-5, -6, 10, 7], shadow: [6, 3] });
    reg('boulder', rock(26, 20, ['st0', 'st1', 'st2', 'st3', 'st4'], 3), { box: [-12, -11, 24, 12], shadow: [15, 5] });
    reg('rockMoss', rock(14, 11, ['gr1', 'st2', 'st3', 'gr3'], 4), { box: [-7, -7, 14, 8], shadow: [8, 3] });
    reg('grass', [tallGrass(0), tallGrass(1), tallGrass(0), tallGrass(2)], { ay: 13 });
    reg('pillar', pillar(44, false, 1), { box: [-7, -8, 14, 9], shadow: [10, 4] });
    reg('pillarBroken', pillar(26, true, 2), { box: [-7, -8, 14, 9], shadow: [10, 4] });
    reg('pillarStub', pillar(15, true, 3), { box: [-7, -8, 14, 9], shadow: [10, 4] });
    reg('pillarDark', pillar(44, false, 4, ['ink2', 'st0', 'st1', 'st2', 'st3']), { box: [-7, -8, 14, 9], shadow: [10, 4] });
    reg('pillarBlue', pillar(44, false, 5, ['st0', 'st1', 'st2', 'st3', 'st4']), { box: [-7, -8, 14, 9], shadow: [10, 4] });
    reg('statue', G.sprite(STATUE, Object.assign({ a: 'au1', L: 'st1', h: 'st3' }, ST)).pad(1).outline('ink'), { box: [-8, -8, 16, 9], shadow: [11, 4] });
    reg('statueLit', G.sprite(STATUE, Object.assign({ a: 'au2', L: 'au4', h: 'st3' }, ST)).pad(1).outline('ink'), { box: [-8, -8, 16, 9], shadow: [11, 4] });
    reg('stele', G.sprite(STELE, Object.assign({ g: 'wa4' }, ST)).pad(1).outline('ink'), { box: [-6, -6, 12, 7], shadow: [8, 3] });
    reg('steleRead', G.sprite(STELE, Object.assign({ g: 'st2' }, ST)).pad(1).outline('ink'), { box: [-6, -6, 12, 7], shadow: [8, 3] });
    reg('lamp', lampPost(false), { box: [-5, -6, 10, 7], shadow: [7, 3] });
    reg('lampLit', lampPost(true), { box: [-5, -6, 10, 7], shadow: [7, 3] });
    reg('wardlamp', wardlamp(false), { box: [-21, -14, 42, 15], shadow: [26, 7] });
    reg('wardlampLit', wardlamp(true), { box: [-21, -14, 42, 15], shadow: [26, 7] });
    reg('chest', G.sprite(CHEST.closed, WOOD).pad(1).outline('ink'), { box: [-8, -9, 16, 10], shadow: [9, 3] });
    reg('chestOpen', G.sprite(CHEST.open, WOOD).pad(1).outline('ink'), { box: [-8, -9, 16, 10], shadow: [9, 3] });
    reg('pot', G.sprite(POT, { 2: 'br2', 3: 'br3', 4: 'br4', 5: 'br5' }).pad(1).outline('ink'), { box: [-5, -6, 10, 7], shadow: [6, 2] });
    reg('barrel', G.sprite(BARREL, WOOD).pad(1).outline('ink'), { box: [-6, -7, 12, 8], shadow: [7, 3] });
    reg('crate', G.sprite(CRATE, WOOD).pad(1).outline('ink'), { box: [-7, -8, 14, 9], shadow: [8, 3] });
    reg('sign', G.sprite(SIGN, WOOD).pad(1).outline('ink'), { box: [-6, -5, 12, 6], shadow: [6, 2] });
    reg('brazier', G.sprite(BRAZIER, IRON).pad(1).outline('ink'), { box: [-7, -7, 14, 8], shadow: [8, 3] });
    reg('block', G.sprite(BLOCK, ST).pad(1).outline('ink'), { box: [-8, -15, 16, 16], ay: 18 });
    reg('blockSa', G.sprite(BLOCK, SA).pad(1).outline('ink'), { box: [-8, -15, 16, 16], ay: 18 });
    reg('plate', G.sprite(PLATE, ST), { ay: 12, flat: true });
    reg('plateDown', G.sprite(PLATE, { 4: 'st2', 3: 'st1', 2: 'st0' }), { ay: 12, flat: true });
    reg('bramble', G.sprite(BRAMBLE, { g: 'gr1', G: 'gr2', d: 'gr0', t: 'sa4', r: 're2' }).pad(1).outline('ink'), { box: [-8, -13, 16, 14], ay: 16 });
    reg('crystal', G.sprite(CRYSTAL, { c: 're2', C: 're4', W: 'au4', d: 're1', s: 'st2', S: 'st3' }).pad(1).outline('ink'), { box: [-5, -6, 10, 7], shadow: [6, 2] });
    reg('crystalOff', G.sprite(CRYSTAL, { c: 'bl1', C: 'bl3', W: 'bl5', d: 'bl0', s: 'st2', S: 'st3' }).pad(1).outline('ink'), { box: [-5, -6, 10, 7], shadow: [6, 2] });
    reg('shroom', G.sprite(SHROOM, { c: 'wa3', C: 'wa4', W: 'wa5', w: 'sa5' }).pad(1).outline('ink1'), { box: null, ay: 8 });
    reg('shroomV', G.sprite(SHROOM, { c: 'vi3', C: 'vi4', W: 'vi5', w: 'sa5' }).pad(1).outline('ink1'), { box: null, ay: 8 });
    reg('torch', G.sprite(TORCH, IRON).pad(1).outline('ink'), { ay: 9, wall: true });
    reg('door', G.sprite(KEYHOLE_DOOR, Object.assign({ b: 'br2', B: 'br3', g: 'au2', k: 'ink' }, SA)), { ay: 15, box: [-8, -15, 16, 16] });
    reg('gate', G.sprite(GATE, Object.assign({ m: 'st2', M: 'st4', n: 'st0' }, SA)), { ay: 15, box: [-8, -15, 16, 16] });
    const books = { b: 'br2', B: 'br3', d: 'br0', r: 're1', R: 're2', w: 'sa4', g: 'gr2', G: 'gr3', v: 'vi2', V: 'vi3', u: 'bl1', U: 'bl2' };
    reg('bookshelf', G.sprite(BOOKSHELF, books), { ay: 17, wall: true });
    reg('banner', G.sprite(BANNER, { m: 'au1', a: 're1', A: 're2', d: 're0', g: 'au3' }), { ay: 15, wall: true });
    reg('bannerBlue', G.sprite(BANNER, { m: 'st3', a: 'bl1', A: 'bl2', d: 'bl0', g: 'wa5' }), { ay: 15, wall: true });
    reg('bannerGloam', G.sprite(BANNER, { m: 'au1', a: 'vi1', A: 'vi2', d: 'vi0', g: 'au2' }), { ay: 15, wall: true });
    reg('archOpen', doorway('open'), { ay: 31, ax: 10 });
    reg('archBlue', doorway('blue'), { ay: 31, ax: 10 });
    reg('archGold', doorway('gold'), { ay: 31, ax: 10 });
    reg('well', well(), { box: [-12, -12, 24, 13], shadow: [15, 5] });
    reg('stall', stall(), { box: [-19, -12, 38, 13], shadow: [21, 5] });
    reg('fenceH', fence('h'), { box: [-8, -6, 16, 6], ay: 13 });
    reg('fenceV', fence('v'), { box: [-2, -12, 4, 13], ay: 13 });
    reg('fencePost', fence('p'), { box: [-8, -6, 16, 6], ay: 13 });
    reg('ice', [iceFloe(0), iceFloe(1), iceFloe(2)], { ay: 15, flat: true });
    reg('wheel', [windWheel(0), windWheel(1), windWheel(2), windWheel(3)], { box: [-4, -5, 8, 6], shadow: [6, 2] });
    const f = furniture();
    reg('table', f.table, { box: [-14, -12, 28, 12], shadow: [15, 3] });
    reg('stool', f.stool, { box: [-5, -6, 10, 6] });
    reg('bed', f.bed, { box: [-8, -28, 16, 28] });
    reg('hearth', f.hearth, { box: [-16, -14, 32, 14], ay: 33 });
    reg('counter', f.counter, { box: [-8, -15, 16, 16], ay: 21 });
    reg('shelf', f.shelf, { ay: 13, wall: true });
    reg('plant', f.plant, { box: [-5, -6, 10, 6], shadow: [6, 2] });
    const cab = new Pix(11, 9);
    ball(cab, 5, 4, 5, 4, ['gr2', 'gr3', 'gr4', 'gr5'], 0.8);
    cab.set(5, 4, 'gr5').set(4, 5, 'gr2').set(7, 3, 'gr2');
    reg('cabbage', cab.outline('ink1'), { box: [-4, -4, 8, 5], ay: 9 });

    const cottage = (name, o) => {
      const pix = house(o);
      return reg(name, pix, {
        cells: [o.w, 4], ax: 2, ay: pix.h - 2, doorCell: o.door, big: true,
        chimney: [(o.chimney === undefined ? o.w * 16 - 22 : o.chimney) + 4, -74],
        windows: (o.windows || []).map((t) => [t * 16 + 8, -18]),
        doorLight: [o.door * 16 + 8, -10],
      });
    };
    cottage('houseRed', { w: 5, door: 2, windows: [0, 4], roof: ['re0', 're1', 're2', 're3'], seed: 1, lit: true, moss: true });
    cottage('houseSlate', { w: 5, door: 1, windows: [3], roof: ['ink2', 'st1', 'st2', 'st3'], seed: 2, lit: true, chimney: 8 });
    cottage('houseThatch', { w: 4, door: 1, windows: [3], roof: ['au0', 'au1', 'au2', 'au3'], seed: 3, lit: true });
    cottage('inn', { w: 7, door: 3, windows: [0, 1, 5, 6], roof: ['wa0', 'wa1', 'wa2', 'wa3'], seed: 4, lit: true, sign: 'moth', moss: true });
    cottage('smithy', { w: 5, door: 3, windows: [1], roof: ['ink2', 'st0', 'st1', 'st2'], seed: 5, lit: true, sign: 'anvil', chimney: 6 });
    cottage('archive', { w: 6, door: 2, windows: [0, 4, 5], roof: ['vi0', 'vi1', 'vi2', 'vi3'], seed: 6, lit: true, moss: true });
    reg('lamphouse', lamphouse(false), { cells: [3, 2], ax: 2, ay: 103, big: true, doorCell: 1 });
    reg('lamphouseLit', lamphouse(true), { cells: [3, 2], ax: 2, ay: 103, big: true, doorCell: 1 });
    reg('aqueduct', aqueduct(4, true), { ax: 0, ay: 86, big: true, piers: 4, span: 64 });
    reg('aqueductShort', aqueduct(2, false), { ax: 0, ay: 86, big: true, piers: 3, span: 64 });

    const FIRE = ['re2', 're3', 're4', 'au4'];
    const FROST = ['bl1', 'bl2', 'bl4', 'wh0'];
    const GLOAM = ['vi1', 'vi2', 'vi4', 'vi5'];
    const mk = (w, h, cols) => [0, 1, 2, 3, 4, 5].map((f) => flamePix(w, h, f * 1.05, cols).canvas());
    G.spr.flame = { s: mk(5, 8, FIRE), m: mk(9, 13, FIRE), l: mk(15, 22, FIRE), xl: mk(22, 32, FIRE), frost: mk(9, 13, FROST), gloam: mk(9, 13, GLOAM), gloamL: mk(15, 22, GLOAM) };
  });

  G.art.ball = ball;
  G.art.column = column;
  G.art.masonry = masonry;
})();
