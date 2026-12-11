'use strict';
// Progression gating: flood-fills each map on the real collision data, with and without each glyph,
// to prove the critical path exists and that the gates really do need the glyphs they are meant to need.
const test = require('node:test');
const assert = require('node:assert');
const h = require('./helpers/headless');

const { G } = h.boot();
const TS = 16;

function prepare(id, link) {
  h.newGame();
  h.skip();
  for (const f of ['taper', 'wick', 'gatelit', 'kindle', 'rime', 'gale']) G.setFlag(f);
  G.script.reset();
  G.player.control = true;
  G.game.mode = 'play';
  G.world.load(id, { link });
  return [Math.floor(G.player.x / TS), Math.floor((G.player.y - 3) / TS)];
}

const stand = (cx, cy) => cx >= 0 && cy >= 0 && cx < G.world.w && cy < G.world.h && !G.world.blocked(cx * TS + 3, cy * TS + 4, 10, 8, null, 'static');
const airy = (cx, cy) => cx >= 0 && cy >= 0 && cx < G.world.w && cy < G.world.h && !G.world.blocked(cx * TS + 3, cy * TS + 4, 10, 8, null, 'fly');
const klass = (cx, cy) => G.world.walk[cy * G.world.w + cx];

// What the glyphs can be counted on to do: Rime bridges five tiles of water in a line, Gale clears three tiles of
// pit or water. Every such crossing is made for real further down.
const RIME_TILES = 5;
const GALE_TILES = 3;
// What they might manage at the very most. Anything that is meant to be out of reach has to stay out of reach
// even then, so the "cannot" floods use these: Gale with pixel-perfect footing clears four tiles; and Rime, cast
// again from the ice it has just made, can in the end walk across any water at all.
const GALE_AT_MOST = 4;

// can: { kindle, rime, gale }; brambles need Kindle. `shut` is an optional set of tiles to treat as walls.
// With `most`, the glyphs are given the benefit of every doubt.
function flood(start, can, shut, most) {
  const rimeTiles = RIME_TILES;
  const galeTiles = most ? GALE_AT_MOST : GALE_TILES;
  const iced = (x, y) => most && can.rime && x >= 0 && y >= 0 && x < G.world.w && y < G.world.h && klass(x, y) === 2 && airy(x, y);
  const brambles = new Set(G.world.ents.filter((e) => e.type === 'bramble').map((e) => Math.floor(e.x / TS) + ',' + Math.floor((e.y - 6) / TS)));
  const ok = (x, y) => (stand(x, y) || iced(x, y)) && !(shut && shut.has(x + ',' + y)) && (can.kindle || !brambles.has(x + ',' + y));
  const seen = new Set([start.join(',')]);
  const queue = [start];
  const visit = (x, y) => {
    const k = x + ',' + y;
    if (!seen.has(k) && ok(x, y)) {
      seen.add(k);
      queue.push([x, y]);
    }
  };
  while (queue.length) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      visit(x + dx, y + dy);
      if (can.rime) {
        for (let k = 1; k <= rimeTiles; k++) {
          if (!airy(x + dx * k, y + dy * k) || klass(x + dx * k, y + dy * k) !== 2) break;
          if (ok(x + dx * (k + 1), y + dy * (k + 1))) visit(x + dx * (k + 1), y + dy * (k + 1));
        }
      }
      if (can.gale) {
        for (let k = 1; k <= galeTiles; k++) {
          const c = airy(x + dx * k, y + dy * k) ? klass(x + dx * k, y + dy * k) : 1;
          if (c !== 2 && c !== 3) break;
          if (ok(x + dx * (k + 1), y + dy * (k + 1))) visit(x + dx * (k + 1), y + dy * (k + 1));
        }
      }
    }
  }
  return seen;
}

const things = (t, pred) => G.world.spawns.filter((s) => s.t === t && (!pred || pred(s)));
function near(seen, s, r) {
  for (let dy = -(r || 1); dy <= (r || 1); dy++) for (let dx = -(r || 1); dx <= (r || 1); dx++) if (seen.has(s.cx + dx + ',' + (s.cy + dy))) return true;
  return false;
}
const reaches = (seen, list, label) => {
  assert.ok(list.length > 0, 'nothing to look for: ' + label);
  for (const s of list) assert.ok(near(seen, s), label + ' at ' + s.cx + ',' + s.cy + ' should be reachable');
};
const cannot = (seen, list, label) => {
  for (const s of list) assert.ok(!near(seen, s), label + ' at ' + s.cx + ',' + s.cy + ' should NOT be reachable yet');
};
const exitTo = (to) => (s) => s.to.split(':')[0] === to;
const atMost = (start, can) => flood(start, can, null, true);

test('Hearthmere: the square is open, the river needs Rime, the ravine needs Gale', () => {
  const start = prepare('hearthmere', 'j');
  const none = flood(start, {});
  reaches(none, things('lamp'), 'village lamp');
  reaches(none, things('exit', exitTo('woods')), 'east gate');
  reaches(none, things('exit', exitTo('inn')), 'inn door');
  reaches(none, things('exit', exitTo('archive')), 'archive door');
  reaches(none, things('npc'), 'villager');
  cannot(atMost(start, { kindle: 1 }), things('exit', exitTo('shore')), 'west road');
  cannot(atMost(start, { kindle: 1 }), things('exit', exitTo('heights')), 'north road');
  const rime = flood(start, { kindle: 1, rime: 1 });
  reaches(rime, things('exit', exitTo('shore')), 'west road');
  cannot(atMost(start, { kindle: 1, rime: 1 }), things('exit', exitTo('heights')), 'north road');
  reaches(flood(start, { kindle: 1, rime: 1, gale: 1 }), things('exit', exitTo('heights')), 'north road');
});

test('Mossgate Woods: the road reaches the Athenaeum; side treasures need Kindle and Rime', () => {
  const start = prepare('woods', '1');
  const none = flood(start, {});
  reaches(none, things('brazier'), 'door brazier');
  reaches(none, things('exit', exitTo('athenaeum')), 'Athenaeum door');
  reaches(none, things('lamp'), 'waylamp');
  cannot(atMost(start, {}), things('chest', (s) => s.loot === 'heart'), 'bramble-nook chest');
  cannot(atMost(start, { kindle: 1 }), things('chest', (s) => s.loot === 'vessel'), 'islet chest');
  reaches(flood(start, { kindle: 1 }), things('chest', (s) => s.loot === 'heart'), 'bramble-nook chest');
  reaches(flood(start, { kindle: 1, rime: 1 }), things('chest', (s) => s.loot === 'vessel'), 'islet chest');
});

test('Rootbound Athenaeum: Kindle opens the first half, Rime the second', () => {
  const start = prepare('athenaeum', '1');
  const k = flood(start, { kindle: 1 });
  reaches(k, things('brazier', (s) => s.group === 'a'), 'stack brazier');
  reaches(k, things('chest', (s) => s.loot === 'key'), 'key chest');
  reaches(k, things('plate'), 'pressure plate');
  reaches(k, things('pedestal'), 'Rime plinth');
  reaches(k, things('lamp'), 'waylamp');
  cannot(atMost(start, { kindle: 1 }), things('brazier', (s) => s.group === 'b'), 'far-bank brazier');
  cannot(atMost(start, {}), things('chest', (s) => s.loot === 'key'), 'key chest (behind brambles)');
  const r = flood(start, { kindle: 1, rime: 1 });
  reaches(r, things('brazier', (s) => s.group === 'b'), 'far-bank brazier');
  reaches(r, things('boss'), 'the Thornmother');
  reaches(r, things('wardlamp'), 'Lamp of Remembering');
});

test('Glimmermere: no crossing without Rime', () => {
  const start = prepare('shore', '1');
  cannot(atMost(start, { kindle: 1 }), things('exit', exitTo('cloister')), 'Cloister door');
  const r = flood(start, { kindle: 1, rime: 1 });
  reaches(r, things('exit', exitTo('cloister')), 'Cloister door');
  reaches(r, things('chest'), 'islet chest');
  reaches(r, things('npc'), 'Ysa');
});

test('Sunken Cloister: Rime reaches the key and the Gale plinth; only Gale crosses the nave', () => {
  const start = prepare('cloister', '1');
  const r = flood(start, { kindle: 1, rime: 1 });
  reaches(r, things('chest', (s) => s.loot === 'key'), 'key chest');
  reaches(r, things('pedestal'), 'Gale plinth');
  cannot(atMost(start, { kindle: 1, rime: 1 }), things('wheel'), 'wind-wheel');
  cannot(atMost(start, { kindle: 1, rime: 1 }), things('boss'), 'the Tollmaw');
  cannot(atMost(start, { kindle: 1 }), things('pedestal'), 'Gale plinth without Rime');
  const g = flood(start, { kindle: 1, rime: 1, gale: 1 });
  reaches(g, things('wheel'), 'wind-wheel');
  reaches(g, things('boss'), 'the Tollmaw');
  reaches(g, things('wardlamp'), 'Lamp of Mourning');
});

test('Windscar Heights: every tier needs Gale', () => {
  const start = prepare('heights', '1');
  const r = atMost(start, { kindle: 1, rime: 1 });
  cannot(r, things('wheel'), 'wind-wheel');
  cannot(r, things('boss'), 'Tarn');
  const g = flood(start, { kindle: 1, rime: 1, gale: 1 });
  reaches(g, things('wheel'), 'wind-wheel');
  reaches(g, things('boss'), 'Tarn');
  reaches(g, things('wardlamp'), 'Lamp of Parting');
  reaches(g, things('exit', exitTo('solenne')), 'gate of Solenne');
});

test('Solenne: all three words are needed to reach the throne', () => {
  const start = prepare('solenne', '1');
  const all = flood(start, { kindle: 1, rime: 1, gale: 1 });
  reaches(all, things('brazier', (s) => s.group === 'a'), 'wing brazier');
  reaches(all, things('boss'), 'the King');
  reaches(all, things('chest'), 'chest');
  const west = things('brazier', (s) => s.group === 'a' && s.cx < 10);
  assert.strictEqual(west.length, 1);
  cannot(atMost(start, { kindle: 1, gale: 1 }), west, 'west brazier without Rime');
  cannot(atMost(start, { kindle: 1, rime: 1 }), west, 'west brazier without Gale');
});

// The floods above are a model. This is the check that the model tells the truth: every crossing it allows, on
// every map, is made here by the hero in person: cast the glyph, then walk the ice or ride the wind.
test('every crossing the proofs rely on can really be made, with Rime on foot and with Gale in the air', () => {
  h.newGame();
  h.skip();
  for (const f of ['intro', 'taper', 'ambush', 'wick', 'gatelit', 'kindle', 'rime', 'gale', 'ward1', 'ward2']) G.setFlag(f);
  Object.assign(G.state, { glyphs: ['kindle', 'rime', 'gale'], hearts: 10, lumenMax: 10 });
  const DIRS = [[1, 0, 'right'], [-1, 0, 'left'], [0, 1, 'down'], [0, -1, 'up']];
  const p = G.player;
  let made = 0;
  for (const id of Object.keys(G.maps)) {
    G.script.reset();
    G.world.load(id, { link: '1' });
    const edges = [];
    for (let y = 0; y < G.world.h; y++) {
      for (let x = 0; x < G.world.w; x++) {
        if (!stand(x, y)) continue;
        for (const [dx, dy, dir] of DIRS) {
          for (let k = 1; k <= RIME_TILES; k++) {
            if (!airy(x + dx * k, y + dy * k) || klass(x + dx * k, y + dy * k) !== 2) break;
            if (stand(x + dx * (k + 1), y + dy * (k + 1))) edges.push({ glyph: 'rime', x, y, dx, dy, dir, k });
          }
          for (let k = 1; k <= GALE_TILES; k++) {
            const c = airy(x + dx * k, y + dy * k) ? klass(x + dx * k, y + dy * k) : 1;
            if (c !== 2 && c !== 3) break;
            if (stand(x + dx * (k + 1), y + dy * (k + 1))) edges.push({ glyph: 'gale', x, y, dx, dy, dir, k });
          }
        }
      }
    }
    // this is a test of ground and glyphs; whatever lives here would only get in the way
    for (const e of G.world.ents) if (e.type === 'enemy' || e.type === 'zone') e.dead = true;
    h.step(2);
    for (const e of edges) {
      const label = id + ': ' + e.glyph + ' over ' + e.k + ' from ' + e.x + ',' + e.y + ' going ' + e.dir;
      const beyond = () => (Math.floor(p.x / TS) - e.x) * e.dx + (Math.floor((p.y - 3) / TS) - e.y) * e.dy >= e.k + 1;
      G.world.ice.fill(0);
      G.script.reset();
      G.game.mode = 'play';
      p.control = true;
      p.place(e.x * TS + 8, e.y * TS + 11, e.dir);
      p.castCd = 0;
      G.state.hp = 20;
      G.state.lumen = 10;
      G.state.glyph = e.glyph;
      h.step(1);
      G.input.tap('magic');
      if (e.glyph === 'rime') {
        h.step(36);
        G.input.sim(e.dir, true);
        for (let f = 0; f < 150 && !beyond(); f++) h.step(1);
        G.input.sim(e.dir, false);
      } else h.step(30);
      assert.ok(beyond(), label + ' fell short at ' + (p.x / TS).toFixed(1) + ',' + (p.y / TS).toFixed(1));
      assert.strictEqual(G.state.hp, 20, label + ' cost health');
      h.step(2);
      made++;
    }
  }
  assert.ok(made > 500, 'expected hundreds of crossings, made ' + made);
});

// Mechanisms, worked for real from somewhere the hero can actually stand at that point in the night.
// Doors that a puzzle or a key opens are stood open here (the story test works those for real); what is left is
// the ground itself, and what the glyphs can and cannot do across it.
function workshop(id) {
  const start = prepare(id, '1');
  Object.assign(G.state, { glyphs: ['kindle', 'rime', 'gale'], hearts: 10, hp: 20, lumenMax: 10 });
  for (const e of G.world.ents) {
    if (e.type === 'enemy' || e.type === 'zone' || e.type === 'lock' || e.type === 'ward' || (e.type === 'gate' && !e.spec.arena)) e.dead = true;
  }
  h.step(2);
  return start;
}
function tryCast(glyph, cx, cy, dir, frames) {
  const p = G.player;
  G.script.reset();
  G.game.mode = 'play';
  p.control = true;
  p.place(cx * TS + 8, cy * TS + 11, dir);
  p.castCd = 0;
  G.state.lumen = 10;
  G.state.glyph = glyph;
  h.step(1);
  G.input.tap('magic');
  h.step(frames);
}

test('every brazier and bramble that bars the way can be reached by a real bolt of Kindle', () => {
  const FACING = [[1, 0, 'left'], [-1, 0, 'right'], [0, 1, 'up'], [0, -1, 'down']];
  let worked = 0;
  for (const [id, can] of [['woods', { kindle: 1 }], ['athenaeum', { kindle: 1, rime: 1 }], ['solenne', { kindle: 1, rime: 1, gale: 1 }]]) {
    const start = workshop(id);
    // brambles first, as the hero must; and each one from a place that can be reached while it still stands
    const targets = G.world.ents.filter((e) => e.type === 'bramble').concat(G.world.ents.filter((e) => e.type === 'brazier' && !e.lit));
    assert.ok(targets.length > 0, id + ' should have something to set fire to');
    for (const t of targets) {
      const tx = Math.floor(t.x / TS);
      const ty = Math.floor((t.y - 6) / TS);
      const seen = flood(start, can, t.type === 'bramble' ? new Set([tx + ',' + ty]) : null);
      let from = null;
      for (const [dx, dy, dir] of FACING) {
        for (let k = 1; k <= 8 && !from; k++) {
          if (!seen.has(tx + dx * k + ',' + (ty + dy * k))) continue;
          tryCast('kindle', tx + dx * k, ty + dy * k, dir, 70);
          if (t.lit || t.burning || t.dead) from = [tx + dx * k, ty + dy * k];
        }
      }
      assert.ok(from, id + ': no standing place from which Kindle reaches the ' + t.type + ' at ' + tx + ',' + ty);
      worked++;
    }
  }
  assert.ok(worked >= 8, 'expected a good handful of braziers and brambles, found ' + worked);
});

test('every wind-wheel can be set turning by a real gust of Gale', () => {
  let worked = 0;
  for (const id of ['cloister', 'heights']) {
    const seen = flood(workshop(id), { kindle: 1, rime: 1, gale: 1 });
    const wheels = G.world.ents.filter((e) => e.type === 'wheel');
    assert.ok(wheels.length > 0, id + ' should have wind-wheels');
    for (const w of wheels) {
      const wx = Math.floor(w.x / TS);
      const wy = Math.floor((w.y - 6) / TS);
      let from = null;
      for (let cy = wy - 1; cy <= wy + 2 && !from; cy++) {
        for (let cx = wx - 5; cx <= wx + 5 && !from; cx++) {
          if (!seen.has(cx + ',' + cy)) continue;
          for (const dir of ['left', 'right', 'up', 'down']) {
            tryCast('gale', cx, cy, dir, 30);
            if (w.on) {
              from = [cx, cy, dir];
              break;
            }
          }
        }
      }
      assert.ok(from, id + ': no standing place from which Gale turns the wheel at ' + wx + ',' + wy);
      worked++;
    }
  }
  assert.ok(worked >= 4, 'expected several wheels, found ' + worked);
});

// The other half of the same question: a bolt of Kindle flies a long way, and water and pits do not stop it.
// From everywhere the hero can stand *without* the glyph a brazier is meant to need, at every height within the
// tile, real bolts are fired at it along every lane that could possibly touch it. None may light it.
function kindleMustNotReach(id, can, pick, label) {
  const start = workshop(id);
  const seen = atMost(start, can);
  const targets = G.world.ents.filter((e) => e.type === 'brazier' && !e.lit && pick(e));
  assert.ok(targets.length > 0, id + ': nothing to guard (' + label + ')');
  const p = G.player;
  for (const t of targets) {
    const tx = Math.floor(t.x / TS);
    const ty = Math.floor((t.y - 6) / TS);
    const tries = [];
    for (let k = 1; k <= 10; k++) {
      for (const side of [-1, 0, 1]) {
        tries.push([tx - k, ty + side, 'right'], [tx + k, ty + side, 'left'], [tx + side, ty - k, 'down'], [tx + side, ty + k, 'up']);
      }
    }
    for (const [cx, cy, dir] of tries) {
      if (!seen.has(cx + ',' + cy)) continue;
      for (const off of [-4, 0, 4]) {
        tryCast('kindle', cx, cy, dir, 0);
        // nudge within the tile, across the line of fire, before the bolt is loosed
        if (dir === 'left' || dir === 'right') p.y += off;
        else p.x += off;
        p.castCd = 0;
        G.state.lumen = 10;
        G.input.tap('magic');
        h.step(62);
        assert.ok(!t.lit, id + ': ' + label + ' at ' + tx + ',' + ty + ' was lit from ' + cx + ',' + cy + ' facing ' + dir + ' (offset ' + off + ')');
      }
    }
  }
}

test('Kindle cannot reach across to the braziers that Rime and Gale are meant to guard', () => {
  kindleMustNotReach('athenaeum', { kindle: 1 }, (e) => e.group === 'b', 'far-bank brazier without Rime');
  kindleMustNotReach('solenne', { kindle: 1, gale: 1 }, (e) => e.group === 'a' && e.x < 10 * TS, 'west brazier without Rime');
  kindleMustNotReach('solenne', { kindle: 1, rime: 1 }, (e) => e.group === 'a' && e.x < 10 * TS, 'west brazier without Gale');
});
