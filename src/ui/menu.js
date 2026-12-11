(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  G.menu = {
    open() {
      G.game.mode = 'pause';
    },
    update() {
      if (G.input.pressed('pause') || G.input.pressed('magic')) G.game.mode = 'play';
    },
    draw(ctx) {
      G.ui.panel(ctx, 100, 70, 120, 30);
      G.text(ctx, 'Paused', 160, 80, { align: 'center', color: 'au3' });
    },
  };
  G.boot = function () {
    if (/[?&]new\b/.test(location.search)) G.game.newGame();
    else G.game.continueGame();
  };
})();
