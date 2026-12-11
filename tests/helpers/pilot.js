'use strict';
// A pilot that plays the game the way a person does: by pressing buttons.
//
// The story test proves that the plot can be walked from end to end, but it fells each boss by fiat. This helper
// exists to prove the other half: that every boss can be beaten with nothing but the hero's own blade, glyphs
// and feet, with no god mode and no direct damage. It looks a third of a second ahead, steps out of whatever
// would hurt, rolls through what it cannot step out of, and strikes when the boss is open.
//
// Randomness is replaced by a seeded generator before the game loads, so every fight replays identically.
const h = require('./headless');

let seed = 1;
Math.random = function () {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const { G } = h.boot();
const U = G.U;
const TS = 16;
const DT = 1 / 60;
const DIRS = ['left', 'right', 'up', 'down'];
const OPEN = { recover: 1, spent: 1, stagger: 1, frozen: 1, kneel: 1 };
const MOVES = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [-0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, -0.7071]];
const overlap = U.overlap;

const theBoss = () => (G.game.boss && !G.game.boss.dead ? G.game.boss : G.world.find((e) => e.boss && !e.dead));

function steer(dx, dy) {
  const n = Math.hypot(dx, dy);
  const want = n < 1e-6 ? {} : { left: dx / n < -0.38, right: dx / n > 0.38, up: dy / n < -0.38, down: dy / n > 0.38 };
  for (const d of DIRS) G.input.sim(d, !!want[d]);
}
const release = () => steer(0, 0);

// ------------------------------------------------------------------ what a player can see on the screen
function look() {
  const b = theBoss();
  const s = { boss: null, vines: [], shots: [], waves: [], rain: [], mobs: [] };
  if (b) {
    s.boss = {
      kind: b.title === 'The Gloam' ? 'gloam' : b.kind, x: b.x, y: b.y, state: b.state, t: b.t, ang: b.ang, bloom: b.bloom || 0, exposed: b.exposed || 0,
      vx: b.vx, vy: b.vy, z: b.z || 0, alpha: b.alpha === undefined ? 1 : b.alpha, leap: b.leap, awake: b.awake, dying: !!b.dying,
    };
    for (const r of b.rain || []) s.rain.push(r);
  }
  for (const e of G.world.ents) {
    if (e.dead) continue;
    if (e.type === 'vine') s.vines.push(e);
    else if (e.type === 'shot' && e.from === 'enemy') s.shots.push(e);
    else if (e.type === 'wave') s.waves.push(e);
    else if (e.type === 'enemy' && !e.boss) s.mobs.push(e);
  }
  return s;
}

// Each forecast answers: would standing at (x, y) hurt, `tau` seconds from now?
function forecasts(s, speeds) {
  const list = [];
  for (const v of s.vines) {
    list.push((x, y, tau) => {
      const t = v.t + tau;
      if (t < 0.7 || t >= 1.75) return false;
      const reach = Math.min(1, Math.max(0.01, (t - 0.7) / 0.18));
      return G.segDist(x, y - 3, v.x, v.y, v.x + (v.x1 - v.x) * reach, v.y + (v.y1 - v.y) * reach) < 10;
    });
  }
  for (const o of s.shots) {
    list.push((x, y, tau) => {
      if (tau > o.life - o.age) return false;
      const r = o.r + 2;
      return overlap(o.x + o.vx * tau - r, o.y + o.vy * tau - r, r * 2, r * 2, x - 5, y - 12, 10, 13);
    });
  }
  for (const w of s.waves) {
    // a ring's speed is read off its last two frames, as an eye would
    let k = speeds.get(w);
    if (!k) speeds.set(w, (k = { r: w.r, frame: G.frame, speed: 100 }));
    else if (G.frame > k.frame) {
      k.speed = (w.r - k.r) / ((G.frame - k.frame) * DT);
      k.r = w.r;
      k.frame = G.frame;
    }
    const speed = k.speed;
    list.push((x, y, tau) => Math.abs(Math.hypot(x - w.x, y - 4 - w.y) - (w.r + speed * tau)) < 8);
  }
  for (const r of s.rain) list.push((x, y, tau) => Math.abs(tau - r.t) < 0.05 && Math.hypot(x - r.x, y - 3 - r.y) < 16);
  for (const m of s.mobs) if (!(m.frozen > 0)) list.push((x, y) => overlap(m.x - 9, m.y - 14, 18, 16, x - 4, y - 10, 8, 10));

  const b = s.boss;
  if (!b || !b.awake || b.dying) return list;
  if (b.kind === 'thornmother') {
    if (b.bloom <= 0.3) list.push((x, y) => overlap(b.x - 16, b.y - 22, 32, 26, x - 4, y - 10, 8, 10));
  } else if (b.kind === 'gloam') {
    list.push((x, y) => overlap(b.x - 36, b.y - 20, 72, 28, x - 4, y - 10, 8, 10));
  } else if (b.kind === 'tollmaw') {
    if (b.state === 'tell' || b.state === 'charge') {
      const wait = b.state === 'tell' ? Math.max(0, b.t) : 0;
      const left = b.state === 'tell' ? 1.1 : Math.max(0, b.t);
      list.push((x, y, tau) => {
        const k = U.clamp(tau - wait, 0, left);
        return overlap(b.x + b.vx * k - 17, b.y + b.vy * k - 26, 34, 30, x - 4, y - 10, 8, 10);
      });
    } else if (b.exposed <= 0) list.push((x, y) => overlap(b.x - 15, b.y - 18, 30, 22, x - 4, y - 10, 8, 10));
  } else if (b.state === 'slashTell') {
    const cx = b.x + Math.cos(b.ang) * 12;
    const cy = b.y + Math.sin(b.ang) * 12;
    list.push((x, y, tau) => {
      if (Math.abs(tau - b.t) > 0.04 || Math.hypot(x - cx, y - 4 - cy) > 46) return false;
      let diff = Math.abs(Math.atan2(y - 4 - cy, x - cx) - b.ang);
      if (diff > Math.PI) diff = U.TAU - diff;
      return diff < 1.5;
    });
  } else if (b.state === 'lungeTell' || b.state === 'lunge') {
    const wait = b.state === 'lungeTell' ? Math.max(0, b.t) : 0;
    const left = b.state === 'lungeTell' ? 0.32 : Math.max(0, b.t);
    // while his aim still follows us, assume it ends up pointing at wherever we shall be standing
    list.push((x, y, tau, aim) => {
      if (tau < wait) return false;
      const ang = b.state === 'lungeTell' && b.t > 0.2 && aim !== undefined ? aim : b.ang;
      const k = U.clamp(tau - wait, 0, left);
      return overlap(b.x + Math.cos(ang) * 245 * k - 13, b.y + Math.sin(ang) * 245 * k - 28, 26, 32, x - 4, y - 10, 8, 10);
    });
  } else if (b.state === 'leap' && b.leap) {
    list.push((x, y, tau) => Math.abs(tau - b.t) < 0.04 && Math.hypot(x - b.leap.x1, y - b.leap.y1) < 24);
  }
  return list;
}

// ------------------------------------------------------------------ feet
class Pilot {
  constructor(bounds) {
    this.bounds = bounds;
    this.speeds = new Map();
    this.frames = 0;
    this.hurt = 0;
    this.hp = G.state.hp;
    this.safe = true;
    this.seen = null;
  }
  free(x, y) {
    const b = this.bounds;
    return x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && !G.world.blocked(x - 5, y - 7, 10, 8, G.player, 'walk');
  }
  // Walk in direction m at `speed`: when would it first hurt, and where would it leave us?
  walk(m, list, speed, frames, shift) {
    let x = G.player.x;
    let y = G.player.y;
    let aim;
    const b = this.seen.boss;
    for (let f = 1; f <= frames; f++) {
      const nx = x + m[0] * speed * DT;
      const ny = y + m[1] * speed * DT;
      if (this.free(nx, ny)) {
        x = nx;
        y = ny;
      } else if (this.free(nx, y)) x = nx;
      else if (this.free(x, ny)) y = ny;
      const tau = f * DT + shift;
      if (b && b.state === 'lungeTell' && aim === undefined && tau >= b.t - 0.2) aim = Math.atan2(y - 4 - b.y, x - b.x);
      if (tau <= Math.max(0, G.player.inv) && !shift) continue;
      for (const hz of list) if (hz(x, y, tau, aim)) return { t: f * DT, x, y };
    }
    return { t: Infinity, x, y };
  }
  // One frame of footwork toward `goal` (or just out of harm's way). Returns 'ok', 'evade' or 'roll'.
  step(goal) {
    const p = G.player;
    this.seen = look();
    const list = forecasts(this.seen, this.speeds);
    let best = null;
    for (const m of MOVES) {
      const r = this.walk(m, list, 74, 22, 0);
      const d = goal ? Math.hypot(r.x - goal[0], r.y - goal[1]) : 0;
      const cost = (r.t === Infinity ? 0 : 1000 + (22 * DT - r.t) * 4000) + d - (m[0] || m[1] ? 0 : 0.5);
      if (!best || cost < best.cost) best = { m, cost, t: r.t };
    }
    this.safe = best.t === Infinity;
    const canRoll = p.rollCd <= 0 && (p.state === 'move' || (p.state === 'attack' && p.atk && p.atk.t / p.atk.dur > 0.5));
    if (best.t < 0.2 && canRoll) {
      // nothing walks out of it: roll through, in whichever direction comes out cleanest
      let pick = null;
      for (const m of MOVES) {
        if (!m[0] && !m[1]) continue;
        const through = this.walk(m, [], 150, 18, 0);
        const keep = [p.x, p.y];
        p.x = through.x;
        p.y = through.y;
        const after = this.walk(m, list, 74, 14, 0.3);
        p.x = keep[0];
        p.y = keep[1];
        const score = after.t === Infinity ? 99 : after.t;
        if (!pick || score > pick.score) pick = { m, score };
      }
      if (pick.score > best.t) {
        steer(pick.m[0], pick.m[1]);
        G.input.tap('roll');
        return 'roll';
      }
    }
    steer(best.m[0], best.m[1]);
    return this.safe ? 'ok' : 'evade';
  }
  tick() {
    h.step(1);
    this.frames++;
    if (G.state.hp < this.hp) this.hurt += this.hp - G.state.hp;
    this.hp = G.state.hp;
  }
}

// ------------------------------------------------------------------ blade
function swordRect(x, y, dir) {
  const v = U.dirVec[dir];
  const w = v[0] ? 20 : 28;
  const hh = v[1] ? 20 : 28;
  return [x + v[0] * 13 - w / 2, y - 7 + v[1] * 13 - hh / 2, w, hh];
}
function reaches(e, x, y, dir) {
  const r = G.rectOf(e);
  const s = swordRect(x, y, dir);
  return overlap(s[0], s[1], s[2], s[3], r[0], r[1], r[2], r[3]);
}
// Where to stand to hit `e`: just outside its body, on whichever side is nearest.
function strikeSpot(pilot, e, gap) {
  const p = G.player;
  const r = G.rectOf(e);
  const body = e.box ? [e.x + e.box[0], e.y + e.box[1], e.box[2], e.box[3]] : [e.x - 8, e.y - 8, 16, 10];
  const mid = r[0] + r[2] / 2;
  let best = null;
  for (const c of [
    { x: mid, y: body[1] + body[3] + 8 + gap, dir: 'up' }, { x: body[0] - 6 - gap, y: e.y, dir: 'right' },
    { x: body[0] + body[2] + 6 + gap, y: e.y, dir: 'left' }, { x: mid, y: body[1] - 2 - gap, dir: 'down' },
  ]) {
    if (!pilot.free(c.x, c.y) || !reaches(e, c.x, c.y, c.dir)) continue;
    c.d = Math.hypot(c.x - p.x, c.y - p.y);
    if (!best || c.d < best.d) best = c;
  }
  return best;
}
function cast(glyph) {
  release();
  G.state.glyph = glyph;
  G.input.tap('magic');
}
// One frame of "get to it and hit it": walk to a strike spot, face it, swing; Kindle instead while there is Lumen.
function assault(pilot, e, gap, kindle) {
  const p = G.player;
  const spot = strikeSpot(pilot, e, gap);
  if (!spot) return pilot.step([e.x, e.y + 30]);
  if (p.state === 'attack') {
    const f = p.atk.t / p.atk.dur;
    if (f > 0.5 && pilot.step(null) === 'roll') return 'roll';
    release();
    if (f > 0.4 && p.comboStep < 2 && reaches(e, p.x, p.y, p.dir) && pilot.safe) G.input.tap('act');
    return 'swing';
  }
  if (p.state === 'move' && (Math.hypot(spot.x - p.x, spot.y - p.y) < 5 || reaches(e, p.x, p.y, spot.dir))) {
    if (p.dir !== spot.dir) return steer(U.dirVec[spot.dir][0], U.dirVec[spot.dir][1]);
    if (reaches(e, p.x, p.y, p.dir)) {
      if (kindle && G.state.lumen >= 2 && p.castCd <= 0) return cast('kindle');
      release();
      return G.input.tap('act');
    }
  }
  return pilot.step([spot.x, spot.y]);
}

// ------------------------------------------------------------------ how each fight is fought
const ALL = ['intro', 'taper', 'ambush', 'wick', 'gatelit', 'kindle', 'rime', 'ward1', 'gale', 'ward2', 'ward3'];

// Armoured duellists: stay just out of reach so that they lunge and fall short, punish, get out again.
function duel(pilot, b) {
  const p = G.player;
  const s = pilot.seen.boss;
  if (s.kind === 'gloam') return gloam(pilot, b);
  const centre = [(pilot.bounds[0] + pilot.bounds[2]) / 2, (pilot.bounds[1] + pilot.bounds[3]) / 2];
  const away = Math.atan2(p.y - b.y, p.x - b.x);
  // one cut is followed by more: stay well clear until the string is over
  if (s.state === 'slashTell' || s.state === 'slash' || s.state === 'blinkOut' || s.state === 'blinkIn') {
    return pilot.step([b.x + Math.cos(away) * 110 + (centre[0] - b.x) * 0.15, b.y + Math.sin(away) * 110 + (centre[1] - b.y) * 0.15]);
  }
  if (OPEN[s.state] && s.t > 0.3) return assault(pilot, b, 2, true);
  const prey = pilot.seen.mobs.find((m) => (m.frozen > 0 || m.state === 'spent') && Math.hypot(m.x - p.x, m.y - p.y) < 60);
  if (prey) return assault(pilot, prey, 2, false);
  const gx = b.x + Math.cos(away + 0.3) * 96;
  const gy = b.y + Math.sin(away + 0.3) * 96;
  pilot.step([gx + (centre[0] - gx) * 0.25, gy + (centre[1] - gy) * 0.25]);
}

// The Gloam: stay close enough for Dawn to reach it, keep moving, and give the light away whenever there is enough.
function gloam(pilot, b) {
  const p = G.player;
  if (G.state.lumen >= 5 && p.castCd <= 0 && p.state === 'move' && Math.abs(p.x - b.x) < 110 && p.y - b.y < 70 && p.y - b.y > -100) return cast('dawn');
  const prey = pilot.seen.mobs.find((m) => Math.hypot(m.x - p.x, m.y - p.y) < 50);
  if (prey && pilot.step(null) === 'ok') return assault(pilot, prey, 2, false);
  pilot.step([b.x + Math.sin(G.frame * 0.02) * 60, b.y + 52]);
}

const FIGHTS = {
  // Circle under her while the bud is shut; when she blooms, go in.
  thornmother: {
    map: 'athenaeum', enter: [24, 13], flags: 7, hearts: 3, bounds: [13 * TS + 6, 3 * TS + 8, 37 * TS - 6, 15 * TS - 2],
    tactic(pilot, b, o) {
      if (pilot.seen.boss.bloom > 0.35) {
        if (pilot.step(null) !== 'ok' && G.player.state !== 'attack') return;
        return assault(pilot, b, o.gap === undefined ? 12 : o.gap, !o.bladeOnly);
      }
      const a = G.frame * 0.012;
      pilot.step([b.x + Math.sin(a) * 70, b.y + 62 + Math.cos(a * 1.3) * 10]);
    },
  },
  // Keep a wall at our back so that its charge ends against stone, then get under the bell.
  tollmaw: {
    map: 'cloister', enter: [23, 13], flags: 9, hearts: 4, bounds: [12 * TS + 6, 3 * TS + 8, 36 * TS - 6, 15 * TS - 2],
    tactic(pilot, b, o) {
      if (pilot.seen.boss.exposed > 0.3) return assault(pilot, b, 2, !o.bladeOnly);
      const cx = (pilot.bounds[0] + pilot.bounds[2]) / 2;
      pilot.step([U.clamp(G.player.x, cx - 120, cx + 120), pilot.bounds[3] - 14]);
    },
  },
  tarn: { map: 'heights', enter: [23, 16], flags: 10, hearts: 5, bounds: [8 * TS + 6, 8 * TS + 8, 40 * TS - 6, 19 * TS - 2], tactic: duel },
  king: {
    map: 'solenne', enter: [23, 13], flags: 11, hearts: 6, bounds: [12 * TS + 6, 3 * TS + 8, 36 * TS - 6, 15 * TS - 2], tactic: duel,
    // the veil before the throne room is parted by two braziers, which the story test covers
    prepare() {
      for (const b of G.world.ents.filter((e) => e.type === 'brazier' && e.group === 'a')) b.onHit({ kind: 'kindle' });
      h.step(120);
    },
  },
};

// Start a new game, give the hero exactly what the story has given them by this point, and walk into the arena.
function arrive(name, o) {
  o = o || {};
  const cfg = FIGHTS[name];
  seed = o.seed || 1;
  h.newGame();
  h.skip();
  const st = G.state;
  for (const f of ALL.slice(0, cfg.flags)) G.setFlag(f);
  st.glyphs = ['kindle', 'rime', 'gale'].filter((g) => G.flag(g));
  st.glyph = 'kindle';
  st.hearts = o.hearts || cfg.hearts;
  st.hp = st.hearts * 2;
  st.lumen = st.lumenMax;
  G.game.godMode = false;
  G.game.travel(cfg.map, { link: '1' });
  h.step(40);
  h.skip();
  if (cfg.prepare) cfg.prepare();
  G.player.place(cfg.enter[0] * TS + 8, cfg.enter[1] * TS + 11, 'up');
  G.world.snapCamera();
  for (let i = 0; i < 900; i++) {
    const b = theBoss();
    if (b && b.awake && !G.script.busy && b.state !== 'sleep') break;
    h.step(1);
  }
  return theBoss();
}

// Fight until someone falls. `until` may end the fight early (it is called once per frame with the boss).
function fight(name, o) {
  o = o || {};
  const cfg = FIGHTS[name];
  const boss = o.resume ? theBoss() : arrive(name, o);
  const pilot = new Pilot(cfg.bounds);
  let result = 'timeout';
  for (let f = 0; f < (o.seconds || 240) * 60; f++) {
    const b = theBoss();
    if (name === 'king' ? G.flag('dawn') : !b || b.dying) {
      result = 'won';
      break;
    }
    if (G.game.mode === 'dead') {
      result = 'fell';
      break;
    }
    if (o.until && o.until(b)) {
      result = 'stopped';
      break;
    }
    if (G.script.busy || G.dialog.active || G.cine.active) {
      release();
      G.input.tap('act');
    } else {
      pilot.seen = look();
      cfg.tactic(pilot, b, o);
    }
    pilot.tick();
  }
  release();
  return { result, seconds: pilot.frames / 60, hurt: pilot.hurt, hp: G.state.hp, boss };
}

module.exports = { G, h, TS, fight, arrive, theBoss, Pilot, steer, release, reaches, FIGHTS };
