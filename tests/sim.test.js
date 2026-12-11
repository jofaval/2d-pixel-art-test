'use strict';
// Robustness: a seeded "monkey" mashes the controls on every map, while invariants are checked;
// plus focused checks of death, saving, menus and the title screen.
const test = require('node:test');
const assert = require('node:assert');
const h = require('./helpers/headless');

const { G } = h.boot();
const ACTIONS = ['act', 'act', 'magic', 'magic', 'roll', 'next', 'prev', 'g1', 'g2', 'g3', 'g4'];
const DIRS = ['up', 'down', 'left', 'right'];

function endgameState() {
  h.newGame();
  h.skip();
  for (const f of ['taper', 'wick', 'gatelit', 'kindle', 'rime', 'gale', 'ward1', 'ward2', 'ward3']) G.setFlag(f);
  Object.assign(G.state, { glyphs: ['kindle', 'rime', 'gale', 'dawn'], glyph: 'kindle', lumenMax: 10, lumen: 10, hearts: 6, hp: 12, glints: 50 });
}

function invariants(label) {
  const p = G.player;
  const w = G.world;
  assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), label + ': player position is not a number');
  assert.ok(p.x > -8 && p.y > -8 && p.x < w.pw + 8 && p.y < w.ph + 8, label + ': player left the map at ' + p.x + ',' + p.y);
  assert.ok(G.state.hp >= 0 && G.state.hp <= G.state.hearts * 2, label + ': hp out of range ' + G.state.hp);
  assert.ok(G.state.lumen >= -0.001 && G.state.lumen <= G.state.lumenMax + 0.001, label + ': lumen out of range ' + G.state.lumen);
  assert.ok(w.ents.length < 1500, label + ': entity leak (' + w.ents.length + ')');
  assert.ok(G.fx.parts.length <= 700, label + ': particle leak');
}

for (const id of Object.keys(G.maps)) {
  test('monkey: ' + id + ' survives 2400 frames of button-mashing', () => {
    const rnd = G.U.rng(id.length * 977 + id.charCodeAt(0));
    const realRandom = Math.random;
    Math.random = rnd;
    try {
      endgameState();
      const def = G.maps[id];
      G.maps[id].id = id;
      const links = [...new Set(G.world.parse(def).spawns.filter((s) => s.t === 'exit' || s.link).map((s) => s.link || s.ch))];
      G.state.respawn = { map: id, link: links[0] };
      G.game.travel(id, { link: links[0] });
      h.step(40);
      let dir = null;
      for (let f = 0; f < 2400; f++) {
        if (f % 17 === 0) {
          if (dir) G.input.sim(dir, false);
          dir = rnd() < 0.85 ? DIRS[(rnd() * 4) | 0] : null;
          if (dir) G.input.sim(dir, true);
        }
        if (rnd() < 0.12) G.input.tap(ACTIONS[(rnd() * ACTIONS.length) | 0]);
        if (f % 400 === 399) G.input.tap('pause');
        if (G.game.mode === 'pause' && f % 9 === 0) G.input.tap(rnd() < 0.5 ? 'next' : rnd() < 0.5 ? 'down' : 'pause');
        h.step(1);
        if (f % 15 === 0) h.draw();
        if (f % 60 === 0) invariants(id + ' @' + f);
        // stay on this map: walk back in if the monkey wandered off through an exit
        if (G.world.id !== id && G.game.mode === 'play' && !G.script.busy) {
          G.game.travel(id, { link: links[(rnd() * links.length) | 0] });
          h.step(30);
        }
      }
      if (dir) G.input.sim(dir, false);
      invariants(id + ' end');
    } finally {
      Math.random = realRandom;
    }
  });
}

test('falling in battle: the tonic catches you once, then the night starts again at the last lamp', () => {
  endgameState();
  G.game.travel('woods', { link: '1' });
  h.step(40);
  h.skip();
  G.state.respawn = { map: 'woods', link: '1' };
  G.state.tonics = 1;
  G.state.hp = 1;
  assert.ok(G.player.hurt(1, G.player.x + 10, G.player.y));
  h.step(5);
  assert.strictEqual(G.state.tonics, 0);
  assert.ok(G.state.hp > 0 && !G.player.deadState, 'the tonic should revive');
  G.player.inv = 0;
  G.state.hp = 1;
  G.player.hurt(1, G.player.x + 10, G.player.y);
  h.step(5);
  assert.strictEqual(G.game.mode, 'dead');
  h.step(160);
  h.draw();
  h.tap('act', 20);
  assert.strictEqual(G.game.mode, 'play');
  assert.strictEqual(G.state.hp, G.state.hearts * 2, 'respawn restores health');
  assert.strictEqual(G.state.deaths, 1);
  assert.strictEqual(G.world.id, 'woods');
});

test('falling costs no more than the walk from the last door, or from the last lamp lit', () => {
  const fall = () => {
    G.state.tonics = 0;
    G.state.hp = 1;
    G.player.inv = 0;
    assert.ok(G.player.hurt(1, G.player.x + 10, G.player.y));
    h.step(5);
    assert.strictEqual(G.game.mode, 'dead');
    h.step(160);
    h.tap('act', 20);
    assert.strictEqual(G.game.mode, 'play');
  };
  endgameState();
  G.game.travel('athenaeum', { link: '1' });
  h.step(40);
  h.skip();
  const door = [G.player.x, G.player.y];
  // never rested, never lit a lamp: the hero still wakes inside the Athenaeum, not back in the village
  G.player.place(24 * 16, 34 * 16, 'up');
  h.step(2);
  fall();
  assert.strictEqual(G.world.id, 'athenaeum');
  assert.ok(Math.hypot(G.player.x - door[0], G.player.y - door[1]) < 4, 'should wake at the door');
  // lighting the lamp by the great doors is enough; there is no need to rest at it as well
  const lamp = G.world.find((e) => e.type === 'lamp');
  G.player.place(lamp.x, lamp.y + 12, 'up');
  h.step(2);
  lamp.interact();
  assert.ok(lamp.lit);
  G.player.place(24 * 16, 34 * 16, 'up');
  h.step(2);
  fall();
  assert.strictEqual(G.world.id, 'athenaeum');
  assert.ok(Math.hypot(G.player.x - lamp.x, G.player.y - (lamp.y + 12)) < 4, 'should wake beside the lamp');
  assert.ok(G.world.find((e) => e.type === 'lamp').lit, 'and the lamp stays lit');
});

test('a blow that lands as the hero steps through a door does not strand them dead on the far side', () => {
  endgameState();
  G.game.travel('woods', { link: '1' });
  h.step(40);
  h.skip();
  G.state.tonics = 0;
  G.state.hp = 1;
  G.player.inv = 0;
  // the door is taken, and in the same frame something reaches the hero
  G.game.travel('hearthmere', { link: '2' });
  assert.strictEqual(G.game.mode, 'fade');
  assert.strictEqual(G.player.hurt(1, G.player.x + 10, G.player.y), false, 'nothing should land once the door is taken');
  h.step(60);
  h.skip();
  assert.strictEqual(G.world.id, 'hearthmere');
  assert.strictEqual(G.game.mode, 'play');
  assert.ok(G.state.hp > 0 && !G.player.deadState, 'the hero should arrive alive');
  // and the other way about: fall first, and the door stays shut
  G.state.hp = 1;
  G.player.inv = 0;
  G.player.hurt(1, G.player.x + 10, G.player.y);
  h.step(3);
  assert.strictEqual(G.game.mode, 'dead');
  assert.strictEqual(G.player.canTravel(), false);
});

test('a scene that begins mid-swing does not leave the hero frozen with the blade out', () => {
  endgameState();
  G.game.travel('woods', { link: '1' });
  h.step(40);
  h.skip();
  h.tap('act', 3);
  assert.strictEqual(G.player.state, 'attack');
  G.script.run(G.story.simple(null, 'A pause.'));
  assert.strictEqual(G.player.atk, null);
  assert.strictEqual(G.player.state, 'move');
  h.skip();
  h.tap('roll', 4);
  assert.strictEqual(G.player.state, 'roll');
  G.script.run(G.story.simple(null, 'Another.'));
  assert.strictEqual(G.player.state, 'move');
  h.skip();
});

test('ice that thaws under half a boot does not pin the hero in place', () => {
  endgameState();
  G.game.travel('hearthmere', { link: '2' });
  h.step(40);
  h.skip();
  const p = G.player;
  // stand on the east bank of the river at row 19, freeze the first tile, lean over it, and let it thaw
  const edge = 10 * 16; // the river is columns 7 to 9
  p.place(edge + 2, 19 * 16 + 11, 'left');
  G.world.freeze(9, 19, 9);
  h.step(2);
  assert.ok(p.x - 5 < edge, 'the hero should be leaning over the ice');
  G.world.ice.fill(0);
  h.step(3);
  assert.ok(!G.world.blocked(p.x - 5, p.y - 7, 10, 8, p, 'walk'), 'the hero should have been set back on clear ground');
  const x0 = p.x;
  h.hold('right', 20);
  assert.ok(p.x > x0 + 10, 'and should be able to walk away');
});

test('when the browser will not keep a save, the game says so instead of claiming otherwise', () => {
  endgameState();
  G.game.travel('shore', { link: '1' });
  h.step(40);
  h.skip();
  const keep = localStorage.setItem;
  localStorage.setItem = () => {
    throw new Error('QuotaExceededError');
  };
  try {
    G.ui.toasts.length = 0;
    const lamp = G.world.find((e) => e.type === 'lamp');
    lamp.ignite(true);
    G.player.place(lamp.x, lamp.y + 12, 'up');
    G.game.restAt(lamp);
    const said = G.ui.toasts.map((t) => t.text).join(' ');
    assert.ok(/refusing/.test(said) && !/Progress saved/.test(said), 'should not claim to have saved: ' + said);
    // leaving from the menu warns once, then goes
    G.menu.open(4);
    G.menu.sel = 5;
    h.tap('act', 2);
    assert.strictEqual(G.sceneName, 'game', 'the first press should only warn');
    assert.ok(G.menu.unsaved);
    h.draw();
    h.tap('act', 2);
    assert.strictEqual(G.sceneName, 'title');
  } finally {
    localStorage.setItem = keep;
  }
});

test('a pressure plate wants a weight that stays: boots do not open its gate, but they call a stray block home', () => {
  endgameState();
  G.game.travel('athenaeum', { link: '1' });
  h.step(40);
  h.skip();
  for (const e of G.world.ents) if (e.type === 'enemy') e.dead = true;
  h.step(2);
  const p = G.player;
  const plate = G.world.find((e) => e.type === 'plate');
  const block = G.world.find((e) => e.type === 'block');
  const home = [block.x, block.y];
  const stepOn = () => {
    p.place(plate.x, plate.y - 2, 'up');
    h.step(4);
  };
  stepOn();
  assert.ok(plate.down && !plate.held, 'the plate should sink under the hero without being held');
  assert.ok(!G.flag('trig:athenaeum:g2'), 'and its gate should stay shut');
  // shove the block off to one side, the way a careless push does
  p.place(block.x - 14, block.y - 3, 'right');
  for (let i = 0; i < 200 && block.x < home[0] + 30; i++) {
    G.input.sim('right', true);
    h.step(1);
  }
  G.input.sim('right', false);
  h.step(20);
  assert.ok(block.x >= home[0] + 30, 'the block should have been pushed two tiles east');
  stepOn();
  assert.deepStrictEqual([block.x, block.y], home, 'stepping on the plate should bring the block home');
  // and with the block on it, the plate holds and the gate opens for good
  p.place(block.x, block.y + 14, 'up');
  for (let i = 0; i < 400 && !G.flag('trig:athenaeum:g2'); i++) {
    G.input.sim('up', true);
    h.step(1);
  }
  G.input.sim('up', false);
  assert.ok(plate.held && G.flag('trig:athenaeum:g2'));
});

test('pits and deep water cost half a heart and return the hero to safe ground', () => {
  endgameState();
  G.game.travel('heights', { link: '1' });
  h.step(40);
  h.skip();
  const p = G.player;
  p.place(24 * 16, 44 * 16 + 6, 'up');
  h.step(20);
  const hp = G.state.hp;
  h.hold('up', 40);
  h.step(80);
  assert.strictEqual(G.state.hp, hp - 1, 'a fall should cost half a heart');
  assert.ok(p.y > 43 * 16, 'and put the hero back on the near side');
  assert.strictEqual(p.state, 'move');
});

test('saving and continuing round-trips the journey', () => {
  endgameState();
  G.state.lore.hush = 1;
  G.state.glints = 77;
  G.game.travel('shore', { link: '1' });
  h.step(40);
  h.skip();
  const lamp = G.world.find((e) => e.type === 'lamp');
  lamp.ignite(true);
  G.player.place(lamp.x, lamp.y + 12, 'up');
  G.game.restAt(lamp);
  assert.ok(G.game.hasSave());
  const before = JSON.parse(JSON.stringify(G.state));
  G.state = G.newState();
  G.game.continueGame();
  h.step(10);
  assert.strictEqual(G.world.id, 'shore');
  assert.strictEqual(G.state.glints, 77);
  assert.deepStrictEqual(G.state.glyphs, before.glyphs);
  assert.ok(G.state.lore.hush && G.state.lamps[lamp.id]);
  assert.ok(Math.abs(G.player.x - before.respawn.x) < 2 && Math.abs(G.player.y - before.respawn.y) < 2, 'continue should resume beside the lamp');
});

test('title screen, music room, intro and pause menu run without a hitch', () => {
  G.game.store.clear();
  G.setScene('title');
  for (let i = 0; i < 120; i++) {
    h.step(1);
    h.draw();
  }
  h.tap('down', 2);
  h.tap('act', 4);
  assert.strictEqual(G.scenes.title.mode, 'music');
  h.tap('down', 2);
  h.tap('act', 4);
  h.draw();
  h.tap('magic', 4);
  h.tap('up', 2);
  h.tap('act', 4);
  assert.strictEqual(G.sceneName, 'intro');
  for (let i = 0; i < 2000 && G.sceneName === 'intro'; i++) {
    if (i % 5 === 0) G.input.tap('act');
    h.step(1);
    if (i % 20 === 0) h.draw();
  }
  assert.strictEqual(G.sceneName, 'game', 'the intro should lead into the game');
  h.skip();
  G.input.tap('pause');
  h.step(2);
  assert.strictEqual(G.game.mode, 'pause');
  for (let tab = 0; tab < 5; tab++) {
    h.draw();
    h.tap('down', 2);
    h.tap('act', 2);
    h.draw();
    if (G.game.mode === 'pause' && G.sceneName === 'game') h.tap('next', 2);
  }
  if (G.sceneName === 'game' && G.game.mode === 'pause') h.tap('pause', 2);
  assert.ok(G.sceneName === 'game' || G.sceneName === 'title');
});

test('shops: Bram sells a tonic and Hesper tempers the blade', () => {
  endgameState();
  G.state.glints = 200;
  G.game.travel('inn', { link: '1' });
  h.step(40);
  h.skip();
  G.world.find((e) => e.type === 'npc' && e.id === 'bram').interact(G.player);
  h.skip();
  assert.strictEqual(G.state.tonics, 1);
  assert.strictEqual(G.state.glints, 170);
  G.game.travel('hearthmere', { link: 'j' });
  h.step(40);
  h.skip();
  G.world.find((e) => e.type === 'npc' && e.id === 'hesper').interact(G.player);
  h.skip();
  assert.strictEqual(G.state.sword, 2);
  assert.strictEqual(G.state.glints, 50);
});
