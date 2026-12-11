'use strict';
// Every boss is fought for real here: a pilot presses the same buttons a player would (see helpers/pilot.js),
// with no god mode and no damage dealt by fiat, starting from exactly the hearts the story has handed out.
const test = require('node:test');
const assert = require('node:assert');
const { G, h, TS, fight, arrive, release } = require('./helpers/pilot');

const all = (type) => G.world.ents.filter((e) => e.type === type && !e.dead);
const report = (r) => r.result + ' after ' + r.seconds.toFixed(0) + 's, ' + r.hurt + ' half-hearts lost, boss at ' + (r.boss ? r.boss.hp : '?');

test('the Thornmother can be beaten with blade and Kindle on three hearts', () => {
  const r = fight('thornmother');
  assert.strictEqual(r.result, 'won', report(r));
  assert.ok(r.seconds < 200, 'a first boss should not drag: ' + report(r));
  h.step(200);
  h.skip();
  assert.ok(G.flag('boss:thornmother'));
});

test('swinging at the Thornmother in bloom never hurts the one swinging', () => {
  // Stand right against her and use nothing but the blade: its own momentum carries the hero into her.
  const r = fight('thornmother', { bladeOnly: true, gap: 2 });
  assert.strictEqual(r.result, 'won', report(r));
  assert.strictEqual(r.hurt, 0, 'an open heart should be safe to stand against: ' + report(r));
});

test('the Thornmother\'s thorns do bite while the bud is shut', () => {
  const b = arrive('thornmother');
  G.player.place(b.x, b.y + 10, 'up');
  G.player.inv = 0;
  const hp = G.state.hp;
  h.step(3);
  assert.ok(G.state.hp < hp, 'leaning on the closed bud should cost a half-heart');
});

test('the Tollmaw can be beaten by letting it ring itself senseless against a wall', () => {
  const r = fight('tollmaw');
  assert.strictEqual(r.result, 'won', report(r));
  assert.ok(r.seconds < 150, report(r));
});

test('Keeper Tarn can be beaten by baiting his lunge', () => {
  const r = fight('tarn');
  assert.strictEqual(r.result, 'won', report(r));
  assert.ok(r.seconds < 180, report(r));
});

test('a duellist shoulders the hero aside instead of burning to the touch', () => {
  const b = arrive('tarn');
  b.begin('idle', 99);
  G.player.place(b.x + 3, b.y + 2, 'up');
  G.player.inv = 0;
  const hp = G.state.hp;
  h.step(20);
  assert.strictEqual(G.state.hp, hp, 'standing in his shadow should cost nothing');
  assert.ok(Math.hypot(G.player.x - b.x, G.player.y - b.y) > 10, 'but he should not let himself be walked through');
});

test('the same glyph holds a boss a little less each time, and blocked blows earn no Lumen', () => {
  const b = arrive('tarn');
  const freeze = () => {
    b.begin('idle', 99);
    b.onHit({ kind: 'rime', x: b.x, y: b.y + 20 });
    return b.t;
  };
  const first = freeze();
  const second = freeze();
  const third = freeze();
  assert.ok(Math.abs(first - 1.5) < 1e-6, 'a first freeze holds for its full length');
  assert.ok(second < first && third < second, 'each repeat should hold less: ' + [first, second, third].join(', '));
  assert.ok(third >= 0.4, 'but never nothing at all');
  G.time += 20;
  assert.ok(Math.abs(freeze() - 1.5) < 1e-6, 'left alone for a while, it forgets');

  // a blow that rings off his guard gives nothing; one that lands gives half a Lumen
  const swing = () => {
    G.player.place(b.x, b.y + 22, 'up');
    G.state.lumen = 1;
    G.player.lumenWait = 9;
    G.input.tap('act');
    h.step(14);
    return G.state.lumen;
  };
  b.update = function () {};
  b.begin('idle', 99);
  assert.strictEqual(swing(), 1, 'a parried blow should restore no Lumen');
  b.begin('spent', 99);
  assert.strictEqual(swing(), 1.5, 'a blow that lands restores half a Lumen');
});

test('the Hollow King and the Gloam can be beaten, and the morning comes only then', () => {
  // fight the King until he kneels and the Gloam stands
  let r = fight('king', { until: (b) => b && b.title === 'The Gloam' && !G.script.busy });
  assert.strictEqual(r.result, 'stopped', report(r));
  assert.ok(G.hasGlyph('dawn'), 'Lys should have handed over the fourth word');
  assert.ok(!G.flag('dawn'), 'learning the word is not the same thing as the morning coming');
  assert.strictEqual(G.story.phase(), 'night3');
  assert.strictEqual(G.state.hp, G.state.hearts * 2, 'her light should mend what the duel cost');

  // the dark wins a round: the King's fall is a checkpoint, and the hero wakes inside the city
  G.player.damage(999);
  assert.strictEqual(G.game.mode, 'dead');
  for (let i = 0; i < 600 && G.game.mode === 'dead'; i++) {
    G.input.tap('act');
    h.step(1);
  }
  h.step(60);
  assert.strictEqual(G.world.id, 'solenne', 'falling should cost no more than the walk from the last door');
  assert.strictEqual(G.state.hp, G.state.hearts * 2);
  const king = G.world.find((e) => e.boss);
  assert.strictEqual(king.state, 'kneel', 'the duel should not have to be fought twice');
  assert.strictEqual(G.game.boss, null);

  // walk back in: the Gloam rises again, and three Dawns end it
  G.player.place(23 * TS + 8, 13 * TS + 11, 'up');
  G.world.snapCamera();
  for (let i = 0; i < 600 && !(G.game.boss && !G.script.busy); i++) h.step(1);
  assert.strictEqual(G.game.boss && G.game.boss.title, 'The Gloam');
  assert.ok(all('gate').some((g) => g.spec && g.spec.arena && g.solid), 'the hall should seal again');
  r = fight('king', { resume: true });
  assert.strictEqual(r.result, 'won', report(r));
  release();
  for (let i = 0; i < 40000 && G.sceneName !== 'credits'; i++) {
    G.input.tap('act');
    h.step(1);
  }
  assert.strictEqual(G.sceneName, 'credits');
  assert.ok(G.flag('dawn') && G.flag('boss:king'));
});
