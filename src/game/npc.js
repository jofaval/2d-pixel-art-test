(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const U = G.U;
  const TS = 16;
  const things = G.things;
  const sfx = (id, o) => G.audio && G.audio.sfx && G.audio.sfx(id, o);

  function shadow(ctx, x, y, w) {
    ctx.fillStyle = G.rgba('ink0', 0.3);
    ctx.fillRect(Math.round(x - w / 2), Math.round(y - 1), w, 3);
    ctx.fillRect(Math.round(x - w / 2 - 1), Math.round(y), w + 2, 1);
  }
  G.drawShadow = shadow;

  things.npc = function (s) {
    const walker = s.id === 'pell' ? G.spr.pell : null;
    const set = walker ? null : G.spr.npc[s.sprite || s.id];
    if (!walker && !set) throw new Error('No sprite for npc ' + s.id);
    const x0 = s.cx * TS + 8;
    const y0 = s.cy * TS + 13;
    const e = {
      type: 'npc', id: s.id, x: x0, y: y0, hx: x0, hy: y0, dir: s.dir || 'down', solid: true, box: [-6, -7, 12, 8],
      prompt: 'Talk', ibox: [-11, -12, 22, 22], promptY: 28, blink: Math.random() * 4, moving: false, animT: 0,
      wanderT: 1 + Math.random() * 2, wander: s.wander || 0, vx: 0, vy: 0, auto: null, ghost: set && set.ghost, bob: 0,
      interact(p) {
        if (walker) this.dir = U.dirFrom(p.x - this.x, p.y - this.y, 'down');
        else this.turned = p.y < this.y - 8;
        this.moving = false;
        this.vx = this.vy = 0;
        G.script.run(G.story.talk(this));
      },
      update() {
        this.blink -= G.DT;
        if (this.blink < -0.13) this.blink = 2 + Math.random() * 4;
        if (this.auto) {
          const dx = this.auto.x - this.x;
          const dy = this.auto.y - this.y;
          const d = Math.hypot(dx, dy);
          const st = (this.auto.speed || 40) * G.DT;
          if (d <= st) {
            this.x = this.auto.x;
            this.y = this.auto.y;
            this.auto = null;
            this.moving = false;
          } else {
            this.x += (dx / d) * st;
            this.y += (dy / d) * st;
            this.dir = U.dirFrom(dx, dy, this.dir);
            this.moving = true;
            this.animT += G.DT;
          }
          return;
        }
        if (!this.wander || G.script.busy) {
          this.moving = false;
          return;
        }
        this.wanderT -= G.DT;
        if (this.wanderT <= 0) {
          if (this.moving) {
            this.moving = false;
            this.wanderT = 0.8 + Math.random() * 2.2;
          } else {
            const a = Math.random() * U.TAU;
            const back = U.dist(this.x, this.y, this.hx, this.hy) > this.wander * TS;
            this.vx = back ? Math.sign(this.hx - this.x) * 30 : Math.cos(a) * 30;
            this.vy = back ? Math.sign(this.hy - this.y) * 30 : Math.sin(a) * 30;
            this.dir = U.dirFrom(this.vx, this.vy, this.dir);
            this.moving = true;
            this.wanderT = 0.5 + Math.random() * 1.1;
          }
        }
        if (this.moving) {
          this.animT += G.DT;
          const p = G.player;
          const near = p && Math.abs(p.x - this.x) < 14 && Math.abs(p.y - this.y) < 14;
          if (near || G.world.move(this, this.vx * G.DT, this.vy * G.DT, 'ground')) {
            this.moving = false;
            this.wanderT = 0.6;
          }
        }
      },
      draw(ctx) {
        const x = Math.round(this.x);
        const y = Math.round(this.y);
        if (!this.ghost) shadow(ctx, x, y, 10);
        let spr;
        let flip = false;
        if (walker) {
          const side = this.dir === 'left' || this.dir === 'right';
          const d = walker[side ? 'right' : this.dir];
          spr = this.moving ? d.walk[Math.floor(this.animT * 8) % 4] : this.blink < 0 && d.blink ? d.blink : d.idle;
          flip = this.dir === 'left';
        } else spr = this.turned && !this.ghost ? set.back : this.blink < 0 ? set.blink : set.idle;
        if (this.ghost) return;
        G.blit(ctx, spr, x - 9, y - G.CHAR.FEET + 1, flip);
      },
      glow(ctx) {
        if (!this.ghost) return;
        ctx.globalAlpha = 0.72 + 0.12 * Math.sin(G.frame * 0.09);
        ctx.drawImage(set.idle, Math.round(this.x - 9), Math.round(this.y - G.CHAR.FEET - 2 + Math.sin(G.frame * 0.05) * 1.5));
        ctx.globalAlpha = 1;
        if (G.frame % 12 === 0) G.fx.spawn({ x: this.x + U.rrange(-6, 6), y: this.y - U.rrange(0, 18), vy: -8, life: 0.8, cols: ['bl5', 'bl4', 'bl2'], layer: 'glow' });
      },
      light(L, cx, cy) {
        if (this.ghost) L.add(this.x - cx, this.y - cy - 10, 44, 'frost', 0.7);
      },
    };
    return e;
  };

  // Soot, the inn's cat. Purely decorative, which is the highest calling of a cat.
  things.cat = function (s) {
    return {
      type: 'cat', x: s.cx * TS + 8, y: s.cy * TS + 13, hx: s.cx * TS + 8, hy: s.cy * TS + 13, box: [-4, -4, 8, 5], state: 'sit', t: 2 + Math.random() * 3,
      vx: 0, vy: 0, flip: false, prompt: 'Pet', ibox: [-10, -10, 20, 18], promptY: 14,
      interact() {
        sfx('ui_ok', { pitch: 1.6, vol: 0.5 });
        G.fx.spawn({ x: this.x, y: this.y - 12, vy: -14, life: 0.9, cols: ['ro1', 'ro1', 'ro2'], size: 2, layer: 'glow' });
        this.state = 'sit';
        this.t = 2.5;
        G.toast(U.pick(['Soot allows it.', 'Soot purrs like a small kettle.', 'Mrrp.', 'Soot pretends not to enjoy this.']));
      },
      update() {
        this.t -= G.DT;
        if (this.state === 'walk') {
          if (G.world.move(this, this.vx * G.DT, this.vy * G.DT, 'ground') || this.t <= 0) {
            this.state = Math.random() < 0.3 ? 'sleep' : 'sit';
            this.t = this.state === 'sleep' ? 6 + Math.random() * 6 : 1.5 + Math.random() * 3;
          }
        } else if (this.t <= 0) {
          const back = U.dist(this.x, this.y, this.hx, this.hy) > 40;
          const a = back ? Math.atan2(this.hy - this.y, this.hx - this.x) : Math.random() * U.TAU;
          this.vx = Math.cos(a) * 26;
          this.vy = Math.sin(a) * 18;
          this.flip = this.vx < 0;
          this.state = 'walk';
          this.t = 0.6 + Math.random() * 1.2;
        }
      },
      draw(ctx) {
        const c = G.spr.cat;
        const spr = this.state === 'walk' ? (Math.floor(G.frame / 7) % 2 ? c.walkA : c.walkB) : this.state === 'sleep' ? c.sleep : c.sit;
        shadow(ctx, this.x, this.y, 8);
        G.blit(ctx, spr, this.x - spr.width / 2, this.y - spr.height + 2, this.flip);
        if (this.state === 'sleep' && G.frame % 90 < 45) G.text(ctx, 'z', this.x + 5, this.y - 15 - ((G.frame % 90) >> 3), { color: 'st4' });
      },
    };
  };

  things.bed = function (s) {
    const e = G.makeProp('bed', s.cx * TS + 8, s.cy * TS + 30);
    e.type = 'bed';
    e.who = s.who;
    e.solid = false;
    e.ibox = [-12, -32, 24, 40];
    e.promptY = 34;
    Object.defineProperty(e, 'occupied', { get() { return s.who === 'maren' && G.flag('wick') && !G.flag('dawn'); } });
    Object.defineProperty(e, 'prompt', { get() { return this.occupied ? 'Sit with Maren' : s.who === 'wren' ? 'Rest' : null; } });
    e.interact = function () {
      if (this.occupied) G.script.run(G.story.talk({ id: 'maren_bed', x: this.x, y: this.y }));
      else if (s.who === 'wren') G.script.run(G.story.sleep());
    };
    const base = e.draw;
    e.draw = function (ctx) {
      base.call(this, ctx);
      if (this.occupied) {
        const m = G.spr.npc.maren.blink;
        ctx.drawImage(m, 0, 0, 18, 13, Math.round(this.x - 9), Math.round(this.y - 28), 18, 13);
        ctx.fillStyle = G.hex('bl3');
        ctx.fillRect(Math.round(this.x - 8), Math.round(this.y - 16), 16, 2);
      }
    };
    return e;
  };
})();
