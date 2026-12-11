(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});

  const U = (G.U = {});

  U.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
  U.dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
  U.approach = (v, target, step) => (v < target ? Math.min(v + step, target) : Math.max(v - step, target));
  U.smooth = (t) => t * t * (3 - 2 * t);
  U.easeOut = (t) => 1 - (1 - t) * (1 - t);
  U.easeIn = (t) => t * t;
  U.easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  U.easeOutBack = (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);
  U.TAU = Math.PI * 2;

  // Seeded generator for anything that must look identical on every load (terrain, props, stars).
  U.rng = function (seed) {
    let a = seed >>> 0;
    const f = function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.range = (lo, hi) => lo + f() * (hi - lo);
    f.int = (lo, hi) => lo + Math.floor(f() * (hi - lo + 1));
    f.pick = (arr) => arr[Math.floor(f() * arr.length)];
    f.chance = (p) => f() < p;
    return f;
  };

  // Gameplay randomness (drops, AI jitter, particles).
  U.rand = Math.random;
  U.rrange = (lo, hi) => lo + Math.random() * (hi - lo);
  U.rint = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
  U.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  U.chance = (p) => Math.random() < p;

  U.hash2 = function (x, y, seed) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul((seed | 0) + 1, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };

  U.vnoise = function (x, y, seed) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = U.smooth(x - xi);
    const fy = U.smooth(y - yi);
    const a = U.hash2(xi, yi, seed);
    const b = U.hash2(xi + 1, yi, seed);
    const c = U.hash2(xi, yi + 1, seed);
    const d = U.hash2(xi + 1, yi + 1, seed);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };

  U.fbm = function (x, y, seed, octaves) {
    let amp = 0.5;
    let sum = 0;
    let norm = 0;
    for (let i = 0; i < (octaves || 3); i++) {
      sum += amp * U.vnoise(x, y, seed + i * 17);
      norm += amp;
      x *= 2;
      y *= 2;
      amp *= 0.5;
    }
    return sum / norm;
  };

  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  // Ordered-dither threshold in (0,1); the backbone of every gradient in the game.
  U.bayer = (x, y) => (BAYER[((y & 3) << 2) | (x & 3)] + 0.5) / 16;

  U.dirVec = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] };
  U.dirFrom = function (dx, dy, fallback) {
    if (dx === 0 && dy === 0) return fallback || 'down';
    if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 'left' : 'right';
    return dy < 0 ? 'up' : 'down';
  };

  U.overlap = (ax, ay, aw, ah, bx, by, bw, bh) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;

  U.fmtTime = function (sec) {
    const s = Math.floor(sec);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(r).padStart(2, '0');
  };
})();
