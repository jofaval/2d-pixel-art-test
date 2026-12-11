(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const A = G.audio;
  if (!A || !A._sfx) return;

  // The Last Lamplighter - sound effects and ambience beds.
  // Each effect is a few layers built from three primitives (see shot/shotFM in engine.js):
  //   s.tone({ w, f, f2, ft, seq, vib })   oscillator, optional glide f -> f2 over ft, pitch steps, vibrato
  //   s.noise({ n, lp|hp|bp, c2, ct, q })  white/pink/brown noise through a (sweeping) filter
  //   s.fm({ f, ratio, i0, i1, itau })     two-operator FM: bells, chimes, glass
  // Shared keys: at (start offset), a (attack), h (hold), d (decay), v (level), trem.
  // sfx(id, { vol, vary, rev, gap, prio, len }, build): vary = random pitch spread per trigger,
  // rev = reverb send, gap = minimum seconds between triggers, prio 0 = first to be dropped when busy.

  const sfx = A._sfx, L = A._lib, shot = L.shot;
  const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  function N(name) {
    const m = /^([A-G])([#b]?)(\d)$/.exec(name);
    return L.mtof(12 * (+m[3] + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0));
  }

  // ---------------------------------------------------------------- UI

  sfx('ui_move', { vol: 0.93, prio: 0 }, function (s) {
    s.tone({ w: 'triangle', f: N('D6'), a: 0.002, d: 0.05, v: 0.2 });
  });

  sfx('ui_ok', { vol: 1.33 }, function (s) {
    s.tone({ w: 'pulse25', f: N('A5'), seq: [0.055, N('D6')], a: 0.002, h: 0.07, d: 0.12, v: 0.11, lp: 5000 });
    s.fm({ f: N('D6'), at: 0.055, ratio: 3, i0: 0.8, d: 0.25, v: 0.07 });
  });

  sfx('ui_back', { vol: 1.77 }, function (s) {
    s.tone({ w: 'pulse25', f: N('A5'), seq: [0.055, N('E5')], a: 0.002, h: 0.06, d: 0.1, v: 0.1, lp: 4000 });
  });

  sfx('ui_error', { vol: 1.08 }, function (s) {
    s.tone({ w: 'pulse50', f: 150, a: 0.003, h: 0.05, d: 0.03, v: 0.16, lp: 900 });
    s.tone({ w: 'pulse50', f: 140, at: 0.1, a: 0.003, h: 0.07, d: 0.04, v: 0.16, lp: 900 });
  });

  sfx('pause', { vol: 1.37 }, function (s) {
    s.tone({ w: 'triangle', f: N('E5'), seq: [0.07, N('B5')], a: 0.003, h: 0.1, d: 0.16, v: 0.2 });
    s.fm({ f: N('B5'), at: 0.07, ratio: 3, i0: 0.6, d: 0.3, v: 0.06 });
  });

  sfx('text', { vol: 0.72, prio: 0, gap: 0.03, vary: 0.05 }, function (s) {
    s.tone({ w: 'pulse25', f: 560, a: 0.002, d: 0.022, v: 0.05, lp: 3000 });
  });

  sfx('save', { vol: 1.05, rev: 0.35, len: 1.5 }, function (s) {
    ['D5', 'A5', 'F#5', 'D6'].forEach(function (x, i) {
      s.fm({ f: N(x), at: i * 0.09, ratio: 5.07, i0: 0.9, itau: 0.03, d: 0.8, v: 0.16 });
    });
    s.tone({ f: N('D4'), a: 0.15, h: 0.3, d: 0.6, v: 0.08 });
  });

  // ---------------------------------------------------------------- player

  sfx('step', { vol: 0.28, prio: 0, gap: 0.07, vary: 0.2 }, function (s) {
    s.noise({ n: 'brown', lp: s.rnd(500, 800), a: 0.004, d: 0.05, v: 0.5 });
  });

  sfx('swing1', { vol: 1.88, vary: 0.12 }, function (s) {
    s.noise({ bp: 1100, c2: 3200, ct: 0.07, q: 1.3, a: 0.015, d: 0.1, v: 1.1 });
  });

  sfx('swing2', { vol: 1.64, vary: 0.12 }, function (s) {
    s.noise({ bp: 800, c2: 2600, ct: 0.09, q: 1.3, a: 0.02, d: 0.12, v: 1.3 });
    s.noise({ n: 'pink', bp: 400, c2: 900, q: 1, a: 0.02, d: 0.1, v: 0.8 });
  });

  sfx('swing3', { vol: 1.13, vary: 0.1 }, function (s) {
    s.noise({ bp: 500, c2: 2400, ct: 0.13, q: 1.2, a: 0.03, d: 0.17, v: 1.6 });
    s.noise({ n: 'pink', bp: 250, c2: 800, q: 1, a: 0.03, d: 0.16, v: 1.4 });
    s.tone({ f: 190, f2: 80, a: 0.02, d: 0.15, v: 0.14 });
  });

  sfx('roll', { vol: 1.06, vary: 0.1 }, function (s) {
    s.noise({ n: 'pink', bp: 500, c2: 1300, ct: 0.1, q: 0.9, a: 0.04, h: 0.03, d: 0.16, v: 1.2 });
    s.tone({ f: 120, f2: 70, at: 0.13, a: 0.004, d: 0.09, v: 0.16 });
  });

  sfx('hurt', { vol: 1.34, prio: 2 }, function (s) {
    s.tone({ w: 'pulse50', f: 520, f2: 170, ft: 0.16, a: 0.003, h: 0.05, d: 0.14, v: 0.17, lp: 3000 });
    s.noise({ bp: 1400, q: 0.8, a: 0.002, d: 0.06, v: 0.9 });
  });

  sfx('die', { vol: 1.12, prio: 2, rev: 0.3, len: 2 }, function (s) {
    ['B4', 'G4', 'E4', 'C#4', 'A3'].forEach(function (x, i) {
      const lastOne = i === 4;
      s.tone({ w: 'triangle', f: N(x), at: i * 0.12, a: 0.004, h: 0.07, d: lastOne ? 1.1 : 0.14, v: 0.22, vib: lastOne ? [5, 30] : null });
    });
    s.noise({ n: 'pink', lp: 3000, c2: 200, ct: 1.0, a: 0.05, h: 0.3, d: 0.8, v: 0.5 });
  });

  sfx('heal', { vol: 1.43, rev: 0.3, len: 1 }, function (s) {
    ['A4', 'C#5', 'E5', 'A5'].forEach(function (x, i) {
      s.fm({ f: N(x), at: i * 0.07, ratio: 4, i0: 0.7, d: 0.5, v: 0.13 });
    });
    s.tone({ f: N('A4'), f2: N('A5'), ft: 0.35, a: 0.1, h: 0.15, d: 0.4, v: 0.07 });
  });

  sfx('fall', { vol: 1.78, prio: 2, len: 0.8 }, function (s) {
    s.tone({ w: 'triangle', f: 900, f2: 110, ft: 0.6, a: 0.01, h: 0.4, d: 0.25, v: 0.2, vib: [9, 25] });
  });

  sfx('splash', { vol: 0.52, vary: 0.1, len: 0.6 }, function (s) {
    s.noise({ bp: 1200, c2: 600, q: 0.7, a: 0.004, d: 0.3, v: 1.4 });
    s.noise({ n: 'brown', lp: 500, a: 0.004, d: 0.22, v: 1.5 });
    for (let i = 0; i < 3; i++) {
      const f = s.rnd(700, 1500);
      s.tone({ f: f, f2: f * 1.6, ft: 0.03, at: 0.12 + i * s.rnd(0.06, 0.1), a: 0.003, d: 0.08, v: 0.07 });
    }
  });

  // ---------------------------------------------------------------- combat

  sfx('hit', { vol: 1.3, vary: 0.14 }, function (s) {
    s.noise({ bp: 2400, q: 0.8, a: 0.002, d: 0.06, v: 1.5 });
    s.tone({ w: 'pulse50', f: 330, f2: 110, ft: 0.07, a: 0.002, d: 0.08, v: 0.18, lp: 2400 });
  });

  sfx('hit_heavy', { vol: 0.84, vary: 0.1, prio: 2 }, function (s) {
    s.noise({ lp: 3200, c2: 500, ct: 0.12, a: 0.002, d: 0.16, v: 1.3 });
    s.tone({ f: 160, f2: 48, ft: 0.16, a: 0.002, d: 0.24, v: 0.5 });
    s.tone({ w: 'pulse50', f: 220, f2: 70, ft: 0.1, a: 0.002, d: 0.12, v: 0.14, lp: 1800 });
  });

  sfx('clang', { vol: 1.0, vary: 0.06, rev: 0.25 }, function (s) {
    s.fm({ f: 1180, ratio: 2.76, i0: 2.2, i1: 0.4, itau: 0.08, d: 0.4, v: 0.16 });
    s.fm({ f: 1770, ratio: 1.41, i0: 1.5, i1: 0.2, itau: 0.05, d: 0.25, v: 0.1 });
    s.noise({ hp: 3000, a: 0.002, d: 0.025, v: 0.7 });
  });

  sfx('enemy_die', { vol: 0.88, vary: 0.12, rev: 0.2 }, function (s) {
    s.noise({ n: 'pink', bp: 1500, c2: 260, ct: 0.3, q: 0.9, a: 0.008, d: 0.34, v: 1.6 });
    s.tone({ f: 520, f2: 80, ft: 0.28, a: 0.004, d: 0.3, v: 0.14, trem: [38, 0.7] });
  });

  sfx('enemy_shoot', { vol: 1.65, vary: 0.1 }, function (s) {
    s.tone({ w: 'pulse25', f: 980, f2: 300, ft: 0.12, a: 0.002, d: 0.14, v: 0.12, lp: 3500 });
    s.noise({ bp: 2200, q: 1, a: 0.002, d: 0.03, v: 0.6 });
  });

  sfx('boss_roar', { vol: 0.57, prio: 2, rev: 0.4, len: 1.5 }, function (s) {
    s.tone({ w: 'sawtooth', f: 98, f2: 58, ft: 1.1, a: 0.06, h: 0.5, d: 0.6, v: 0.3, lp: 700, c2: 300, vib: [27, 60] });
    s.tone({ w: 'sawtooth', f: 147, f2: 84, ft: 1.1, a: 0.08, h: 0.45, d: 0.55, v: 0.16, lp: 900, c2: 350, vib: [31, 45] });
    s.noise({ n: 'brown', bp: 320, q: 0.8, a: 0.08, h: 0.4, d: 0.6, v: 2.0, trem: [24, 0.6] });
  });

  sfx('boss_hit', { vol: 1.18, prio: 2, vary: 0.08, rev: 0.2 }, function (s) {
    s.noise({ lp: 2600, c2: 600, a: 0.002, d: 0.12, v: 1.3 });
    s.tone({ w: 'pulse50', f: 190, f2: 84, ft: 0.12, a: 0.002, d: 0.16, v: 0.2, lp: 1600 });
    s.fm({ f: 310, ratio: 1.41, i0: 2.5, i1: 0.3, itau: 0.06, d: 0.3, v: 0.14 });
  });

  sfx('boss_die', { vol: 1.0, prio: 2, rev: 0.45, len: 3 }, function (s) {
    for (let i = 0; i < 6; i++) {
      const at = i * 0.2 + s.rnd(0, 0.05);
      s.noise({ at: at, lp: s.rnd(1800, 3200), c2: 300, a: 0.003, d: 0.26, v: 1.1 - i * 0.08 });
      s.tone({ at: at, f: s.rnd(120, 170), f2: 45, ft: 0.2, a: 0.003, d: 0.26, v: 0.34 });
    }
    s.tone({ w: 'sawtooth', f: 180, f2: 40, ft: 1.5, a: 0.05, h: 0.9, d: 0.6, v: 0.16, lp: 800, c2: 200, vib: [21, 50] });
    // the hoarded light lets go: a rising shimmer that settles on D major
    ['D5', 'F#5', 'A5', 'D6', 'F#6', 'A6'].forEach(function (x, i) {
      s.fm({ f: N(x), at: 1.25 + i * 0.09, ratio: 4, i0: 0.8, d: 1.1, v: 0.1 });
    });
    s.noise({ at: 1.1, hp: 4500, a: 0.5, h: 0.1, d: 0.8, v: 0.35 });
    s.tone({ at: 1.3, f: N('D3'), a: 0.2, h: 0.3, d: 0.9, v: 0.16 });
  });

  sfx('explode', { vol: 0.42, prio: 2, vary: 0.1, rev: 0.25, len: 0.9 }, function (s) {
    s.noise({ lp: 4500, c2: 180, ct: 0.5, a: 0.003, d: 0.7, v: 1.6 });
    s.tone({ f: 120, f2: 34, ft: 0.4, a: 0.003, d: 0.6, v: 0.6 });
    s.noise({ n: 'brown', lp: 300, a: 0.01, h: 0.1, d: 0.5, v: 2.0 });
  });

  // ---------------------------------------------------------------- magic

  sfx('kindle', { vol: 0.9, vary: 0.1 }, function (s) {
    s.noise({ n: 'pink', bp: 700, c2: 3200, ct: 0.12, q: 0.9, a: 0.01, d: 0.18, v: 1.8 });
    s.tone({ w: 'sawtooth', f: 280, f2: 760, ft: 0.1, a: 0.006, d: 0.12, v: 0.08, lp: 1800 });
  });

  sfx('kindle_hit', { vol: 0.9, vary: 0.12 }, function (s) {
    s.noise({ lp: 3800, c2: 420, ct: 0.18, a: 0.002, d: 0.24, v: 1.3 });
    s.tone({ f: 190, f2: 64, ft: 0.14, a: 0.002, d: 0.18, v: 0.3 });
    for (let i = 0; i < 3; i++) {
      s.noise({ at: 0.06 + i * s.rnd(0.03, 0.07), hp: s.rnd(2500, 5000), a: 0.002, d: 0.014, v: s.rnd(0.3, 0.8) });
    }
  });

  sfx('rime', { vol: 1.05, vary: 0.06, rev: 0.3, len: 0.7 }, function (s) {
    s.noise({ bp: 3600, q: 0.8, a: 0.07, h: 0.08, d: 0.4, v: 1.1 });
    s.fm({ f: 1568, f2: 1175, ft: 0.4, ratio: 2, i0: 1, i1: 0.2, itau: 0.1, a: 0.02, d: 0.5, v: 0.1 });
    s.fm({ f: 2349, f2: 1760, ft: 0.4, ratio: 1.5, i0: 0.8, i1: 0.1, itau: 0.1, a: 0.03, d: 0.45, v: 0.06 });
  });

  sfx('freeze', { vol: 1.9, vary: 0.06, rev: 0.25, len: 0.7 }, function (s) {
    for (let i = 0; i < 6; i++) {
      s.fm({ f: 1200 + i * 220 + s.rnd(-40, 40), at: i * 0.035, ratio: 2, i0: 0.9, itau: 0.02, d: 0.06, v: 0.08 });
    }
    s.fm({ f: N('E6'), at: 0.22, ratio: 3.5, i0: 1.2, i1: 0.2, itau: 0.08, d: 0.45, v: 0.12 });
    s.noise({ bp: 4000, q: 0.8, a: 0.1, h: 0.1, d: 0.15, v: 0.5 });
  });

  sfx('shatter', { vol: 1.1, vary: 0.1, rev: 0.2, len: 0.6 }, function (s) {
    s.noise({ bp: 3200, q: 0.6, a: 0.002, d: 0.16, v: 1.4 });
    for (let i = 0; i < 6; i++) {
      s.fm({ f: s.rnd(1500, 3600), at: s.rnd(0, 0.16), ratio: s.rnd(1.9, 2.9), i0: 1, itau: 0.02, d: s.rnd(0.07, 0.22), v: s.rnd(0.04, 0.09) });
    }
  });

  sfx('gale', { vol: 0.95, vary: 0.1, len: 0.5 }, function (s) {
    s.noise({ bp: 500, c2: 3600, ct: 0.14, q: 1.1, a: 0.03, h: 0.02, d: 0.24, v: 1.6 });
    s.noise({ n: 'pink', bp: 300, c2: 1200, ct: 0.2, q: 0.8, a: 0.04, d: 0.25, v: 1.2 });
    s.tone({ f: 700, f2: 1700, ft: 0.16, a: 0.03, d: 0.16, v: 0.035 });
  });

  sfx('dawn', { vol: 0.6, prio: 2, rev: 0.5, len: 1.8 }, function (s) {
    ['D5', 'A5', 'D6', 'F#6'].forEach(function (x, i) {
      s.tone({ f: N(x), a: 0.38, h: 0.05, d: 0.95, v: 0.07 - i * 0.008, vib: [5.5, 10] });
    });
    s.noise({ hp: 4800, a: 0.4, d: 0.6, v: 0.4 });
    s.tone({ at: 0.38, f: 96, f2: 44, ft: 0.5, a: 0.006, d: 0.8, v: 0.5 });
    s.noise({ at: 0.38, n: 'brown', lp: 320, a: 0.01, d: 0.5, v: 1.6 });
    ['F#6', 'A6', 'D7'].forEach(function (x, i) {
      s.fm({ f: N(x), at: 0.42 + i * 0.07, ratio: 4, i0: 0.8, d: 0.7, v: 0.06 });
    });
  });

  sfx('glyph_switch', { vol: 2.5 }, function (s) {
    s.fm({ f: N('E6'), ratio: 3.5, i0: 1, itau: 0.02, d: 0.12, v: 0.1 });
    s.fm({ f: N('B6'), at: 0.05, ratio: 3.5, i0: 1, itau: 0.02, d: 0.18, v: 0.09 });
  });

  sfx('no_lumen', { vol: 0.56 }, function (s) {
    s.tone({ w: 'pulse50', f: 140, a: 0.003, d: 0.06, v: 0.16, lp: 520 });
    s.noise({ n: 'pink', lp: 900, a: 0.002, d: 0.03, v: 0.6 });
  });

  // ---------------------------------------------------------------- world

  sfx('coin', { vol: 2.65 }, function (s) {
    s.fm({ f: N('E6'), ratio: 2, i0: 0.6, itau: 0.03, d: 0.1, v: 0.12 });
    s.fm({ f: N('A6'), at: 0.06, ratio: 2, i0: 0.6, itau: 0.04, d: 0.35, v: 0.13 });
  });

  sfx('heart', { vol: 1.4 }, function (s) {
    s.tone({ w: 'triangle', f: N('E5'), seq: [0.08, N('A5')], a: 0.004, h: 0.1, d: 0.22, v: 0.2 });
    s.tone({ f: N('A4'), at: 0.08, a: 0.01, d: 0.25, v: 0.08 });
  });

  // Motes pick a random step of the D pentatonic, so a trail of them sings.
  const MOTE = ['D6', 'E6', 'F#6', 'A6', 'B6'];
  sfx('mote', { vol: 2.4, prio: 0, gap: 0.04 }, function (s) {
    s.fm({ f: N(s.pick(MOTE)), ratio: 3.5, i0: 0.9, itau: 0.03, d: 0.28, v: 0.08 });
  });

  sfx('key', { vol: 2.0, rev: 0.2 }, function (s) {
    [2200, 2900, 2500].forEach(function (f, i) {
      s.fm({ f: f, at: i * 0.045, ratio: 2.3, i0: 1.4, itau: 0.015, d: 0.06, v: 0.07 });
    });
    s.fm({ f: N('E6'), at: 0.15, ratio: 4, i0: 0.8, d: 0.45, v: 0.12 });
    s.fm({ f: N('B6'), at: 0.15, ratio: 4, i0: 0.6, d: 0.4, v: 0.06 });
  });

  sfx('chest', { vol: 0.95, rev: 0.3, len: 1.3 }, function (s) {
    s.tone({ w: 'sawtooth', f: 105, f2: 190, ft: 0.32, a: 0.03, h: 0.2, d: 0.1, v: 0.5, bp: 900, q: 5, vib: [13, 60] });
    s.tone({ at: 0.34, f: 130, f2: 70, a: 0.003, d: 0.1, v: 0.3 });
    s.noise({ at: 0.34, n: 'pink', lp: 700, a: 0.003, d: 0.06, v: 1.0 });
    ['D6', 'F#6', 'A6', 'D7'].forEach(function (x, i) {
      s.fm({ f: N(x), at: 0.42 + i * 0.065, ratio: 4, i0: 0.8, d: 0.6, v: 0.085 });
    });
  });

  sfx('door', { vol: 0.29, vary: 0.08, len: 0.5 }, function (s) {
    s.noise({ n: 'brown', lp: 420, a: 0.03, h: 0.05, d: 0.2, v: 2.2 });
    s.tone({ w: 'sawtooth', f: 90, f2: 130, ft: 0.2, a: 0.02, h: 0.1, d: 0.08, v: 0.3, bp: 700, q: 4, vib: [11, 50] });
    s.tone({ at: 0.24, f: 95, f2: 58, a: 0.003, d: 0.12, v: 0.35 });
  });

  sfx('locked', { vol: 1.3 }, function (s) {
    s.noise({ bp: 750, q: 2.2, a: 0.002, d: 0.045, v: 2.4 });
    s.noise({ at: 0.09, bp: 640, q: 2.2, a: 0.002, d: 0.055, v: 2.4 });
    s.tone({ w: 'pulse50', f: 150, at: 0.09, a: 0.003, d: 0.06, v: 0.1, lp: 600 });
  });

  sfx('unlock', { vol: 1.1, rev: 0.2 }, function (s) {
    s.noise({ hp: 2400, a: 0.002, d: 0.02, v: 0.8 });
    s.noise({ at: 0.07, bp: 900, q: 2, a: 0.002, d: 0.05, v: 2.2 });
    s.fm({ f: N('A5'), at: 0.15, ratio: 4, i0: 0.7, d: 0.2, v: 0.1 });
    s.fm({ f: N('D6'), at: 0.23, ratio: 4, i0: 0.7, d: 0.4, v: 0.11 });
  });

  sfx('brazier', { vol: 0.62, vary: 0.08, len: 0.9 }, function (s) {
    s.noise({ n: 'pink', bp: 320, c2: 1500, ct: 0.25, q: 0.8, a: 0.06, h: 0.06, d: 0.5, v: 2.2 });
    s.tone({ f: 96, f2: 140, ft: 0.3, a: 0.05, h: 0.1, d: 0.35, v: 0.2 });
    for (let i = 0; i < 5; i++) {
      s.noise({ at: 0.2 + s.rnd(0, 0.5), hp: s.rnd(2000, 4500), a: 0.002, d: 0.012, v: s.rnd(0.3, 0.9) });
    }
  });

  // F#-A-B: the first three notes of the Lamplighter's Lullaby.
  sfx('lamp', { vol: 1.26, prio: 2, rev: 0.4, len: 2 }, function (s) {
    s.noise({ n: 'pink', bp: 500, c2: 1400, ct: 0.2, q: 0.8, a: 0.05, d: 0.3, v: 0.8 });
    ['F#5', 'A5', 'B5'].forEach(function (x, i) {
      s.fm({ f: N(x), at: 0.1 + i * 0.17, ratio: 5.07, i0: 1, i1: 0.1, itau: 0.035, d: 1.2, v: 0.17 });
      s.tone({ f: N(x) / 2, at: 0.1 + i * 0.17, a: 0.02, d: 0.9, v: 0.05 });
    });
    s.tone({ f: N('D4'), at: 0.1, a: 0.25, h: 0.3, d: 0.9, v: 0.06 });
  });

  sfx('switch', { vol: 1.16 }, function (s) {
    s.noise({ bp: 1800, q: 2, a: 0.002, d: 0.025, v: 1.8 });
    s.tone({ w: 'pulse25', f: 420, seq: [0.04, 630], a: 0.002, h: 0.04, d: 0.05, v: 0.1, lp: 2500 });
  });

  sfx('plate', { vol: 0.62 }, function (s) {
    s.tone({ f: 135, f2: 84, ft: 0.07, a: 0.003, d: 0.11, v: 0.4 });
    s.noise({ n: 'pink', lp: 800, a: 0.003, d: 0.05, v: 1.2 });
  });

  sfx('block', { vol: 0.21, gap: 0.12, vary: 0.1, len: 0.5 }, function (s) {
    s.noise({ n: 'brown', bp: 240, q: 0.9, a: 0.03, h: 0.22, d: 0.12, v: 5, trem: [31, 0.8, 'sawtooth'] });
    s.noise({ n: 'pink', bp: 1400, q: 1.2, a: 0.03, h: 0.2, d: 0.1, v: 0.5, trem: [43, 0.9, 'sawtooth'] });
  });

  sfx('grass', { vol: 1.41, vary: 0.15, gap: 0.04 }, function (s) {
    s.noise({ bp: 4200, q: 0.8, a: 0.004, d: 0.05, v: 0.7 });
    s.noise({ at: 0.035, bp: 3400, q: 0.8, a: 0.004, d: 0.07, v: 0.55 });
  });

  sfx('pot', { vol: 0.83, vary: 0.12 }, function (s) {
    s.noise({ bp: 2400, q: 0.5, a: 0.002, d: 0.13, v: 1.4 });
    s.tone({ f: 210, f2: 120, a: 0.002, d: 0.05, v: 0.2 });
    for (let i = 0; i < 4; i++) {
      s.fm({ f: s.rnd(1200, 2600), at: s.rnd(0, 0.09), ratio: 2.31, i0: 1, itau: 0.015, d: s.rnd(0.05, 0.12), v: 0.07 });
    }
  });

  sfx('burn', { vol: 0.65, vary: 0.1, len: 0.9 }, function (s) {
    s.noise({ n: 'pink', bp: 800, c2: 2600, ct: 0.5, q: 0.7, a: 0.05, h: 0.2, d: 0.5, v: 1.6 });
    for (let i = 0; i < 9; i++) {
      s.noise({ at: s.rnd(0.02, 0.6), hp: s.rnd(1800, 5000), a: 0.002, d: 0.012, v: s.rnd(0.4, 1.1) });
    }
  });

  sfx('ice_form', { vol: 1.85, rev: 0.25, len: 0.8 }, function (s) {
    for (let i = 0; i < 5; i++) {
      s.fm({ f: 1047 * Math.pow(1.19, i) + s.rnd(-25, 25), at: i * 0.07, ratio: 2, i0: 0.8, itau: 0.03, d: 0.14, v: 0.08 });
    }
    s.fm({ f: N('E6'), at: 0.36, ratio: 3.5, i0: 1, i1: 0.2, d: 0.4, v: 0.08 });
    s.noise({ bp: 4200, q: 0.8, a: 0.2, h: 0.1, d: 0.2, v: 0.4 });
  });

  sfx('ice_melt', { vol: 1.58, rev: 0.25, len: 0.8 }, function (s) {
    [1500, 1250, 1000, 760].forEach(function (f, i) {
      s.tone({ f: f, f2: f * 1.5, ft: 0.04, at: i * 0.11 + s.rnd(0, 0.02), a: 0.003, d: 0.12, v: 0.11 });
    });
    s.noise({ bp: 3000, q: 0.7, a: 0.03, d: 0.5, v: 0.5 });
  });

  // An original zig-zag climb through the D pentatonic that lands on a bright third.
  sfx('secret', { vol: 1.87, prio: 2, rev: 0.35, len: 1.6 }, function (s) {
    ['D5', 'F#5', 'E5', 'A5', 'F#5', 'B5', 'A5', 'D6'].forEach(function (x, i) {
      s.fm({ f: N(x), at: i * 0.075, ratio: 4, i0: 0.8, itau: 0.04, d: 0.3, v: 0.12 });
      s.tone({ w: 'pulse25', f: N(x), at: i * 0.075, a: 0.003, h: 0.03, d: 0.06, v: 0.04, lp: 4000 });
    });
    s.fm({ f: N('F#6'), at: 0.62, ratio: 4, i0: 0.8, d: 0.9, v: 0.12 });
    s.fm({ f: N('D6'), at: 0.62, ratio: 4, i0: 0.6, d: 0.9, v: 0.09 });
    s.fm({ f: N('A6'), at: 0.7, ratio: 4, i0: 0.6, d: 0.8, v: 0.06 });
  });

  sfx('wardlamp', { vol: 0.37, prio: 2, rev: 0.5, len: 3.2 }, function (s) {
    s.tone({ f: 62, f2: 36, ft: 1.2, a: 0.02, h: 0.2, d: 1.4, v: 0.6 });
    s.noise({ n: 'brown', lp: 240, a: 0.03, h: 0.2, d: 1.0, v: 2.4 });
    s.noise({ n: 'pink', bp: 300, c2: 2200, ct: 1.2, q: 0.7, a: 0.3, h: 0.5, d: 1.4, v: 1.4 });
    const climb = ['D4', 'A4', 'D5', 'F#5', 'A5', 'B5', 'D6', 'F#6', 'A6', 'D7'];
    climb.forEach(function (x, i) {
      s.fm({ f: N(x), at: 0.5 + 1.7 * Math.pow(i / climb.length, 0.75), ratio: 5.07, i0: 0.9, i1: 0.1, itau: 0.04, d: 1.2, v: 0.085 });
    });
    ['D4', 'A4', 'F#5'].forEach(function (x) {
      s.tone({ f: N(x), at: 0.6, a: 1.2, h: 0.3, d: 1.1, v: 0.05, vib: [5, 8] });
    });
  });

  sfx('thunder', { vol: 0.23, prio: 2, rev: 0.5, vary: 0.2, len: 3 }, function (s) {
    s.noise({ lp: 3500, c2: 400, ct: 0.25, a: 0.004, d: 0.3, v: 1.6 });
    s.noise({ n: 'brown', lp: 500, c2: 110, ct: 2.2, a: 0.04, h: 0.5, d: 2.1, v: 5, trem: [s.rnd(5, 9), 0.6] });
    s.noise({ n: 'brown', at: 0.3, lp: 260, a: 0.2, h: 0.3, d: 1.6, v: 3.5, trem: [s.rnd(2.5, 4), 0.7] });
    s.tone({ f: 58, f2: 34, ft: 1.6, a: 0.02, h: 0.3, d: 1.5, v: 0.4 });
  });

  sfx('wind_gust', { vol: 0.62, vary: 0.2, len: 1.5 }, function (s) {
    s.noise({ n: 'pink', bp: 420, c2: 1100, ct: 0.5, q: 1.2, a: 0.4, h: 0.15, d: 0.8, v: 2.4 });
    s.noise({ bp: 1600, c2: 2600, ct: 0.5, q: 2, a: 0.45, h: 0.1, d: 0.6, v: 0.4 });
  });

  // Bronze bell partials: hum, prime, tierce, quint, nominal and a few upper ones that die fast.
  sfx('bell', { vol: 1.07, prio: 2, rev: 0.5, len: 4.5 }, function (s) {
    const f0 = N('G3');
    [[0.5, 0.25, 4.2], [1, 1, 3.6], [1.19, 0.55, 2.6], [1.5, 0.32, 2.0], [2, 0.5, 1.6], [2.51, 0.22, 1.0], [3.01, 0.15, 0.7], [4.1, 0.08, 0.45]].forEach(function (p) {
      s.tone({ f: f0 * p[0], a: 0.004, d: p[2], v: 0.2 * p[1] });
    });
    s.noise({ bp: 2200, q: 1, a: 0.002, d: 0.04, v: 0.8 });
  });

  // ---------------------------------------------------------------- ambience beds
  // build(bed) wires looping noise through filters whose settings wander at random, and
  // registers jobs with bed.every() for the sparse one-off events. Nothing ever repeats exactly.

  function airLayer(b, color, type, lo, hi, q, gLo, gHi, pan, minDt, maxDt) {
    const f = b.filter(type, (lo + hi) / 2, q), g = b.gain((gLo + gHi) / 2);
    b.chain(b.noise(color), f, g, b.pan(pan), b.out);
    b.wander(f.frequency, lo, hi, minDt, maxDt);
    b.wander(g.gain, gLo, gHi, minDt * 0.8, maxDt * 0.8);
    return g;
  }

  function drip(b, t, lo, hi, v) {
    const f = b.rnd(lo, hi);
    shot(b.K, b.wet, { t: t, f: f, f2: f * 1.7, ft: 0.03, a: 0.003, d: 0.1, v: v });
  }

  function patter(b, rateLo, rateHi, v) {
    b.every(function (t) {
      shot(b.K, b.out, { t: t, n: 'white', bp: b.rnd(1800, 5200), q: 3, a: 0.002, d: b.rnd(0.01, 0.03), v: b.rnd(0.2, 1) * v });
      return b.rnd(rateLo, rateHi);
    }, 0.1);
  }

  A._ambience('wind', {
    vol: 1.2,
    build: function (b) {
      airLayer(b, 'pink', 'bandpass', 320, 900, 0.7, 0.12, 0.42, -0.35, 1.5, 4);
      airLayer(b, 'pink', 'bandpass', 420, 1100, 0.8, 0.08, 0.36, 0.4, 1.8, 4.5);
      airLayer(b, 'white', 'bandpass', 2200, 3400, 0.6, 0.005, 0.03, 0.1, 2, 5);
    }
  });

  A._ambience('water', {
    vol: 1.3,
    rev: 0.35,
    build: function (b) {
      const lap = airLayer(b, 'brown', 'lowpass', 380, 820, 0.5, 0.1, 0.2, 0, 2, 4);
      b.lfo(0.21, 0.05, lap.gain);
      b.lfo(0.34, 0.03, lap.gain);
      airLayer(b, 'white', 'bandpass', 1700, 3200, 2.5, 0.012, 0.05, 0.4, 0.3, 0.9);
      airLayer(b, 'pink', 'bandpass', 700, 1300, 1.2, 0.03, 0.1, -0.5, 0.8, 2);
      b.every(function (t) {
        drip(b, t, 600, 1400, b.rnd(0.008, 0.025));
        return b.rnd(0.7, 2.6);
      }, 1);
    }
  });

  A._ambience('rain', {
    vol: 1.6,
    build: function (b) {
      const hiss = b.gain(0.085);
      b.chain(b.noise('white'), b.filter('highpass', 1500, 0.5), b.filter('lowpass', 6200, 0.5), hiss, b.out);
      b.wander(hiss.gain, 0.06, 0.11, 2, 5);
      airLayer(b, 'pink', 'lowpass', 350, 600, 0.5, 0.1, 0.2, 0, 2, 5);
      patter(b, 0.02, 0.09, 0.5);
    }
  });

  A._ambience('night', {
    vol: 1.5,
    rev: 0.6,
    build: function (b) {
      airLayer(b, 'pink', 'lowpass', 700, 1100, 0.5, 0.05, 0.09, 0, 3, 6);
      // three crickets, each with its own pitch, tempo and place in the stereo field
      [[4300, 0.74, -0.5], [4750, 0.97, 0.45], [3900, 1.31, 0.1]].forEach(function (c, i) {
        const p = b.pan(c[2]);
        p.connect(b.out);
        b.every(function (t) {
          if (b.K.rnd() < 0.2) return c[1] * b.rnd(2, 5);
          const pulses = 3 + Math.floor(b.K.rnd() * 2);
          for (let k = 0; k < pulses; k++) {
            shot(b.K, p, { t: t + k * 0.038, f: c[0] * b.rnd(0.99, 1.01), a: 0.006, d: 0.022, v: 0.03 });
          }
          return c[1] * b.rnd(0.9, 1.15);
        }, 0.3 + i * 0.4);
      });
      // a distant owl
      b.every(function (t) {
        const f = b.rnd(330, 390);
        shot(b.K, b.wet, { t: t, f: f, f2: f * 0.94, a: 0.05, h: 0.12, d: 0.2, v: 0.04 });
        shot(b.K, b.wet, { t: t + 0.42, f: f * 0.98, f2: f * 0.9, a: 0.05, h: 0.2, d: 0.3, v: 0.048 });
        return b.rnd(9, 17);
      }, 4);
    }
  });

  A._ambience('cave', {
    vol: 1.6,
    rev: 0.9,
    build: function (b) {
      airLayer(b, 'brown', 'lowpass', 160, 230, 0.6, 0.06, 0.12, 0, 3, 6);
      airLayer(b, 'pink', 'bandpass', 380, 520, 7, 0.05, 0.12, 0.2, 3, 7);
      b.every(function (t) {
        drip(b, t, 700, 1700, b.rnd(0.05, 0.11));
        if (b.K.rnd() < 0.3) drip(b, t + b.rnd(0.12, 0.3), 900, 2000, b.rnd(0.025, 0.055));
        return b.rnd(1.2, 4.5);
      }, 1);
    }
  });

  A._ambience('fire', {
    vol: 1.6,
    build: function (b) {
      airLayer(b, 'brown', 'lowpass', 260, 380, 0.5, 0.06, 0.15, 0, 0.3, 1);
      airLayer(b, 'pink', 'bandpass', 900, 1400, 0.6, 0.03, 0.08, 0.15, 0.2, 0.8);
      b.every(function (t) {
        const big = b.K.rnd() < 0.12;
        shot(b.K, b.out, { t: t, n: 'white', bp: b.rnd(1400, 4200), q: 0.7, a: 0.002, d: big ? 0.03 : 0.012, v: big ? b.rnd(0.5, 0.9) : b.rnd(0.15, 0.5) });
        if (big) shot(b.K, b.out, { t: t, f: b.rnd(160, 260), f2: 90, a: 0.002, d: 0.04, v: 0.04 });
        return b.rnd(0.03, 0.28);
      }, 0.1);
    }
  });

  A._ambience('storm', {
    build: function (b) {
      airLayer(b, 'pink', 'bandpass', 280, 1000, 0.9, 0.25, 0.9, -0.5, 1, 3);
      airLayer(b, 'pink', 'bandpass', 340, 1200, 0.9, 0.2, 0.8, 0.5, 1.2, 3.4);
      airLayer(b, 'white', 'bandpass', 800, 1700, 6, 0, 0.05, 0.2, 1, 3);
      airLayer(b, 'brown', 'lowpass', 120, 180, 0.6, 0.12, 0.3, 0, 2, 5);
      const hiss = b.gain(0.1);
      b.chain(b.noise('white'), b.filter('highpass', 1400, 0.5), b.filter('lowpass', 6000, 0.5), hiss, b.out);
      b.wander(hiss.gain, 0.07, 0.15, 1.5, 4);
      patter(b, 0.015, 0.07, 0.6);
    }
  });
})();
