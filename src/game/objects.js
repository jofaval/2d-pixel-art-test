(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const U = G.U;
  const TS = 16;
  const things = (G.things = G.things || {});

  const footX = (s) => s.cx * TS + 8;
  const footY = (s) => s.cy * TS + 14;
  const cellHash = (s, salt) => U.hash2(s.cx, s.cy, salt || 1);
  // Persistent key for a placed thing: always namespaced by map, so ids may repeat between maps.
  const pid = (s) => G.world.id + '@' + (s.id || s.cx + ',' + s.cy);
  const sfx = (id, o) => G.audio && G.audio.sfx && G.audio.sfx(id, o);

  function drawProp(ctx) {
    const d = this.def;
    ctx.drawImage(d.frames[this.frame | 0], Math.round(this.x - d.ax), Math.round(this.y - d.ay));
  }

  function prop(kind, x, y, extra) {
    const def = G.PROPS[kind];
    if (!def) throw new Error('Unknown prop: ' + kind);
    const e = Object.assign({ type: 'prop', kind, def, x, y, frame: 0, draw: drawProp, staticBox: def.box, layer: def.flat ? 'flat' : undefined, cull: Math.max(72, def.w), tall: def.h }, extra || {});
    if (def.shadow) G.world.shadowAt(x, y - 1, def.shadow[0], def.shadow[1]);
    return e;
  }
  G.makeProp = prop;

  function flameAt(ctx, set, x, y, phase) {
    const f = G.spr.flame[set];
    const fr = f[(Math.floor(G.frame / 6) + (phase | 0)) % f.length];
    ctx.drawImage(fr, Math.round(x - fr.width / 2), Math.round(y - fr.height));
  }
  G.flameAt = flameAt;

  const flick = (seed) => 0.9 + 0.1 * Math.sin(G.frame * 0.21 + seed * 9) + 0.04 * Math.sin(G.frame * 0.53 + seed * 5);

  // ---------------------------------------------------------------- scenery
  things.none = () => null;

  things.prop = function (s, world) {
    const th = world.theme;
    let k = s.k;
    if (k === 'tree') k = th.tree[(cellHash(s, 3) * th.tree.length) | 0];
    else if (k === 'bush') k = th.bush[(cellHash(s, 4) * th.bush.length) | 0];
    else if (k === 'rock') k = th.rock[(cellHash(s, 5) * th.rock.length) | 0];
    else if (k === 'pillar' && th.pillar) k = th.pillar;
    else if (k === 'block' && th.block) k = th.block;
    const jx = s.k === 'tree' ? Math.round((cellHash(s, 6) - 0.5) * 6) : 0;
    const jy = s.k === 'tree' ? Math.round((cellHash(s, 7) - 0.5) * 4) : 0;
    const e = prop(k, footX(s) + jx, footY(s) + jy);
    if (s.k === 'statue' && G.flag && G.flag('dawn')) e.def = G.PROPS.statueLit;
    return e;
  };

  things.deco = function (s, world) {
    let k = s.k;
    if (k === 'banner' && world.theme.banner) k = world.theme.banner;
    const def = G.PROPS[k];
    const e = prop(k, footX(s), s.cy * TS + (def.wall ? 15 + (s.dy || 0) : 14));
    if (k.indexOf('banner') === 0) e.y -= 12;
    e.staticBox = def.wall ? null : def.box;
    e.sortY = e.y - (def.wall ? 30 : 0);
    if (s.fire) {
      e.glow = function (ctx) {
        flameAt(ctx, 'l', this.x, this.y - 3, 2);
      };
      e.light = function (L, cx, cy) {
        L.add(this.x - cx, this.y - cy - 8, 76 * flick(this.x), 'fire', 0.95);
      };
      e.update = function () {
        if (G.frame % 9 === 0) G.fx.embers(this.x + U.rrange(-6, 6), this.y - 12, 1);
      };
    }
    return e;
  };

  things.torch = function (s) {
    const e = prop('torch', footX(s), s.cy * TS + 9);
    e.staticBox = null;
    e.sortY = e.y - 30;
    e.glow = function (ctx) {
      flameAt(ctx, 's', this.x, this.y - 6, this.x);
    };
    e.light = function (L, cx, cy) {
      L.add(this.x - cx, this.y - cy - 6, 58 * flick(this.x), 'fire', 0.9);
    };
    return e;
  };

  things.light = function (s) {
    return {
      type: 'light', x: footX(s), y: footY(s) - (s.dy || 0), hidden: false, draw() {}, layer: 'flat',
      light(L, cx, cy) {
        L.add(this.x - cx, this.y - cy, (s.r || 48) * (s.steady ? 1 : flick(this.x)), s.c || 'lamp', s.a === undefined ? 0.9 : s.a);
      },
    };
  };

  things.shroom = function (s) {
    const e = prop(cellHash(s, 9) < 0.7 ? 'shroom' : 'shroomV', footX(s), footY(s));
    const col = e.kind === 'shroom' ? 'teal' : 'gloam';
    e.light = function (L, cx, cy) {
      L.add(this.x - cx, this.y - cy - 3, 26, col, 0.55 + 0.1 * Math.sin(G.frame * 0.05 + this.x));
    };
    e.glow = function (ctx) {
      drawProp.call(this, ctx);
    };
    return e;
  };

  things.fence = function (s, world) {
    const same = (dx, dy) => {
      const r = world.def.rows[s.cy + dy];
      return r && r[s.cx + dx] === s.ch;
    };
    const horiz = same(-1, 0) || same(1, 0);
    const vert = same(0, -1) || same(0, 1);
    return prop(horiz && vert ? 'fencePost' : vert ? 'fenceV' : 'fenceH', footX(s), footY(s) - 2);
  };

  things.grass = function (s) {
    return {
      type: 'grass', def: G.PROPS.grass, x: footX(s), y: footY(s), frame: 0, sway: cellHash(s, 2) * 100, rustle: 0, cuttable: true,
      hurtbox: [-7, -10, 14, 11],
      update() {
        const p = G.player;
        if (p && Math.abs(p.x - this.x) < 9 && Math.abs(p.y - this.y) < 7 && p.moving) {
          if (this.rustle <= 0 && U.chance(0.3)) G.fx.leaves(this.x, this.y - 6, 1);
          this.rustle = 0.3;
        }
        if (this.rustle > 0) this.rustle -= G.DT;
        this.frame = this.rustle > 0 ? 1 + (Math.floor(G.frame / 5) % 3) : Math.floor(G.frame / 28 + this.sway) % 4;
      },
      draw: drawProp,
      onHit(h) {
        if (h.kind !== 'sword' && h.kind !== 'kindle' && h.kind !== 'gale') return false;
        this.dead = true;
        G.fx.leaves(this.x, this.y - 6, 7);
        sfx('grass', { vol: 0.7 });
        if (h.kind === 'kindle') G.fx.embers(this.x, this.y - 4, 5);
        G.drops(this.x, this.y - 4, { glint: 0.12, heart: 0.04, mote: 0.05 });
        return false;
      },
    };
  };

  things.pot = function (s) {
    const e = prop(s.k, footX(s), footY(s));
    e.type = 'pot';
    e.solid = true;
    e.box = e.def.box;
    e.staticBox = null;
    e.hurtbox = [-7, -12, 14, 13];
    e.onHit = function (h) {
      if (h.kind !== 'sword' && h.kind !== 'kindle' && h.kind !== 'gale') return false;
      this.dead = true;
      G.fx.shards(this.x, this.y - 6, 9, this.kind === 'pot' ? ['br5', 'br4', 'br3'] : ['br4', 'br3', 'br2']);
      G.fx.dust(this.x, this.y - 2, 5);
      sfx('pot');
      G.drops(this.x, this.y - 4, s.loot || { glint: 0.55, heart: 0.14, mote: 0.14 });
      return true;
    };
    return e;
  };

  // ---------------------------------------------------------------- buildings
  things.house = function (s, world) {
    const kind = typeof s.k === 'function' ? s.k() : s.k;
    const def = G.PROPS[kind];
    const x = s.cx * TS;
    const y = (s.cy + 1) * TS - 1;
    const e = { type: 'house', kind, def, x, y, frame: 0, cull: def.w + 80, tall: def.h, puff: cellHash(s, 1) * 3 };
    e.draw = function (ctx) {
      ctx.drawImage(this.def.frames[0], Math.round(this.x - this.def.ax), Math.round(this.y - this.def.ay));
    };
    const [cw, ch] = def.cells;
    const door = s.open ? def.doorCell : -1;
    const top = (s.cy - ch + 1) * TS;
    if (ch > 1) world.addBlock(x, top, cw * TS, (ch - 1) * TS, e);
    for (let i = 0; i < cw; i++) if (i !== door) world.addBlock(x + i * TS, s.cy * TS, TS, TS, e);
    world.shadowAt(x + (cw * TS) / 2 + 6, y + 2, cw * 9, 6);
    e.light = function (L, cx, cy) {
      const d = this.def;
      for (const w of d.windows || []) L.add(this.x + w[0] - cx, this.y + w[1] - cy, 30, 'lamp', 0.8 * flick(this.x + w[0]));
      if (d.doorLight) L.add(this.x + d.doorLight[0] - cx, this.y + d.doorLight[1] - cy, 22, 'lamp', 0.35);
      if (this.kind === 'lamphouseLit') L.add(this.x + 26 - cx, this.y - 80 - cy, 120, 'gold', 0.9 * flick(3));
    };
    e.update = function () {
      const d = this.def;
      if (d.chimney && s.smoke !== false) {
        this.puff -= G.DT;
        if (this.puff <= 0) {
          this.puff = 0.5 + Math.random() * 0.5;
          G.fx.spawn({ x: this.x + d.chimney[0], y: this.y + d.chimney[1], vx: 5 + Math.random() * 5, vy: -9, life: 2.6, size: 3, cols: ['st4', 'st3', 'st2', 'st1'], drag: 0.995, shrink: 0.6 });
        }
      }
    };
    if (s.knock && door < 0 && def.doorCell !== undefined) {
      world.add({
        type: 'knock', x: x + def.doorCell * TS + 8, y: y + 2, draw() {}, layer: 'flat', prompt: 'Knock',
        ibox: [-7, -6, 14, 10],
        interact() {
          sfx('locked', { pitch: 0.8 });
          G.script.run(G.story.knock(s.knock));
        },
      });
    }
    return e;
  };

  things.aqueduct = function (s, world) {
    const def = G.PROPS[s.k || 'aqueduct'];
    const x = s.cx * TS;
    const y = (s.cy + 1) * TS - 1;
    const e = { type: 'aqueduct', def, x, y, frame: 0, cull: def.w + 40, tall: def.h, sortY: y - 4 };
    e.draw = function (ctx) {
      ctx.drawImage(this.def.frames[0], Math.round(this.x), Math.round(this.y - this.def.ay));
    };
    for (let i = 0; i <= def.piers; i++) {
      if (i * def.span + 20 > def.w) break;
      world.addBlock(x + i * def.span + 1, y - 12, 18, 13, e);
      world.shadowAt(x + i * def.span + 14, y + 1, 16, 6);
    }
    return e;
  };

  // ---------------------------------------------------------------- lamps & fire
  // Waylamps: the lamplighter's craft, and the game's save points.
  things.lamp = function (s) {
    const id = s.id || pid(s);
    const e = prop('lamp', footX(s), footY(s));
    e.type = 'lamp';
    e.id = id;
    e.lit = !!G.state.lamps[id] || !!s.lit;
    e.story = s.story || null;
    e.def = G.PROPS[e.lit ? 'lampLit' : 'lamp'];
    e.ibox = [-10, -8, 20, 18];
    e.hurtbox = [-5, -34, 10, 34];
    Object.defineProperty(e, 'prompt', { get() { return this.lit ? 'Rest' : 'Light'; } });
    e.ignite = function (quiet) {
      if (this.lit) return;
      this.lit = true;
      this.def = G.PROPS.lampLit;
      G.state.lamps[this.id] = 1;
      if (!quiet) {
        sfx('lamp');
        G.fx.sparkle(this.x, this.y - 28, 12);
        G.fx.ring(this.x, this.y - 26, { r0: 3, r1: 30, life: 0.6, cols: ['au4', 'au3', 'au2'], layer: 'glow' });
      }
    };
    e.interact = function () {
      if (!this.lit) {
        if (this.story && G.story.lampGate && !G.story.lampGate(this)) return;
        if (!G.flag('taper') && !G.hasGlyph('kindle')) {
          G.script.run(G.story.simple(null, 'An old waylamp, cold and dark. You have nothing to light it with.'));
          return;
        }
        this.ignite();
        G.game.onLampLit(this);
        return;
      }
      G.game.restAt(this);
    };
    e.onHit = function (h) {
      if (h.kind === 'kindle' && !this.lit && !(this.story && G.story.lampGate && !G.story.lampGate(this))) {
        this.ignite();
        G.game.onLampLit(this);
      }
      return false;
    };
    e.light = function (L, cx, cy) {
      if (this.lit) L.add(this.x - cx, this.y - cy - 27, 84 * flick(this.x), 'lamp', 1);
    };
    e.glow = function (ctx) {
      if (this.lit) ctx.drawImage(this.def.frames[0], 0, 0, this.def.w, 15, Math.round(this.x - this.def.ax), Math.round(this.y - this.def.ay), this.def.w, 15);
    };
    return e;
  };

  things.brazier = function (s) {
    const id = pid(s);
    const e = prop('brazier', footX(s), footY(s));
    e.type = 'brazier';
    e.group = s.group || 'a';
    e.id = id;
    e.timed = s.timed || 0;
    e.timer = 0;
    e.lit = !!s.lit || (!s.timed && !!G.state.flags['bz:' + id]);
    // One pixel short of the tile's top edge, so a bolt skimming the bottom of the row above cannot clip it.
    e.hurtbox = [-7, -13, 14, 14];
    e.ignite = function () {
      if (this.lit) {
        if (this.timed) this.timer = this.timed;
        return;
      }
      this.lit = true;
      this.timer = this.timed;
      if (!this.timed) G.state.flags['bz:' + this.id] = 1;
      sfx('brazier');
      G.fx.embers(this.x, this.y - 12, 10);
      G.game.checkTriggers();
    };
    e.douse = function () {
      if (!this.lit || s.lit) return;
      this.lit = false;
      delete G.state.flags['bz:' + this.id];
      G.fx.burst(this.x, this.y - 10, 6, { smin: 5, smax: 20, life: 0.6, cols: ['st4', 'st3', 'st2'], vy: -16 });
    };
    e.onHit = function (h) {
      if (h.kind === 'kindle') this.ignite();
      else if (h.kind === 'rime' && this.timed) this.douse();
      return h.kind === 'kindle';
    };
    e.update = function () {
      if (this.lit && this.timed) {
        this.timer -= G.DT;
        if (this.timer <= 0 && !G.game.triggerDone(this.group)) this.douse();
      }
      if (this.lit && G.frame % 14 === 0) G.fx.embers(this.x + U.rrange(-3, 3), this.y - 14, 1);
    };
    e.glow = function (ctx) {
      if (this.lit) flameAt(ctx, this.timed && this.timer < 2 ? 's' : 'm', this.x, this.y - 9, this.x);
    };
    e.light = function (L, cx, cy) {
      if (this.lit) L.add(this.x - cx, this.y - cy - 10, 72 * flick(this.x), 'fire', 1);
    };
    return e;
  };

  // ---------------------------------------------------------------- readable things
  things.sign = function (s) {
    const e = prop('sign', footX(s), footY(s));
    e.type = 'sign';
    e.prompt = 'Read';
    e.ibox = [-9, -8, 18, 18];
    e.interact = function () {
      G.script.run(G.story.simple(null, s.text));
    };
    return e;
  };

  things.stele = function (s) {
    const e = prop(G.state.lore[s.lore] ? 'steleRead' : 'stele', footX(s), footY(s));
    e.type = 'stele';
    e.prompt = 'Read';
    e.ibox = [-9, -8, 18, 18];
    e.interact = function () {
      const fresh = !G.state.lore[s.lore];
      G.state.lore[s.lore] = 1;
      this.def = G.PROPS.steleRead;
      G.script.run(G.story.readLore(s.lore, fresh));
    };
    e.light = function (L, cx, cy) {
      if (!G.state.lore[s.lore]) L.add(this.x - cx, this.y - cy - 8, 24, 'teal', 0.5 + 0.15 * Math.sin(G.frame * 0.06));
    };
    e.glow = function (ctx) {
      if (!G.state.lore[s.lore] && Math.sin(G.frame * 0.06) > -0.2) ctx.drawImage(this.def.frames[0], 2, 4, 9, 9, Math.round(this.x - this.def.ax + 2), Math.round(this.y - this.def.ay + 4), 9, 9);
    };
    return e;
  };

  things.chest = function (s) {
    const id = 'chest:' + pid(s);
    const e = prop(G.state.flags[id] ? 'chestOpen' : 'chest', footX(s), footY(s));
    e.type = 'chest';
    e.open = !!G.state.flags[id];
    e.ibox = [-10, -10, 20, 20];
    e.hidden = !!s.hidden && !e.open && !G.state.flags['show:' + pid(s)];
    if (e.hidden) e.staticBox = null;
    e.sid = s.id;
    Object.defineProperty(e, 'prompt', { get() { return this.open ? null : 'Open'; } });
    e.reveal = function () {
      if (!this.hidden) return;
      this.hidden = false;
      G.state.flags['show:' + pid(s)] = 1;
      G.world.addBlock(this.x + this.def.box[0], this.y + this.def.box[1], this.def.box[2], this.def.box[3], this);
      G.fx.sparkle(this.x, this.y - 8, 14);
      G.fx.anim(G.spr.fx.poof, this.x, this.y - 6);
    };
    e.interact = function () {
      if (this.open || this.hidden) return;
      this.open = true;
      this.def = G.PROPS.chestOpen;
      G.state.flags[id] = 1;
      sfx('chest');
      G.script.run(G.story.loot(s.loot || 'glints:10', this));
    };
    return e;
  };

  // ---------------------------------------------------------------- dungeon mechanisms
  things.gate = function (s) {
    const flag = 'gate:' + pid(s);
    if (G.state.flags[flag] && !s.reset) return null;
    const e = prop(s.k || 'gate', footX(s), s.cy * TS + 15);
    e.type = 'gate';
    e.id = s.id;
    e.solid = true;
    e.box = [-8, -15, 16, 16];
    e.staticBox = null;
    e.opening = 0;
    if (s.arena) {
      // Arena gates stay lowered until a boss wakes, then seal the room until it falls.
      e.lowered = true;
      e.solid = false;
      e.hidden = true;
      e.raise = function () {
        if (!this.lowered) return;
        this.lowered = false;
        this.hidden = false;
        this.solid = true;
        sfx('door', { pitch: 0.7 });
        G.fx.dust(this.x, this.y, 6);
      };
    }
    e.open = function (quiet) {
      if (this.opening) return;
      if (this.lowered) {
        this.dead = true;
        return;
      }
      this.opening = 0.001;
      this.solid = false;
      if (!s.reset) G.state.flags[flag] = 1;
      if (!quiet) sfx('door');
    };
    e.update = function () {
      if (this.opening) {
        this.opening += G.DT * 2.2;
        if (this.opening >= 1) this.dead = true;
      }
    };
    e.draw = function (ctx) {
      const d = this.def;
      const cut = Math.round(16 * Math.min(1, this.opening));
      if (cut < 16) ctx.drawImage(d.frames[0], 0, 0, 16, 16 - cut, Math.round(this.x - 8), Math.round(this.y - 15 + cut), 16, 16 - cut);
    };
    return e;
  };

  things.lock = function (s) {
    const flag = 'lock:' + pid(s);
    if (G.state.flags[flag]) return null;
    const e = prop('door', footX(s), s.cy * TS + 15);
    e.type = 'lock';
    e.solid = true;
    e.box = [-8, -15, 16, 16];
    e.staticBox = null;
    e.prompt = 'Unlock';
    e.ibox = [-9, -16, 18, 26];
    e.interact = function () {
      const keys = G.state.keys[G.world.def.keyring || G.world.id] || 0;
      if (keys > 0) {
        G.state.keys[G.world.def.keyring || G.world.id] = keys - 1;
        G.state.flags[flag] = 1;
        sfx('unlock');
        G.fx.sparkle(this.x, this.y - 8, 8);
        this.dead = true;
      } else {
        sfx('locked');
        G.toast('Locked. It needs a small key.');
      }
    };
    return e;
  };

  things.bramble = function (s) {
    const flag = 'burn:' + pid(s);
    if (G.state.flags[flag]) return null;
    const e = prop('bramble', footX(s), footY(s) + 1);
    e.type = 'bramble';
    e.solid = true;
    e.box = [-8, -14, 16, 16];
    e.staticBox = null;
    e.hurtbox = [-8, -15, 16, 17];
    e.burning = 0;
    e.onHit = function (h) {
      if (h.kind === 'kindle' && !this.burning) {
        this.burning = 0.001;
        sfx('burn');
        G.state.flags[flag] = 1;
        return true;
      }
      if (h.kind === 'sword' && !this.burning) {
        G.fx.leaves(this.x, this.y - 8, 2);
        sfx('clang', { vol: 0.4, pitch: 0.6 });
        if (!G.flag('hint:bramble')) {
          G.setFlag('hint:bramble');
          G.toast('The thorns turn the blade. Fire might not be so polite.');
        }
      }
      return h.kind === 'kindle';
    };
    e.update = function () {
      if (this.burning) {
        this.burning += G.DT * 1.1;
        if (G.frame % 3 === 0) G.fx.embers(this.x + U.rrange(-7, 7), this.y - U.rrange(2, 12), 1);
        if (this.burning >= 1) {
          this.dead = true;
          G.fx.anim(G.spr.fx.poofFire, this.x, this.y - 8);
          G.game.checkTriggers();
        }
      }
    };
    e.glow = function (ctx) {
      if (this.burning) {
        flameAt(ctx, 'm', this.x - 4, this.y - 4, 1);
        flameAt(ctx, 'm', this.x + 4, this.y - 1, 3);
      }
    };
    e.light = function (L, cx, cy) {
      if (this.burning) L.add(this.x - cx, this.y - cy - 8, 56, 'fire', 1);
    };
    return e;
  };

  things.block = function (s, world) {
    const e = prop(world.theme.block || 'block', footX(s), s.cy * TS + 15);
    e.type = 'block';
    e.solid = true;
    e.box = [-8, -15, 16, 16];
    e.staticBox = null;
    e.push = 0;
    e.slide = null;
    e.hx = e.x;
    e.hy = e.y;
    // Back to where it began, in a puff of dust: how a block that has been shoved somewhere useless is recovered.
    e.home = function () {
      if (this.slide || (this.x === this.hx && this.y === this.hy)) return false;
      G.fx.dust(this.x, this.y, 8);
      this.x = this.hx;
      this.y = this.hy;
      this.push = 0;
      G.fx.dust(this.x, this.y, 8);
      sfx('block', { pitch: 0.7 });
      return true;
    };
    e.tryPush = function (dir) {
      if (this.slide) return;
      this.push += G.DT;
      if (this.push < 0.28) return;
      const v = U.dirVec[dir];
      const nx = this.x + v[0] * TS;
      const ny = this.y + v[1] * TS;
      // Never into a wall, a pit or water - and never into a one-tile-wide passage, where it would cork the room.
      const side = (k) => G.world.walkAt(nx + v[1] * TS * k, ny - 7 + v[0] * TS * k) === 1;
      if (G.world.blocked(nx - 7, ny - 14, 14, 14, this, 'ground') || (side(1) && side(-1))) {
        this.push = 0;
        return;
      }
      this.slide = { x0: this.x, y0: this.y, x1: nx, y1: ny, t: 0 };
      sfx('block');
    };
    e.update = function () {
      if (this.slide) {
        const sl = this.slide;
        sl.t += G.DT * 4.5;
        const t = Math.min(1, sl.t);
        this.x = sl.x0 + (sl.x1 - sl.x0) * t;
        this.y = sl.y0 + (sl.y1 - sl.y0) * t;
        if (G.frame % 4 === 0) G.fx.dust(this.x, this.y, 1);
        if (t >= 1) {
          this.slide = null;
          this.push = 0;
          G.game.checkTriggers();
        }
      } else if (this.push > 0 && !this.pushedThisFrame) this.push = 0;
      this.pushedThisFrame = false;
    };
    return e;
  };

  things.plate = function (s) {
    const e = prop('plate', footX(s), footY(s) - 1);
    e.type = 'plate';
    e.group = s.group || 'a';
    e.down = false; // sunk under any weight at all
    e.held = false; // sunk under a weight that will stay: this is what its gate listens for
    e.layer = 'flat';
    e.update = function () {
      let stone = false;
      let boots = false;
      for (const o of G.world.ents) {
        if (o.dead || (o.type !== 'block' && o.type !== 'player')) continue;
        if (Math.abs(o.x - this.x) >= 8 || Math.abs(o.y - 2 - this.y + 6) >= 9) continue;
        if (o.type === 'block') stone = true;
        else boots = true;
      }
      const on = stone || boots;
      if (on !== this.down) {
        this.down = on;
        this.def = G.PROPS[on ? 'plateDown' : 'plate'];
        sfx('plate', { pitch: on ? 1 : 1.3 });
        // The hero's own weight sinks the plate but will not hold it. What it does do is call the blocks home,
        // so that one shoved into a corner is never lost for good.
        if (boots && !stone) {
          let moved = false;
          G.world.each('block', (b) => {
            if (b.home()) moved = true;
          });
          sfx('locked', { vol: 0.6, pitch: 0.8 });
          if (!G.flag('hint:plate') || moved) {
            G.setFlag('hint:plate');
            G.toast(moved ? 'The plate sinks, and the stone block grinds back to where it began.' : 'The plate sinks under you and a gate shudders, but it will not hold. It wants a weight that stays.');
          }
        }
      }
      if (stone !== this.held) {
        this.held = stone;
        G.game.checkTriggers();
      }
    };
    return e;
  };

  things.wheel = function (s) {
    const e = prop('wheel', footX(s), footY(s));
    e.type = 'wheel';
    e.group = s.group || 'a';
    e.spin = G.state.flags['wheel:' + pid(s)] ? 1 : 0;
    e.on = e.spin > 0;
    e.hurtbox = [-10, -28, 20, 30];
    e.gust = function () {
      if (this.on) return;
      this.on = true;
      this.spin = 1;
      G.state.flags['wheel:' + pid(s)] = 1;
      sfx('switch');
      G.fx.sparkle(this.x, this.y - 18, 8, ['wh0', 'wa5', 'wa4']);
      G.game.checkTriggers();
    };
    e.onHit = function (h) {
      if (h.kind === 'gale') this.gust();
      return false;
    };
    e.update = function () {
      if (this.on) this.frame = Math.floor(G.frame / 4) % 4;
    };
    return e;
  };

  things.ward = function (s) {
    // A wall of Gloam that only light can part.
    const flag = 'ward:' + pid(s);
    if (G.state.flags[flag]) return null;
    return {
      type: 'ward', id: s.id, x: footX(s), y: s.cy * TS + 15, solid: true, box: [-8, -15, 16, 16], fade: 0, hurtbox: [-8, -15, 16, 16],
      open() {
        if (!this.fade) this.fade = 0.001;
        G.state.flags[flag] = 1;
        this.solid = false;
      },
      onHit(h) {
        if (h.kind === 'dawn') this.open();
        else if (h.kind === 'sword' && G.frame % 2 === 0) G.fx.gloam(this.x, this.y - 8, 2);
        return false;
      },
      update() {
        if (this.fade) {
          this.fade += G.DT * 1.5;
          if (G.frame % 2 === 0) G.fx.gloam(this.x, this.y - 8, 1);
          if (this.fade >= 1) this.dead = true;
        }
      },
      draw(ctx) {
        const a = 1 - Math.min(1, this.fade);
        for (let y = 0; y < 22; y++) {
          const w = 16;
          const off = Math.round(Math.sin(G.frame * 0.08 + y * 0.5 + this.x) * 2);
          if (((y + (G.frame >> 3)) & 3) === 0 && a < 0.6) continue;
          ctx.fillStyle = G.hex(y % 5 === 0 ? 'vi2' : y % 3 === 0 ? 'vi0' : 'ink0');
          ctx.globalAlpha = a;
          ctx.fillRect(this.x - 8 + off, this.y - 21 + y, w, 1);
        }
        ctx.globalAlpha = 1;
      },
      glow(ctx) {
        if (this.fade) return;
        ctx.fillStyle = G.hex('vi4');
        for (let i = 0; i < 3; i++) {
          const yy = this.y - 4 - ((G.frame * 0.3 + i * 7 + this.x) % 18);
          ctx.fillRect(this.x - 6 + ((i * 5 + (G.frame >> 4)) % 12), yy, 1, 1);
        }
      },
    };
  };

  // ---------------------------------------------------------------- travel & triggers
  things.exit = function (s, world) {
    return {
      type: 'exit', x: footX(s), y: footY(s), draw() {}, layer: 'flat', hidden: true, spec: s,
      update() {
        const p = G.player;
        if (!p || !p.canTravel()) return;
        const dir = world.exitDir(s);
        const inCell = Math.floor(p.x / TS) === s.cx && Math.floor((p.y - 3) / TS) === s.cy;
        if (!inCell) return;
        const border = s.cx === 0 || s.cy === 0 || s.cx === world.w - 1 || s.cy === world.h - 1;
        if (border && !G.input.down(dir) && !p.auto) return;
        if (!border && dir === 'up' && p.y - 3 > s.cy * TS + 13) return;
        if (s.need && !G.flag(s.need)) {
          const v = U.dirVec[dir];
          p.x -= v[0] * 6;
          p.y -= v[1] * 6;
          G.script.run(G.story.blocked(s.need));
          return;
        }
        const [to, link] = s.to.split(':');
        if (!border) sfx('door');
        G.game.travel(to, { link: link || s.ch });
      },
    };
  };
  const plainExit = things.exit;
  things.exit = function (s, world) {
    if (s.arch) {
      const a = prop(world.theme.arch || 'archOpen', footX(s), s.cy * TS + 15);
      a.staticBox = null;
      a.sortY = a.y - 40;
      world.add(a);
    }
    return plainExit(s, world);
  };

  things.spawn = function () {
    return null;
  };

  things.zone = function (s) {
    if (s.once !== false && G.state.flags['zone:' + s.id]) return null;
    return {
      type: 'zone', x: footX(s), y: footY(s), draw() {}, layer: 'flat', hidden: true,
      update() {
        const p = G.player;
        if (!p || !p.control) return;
        const w = (s.w || 1) * TS;
        const h = (s.h || 1) * TS;
        if (p.x >= s.cx * TS && p.x < s.cx * TS + w && p.y >= s.cy * TS && p.y < s.cy * TS + h) {
          if (s.when && !G.flag(s.when)) return;
          if (s.unless && G.flag(s.unless)) return;
          if (s.once !== false) {
            G.state.flags['zone:' + s.id] = 1;
            this.dead = true;
          }
          G.story.zone(s.id, this);
        }
      },
    };
  };

  // ---------------------------------------------------------------- pickups
  const PICK = {
    glint: { spr: () => G.spr.fx.coin[Math.floor(G.frame / 6) % 4], take: () => { G.state.glints += 1; sfx('coin'); } },
    glint5: { spr: () => G.spr.fx.coin[Math.floor(G.frame / 5) % 4], take: () => { G.state.glints += 5; sfx('coin', { pitch: 1.2 }); G.fx.text(G.player.x, G.player.y - 28, '+5'); } },
    heart: { spr: () => G.spr.fx.heart, take: () => { G.player.heal(2); sfx('heart'); } },
    mote: { spr: () => G.spr.fx.mote[Math.floor(G.frame / 8) % 2], take: () => { G.player.gainLumen(2); sfx('mote'); }, glow: true, light: ['frost', 14] },
    key: { spr: () => G.spr.fx.key, take: () => { const k = G.world.def.keyring || G.world.id; G.state.keys[k] = (G.state.keys[k] || 0) + 1; sfx('key'); G.toast('Found a small key.'); }, keep: true },
  };

  G.pickup = function (kind, x, y, vx, vy) {
    const def = PICK[kind];
    const e = {
      type: 'pickup', kind, x, y, z: 6, vz: 60, vx: vx || 0, vy: vy || 0, age: 0, life: def.keep ? Infinity : 11, box: [-3, -3, 6, 6],
      update() {
        this.age += G.DT;
        this.vz -= 300 * G.DT;
        this.z += this.vz * G.DT;
        if (this.z < 0) {
          this.z = 0;
          this.vz = this.vz < -40 ? -this.vz * 0.45 : 0;
        }
        if (this.vx || this.vy) {
          G.world.move(this, this.vx * G.DT, this.vy * G.DT, 'fly');
          this.vx *= 0.9;
          this.vy *= 0.9;
        }
        const p = G.player;
        if (p && !p.deadState) {
          const d = U.dist(p.x, p.y - 6, this.x, this.y);
          if (d < 34 && this.age > 0.35 && kind !== 'key') {
            this.x += ((p.x - this.x) / d) * 70 * G.DT;
            this.y += ((p.y - 6 - this.y) / d) * 70 * G.DT;
          }
          if (d < 9 && this.age > 0.25) {
            def.take();
            this.dead = true;
            G.fx.sparkle(this.x, this.y - 4, 3);
          }
        }
        if (this.age > this.life) this.dead = true;
      },
      draw(ctx) {
        if (this.life - this.age < 2.5 && G.frame % 6 < 3) return;
        const s = def.spr();
        ctx.fillStyle = G.rgba('ink0', 0.3);
        ctx.fillRect(Math.round(this.x - 3), Math.round(this.y + 1), 6, 2);
        if (!def.glow) ctx.drawImage(s, Math.round(this.x - s.width / 2), Math.round(this.y - s.height + 2 - this.z));
      },
      glow(ctx) {
        if (!def.glow || (this.life - this.age < 2.5 && G.frame % 6 < 3)) return;
        const s = def.spr();
        ctx.drawImage(s, Math.round(this.x - s.width / 2), Math.round(this.y - s.height + 2 - this.z));
      },
      light(L, cx, cy) {
        if (def.light) L.add(this.x - cx, this.y - cy - 3, def.light[1], def.light[0], 0.6);
      },
    };
    return G.world.add(e);
  };

  // table: probabilities per kind; at most one drop (plus an optional guaranteed list).
  G.drops = function (x, y, table) {
    if (table.all) {
      for (const k of table.all) G.pickup(k, x, y, U.rrange(-40, 40), U.rrange(-30, 30));
      return;
    }
    const p = G.player;
    let r = Math.random();
    for (const k of ['heart', 'mote', 'glint5', 'glint']) {
      let c = table[k] || 0;
      if (k === 'heart' && p && p.hp <= 2) c *= 2.2;
      if (k === 'heart' && p && p.hp >= p.maxHp) c = 0;
      if (k === 'mote' && (!G.state.glyphs.length || G.state.lumen >= G.state.lumenMax)) c = 0;
      if (r < c) {
        G.pickup(k, x, y, U.rrange(-30, 30), U.rrange(-20, 20));
        return;
      }
      r -= c;
    }
  };

  G.thingUtil = { footX, footY, pid, flick, sfx, drawProp };
})();
