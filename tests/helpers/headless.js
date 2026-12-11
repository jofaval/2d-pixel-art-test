'use strict';
// Runs the real game scripts under Node with a do-nothing canvas, so tests can drive the simulation frame by frame.
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');

function fakeContext() {
  const noop = () => {};
  const base = {
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    createPattern: () => ({}),
    measureText: () => ({ width: 0 }),
  };
  return new Proxy(base, {
    get: (t, k) => (k in t ? t[k] : noop),
    set: (t, k, v) => {
      t[k] = v;
      return true;
    },
  });
}

function fakeCanvas() {
  const c = { width: 1, height: 1, style: {} };
  c.getContext = () => c.ctx || (c.ctx = fakeContext());
  return c;
}

let booted = null;

function boot() {
  if (booted) return booted;
  const store = new Map();
  globalThis.__LL_HEADLESS__ = true;
  globalThis.window = globalThis;
  globalThis.document = { createElement: fakeCanvas, getElementById: fakeCanvas, documentElement: {}, hidden: false };
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  globalThis.location = { search: '' };
  globalThis.requestAnimationFrame = () => 0;
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
  for (const src of scripts) require(path.join(ROOT, src));
  const G = globalThis.G;
  G.art.build();
  G.main.ctx = fakeContext();
  booted = { G, scripts, ctx: G.main.ctx };
  return booted;
}

// Advance the fixed-step simulation.
function step(n) {
  const G = globalThis.G;
  for (let i = 0; i < (n || 1); i++) G.main.step();
}

function draw() {
  const G = globalThis.G;
  if (G.scene && G.scene.draw) G.scene.draw(G.main.ctx);
}

function tap(action, after) {
  globalThis.G.input.tap(action);
  step(after === undefined ? 2 : after);
}

function hold(action, frames) {
  const G = globalThis.G;
  G.input.sim(action, true);
  step(frames);
  G.input.sim(action, false);
  step(1);
}

// Mash through dialogue, cutscenes and scripted beats until control returns.
function skip(maxFrames) {
  const G = globalThis.G;
  const limit = maxFrames || 6000;
  let frames = 0;
  while ((G.script.busy || G.dialog.active || G.cine.active || G.game.mode === 'fade') && frames < limit) {
    G.input.tap('act');
    step(3);
    frames += 3;
  }
  if (frames >= limit) throw new Error('Script did not finish within ' + limit + ' frames (mode ' + G.game.mode + ')');
  step(2);
}

function newGame() {
  const G = globalThis.G;
  G.game.store.clear();
  G.game.newGame();
  step(2);
}

module.exports = { boot, step, draw, tap, hold, skip, newGame, ROOT };
