(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const U = G.U;
  const TS = 16;
  const sfx = (id, o) => G.audio && G.audio.sfx && G.audio.sfx(id, o);

  G.rectOf = function (e) {
    const b = e.hurtbox || e.box;
    return b ? [e.x + b[0], e.y + b[1], b[2], b[3]] : [e.x - 4, e.y - 8, 8, 8];
  };

  // Deliver a hit to everything overlapping a rectangle. `info.kind` is 'sword' or a glyph name.
  // Returns the number of things that reported a solid impact; `info.landed` counts those that were not
  // turned aside (a target sets `info.blocked` when its guard, shell or immunity stops the blow).
  G.strike = function (x, y, w, h, info, seen) {
    let solid = 0;
    info.landed = 0;
    const ents = G.world.ents;
    for (let i = 0; i < ents.length; i++) {
      const e = ents[i];
      if (e.dead || !e.onHit || e === G.player || e.hidden) continue;
      if (seen && seen.has(e)) continue;
      const r = G.rectOf(e);
      if (!U.overlap(x, y, w, h, r[0], r[1], r[2], r[3])) continue;
      if (seen) seen.add(e);
      info.blocked = false;
      if (e.onHit(info)) {
        solid++;
        if (!info.blocked) info.landed++;
      }
    }
    return solid;
  };

  // ---------------------------------------------------------------- projectiles
  // o: x, y, vx, vy, kind, from ('player' | 'enemy'), dmg, life, r, frames, light [color, radius], pierce, trail, homing
  G.shoot = function (o) {
    const e = Object.assign({
      type: 'shot', dmg: 1, life: 1, r: 3, age: 0, pierce: false, seen: new Set(), z: 8,
      update() {
        this.age += G.DT;
        if (this.homing && G.player) {
          const p = G.player;
          const d = U.dist(this.x, this.y, p.x, p.y - 6) || 1;
          const sp = Math.hypot(this.vx, this.vy);
          this.vx += ((p.x - this.x) / d) * this.homing * G.DT;
          this.vy += ((p.y - 6 - this.y) / d) * this.homing * G.DT;
          const n = Math.hypot(this.vx, this.vy) || 1;
          this.vx = (this.vx / n) * sp;
          this.vy = (this.vy / n) * sp;
        }
        this.x += this.vx * G.DT;
        this.y += this.vy * G.DT;
        if (this.trail && G.frame % 2 === 0) this.trail(this);
        if (this.tick) this.tick(this);
        if (this.age > this.life) return this.end(false);
        if (!this.ghost && G.world.blocked(this.x - 2, this.y - 2, 4, 4, null, 'fly')) {
          // Things like braziers and brambles are solid props: let them react before the shot dies.
          if (this.from === 'player') G.strike(this.x - this.r - 2, this.y - this.r - 2, this.r * 2 + 4, this.r * 2 + 4, this.info(), this.seen);
          return this.end(true);
        }
        if (this.from === 'player') {
          const n = G.strike(this.x - this.r, this.y - this.r, this.r * 2, this.r * 2, this.info(), this.seen);
          if (n && !this.pierce) this.end(true);
        } else {
          const p = G.player;
          if (p && U.overlap(this.x - this.r, this.y - this.r, this.r * 2, this.r * 2, p.x - 5, p.y - 12, 10, 13)) {
            if (p.hurt(this.dmg, this.x, this.y)) this.end(true);
          }
        }
      },
      info() {
        return { kind: this.kind, dmg: this.dmg, x: this.x - this.vx * 0.05, y: this.y - this.vy * 0.05, vx: this.vx, vy: this.vy };
      },
      end(impact) {
        if (this.dead) return;
        this.dead = true;
        if (this.onEnd) this.onEnd(this, impact);
      },
      // Enemy shots can be cut out of the air.
      onHit(h) {
        if (this.from !== 'enemy' || h.kind !== 'sword') return false;
        G.fx.sparks(this.x, this.y - this.z, 5);
        sfx('clang', { vol: 0.5, pitch: 1.5 });
        this.end(true);
        return true;
      },
      hurtbox: [-5, -12, 10, 12],
      draw(ctx) {
        ctx.fillStyle = G.rgba('ink0', 0.25);
        ctx.fillRect(Math.round(this.x - 3), Math.round(this.y), 6, 2);
      },
      glow(ctx) {
        const f = this.frames[Math.floor(G.frame / 4) % this.frames.length];
        ctx.drawImage(f, Math.round(this.x - f.width / 2), Math.round(this.y - this.z - f.height / 2));
        if (this.wide) {
          const px = -this.vy / (Math.hypot(this.vx, this.vy) || 1);
          const py = this.vx / (Math.hypot(this.vx, this.vy) || 1);
          for (const k of [-1, 1]) ctx.drawImage(f, Math.round(this.x + px * 8 * k - f.width / 2), Math.round(this.y + py * 8 * k - this.z - f.height / 2));
        }
      },
      light(L, cx, cy) {
        if (this.lightC) L.add(this.x - cx, this.y - cy - this.z, this.lightR || 36, this.lightC, 0.9);
      },
    }, o);
    return G.world.add(e);
  };

  G.GLYPHS = {
    kindle: { name: 'Kindle', cost: 2, desc: 'The first word. A bolt of flame: lights lamps and braziers, burns away thorns.' },
    rime: { name: 'Rime', cost: 3, desc: 'The word for stillness. Frost that holds foes where they stand and turns water to ice.' },
    gale: { name: 'Gale', cost: 2, desc: 'The word for breath. Step with the wind across pits and water; turns old wind-wheels.' },
    dawn: { name: 'Dawn', cost: 5, desc: 'The word the Aurel never learned: light, given away. It unmakes the Gloam.' },
  };
  G.GLYPH_ORDER = ['kindle', 'rime', 'gale', 'dawn'];
  G.hasGlyph = (g) => G.state.glyphs.indexOf(g) >= 0;

  // ---------------------------------------------------------------- the lamplighter
  const SLASH_ANCHOR = { right: [4, 22], down: [21, 4], left: [25, 21], up: [22, 25] };
  const DIR_INDEX = { right: 0, down: 2, left: 4, up: 6 };

  const player = (G.player = {
    type: 'player',
    x: 0, y: 0, dir: 'down', box: [-5, -7, 10, 8], slides: true,
    state: 'move', control: true, moving: false,
    inv: 0, animT: 0, stepT: 0, t: 0,
    atk: null, comboStep: 0, lastAtkEnd: -9, queued: false,
    rollT: 0, rollCd: 0, rollV: [0, 0],
    castT: 0, castCd: 0, lumenWait: 0,
    kb: [0, 0], hurtT: 0, fallT: 0,
    dash: null, item: null, target: null, auto: null,
    safeX: 0, safeY: 0, safeT: 0, deadState: false, blinkT: 3,
    cull: 9999,

    get hp() { return G.state.hp; },
    get maxHp() { return G.state.hearts * 2; },

    place(x, y, dir) {
      this.x = this.safeX = x;
      this.y = this.safeY = y;
      this.dir = dir || 'down';
      this.state = 'move';
      this.atk = null;
      this.dash = null;
      this.item = null;
      this.auto = null;
      this.kb = [0, 0];
      this.dead = false;
      this.inv = Math.max(this.inv, 0.4);
    },

    canTravel() {
      return !this.deadState && this.state !== 'fall' && this.state !== 'item' && G.game.mode === 'play';
    },

    heal(n) {
      G.state.hp = Math.min(this.maxHp, G.state.hp + n);
    },
    gainLumen(n) {
      G.state.lumen = Math.min(G.state.lumenMax, G.state.lumen + n);
    },

    findInteract() {
      const v = U.dirVec[this.dir];
      const px = this.x + v[0] * 11;
      const py = this.y - 4 + v[1] * 11;
      let best = null;
      let bestD = 1e9;
      for (const e of G.world.ents) {
        if (e.dead || !e.interact || e.hidden) continue;
        if (e.prompt === null) continue;
        const b = e.ibox || (e.box ? [e.box[0] - 5, e.box[1] - 5, e.box[2] + 10, e.box[3] + 10] : [-9, -12, 18, 18]);
        if (px < e.x + b[0] || px > e.x + b[0] + b[2] || py < e.y + b[1] || py > e.y + b[1] + b[3]) continue;
        const d = U.dist(this.x, this.y, e.x, e.y);
        if (d < bestD) {
          best = e;
          bestD = d;
        }
      }
      return best;
    },

    update() {
      const dt = G.DT;
      const st = G.state;
      this.t += dt;
      this.animT += dt;
      if (this.inv > 0) this.inv -= dt;
      if (this.rollCd > 0) this.rollCd -= dt;
      if (this.castCd > 0) this.castCd -= dt;
      if (this.lumenWait > 0) this.lumenWait -= dt;
      else if (st.glyphs.length && st.lumen < st.lumenMax) st.lumen = Math.min(st.lumenMax, st.lumen + dt * 0.7);
      this.blinkT -= dt;
      if (this.blinkT < -0.12) this.blinkT = 2 + Math.random() * 3;
      this.target = null;
      if (this.deadState) return;

      if (!this.control) {
        this.scripted();
        return;
      }
      switch (this.state) {
        case 'move':
          this.unstick();
          this.updateMove();
          break;
        case 'attack': this.updateAttack(); break;
        case 'roll': this.updateRoll(); break;
        case 'cast':
          this.castT -= dt;
          if (this.castT <= 0) this.state = 'move';
          break;
        case 'hurt':
          this.hurtT -= dt;
          G.world.move(this, this.kb[0] * dt, this.kb[1] * dt, 'ground');
          this.kb[0] *= 0.86;
          this.kb[1] *= 0.86;
          if (this.hurtT <= 0) this.state = 'move';
          break;
        case 'dash': this.updateDash(); break;
        case 'fall':
          this.fallT += dt;
          if (this.fallT > 0.7) {
            this.place(this.safeX, this.safeY, this.dir);
            this.inv = 1.5;
            this.damage(1);
          }
          break;
        case 'item':
          this.item.t -= dt;
          if (this.item.t <= 0) {
            this.item = null;
            this.state = 'move';
          }
          break;
      }
    },

    // If something has closed around the hero (ice thawing under half a boot, most likely), step out of it to
    // the nearest clear footing rather than standing there unable to move.
    unstick() {
      const world = G.world;
      const b = this.box;
      if (!world.blocked(this.x + b[0], this.y + b[1], b[2], b[3], this, 'walk')) return;
      for (let r = 1; r <= 14; r++) {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
          const nx = this.x + dx * r;
          const ny = this.y + dy * r;
          if (world.blocked(nx + b[0], ny + b[1], b[2], b[3], this, 'walk') || world.walkAt(nx, ny - 2) !== 0) continue;
          this.x = nx;
          this.y = ny;
          return;
        }
      }
    },

    // Scripted walking for cutscenes: this.auto = { x, y, speed }
    scripted() {
      this.moving = false;
      const a = this.auto;
      if (!a) return;
      const dx = a.x - this.x;
      const dy = a.y - this.y;
      const d = Math.hypot(dx, dy);
      const step = (a.speed || 50) * G.DT;
      if (d <= step) {
        this.x = a.x;
        this.y = a.y;
        this.auto = null;
        return;
      }
      this.x += (dx / d) * step;
      this.y += (dy / d) * step;
      this.dir = U.dirFrom(dx, dy, this.dir);
      this.moving = true;
    },

    updateMove() {
      const dt = G.DT;
      const world = G.world;
      const inp = G.input;
      const a = inp.axis();
      this.moving = a.x !== 0 || a.y !== 0;
      if (this.moving) {
        const held = { left: a.x < 0, right: a.x > 0, up: a.y < 0, down: a.y > 0 };
        if (!held[this.dir]) this.dir = a.x !== 0 ? (a.x < 0 ? 'left' : 'right') : a.y < 0 ? 'up' : 'down';
        let sp = 74;
        if (world.cellAt(this.x, this.y - 2) === G.T.SHALLOW) {
          sp = 52;
          if (G.frame % 16 === 0) {
            G.fx.ring(this.x, this.y, { r0: 2, r1: 9, life: 0.4, cols: ['wa5', 'wa4'], flat: 0.5, layer: 'ground' });
            sfx('splash', { vol: 0.25, pitch: 1.6 });
          }
        }
        const hit = world.move(this, a.x * sp * dt, a.y * sp * dt, 'walk');
        this.stepT -= dt;
        if (this.stepT <= 0) {
          this.stepT = 0.29;
          sfx('step', { pitch: 0.9 + Math.random() * 0.25 });
        }
        if (hit) this.pushAgainst();
      } else this.animT = 0;

      // hazards under the feet
      const wk = world.walkAt(this.x, this.y - 2);
      if (wk === 3) {
        this.state = 'fall';
        this.fallT = 0;
        sfx('fall');
        return;
      }
      if (wk === 2) {
        G.fx.splash(this.x, this.y - 2);
        sfx('splash');
        this.place(this.safeX, this.safeY, this.dir);
        this.inv = 1.5;
        this.damage(1);
        return;
      }
      this.safeT += dt;
      if (this.safeT > 0.2) {
        this.safeT = 0;
        const t = world.cellAt(this.x, this.y - 2);
        let ok = wk === 0 && t !== G.T.WATER;
        if (ok) {
          for (const [ox, oy] of [[-14, 0], [14, 0], [0, -14], [0, 14]]) {
            const w2 = world.walkAt(this.x + ox, this.y - 3 + oy);
            const t2 = world.cellAt(this.x + ox, this.y - 3 + oy);
            if (w2 === 3 || t2 === G.T.WATER) ok = false;
          }
        }
        if (ok) {
          this.safeX = this.x;
          this.safeY = this.y;
        }
      }

      this.target = this.findInteract();
      if (inp.pressed('act')) {
        if (this.target) {
          inp.consume('act');
          this.moving = false;
          this.target.interact(this);
          return;
        }
        this.startAttack();
        return;
      }
      if (inp.pressed('magic')) this.cast();
      else if (inp.pressed('roll') && this.rollCd <= 0) this.startRoll(a);
      const gl = G.state.glyphs;
      if (gl.length > 1) {
        let idx = gl.indexOf(G.state.glyph);
        const was = idx;
        if (inp.pressed('next')) idx = (idx + 1) % gl.length;
        if (inp.pressed('prev')) idx = (idx + gl.length - 1) % gl.length;
        for (let i = 0; i < 4; i++) if (inp.pressed('g' + (i + 1)) && gl.indexOf(G.GLYPH_ORDER[i]) >= 0) idx = gl.indexOf(G.GLYPH_ORDER[i]);
        if (idx !== was) {
          G.state.glyph = gl[idx];
          sfx('glyph_switch');
          G.fx.sparkle(this.x, this.y - 26, 4);
        }
      }
    },

    pushAgainst() {
      const v = U.dirVec[this.dir];
      const px = this.x + v[0] * 12;
      const py = this.y - 4 + v[1] * 12;
      for (const e of G.world.ents) {
        if (e.type !== 'block' || e.dead) continue;
        if (px > e.x - 9 && px < e.x + 9 && py > e.y - 16 && py < e.y + 2) {
          e.pushedThisFrame = true;
          e.tryPush(this.dir);
        }
      }
    },

    startAttack() {
      const n = this.t - this.lastAtkEnd < 0.42 && this.comboStep < 2 ? this.comboStep + 1 : 0;
      this.comboStep = n;
      const v = U.dirVec[this.dir];
      this.atk = { t: 0, dur: [0.22, 0.22, 0.34][n], n, seen: new Set(), lunge: [v[0] * [56, 56, 110][n], v[1] * [56, 56, 110][n]] };
      this.state = 'attack';
      this.queued = false;
      sfx('swing' + (n + 1));
    },

    updateAttack() {
      const dt = G.DT;
      const a = this.atk;
      a.t += dt;
      G.world.move(this, a.lunge[0] * dt, a.lunge[1] * dt, 'ground');
      a.lunge[0] *= 0.8;
      a.lunge[1] *= 0.8;
      const f = a.t / a.dur;
      if (f > 0.12 && f < 0.7) {
        const v = U.dirVec[this.dir];
        const reach = a.n === 2 ? 13 : 10;
        const half = a.n === 2 ? 17 : 14;
        const cx = this.x + v[0] * 13;
        const cy = this.y - 7 + v[1] * 13;
        const w = v[0] ? reach * 2 : half * 2;
        const h = v[1] ? reach * 2 : half * 2;
        const dmg = (G.state.sword || 1) * (a.n === 2 ? 2 : 1);
        const blow = { kind: 'sword', dmg, x: this.x, y: this.y - 6, dir: this.dir, heavy: a.n === 2 };
        const solid = G.strike(cx - w / 2, cy - h / 2, w, h, blow, a.seen);
        if (solid) {
          G.game.hitstop = a.n === 2 ? 6 : 3;
          G.world.shake = Math.max(G.world.shake, a.n === 2 ? 3 : 1.6);
          // Lumen comes back with every blow that lands; one that rings off a shield gives nothing.
          this.gainLumen(0.5 * blow.landed);
        }
      }
      if (G.input.pressed('act') && f > 0.35) this.queued = true;
      if (G.input.pressed('roll') && f > 0.5 && this.rollCd <= 0) {
        this.lastAtkEnd = this.t;
        this.startRoll(G.input.axis());
        return;
      }
      if (a.t >= a.dur) {
        this.lastAtkEnd = this.t;
        this.atk = null;
        this.state = 'move';
        if (this.queued && this.comboStep < 2) this.startAttack();
        else if (this.queued) this.comboStep = 0;
      }
    },

    startRoll(a) {
      const v = a.x || a.y ? [a.x, a.y] : U.dirVec[this.dir];
      const n = Math.hypot(v[0], v[1]) || 1;
      this.rollV = [(v[0] / n) * 168, (v[1] / n) * 168];
      this.dir = U.dirFrom(v[0], v[1], this.dir);
      this.rollT = 0.3;
      this.state = 'roll';
      this.inv = Math.max(this.inv, 0.3);
      this.rollCd = 0.62;
      sfx('roll');
      G.fx.dust(this.x, this.y, 5);
    },

    updateRoll() {
      const dt = G.DT;
      this.rollT -= dt;
      const k = this.rollT > 0.08 ? 1 : 0.45;
      G.world.move(this, this.rollV[0] * dt * k, this.rollV[1] * dt * k, 'ground');
      if (G.frame % 4 === 0) G.fx.dust(this.x, this.y, 1);
      if (this.rollT <= 0) this.state = 'move';
    },

    cast() {
      const st = G.state;
      const g = st.glyph;
      if (!g || this.castCd > 0) return;
      const def = G.GLYPHS[g];
      if (st.lumen < def.cost) {
        sfx('no_lumen');
        G.game.lumenFlash = 0.4;
        return;
      }
      const v = U.dirVec[this.dir];
      if (g === 'gale') {
        if (!this.startDash()) {
          // Not a lack of Lumen: say what is actually wrong, but not over and over.
          sfx('ui_error', { vol: 0.7 });
          G.fx.dust(this.x + v[0] * 8, this.y + v[1] * 6, 4);
          if (this.t - (this.galeHintAt || -99) > 8) {
            this.galeHintAt = this.t;
            G.toast('The wind finds nowhere to set you down that way.');
          }
          return;
        }
      } else if (g === 'kindle') {
        sfx('kindle');
        G.shoot({
          x: this.x + v[0] * 9, y: this.y - 2 + v[1] * 7, vx: v[0] * 178, vy: v[1] * 178, kind: 'kindle', from: 'player', dmg: 2, life: 0.85, r: 4,
          frames: G.spr.fx.ember, lightC: 'fire', lightR: 44,
          trail: (s) => G.fx.spawn({ x: s.x + U.rrange(-2, 2), y: s.y - s.z + U.rrange(-2, 2), vy: -14, life: 0.3, cols: ['au4', 're4', 're3', 're1'], layer: 'glow' }),
          onEnd(s, impact) {
            G.fx.anim(G.spr.fx.poofFire, s.x, s.y - s.z, { layer: 'glow', light: { r: 40, c: 'fire' } });
            G.fx.embers(s.x, s.y - s.z, 8);
            if (impact) sfx('kindle_hit');
          },
        });
        this.state = 'cast';
        this.castT = 0.16;
      } else if (g === 'rime') {
        sfx('rime');
        G.shoot({
          x: this.x + v[0] * 9, y: this.y - 2 + v[1] * 7, vx: v[0] * 135, vy: v[1] * 135, kind: 'rime', from: 'player', dmg: 0, life: 0.7, r: 9, pierce: true, wide: true,
          frames: G.spr.fx.frost, lightC: 'frost', lightR: 40,
          trail: (s) => G.fx.spawn({ x: s.x + U.rrange(-9, 9), y: s.y - s.z + U.rrange(-6, 6), vy: 8, life: 0.45, cols: ['wh0', 'bl5', 'bl4', 'bl3'], layer: 'glow' }),
          tick(s) {
            const cx = Math.floor(s.x / TS);
            const cy = Math.floor(s.y / TS);
            if (G.world.freeze(cx, cy, 9)) {
              sfx('ice_form', { vol: 0.6 });
              G.fx.frost(cx * TS + 8, cy * TS + 8, 5);
            }
          },
          onEnd(s) {
            G.fx.frost(s.x, s.y - s.z, 10);
          },
        });
        this.state = 'cast';
        this.castT = 0.2;
      } else if (g === 'dawn') {
        this.castDawn();
      }
      st.lumen -= def.cost;
      this.lumenWait = 1.4;
      this.castCd = g === 'dawn' ? 1.2 : 0.3;
      G.fx.sparkle(this.x + v[0] * 8, this.y - 10 + v[1] * 6, 4, g === 'rime' ? ['wh0', 'bl4'] : undefined);
    },

    castDawn() {
      sfx('dawn');
      const x = this.x;
      const y = this.y - 8;
      G.world.flash = 0.7;
      G.world.flashCol = 'au4';
      G.world.shake = 4;
      for (let i = 0; i < 3; i++) G.fx.ring(x, y, { r0: 4, r1: 60 + i * 22, life: 0.5 + i * 0.12, cols: ['wh0', 'au4', 'au3', 'au2'], layer: 'glow', thick: 2, light: { r: 96, c: 'gold' } });
      G.fx.burst(x, y, 40, { smin: 40, smax: 150, life: 0.8, cols: ['wh0', 'au4', 'au3'], drag: 0.93, layer: 'glow' });
      G.strike(x - 80, y - 70, 160, 140, { kind: 'dawn', dmg: 5, x, y });
      this.state = 'cast';
      this.castT = 0.45;
      this.inv = Math.max(this.inv, 0.6);
    },

    // Gale: ride the wind in a straight line, over pits and water, to the furthest safe footing.
    // The wind is forgiving about where it is called from: if there is no footing dead ahead, it will take a
    // lane up to a few pixels to either side, so a narrow ledge does not have to be lined up to the pixel.
    startDash() {
      const world = G.world;
      const v = U.dirVec[this.dir];
      const b = this.box;
      let best = 0;
      let sx = this.x;
      let sy = this.y;
      for (const side of [0, -2, 2, -4, 4, -6, 6]) {
        const ox = this.x + (v[1] ? side : 0);
        const oy = this.y + (v[0] ? side : 0);
        if (side && world.blocked(ox + b[0], oy + b[1], b[2], b[3], this, 'fly')) continue;
        let reach = 0;
        for (let d = 4; d <= 76; d += 2) {
          const nx = ox + v[0] * d;
          const ny = oy + v[1] * d;
          if (world.blocked(nx + b[0], ny + b[1], b[2], b[3], this, 'fly')) break;
          if (!world.blocked(nx + b[0], ny + b[1], b[2], b[3], this, 'ground') && world.walkAt(nx, ny - 2) === 0) reach = d;
        }
        if (reach >= 14) {
          best = reach;
          sx = ox;
          sy = oy;
          break;
        }
      }
      if (best < 14) return false;
      this.dash = { x0: this.x, y0: this.y, x1: sx + v[0] * best, y1: sy + v[1] * best, t: 0, dur: 0.1 + best / 520, seen: new Set() };
      this.state = 'dash';
      this.inv = Math.max(this.inv, this.dash.dur + 0.25);
      sfx('gale');
      return true;
    },

    updateDash() {
      const d = this.dash;
      d.t += G.DT;
      const t = Math.min(1, d.t / d.dur);
      this.x = U.lerp(d.x0, d.x1, U.easeOut(t));
      this.y = U.lerp(d.y0, d.y1, U.easeOut(t));
      G.fx.spawn({ x: this.x + U.rrange(-5, 5), y: this.y - U.rrange(2, 18), vx: -(d.x1 - d.x0) * 0.6, vy: -(d.y1 - d.y0) * 0.6, life: 0.25, cols: ['wh0', 'wa5', 'wa4'], layer: 'glow' });
      G.strike(this.x - 12, this.y - 20, 24, 26, { kind: 'gale', dmg: 1, x: d.x0, y: d.y0 - 6, dir: this.dir }, d.seen);
      if (t >= 1) {
        this.state = 'move';
        this.dash = null;
        this.safeT = 0;
        G.fx.ring(this.x, this.y - 2, { r0: 3, r1: 18, life: 0.3, cols: ['wh0', 'wa5', 'wa4'], flat: 0.5, layer: 'ground' });
        G.fx.dust(this.x, this.y, 6);
      }
    },

    // Raw damage in half-hearts; no knockback or invulnerability check.
    damage(n) {
      G.state.hp = Math.max(0, G.state.hp - n);
      sfx('hurt');
      G.game.hurtFlash = 0.35;
      G.world.shake = Math.max(G.world.shake, 3);
      if (G.state.hp <= 0) this.die();
    },

    hurt(dmg, sx, sy) {
      if (this.inv > 0 || this.deadState || this.state === 'dash' || this.state === 'fall' || this.state === 'item' || !this.control) return false;
      // Nothing lands once a door has been stepped through: the way out is already taken.
      if (G.game.godMode || G.game.mode === 'fade') return false;
      this.inv = 1.1;
      const dx = this.x - sx;
      const dy = this.y - 6 - sy;
      const d = Math.hypot(dx, dy) || 1;
      this.kb = [(dx / d) * 150, (dy / d) * 150];
      this.state = 'hurt';
      this.hurtT = 0.2;
      this.atk = null;
      G.game.hitstop = 5;
      G.fx.sparks(this.x, this.y - 10, 6, ['wh0', 'ro2', 're3']);
      this.damage(dmg);
      return true;
    },

    die() {
      if (this.deadState) return;
      this.deadState = true;
      this.state = 'dead';
      sfx('die');
      G.game.onPlayerDeath();
    },

    raiseItem(sprite, seconds) {
      this.state = 'item';
      this.item = { sprite, t: seconds || 1.6 };
      this.dir = 'down';
    },

    sprite() {
      const H = G.spr.hero;
      const side = this.dir === 'left' || this.dir === 'right';
      const set = H[side ? 'right' : this.dir];
      if (this.state === 'roll') return H.roll[Math.floor((0.3 - this.rollT) * 22) % 4];
      if (this.state === 'item') return H.raise;
      if (this.state === 'attack' || this.state === 'cast') return set.walk[0];
      if (this.moving) return set.walk[Math.floor(this.animT * 8.5) % 4];
      if (this.blinkT < 0 && set.blink) return set.blink;
      return set.idle;
    },

    draw(ctx) {
      if (this.state === 'dead' && this.deadFade > 1) return;
      const x = Math.round(this.x);
      const y = Math.round(this.y);
      ctx.fillStyle = G.rgba('ink0', 0.32);
      if (this.state !== 'fall') {
        ctx.fillRect(x - 5, y - 1, 10, 3);
        ctx.fillRect(x - 6, y, 12, 1);
      }
      if (this.inv > 0 && this.state !== 'roll' && this.state !== 'dash' && !this.deadState && Math.floor(this.inv * 14) % 2 === 0 && this.state !== 'hurt') return;
      const spr = this.sprite();
      const flip = this.dir === 'left' && this.state !== 'roll' && this.state !== 'item';
      const a = this.atk;
      let ox = 0;
      let oy = 0;
      if (a) {
        const v = U.dirVec[this.dir];
        const k = Math.sin(Math.min(1, a.t / a.dur) * Math.PI) * 2;
        ox = Math.round(v[0] * k);
        oy = Math.round(v[1] * k);
      }
      const behind = a && this.dir === 'up';
      if (behind) this.drawSword(ctx, x + ox, y + oy);
      if (this.state === 'fall') {
        const s = Math.max(0.05, 1 - this.fallT / 0.6);
        const w = Math.max(1, Math.round(spr.width * s));
        const h = Math.max(1, Math.round(spr.height * s));
        ctx.drawImage(spr, x - (w >> 1), y - 12 - (h >> 1) + Math.round(this.fallT * 14), w, h);
      } else if (this.state === 'roll') {
        ctx.drawImage(spr, x - 7, y - 14);
      } else if (this.state === 'dash') {
        ctx.globalAlpha = 0.55;
        G.blit(ctx, G.silhouette(spr, 'wa5'), x - 9, y - G.CHAR.FEET, flip);
        ctx.globalAlpha = 1;
      } else {
        const img = this.state === 'hurt' && this.hurtT > 0.1 ? G.silhouette(spr, 'wh0') : spr;
        G.blit(ctx, img, x - 9 + ox, y - G.CHAR.FEET + oy, flip);
      }
      if (a && !behind) this.drawSword(ctx, x + ox, y + oy);
      if (this.item) {
        const s = this.item.sprite;
        ctx.drawImage(s, x - (s.width >> 1), y - 34 - s.height + Math.round(Math.sin(G.frame * 0.1) * 1.5));
      }
    },

    drawSword(ctx, x, y) {
      const a = this.atk;
      const f = Math.min(0.999, a.t / a.dur);
      const base = DIR_INDEX[this.dir];
      const sweep = a.n === 1 ? [1, 0, -1] : [-1, 0, 1];
      const idx = (base + sweep[Math.min(2, Math.floor(f * 3.4))] + 8) % 8;
      const v = U.dirVec[this.dir];
      const s = G.spr.fx.sword[idx];
      ctx.drawImage(s, x + v[0] * 4 - 13, y - 9 + v[1] * 3 - 13);
    },

    glow(ctx) {
      const a = this.atk;
      if (a) {
        const f = a.t / a.dur;
        if (f > 0.1 && f < 0.8) {
          const fr = Math.min(2, Math.floor((f - 0.1) / 0.23));
          const img = G.spr.fx.slash[this.dir][fr];
          const an = SLASH_ANCHOR[this.dir];
          const v = U.dirVec[this.dir];
          const push = a.n === 2 ? 4 : 0;
          ctx.drawImage(img, Math.round(this.x - an[0] + v[0] * push), Math.round(this.y - 9 - an[1] + v[1] * push));
        }
      }
      if (this.item) G.fx.sparkle(this.x, this.y - 40, 0);
    },

    light(L, cx, cy) {
      if (this.item) L.add(this.x - cx, this.y - cy - 36, 40, 'gold', 0.8);
      if (this.atk) L.add(this.x - cx, this.y - cy - 8, 24, 'gold', 0.35);
    },
  });

  // ---------------------------------------------------------------- Wick, the spark in the lantern
  G.makeWick = function () {
    const p = G.player;
    return {
      type: 'wick', x: p.x - 8, y: p.y - 4, hover: 0, cull: 9999, speak: 0, dim: G.flag('dawn'), free: null,
      update() {
        const side = p.dir === 'left' ? 9 : p.dir === 'right' ? -9 : -9;
        const tx = this.free ? this.free.x : p.x + side;
        const ty = this.free ? this.free.y : p.y + (p.dir === 'up' ? 4 : -1);
        this.x += (tx - this.x) * 0.09;
        this.y += (ty - this.y) * 0.09;
        this.hover = Math.sin(G.frame * 0.07) * 2.5;
        if (G.frame % 10 === 0) G.fx.spawn({ x: this.x + U.rrange(-2, 2), y: this.y - 20 + this.hover, vy: -10, life: 0.5, cols: ['au4', 'au3', 're4'], layer: 'glow' });
        if (this.speak > 0) this.speak -= G.DT;
      },
      get sortY() { return this.y + 1; },
      draw() {},
      glow(ctx) {
        const f = (this.dim ? G.spr.wickDim : G.spr.wick)[Math.floor(G.frame / 8) % 3];
        const bounce = this.speak > 0 ? Math.abs(Math.sin(G.frame * 0.4)) * 2 : 0;
        ctx.drawImage(f, Math.round(this.x - 3), Math.round(this.y - 26 + this.hover - bounce));
      },
      light(L, cx, cy) {
        const k = 0.95 + 0.05 * Math.sin(G.frame * 0.3);
        L.add(this.x - cx, this.y - cy - 20 + this.hover, (this.dim ? 56 : 88) * k, 'lamp', 1);
        L.add(p.x - cx, p.y - cy - 10, 48, 'lamp', 0.55);
      },
    };
  };
})();
