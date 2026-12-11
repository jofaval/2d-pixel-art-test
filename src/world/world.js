(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const U = G.U;
  const T = G.T;
  const TS = 16;

  G.maps = G.maps || {};

  // Map grids are plain text. These characters are ground; anything else is a "thing" standing on ground.
  const TERR = {
    ' ': T.NONE, g: T.GRASS, p: T.DIRT, c: T.COBBLE, s: T.SAND, m: T.MOSS, w: T.WATER, '~': T.SHALLOW, r: T.CLIFF,
    b: T.BRIDGE, '=': T.PAVE, ':': T.SOIL, v: T.PIT, '#': T.WALL, '.': T.FLOOR, ',': T.TILE, _: T.WOOD, '%': T.RUG,
    '^': T.STAIRS, k: T.ROCK,
  };

  // Shorthand things available on every map (a map's own `things` take precedence).
  const SHORT = {
    T: { t: 'prop', k: 'tree' },
    t: { t: 'prop', k: 'bush' },
    o: { t: 'prop', k: 'rock' },
    O: { t: 'prop', k: 'boulder' },
    G: { t: 'grass' },
    P: { t: 'prop', k: 'pillar' },
    Q: { t: 'prop', k: 'pillarBroken' },
    q: { t: 'prop', k: 'pillarStub' },
    u: { t: 'pot', k: 'pot' },
    U: { t: 'pot', k: 'barrel' },
    x: { t: 'pot', k: 'crate' },
    L: { t: 'lamp' },
    F: { t: 'fence' },
    h: { t: 'shroom' },
    f: { t: 'flowers' },
    H: { t: 'none' },
    '*': { t: 'torch', wall: true },
    K: { t: 'deco', k: 'bookshelf', wall: true },
    N: { t: 'deco', k: 'banner', wall: true },
    S: { t: 'prop', k: 'statue' },
  };

  G.THEMES = {
    village: { wall: 'garden', floor: 'garden', cliff: 'earth', base: 'g', tree: ['tree1', 'tree2', 'tree3', 'tree1', 'tree2', 'tree3', 'treeGold', 'treeRust'], bush: ['bush', 'bush', 'bushBerry'], rock: ['rock', 'rock2', 'rockMoss'], ambient: [226, 178, 172], weather: 'leaves', music: 'hearthmere', ambience: 'wind' },
    woods: { wall: 'garden', floor: 'garden', cliff: 'earth', base: 'm', tree: ['dtree1', 'dtree2', 'dtree3'], bush: ['bushDark'], rock: ['rockMoss', 'rock', 'rock2'], ambient: [86, 112, 158], weather: 'fireflies', shafts: true, music: 'woods', ambience: 'night' },
    ruin: { wall: 'ruin', floor: 'ruin', base: '.', tree: ['dtree1'], bush: ['bushDark'], rock: ['rock'], ambient: [88, 80, 112], weather: 'motes', music: 'athenaeum', ambience: 'cave', banner: 'banner', arch: 'archOpen', block: 'blockSa' },
    shore: { wall: 'garden', floor: 'garden', cliff: 'rock', base: 'g', tree: ['pine1', 'pine2', 'pine1'], bush: ['bushDark', 'bush'], rock: ['rock', 'rock2'], ambient: [92, 112, 156], weather: 'mist', music: 'shore', ambience: 'water' },
    cloister: { wall: 'cloister', floor: 'cloister', base: '.', tree: ['pine2'], bush: ['bushDark'], rock: ['rock'], ambient: [76, 94, 132], weather: 'motes', music: 'cloister', ambience: 'cave', banner: 'bannerBlue', arch: 'archBlue', block: 'block', pillar: 'pillarBlue' },
    heights: { wall: 'solenne', floor: 'solenne', cliff: 'rock', sky: true, base: 'k', tree: ['deadtree', 'deadtree2', 'pine2'], bush: ['bushDark'], rock: ['rock', 'rock2', 'boulder'], ambient: [108, 112, 156], weather: 'storm', music: 'heights', ambience: 'storm' },
    solenne: { wall: 'solenne', floor: 'solenne', base: '.', tree: ['deadtree'], bush: ['bushDark'], rock: ['rock'], ambient: [78, 68, 108], weather: 'gloam', music: 'citadel', ambience: 'cave', banner: 'bannerGloam', arch: 'archGold', block: 'block', pillar: 'pillarDark' },
    house: { wall: 'house', floor: 'house', base: '_', tree: ['tree1'], bush: ['bush'], rock: ['rock'], ambient: [176, 140, 128], weather: null, music: 'hearthmere', ambience: 'fire', indoor: true },
  };

  const groundCache = new Map();

  const world = (G.world = {
    id: null,
    def: null,
    theme: null,
    w: 0,
    h: 0,
    pw: 0,
    ph: 0,
    cells: null,
    walk: null,
    ice: null,
    ground: null,
    ents: [],
    blocks: null,
    cam: { x: 0, y: 0, tx: 0, ty: 0 },
    shake: 0,
    flash: 0,
    flashCol: 'wh0',
    ambientOverride: null,
    hasWater: false,
    t: 0,

    parse(def) {
      const rows = def.rows;
      const h = rows.length;
      let w = 0;
      for (const r of rows) w = Math.max(w, r.length);
      const theme = G.THEMES[def.theme];
      const base = def.base || theme.base;
      const cells = new Uint8Array(w * h);
      const flowers = new Uint8Array(w * h);
      const spawns = [];
      const chAt = (x, y) => (y < 0 || y >= h || x < 0 || x >= rows[y].length ? ' ' : rows[y][x]);
      const things = def.things || {};
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const ch = chAt(x, y);
          if (!things[ch] && TERR[ch] !== undefined) {
            cells[y * w + x] = TERR[ch];
            continue;
          }
          const th = things[ch] || SHORT[ch];
          if (!th) throw new Error('Map ' + def.id + ': unknown char "' + ch + '" at ' + x + ',' + y);
          let under = th.on;
          if (!under) {
            if (th.wall) under = '#';
            else {
              // Stand on whatever walkable ground surrounds the thing.
              const count = {};
              for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1], [-1, 1], [1, 1]]) {
                const n = chAt(x + dx, y + dy);
                const tt = things[n] ? undefined : TERR[n];
                if (tt === undefined || G.TINFO[tt].walk !== 0) continue;
                count[n] = (count[n] || 0) + (dy === 1 && dx === 0 ? 1.5 : 1);
              }
              let best = base;
              let bestN = 0;
              for (const k of Object.keys(count)) {
                if (count[k] > bestN) {
                  best = k;
                  bestN = count[k];
                }
              }
              under = best;
            }
          }
          cells[y * w + x] = TERR[under];
          if (th.t === 'flowers') flowers[y * w + x] = 1;
          else if (th.t !== 'none') spawns.push(Object.assign({ cx: x, cy: y, ch }, th));
        }
      }
      return { w, h, cells, spawns, flowers, theme };
    },

    load(id, arrive) {
      const def = G.maps[id];
      if (!def) throw new Error('Unknown map: ' + id);
      def.id = id;
      const P = world.parse(def);
      world.id = id;
      world.def = def;
      if (G.state) (G.state.seen = G.state.seen || {})[id] = 1;
      world.theme = Object.assign({}, P.theme, def.themeOverride || {});
      world.w = P.w;
      world.h = P.h;
      world.pw = P.w * TS;
      world.ph = P.h * TS;
      world.cells = P.cells;
      world.walk = new Uint8Array(P.w * P.h);
      world.ice = new Float32Array(P.w * P.h);
      world.hasWater = false;
      for (let i = 0; i < P.cells.length; i++) {
        world.walk[i] = G.TINFO[P.cells[i]].walk;
        if (P.cells[i] === T.WATER || P.cells[i] === T.SHALLOW) world.hasWater = true;
      }
      world.ents = [];
      world.blocks = new Map();
      world.lights = [];
      world.t = 0;
      world.shake = 0;
      world.ambientOverride = null;
      world.spawns = P.spawns;
      world.links = {};

      // Entities first (they report shadows), then the bake.
      const shadows = [];
      world._shadows = shadows;
      for (const s of P.spawns) {
        if ((s.when && !G.flag(s.when)) || (s.unless && G.flag(s.unless)) || (s.if && !s.if())) continue;
        const make = G.things[s.t];
        if (!make) throw new Error('Map ' + id + ': unknown thing type "' + s.t + '"');
        const e = make(s, world);
        if (e) {
          e.spec = s;
          world.add(e);
        }
        if (s.t === 'exit' || s.link) {
          const key = s.link || s.ch;
          (world.links[key] = world.links[key] || []).push(s);
        }
      }
      let ground = groundCache.get(id);
      if (!ground) {
        ground = G.bakeGround({ w: P.w, h: P.h, cells: P.cells, theme: world.theme, seed: def.seed || id.length * 7 + id.charCodeAt(0), shadows, flowers: P.flowers });
        groundCache.set(id, ground);
      }
      world.ground = ground;
      world._shadows = null;

      if (G.player) {
        const pos = world.arrival(arrive);
        G.player.place(pos.x, pos.y, pos.dir);
        world.add(G.player);
        world.snapCamera();
      }
      if (G.game && G.game.onMapLoaded) G.game.onMapLoaded(id);
    },

    // Where the hero appears: { link: 'char' } pairs with an exit on this map; { x, y } is explicit.
    arrival(arrive) {
      arrive = arrive || {};
      if (arrive.x !== undefined) return { x: arrive.x, y: arrive.y, dir: arrive.dir || 'down' };
      const list = world.links[arrive.link] || world.links[world.def.start || '@'];
      if (!list || !list.length) return { x: world.pw / 2, y: world.ph / 2, dir: 'down' };
      const s = list[(list.length - 1) >> 1];
      const dir = world.exitDir(s);
      const back = { up: 'down', down: 'up', left: 'right', right: 'left' }[dir];
      const v = U.dirVec[back];
      const step = s.t === 'exit' ? 1 : 0;
      return { x: (s.cx + v[0] * step) * TS + 8, y: (s.cy + v[1] * step) * TS + 11, dir: s.t === 'exit' ? back : s.dir || 'down' };
    },

    exitDir(s) {
      if (s.dir) return s.dir;
      if (s.cx === 0) return 'left';
      if (s.cx === world.w - 1) return 'right';
      if (s.cy === 0) return 'up';
      if (s.cy === world.h - 1) return 'down';
      return 'up';
    },

    add(e) {
      world.ents.push(e);
      if (e.staticBox) world.addBlock(e.x + e.staticBox[0], e.y + e.staticBox[1], e.staticBox[2], e.staticBox[3], e);
      return e;
    },

    addBlock(x, y, w, h, owner) {
      const b = { x, y, w, h, owner };
      for (let cy = Math.floor(y / TS); cy <= Math.floor((y + h - 0.01) / TS); cy++) {
        for (let cx = Math.floor(x / TS); cx <= Math.floor((x + w - 0.01) / TS); cx++) {
          const k = cy * world.w + cx;
          let list = world.blocks.get(k);
          if (!list) world.blocks.set(k, (list = []));
          list.push(b);
        }
      }
      return b;
    },

    removeBlocksOf(owner) {
      for (const [k, list] of world.blocks) {
        const kept = list.filter((b) => b.owner !== owner);
        if (kept.length !== list.length) world.blocks.set(k, kept);
      }
    },

    shadowAt(x, y, rx, ry) {
      if (world._shadows) world._shadows.push({ x: x + rx * 0.25, y: y + 1, rx, ry });
    },

    cellAt(px, py) {
      const cx = Math.floor(px / TS);
      const cy = Math.floor(py / TS);
      if (cx < 0 || cy < 0 || cx >= world.w || cy >= world.h) return T.NONE;
      return world.cells[cy * world.w + cx];
    },

    // 0 free, 1 solid, 2 water, 3 pit — with frozen water counting as floor.
    walkAt(px, py) {
      const cx = Math.floor(px / TS);
      const cy = Math.floor(py / TS);
      if (cx < 0 || cy < 0 || cx >= world.w || cy >= world.h) return 1;
      const i = cy * world.w + cx;
      const v = world.walk[i];
      if (v === 2 && world.ice[i] > 0) return 0;
      return v;
    },

    // mode: 'walk' (water blocks, pits do not), 'ground' (water and pits block), 'fly' (only walls block),
    // 'static' (like ground, but ignores movable things such as gates, blocks and people)
    blocked(x, y, w, h, self, mode) {
      const x1 = x + w - 0.01;
      const y1 = y + h - 0.01;
      for (let cy = Math.floor(y / TS); cy <= Math.floor(y1 / TS); cy++) {
        for (let cx = Math.floor(x / TS); cx <= Math.floor(x1 / TS); cx++) {
          const v = world.walkAt(cx * TS + 1, cy * TS + 1);
          if (v === 1) return true;
          if (v === 2 && mode !== 'fly') return true;
          if (v === 3 && (mode === 'ground' || mode === 'static')) return true;
          const list = world.blocks.get(cy * world.w + cx);
          if (list && mode !== 'ghost') {
            for (const b of list) {
              if (b.owner !== self && x < b.x + b.w && x1 > b.x && y < b.y + b.h && y1 > b.y && !(mode === 'fly' && b.owner && b.owner.low)) return true;
            }
          }
        }
      }
      if (mode !== 'ghost' && mode !== 'static') {
        for (const e of world.ents) {
          if (!e.solid || e === self || e.dead || !e.box) continue;
          const bx = e.x + e.box[0];
          const by = e.y + e.box[1];
          if (x < bx + e.box[2] && x1 > bx && y < by + e.box[3] && y1 > by) return true;
        }
      }
      return false;
    },

    // Axis-separated movement with corner sliding. Returns bit flags: 1 = hit on x, 2 = hit on y.
    move(e, dx, dy, mode) {
      let hit = 0;
      const b = e.box;
      const stepAxis = (ax, amount) => {
        let left = Math.abs(amount);
        const s = Math.sign(amount);
        while (left > 0) {
          const d = Math.min(left, 3) * s;
          const nx = e.x + (ax === 0 ? d : 0);
          const ny = e.y + (ax === 1 ? d : 0);
          if (!world.blocked(nx + b[0], ny + b[1], b[2], b[3], e, mode)) {
            e.x = nx;
            e.y = ny;
          } else {
            // Slide around corners: try nudging sideways by a few pixels.
            let slid = false;
            if (e.slides) {
              for (let k = 1; k <= 5 && !slid; k++) {
                for (const sgn of [-1, 1]) {
                  const ox = ax === 1 ? sgn * k : 0;
                  const oy = ax === 0 ? sgn * k : 0;
                  if (!world.blocked(nx + ox + b[0], ny + oy + b[1], b[2], b[3], e, mode) && !world.blocked(e.x + ox + b[0], e.y + oy + b[1], b[2], b[3], e, mode)) {
                    e.x += Math.sign(ox) * Math.min(1, Math.abs(d));
                    e.y += Math.sign(oy) * Math.min(1, Math.abs(d));
                    slid = true;
                    break;
                  }
                }
              }
            }
            if (!slid) {
              hit |= ax === 0 ? 1 : 2;
              return;
            }
          }
          left -= Math.abs(d);
        }
      };
      if (dx) stepAxis(0, dx);
      if (dy) stepAxis(1, dy);
      return hit;
    },

    freeze(cx, cy, seconds) {
      if (cx < 0 || cy < 0 || cx >= world.w || cy >= world.h) return false;
      const i = cy * world.w + cx;
      if (world.cells[i] !== T.WATER) return false;
      const fresh = world.ice[i] <= 0;
      world.ice[i] = Math.max(world.ice[i], seconds);
      return fresh;
    },

    each(type, fn) {
      for (const e of world.ents) if (!e.dead && (e.type === type || e.kind === type)) fn(e);
    },
    find(pred) {
      for (const e of world.ents) if (!e.dead && pred(e)) return e;
      return null;
    },
    byId(id) {
      return world.find((e) => e.id === id);
    },

    snapCamera() {
      const p = G.player;
      if (!p) return;
      world.cam.x = world.cam.tx = world.clampCamX(p.x - G.W / 2);
      world.cam.y = world.cam.ty = world.clampCamY(p.y - 12 - G.H / 2);
    },
    clampCamX(x) {
      return world.pw <= G.W ? -((G.W - world.pw) >> 1) : U.clamp(x, 0, world.pw - G.W);
    },
    clampCamY(y) {
      return world.ph <= G.H ? -((G.H - world.ph) >> 1) : U.clamp(y, 0, world.ph - G.H);
    },

    update() {
      world.t += G.DT;
      const ents = world.ents;
      for (let i = 0; i < ents.length; i++) {
        const e = ents[i];
        if (!e.dead && e.update) e.update();
      }
      let alive = 0;
      for (let i = 0; i < ents.length; i++) {
        const e = ents[i];
        if (e.dead) {
          if (e.staticBox) world.removeBlocksOf(e);
        } else ents[alive++] = e;
      }
      ents.length = alive;

      for (let i = 0; i < world.ice.length; i++) {
        if (world.ice[i] > 0) {
          world.ice[i] -= G.DT;
          if (world.ice[i] <= 0) {
            world.ice[i] = 0;
            if (G.game) G.game.onIceMelt(i % world.w, (i / world.w) | 0);
          }
        }
      }

      const p = G.player;
      const cam = world.cam;
      if (world.focus) {
        cam.tx = world.clampCamX(world.focus.x - G.W / 2);
        cam.ty = world.clampCamY(world.focus.y - G.H / 2);
      } else if (p) {
        const v = U.dirVec[p.dir];
        let fx = p.x + v[0] * 14;
        let fy = p.y - 12 + v[1] * 10;
        const boss = G.game && G.game.boss;
        if (boss && !boss.dead) {
          // Keep the boss in frame without ever losing the player.
          fx = U.clamp(U.lerp(p.x, boss.x, 0.4), p.x - 90, p.x + 90);
          fy = U.clamp(U.lerp(p.y - 12, boss.y - 20, 0.4), p.y - 60, p.y + 36);
        }
        cam.tx = world.clampCamX(fx - G.W / 2);
        cam.ty = world.clampCamY(fy - G.H / 2);
      }
      cam.x += (cam.tx - cam.x) * 0.12;
      cam.y += (cam.ty - cam.y) * 0.12;
      if (world.shake > 0) world.shake = Math.max(0, world.shake - G.DT * 14);
      if (world.flash > 0) world.flash = Math.max(0, world.flash - G.DT * 3);
    },

    ambient() {
      if (world.ambientOverride) return world.ambientOverride;
      if (world.def.ambient) return typeof world.def.ambient === 'function' ? world.def.ambient() : world.def.ambient;
      return world.theme.ambient;
    },

    draw(ctx) {
      // "Gentle" in the options tames screen shake and full-screen flashes.
      const calm = G.opts && G.opts.calm ? 0.3 : 1;
      const sx = world.shake > 0 ? Math.round((Math.random() - 0.5) * world.shake * 2 * calm) : 0;
      const sy = world.shake > 0 ? Math.round((Math.random() - 0.5) * world.shake * 2 * calm) : 0;
      const cx = Math.round(world.cam.x) + sx;
      const cy = Math.round(world.cam.y) + sy;
      world.cx = cx;
      world.cy = cy;
      ctx.fillStyle = G.hex('ink0');
      ctx.fillRect(0, 0, G.W, G.H);

      if (world.hasWater) {
        const f = G.spr.water[Math.floor(world.t * 7) % 8];
        const ox = -(((cx % 64) + 64) % 64);
        const oy = -(((cy % 64) + 64) % 64);
        for (let y = oy; y < G.H; y += 64) for (let x = ox; x < G.W; x += 64) ctx.drawImage(f, x, y);
      }
      const gx = Math.max(0, cx);
      const gy = Math.max(0, cy);
      const gw = Math.min(world.pw - gx, G.W - (gx - cx));
      const gh = Math.min(world.ph - gy, G.H - (gy - cy));
      if (gw > 0 && gh > 0) ctx.drawImage(world.ground, gx, gy, gw, gh, gx - cx, gy - cy, gw, gh);
      if (world.pw < G.W || world.ph < G.H) {
        ctx.fillStyle = G.hex('ink0');
        if (cx < 0) ctx.fillRect(0, 0, -cx, G.H);
        if (cx + G.W > world.pw) ctx.fillRect(world.pw - cx, 0, G.W, G.H);
        if (cy < 0) ctx.fillRect(0, 0, G.W, -cy);
        if (cy + G.H > world.ph) ctx.fillRect(0, world.ph - cy, G.W, G.H);
      }

      ctx.save();
      ctx.translate(-cx, -cy);
      // frozen water
      const ice = G.PROPS.ice.frames;
      const c0x = Math.max(0, Math.floor(cx / TS));
      const c0y = Math.max(0, Math.floor(cy / TS));
      const c1x = Math.min(world.w - 1, Math.floor((cx + G.W) / TS));
      const c1y = Math.min(world.h - 1, Math.floor((cy + G.H) / TS));
      for (let y = c0y; y <= c1y; y++) {
        for (let x = c0x; x <= c1x; x++) {
          const t = world.ice[y * world.w + x];
          if (t > 0) ctx.drawImage(t < 0.7 ? ice[2] : t < 1.8 ? ice[1] : ice[0], x * TS, y * TS);
        }
      }

      const vis = [];
      const flat = [];
      const over = [];
      for (const e of world.ents) {
        if (e.dead || e.hidden) continue;
        const r = e.cull || 72;
        if (e.x < cx - r || e.x > cx + G.W + r || e.y < cy - r || e.y > cy + G.H + r + (e.tall || 0)) continue;
        if (e.layer === 'flat') flat.push(e);
        else if (e.layer === 'over') over.push(e);
        else vis.push(e);
      }
      world.visible = vis;
      for (const e of flat) e.draw(ctx);
      if (G.fx) G.fx.draw(ctx, 'ground');
      vis.sort((a, b) => (a.sortY !== undefined ? a.sortY : a.y) - (b.sortY !== undefined ? b.sortY : b.y));
      for (const e of vis) e.draw(ctx);
      for (const e of over) e.draw(ctx);
      if (G.fx) G.fx.draw(ctx, 'air');
      ctx.restore();

      if (G.weather) G.weather.draw(ctx, 'pre');

      // lighting
      const amb = world.ambient();
      if (G.light) {
        G.light.begin(amb);
        for (const e of flat) if (e.light) e.light(G.light, cx, cy);
        for (const e of vis) if (e.light) e.light(G.light, cx, cy);
        if (G.fx) G.fx.light(G.light, cx, cy);
        if (G.weather) G.weather.light(G.light);
        G.light.end(ctx);
      }

      ctx.save();
      ctx.translate(-cx, -cy);
      for (const e of flat) if (e.glow) e.glow(ctx);
      for (const e of vis) if (e.glow) e.glow(ctx);
      if (G.fx) G.fx.draw(ctx, 'glow');
      ctx.restore();
      if (G.weather) G.weather.draw(ctx, 'post');

      if (world.flash > 0) {
        ctx.globalAlpha = Math.min(1, world.flash) * calm;
        ctx.fillStyle = G.hex(world.flashCol);
        ctx.fillRect(0, 0, G.W, G.H);
        ctx.globalAlpha = 1;
      }
    },

    TERR,
    SHORT,
    TS,
  });

  G.things = G.things || {};
})();
