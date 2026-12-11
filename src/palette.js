(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});

  // "Lamplight 64" — the game's bespoke palette. Every ramp runs dark -> light and is hue-shifted:
  // shadows lean toward dusk violet, highlights toward lamp gold. Nothing in the game uses a colour outside it.
  const RAMPS = {
    ink: ['#0f0c1a', '#1a1830', '#2a2847'],
    st: ['#2c2c44', '#40425f', '#5c6180', '#8088a0', '#a9adb8', '#d4d2c8'],
    sa: ['#3d2f3a', '#5e4a4c', '#84695c', '#ad8f72', '#d2b88f', '#efe0b9'],
    au: ['#5a3420', '#8a5524', '#c28a2c', '#edc045', '#fff0a0'],
    gr: ['#142a2e', '#1d4037', '#2c5f3f', '#48843f', '#7dab45', '#b8d164'],
    wa: ['#10203c', '#183a5a', '#1f5f78', '#2f8f96', '#68c4b4', '#c0eedc'],
    br: ['#24161f', '#3e2429', '#603a30', '#875438', '#b07a4b', '#d6a871'],
    re: ['#3f1226', '#7a1f30', '#b83232', '#e4622f', '#f79a3e', '#ffd66b'],
    vi: ['#1b0f30', '#341a52', '#57297a', '#8540a4', '#b96fd0', '#e8b4ef'],
    bl: ['#162050', '#263f8a', '#3f6fc4', '#6aa9e8', '#a8dcf8', '#e9f8ff'],
    sk: ['#6d3c35', '#a8644c', '#d8956e', '#f3c69c'],
    ro: ['#8e3a5c', '#d0607e', '#f4a0a0'],
    wh: ['#fbf6e6'],
  };

  const RAMP_NAMES = {
    ink: 'Ink', st: 'Slate', sa: 'Sandstone', au: 'Lampgold', gr: 'Moss', wa: 'Mere', br: 'Timber',
    re: 'Ember', vi: 'Gloam', bl: 'Rime', sk: 'Skin', ro: 'Rose', wh: 'Parchment',
  };

  const PAL = {};
  for (const key of Object.keys(RAMPS)) {
    RAMPS[key].forEach((hex, i) => {
      PAL[key + i] = hex;
    });
  }
  PAL.ink = PAL.ink0;
  PAL.night = PAL.ink1;
  PAL.dusk = PAL.ink2;
  PAL.white = PAL.wh0;

  const rgbCache = {};
  const u32Cache = {};

  function hexOf(c) {
    const h = PAL[c] || c;
    if (typeof h !== 'string' || h[0] !== '#') throw new Error('Unknown colour: ' + c);
    return h;
  }

  G.PAL = PAL;
  G.RAMPS = RAMPS;
  G.RAMP_NAMES = RAMP_NAMES;
  G.hex = hexOf;

  G.rgb = function (c) {
    let v = rgbCache[c];
    if (!v) {
      const h = hexOf(c);
      v = rgbCache[c] = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    }
    return v;
  };

  // Packed for little-endian Uint32 views over ImageData (0xAABBGGRR).
  G.u32 = function (c) {
    if (typeof c === 'number') return c;
    let v = u32Cache[c];
    if (v === undefined) {
      const [r, g, b] = G.rgb(c);
      v = u32Cache[c] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
    }
    return v;
  };

  G.rgba = function (c, a) {
    const [r, g, b] = G.rgb(c);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  };
})();
