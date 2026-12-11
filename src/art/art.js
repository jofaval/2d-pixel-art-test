(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});

  // Every art module registers a builder; G.art.build() runs once at boot and fills G.spr with canvases.
  G.spr = G.spr || {};
  G.art = G.art || {
    builders: [],
    built: false,
    add(fn) {
      this.builders.push(fn);
    },
    build() {
      if (this.built) return;
      for (const fn of this.builders) fn();
      this.built = true;
    },
  };

  // Converts a list of Pix frames to canvases.
  G.art.frames = (list) => list.map((p) => p.canvas());
})();
