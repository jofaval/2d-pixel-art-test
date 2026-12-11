(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const U = G.U;
  const TS = 16;
  const sfx = (id, o) => G.audio && G.audio.sfx && G.audio.sfx(id, o);

  G.BESTIARY = {
    gloamling: ['Gloamling', 'A puddle of somebody\'s shadow that has forgotten whose it was.'],
    mistling: ['Mistling', 'Gloam that has wintered on the mere. Cold does not trouble it. Fire does.'],
    cinderling: ['Cinderling', 'Gloam that crept too near a lamp and came away angry. Flame only feeds it.'],
    brute: ['Gloam-heap', 'Many small sorrows that found each other. Break it and they scatter.'],
    moth: ['Duskmoth', 'They loved the lamps of the Aurel. They do not know what to love now.'],
    stormmoth: ['Stormmoth', 'Rides the Windscar gales. Its dust tastes of struck flint.'],
    tome: ['Tomebat', 'A book that waited a thousand years to be read and lost patience.'],
    thornling: ['Thornling', 'The Athenaeum\'s garden, gone to seed and grudge. Burns like kindling.'],
    bogjaw: ['Bogjaw', 'Mostly mouth. Waits beneath the reeds for the sound of boots.'],
    shade: ['Shade', 'An Aurel\'s outline, still walking the halls it knew. It does not see you. It sees the light you carry.'],
    chorister: ['Drowned Chorister', 'It is still singing the crossing-song. It has forgotten how the song ends.'],
    hollow: ['Hollow Sentinel', 'Armour that kept its post after its wearer\'s light was taken. Strike when its guard is spent.'],
    hollowGuard: ['Lamp-Guard', 'The King\'s own. Gilded, hollow, and very sure of its orders.'],
    thornmother: ['The Thornmother', 'The Athenaeum\'s oldest reader. She has been keeping the place quiet.'],
    tollmaw: ['The Tollmaw', 'It found the Cloister bell and liked the sound of its own heartbeat inside.'],
    tarn: ['Keeper Tarn, Hollowed', 'The third Keeper. He held the gate for nine hundred years before his lamp went out.'],
    king: ['The Hollow King', 'Auren the Unsleeping. A father at a window.'],
  };

  const KINDS = {
    gloamling: { ai: 'hopper', spr: 'gloamling', hp: 2, dmg: 1, hop: 30, box: [-5, -6, 10, 7], hurt: [-7, -12, 14, 13], gloam: true, weak: { dawn: 3 }, drop: { glint: 0.4, heart: 0.1, mote: 0.14 } },
    mistling: { ai: 'hopper', spr: 'mistling', hp: 3, dmg: 1, hop: 32, box: [-5, -6, 10, 7], hurt: [-7, -12, 14, 13], gloam: true, immune: { rime: 1 }, weak: { kindle: 2, dawn: 3 }, drop: { glint: 0.4, glint5: 0.05, heart: 0.1, mote: 0.16 }, poof: 'sparkFrost' },
    cinderling: { ai: 'hopper', spr: 'cinderling', hp: 3, dmg: 1, hop: 34, box: [-5, -6, 10, 7], hurt: [-7, -12, 14, 13], gloam: true, immune: { kindle: 1 }, weak: { rime: 1 }, drop: { glint: 0.4, glint5: 0.05, heart: 0.1, mote: 0.16 }, shatter: true, lightC: 'ember' },
    brute: { ai: 'hopper', spr: 'brute', hp: 10, dmg: 2, hop: 26, box: [-10, -9, 20, 10], hurt: [-14, -24, 28, 25], gloam: true, big: true, weak: { dawn: 3 }, drop: { all: ['glint5', 'glint5', 'heart'] }, splits: true },
    moth: { ai: 'flyer', spr: 'moth', hp: 2, dmg: 1, speed: 46, box: [-5, -5, 10, 6], hurt: [-8, -20, 16, 16], fly: true, drop: { glint: 0.35, mote: 0.16, heart: 0.06 } },
    stormmoth: { ai: 'flyer', spr: 'stormmoth', hp: 3, dmg: 1, speed: 62, box: [-5, -5, 10, 6], hurt: [-8, -20, 16, 16], fly: true, drop: { glint: 0.4, glint5: 0.06, mote: 0.16, heart: 0.08 } },
    tome: { ai: 'flyer', spr: 'tome', hp: 3, dmg: 1, speed: 34, box: [-5, -5, 10, 6], hurt: [-8, -20, 16, 16], fly: true, shooter: true, weak: { kindle: 3 }, drop: { glint: 0.45, glint5: 0.06, mote: 0.16 } },
    thornling: { ai: 'turret', spr: 'thornling', hp: 3, dmg: 1, box: [-6, -7, 12, 8], hurt: [-8, -15, 16, 16], solid: true, weak: { kindle: 3 }, drop: { glint: 0.5, heart: 0.12, mote: 0.14 }, poof: 'leaf' },
    bogjaw: { ai: 'lurker', spr: 'bogjaw', hp: 4, dmg: 1, box: [-7, -6, 14, 7], hurt: [-9, -13, 18, 14], drop: { glint: 0.5, glint5: 0.08, heart: 0.12 }, poof: 'splash' },
    shade: { ai: 'caster', spr: 'shade', hp: 5, dmg: 1, box: [-5, -6, 10, 7], hurt: [-7, -22, 14, 23], gloam: true, weak: { dawn: 3 }, orb: 'gloamOrb', drop: { glint5: 0.25, glint: 0.3, mote: 0.2, heart: 0.1 } },
    chorister: { ai: 'caster', spr: 'chorister', hp: 4, dmg: 1, box: [-5, -6, 10, 7], hurt: [-7, -22, 14, 23], gloam: true, weak: { dawn: 3, kindle: 2 }, orb: 'frost', drop: { glint5: 0.2, glint: 0.3, mote: 0.2, heart: 0.1 }, poof: 'sparkFrost' },
    hollow: { ai: 'knight', spr: 'hollow', hp: 6, dmg: 2, speed: 34, box: [-5, -7, 10, 8], hurt: [-7, -22, 14, 23], drop: { glint5: 0.35, glint: 0.3, heart: 0.15 } },
    hollowGuard: { ai: 'knight', spr: 'hollowGuard', hp: 10, dmg: 2, speed: 44, box: [-5, -7, 10, 8], hurt: [-7, -22, 14, 23], drop: { glint5: 0.6, heart: 0.2, mote: 0.2 } },
  };

  const toPlayer = (e) => {
    const p = G.player;
    const dx = p.x - e.x;
    const dy = p.y - 4 - e.y;
    const d = Math.hypot(dx, dy) || 1;
    return [dx / d, dy / d, d];
  };

  const AI = {
    // Gloam-blobs: gather, squash, spring.
    hopper(e, dt) {
      const [nx, ny, d] = toPlayer(e);
      e.t -= dt;
      if (e.state === 'idle') {
        if (e.t <= 0) {
          e.state = 'windup';
          e.t = 0.24;
          const chase = d < 130;
          const a = chase ? Math.atan2(ny, nx) + U.rrange(-0.35, 0.35) : Math.random() * U.TAU;
          const sp = e.def.hop * (chase ? 3.1 : 1.6);
          e.hvx = Math.cos(a) * sp;
          e.hvy = Math.sin(a) * sp;
        }
      } else if (e.state === 'windup') {
        if (e.t <= 0) {
          e.state = 'hop';
          e.t = 0.34;
        }
      } else if (e.state === 'hop') {
        G.world.move(e, e.hvx * dt, e.hvy * dt, 'ground');
        e.z = Math.sin((1 - e.t / 0.34) * Math.PI) * (e.def.big ? 10 : 7);
        if (e.t <= 0) {
          e.z = 0;
          e.state = 'land';
          e.t = 0.16;
          G.fx.dust(e.x, e.y, e.def.big ? 6 : 2);
          if (e.def.big) G.world.shake = Math.max(G.world.shake, 1.5);
        }
      } else if (e.t <= 0) {
        e.state = 'idle';
        e.t = d < 130 ? U.rrange(0.25, 0.7) : U.rrange(0.8, 2.2);
      }
      const s = G.spr.mon[e.def.spr];
      e.spr = e.state === 'hop' ? s.stretch : e.state === 'windup' || e.state === 'land' ? s.squash : s.rest;
    },

    // Moths and tomes: circle, then commit.
    flyer(e, dt) {
      const [nx, ny, d] = toPlayer(e);
      e.t -= dt;
      e.z = 12 + Math.sin(G.frame * 0.1 + e.seed) * 2.5;
      const sp = e.def.speed;
      if (e.state === 'idle') {
        if (d < 150) {
          const tang = e.seed > 0.5 ? 1 : -1;
          const keep = e.def.shooter ? 70 : 46;
          const pull = d > keep ? 1 : -0.6;
          const vx = nx * pull * sp + -ny * tang * sp * 0.7 + Math.sin(G.frame * 0.05 + e.seed * 9) * 12;
          const vy = ny * pull * sp + nx * tang * sp * 0.7 + Math.cos(G.frame * 0.04 + e.seed * 7) * 12;
          G.world.move(e, vx * dt, vy * dt, 'fly');
          e.flip = nx < 0;
          if (e.t <= 0) {
            e.state = 'tell';
            e.t = e.def.shooter ? 0.5 : 0.32;
          }
        } else {
          G.world.move(e, Math.sin(G.frame * 0.02 + e.seed * 9) * 14 * dt, Math.cos(G.frame * 0.017 + e.seed * 5) * 10 * dt, 'fly');
          e.t = Math.max(e.t, 0.6);
        }
      } else if (e.state === 'tell') {
        e.tell = true;
        if (e.t <= 0) {
          e.tell = false;
          if (e.def.shooter) {
            sfx('enemy_shoot');
            G.shoot({ x: e.x, y: e.y - 2, vx: nx * 92, vy: ny * 92, kind: 'page', from: 'enemy', dmg: 1, life: 2.2, r: 3, z: 10, frames: [G.spr.fx.thorn], lightC: null });
            e.state = 'idle';
            e.t = U.rrange(1.8, 2.8);
          } else {
            e.state = 'swoop';
            e.t = 0.42;
            e.hvx = nx * sp * 3.4;
            e.hvy = ny * sp * 3.4;
          }
        }
      } else if (e.state === 'swoop') {
        if (G.world.move(e, e.hvx * dt, e.hvy * dt, 'fly')) e.t = 0;
        if (e.t <= 0) {
          e.state = 'idle';
          e.t = U.rrange(1.1, 2.2);
        }
      }
      e.spr = G.spr.mon[e.def.spr][Math.floor(G.frame / (e.state === 'swoop' ? 3 : 6)) % 2];
    },

    turret(e, dt) {
      const [nx, ny, d] = toPlayer(e);
      e.t -= dt;
      if (e.state === 'idle') {
        if (d < 124 && e.t <= 0) {
          e.state = 'tell';
          e.t = 0.55;
        }
      } else if (e.state === 'tell') {
        e.tell = true;
        if (e.t <= 0) {
          e.tell = false;
          sfx('enemy_shoot', { pitch: 1.3 });
          G.shoot({ x: e.x + nx * 6, y: e.y - 2 + ny * 4, vx: nx * 118, vy: ny * 118, kind: 'thorn', from: 'enemy', dmg: 1, life: 1.6, r: 2, z: 7, frames: [G.spr.fx.thorn] });
          e.state = 'idle';
          e.t = U.rrange(1.3, 2.1);
        }
      }
      e.spr = G.spr.mon.thornling[e.state === 'tell' ? 1 : 0];
      e.oy = e.state === 'tell' ? Math.round(Math.sin(G.frame * 0.9)) : Math.round(Math.sin(G.frame * 0.06 + e.seed * 6) * 0.8);
    },

    // Bogjaws wait under the water with only their eyes showing.
    lurker(e, dt) {
      const [nx, ny, d] = toPlayer(e);
      e.t -= dt;
      if (e.state === 'idle') {
        e.invuln = true;
        e.passive = true;
        e.x += (e.hx - e.x) * 0.06;
        e.y += (e.hy - e.y) * 0.06;
        if (d < 46 && e.t <= 0) {
          e.state = 'tell';
          e.t = 0.42;
          G.fx.ring(e.x, e.y, { r0: 3, r1: 14, life: 0.4, cols: ['wa5', 'wa4'], flat: 0.5, layer: 'ground' });
          sfx('splash', { vol: 0.5, pitch: 1.3 });
        }
      } else if (e.state === 'tell') {
        if (e.t <= 0) {
          e.state = 'lunge';
          e.t = 0.3;
          e.invuln = false;
          e.passive = false;
          e.hvx = nx * 150;
          e.hvy = ny * 150;
          G.fx.splash(e.x, e.y);
          sfx('splash');
        }
      } else if (e.state === 'lunge') {
        G.world.move(e, e.hvx * dt, e.hvy * dt, 'fly');
        e.z = Math.sin((1 - e.t / 0.3) * Math.PI) * 8;
        if (e.t <= 0) {
          e.z = 0;
          e.state = 'out';
          e.t = 1.7;
        }
      } else if (e.state === 'out') {
        if (e.t <= 0) {
          e.state = 'idle';
          e.t = 1.2;
          G.fx.splash(e.x, e.y);
        }
      }
      e.spr = e.state === 'idle' || e.state === 'tell' ? G.spr.mon.bogEyes : G.spr.mon.bogjaw;
    },

    // Shades keep their distance, throw sorrow, and step away through the dark.
    caster(e, dt) {
      const [nx, ny, d] = toPlayer(e);
      e.t -= dt;
      e.z = 2 + Math.sin(G.frame * 0.06 + e.seed * 6) * 2;
      if (e.state === 'idle') {
        if (d < 150) {
          const pull = d > 92 ? 1 : d < 62 ? -1 : 0;
          G.world.move(e, nx * pull * 26 * dt, ny * pull * 26 * dt, 'ground');
          if (d < 36 && e.blinkCd <= 0) {
            e.state = 'vanish';
            e.t = 0.3;
            e.invuln = true;
            sfx('enemy_die', { vol: 0.4, pitch: 1.5 });
          } else if (e.t <= 0) {
            e.state = 'tell';
            e.t = 0.55;
          }
        }
        e.blinkCd -= dt;
      } else if (e.state === 'tell') {
        e.tell = true;
        if (e.t <= 0) {
          e.tell = false;
          sfx('enemy_shoot', { pitch: 0.7 });
          G.shoot({ x: e.x + nx * 6, y: e.y - 4, vx: nx * 62, vy: ny * 62, kind: 'orb', from: 'enemy', dmg: e.def.dmg, life: 3.2, r: 3, z: 9, homing: 60, frames: G.spr.fx[e.def.orb], lightC: e.def.orb === 'frost' ? 'frost' : 'gloam', lightR: 30 });
          e.state = 'idle';
          e.t = U.rrange(2, 3);
        }
      } else if (e.state === 'vanish') {
        if (e.t <= 0) {
          for (let i = 0; i < 14; i++) {
            const a = Math.random() * U.TAU;
            const r = U.rrange(64, 96);
            const tx = G.player.x + Math.cos(a) * r;
            const ty = G.player.y + Math.sin(a) * r;
            if (!G.world.blocked(tx + e.box[0], ty + e.box[1], e.box[2], e.box[3], e, 'ground')) {
              G.fx.gloam(e.x, e.y - 10, 10);
              e.x = tx;
              e.y = ty;
              G.fx.gloam(e.x, e.y - 10, 10);
              break;
            }
          }
          e.invuln = false;
          e.state = 'idle';
          e.t = 0.9;
          e.blinkCd = 2.5;
        }
      }
      e.alpha = e.state === 'vanish' ? Math.max(0, e.t / 0.3) : 1;
      e.spr = G.spr[e.def.spr];
    },

    // Hollow armour: a shield you cannot cut through, and a lunge you can bait.
    knight(e, dt) {
      const [nx, ny, d] = toPlayer(e);
      e.t -= dt;
      const set = G.spr[e.def.spr];
      if (e.state === 'idle') {
        e.guard = true;
        if (d < 140) {
          e.dir = U.dirFrom(nx, ny, e.dir);
          if (d > 30) {
            G.world.move(e, nx * e.def.speed * dt, ny * e.def.speed * dt, 'ground');
            e.walk += dt;
          } else if (e.t <= 0) {
            e.state = 'tell';
            e.t = 0.46;
            sfx('clang', { vol: 0.35, pitch: 0.6 });
          }
        }
      } else if (e.state === 'tell') {
        e.tell = true;
        if (e.t <= 0) {
          e.tell = false;
          e.state = 'lunge';
          e.t = 0.2;
          const v = U.dirVec[e.dir];
          e.hvx = v[0] * 170;
          e.hvy = v[1] * 170;
          sfx('swing3', { pitch: 0.8 });
        }
      } else if (e.state === 'lunge') {
        G.world.move(e, e.hvx * dt, e.hvy * dt, 'ground');
        G.fx.spawn({ x: e.x, y: e.y - 10, life: 0.2, cols: ['vi4', 'vi2'], layer: 'glow', size: 2 });
        if (e.t <= 0) {
          e.state = 'spent';
          e.t = 1.0;
          e.guard = false;
        }
      } else if (e.state === 'spent') {
        if (e.t <= 0) {
          e.state = 'idle';
          e.t = 0.5;
        }
      }
      const side = e.dir === 'left' || e.dir === 'right';
      const d4 = set[side ? 'right' : e.dir];
      e.flip = e.dir === 'left';
      e.spr = e.state === 'idle' && d > 30 && d < 140 ? d4.walk[Math.floor(e.walk * 7) % 4] : e.state === 'lunge' ? d4.walk[0] : d4.idle;
      e.oy = e.state === 'spent' ? 1 : 0;
    },
  };

  G.spawnEnemy = function (kind, x, y, o) {
    o = o || {};
    const def = KINDS[kind];
    if (!def) throw new Error('Unknown enemy: ' + kind);
    const e = {
      type: 'enemy', kind, def, x, y, hx: x, hy: y, z: 0, hp: o.hp || def.hp, maxHp: o.hp || def.hp, box: def.box, hurtbox: def.hurt, solid: !!def.solid,
      state: 'idle', t: U.rrange(0.2, 1.2), seed: Math.random(), group: o.group || null, held: !!o.held, auto: null, rising: o.group === 'minion' ? 0.6 : 0,
      drops: o.drop || null,
      frozen: 0, burn: 0, burnTick: 0, kbx: 0, kby: 0, flash: 0, stun: 0, spr: null, flip: false, oy: 0, alpha: 1, dir: 'down', walk: 0, blinkCd: 0,
      invuln: false, passive: false, tell: false, guard: false, low: !def.fly,

      update() {
        const dt = G.DT;
        if (this.flash > 0) this.flash -= dt;
        if (this.held) {
          if (this.auto) {
            const dx = this.auto.x - this.x;
            const dy = this.auto.y - this.y;
            const d = Math.hypot(dx, dy);
            if (d < 1) this.auto = null;
            else {
              this.x += (dx / d) * this.auto.speed * dt;
              this.y += (dy / d) * this.auto.speed * dt;
            }
          }
          AI[def.ai](this, 0);
          this.state = 'idle';
          this.t = 1;
          return;
        }
        if (G.script.busy) return;
        // Anything a boss calls up takes a moment to gather itself, and is harmless until it has.
        if (this.rising > 0) {
          this.rising -= dt;
          AI[def.ai](this, 0);
          this.state = 'idle';
          this.t = Math.max(this.t, 0.3);
          return;
        }
        if (Math.abs(this.kbx) + Math.abs(this.kby) > 4) {
          G.world.move(this, this.kbx * dt, this.kby * dt, def.fly ? 'fly' : 'ground');
          this.kbx *= 0.84;
          this.kby *= 0.84;
        }
        if (this.frozen > 0) {
          this.frozen -= dt;
          if (this.frozen <= 0) {
            G.fx.frost(this.x, this.y - 8, 8);
            sfx('ice_melt', { vol: 0.5 });
          }
          return;
        }
        if (this.burn > 0) {
          this.burn -= dt;
          this.burnTick -= dt;
          if (G.frame % 5 === 0) G.fx.embers(this.x + U.rrange(-4, 4), this.y - 8, 1);
          if (this.burnTick <= 0) {
            this.burnTick = 0.6;
            this.damage(1, 'burn');
            if (this.dead) return;
          }
        }
        if (this.stun > 0) this.stun -= dt;
        else AI[def.ai](this, dt);
        const p = G.player;
        if (!this.passive && p && !p.deadState) {
          const r = G.rectOf(this);
          const lunge = this.state === 'lunge' || this.state === 'swoop';
          if (U.overlap(r[0] + 2, r[1] + 3 + (def.fly ? 8 : 0), r[2] - 4, r[3] - 4, p.x - 4, p.y - 11, 8, 12)) p.hurt(lunge && def.ai === 'knight' ? def.dmg : Math.min(def.dmg, lunge ? def.dmg : 1), this.x, this.y - 6);
        }
      },

      damage(n, kind) {
        this.hp -= n;
        this.flash = 0.12;
        if (this.hp <= 0) this.die(false, kind);
      },

      onHit(h) {
        if (this.dead) return false;
        const k = h.kind;
        if (this.invuln || this.held) {
          if (k === 'sword' && !this.passive) {
            sfx('clang', { vol: 0.5 });
            G.fx.sparks((this.x + h.x) / 2, (this.y - 8 + h.y) / 2, 4);
          }
          h.blocked = true;
          return this.held && k === 'kindle';
        }
        const dx = this.x - h.x;
        const dy = this.y - 6 - h.y;
        const d = Math.hypot(dx, dy) || 1;
        // Hollow shields: anything that arrives from the front is turned.
        if (this.guard && this.frozen <= 0 && this.stun <= 0 && (k === 'sword' || k === 'kindle')) {
          const v = U.dirVec[this.dir];
          if (-(dx / d) * v[0] + -(dy / d) * v[1] > 0.25) {
            sfx('clang');
            G.fx.sparks(this.x + v[0] * 7, this.y - 10 + v[1] * 5, 6, ['wh0', 'st5', 'st3']);
            this.kbx = (dx / d) * 60;
            this.kby = (dy / d) * 60;
            if (k === 'kindle') this.stun = 0.5;
            if (!G.flag('hint:hollow')) {
              G.setFlag('hint:hollow');
              G.toast('Its shield turns the blow. Wait for the lunge, then strike \u2014 or make it hold still.');
            }
            h.blocked = true;
            return true;
          }
        }
        if (def.immune && def.immune[k]) {
          sfx('clang', { vol: 0.4, pitch: 1.4 });
          G.fx.sparks(this.x, this.y - 8, 3, ['wh0', 'st4']);
          if (!G.flag('hint:immune:' + this.kind)) {
            G.setFlag('hint:immune:' + this.kind);
            G.toast(k === 'kindle' ? 'Flame only feeds it. Try another word.' : 'It shrugs off the cold. Try another word.');
          }
          h.blocked = true;
          return true;
        }
        let dmg = h.dmg || 0;
        const mult = (def.weak && def.weak[k]) || 1;
        if (k === 'rime') {
          if (def.weak && def.weak.rime) dmg = 2;
          this.frozen = def.big ? 2.2 : 3.6;
          this.burn = 0;
          this.tell = false;
          this.z = 0;
          if (this.state === 'lunge' || this.state === 'swoop' || this.state === 'hop' || this.state === 'tell' || this.state === 'windup') this.state = 'idle';
          this.t = 0.4;
          sfx('freeze');
          G.fx.frost(this.x, this.y - 8, 10);
          if (dmg) this.damage(dmg, k);
          return true;
        }
        if (k === 'kindle') this.burn = Math.max(this.burn, 1.3);
        if (k === 'gale') this.stun = 0.7;
        dmg *= mult;
        if (this.frozen > 0 && (k === 'sword' || k === 'gale')) {
          dmg *= 2;
          this.frozen = 0;
          sfx('shatter');
          G.fx.shards(this.x, this.y - 8, 10, ['wh0', 'bl5', 'bl4']);
        }
        const push = k === 'gale' ? 260 : h.heavy ? 210 : k === 'sword' ? 150 : 90;
        if (!def.solid) {
          this.kbx = (dx / d) * push;
          this.kby = (dy / d) * push;
        }
        sfx(h.heavy || mult > 1 ? 'hit_heavy' : 'hit', { pitch: 0.95 + Math.random() * 0.15 });
        G.fx.anim(G.spr.fx[def.gloam ? 'sparkGloam' : 'spark'], this.x - (dx / d) * 4, this.y - 8 - this.z, { layer: 'glow' });
        if (def.gloam) G.fx.gloam(this.x, this.y - 8, 4);
        if (this.state === 'tell' && def.ai !== 'knight') {
          this.state = 'idle';
          this.tell = false;
          this.t = 0.5;
        }
        this.damage(dmg, k);
        return true;
      },

      die(silent, cause) {
        if (this.dead) return;
        this.dead = true;
        const y = this.y - 8 - this.z;
        if (def.gloam || def.big) {
          G.fx.anim(G.spr.fx.poofGloam, this.x, y, { layer: 'glow' });
          G.fx.gloam(this.x, y, def.big ? 26 : 12);
        } else if (def.poof === 'leaf') {
          G.fx.leaves(this.x, y, 14);
          G.fx.anim(G.spr.fx.poof, this.x, y);
        } else if (def.poof === 'splash') G.fx.splash(this.x, this.y);
        else G.fx.anim(G.spr.fx.poof, this.x, y);
        if (cause === 'kindle' || cause === 'burn') G.fx.embers(this.x, y, 10);
        if (!silent) {
          sfx('enemy_die', { pitch: def.big ? 0.7 : 1 });
          G.drops(this.x, this.y - 2, this.drops || def.drop);
          G.state.bestiary[this.kind] = (G.state.bestiary[this.kind] || 0) + 1;
          G.player.gainLumen(0.5);
          if (def.splits) {
            for (const s of [-1, 1]) {
              const c = G.spawnEnemy('gloamling', this.x + s * 8, this.y, { group: this.group });
              c.kbx = s * 120;
              c.kby = -40;
            }
          }
        }
        if (G.game.mode !== 'fade') G.game.checkTriggers();
      },

      draw(ctx) {
        const s = this.spr;
        if (!s) return;
        const x = Math.round(this.x);
        const y = Math.round(this.y);
        const hidden = this.kind === 'bogjaw' && this.passive;
        if (!hidden) G.drawShadow(ctx, x, y, def.big ? 22 : 10);
        const dx = x - (s.width >> 1) + (this.tell && G.frame % 4 < 2 ? 1 : 0);
        const dy = y - s.height + 2 - Math.round(this.z) + this.oy + (def.ai === 'caster' || def.ai === 'knight' ? 0 : 0);
        ctx.globalAlpha = this.rising > 0 ? (1 - this.rising / 0.6) * (G.frame % 4 < 2 ? 1 : 0.55) : this.alpha;
        let img = s;
        if (this.flash > 0) img = G.silhouette(s, 'wh0');
        else if (this.tell && G.frame % 8 < 4) img = G.silhouette(s, def.gloam ? 'vi5' : 're5');
        G.blit(ctx, img, dx, dy, this.flip);
        if (this.frozen > 0) {
          ctx.globalAlpha = 0.5;
          G.blit(ctx, G.silhouette(s, 'bl4'), dx, dy, this.flip);
          ctx.globalAlpha = 1;
          const ice = def.big ? G.spr.fx.iceBig : G.spr.fx.ice;
          if (this.frozen > 0.6 || G.frame % 6 < 3) ctx.drawImage(ice, x - (ice.width >> 1), y - ice.height + 4);
        }
        ctx.globalAlpha = 1;
      },

      // Gloam shows faintly even where no lamp reaches, so the dark never hides an attacker completely.
      glow(ctx) {
        const s = this.spr;
        if (!s || (!def.gloam && !def.lightC && this.kind !== 'hollow' && this.kind !== 'hollowGuard')) return;
        if (this.frozen > 0) return;
        ctx.globalAlpha = 0.45 * this.alpha;
        G.blit(ctx, s, Math.round(this.x) - (s.width >> 1), Math.round(this.y) - s.height + 2 - Math.round(this.z) + this.oy, this.flip);
        ctx.globalAlpha = 1;
        if (this.burn > 0) G.flameAt(ctx, 's', this.x, this.y - 10 - this.z, this.seed * 6);
      },

      light(L, cx, cy) {
        if (this.burn > 0) L.add(this.x - cx, this.y - cy - 8, 36, 'fire', 0.8);
        else if (def.lightC) L.add(this.x - cx, this.y - cy - 8, 30, def.lightC, 0.6);
        else if (def.gloam) L.add(this.x - cx, this.y - cy - 6, def.big ? 40 : 22, 'gloam', 0.35);
        if (this.frozen > 0) L.add(this.x - cx, this.y - cy - 8, 26, 'frost', 0.5);
      },
    };
    AI[def.ai](e, 0);
    e.state = 'idle';
    return G.world.add(e);
  };

  G.things.enemy = function (s) {
    if (s.unlessFlag && G.flag(s.unlessFlag)) return null;
    G.spawnEnemy(s.k, s.cx * TS + 8, s.cy * TS + 12, { group: s.group });
    return null;
  };

  G.ENEMY_KINDS = KINDS;
})();
