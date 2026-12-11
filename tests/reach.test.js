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
  for (const f of ['taper', 'wick', 'kindle', 'rime', 'gale']) G.setFlag(f);
  G.script.reset();
  G.player.control = true;
  G.game.mode = 'play';
  G.world.load(id, { link });
  return [Math.floor(G.player.x / TS), Math.floor((G.player.y - 3) / TS)];
}

const stand = (cx, cy) => cx >= 0 && cy >= 0 && cx < G.world.w && cy < G.world.h && !G.world.blocked(cx * TS + 3, cy * TS + 4, 10, 8, null, 'static');
const airy = (cx, cy) => cx >= 0 && cy >= 0 && cx < G.world.w && cy < G.world.h && !G.world.blocked(cx * TS + 3, cy * TS + 4, 10, 8, null, 'fly');
const klass = (cx, cy) => G.world.walk[cy * G.world.w + cx];

// can: { kindle, rime, gale }. Brambles need Kindle; Rime bridges up to five tiles of water in a line;
// Gale clears up to four tiles of pit or water.
function flood(start, can) {
  const brambles = new Set(G.world.ents.filter((e) => e.type === 'bramble').map((e) => Math.floor(e.x / TS) + ',' + Math.floor((e.y - 6) / TS)));
  const ok = (x, y) => stand(x, y) && (can.kindle || !brambles.has(x + ',' + y));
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
        for (let k = 1; k <= 5; k++) {
          if (!airy(x + dx * k, y + dy * k) || klass(x + dx * k, y + dy * k) !== 2) break;
          if (ok(x + dx * (k + 1), y + dy * (k + 1))) visit(x + dx * (k + 1), y + dy * (k + 1));
        }
      }
      if (can.gale) {
        for (let k = 1; k <= 4; k++) {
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

test('Hearthmere: the square is open, the river needs Rime, the ravine needs Gale', () => {
  const start = prepare('hearthmere', 'j');
  const none = flood(start, {});
  reaches(none, things('lamp'), 'village lamp');
  reaches(none, things('exit', exitTo('woods')), 'east gate');
  reaches(none, things('exit', exitTo('inn')), 'inn door');
  reaches(none, things('exit', exitTo('archive')), 'archive door');
  reaches(none, things('npc'), 'villager');
  cannot(none, things('exit', exitTo('shore')), 'west road');
  cannot(none, things('exit', exitTo('heights')), 'north road');
  const rime = flood(start, { kindle: 1, rime: 1 });
  reaches(rime, things('exit', exitTo('shore')), 'west road');
  cannot(rime, things('exit', exitTo('heights')), 'north road');
  reaches(flood(start, { kindle: 1, rime: 1, gale: 1 }), things('exit', exitTo('heights')), 'north road');
});

test('Mossgate Woods: the road reaches the Athenaeum; side treasures need Kindle and Rime', () => {
  const start = prepare('woods', '1');
  const none = flood(start, {});
  reaches(none, things('brazier'), 'door brazier');
  reaches(none, things('exit', exitTo('athenaeum')), 'Athenaeum door');
  reaches(none, things('lamp'), 'waylamp');
  cannot(none, things('chest', (s) => s.loot === 'heart'), 'bramble-nook chest');
  cannot(none, things('chest', (s) => s.loot === 'vessel'), 'islet chest');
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
  cannot(k, things('brazier', (s) => s.group === 'b'), 'far-bank brazier');
  cannot(flood(start, {}), things('chest', (s) => s.loot === 'key'), 'key chest (behind brambles)');
  const r = flood(start, { kindle: 1, rime: 1 });
  reaches(r, things('brazier', (s) => s.group === 'b'), 'far-bank brazier');
  reaches(r, things('boss'), 'the Thornmother');
  reaches(r, things('wardlamp'), 'Lamp of Remembering');
});

test('Glimmermere: no crossing without Rime', () => {
  const start = prepare('shore', '1');
  cannot(flood(start, { kindle: 1 }), things('exit', exitTo('cloister')), 'Cloister door');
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
  cannot(r, things('wheel'), 'wind-wheel');
  cannot(r, things('boss'), 'the Tollmaw');
  cannot(flood(start, { kindle: 1 }), things('pedestal'), 'Gale plinth without Rime');
  const g = flood(start, { kindle: 1, rime: 1, gale: 1 });
  reaches(g, things('wheel'), 'wind-wheel');
  reaches(g, things('boss'), 'the Tollmaw');
  reaches(g, things('wardlamp'), 'Lamp of Mourning');
});

test('Windscar Heights: every tier needs Gale', () => {
  const start = prepare('heights', '1');
  const r = flood(start, { kindle: 1, rime: 1 });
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
  cannot(flood(start, { kindle: 1, gale: 1 }), west, 'west brazier without Rime');
  cannot(flood(start, { kindle: 1, rime: 1 }), west, 'west brazier without Gale');
});
