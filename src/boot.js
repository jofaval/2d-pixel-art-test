(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});

  G.TITLE = 'The Last Lamplighter';
  G.VERSION = '1.0.0';
  G.W = 320;
  G.H = 180;
  G.TILE = 16;
  G.FPS = 60;
  G.DT = 1 / 60;

  // Total frames simulated; drives every looping animation so that visuals are deterministic.
  G.frame = 0;
  G.time = 0;
})();
