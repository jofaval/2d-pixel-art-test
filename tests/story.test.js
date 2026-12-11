'use strict';
// Drives the whole story, prologue to credits, through the real scripts and mechanisms.
// Travel between set pieces is short-cut by placing the hero; everything that matters to the plot is exercised for real.
const test = require('node:test');
const assert = require('node:assert');
const h = require('./helpers/headless');

const { G } = h.boot();
const TS = 16;

const find = (pred) => G.world.find(pred);
const all = (type) => G.world.ents.filter((e) => e.type === type && !e.dead);
const boss = () => find((e) => e.boss);
const clearMobs = () => G.world.each('enemy', (e) => !e.boss && e.die && e.die(true));
const put = (cx, cy, dir) => {
  G.player.place(cx * TS + 8, cy * TS + 11, dir || 'up');
  G.world.snapCamera();
  h.step(2);
};
const cast = (glyph, frames) => {
  G.state.glyph = glyph;
  G.state.lumen = G.state.lumenMax;
  G.player.castCd = 0;
  h.tap('magic', frames || 40);
};
const go = (map, link) => {
  G.game.travel(map, { link });
  h.step(40);
  h.skip();
};

// Rush past each wind-wheel along the row beneath it, from whichever side has room.
function spinWheels() {
  for (const w of all('wheel')) {
    const y = w.y + 13;
    const left = !G.world.blocked(w.x - 45, y - 7, 10, 8, G.player, 'ground');
    G.player.place(left ? w.x - 40 : w.x + 40, y, left ? 'right' : 'left');
    h.step(2);
    cast('gale', 30);
  }
}

function fightAndWin(wake, opts) {
  G.game.godMode = true;
  clearMobs();
  put(wake[0], wake[1], 'up');
  h.step(260);
  const b = boss();
  assert.ok(b && b.awake, 'the boss should wake when the hero steps in');
  assert.strictEqual(G.game.boss, b, 'boss bar should be showing');
  const gates = all('gate').filter((g) => g.spec && g.spec.arena);
  assert.ok(gates.length > 0 && gates.every((g) => g.solid && !g.lowered), 'arena gates should seal the room');
  h.step(240);
  h.draw();
  assert.ok(G.state.hp > 0);
  if (opts && opts.finale) return b;
  b.damage(9999);
  h.step(220);
  h.skip();
  assert.ok(G.flag('boss:' + b.kind), b.kind + ' should be recorded as defeated');
  assert.strictEqual(all('gate').filter((g) => g.spec && g.spec.arena).length, 0, 'arena gates should open again');
  assert.strictEqual(G.game.boss, null);
  G.game.godMode = false;
  return b;
}

function kindleWardlamp(flag) {
  const lamp = find((e) => e.type === 'wardlamp');
  lamp.interact();
  h.skip(12000);
  assert.ok(G.flag(flag), flag + ' should be lit');
}

test('prologue: three lamps, the ambush, and Wick', () => {
  h.newGame();
  assert.strictEqual(G.world.id, 'lamphouse');
  h.skip();
  assert.ok(G.flag('taper'));
  assert.strictEqual(G.story.phase(), 'dusk');
  go('hearthmere', 'j');
  // the gate lamp refuses until the other two are lit
  G.world.byId('h3').interact();
  h.skip();
  assert.ok(!G.flag('ambush'));
  G.world.byId('h1').interact();
  G.world.byId('h2').interact();
  h.step(5);
  assert.ok(G.state.lamps.h1 && G.state.lamps.h2);
  const lamp = G.world.byId('h3');
  G.player.place(lamp.x - 2, lamp.y + 14, 'up');
  lamp.interact();
  h.skip();
  assert.ok(G.flag('ambush'));
  assert.strictEqual(all('enemy').length, 3, 'three gloamlings should pour through the gate');
  // fight them with the real blade
  G.game.godMode = true;
  for (let i = 0; i < 400 && all('enemy').length; i++) {
    const e = all('enemy')[0];
    G.player.place(e.x - 14, e.y, 'right');
    h.tap('act', 12);
  }
  assert.strictEqual(all('enemy').filter((e) => e.group === 'ambush').length, 0);
  h.step(60);
  h.skip();
  assert.ok(G.flag('wick') && G.hasGlyph('kindle'), 'Wick should wake and teach Kindle');
  assert.ok(find((e) => e.type === 'wick'));
  // Kindle the gate lamp for real
  G.player.place(lamp.x - 40, lamp.y - 4, 'right');
  h.step(2);
  cast('kindle', 60);
  h.skip(12000);
  assert.strictEqual(G.world.id, 'lamphouse', 'the scene should move to Maren\'s bedside');
  assert.ok(G.state.lamps.h3);
  assert.strictEqual(G.story.phase(), 'night1');
  G.game.godMode = false;
});

// The prologue is the one stretch of the story with half-finished states in it. Each must survive being interrupted.
function toTheAmbush() {
  h.newGame();
  h.skip();
  go('hearthmere', 'j');
  G.world.byId('h1').interact();
  G.world.byId('h2').interact();
  h.step(5);
  const lamp = G.world.byId('h3');
  G.player.place(lamp.x - 2, lamp.y + 14, 'up');
  lamp.interact();
  h.skip();
  assert.ok(G.flag('ambush'));
  return lamp;
}
function fall() {
  G.state.tonics = 0;
  G.state.hp = 1;
  G.player.inv = 0;
  assert.ok(G.player.hurt(1, G.player.x + 10, G.player.y));
  h.step(165);
  h.tap('act', 30);
  h.step(60);
  assert.strictEqual(G.game.mode, 'play');
}
const marens = () => all('npc').filter((n) => n.id === 'maren');

test('prologue: falling to the gloamlings starts the ambush over; it is not waved through', () => {
  toTheAmbush();
  assert.strictEqual(marens().length, 1, 'Maren is outside the lamphouse, once');
  fall();
  assert.strictEqual(G.world.id, 'hearthmere');
  assert.ok(!G.flag('ambush') && !G.flag('wick'), 'the gate should be quiet again');
  assert.strictEqual(all('enemy').length, 0);
  h.step(120);
  assert.ok(!G.script.busy && !G.flag('wick'), 'nothing should happen until the lamp is tried again');
  // try the gate lamp again: the ambush plays from the top, and can be won this time
  const lamp = G.world.byId('h3');
  G.player.place(lamp.x - 2, lamp.y + 14, 'up');
  lamp.interact();
  h.skip();
  assert.strictEqual(all('enemy').filter((e) => e.group === 'ambush').length, 3);
  G.game.godMode = true;
  for (let i = 0; i < 400 && all('enemy').length; i++) {
    const e = all('enemy')[0];
    G.player.place(e.x - 14, e.y, 'right');
    h.tap('act', 12);
  }
  h.step(60);
  h.skip();
  G.game.godMode = false;
  assert.ok(G.flag('wick') && G.hasGlyph('kindle'));
  assert.strictEqual(marens().length, 1, 'there should only ever be one Maren in the square');
  assert.ok(marens()[0].fallen);
});

test('prologue: with Wick awake and the gate lamp dark, the road east stays shut and the scene survives a detour', () => {
  toTheAmbush();
  G.game.godMode = true;
  for (let i = 0; i < 400 && all('enemy').length; i++) {
    const e = all('enemy')[0];
    G.player.place(e.x - 14, e.y, 'right');
    h.tap('act', 12);
  }
  h.step(60);
  h.skip();
  G.game.godMode = false;
  assert.ok(G.flag('wick') && !G.flag('gatelit'));
  // the east gate refuses, in Wick's words
  const gate = find((e) => e.type === 'exit' && e.spec.to === 'woods:1');
  G.player.place(gate.x - 20, gate.y, 'right');
  h.hold('right', 40);
  h.skip();
  assert.strictEqual(G.world.id, 'hearthmere', 'the east road should stay shut until the gate lamp is lit');
  // duck into the lamphouse and come back; then close the tab and continue: the scene is still there
  go('lamphouse', '1');
  go('hearthmere', 'j');
  for (const again of [false, true]) {
    if (again) {
      G.story.watchers.length = 0;
      G.game.continueGame();
      h.step(40);
      h.skip();
      assert.strictEqual(G.world.id, 'hearthmere');
    }
    assert.strictEqual(marens().length, 1);
    assert.ok(marens()[0].fallen, 'Maren should still be lying where she fell');
    assert.ok(all('enemy').some((e) => e.kind === 'brute' && e.held), 'the Gloam should still be standing in the gateway');
    assert.ok(G.world.ambientOverride, 'and the square should still be dark');
  }
  // kindle the gate lamp: the bedside scene plays, and the road opens
  const lamp = G.world.byId('h3');
  G.player.place(lamp.x - 40, lamp.y - 4, 'right');
  h.step(2);
  cast('kindle', 60);
  h.skip(12000);
  assert.strictEqual(G.world.id, 'lamphouse');
  assert.ok(G.flag('gatelit') && G.state.lamps.h3);
  go('hearthmere', 'j');
  assert.strictEqual(all('enemy').length, 0);
  assert.strictEqual(marens().length, 0, 'Maren is in her bed now');
  assert.ok(!G.world.ambientOverride);
  const east = find((e) => e.type === 'exit' && e.spec.to === 'woods:1');
  G.player.place(east.x - 20, east.y, 'right');
  h.hold('right', 60);
  h.step(40);
  h.skip();
  assert.strictEqual(G.world.id, 'woods', 'with the gate lamp lit the road east is open');
});

test('the roads west and north stay shut until the lamp before them is lit, whatever glyphs the hero carries', () => {
  // as if Rime and Gale had been read off their plinths and the hero had then walked straight out again
  G.state.glyphs = ['kindle', 'rime', 'gale'];
  for (const f of ['rime', 'gale']) G.setFlag(f);
  const tryRoad = (to, dir, frames) => {
    go('hearthmere', 'j');
    const exit = find((e) => e.type === 'exit' && e.spec.to === to);
    const v = { left: [1, 0], up: [0, 1] }[dir];
    G.player.place(exit.x + v[0] * 20, exit.y + v[1] * 20, dir);
    h.hold(dir, frames);
    h.step(40);
    h.skip();
    return G.world.id;
  };
  assert.strictEqual(tryRoad('shore:1', 'left', 60), 'hearthmere', 'the west road needs the first Wardlamp');
  assert.strictEqual(tryRoad('heights:1', 'up', 60), 'hearthmere', 'the north road needs the second');
  G.setFlag('ward1');
  assert.strictEqual(tryRoad('shore:1', 'left', 60), 'shore');
  assert.strictEqual(tryRoad('heights:1', 'up', 60), 'hearthmere', 'the north road still needs the second');
  G.setFlag('ward2');
  assert.strictEqual(tryRoad('heights:1', 'up', 60), 'heights');
  // put the night back where the prologue left it
  for (const f of ['rime', 'gale', 'ward1', 'ward2']) G.setFlag(f, false);
  G.state.glyphs = ['kindle'];
  G.state.glyph = 'kindle';
});

test('act one: Mossgate Woods, the Athenaeum, Rime and the Lamp of Remembering', () => {
  go('hearthmere', 'j');
  go('woods', '1');
  for (const b of all('brazier')) b.onHit({ kind: 'kindle' });
  h.step(60);
  assert.ok(!G.world.byId('door'), 'lighting both braziers should open the Athenaeum');
  go('athenaeum', '1');
  assert.strictEqual(G.world.id, 'athenaeum');
  // stacks: brambles, braziers, block puzzle, key, lock
  for (const b of all('bramble')) b.onHit({ kind: 'kindle' });
  h.step(90);
  assert.strictEqual(all('bramble').length, 0);
  const block = all('block')[0];
  const plate = all('plate')[0];
  G.game.godMode = true;
  clearMobs();
  G.player.place(block.x, block.y + 14, 'up');
  for (let i = 0; i < 400 && !G.flag('trig:athenaeum:g2'); i++) {
    G.input.sim('up', true);
    h.step(1);
  }
  G.input.sim('up', false);
  assert.ok(G.flag('trig:athenaeum:g2'), 'pushing the block onto the plate should open the alcove (plate at ' + plate.x + ')');
  for (const b of all('brazier').filter((x) => x.group === 'a')) b.onHit({ kind: 'kindle' });
  h.step(30);
  assert.ok(G.flag('trig:athenaeum:g1'));
  find((e) => e.type === 'chest' && e.spec.loot === 'key').interact();
  h.skip();
  assert.strictEqual(G.state.keys.athenaeum, 1);
  const lock = all('lock')[0];
  G.player.place(lock.x + 14, lock.y - 3, 'left');
  h.step(2);
  h.tap('act', 6);
  assert.strictEqual(all('lock').length, 0);
  find((e) => e.type === 'pedestal').interact();
  h.skip();
  assert.ok(G.hasGlyph('rime'));
  // flooded stacks: a real ice crossing
  clearMobs();
  put(38, 22, 'right');
  cast('rime', 24);
  const hp = G.state.hp;
  h.hold('right', 70);
  assert.ok(G.player.x > 43 * TS, 'the hero should walk the ice to the far bank');
  assert.strictEqual(G.state.hp, hp, 'crossing on ice should not hurt');
  for (const b of all('brazier').filter((x) => x.group === 'b')) b.onHit({ kind: 'kindle' });
  h.step(30);
  assert.ok(G.flag('trig:athenaeum:g4'));
  fightAndWin([24, 13]);
  kindleWardlamp('ward1');
  assert.strictEqual(G.state.hearts, 4);
  assert.strictEqual(G.world.id, 'woods', 'Wick carries the hero out');
  assert.strictEqual(G.story.phase(), 'night2');
});

test('act two: the river, the Glimmermere, Gale and the Lamp of Mourning', () => {
  go('hearthmere', '2');
  put(10, 19, 'left');
  cast('rime', 24);
  h.hold('left', 200);
  h.step(40);
  h.skip();
  assert.strictEqual(G.world.id, 'shore', 'the frozen river should lead west to the mere');
  go('cloister', '1');
  G.game.godMode = true;
  clearMobs();
  // moat
  put(14, 32, 'left');
  cast('rime', 20);
  h.hold('left', 60);
  find((e) => e.type === 'chest' && e.spec.loot === 'key').interact();
  h.skip();
  assert.strictEqual(G.state.keys.cloister, 1);
  const lock = all('lock')[0];
  G.player.place(lock.x - 14, lock.y - 3, 'right');
  h.step(2);
  h.tap('act', 6);
  assert.strictEqual(all('lock').length, 0);
  find((e) => e.type === 'pedestal').interact();
  h.skip();
  assert.ok(G.hasGlyph('gale'));
  // the chasm, for real
  put(20, 28, 'up');
  G.player.place(20 * TS + 8, 28 * TS + 6, 'up');
  cast('gale', 30);
  assert.ok(G.player.y < 25 * TS, 'Gale should carry the hero over the chasm');
  spinWheels();
  assert.ok(all('wheel').every((w) => w.on), 'dashing past the wind-wheels should set them turning');
  assert.ok(G.flag('trig:cloister:g4'));
  fightAndWin([23, 13]);
  kindleWardlamp('ward2');
  assert.strictEqual(G.state.hearts, 5);
  assert.strictEqual(G.world.id, 'shore');
  assert.strictEqual(G.story.phase(), 'night3');
});

test('act three: the ravine, Windscar Heights and the Lamp of Parting', () => {
  go('hearthmere', '1');
  G.player.place(27 * TS + 8, 6 * TS + 6, 'up');
  h.step(2);
  cast('gale', 30);
  assert.ok(G.player.y < 4 * TS, 'Gale should clear the ravine north of the village');
  h.hold('up', 90);
  h.step(40);
  h.skip();
  assert.strictEqual(G.world.id, 'heights');
  G.game.godMode = true;
  clearMobs();
  spinWheels();
  assert.ok(G.flag('trig:heights:pass'));
  fightAndWin([23, 16]);
  assert.ok(G.world.byId('solenne'), 'the gate of Solenne stays shut until the last Wardlamp is lit');
  kindleWardlamp('ward3');
  assert.strictEqual(G.state.hearts, 6);
  h.step(60);
  assert.ok(!G.world.byId('solenne'));
});

test('finale: Solenne, the Hollow King, Dawn, and morning', () => {
  go('solenne', '1');
  G.game.godMode = true;
  clearMobs();
  for (const b of all('brazier').filter((x) => x.group === 'a')) b.onHit({ kind: 'kindle' });
  h.step(120);
  assert.strictEqual(all('ward').length, 0, 'the veil of Gloam should part');
  const king = fightAndWin([23, 13], { finale: true });
  king.hp = 3;
  king.alpha = 1;
  king.z = 0;
  king.begin('spent', 2);
  king.onHit({ kind: 'sword', dmg: 9, x: king.x, y: king.y + 20 });
  h.step(20);
  h.skip(12000);
  assert.ok(G.hasGlyph('dawn'), 'Lys should hand over the fourth word');
  const gloam = G.game.boss;
  assert.strictEqual(gloam.title, 'The Gloam');
  // steel does nothing
  gloam.onHit({ kind: 'sword', dmg: 99, x: gloam.x, y: gloam.y });
  assert.strictEqual(gloam.hp, 3);
  for (let i = 0; i < 3; i++) {
    G.player.place(gloam.x, gloam.y + 34, 'up');
    h.step(2);
    cast('dawn', 90);
  }
  h.skip(20000);
  assert.strictEqual(G.sceneName, 'credits');
  assert.ok(G.flag('dawn'));
  assert.strictEqual(G.story.phase(), 'dawn');
  assert.deepStrictEqual(G.state.glyphs, ['kindle', 'rime', 'gale', 'dawn']);
  // credits roll back to the title, and the saved game opens on a village at dawn
  for (let i = 0; i < 4000 && G.sceneName === 'credits'; i++) {
    G.input.sim('act', true);
    h.step(1);
    if (i % 50 === 0) h.draw();
    if (i % 7 === 0) G.input.tap('act');
  }
  G.input.sim('act', false);
  assert.strictEqual(G.sceneName, 'title');
  G.game.continueGame();
  h.step(30);
  assert.strictEqual(G.world.id, 'hearthmere');
  assert.ok(find((e) => e.type === 'npc' && e.id === 'maren'), 'Maren should be awake at dawn');
  h.draw();
});
