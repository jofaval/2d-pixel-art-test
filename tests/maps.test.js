'use strict';
const test = require('node:test');
const assert = require('node:assert');
const h = require('./helpers/headless');

const { G } = h.boot();
const ids = Object.keys(G.maps);
const parsed = {};
for (const id of ids) {
  G.maps[id].id = id;
  parsed[id] = G.world.parse(G.maps[id]);
}
const spawns = (id, t) => parsed[id].spawns.filter((s) => s.t === t);

test('every map is rectangular and uses only known characters', () => {
  assert.ok(ids.length >= 10);
  for (const id of ids) {
    const rows = G.maps[id].rows;
    for (const r of rows) assert.strictEqual(r.length, rows[0].length, id + ': ragged row "' + r + '"');
    assert.ok(G.THEMES[G.maps[id].theme], id + ': unknown theme');
  }
});

test('every placed thing has a factory and refers to real art', () => {
  for (const id of ids) {
    for (const s of parsed[id].spawns) {
      assert.ok(G.things[s.t], id + ': no factory for "' + s.t + '"');
      if (s.t === 'enemy') assert.ok(G.ENEMY_KINDS[s.k], id + ': unknown enemy ' + s.k);
      if (s.t === 'boss') assert.ok(G.BOSS[s.k], id + ': unknown boss ' + s.k);
      if (s.t === 'house') assert.ok(G.PROPS[typeof s.k === 'function' ? s.k() : s.k], id + ': unknown house ' + s.k);
      if (s.t === 'deco' || (s.t === 'prop' && !['tree', 'bush', 'rock'].includes(s.k))) assert.ok(G.PROPS[s.k], id + ': unknown prop ' + s.k);
      if (s.t === 'npc') {
        assert.ok(s.id === 'pell' || G.spr.npc[s.sprite || s.id], id + ': npc sprite ' + s.id);
        assert.ok(G.story.TALK[s.id], id + ': npc ' + s.id + ' has nothing to say');
      }
      if (s.t === 'pedestal') assert.ok(G.GLYPHS[s.glyph] && G.story.scripts['learn_' + s.glyph], id + ': pedestal ' + s.glyph);
      if (s.t === 'wardlamp') assert.ok(G.story.scripts[s.id], id + ': wardlamp script ' + s.id);
      if (s.t === 'zone') assert.ok(G.story.scripts[s.id], id + ': zone script ' + s.id);
    }
  }
});

test('exits are paired with an exit on the destination map', () => {
  for (const id of ids) {
    for (const s of spawns(id, 'exit')) {
      const [to, link] = s.to.split(':');
      assert.ok(G.maps[to], id + ': exit to unknown map ' + to);
      const back = spawns(to, 'exit').filter((e) => e.ch === link);
      assert.ok(back.length > 0, id + ': exit "' + s.ch + '" points at ' + s.to + ' which does not exist');
      for (const b of back) assert.strictEqual(b.to, id + ':' + s.ch, to + ': exit "' + link + '" should lead back to ' + id + ':' + s.ch);
    }
  }
});

test('arriving through any exit leaves the hero on open ground, clear of the doorway', () => {
  h.newGame();
  h.skip();
  for (const f of ['taper', 'wick', 'gatelit', 'kindle', 'rime', 'gale', 'ward1', 'ward2', 'ward3']) G.setFlag(f);
  G.game.godMode = true;
  for (const id of ids) {
    const links = new Set(spawns(id, 'exit').map((s) => s.ch));
    for (const link of links) {
      G.script.reset();
      G.player.control = true;
      G.game.mode = 'play';
      G.world.load(id, { link });
      const p = G.player;
      assert.ok(!G.world.blocked(p.x - 5, p.y - 7, 10, 8, p, 'static'), id + ':' + link + ' arrival is blocked at ' + p.x + ',' + p.y);
      G.script.reset();
      G.player.control = true;
      G.game.mode = 'play';
      h.step(20);
      assert.strictEqual(G.world.id, id, id + ':' + link + ' immediately leaves the map again');
    }
  }
  G.game.godMode = false;
});

test('every annal of the Aurel is placed exactly once', () => {
  const count = {};
  for (const id of ids) {
    for (const s of parsed[id].spawns) {
      const lore = s.t === 'stele' ? s.lore : s.t === 'chest' && /^lore:/.test(s.loot || '') ? s.loot.slice(5) : null;
      if (!lore) continue;
      assert.ok(G.story.LORE[lore], id + ': unknown lore "' + lore + '"');
      count[lore] = (count[lore] || 0) + 1;
    }
  }
  for (const k of G.story.LORE_ORDER) assert.strictEqual(count[k], 1, 'lore "' + k + '" placed ' + (count[k] || 0) + ' times');
  assert.strictEqual(Object.keys(G.story.LORE).length, G.story.LORE_ORDER.length);
});

test('map triggers refer to mechanisms that exist on the same map', () => {
  for (const id of ids) {
    for (const t of G.maps[id].triggers || []) {
      for (const c of Array.isArray(t.if) ? t.if : [t.if]) {
        const [kind, arg] = c.split(':');
        const type = { braziers: 'brazier', plates: 'plate', wheels: 'wheel' }[kind];
        if (type) assert.ok(spawns(id, type).some((s) => (s.group || 'a') === arg), id + ': trigger ' + t.id + ' needs ' + c);
        if (kind === 'lamps') assert.ok(spawns(id, 'lamp').length >= +arg, id + ': not enough lamps for ' + c);
      }
      for (const a of t.then) {
        const [kind, arg] = a.split(':');
        if (kind === 'open') assert.ok(parsed[id].spawns.some((s) => (s.t === 'gate' || s.t === 'ward') && s.id === arg), id + ': nothing to open for ' + a);
        if (kind === 'chest') assert.ok(spawns(id, 'chest').some((s) => s.id === arg), id + ': no chest for ' + a);
      }
    }
  }
});

test('every region asks for music that the soundtrack provides', () => {
  const tracks = new Set((G.audio.tracks || []).map((t) => t.id));
  assert.ok(tracks.size >= 12, 'soundtrack should list 12 tracks');
  for (const id of ids) {
    const def = G.maps[id];
    const music = typeof def.music === 'function' ? def.music() : def.music || G.THEMES[def.theme].music;
    assert.ok(tracks.has(music), id + ': unknown track ' + music);
  }
  for (const t of ['title', 'boss', 'king', 'memory', 'ending']) assert.ok(tracks.has(t), 'missing track ' + t);
});

test('the typeface can render every character the story uses', () => {
  const texts = [];
  const walk = (v) => {
    if (typeof v === 'string') texts.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(G.story.TALK);
  walk(G.story.LORE);
  walk(G.story.KNOCK);
  walk(G.BESTIARY);
  walk(G.vale.PLACES.map((pl) => pl.text));
  for (const k of Object.keys(G.GLYPHS)) texts.push(G.GLYPHS[k].desc);
  for (const fn of Object.values(G.story.scripts)) {
    for (const m of String(fn).matchAll(/'((?:[^'\\]|\\.)*)'/g)) texts.push(JSON.parse('"' + m[1].replace(/\\'/g, "'").replace(/"/g, '\\"') + '"'));
  }
  const missing = new Set();
  for (const t of texts) for (const tok of G.font.tokens(t)) if (!G.font.has(tok.ch)) missing.add(tok.ch);
  assert.deepStrictEqual([...missing], [], 'glyphs missing from the font: ' + [...missing].join(' '));
});

test('the journal map shows every place, and its tally follows what has really been found', () => {
  const owner = {};
  for (const pl of G.vale.PLACES) {
    for (const m of pl.maps) {
      assert.ok(G.maps[m], pl.id + ' lists an unknown map ' + m);
      assert.ok(!owner[m], m + ' is on the sheet twice');
      owner[m] = pl.id;
    }
    if (pl.ward) assert.ok(G.story.scripts[pl.ward], pl.id + ': no such Wardlamp ' + pl.ward);
  }
  for (const id of ids) assert.ok(owner[id], id + ' is missing from the map of Vael');

  h.newGame();
  h.skip();
  const total = (k) => G.vale.PLACES.reduce((n, pl) => n + G.menuTally(pl)[k][1], 0);
  assert.strictEqual(total('annals'), G.story.LORE_ORDER.length);
  for (const pl of G.vale.PLACES) assert.deepStrictEqual([G.menuTally(pl).annals[0], G.menuTally(pl).chests[0]], [0, 0], pl.id + ' should start with nothing found');

  // Light, read and open everything through the objects themselves: every count must come out full.
  for (const pl of G.vale.PLACES) {
    for (const m of pl.maps) {
      G.world.load(m);
      for (const e of G.world.ents.slice()) {
        if (e.type === 'lamp') e.ignite(true);
        else if (e.type === 'stele') e.interact();
        else if (e.type === 'chest') {
          if (e.hidden) e.reveal();
          e.interact();
        } else continue;
        h.skip();
      }
    }
    const t = G.menuTally(pl);
    for (const k of ['lamps', 'annals', 'chests']) assert.strictEqual(t[k][0], t[k][1], pl.id + ': ' + k + ' ' + t[k].join(' of '));
  }
});
