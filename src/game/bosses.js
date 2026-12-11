(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const U = G.U;
  const TS = 16;
  const sfx = (id, o) => G.audio && G.audio.sfx && G.audio.sfx(id, o);

  // Distance from point to segment.
  function segDist(px, py, x0, y0, x1, y1) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const l2 = dx * dx + dy * dy || 1;
    const t = U.clamp(((px - x0) * dx + (py - y0) * dy) / l2, 0, 1);
    return Math.hypot(px - (x0 + dx * t), py - (y0 + dy * t));
  }

  // Shared boss scaffolding: waking, health bar, hit feedback, the long death.
  function bossBase(kind, x, y, o) {
    return Object.assign({
      type: 'enemy', kind, group: 'boss', boss: true, x, y, hp: o.hp, maxHp: o.hp, title: G.BESTIARY[kind][0], barCol: 'vi3', barHi: 'vi5',
      awake: false, hideBar: true, state: 'sleep', t: 0, flash: 0, dying: 0, cull: 9999, seed: Math.random(), wakeRow: o.wakeRow, sub: o.sub || '',

      tryWake() {
        const p = G.player;
        if (this.awake || !p || G.script.busy) return false;
        if (this.wakeRow !== undefined ? p.y < this.wakeRow * TS : U.dist(p.x, p.y, this.x, this.y) < 120) {
          this.awake = true;
          const self = this;
          G.script.run(function* (S) {
            G.world.each('gate', (g) => g.raise && g.raise());
            S.music(null, { fade: 0.6 });
            G.world.focus = { x: self.x, y: self.y - 20 };
            yield 0.7;
            yield S.shake(5);
            sfx('boss_roar');
            if (self.onWake) self.onWake();
            G.game.banner = { text: self.title, sub: self.sub, t: 0 };
            G.game.lastArea = null;
            yield 1.6;
            G.world.focus = null;
            S.music(o.music || 'boss');
            const amb = G.world.ambient();
            G.world.ambientOverride = o.ambient || [Math.min(255, amb[0] + 70), Math.min(255, amb[1] + 62), Math.min(255, amb[2] + 62)];
            self.hideBar = false;
            G.game.boss = self;
            self.state = 'idle';
            self.t = 1;
          });
          return true;
        }
        return false;
      },

      damage(n) {
        if (this.dying) return;
        this.hp -= n;
        this.flash = 0.14;
        sfx('boss_hit', { pitch: 0.9 + Math.random() * 0.2 });
        if (this.hp <= 0) {
          this.hp = 0;
          this.dying = 0.001;
          this.state = 'dying';
          sfx('boss_die');
          G.game.hitstop = 14;
          G.world.each('enemy', (e) => e !== this && e.die && e.die(true));
          G.world.each('shot', (e) => (e.dead = true));
          if (G.audio && G.audio.stopMusic) G.audio.stopMusic(0.4);
          if (this.onDying) this.onDying();
        }
      },

      updateDeath() {
        this.dying += G.DT;
        G.world.shake = Math.max(G.world.shake, 2.5);
        if (G.frame % 5 === 0) {
          const hx = this.x + U.rrange(-22, 22);
          const hy = this.y - U.rrange(4, 44);
          G.fx.anim(G.spr.fx[o.gloam ? 'poofGloam' : 'poof'], hx, hy, { layer: 'glow' });
          G.fx.sparks(hx, hy, 5);
        }
        if (this.dying > 2.4) {
          this.dead = true;
          G.world.flash = 0.9;
          G.world.flashCol = 'wh0';
          G.setFlag('boss:' + kind);
          G.state.bestiary[kind] = 1;
          G.game.boss = null;
          G.world.ambientOverride = null;
          for (let i = 0; i < 4; i++) G.fx.ring(this.x, this.y - 20, { r0: 6, r1: 50 + i * 26, life: 0.6 + i * 0.1, cols: ['wh0', 'au4', 'au3'], layer: 'glow', thick: 2 });
          G.drops(this.x, this.y + 6, { all: ['glint5', 'glint5', 'glint5', 'glint5', 'heart', 'heart'] });
          G.world.each('gate', (g) => g.spec && g.spec.arena && g.open());
          const self = this;
          G.script.run(function* (S) {
            yield 0.8;
            yield S.jingle('victory');
            if (self.onDead) yield* self.onDead(S);
            S.music(typeof G.world.def.music === 'function' ? G.world.def.music() : G.world.def.music || G.world.theme.music);
            G.game.checkTriggers();
          });
        }
      },

      hitSpark(h) {
        G.fx.anim(G.spr.fx.spark, (this.x + h.x) / 2 + U.rrange(-4, 4), (this.y - 18 + h.y) / 2, { layer: 'glow' });
      },
    }, o.extra || {});
  }

  // A boss learns. Each opening forced on it by a glyph is shorter than the last (100%, 60%, 30%), and it needs
  // about six seconds left alone to forget one. Glyphs stay good openers without ever becoming a lock.
  G.wearOff = function (boss, seconds) {
    const now = G.time;
    const wary = Math.max(0, (boss.wary || 0) - (now - (boss.waryAt === undefined ? now : boss.waryAt)) / 6);
    boss.wary = Math.min(2, wary + 1);
    boss.waryAt = now + seconds;
    const k = wary < 0.5 ? 1 : wary < 1.5 ? 0.6 : 0.3;
    if (k < 1 && !G.flag('hint:wary')) {
      G.setFlag('hint:wary');
      G.toast('It is ready for that now. The same word holds it less each time; give it a while to forget.');
    }
    return seconds * k;
  };

  const BOSS = {};

  // ---------------------------------------------------------------- the Thornmother
  // `lead`: choose the target only when the warning begins, and aim where the hero is heading.
  function vine(boss, tx, ty, delay, style, lead) {
    const x0 = boss.x;
    const y0 = boss.y - 6;
    const aim = (e, ax, ay) => {
      const a = Math.atan2(ay - y0, ax - x0);
      const len = U.clamp(Math.hypot(ax - x0, ay - y0) + 34, 60, 190);
      e.x1 = x0 + Math.cos(a) * len;
      e.y1 = y0 + Math.sin(a) * len;
    };
    const e = {
      type: 'vine', layer: 'flat', x: x0, y: y0, x1: x0, y1: y0 + 60, t: -delay, cull: 9999, reach: 0, burnt: false, was: null,
      get hurtbox() {
        const ex = this.x + (this.x1 - this.x) * this.reach;
        const ey = this.y + (this.y1 - this.y) * this.reach;
        return [Math.min(0, ex - this.x) - 6, Math.min(0, ey - this.y) - 6, Math.abs(ex - this.x) + 12, Math.abs(ey - this.y) + 12];
      },
      update() {
        if (G.script.busy) return;
        const hero = G.player;
        if (lead && this.t < 0 && this.t + G.DT >= 0) {
          // three quarters of a second from now, give or take, is when it lands
          const vx = this.was ? U.clamp((hero.x - this.was[0]) / G.DT, -80, 80) : 0;
          const vy = this.was ? U.clamp((hero.y - this.was[1]) / G.DT, -80, 80) : 0;
          aim(this, hero.x + vx * 0.75, hero.y + vy * 0.75);
        }
        this.was = [hero.x, hero.y];
        this.t += G.DT;
        const t = this.t;
        if (t < 0.7) this.reach = 0;
        else if (t < 0.88) {
          if (this.reach === 0) sfx('swing3', { pitch: 0.6, vol: 0.7 });
          this.reach = Math.max(0.01, (t - 0.7) / 0.18);
        } else if (t < 1.7) this.reach = 1;
        else if (t < 2.0) this.reach = 1 - (t - 1.7) / 0.3;
        else this.dead = true;
        if (this.reach > 0.05 && t < 1.75) {
          const p = G.player;
          const ex = this.x + (this.x1 - this.x) * this.reach;
          const ey = this.y + (this.y1 - this.y) * this.reach;
          if (segDist(p.x, p.y - 3, this.x, this.y, ex, ey) < 7) p.hurt(1, (this.x + ex) / 2, (this.y + ey) / 2);
        }
      },
      onHit(h) {
        if (this.reach < 0.5 || this.burnt) return false;
        const ex = this.x + (this.x1 - this.x) * this.reach;
        const ey = this.y + (this.y1 - this.y) * this.reach;
        if (segDist(h.x, h.y, this.x, this.y, ex, ey) > 16) return false;
        if (style === 'gloam') return false;
        if (h.kind === 'kindle' || h.kind === 'rime') {
          this.burnt = true;
          this.t = Math.max(this.t, 1.7);
          for (let k = 0.1; k < 1; k += 0.12) (h.kind === 'kindle' ? G.fx.embers : G.fx.frost)(this.x + (ex - this.x) * k, this.y + (ey - this.y) * k, 3);
          if (h.kind === 'kindle') boss.damage(2);
          sfx(h.kind === 'kindle' ? 'burn' : 'freeze');
          return true;
        }
        if (h.kind === 'sword') {
          G.fx.leaves(h.x, h.y, 3);
          sfx('hit', { pitch: 0.7, vol: 0.6 });
          return true;
        }
        return false;
      },
      draw(ctx) {
        const t = this.t;
        if (t < 0) return;
        if (t < 0.7) {
          // the warning: a line of trembling cracks
          const n = Math.floor(Math.hypot(this.x1 - this.x, this.y1 - this.y) / 7);
          for (let i = 2; i < n; i++) {
            if ((i + (G.frame >> 2)) % 2) continue;
            const k = i / n;
            ctx.fillStyle = G.hex(t > 0.45 ? 're3' : 'au2');
            ctx.fillRect(Math.round(this.x + (this.x1 - this.x) * k) - 1, Math.round(this.y + (this.y1 - this.y) * k), 3, 2);
          }
          return;
        }
        const seg = G.spr.boss.vine;
        const tip = G.spr.boss.vineTip;
        const len = Math.hypot(this.x1 - this.x, this.y1 - this.y) * this.reach;
        if (style === 'gloam') {
          const gx = (this.x1 - this.x) / Math.hypot(this.x1 - this.x, this.y1 - this.y);
          const gy = (this.y1 - this.y) / Math.hypot(this.x1 - this.x, this.y1 - this.y);
          for (let i = 2; i < len / 3; i++) {
            const wob = Math.sin(i * 0.5 + G.frame * 0.25) * 2;
            const px = Math.round(this.x + gx * i * 3 - gy * wob);
            const py = Math.round(this.y + gy * i * 3 + gx * wob);
            ctx.fillStyle = G.hex('vi2');
            ctx.fillRect(px - 4, py - 3, 8, 6);
            ctx.fillStyle = G.hex(i % 4 ? 'ink0' : 'vi0');
            ctx.fillRect(px - 3, py - 2, 6, 4);
          }
          return;
        }
        const n = Math.max(1, Math.floor(len / 5));
        const ux = (this.x1 - this.x) / Math.hypot(this.x1 - this.x, this.y1 - this.y);
        const uy = (this.y1 - this.y) / Math.hypot(this.x1 - this.x, this.y1 - this.y);
        for (let i = 2; i < n; i++) {
          const wob = Math.sin(i * 0.9 + G.frame * 0.2) * 1.5;
          ctx.drawImage(seg, Math.round(this.x + ux * i * 5 - uy * wob - 4), Math.round(this.y + uy * i * 5 + ux * wob - 4));
        }
        ctx.drawImage(tip, Math.round(this.x + ux * len - 5), Math.round(this.y + uy * len - 5));
      },
    };
    aim(e, tx, ty);
    return G.world.add(e);
  }

  BOSS.thornmother = function (x, y, s) {
    const e = bossBase('thornmother', x, y, {
      hp: 46, sub: 'who keeps the Athenaeum quiet', wakeRow: s.wakeRow || 14,
    });
    Object.assign(e, {
      box: [-15, -11, 30, 13], solid: true, hurtbox: [-19, -42, 38, 42], barCol: 'gr3', barHi: 'gr5',
      round: 0, bloom: 0, summoned: 0, grace: 0,
      update() {
        const dt = G.DT;
        if (this.flash > 0) this.flash -= dt;
        if (this.dying) return this.updateDeath();
        if (!this.awake) {
          this.tryWake();
          return;
        }
        if (G.script.busy || this.state === 'sleep') return;
        const p = G.player;
        const rage = this.hp < this.maxHp * 0.5;
        this.t -= dt;
        if (this.bloom > 0) {
          this.bloom -= dt;
          if (G.frame % 9 === 0) G.fx.sparkle(this.x + U.rrange(-10, 10), this.y - 44, 1, ['wh0', 'au4', 'ro2']);
          if (this.bloom <= 0) {
            this.state = 'idle';
            this.t = 1;
            this.grace = 0.7;
            sfx('door', { pitch: 1.4, vol: 0.5 });
          }
        } else if (this.state === 'idle' && this.t <= 0) {
          const step = this.round % 4;
          this.round++;
          if (this.hp < this.maxHp * (0.7 - this.summoned * 0.35) && this.summoned < 2) {
            this.summoned++;
            sfx('boss_roar', { pitch: 1.3, vol: 0.6 });
            for (const sx of [-110, 110]) {
              const m = G.spawnEnemy(this.summoned === 1 ? 'thornling' : 'gloamling', this.x + sx, this.y + 60, { group: 'minion' });
              G.fx.leaves(m.x, m.y - 6, 10);
            }
            this.t = 1.2;
          } else if (step === 0 || step === 2) {
            // In her fury the last lash of each volley leads its mark: running in circles stops being enough,
            // and the cracks in the floor have to be read.
            const n = rage ? 4 : 2;
            for (let i = 0; i < n; i++) vine(this, p.x + U.rrange(-18, 18) * (i ? 1 : 0), p.y + U.rrange(-18, 18) * (i ? 1 : 0), i * 0.28, null, rage && i === n - 1);
            this.t = 2.3 + n * 0.25;
            this.tell = 0.7;
          } else if (step === 1) {
            const base = Math.atan2(p.y - this.y, p.x - this.x);
            const n = rage ? 7 : 5;
            sfx('enemy_shoot', { pitch: 0.6 });
            for (let i = 0; i < n; i++) {
              const a = base + (i - (n - 1) / 2) * 0.26;
              G.shoot({ x: this.x, y: this.y - 12, vx: Math.cos(a) * 72, vy: Math.sin(a) * 72, kind: 'spore', from: 'enemy', dmg: 1, life: 2.8, r: 3, z: 10, frames: G.spr.fx.spore, lightC: 'green', lightR: 22 });
            }
            this.t = rage ? 1.3 : 1.8;
          } else {
            this.bloom = rage ? 3.2 : 4;
            this.state = 'bloom';
            sfx('secret', { pitch: 0.7, vol: 0.6 });
            G.fx.sparkle(this.x, this.y - 44, 16, ['wh0', 'au4', 'ro2']);
            if (!G.flag('hint:bloom')) {
              G.setFlag('hint:bloom');
              G.toast('She blooms! Her heart is open \u2014 strike now. Fire bites deepest.');
            }
          }
        }
        if (this.tell > 0) this.tell -= dt;
        if (this.grace > 0) this.grace -= dt;
        // Her thorns only bite while the bud is shut: an open heart is safe to stand against, and a blade's
        // own momentum must never be what hurts the one swinging it.
        if (this.bloom <= 0 && this.grace <= 0 && U.overlap(this.x - 14, this.y - 22, 28, 24, p.x - 4, p.y - 10, 8, 10)) p.hurt(1, this.x, this.y - 10);
      },
      onHit(h) {
        if (!this.awake || this.dying) return false;
        const open = this.bloom > 0;
        let dmg = h.dmg || 0;
        if (h.kind === 'kindle') {
          dmg = open ? 6 : 1;
          G.fx.embers(this.x, this.y - 30, 10);
        } else if (h.kind === 'rime') {
          dmg = 0;
          this.t += 0.8;
          G.fx.frost(this.x, this.y - 24, 12);
          sfx('freeze', { vol: 0.6 });
        } else if (!open) dmg *= 0.5;
        this.hitSpark(h);
        if (dmg > 0) this.damage(dmg);
        if (!open && h.kind === 'sword' && !G.flag('hint:bud')) {
          G.setFlag('hint:bud');
          G.toast('Her hide is thick while the bud is closed. Dodge, and wait for the bloom.');
        }
        return true;
      },
      onDying() {
        G.fx.leaves(this.x, this.y - 20, 40);
      },
      draw(ctx) {
        const set = G.spr.boss.thornmother;
        let s = this.bloom > 0 || this.dying ? (this.flash > 0 || this.dying ? set.hurt : set.open) : set.closed;
        if (this.flash > 0 && this.bloom <= 0) s = G.silhouette(set.closed, 'wh0');
        const sway = Math.round(Math.sin(G.frame * 0.05) * 1.5);
        const jit = this.tell > 0 || this.dying ? Math.round(Math.sin(G.frame * 1.3) * 1.5) : 0;
        ctx.fillStyle = G.rgba('ink0', 0.35);
        ctx.fillRect(Math.round(this.x - 24), Math.round(this.y - 3), 48, 7);
        ctx.drawImage(s, Math.round(this.x - s.width / 2) + jit, Math.round(this.y - s.height + 6) + sway);
      },
      glow(ctx) {
        if (this.bloom <= 0 || this.dying) return;
        const s = G.spr.boss.thornmother.open;
        const sway = Math.round(Math.sin(G.frame * 0.05) * 1.5);
        ctx.drawImage(s, 0, 0, s.width, 26, Math.round(this.x - s.width / 2), Math.round(this.y - s.height + 6) + sway, s.width, 26);
      },
      light(L, cx, cy) {
        if (this.bloom > 0) L.add(this.x - cx, this.y - cy - 44, 72, 'gold', 0.9);
        L.add(this.x - cx, this.y - cy - 20, 56, 'green', 0.35);
      },
    });
    return e;
  };

  G.things.boss = function (s) {
    if (G.flag('boss:' + s.k)) return null;
    return BOSS[s.k](s.cx * TS + 8 + (s.dx || 0), s.cy * TS + 14, s);
  };
  G.BOSS = BOSS;
  G.bossVine = vine;
  G.bossBase = bossBase;
  G.segDist = segDist;

  // ---------------------------------------------------------------- Wardlamps and glyph plinths
  G.things.wardlamp = function (s) {
    const e = G.makeProp(G.flag(s.id) ? 'wardlampLit' : 'wardlamp', s.cx * TS + 8 + (s.dx || 0), s.cy * TS + 14);
    e.type = 'wardlamp';
    e.id = s.id;
    e.ibox = [-26, -18, 52, 34];
    e.promptY = 76;
    Object.defineProperty(e, 'lit', { get() { return G.flag(s.id); } });
    Object.defineProperty(e, 'prompt', { get() { return this.lit ? 'Rest' : 'Kindle'; } });
    e.interact = function () {
      if (this.lit) return G.game.restAt(this);
      if (G.world.find((b) => b.boss)) {
        G.script.run(G.story.simple(null, 'The great lamp is cold. Something in this room is keeping it that way.'));
        return;
      }
      G.script.run(G.story.scripts[s.id]);
    };
    e.ignite = function () {
      this.def = G.PROPS.wardlampLit;
      sfx('wardlamp');
      G.world.flash = 0.9;
      G.world.flashCol = 'au4';
      G.world.shake = 4;
      for (let i = 0; i < 4; i++) G.fx.ring(this.x, this.y - 48, { r0: 6, r1: 60 + i * 34, life: 0.8 + i * 0.15, cols: ['wh0', 'au4', 'au3', 'au2'], layer: 'glow', thick: 2, light: { r: 140, c: 'gold' } });
      G.fx.burst(this.x, this.y - 48, 50, { smin: 20, smax: 120, life: 1.2, cols: ['wh0', 'au4', 'au3'], drag: 0.95, layer: 'glow' });
    };
    e.onHit = function (h) {
      if (h.kind === 'kindle' && !this.lit && !G.world.find((b) => b.boss) && !G.script.busy) G.script.run(G.story.scripts[s.id]);
      return h.kind === 'kindle';
    };
    e.hurtbox = [-17, -66, 34, 66];
    e.light = function (L, cx, cy) {
      if (this.lit) {
        const k = 0.94 + 0.06 * Math.sin(G.frame * 0.13);
        L.add(this.x - cx, this.y - cy - 50, 168 * k, 'gold', 1);
        L.add(this.x - cx, this.y - cy - 50, 96 * k, 'lamp', 0.8);
      }
    };
    e.glow = function (ctx) {
      if (this.lit) ctx.drawImage(this.def.frames[0], 0, 0, this.def.w, 32, Math.round(this.x - this.def.ax), Math.round(this.y - this.def.ay), this.def.w, 32);
    };
    e.update = function () {
      if (this.lit && G.frame % 7 === 0) G.fx.spawn({ x: this.x + U.rrange(-12, 12), y: this.y - 44 - U.rrange(0, 20), vy: -12, life: 1.1, cols: ['wh0', 'au4', 'au3', 'au1'], layer: 'glow' });
    };
    return e;
  };

  G.things.pedestal = function (s) {
    const e = G.makeProp('pillarStub', s.cx * TS + 8, s.cy * TS + 14);
    e.type = 'pedestal';
    e.ibox = [-11, -10, 22, 22];
    e.promptY = 34;
    Object.defineProperty(e, 'prompt', { get() { return G.hasGlyph(s.glyph) ? null : 'Read the glyph'; } });
    e.interact = function () {
      if (!G.hasGlyph(s.glyph)) G.script.run(G.story.scripts['learn_' + s.glyph]);
    };
    e.glow = function (ctx) {
      if (G.hasGlyph(s.glyph)) return;
      const icon = G.spr.ui.glyph[s.glyph];
      ctx.drawImage(icon, Math.round(this.x - icon.width / 2), Math.round(this.y - 30 + Math.sin(G.frame * 0.06) * 2.5));
      if (G.frame % 10 === 0) G.fx.sparkle(this.x, this.y - 24, 1, ['wh0', 'bl5', 'bl3']);
    };
    e.light = function (L, cx, cy) {
      if (!G.hasGlyph(s.glyph)) L.add(this.x - cx, this.y - cy - 22, 56, s.glyph === 'rime' ? 'frost' : s.glyph === 'gale' ? 'teal' : 'gold', 0.9);
    };
    return e;
  };
})();

(function () {
  'use strict';
  const G = globalThis.G;
  const U = G.U;
  const sfx = (id, o) => G.audio && G.audio.sfx && G.audio.sfx(id, o);

  // A ring of sound rolling across the floor. Roll or ride the wind through it.
  function shockwave(x, y, speed, max, cols) {
    return G.world.add({
      type: 'wave', x, y, r: 12, cull: 9999, layer: 'flat',
      update() {
        if (G.script.busy) return;
        this.r += speed * G.DT;
        const p = G.player;
        const d = U.dist(p.x, p.y - 4, this.x, this.y);
        if (Math.abs(d - this.r) < 6) p.hurt(1, this.x, this.y);
        if (this.r > max) this.dead = true;
      },
      draw() {},
      glow(ctx) {
        const fade = this.r > max - 30;
        ctx.fillStyle = G.hex(fade ? cols[2] : cols[0]);
        G.fx.circle(ctx, this.x, this.y, this.r, 1, 2);
        ctx.fillStyle = G.hex(cols[1]);
        G.fx.circle(ctx, this.x, this.y, this.r - 3, 1, 1);
      },
      light(L, cx, cy) {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * U.TAU + this.r * 0.02;
          L.add(this.x + Math.cos(a) * this.r - cx, this.y + Math.sin(a) * this.r - cy, 24, 'gold', 0.5);
        }
      },
    });
  }
  G.shockwave = shockwave;

  // ---------------------------------------------------------------- the Tollmaw
  G.BOSS.tollmaw = function (x, y, s) {
    const e = G.bossBase('tollmaw', x, y, { hp: 44, sub: 'the bell that swallowed its ringer', wakeRow: s.wakeRow || 14, gloam: true });
    Object.assign(e, {
      box: [-13, -9, 26, 11], hurtbox: [-19, -40, 38, 42], barCol: 'au2', barHi: 'au4',
      vx: 0, vy: 0, exposed: 0, iced: 0, round: 0, walk: 0, tolls: 0, lift: 0, raged: false, side: 1, tell: false, grace: 0,
      update() {
        const dt = G.DT;
        if (this.flash > 0) this.flash -= dt;
        if (this.dying) return this.updateDeath();
        if (!this.awake) {
          this.tryWake();
          return;
        }
        if (G.script.busy || this.state === 'sleep') return;
        const p = G.player;
        const rage = this.hp < this.maxHp * 0.5;
        const dx = p.x - this.x;
        const dy = p.y - this.y;
        const d = Math.hypot(dx, dy) || 1;
        this.t -= dt;
        if (this.iced > 0) this.iced -= dt;
        if (rage && !this.raged) {
          this.raged = true;
          sfx('boss_roar', { pitch: 1.2 });
          for (const sx of [-120, 120]) G.fx.gloam(G.spawnEnemy('mistling', this.x + sx * 0.8, this.y + 20, { group: 'minion' }).x, this.y + 14, 10);
        }
        this.tell = false;
        if (this.grace > 0) this.grace -= dt;
        if (this.state === 'stunned') {
          this.exposed -= dt;
          this.lift = Math.min(1, this.lift + dt * 6);
          if (this.exposed <= 0) {
            this.state = 'idle';
            this.t = 0.5;
            this.grace = 0.8;
          }
        } else {
          this.lift = Math.max(0, this.lift - dt * 5);
          if (this.state === 'idle' && this.t <= 0) {
            const step = this.round % 3;
            this.round++;
            if (step === 0 || step === 1) {
              this.state = 'scuttle';
              this.t = rage ? 0.9 : 1.4;
              this.side = Math.random() < 0.5 ? -1 : 1;
              this.next = step === 0 ? 'charge' : 'toll';
            } else {
              this.state = 'scuttle';
              this.t = 0.7;
              this.next = 'charge';
            }
          } else if (this.state === 'scuttle') {
            const sp = rage ? 58 : 44;
            const pull = d > 90 ? 0.7 : d < 50 ? -0.6 : 0;
            G.world.move(this, ((-dy / d) * this.side + (dx / d) * pull) * sp * dt, ((dx / d) * this.side + (dy / d) * pull) * sp * dt, 'ground');
            this.walk += dt;
            if (this.t <= 0) {
              this.state = this.next === 'toll' ? 'tollup' : 'tell';
              this.t = this.next === 'toll' ? 0.5 : 0.62;
              this.tolls = rage ? 3 : 2;
              this.vx = (dx / d) * 205;
              this.vy = (dy / d) * 205;
              if (this.next === 'charge') sfx('boss_roar', { pitch: 1.5, vol: 0.5 });
            }
          } else if (this.state === 'tell') {
            this.tell = true;
            if (this.t <= 0) {
              this.state = 'charge';
              this.t = 1.1;
            }
          } else if (this.state === 'charge') {
            this.walk += dt * 3;
            const hit = G.world.move(this, this.vx * dt, this.vy * dt, 'ground');
            if (G.frame % 3 === 0) G.fx.dust(this.x, this.y, 2);
            if (U.overlap(this.x - 15, this.y - 24, 30, 26, p.x - 4, p.y - 10, 8, 10)) p.hurt(2, this.x, this.y - 8);
            if (hit) {
              this.state = 'stunned';
              this.exposed = 2.1;
              sfx('bell', { vol: 0.9 });
              sfx('clang');
              G.world.shake = 5;
              G.fx.dust(this.x, this.y, 14);
              G.fx.ring(this.x, this.y - 20, { r0: 8, r1: 46, life: 0.4, cols: ['au4', 'au3', 'au1'], layer: 'glow', thick: 2 });
              if (!G.flag('hint:tollstun')) {
                G.setFlag('hint:tollstun');
                G.toast('It has rung itself senseless! Strike the soft body under the bell.');
              }
            } else if (this.t <= 0) {
              this.state = 'idle';
              this.t = 0.6;
            }
          } else if (this.state === 'tollup') {
            this.lift = Math.min(1, this.lift + dt * 9);
            this.tell = true;
            if (this.t <= 0) {
              this.state = 'toll';
              this.t = 0.55;
              this.lift = 0;
              sfx('bell');
              G.world.shake = 3;
              shockwave(this.x, this.y - 2, rage ? 112 : 96, 190, ['wh0', 'au4', 'au2']);
              this.tolls--;
            }
          } else if (this.state === 'toll' && this.t <= 0) {
            if (this.tolls > 0) {
              this.state = 'tollup';
              this.t = 0.36;
            } else {
              this.state = 'idle';
              this.t = 0.8;
            }
          }
        }
        // Coming round, it needs a moment to gather itself: whoever was under the bell gets that long to step clear.
        if (this.state !== 'charge' && this.exposed <= 0 && this.grace <= 0 && U.overlap(this.x - 13, this.y - 16, 26, 18, p.x - 4, p.y - 10, 8, 10)) p.hurt(1, this.x, this.y - 8);
      },
      onHit(h) {
        if (!this.awake || this.dying) return false;
        const k = h.kind;
        if (k === 'rime') {
          if (this.exposed <= 0 && this.state !== 'charge') {
            // The same trick holds a little less each time, until it has had a while to forget it.
            const hold = G.wearOff(this, 2.5);
            this.state = 'stunned';
            this.exposed = hold;
            this.iced = hold;
            sfx('freeze');
            G.fx.frost(this.x, this.y - 6, 20);
            if (!G.flag('hint:tollice')) {
              G.setFlag('hint:tollice');
              G.toast('Its legs are frozen to the floor! Now, under the bell!');
            }
          }
          return true;
        }
        if (this.exposed <= 0) {
          if (k === 'sword' || k === 'kindle') {
            sfx('clang');
            G.fx.sparks((this.x + h.x) / 2, this.y - 22, 6, ['wh0', 'au4', 'au2']);
            if (!G.flag('hint:tollbell')) {
              G.setFlag('hint:tollbell');
              G.toast('The bell turns every blow. Let it ram something solid \u2014 or freeze its legs.');
            }
          }
          h.blocked = true;
          return true;
        }
        this.hitSpark(h);
        G.fx.gloam(this.x, this.y - 12, 6);
        this.damage(k === 'kindle' ? 3 : h.dmg || 1);
        return true;
      },
      draw(ctx) {
        const set = G.spr.boss.tollmaw;
        const f = Math.floor(this.walk * 7) % 2;
        let s = this.exposed > 0 || this.lift > 0.5 || this.dying ? set.exposed[f] : set.walk[f];
        if (this.flash > 0) s = G.silhouette(s, 'wh0');
        const jit = this.tell || this.dying ? Math.round(Math.sin(G.frame * 1.4) * 1.5) : 0;
        ctx.fillStyle = G.rgba('ink0', 0.35);
        ctx.fillRect(Math.round(this.x - 25), Math.round(this.y - 3), 50, 7);
        ctx.drawImage(s, Math.round(this.x - 30) + jit, Math.round(this.y - 54));
        if (this.iced > 0 && (this.iced > 0.6 || G.frame % 6 < 3)) {
          const ice = G.spr.fx.iceBig;
          ctx.drawImage(ice, 0, 30, ice.width, 20, Math.round(this.x - ice.width / 2), Math.round(this.y - 14), ice.width, 20);
        }
      },
      glow(ctx) {
        if (this.dying) return;
        ctx.fillStyle = G.hex(this.tell ? 're4' : 'wa5');
        const yy = Math.round(this.y - (this.exposed > 0 ? 16 : 11));
        ctx.fillRect(Math.round(this.x - 8), yy, 3, 2);
        ctx.fillRect(Math.round(this.x + 5), yy, 3, 2);
      },
      light(L, cx, cy) {
        L.add(this.x - cx, this.y - cy - 20, 60, this.exposed > 0 ? 'gloam' : 'gold', 0.45);
      },
    });
    return e;
  };
})();

(function () {
  'use strict';
  const G = globalThis.G;
  const U = G.U;
  const TS = 16;
  const sfx = (id, o) => G.audio && G.audio.sfx && G.audio.sfx(id, o);
  const OPEN = { recover: 1, spent: 1, stagger: 1, frozen: 1, kneel: 1 };

  // ---------------------------------------------------------------- armoured duellists: Tarn and the King
  // They block everything while their guard is up. Bait a strike, or make an opening with a glyph.
  function duelist(kind, x, y, cfg) {
    const e = G.bossBase(kind, x, y, { hp: cfg.hp, sub: cfg.sub, wakeRow: cfg.wakeRow, gloam: true, music: cfg.music });
    Object.assign(e, {
      box: [-8, -8, 16, 10], hurtbox: [-12, -44, 24, 46], barCol: cfg.bar[0], barHi: cfg.bar[1],
      ang: Math.PI / 2, z: 0, combo: 0, count: 0, alpha: 1, tell: false, summoned: 0, leap: null, finaleDone: false, hushN: 0,
      update() {
        const dt = G.DT;
        if (this.flash > 0) this.flash -= dt;
        if (this.dying) return this.updateDeath();
        if (!this.awake) {
          if (this.fallen) this.tryRise();
          else this.tryWake();
          return;
        }
        if (G.script.busy || this.state === 'sleep' || this.state === 'kneel') return;
        const p = G.player;
        const rage = this.hp < this.maxHp * 0.5;
        const quick = rage ? 0.8 : 1;
        const dx = p.x - this.x;
        const dy = p.y - 4 - this.y;
        const d = Math.hypot(dx, dy) || 1;
        this.t -= dt;
        this.tell = false;
        const st = this.state;
        if (st === 'idle') {
          this.ang = Math.atan2(dy, dx);
          if (d > 34) G.world.move(this, (dx / d) * cfg.speed * (rage ? 1.25 : 1) * dt, (dy / d) * cfg.speed * (rage ? 1.25 : 1) * dt, 'ground');
          if (this.t <= 0) {
            this.count++;
            const due = cfg.summon && this.hp < this.maxHp * (0.68 - this.summoned * 0.34) && this.summoned < 2;
            if (due) {
              this.summoned++;
              sfx('boss_roar', { pitch: 1.3, vol: 0.6 });
              // Called up in haste, these are thinner than the ones that stand in the halls: one full combo fells them.
              for (const sx of [-70, 70]) G.fx.gloam(G.spawnEnemy(cfg.summon, this.x + sx, this.y + 30, { group: 'minion', hp: 4 }).x, this.y + 20, 12);
              this.t = 1;
            } else if (this.count % 3 === 0 && cfg.special) {
              const sp = cfg.special[(this.count / 3) % cfg.special.length | 0];
              if (sp === 'leap' && !rage) this.begin('lungeTell', 0.55 * quick);
              else if (sp === 'leap') {
                this.begin('leap', 0.95);
                this.leap = { x0: this.x, y0: this.y, x1: p.x, y1: p.y };
                sfx('roll', { pitch: 0.6 });
              } else if (sp === 'hush') {
                this.begin('hushTell', 0.8 * quick);
                this.hushN = rage ? 3 : 2;
                sfx('boss_roar', { pitch: 0.7, vol: 0.6 });
              } else if (sp === 'blink') {
                this.begin('blinkOut', 0.3);
                sfx('enemy_die', { pitch: 0.6, vol: 0.6 });
              }
            } else if (d < 54) {
              this.combo = cfg.combo + (rage ? 1 : 0);
              this.begin('slashTell', 0.45 * quick);
            } else this.begin('lungeTell', 0.55 * quick);
          }
        } else if (st === 'slashTell') {
          this.tell = true;
          if (this.t <= 0) {
            this.begin('slash', 0.16);
            sfx('swing3', { pitch: 0.75 });
            G.world.move(this, Math.cos(this.ang) * 12, Math.sin(this.ang) * 12, 'ground');
            const a = Math.atan2(p.y - 4 - this.y, p.x - this.x);
            let diff = Math.abs(a - this.ang);
            if (diff > Math.PI) diff = U.TAU - diff;
            if (U.dist(p.x, p.y - 4, this.x, this.y) < 42 && diff < 1.35) p.hurt(2, this.x, this.y - 8);
          }
        } else if (st === 'slash') {
          if (this.t <= 0) {
            this.combo--;
            if (this.combo > 0) {
              this.ang = Math.atan2(dy, dx);
              this.begin('slashTell', 0.26 * quick);
            } else this.begin('recover', 0.62);
          }
        } else if (st === 'lungeTell') {
          this.tell = true;
          if (this.t > 0.2) this.ang = Math.atan2(dy, dx);
          if (this.t <= 0) {
            this.begin('lunge', 0.32);
            sfx('swing3', { pitch: 0.6 });
          }
        } else if (st === 'lunge') {
          const hit = G.world.move(this, Math.cos(this.ang) * 245 * dt, Math.sin(this.ang) * 245 * dt, 'ground');
          G.fx.spawn({ x: this.x, y: this.y - 20, life: 0.22, cols: [cfg.glow, 'vi1'], layer: 'glow', size: 3 });
          if (U.overlap(this.x - 11, this.y - 26, 22, 28, p.x - 4, p.y - 10, 8, 10)) p.hurt(2, this.x, this.y - 8);
          if (this.t <= 0 || hit) this.begin('spent', 1.1);
        } else if (st === 'leap') {
          const k = 1 - this.t / 0.95;
          const L = this.leap;
          if (k < 0.5) {
            L.x1 += (p.x - L.x1) * 0.08;
            L.y1 += (p.y - L.y1) * 0.08;
          }
          this.x = U.lerp(L.x0, L.x1, U.smooth(U.clamp(k, 0, 1)));
          this.y = U.lerp(L.y0, L.y1, U.smooth(U.clamp(k, 0, 1)));
          this.z = Math.sin(U.clamp(k, 0, 1) * Math.PI) * 46;
          if (this.t <= 0) {
            this.z = 0;
            if (G.world.blocked(this.x - 8, this.y - 8, 16, 10, this, 'ground')) {
              this.x = L.x0;
              this.y = L.y0;
            }
            sfx('explode');
            G.world.shake = 6;
            G.fx.dust(this.x, this.y, 18);
            G.shockwave(this.x, this.y - 2, 105, 150, ['wh0', cfg.glow, 'vi2']);
            if (U.dist(p.x, p.y, this.x, this.y) < 20) p.hurt(2, this.x, this.y);
            this.begin('spent', 0.95);
          }
        } else if (st === 'hushTell') {
          this.tell = true;
          if (this.t <= 0) this.begin('hush', 0.01);
        } else if (st === 'hush') {
          if (this.t <= 0) {
            const off = this.hushN * 0.26;
            sfx('enemy_shoot', { pitch: 0.5 });
            for (let i = 0; i < 12; i++) {
              const a = (i / 12) * U.TAU + off;
              G.shoot({ x: this.x, y: this.y - 10, vx: Math.cos(a) * 64, vy: Math.sin(a) * 64, kind: 'orb', from: 'enemy', dmg: 1, life: 3, r: 3, z: 10, frames: G.spr.fx.gloamOrb, lightC: 'gloam', lightR: 26 });
            }
            this.hushN--;
            if (this.hushN > 0) this.t = 0.42;
            else this.begin('recover', 0.85);
          }
        } else if (st === 'blinkOut') {
          this.alpha = Math.max(0, this.t / 0.3);
          if (this.t <= 0) {
            const v = U.dirVec[p.dir];
            for (const m of [-1, 1]) {
              const tx = p.x + v[0] * 38 * m;
              const ty = p.y + v[1] * 38 * m;
              if (!G.world.blocked(tx - 8, ty - 8, 16, 10, this, 'ground')) {
                G.fx.gloam(this.x, this.y - 20, 16);
                this.x = tx;
                this.y = ty;
                break;
              }
            }
            G.fx.gloam(this.x, this.y - 20, 16);
            this.ang = Math.atan2(p.y - 4 - this.y, p.x - this.x);
            this.combo = 1;
            this.begin('blinkIn', 0.22);
          }
        } else if (st === 'blinkIn') {
          this.alpha = 1 - Math.max(0, this.t / 0.22);
          if (this.t <= 0) {
            this.alpha = 1;
            this.begin('slashTell', 0.34);
          }
        } else if (OPEN[st] && this.t <= 0) this.begin('idle', rage ? 0.35 : 0.7);
        // A swordsman's armour does not burn to the touch: only his blade hurts. But he is not air either: he
        // shoulders the hero aside, a little slower than the hero walks. So he can be pushed past, though never
        // in time to dodge a cut; for that it takes a roll or the wind. And he can never pin anyone in a corner.
        if (st !== 'leap' && st !== 'blinkOut' && st !== 'blinkIn' && st !== 'lunge' && p.state !== 'roll' && p.state !== 'dash' && !p.deadState) {
          const ox = p.x - this.x;
          const oy = p.y - 3 - (this.y - 3);
          const od = Math.hypot(ox, oy);
          if (od < 12) {
            const v = U.dirVec[p.dir];
            const nx = od > 0.5 ? ox / od : -v[0];
            const ny = od > 0.5 ? oy / od : -v[1];
            const push = Math.min(12 - od, 1);
            G.world.move(p, nx * push, ny * push, 'ground');
          }
        }
      },
      begin(state, t) {
        this.state = state;
        this.t = t;
      },
      // The duel is already won: the hero fell to the Gloam and has come back for it.
      tryRise() {
        const p = G.player;
        if (G.script.busy || p.y >= this.wakeRow * TS) return;
        this.awake = true;
        const self = this;
        const lamp = G.world.find((o) => o.type === 'everlamp');
        G.script.run(function* (S) {
          G.world.each('gate', (g) => g.raise && g.raise());
          S.music(null, { fade: 0.6 });
          // Lys is where she was: out of the lantern, at her father's side
          const wick = G.world.find((o) => o.type === 'wick');
          if (wick) {
            wick.free = { x: self.x - 14, y: self.y + 12 };
            wick.speak = 99;
          }
          yield 0.7;
          yield S.say('Lys', 'Again, Wren. I am still here. So is the word.');
          yield S.shake(5);
          sfx('boss_roar', { pitch: 0.5 });
          G.spawnGloam(lamp.x, lamp.y + 30);
          yield 0.9;
          if (wick) wick.speak = 0;
          S.music('king');
          G.toast('Stand beside the Gloam and cast Dawn with ' + G.input.label('magic') + '. Slain gloamlings drop Lumen.');
        });
      },
      onHit(h) {
        if (!this.awake || this.dying || this.state === 'kneel' || this.alpha < 0.6 || this.z > 8) return false;
        const k = h.kind;
        const open = !!OPEN[this.state];
        if (k === 'rime') {
          if (!open && this.state !== 'lunge') {
            this.begin('frozen', G.wearOff(this, 1.5));
            sfx('freeze');
            G.fx.frost(this.x, this.y - 16, 18);
          }
          return true;
        }
        if (k === 'gale' && !open) {
          this.begin('stagger', G.wearOff(this, 0.95));
          sfx('hit_heavy');
          G.fx.sparks(this.x, this.y - 20, 10, ['wh0', 'wa5', 'wa4']);
          this.damage(1);
          return true;
        }
        if (!open) {
          if (k === 'sword' || k === 'kindle') {
            sfx('clang');
            G.fx.sparks((this.x + h.x) / 2, (this.y - 18 + h.y) / 2, 6, ['wh0', 'st5', 'st3']);
            if (!G.flag('hint:duel')) {
              G.setFlag('hint:duel');
              G.toast('Its guard is flawless. Strike after it strikes \u2014 or open it with Rime or Gale.');
            }
          }
          h.blocked = true;
          return true;
        }
        this.hitSpark(h);
        this.damage(k === 'kindle' ? 3 : h.dmg || 1);
        return true;
      },
      onDead: cfg.onDead,
      blade() {
        const st = this.state;
        let a = this.ang + 1.0;
        let len = 26;
        if (st === 'slashTell' || st === 'hushTell') a = this.ang - 2.3;
        else if (st === 'slash') a = this.ang - 1.4 + (1 - this.t / 0.16) * 2.8;
        else if (st === 'lungeTell' || st === 'lunge') a = this.ang;
        else if (OPEN[st]) {
          a = Math.PI / 2 + 0.5;
          len = 22;
        } else if (st === 'leap') a = -Math.PI / 2;
        return { a, len, hx: this.x + Math.cos(this.ang) * 9, hy: this.y - 20 - this.z + Math.sin(this.ang) * 4 };
      },
      draw(ctx) {
        let s = G.spr.boss[cfg.spr];
        const st = this.state;
        if (st === 'lungeTell') {
          for (let i = 3; i < 22; i++) {
            if ((i + (G.frame >> 2)) % 2) continue;
            ctx.fillStyle = G.hex(this.t < 0.2 ? 're3' : 'au2');
            ctx.fillRect(Math.round(this.x + Math.cos(this.ang) * i * 7) - 1, Math.round(this.y + Math.sin(this.ang) * i * 7), 3, 2);
          }
        }
        if (st === 'leap' && this.leap) {
          ctx.fillStyle = G.rgba('ink0', 0.4);
          ctx.fillRect(Math.round(this.leap.x1 - 12), Math.round(this.leap.y1 - 3), 24, 6);
          ctx.fillStyle = G.hex('re3');
          if (G.frame % 6 < 3) G.fx.circle(ctx, this.leap.x1, this.leap.y1, 16, 0.5, 1);
        }
        ctx.fillStyle = G.rgba('ink0', 0.35);
        ctx.fillRect(Math.round(this.x - 13), Math.round(this.y - 2), 26, 5);
        if (this.flash > 0) s = G.silhouette(s, 'wh0');
        else if (this.tell && G.frame % 8 < 4) s = G.silhouette(s, cfg.glow);
        const jit = this.tell || this.dying ? Math.round(Math.sin(G.frame * 1.4)) : 0;
        const kneel = st === 'kneel' || st === 'spent' || st === 'stagger' ? 3 : 0;
        ctx.globalAlpha = this.alpha;
        ctx.drawImage(s, Math.round(this.x - 22) + jit, Math.round(this.y - 52 - this.z) + kneel);
        if (st === 'frozen' && (this.t > 0.5 || G.frame % 6 < 3)) {
          ctx.globalAlpha = 0.9;
          ctx.drawImage(G.spr.fx.iceBig, Math.round(this.x - 29), Math.round(this.y - 48));
        }
        ctx.globalAlpha = 1;
      },
      glow(ctx) {
        if (this.dying || this.alpha < 0.5 || this.state === 'kneel') return;
        const b = this.blade();
        for (let i = 0; i <= b.len; i++) {
          const px = Math.round(b.hx + Math.cos(b.a) * i);
          const py = Math.round(b.hy + Math.sin(b.a) * i);
          ctx.fillStyle = G.hex(i < 3 ? 'au2' : i > b.len - 3 ? 'wh0' : 'st5');
          ctx.fillRect(px, py, 2, 2);
          if (i > 3 && i % 3 === 0) {
            ctx.fillStyle = G.hex(cfg.glow);
            ctx.fillRect(px + 1, py - 1, 1, 1);
          }
        }
        if (this.state === 'slash') {
          const k = 1 - this.t / 0.16;
          for (let a = -1.4; a < -1.4 + k * 2.8; a += 0.05) {
            ctx.fillStyle = G.hex(a > -1.4 + k * 2.8 - 0.5 ? 'wh0' : cfg.glow);
            ctx.fillRect(Math.round(this.x + Math.cos(this.ang + a) * 38), Math.round(this.y - 14 + Math.sin(this.ang + a) * 34), 2, 2);
            ctx.fillRect(Math.round(this.x + Math.cos(this.ang + a) * 34), Math.round(this.y - 14 + Math.sin(this.ang + a) * 30), 1, 1);
          }
        }
        ctx.fillStyle = G.hex(cfg.eye);
        ctx.fillRect(Math.round(this.x - 5), Math.round(this.y - 40 - this.z), 3, 2);
        ctx.fillRect(Math.round(this.x + 3), Math.round(this.y - 40 - this.z), 3, 2);
      },
      light(L, cx, cy) {
        L.add(this.x - cx, this.y - cy - 22 - this.z, 64, cfg.light, 0.6);
      },
    });
    // The King does not die of his wounds. Whatever deals the last of them (a cut, a flame, the wind that breaks
    // his guard), he falls to one knee and the story takes over. Every source of damage passes through here.
    if (cfg.finale) {
      const wound = e.damage;
      e.damage = function (n) {
        if (this.finaleDone || this.dying) return;
        if (this.hp - n > 0) return wound.call(this, n);
        this.finaleDone = true;
        this.hp = 1;
        this.flash = 0.2;
        this.begin('kneel', 999);
        sfx('boss_die');
        G.game.hitstop = 12;
        G.world.each('enemy', (o) => o !== this && o.die && o.die(true));
        G.world.each('shot', (o) => (o.dead = true));
        G.script.run(G.story.scripts[cfg.finale]);
      };
    }
    return e;
  }

  G.BOSS.tarn = (x, y, s) =>
    duelist('tarn', x, y, { hp: 50, sub: 'he held the gate nine hundred years', wakeRow: s.wakeRow, spr: 'tarn', speed: 40, combo: 1, special: ['leap'], bar: ['re2', 're4'], glow: 're4', eye: 're5', light: 'ember' });

  G.BOSS.king = (x, y, s) => {
    const e = duelist('king', x, y, { hp: 64, sub: 'Auren the Unsleeping', wakeRow: s.wakeRow, spr: 'king', speed: 48, combo: 2, special: ['hush', 'blink'], summon: 'hollow', bar: ['vi3', 'vi5'], glow: 'vi4', eye: 'vi5', light: 'gloam', music: 'king', finale: 'kingFalls' });
    if (G.flag('kingFell')) Object.assign(e, { fallen: true, state: 'kneel', hp: 1, finaleDone: true });
    return e;
  };

  // ---------------------------------------------------------------- the Gloam: only Dawn can touch it
  G.spawnGloam = function (x, y) {
    const e = G.bossBase('king', x, y, { hp: 3, sub: 'a thousand years of held breath', gloam: true });
    Object.assign(e, {
      title: 'The Gloam', awake: true, hideBar: false, state: 'idle', t: 2.2, barCol: 'vi2', barHi: 'vi4', hurtbox: [-46, -62, 92, 70], box: [-30, -12, 60, 16], solid: true,
      round: 0, rise: 0, rain: [], grace: 1.2,
      update() {
        const dt = G.DT;
        if (this.flash > 0) this.flash -= dt;
        this.rise = Math.min(1, this.rise + dt * 0.8);
        if (G.script.busy || this.state === 'done') return;
        const p = G.player;
        const st = G.state;
        // Lys feeds the lantern: the fourth word is never far away.
        st.lumen = Math.min(st.lumenMax, st.lumen + dt * 0.75);
        this.t -= dt;
        for (const r of this.rain) {
          r.t -= dt;
          if (r.t <= 0 && !r.done) {
            r.done = true;
            G.fx.anim(G.spr.fx.poofGloam, r.x, r.y - 4, { layer: 'glow' });
            G.fx.gloam(r.x, r.y - 4, 8);
            sfx('explode', { vol: 0.4, pitch: 1.4 });
            if (U.dist(p.x, p.y - 3, r.x, r.y) < 13) p.hurt(1, r.x, r.y);
          }
        }
        this.rain = this.rain.filter((r) => !r.done);
        if (this.t <= 0) {
          const step = this.round % 3;
          this.round++;
          const fury = 4 - this.hp;
          if (step === 0) {
            for (let i = 0; i < 2 + fury; i++) G.bossVine(this, p.x + U.rrange(-30, 30) * (i ? 1 : 0), p.y + U.rrange(-24, 24) * (i ? 1 : 0), i * 0.25, 'gloam');
            this.t = 2.4;
          } else if (step === 1) {
            for (let i = 0; i < 5 + fury * 2; i++) this.rain.push({ x: p.x + U.rrange(-70, 70), y: p.y + U.rrange(-50, 50), t: 0.9 + i * 0.12 });
            this.t = 2.6;
          } else {
            const alive = G.world.ents.filter((o) => o.type === 'enemy' && o.kind === 'gloamling').length;
            for (let i = alive; i < 3; i++) {
              // these are what the hint promises: slain, they give back Lumen
              const m = G.spawnEnemy('gloamling', this.x + U.rrange(-90, 90), this.y + U.rrange(40, 80), { group: 'minion', drop: { mote: 0.85, heart: 0.15 } });
              G.fx.gloam(m.x, m.y - 6, 10);
            }
            this.t = 2.2;
          }
        }
        if (this.grace > 0) this.grace -= dt;
        else if (U.overlap(this.x - 34, this.y - 20, 68, 26, p.x - 4, p.y - 10, 8, 10)) p.hurt(1, this.x, this.y - 10);
      },
      onHit(h) {
        if (this.state === 'done') return false;
        if (h.kind !== 'dawn') {
          if (h.kind === 'sword' && G.frame % 3 === 0) {
            G.fx.gloam((this.x + h.x) / 2, this.y - 24, 4);
            if (!G.flag('hint:gloam')) {
              G.setFlag('hint:gloam');
              G.toast('Blade and flame pass through it like smoke. Only the fourth word will do. Cast Dawn beside it.');
            }
          }
          return false;
        }
        this.hp--;
        this.flash = 0.4;
        sfx('boss_hit', { pitch: 0.6 });
        G.world.shake = 6;
        G.game.hitstop = 10;
        G.fx.burst(this.x, this.y - 30, 50, { smin: 30, smax: 140, life: 0.9, cols: ['wh0', 'au4', 'vi4', 'vi2'], drag: 0.94, layer: 'glow' });
        G.world.each('enemy', (o) => o !== this && o.die && o.die(true));
        this.t = 1.6;
        if (this.hp <= 0) {
          this.state = 'done';
          G.game.boss = null;
          G.script.run(G.story.scripts.gloamFalls);
        }
        return true;
      },
      draw(ctx) {
        const f = G.spr.boss.gloam[Math.floor(G.frame / 12) % 4];
        const s = this.flash > 0 ? G.silhouette(f, 'wh0') : f;
        const y = Math.round(this.y - 70 + (1 - U.easeOut(this.rise)) * 60);
        ctx.globalAlpha = this.state === 'done' ? 0.5 : 1;
        ctx.drawImage(s, Math.round(this.x - 48), y);
        ctx.globalAlpha = 1;
        for (const r of this.rain) {
          ctx.fillStyle = G.hex(r.t < 0.3 ? 'vi5' : 'vi3');
          if (G.frame % 4 < 2 || r.t < 0.3) G.fx.circle(ctx, r.x, r.y, 11, 0.6, 1);
        }
      },
      glow(ctx) {
        const f = G.spr.boss.gloam[Math.floor(G.frame / 12) % 4];
        ctx.globalAlpha = 0.5;
        ctx.drawImage(f, Math.round(this.x - 48), Math.round(this.y - 70 + (1 - U.easeOut(this.rise)) * 60));
        ctx.globalAlpha = 1;
      },
      light(L, cx, cy) {
        L.add(this.x - cx, this.y - cy - 30, 110, 'gloam', 0.7);
      },
    });
    G.game.boss = e;
    G.world.add(e);
    // Whoever is standing where it rises is carried clear of it, never caught inside.
    const p = G.player;
    if (p && U.overlap(x - 38, y - 22, 76, 34, p.x - 5, p.y - 11, 10, 12)) {
      let ny = y + 14;
      while (ny < y + 90 && G.world.blocked(p.x - 5, ny - 7, 10, 8, p, 'walk')) ny += 2;
      p.y = p.safeY = ny;
      p.safeX = p.x;
      G.fx.gloam(p.x, p.y - 8, 10);
    }
    return e;
  };

  G.things.everlamp = function (s) {
    const x = s.cx * TS + 8 + (s.dx || 0);
    const y = s.cy * TS + 14;
    const e = {
      type: 'everlamp', x, y, staticBox: [-20, -11, 40, 13], cull: 9999, state: G.flag('dawn') ? 'dark' : 'gloam',
      draw(ctx) {
        const spr = G.spr.boss.everlamp[this.state];
        ctx.drawImage(spr, Math.round(this.x - spr.width / 2), Math.round(this.y - spr.height + 4));
      },
      glow(ctx) {
        if (this.state === 'dark') return;
        const spr = G.spr.boss.everlamp[this.state];
        ctx.drawImage(spr, 0, 0, spr.width, 52, Math.round(this.x - spr.width / 2), Math.round(this.y - spr.height + 4), spr.width, 52);
        if (G.frame % 5 === 0) G.fx.spawn({ x: this.x + U.rrange(-14, 14), y: this.y - 50 - U.rrange(0, 24), vy: -9, life: 1.2, cols: this.state === 'dawn' ? ['wh0', 'au4', 'au3'] : ['vi5', 'vi4', 'vi2'], layer: 'glow' });
      },
      light(L, cx, cy) {
        if (this.state !== 'dark') L.add(this.x - cx, this.y - cy - 50, 150 * (0.95 + 0.05 * Math.sin(G.frame * 0.1)), this.state === 'dawn' ? 'gold' : 'gloam', 1);
      },
    };
    G.world.shadowAt(x, y, 26, 7);
    return e;
  };
})();
