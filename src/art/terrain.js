(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const U = G.U;

  // Terrain ids. The whole floor of a map is painted once, per pixel, into a single canvas ("baking").
  const T = (G.T = {
    NONE: 0, GRASS: 1, DIRT: 2, COBBLE: 3, SAND: 4, MOSS: 5, WATER: 6, SHALLOW: 7, CLIFF: 8, BRIDGE: 9,
    PAVE: 10, SOIL: 11, PIT: 12, WALL: 13, FLOOR: 14, TILE: 15, WOOD: 16, RUG: 17, STAIRS: 18, ROCK: 19,
  });

  // walk: 0 free, 1 solid, 2 water, 3 pit.  elev drives edge embossing (9 = tall, handled by shadows).
  const INFO = (G.TINFO = []);
  INFO[T.NONE] = { walk: 1, elev: 9 };
  INFO[T.GRASS] = { walk: 0, elev: 0, soft: 1, creep: 1 };
  INFO[T.DIRT] = { walk: 0, elev: -1, soft: 1 };
  INFO[T.COBBLE] = { walk: 0, elev: -1, over: 1 };
  INFO[T.SAND] = { walk: 0, elev: -1, soft: 1 };
  INFO[T.MOSS] = { walk: 0, elev: 0, soft: 1, creep: 1 };
  INFO[T.WATER] = { walk: 2, elev: -3, soft: 1 };
  INFO[T.SHALLOW] = { walk: 0, elev: -3, soft: 1 };
  INFO[T.CLIFF] = { walk: 1, elev: 9 };
  INFO[T.BRIDGE] = { walk: 0, elev: -1 };
  INFO[T.PAVE] = { walk: 0, elev: -1, over: 1 };
  INFO[T.SOIL] = { walk: 0, elev: -1 };
  INFO[T.PIT] = { walk: 3, elev: -5 };
  INFO[T.WALL] = { walk: 1, elev: 9 };
  INFO[T.FLOOR] = { walk: 0, elev: -1 };
  INFO[T.TILE] = { walk: 0, elev: -1 };
  INFO[T.WOOD] = { walk: 0, elev: -1 };
  INFO[T.RUG] = { walk: 0, elev: -1 };
  INFO[T.STAIRS] = { walk: 0, elev: -1 };
  INFO[T.ROCK] = { walk: 0, elev: -1, over: 1 };

  const c = {};
  const DARK = new Map();
  const LIGHT = new Map();

  function initColors() {
    if (c.ink) return;
    for (const k of Object.keys(G.PAL)) c[k] = G.u32(k);
    const below = { ink: 'ink0', st: 'ink2', sa: 'ink2', au: 'br0', gr: 'ink1', wa: 'ink1', br: 'ink0', re: 'ink1', vi: 'ink0', bl: 'ink1', sk: 'br1', ro: 're0', wh: 'sa5' };
    const above = { ink: 'st0', st: 'wh0', sa: 'wh0', au: 'wh0', gr: 'au4', wa: 'wh0', br: 'sa5', re: 'au4', vi: 'wh0', bl: 'wh0', sk: 'sa5', ro: 'sk3', wh: 'wh0' };
    for (const key of Object.keys(G.RAMPS)) {
      const n = G.RAMPS[key].length;
      for (let i = 0; i < n; i++) {
        DARK.set(c[key + i], i > 0 ? c[key + (i - 1)] : c[below[key]]);
        LIGHT.set(c[key + i], i < n - 1 ? c[key + (i + 1)] : c[above[key]]);
      }
    }
  }

  const darker = (v) => DARK.get(v) || v;
  const lighter = (v) => LIGHT.get(v) || v;

  // ---------------------------------------------------------------- wall & floor styles per region
  const WALLS = {
    ruin: { top: 'sa0', topHi: 'sa1', deep: 'ink1', cap: ['sa4', 'sa3', 'sa0'], blocks: ['sa2', 'sa2', 'sa3', 'sa1'], mortar: 'sa0', base: 'sa0', growth: ['gr1', 'gr2', 'gr3'], vines: 0.5 },
    cloister: { top: 'st0', topHi: 'st1', deep: 'ink1', cap: ['st4', 'st3', 'st0'], blocks: ['st2', 'st2', 'st3', 'st1'], mortar: 'st0', base: 'st0', growth: ['wa1', 'wa2', 'wa3'], vines: 0.15, damp: 1 },
    solenne: { top: 'ink1', topHi: 'ink2', deep: 'ink0', cap: ['au2', 'au1', 'ink0'], blocks: ['st0', 'st0', 'st1', 'ink2'], mortar: 'ink1', base: 'ink1', growth: ['vi0', 'vi1', 'vi2'], vines: 0.2, gilt: 1 },
    house: { top: 'br0', topHi: 'br1', deep: 'ink0', plaster: 1 },
    garden: { top: 'st1', topHi: 'st2', deep: 'st0', cap: ['st4', 'st3', 'st1'], blocks: ['st2', 'st3', 'st3', 'st2'], mortar: 'st1', base: 'st1', growth: ['gr2', 'gr3', 'gr4'], vines: 0.7 },
  };
  const FLOORS = {
    ruin: { a: 'st1', b: 'st2', gap: 'ink2', tileA: 'st2', tileB: 'sa1', inlay: 'au1' },
    cloister: { a: 'st1', b: 'wa1', gap: 'wa0', tileA: 'st2', tileB: 'wa1', inlay: 'wa3' },
    solenne: { a: 'st1', b: 'st0', gap: 'ink1', tileA: 'st1', tileB: 'vi0', inlay: 'au1' },
    house: { a: 'br2', b: 'br3', gap: 'br1', tileA: 'sa3', tileB: 'sa2', inlay: 'sa4' },
    garden: { a: 'st2', b: 'st3', gap: 'st1', tileA: 'st3', tileB: 'sa2', inlay: 'au1' },
  };
  const CLIFFS = {
    rock: { top: 'st1', topHi: 'st2', bands: ['st1', 'st2', 'st1', 'st0'], hi: 'st3', lip: 'st2', crack: 'ink2' },
    earth: { top: 'gr2', topHi: 'gr3', bands: ['br2', 'br3', 'br2', 'br1'], hi: 'gr4', lip: 'gr2', crack: 'br0' },
  };

  let W = null;

  // ---------------------------------------------------------------- painters (x, y in map pixels)
  const paint = [];

  paint[T.NONE] = () => c.ink0;

  paint[T.GRASS] = function (x, y) {
    const n = U.fbm(x / 52, y / 52, 11, 2);
    const b = U.bayer(x, y);
    if ((n - 0.57) * 5 > b) return c.gr2;
    if ((0.4 - n) * 4 > b) return c.gr4;
    return c.gr3;
  };

  paint[T.MOSS] = function (x, y) {
    const n = U.fbm(x / 40, y / 40, 23, 2);
    const b = U.bayer(x, y);
    if ((n - 0.6) * 5 > b) return c.gr0;
    if ((0.42 - n) * 5 > b) return c.gr2;
    return c.gr1;
  };

  paint[T.DIRT] = function (x, y) {
    const h = U.hash2(x, y, 3);
    if (h > 0.988) return c.sa4;
    if (h < 0.025) return c.sa2;
    const n = U.vnoise(x / 22, y / 22, 5);
    if ((n - 0.62) * 4 > U.bayer(x, y)) return c.sa2;
    return c.sa3;
  };

  paint[T.SAND] = function (x, y) {
    const n = U.vnoise(x / 30, y / 30, 31);
    const r = Math.sin(y * 0.9 + Math.sin(x * 0.13) * 2.2 + n * 7);
    if (r > 0.94) return c.sa3;
    const h = U.hash2(x, y, 9);
    if (h > 0.992) return c.wh0;
    if ((n - 0.66) * 4 > U.bayer(x, y)) return c.sa5;
    return c.sa4;
  };

  paint[T.SOIL] = function (x, y) {
    const r = (y + ((U.vnoise(x / 14, y / 30, 4) * 2) | 0)) % 5;
    if (r === 0) return c.br1;
    if (r === 1) return c.br3;
    return U.hash2(x, y, 6) < 0.05 ? c.br3 : c.br2;
  };

  // Rounded stones via a jittered-grid Voronoi; `size` and the three tones come from the caller.
  function stones(x, y, size, seed, tones, gap, squash) {
    const gx = Math.floor(x / size);
    const gy = Math.floor(y / size);
    let d1 = 1e9;
    let d2 = 1e9;
    let id = 0;
    let ox = 0;
    let oy = 0;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const hx = U.hash2(gx + i, gy + j, seed);
        const hy = U.hash2(gx + i, gy + j, seed + 1);
        const dx = x - ((gx + i) * size + 1 + hx * (size - 2));
        const dy = (y - ((gy + j) * size + 1 + hy * (size - 2))) * squash;
        const d = Math.max(Math.abs(dx), Math.abs(dy)) * 0.55 + Math.sqrt(dx * dx + dy * dy) * 0.45;
        if (d < d1) {
          d2 = d1;
          d1 = d;
          id = hx;
          ox = dx;
          oy = dy;
        } else if (d < d2) d2 = d;
      }
    }
    const edge = d2 - d1;
    if (edge < 1.1) return gap;
    const tone = tones[(id * tones.length) | 0];
    if (edge < 2.3) return ox + oy > 0 ? darker(tone) : lighter(tone);
    return tone;
  }

  paint[T.COBBLE] = (x, y) => stones(x, y, 8, 21, [c.st3, c.st3, c.st4, c.sa3, c.st2], c.st1, 1.2);
  paint[T.ROCK] = function (x, y) {
    const n = U.fbm(x / 26, y / 26, 61, 2);
    const b = U.bayer(x, y);
    if ((n - 0.6) * 5 > b) return c.st1;
    if ((0.38 - n) * 5 > b) return c.st3;
    return U.hash2(x, y, 62) > 0.99 ? c.st3 : c.st2;
  };

  paint[T.PAVE] = function (x, y) {
    const row = Math.floor(y / 12);
    const xx = x + (row & 1) * 11 + ((U.hash2(row, 0, 41) * 8) | 0);
    const col = Math.floor(xx / 22);
    const lx = xx - col * 22;
    const ly = y - row * 12;
    if (ly === 11 || lx === 21) return c.st1;
    const h = U.hash2(col, row, 43);
    const tone = h < 0.25 ? c.st2 : h < 0.8 ? c.st3 : c.sa3;
    if (ly === 0 || lx === 0) return lighter(tone);
    if (ly === 10 || lx === 20) return darker(tone);
    const n = U.vnoise(x / 18, y / 18, 44);
    if ((n - 0.7) * 6 > U.bayer(x, y)) return c.gr2;
    return tone;
  };

  paint[T.BRIDGE] = function (x, y) {
    const cx = x >> 4;
    const cy = y >> 4;
    const wet = (t) => t === T.WATER || t === T.SHALLOW || t === T.PIT;
    const horiz = wet(cellAt(cx, cy - 1)) || wet(cellAt(cx, cy + 1));
    const u = horiz ? x : y;
    const v = horiz ? y & 15 : x & 15;
    if (v === 0 || v === 15) return c.br1;
    if (v === 1 || v === 14) return (u & 7) < 2 ? c.br4 : c.br2;
    const plank = u % 5;
    if (plank === 4) return c.br1;
    const tone = U.hash2(Math.floor(u / 5), horiz ? cy : cx, 51) < 0.3 ? c.br2 : c.br3;
    if (plank === 0) return lighter(tone);
    return U.hash2(x, y, 52) < 0.04 ? darker(tone) : tone;
  };

  paint[T.WOOD] = function (x, y) {
    const row = Math.floor(y / 6);
    const ly = y - row * 6;
    if (ly === 5) return c.br1;
    const xx = x + ((U.hash2(row, 7, 71) * 40) | 0);
    const len = 28;
    const col = Math.floor(xx / len);
    if (xx - col * len === len - 1) return c.br1;
    const h = U.hash2(col, row, 72);
    const tone = h < 0.3 ? c.br2 : h < 0.85 ? c.br3 : c.br4;
    if (ly === 0) return lighter(tone);
    return U.hash2(xx >> 2, y, 73) < 0.06 ? darker(tone) : tone;
  };

  paint[T.RUG] = function (x, y) {
    const cx = x >> 4;
    const cy = y >> 4;
    const lx = x & 15;
    const ly = y & 15;
    const out = (dx, dy) => cellAt(cx + dx, cy + dy) !== T.RUG;
    let d = 99;
    if (out(-1, 0)) d = Math.min(d, lx);
    if (out(1, 0)) d = Math.min(d, 15 - lx);
    if (out(0, -1)) d = Math.min(d, ly);
    if (out(0, 1)) d = Math.min(d, 15 - ly);
    if (d === 0) return (x + y) & 1 ? c.au2 : c.re0;
    if (d === 1) return c.re0;
    if (d === 2 || d === 3) return c.au2;
    if (d === 4) return c.re0;
    const k = (Math.abs(((x + y) % 12) - 6) + Math.abs(((x - y + 1200) % 12) - 6)) | 0;
    if (k === 6) return c.au1;
    if (k === 2 || k === 10) return c.re2;
    return c.re1;
  };

  paint[T.STAIRS] = function (x, y) {
    const st = W.floorStyle;
    const ly = y % 4;
    if (ly === 0) return lighter(c[st.b]);
    if (ly === 3) return c[st.gap];
    const lx = x & 15;
    if (lx === 0 || lx === 15) return c[st.gap];
    return c[st.b];
  };

  paint[T.FLOOR] = function (x, y) {
    const st = W.floorStyle;
    if (W.theme.floor === 'house') return paint[T.WOOD](x, y);
    const row = Math.floor(y / 16);
    const xx = x + (row & 1) * 8;
    const col = Math.floor(xx / 16);
    const lx = xx - col * 16;
    const ly = y - row * 16;
    if (ly === 15 || lx === 15) return c[st.gap];
    const h = U.hash2(col, row, 81);
    const tone = h < 0.55 ? c[st.a] : c[st.b];
    if ((ly === 0 || lx === 0) && h > 0.3) return lighter(tone);
    const n = U.vnoise(x / 13, y / 13, 82);
    if ((n - 0.8) * 6 > U.bayer(x, y)) return tone === c[st.a] ? c[st.b] : c[st.a];
    return tone;
  };

  paint[T.TILE] = function (x, y) {
    const st = W.floorStyle;
    const lx = x & 15;
    const ly = y & 15;
    if (lx === 15 || ly === 15) return c[st.gap];
    const d = Math.abs(lx - 7) + Math.abs(ly - 7);
    if (d === 5) return c[st.inlay];
    if (d < 5) return d === 0 ? c[st.inlay] : c[st.tileB];
    if (lx === 0 || ly === 0) return lighter(c[st.tileA]);
    return c[st.tileA];
  };

  // Chasms: a strip of visible far wall under the northern rim, then dithered darkness.
  paint[T.PIT] = function (x, y, i) {
    let k = 1;
    while (k <= 10 && y - k >= 0 && W.tp[i - k * W.pw] === T.PIT) k++;
    if (k <= 7) {
      if (k === 1) return c.ink0;
      const band = (y - k + ((U.hash2(x >> 3, 0, 91) * 3) | 0)) % 4 === 0;
      const tone = W.theme.sky ? c.st1 : c.st0;
      return band || (x + ((y - k) >> 2) * 5) % 9 === 0 ? darker(tone) : tone;
    }
    if (W.theme.sky) {
      const n = U.fbm(x / 34, y / 20, 92, 2);
      const b = U.bayer(x, y);
      if ((n - 0.55) * 4 > b) return c.bl0;
      if ((n - 0.4) * 4 > b) return c.ink2;
      return c.ink1;
    }
    return (k - 7) / 4 > U.bayer(x, y) ? c.ink0 : c.ink1;
  };

  function wallTop(x, y, cx, cy, st) {
    const lx = x & 15;
    const ly = y & 15;
    const open = (dx, dy) => {
      const t = cellAt(cx + dx, cy + dy);
      return t !== T.WALL && t !== T.NONE && t !== T.CLIFF;
    };
    const face = (dx, dy) => W.faceD[(cy + dy) * W.w + cx + dx] > 0;
    if (ly >= 14 && cy + 1 < W.h && face(0, 1)) return ly === 15 ? c[st.topHi] : lighter(c[st.topHi]);
    if (ly <= 1 && cy > 0 && open(0, -1)) return ly === 0 ? c.ink0 : c[st.topHi];
    if (lx <= 1 && cx > 0 && open(-1, 0)) return lx === 0 ? c.ink0 : c[st.topHi];
    if (lx >= 14 && cx + 1 < W.w && open(1, 0)) return lx === 15 ? c.ink0 : c[st.topHi];
    if (W.deep[cy * W.w + cx]) return c[st.deep];
    return U.hash2(x >> 1, y >> 1, 95) < 0.06 ? c[st.topHi] : c[st.top];
  }

  paint[T.WALL] = function (x, y) {
    const cx = x >> 4;
    const cy = y >> 4;
    const st = W.wallStyle;
    const d = W.faceD[cy * W.w + cx];
    if (!d) return wallTop(x, y, cx, cy, st);
    const ly = y & 15;
    const tall = d === 2 || (cy > 0 && W.faceD[(cy - 1) * W.w + cx] === 2);
    const v = d === 2 || !tall ? ly : 16 + ly;
    const height = tall ? 32 : 16;
    if (st.plaster) {
      if (v < 2) return v === 0 ? c.br2 : c.br1;
      if (v >= height - 9) {
        if (v === height - 9) return c.br4;
        if (v === height - 1) return c.br0;
        return x % 6 === 5 ? c.br1 : U.hash2(Math.floor(x / 6), 3, 96) < 0.4 ? c.br2 : c.br3;
      }
      if (x % 48 < 3) return x % 48 === 0 ? c.br3 : c.br2;
      const n = U.vnoise(x / 15, y / 15, 97);
      if ((n - 0.7) * 6 > U.bayer(x, y)) return c.sa3;
      return v === 2 ? c.sa3 : c.sa4;
    }
    if (v < 3) return c[st.cap[v]];
    if (v >= height - 2) return v === height - 1 ? c.ink0 : c[st.base];
    const bv = v - 3;
    const row = Math.floor(bv / 7) + cy * 5;
    const within = bv % 7;
    if (within === 6) return c[st.mortar];
    const xx = x + (row & 1) * 8 + ((U.hash2(row, 1, 98) * 5) | 0);
    const col = Math.floor(xx / 16);
    if (xx - col * 16 === 15) return c[st.mortar];
    const h = U.hash2(col, row, 99);
    let tone = c[st.blocks[(h * st.blocks.length) | 0]];
    if (st.gilt && h > 0.93 && within > 1 && within < 5) return (x + bv) % 3 === 0 ? c.au1 : tone;
    if (within === 0) tone = lighter(tone);
    else if (within === 5) tone = darker(tone);
    // Growth creeps up from the floor and down from the cap.
    const n = U.fbm(x / 17, y / 23, 100, 2);
    const fromBase = (height - v) / height;
    const b = U.bayer(x, y);
    if ((n - 0.3 - fromBase * 0.5) * 3 * st.vines > b) return c[st.growth[1]];
    if (st.vines > 0.3) {
      const strand = U.hash2(x, cy * 7 + 5, 101);
      if (strand < 0.09 && v < 3 + strand * 240 + 4) return (v + x) % 3 === 0 ? c[st.growth[2]] : c[st.growth[1]];
    }
    if (st.damp && U.hash2(x, 7, 102) < 0.07 && n > 0.45) return darker(tone);
    return tone;
  };

  paint[T.CLIFF] = function (x, y) {
    const cx = x >> 4;
    const cy = y >> 4;
    const st = W.cliffStyle;
    const d = W.faceD[cy * W.w + cx];
    if (!d) {
      const ly = y & 15;
      if (ly >= 14 && cy + 1 < W.h && W.faceD[(cy + 1) * W.w + cx] > 0) return c[st.hi];
      if (st === CLIFFS.earth) return paint[T.GRASS](x, y);
      const n = U.fbm(x / 30, y / 30, 111, 2);
      if ((n - 0.58) * 5 > U.bayer(x, y)) return c[st.topHi];
      return c[st.top];
    }
    const ly = y & 15;
    const tall = d === 2 || (cy > 0 && W.faceD[(cy - 1) * W.w + cx] === 2);
    const v = d === 2 || !tall ? ly : 16 + ly;
    const height = tall ? 32 : 16;
    if (v === 0) return c[st.hi];
    if (v === 1) return c[st.lip];
    if (v === 2) return c[st.crack];
    if (v >= height - 2) return v === height - 1 ? c.ink0 : c[st.crack];
    const wob = (U.vnoise(x / 13, cy * 3.7, 112) * 5) | 0;
    const column = U.hash2(x >> 1, cy * 31 + ((v + wob) >> 4), 113);
    let tone = c[st.bands[0]];
    if (column < 0.22) tone = c[st.bands[3]];
    else if (column > 0.8) tone = c[st.bands[1]];
    const strata = (v + wob) % 9;
    if (strata === 8) return c[st.bands[3]];
    if (strata === 0) return lighter(tone);
    return tone;
  };

  paint[T.WATER] = () => 0;
  paint[T.SHALLOW] = (x, y) => ((x + y) & 1 ? (U.hash2(x >> 1, y >> 1, 122) > 0.93 ? c.wa5 : c.wa3) : U.vnoise(x / 7, y / 7, 121) > 0.62 ? c.wa4 : 0);

  // ---------------------------------------------------------------- ground details ("stamps")
  const STAMPS = {
    tuft1: [['L.L', '.L.'], { L: 'gr4' }],
    tuft2: [['L..', 'L.L', '.L.'], { L: 'gr4' }],
    tuft3: [['D.D', '.D.'], { D: 'gr2' }],
    tuft4: [['.L.L.', 'L.L.L', '.D.D.'], { L: 'gr4', D: 'gr2' }],
    tuft5: [['L.L', '.D.'], { L: 'gr5', D: 'gr2' }],
    mtuft1: [['L.L', '.L.'], { L: 'gr2' }],
    mtuft2: [['.L.L.', 'L.L.L', '.D.D.'], { L: 'gr2', D: 'gr0' }],
    mtuft3: [['L..', 'L.L', '.L.'], { L: 'gr3' }],
    flowerW: [['.w.', 'wyw', '.w.'], { w: 'wh0', y: 'au3' }],
    flowerR: [['.r.', 'ryr', '.r.'], { r: 'ro1', y: 'au4' }],
    flowerY: [['y.y', '.L.'], { y: 'au3', L: 'gr4' }],
    flowerB: [['b.', 'bb', '.D'], { b: 'bl3', D: 'gr2' }],
    flowerV: [['.v.', 'vyv', '.v.'], { v: 'vi4', y: 'au4' }],
    clover: [['.L.', 'L.L'], { L: 'gr5' }],
    pebble1: [['.hh.', 'hsss', '.dd.'], { h: 'st4', s: 'st3', d: '-' }],
    pebble2: [['hs', 'sd'], { h: 'st4', s: 'st3', d: '-' }],
    pebble3: [['.h.', 'hss', '.-.'], { h: 'sa5', s: 'sa4', '-': '-' }],
    leaf1: [['o.', 'oo'], { o: 'au2' }],
    leaf2: [['.r', 'r.'], { r: 're2' }],
    leaf3: [['bb'], { b: 'br3' }],
    leaf4: [['.o', 'o.'], { o: 'au1' }],
    twig: [['b...', '.bb.', '...b'], { b: 'br2' }],
    shroom: [['rr', '.w'], { r: 're2', w: 'sa5' }],
    crack1: [['-...', '.-..', '.--.', '...-'], { '-': '-' }],
    crack2: [['..-', '.-.', '-..', '-..'], { '-': '-' }],
    crack3: [['-.-..', '.-.--'], { '-': '-' }],
    rubble: [['.hs.', 'hssd', '.dd.'], { h: 'st3', s: 'st2', d: '-' }],
    page: [['ww.', 'wWw', '.ww'], { w: 'sa5', W: 'sa4' }],
    page2: [['.w', 'wW', 'w.'], { w: 'sa5', W: 'sa3' }],
    puddle: [['.ppp.', 'pPPPp', '.ppp.'], { p: 'wa1', P: 'wa2' }],
    sprig: [['g.g', '.g.'], { g: 'gr3' }],
    sprig2: [['g..', 'g.g', '.g.'], { g: 'gr2' }],
    knot: [['.-.', '-.-', '.-.'], { '-': '-' }],
    shell: [['.w', 'ww'], { w: 'wh0' }],
    vein: [['v...', '.vv.', '...v', '..v.'], { v: 'vi2' }],
    glyphSun: [['..a..', '.a.a.', 'a.+.a', '.a.a.', '..a..'], { a: 'au1', '+': 'au2' }],
    glyphLamp: [['.aaa.', 'a...a', 'a.+.a', '.aaa.', '..a..'], { a: 'au1', '+': 'au2' }],
    glyphWave: [['a...a', '.a.a.', '..+..'], { a: 'au1', '+': 'au2' }],
    reed: [['.g.', 'g.g', 'g.g', '.g.'], { g: 'gr3' }],
    lily: [['.gg.', 'gggg', '.gg.'], { g: 'gr3' }],
    lilyF: [['.gg.', 'grgg', '.gg.'], { g: 'gr3', r: 'ro2' }],
  };

  // [stamp, chance per cell]; several may land in one cell.
  const SCATTER = {};
  SCATTER[T.GRASS] = [['tuft1', 0.5], ['tuft2', 0.3], ['tuft3', 0.35], ['tuft4', 0.14], ['tuft5', 0.12], ['clover', 0.06], ['flowerW', 0.035], ['flowerY', 0.05], ['flowerR', 0.02], ['flowerB', 0.02], ['pebble2', 0.02]];
  SCATTER[T.MOSS] = [['mtuft1', 0.5], ['mtuft2', 0.18], ['mtuft3', 0.1], ['leaf1', 0.04], ['leaf2', 0.015], ['leaf3', 0.08], ['leaf4', 0.05], ['twig', 0.05], ['shroom', 0.012], ['flowerV', 0.01]];
  SCATTER[T.DIRT] = [['pebble3', 0.07], ['pebble2', 0.04], ['sprig', 0.04], ['crack3', 0.03]];
  SCATTER[T.SAND] = [['shell', 0.04], ['pebble1', 0.03], ['pebble3', 0.05]];
  SCATTER[T.COBBLE] = [['sprig', 0.07], ['sprig2', 0.04]];
  SCATTER[T.PAVE] = [['crack1', 0.07], ['crack2', 0.06], ['sprig', 0.12], ['sprig2', 0.08], ['glyphSun', 0.012], ['glyphLamp', 0.012]];
  SCATTER[T.ROCK] = [['crack1', 0.06], ['crack2', 0.05], ['crack3', 0.05], ['pebble1', 0.05], ['pebble2', 0.06], ['sprig2', 0.02]];
  SCATTER[T.WOOD] = [['knot', 0.05]];
  SCATTER[T.SHALLOW] = [['reed', 0.06], ['lily', 0.05], ['lilyF', 0.02]];
  const FLOOR_SCATTER = {
    ruin: [['crack1', 0.06], ['crack2', 0.05], ['crack3', 0.04], ['rubble', 0.035], ['page', 0.03], ['page2', 0.03], ['sprig2', 0.05], ['leaf3', 0.03]],
    cloister: [['crack1', 0.04], ['crack2', 0.04], ['puddle', 0.06], ['rubble', 0.02]],
    solenne: [['crack1', 0.05], ['crack3', 0.04], ['vein', 0.05], ['rubble', 0.02]],
    garden: [['crack1', 0.04], ['sprig', 0.1], ['sprig2', 0.06], ['leaf1', 0.03]],
    house: [['knot', 0.05]],
  };

  const stampPix = {};
  function stamp(name) {
    let s = stampPix[name];
    if (!s) {
      const [rows, legend] = STAMPS[name];
      s = stampPix[name] = { w: rows[0].length, h: rows.length, px: [] };
      for (let y = 0; y < rows.length; y++) {
        for (let x = 0; x < rows[y].length; x++) {
          const ch = rows[y][x];
          if (ch === '.') continue;
          const col = legend[ch];
          s.px.push([x, y, col === '-' ? -1 : c[col]]);
        }
      }
    }
    return s;
  }

  function cellAt(cx, cy) {
    if (cx < 0 || cy < 0 || cx >= W.w || cy >= W.h) return T.NONE;
    return W.cells[cy * W.w + cx];
  }

  // ---------------------------------------------------------------- the bake
  // world: { w, h, cells:Uint8Array, theme:{wall,floor,cliff,sky}, seed, shadows:[{x,y,rx,ry}] }
  G.bakeGround = function (world) {
    initColors();
    W = world;
    const w = W.w;
    const h = W.h;
    const pw = (W.pw = w * 16);
    const ph = (W.ph = h * 16);
    const cells = W.cells;
    const seed = W.seed || 1;
    W.wallStyle = WALLS[W.theme.wall || 'ruin'];
    W.floorStyle = FLOORS[W.theme.floor || 'ruin'];
    W.cliffStyle = CLIFFS[W.theme.cliff || 'rock'];

    const tallCell = (t) => t === T.WALL || t === T.CLIFF;
    const closed = (t) => t === T.WALL || t === T.CLIFF || t === T.NONE;
    const faceD = (W.faceD = new Uint8Array(w * h));
    const deep = (W.deep = new Uint8Array(w * h));
    for (let cy = 0; cy < h; cy++) {
      for (let cx = 0; cx < w; cx++) {
        const t = cells[cy * w + cx];
        if (!tallCell(t)) continue;
        if (cy + 1 < h && !closed(cells[(cy + 1) * w + cx])) faceD[cy * w + cx] = 1;
        else if (cy + 2 < h && cells[(cy + 1) * w + cx] === t && !closed(cells[(cy + 2) * w + cx])) faceD[cy * w + cx] = 2;
        let all = 1;
        for (let j = -1; j <= 1 && all; j++) for (let i = -1; i <= 1; i++) if (!closed(cellAt(cx + i, cy + j))) all = 0;
        deep[cy * w + cx] = all;
      }
    }

    // Per-pixel terrain with organic, noise-displaced borders between soft materials.
    const tp = (W.tp = new Uint8Array(pw * ph));
    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        let t = cells[(y >> 4) * w + (x >> 4)];
        const info = INFO[t];
        if (info.soft || info.over) {
          const nx = x + Math.round((U.vnoise(x / 9, y / 9, seed + 1) - 0.5) * 7);
          const ny = y + Math.round((U.vnoise(x / 9, y / 9, seed + 2) - 0.5) * 7);
          if (nx >= 0 && ny >= 0 && nx < pw && ny < ph) {
            const t1 = cells[(ny >> 4) * w + (nx >> 4)];
            if (t1 !== t) {
              const i1 = INFO[t1];
              if ((info.soft && i1.soft) || (info.over && i1.creep)) t = t1;
            }
          }
        }
        tp[y * pw + x] = t;
      }
    }

    const out = new Uint32Array(pw * ph);
    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        const i = y * pw + x;
        out[i] = paint[tp[i]](x, y, i);
      }
    }

    // Embossed edges, shorelines and cast shadows.
    const elevOf = (t) => INFO[t].elev;
    const wet = (t) => t === T.WATER || t === T.SHALLOW;
    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        const i = y * pw + x;
        const t = tp[i];
        const e = elevOf(t);
        if (e >= 9) continue;
        const tu = y > 0 ? tp[i - pw] : t;
        const td = y < ph - 1 ? tp[i + pw] : t;
        const tl = x > 0 ? tp[i - 1] : t;
        const tr = x < pw - 1 ? tp[i + 1] : t;
        if (wet(t)) {
          const tu2 = y > 1 ? tp[i - 2 * pw] : t;
          if (!wet(tu)) out[i] = c.wa0;
          else if (!wet(tu2)) out[i] = c.wa1;
          else if (!wet(td) || !wet(tl) || !wet(tr)) {
            if (U.hash2(x >> 1, y >> 1, 7) > 0.3) out[i] = c.wa4;
          } else if (t === T.WATER) {
            let near = 0;
            for (let k = 2; k <= 5 && !near; k++) {
              if ((y + k < ph && !wet(tp[i + k * pw])) || (x >= k && !wet(tp[i - k])) || (x + k < pw && !wet(tp[i + k])) || (y >= k + 1 && !wet(tp[i - (k + 1) * pw]))) near = k;
            }
            if (near && (6 - near) / 6 > U.bayer(x, y)) out[i] = c.wa3;
          }
          continue;
        }
        if (t === T.PIT) continue;
        let v = out[i];
        const eu = elevOf(tu);
        const ed = elevOf(td);
        const el = elevOf(tl);
        const er = elevOf(tr);
        if (tu !== t && eu < 9 && eu > e) v = darker(v);
        else if (tu !== t && eu < e) v = lighter(v);
        else if (td !== t && ed < e) v = darker(v);
        else if (tl !== t && el < 9 && el < e) v = lighter(v);
        else if (tr !== t && er < e) v = darker(v);
        else if (tl !== t && el < 9 && el > e) v = darker(v);
        let s = 0;
        for (let k = 1; k <= 6; k++) {
          if (y - k < 0) break;
          if (elevOf(tp[i - k * pw]) >= 9) {
            s = (7 - k) / 7;
            break;
          }
        }
        for (let k = 1; k <= 4; k++) {
          if (x - k < 0) break;
          if (elevOf(tp[i - k]) >= 9) {
            s = Math.max(s, (5 - k) / 7);
            break;
          }
        }
        if (s > 0.8) v = darker(darker(v));
        else if (s > U.bayer(x, y)) v = darker(v);
        out[i] = v;
      }
    }

    // Scatter small details so no two tiles look alike.
    const rng = U.rng(seed * 7919 + 13);
    for (let cy = 0; cy < h; cy++) {
      for (let cx = 0; cx < w; cx++) {
        const t = cells[cy * w + cx];
        const list = t === T.FLOOR || t === T.TILE ? (t === T.FLOOR ? FLOOR_SCATTER[W.theme.floor || 'ruin'] : null) : SCATTER[t];
        if (!list) continue;
        const lush = t === T.GRASS || t === T.MOSS ? 0.6 + U.vnoise(cx / 3, cy / 3, seed + 9) * 0.9 : 1;
        const bloom = W.flowers && W.flowers[cy * w + cx] ? [['flowerW', 1.2], ['flowerR', 1], ['flowerY', 1.4], ['flowerB', 0.8], ['flowerV', 0.6], ['flowerW', 0.7], ['flowerR', 0.6]] : null;
        for (const [name, chance] of bloom ? bloom.concat(list) : list) {
          if (rng() > chance * lush * (W.theme.scatter || 1)) continue;
          const s = stamp(name);
          const sx = cx * 16 + rng.int(0, 15 - s.w);
          const sy = cy * 16 + rng.int(0, 15 - s.h);
          let ok = true;
          for (const [px, py] of s.px) {
            const i = (sy + py) * pw + sx + px;
            if (tp[i] !== t || (out[i] !== paint[t](sx + px, sy + py, i) && t !== T.SHALLOW)) {
              ok = false;
              break;
            }
          }
          if (!ok) continue;
          for (const [px, py, col] of s.px) {
            const i = (sy + py) * pw + sx + px;
            out[i] = col === -1 ? darker(out[i]) : col;
          }
        }
      }
    }

    // Soft shadows under trees, pillars and houses.
    for (const sh of W.shadows || []) {
      for (let y = Math.floor(sh.y - sh.ry); y <= Math.ceil(sh.y + sh.ry); y++) {
        if (y < 0 || y >= ph) continue;
        for (let x = Math.floor(sh.x - sh.rx); x <= Math.ceil(sh.x + sh.rx); x++) {
          if (x < 0 || x >= pw) continue;
          const nx = (x - sh.x) / sh.rx;
          const ny = (y - sh.y) / sh.ry;
          const d = nx * nx + ny * ny;
          const i = y * pw + x;
          if (d <= 1 && out[i] && elevOf(tp[i]) < 9 && tp[i] !== T.PIT && (1 - d) * 2.4 > U.bayer(x, y)) out[i] = darker(out[i]);
        }
      }
    }

    const canvas = G.makeCanvas(pw, ph);
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(pw, ph);
    new Uint32Array(img.data.buffer).set(out);
    ctx.putImageData(img, 0, 0);
    W.ground = canvas;
    W = null;
    return canvas;
  };

  G.terrain = { darker, lighter, initColors, WALLS, FLOORS, CLIFFS };

  // ---------------------------------------------------------------- animated water texture
  G.art.add(function buildWater() {
    initColors();
    const N = 64;
    const frames = [];
    const TAU = Math.PI * 2;
    for (let f = 0; f < 8; f++) {
      const p = new G.Pix(N, N);
      const ph = f / 8;
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const a1 = Math.sin(TAU * (x / 32 + 0.2 * Math.sin(TAU * (y / 32 + ph))));
          const b1 = Math.sin(TAU * (y / 16 + ph + 0.35 * Math.sin(TAU * (x / 64))));
          const a2 = Math.sin(TAU * ((x * 3) / 64 + 0.25 * Math.sin(TAU * (y / 64 - ph)) + 0.3));
          const b2 = Math.sin(TAU * ((y * 5) / 64 - ph + 0.3 * Math.sin(TAU * (x / 32)) + 0.6));
          const v1 = a1 + b1;
          const v2 = a2 + b2;
          let col = c.wa2;
          if (v1 > 1.88 || v2 > 1.93) col = c.wa4;
          else if (v1 > 1.62 || v2 > 1.74) col = c.wa3;
          else if (v1 < -1.72 || v2 < -1.82) col = c.wa1;
          p.d[y * N + x] = col;
        }
      }
      frames.push(p.canvas());
    }
    G.spr.water = frames;
  });
})();
