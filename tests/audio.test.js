'use strict';

// Run with:  node --test tests/
// No DOM and no dependencies: the three audio scripts are plain IIFEs that hang off globalThis.G.

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const AUDIO_DIR = path.join(__dirname, '..', 'src', 'audio');
const FILES = ['engine.js', 'sfx.js', 'music.js'];

const store = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  writable: true,
  value: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); }
  }
});

const warnings = [];
console.warn = (...args) => { warnings.push(args.join(' ')); };

function load() {
  for (const f of FILES) delete require.cache[require.resolve(path.join(AUDIO_DIR, f))];
  delete globalThis.G;
  for (const f of FILES) require(path.join(AUDIO_DIR, f));
  return globalThis.G.audio;
}

const A = load();

const TRACKS = ['title', 'hearthmere', 'woods', 'athenaeum', 'shore', 'cloister', 'heights', 'citadel', 'boss', 'king', 'memory', 'ending'];
const JINGLES = { item: 2.2, glyph: 4, victory: 5, gameover: 4, heartup: 2 };
const AMBIENCE = ['wind', 'water', 'rain', 'night', 'cave', 'fire', 'storm'];
const SFX = [
  'ui_move', 'ui_ok', 'ui_back', 'ui_error', 'pause', 'text', 'save',
  'step', 'swing1', 'swing2', 'swing3', 'roll', 'hurt', 'die', 'heal', 'fall', 'splash',
  'hit', 'hit_heavy', 'clang', 'enemy_die', 'enemy_shoot', 'boss_roar', 'boss_hit', 'boss_die', 'explode',
  'kindle', 'kindle_hit', 'rime', 'freeze', 'shatter', 'gale', 'dawn', 'glyph_switch', 'no_lumen',
  'coin', 'heart', 'mote', 'key', 'chest', 'door', 'locked', 'unlock', 'brazier', 'lamp', 'switch', 'plate', 'block',
  'grass', 'pot', 'burn', 'ice_form', 'ice_melt', 'secret', 'wardlamp', 'thunder', 'wind_gust', 'bell'
];

// "Lamplighter's Lullaby": [pitch, beats] for all 16 bars.
const LULLABY = [
  ['F#4', 2], ['A4', 1], ['B4', 2], ['A4', 1], ['F#4', 1], ['E4', 1], ['D4', 1], ['E4', 3],
  ['F#4', 2], ['A4', 1], ['D5', 2], ['B4', 1], ['A4', 1], ['F#4', 1], ['E4', 1], ['D4', 3],
  ['B4', 2], ['D5', 1], ['E5', 2], ['D5', 1], ['B4', 1], ['A4', 1], ['F#4', 1], ['A4', 3],
  ['F#4', 2], ['A4', 1], ['D5', 2], ['B4', 1], ['A4', 1], ['F#4', 1], ['E4', 1], ['D4', 3]
];
// Wren's theme, first phrase (D major, 3/4).
const WREN = [['D4', 1], ['A4', 1], ['E5', 1], ['F#5', 1.5], ['E5', 0.5], ['D5', 1], ['B4', 1], ['C#5', 1], ['D5', 1], ['E5', 1.5], ['C#5', 0.5], ['A4', 1]];

const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function midi(name) {
  const m = /^([A-G])([#b]?)(\d)$/.exec(name);
  return 12 * (+m[3] + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

// One melodic line per voice over the whole song order (top note of any chord).
function lines(song) {
  const out = {};
  let offset = 0;
  for (const idx of song.order) {
    const sec = song.sections[idx];
    for (const [voice, evs] of Object.entries(sec.parts)) {
      const top = new Map();
      for (const e of evs) {
        if (e.k) continue;
        const cur = top.get(e.t);
        if (!cur || e.m > cur.m) top.set(e.t, e);
      }
      const line = (out[voice] = out[voice] || []);
      [...top.values()].sort((a, b) => a.t - b.t).forEach((e) => line.push({ m: e.m, d: e.d, t: offset + e.t }));
    }
    offset += sec.steps;
  }
  return out;
}

// Transposition- and tempo-invariant search: same intervals, same duration ratios, no gaps.
function hasMotif(song, motif, rhythm) {
  const ref = motif.map(([p, d]) => [midi(p), d]);
  return Object.values(lines(song)).some((line) => {
    for (let i = 0; i + ref.length <= line.length; i++) {
      const shift = line[i].m - ref[0][0], scale = line[i].d / ref[0][1];
      let ok = true;
      for (let j = 0; ok && j < ref.length; j++) {
        const n = line[i + j];
        if (n.m - ref[j][0] !== shift) ok = false;
        else if (rhythm && Math.abs(n.d - ref[j][1] * scale) > 1e-6) ok = false;
        else if (rhythm && j > 0 && Math.abs(n.t - (line[i + j - 1].t + line[i + j - 1].d)) > 1e-6) ok = false;
      }
      if (ok) return true;
    }
    return false;
  });
}

// ------------------------------------------------------------------ a tiny fake Web Audio

class FakeParam {
  constructor(value) {
    this.value = value;
    this.events = [];
  }
  add(kind, v, t) {
    assert.ok(Number.isFinite(v), kind + ' value must be finite, got ' + v);
    assert.ok(Number.isFinite(t) && t >= 0, kind + ' time must be finite, got ' + t);
    this.events.push({ kind, v, t });
    return this;
  }
  setValueAtTime(v, t) { return this.add('set', v, t); }
  linearRampToValueAtTime(v, t) { return this.add('lin', v, t); }
  exponentialRampToValueAtTime(v, t) {
    assert.ok(v > 0, 'exponential ramps need a positive target');
    return this.add('exp', v, t);
  }
  setTargetAtTime(v, t, tau) {
    assert.ok(tau > 0, 'time constant must be positive');
    return this.add('target', v, t);
  }
  cancelScheduledValues(t) {
    this.events = this.events.filter((e) => e.t < t);
    return this;
  }
  get last() { return this.events[this.events.length - 1]; }
}

class FakeNode {
  constructor(ctx, params) {
    this.ctx = ctx;
    this.outs = new Set();
    for (const [k, v] of Object.entries(params || {})) this[k] = new FakeParam(v);
    ctx.nodes.push(this);
  }
  connect(dest) {
    assert.ok(dest instanceof FakeNode || dest instanceof FakeParam, 'connect() needs a node or a param');
    this.outs.add(dest);
    return dest;
  }
  disconnect(dest) {
    if (dest === undefined) this.outs.clear();
    else if (!this.outs.delete(dest)) throw new Error('InvalidAccessError');
  }
}

class FakeSource extends FakeNode {
  start(t) {
    const at = t === undefined ? this.ctx.currentTime : t;
    assert.ok(Number.isFinite(at) && at >= 0, 'bad start time ' + t);
    assert.strictEqual(this.startTime, undefined, 'start() called twice');
    this.startTime = at;
    this.scheduledAt = this.ctx.currentTime;
    this.ctx.sources.push(this);
  }
  stop(t) {
    const at = t === undefined ? this.ctx.currentTime : t;
    assert.ok(Number.isFinite(at), 'bad stop time');
    this.stopTime = at;
  }
  setPeriodicWave(w) { this.wave = w; }
}

class FakeAudioContext {
  constructor() {
    this.sampleRate = 44100;
    this.currentTime = 0;
    this.state = 'running';
    this.nodes = [];
    this.sources = [];
    this.destination = new FakeNode(this);
    FakeAudioContext.last = this;
  }
  createGain() { return new FakeNode(this, { gain: 1 }); }
  createOscillator() { return new FakeSource(this, { frequency: 440, detune: 0 }); }
  createBufferSource() { return new FakeSource(this, { playbackRate: 1 }); }
  createBiquadFilter() { return new FakeNode(this, { frequency: 350, Q: 1, gain: 0 }); }
  createDynamicsCompressor() { return new FakeNode(this, { threshold: -24, knee: 30, ratio: 12, attack: 0.003, release: 0.25 }); }
  createConvolver() { return new FakeNode(this); }
  createDelay() { return new FakeNode(this, { delayTime: 0 }); }
  createStereoPanner() { return new FakeNode(this, { pan: 0 }); }
  createPeriodicWave() { return {}; }
  createBuffer(channels, length, sampleRate) {
    const data = [];
    for (let c = 0; c < channels; c++) data.push(new Float32Array(length));
    return { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate, getChannelData: (c) => data[c] };
  }
  resume() { this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  // moves the clock and ends every source whose stop time has passed
  advance(dt) {
    this.currentTime += dt;
    const keep = [];
    for (const s of this.sources) {
      if (s.stopTime !== undefined && s.stopTime <= this.currentTime) {
        if (s.onended) s.onended();
      } else keep.push(s);
    }
    this.sources = keep;
  }
}

function run(ctx, seconds, step) {
  const from = ctx.sources.length ? new Set(ctx.sources) : new Set();
  const seen = [];
  for (let t = 0; t < seconds; t += step) {
    ctx.advance(step);
    A._tick();
    for (const s of ctx.sources) {
      if (!from.has(s)) {
        from.add(s);
        seen.push(s);
      }
    }
  }
  return seen;
}

// ------------------------------------------------------------------ without Web Audio

test('API surface exists', () => {
  for (const name of ['init', 'unlock', 'music', 'stopMusic', 'jingle', 'sfx', 'ambience', 'setVolume', 'getVolume', 'toggleMute', 'setMuffle', 'renderOffline']) {
    assert.strictEqual(typeof A[name], 'function', name);
  }
  assert.strictEqual(A.muted, false);
  assert.strictEqual(A.musicId, null);
  assert.ok(Array.isArray(A.tracks));
});

test('every method is a safe no-op without Web Audio', async () => {
  assert.strictEqual(globalThis.AudioContext, undefined);
  A.init();
  A.init();
  A.unlock();
  A.unlock();
  A.music('title');
  assert.strictEqual(A.musicId, 'title');
  A.music('title', { fade: 3 });
  A.music('woods', { fade: 0 });
  assert.strictEqual(A.musicId, 'woods');
  A.stopMusic();
  assert.strictEqual(A.musicId, null);
  A.stopMusic(0.2);
  A.music(null);
  for (const id of SFX) A.sfx(id, { vol: 0.5, pitch: 1.2, pan: -1 });
  A.sfx('coin');
  for (const id of AMBIENCE) A.ambience(id);
  A.ambience(null);
  A.setMuffle(true);
  A.setMuffle(false);
  assert.strictEqual(await A.renderOffline('music', 'title', 1, 44100), null);
});

test('jingles report their length even when audio is locked', () => {
  for (const [id, seconds] of Object.entries(JINGLES)) {
    const d = A.jingle(id);
    assert.ok(Math.abs(d - seconds) <= seconds * 0.15, `${id}: ${d.toFixed(2)}s, wanted about ${seconds}s`);
  }
});

test('unknown ids warn once and never throw', () => {
  warnings.length = 0;
  A.music('nope');
  A.music('nope');
  A.sfx('nope');
  A.sfx('nope', { vol: 2 });
  A.ambience('nope');
  A.ambience('nope');
  assert.strictEqual(A.jingle('nope'), 0);
  assert.strictEqual(A.jingle('nope'), 0);
  A.setVolume('nope', 1);
  assert.strictEqual(A.getVolume('nope'), 0);
  assert.strictEqual(warnings.length, 5, warnings.join('\n'));
  assert.strictEqual(A.musicId, null);
});

test('volumes: defaults, clamping, mute and persistence', () => {
  assert.deepStrictEqual(['master', 'music', 'sfx'].map(A.getVolume), [0.8, 0.7, 0.8]);
  A.setVolume('music', 0.25);
  A.setVolume('sfx', 7);
  A.setVolume('master', -3);
  assert.deepStrictEqual(['master', 'music', 'sfx'].map(A.getVolume), [0, 0.25, 1]);
  A.setVolume('master', 'loud');
  assert.strictEqual(A.getVolume('master'), 0);
  assert.strictEqual(A.toggleMute(), true);
  assert.strictEqual(A.muted, true);
  assert.deepStrictEqual(JSON.parse(store.get('lamplighter.audio')), { master: 0, music: 0.25, sfx: 1, muted: true });
  assert.strictEqual(A.toggleMute(), false);
  A.setVolume('master', 0.8);
  A.setVolume('music', 0.7);
  A.setVolume('sfx', 0.8);
});

// ------------------------------------------------------------------ catalogue

test('all tracks, jingles, effects and ambience beds exist', () => {
  assert.deepStrictEqual(A.tracks.map((t) => t.id), TRACKS);
  assert.deepStrictEqual(Object.keys(A._defs.music), TRACKS);
  assert.deepStrictEqual(Object.keys(A._defs.jingle).sort(), Object.keys(JINGLES).sort());
  assert.deepStrictEqual(Object.keys(A._defs.ambience).sort(), AMBIENCE.slice().sort());
  assert.deepStrictEqual(Object.keys(A._defs.sfx).sort(), SFX.slice().sort());
  for (const id of SFX) assert.strictEqual(typeof A._defs.sfx[id].build, 'function', id);
  for (const id of AMBIENCE) assert.strictEqual(typeof A._defs.ambience[id].build, 'function', id);
});

test('tracks carry distinct, human titles', () => {
  const titles = A.tracks.map((t) => t.title);
  assert.strictEqual(new Set(titles).size, 12);
  for (const t of A.tracks) assert.ok(t.title.length > 4 && t.title !== t.id, t.id);
});

// ------------------------------------------------------------------ score

test('the score parses without errors', () => {
  assert.deepStrictEqual(A._errors, []);
});

test('the compiler rejects malformed notation', () => {
  const base = { id: 'x', meter: '3/4', bpm: 100, voices: { a: { patch: 'flute' }, b: { patch: 'harp' } }, order: ['A'] };
  const bad = (sections, message) => assert.throws(() => A._compile(Object.assign({}, base, { sections })), message);
  bad({ A: { a: 'C4 D4 E4 | C4', b: 'C3' } }, /2 bars, but the section has 1|1 bars, but the section has 2/);
  bad({ A: { a: 'C4 D4' } }, /2 slots in a 3-step bar/);
  bad({ A: { a: 'C4 H4 E4' } }, /bad token/);
  bad({ A: { a: 'C4 [D4 E4' } }, /unclosed/);
  bad({ A: { a: '1 5 8' } }, /no chord/);
  bad({ A: { chords: 'Dq', a: '1 5 8' } }, /bad chord/);
  bad({ A: { a: 'C4', c: 'C4' } }, /unknown voice/);
  bad({ A: { a: '$nothing' } }, /unknown phrase/);
  const swung = A._compile(Object.assign({}, base, { meter: '4/4', swing: 0.2, sections: { A: { a: '[C4 D4] [E4 F4] G4 [. A4]' } } }));
  const beat = swung.sections[0].stepSec;
  assert.deepStrictEqual(swung.sections[0].events.map((e) => +(e.t / beat).toFixed(3)), [0, 0.6, 1, 1.6, 2, 3.6]);
  const ok = A._compile(Object.assign({}, base, { sections: { A: { chords: 'D | A7', a: 'F#4 - A4 | [G4 E4] C#5 -', b: '1 5 10 | %' } } }));
  assert.strictEqual(ok.sections[0].bars, 2);
  assert.deepStrictEqual(ok.sections[0].parts.b.map((e) => e.m), [50, 57, 66, 57, 64, 73]);
  assert.deepStrictEqual(ok.sections[0].parts.a.map((e) => [e.t, e.d]), [[0, 2], [2, 1], [3, 0.5], [3.5, 0.5], [4, 2]]);
});

test('every voice of every section is bar-aligned and equally long', () => {
  for (const song of Object.values(A._defs.music).concat(Object.values(A._defs.jingle))) {
    for (const sec of song.sections) {
      const where = `${song.id}/${sec.name}`;
      assert.ok(sec.bars >= 1, where);
      assert.strictEqual(sec.steps, sec.bars * song.grid, where);
      for (const [voice, bars] of Object.entries(sec.barsOf)) assert.strictEqual(bars, sec.bars, `${where}/${voice}`);
      if (sec.chords) {
        const end = sec.chords[sec.chords.length - 1];
        assert.ok(Math.abs(end.t + end.d - sec.steps) < 1e-6, `${where}/chords`);
      }
      for (const [voice, evs] of Object.entries(sec.parts)) {
        for (const e of evs) {
          assert.ok(e.t >= 0 && e.t < sec.steps, `${where}/${voice} starts outside the section`);
          assert.ok(e.t + e.d <= sec.steps + 1e-6, `${where}/${voice} overruns the section`);
          assert.ok(e.vel > 0 && e.vel <= 1.3, `${where}/${voice} velocity`);
        }
      }
      let last = -1;
      for (const e of sec.events) {
        assert.ok(e.t >= last - 1e-9 && e.t < sec.dur, `${where} event order`);
        last = e.t;
      }
    }
  }
});

test('notes stay in a sane range and voices in a sane compass', () => {
  for (const song of Object.values(A._defs.music).concat(Object.values(A._defs.jingle))) {
    const range = {};
    for (const sec of song.sections) {
      for (const [voice, evs] of Object.entries(sec.parts)) {
        for (const e of evs) {
          if (e.k) continue;
          assert.ok(Number.isInteger(e.m) && e.m >= 31 && e.m <= 98, `${song.id}/${sec.name}/${voice}: midi ${e.m}`);
          const r = (range[voice] = range[voice] || [e.m, e.m]);
          r[0] = Math.min(r[0], e.m);
          r[1] = Math.max(r[1], e.m);
        }
      }
    }
    for (const [voice, r] of Object.entries(range)) assert.ok(r[1] - r[0] <= 43, `${song.id}/${voice} spans ${r[1] - r[0]} semitones`);
  }
});

test('tracks are long enough and richly voiced', () => {
  for (const id of TRACKS) {
    const song = A._defs.music[id];
    const min = id === 'title' || id === 'ending' || id === 'king' ? 90 : 60;
    assert.ok(song.seconds >= min, `${id} lasts ${song.seconds.toFixed(1)}s`);
    assert.ok(song.loopSeconds >= 30, `${id} loops after ${song.loopSeconds.toFixed(1)}s`);
    assert.ok(song.order.length >= 3, `${id} needs a real form`);
    assert.ok(song.voices.filter((v) => !v.kit).length >= 3, `${id} needs three melodic voices`);
    assert.ok(song.gain > 0.5 && song.gain < 2, `${id} gain`);
    for (const v of song.voices) assert.ok(v.vol > 0 && v.vol <= 1 && Math.abs(v.pan) <= 1, `${id}/${v.name} mix`);
  }
  const meters = new Set(TRACKS.map((id) => A._defs.music[id].meter));
  const tempi = new Set(TRACKS.map((id) => A._defs.music[id].bpm));
  assert.ok(meters.size >= 4 && tempi.size >= 8, 'regions should differ in meter and tempo');
});

test('melody notes on the beat agree with the harmony', () => {
  for (const id of TRACKS) {
    let total = 0, inChord = 0;
    for (const sec of A._defs.music[id].sections) {
      if (!sec.chords) continue;
      for (const evs of Object.values(sec.parts)) {
        for (const e of evs) {
          if (e.k || e.d < 1 || Math.abs(e.t - Math.round(e.t)) > 1e-6) continue;
          const c = sec.chords.find((x) => x.t <= e.t + 1e-6 && e.t < x.t + x.d - 1e-6).chord;
          const iv = (((e.m - c.root) % 12) + 12) % 12;
          const tones = [0, c.q[0], c.q[1]].concat(c.q[2] != null ? [c.q[2]] : [], c.q[3] != null ? [c.q[3] % 12] : []);
          total++;
          if (tones.includes(iv)) inChord++;
        }
      }
    }
    assert.ok(total > 50 && inChord / total >= 0.85, `${id}: ${inChord}/${total} beat notes are chord tones`);
  }
});

test('the lullaby is quoted in full by memory, title and ending', () => {
  for (const id of ['memory', 'title', 'ending']) {
    assert.ok(hasMotif(A._defs.music[id], LULLABY, true), `${id} should state all 16 bars of the lullaby`);
  }
  // and nowhere by accident
  assert.ok(!hasMotif(A._defs.music.boss, LULLABY, false));
  assert.ok(!hasMotif(A._defs.music.woods, LULLABY.slice(0, 8), false));
});

test('the lullaby and Wren\'s theme recur where the story needs them', () => {
  const M = A._defs.music;
  const minor = (motif) => motif.map(([p, d]) => [p.replace('F#', 'F').replace(/^B(\d)/, 'Bb$1'), d]);
  assert.ok(hasMotif(M.king, minor(LULLABY), true), 'king: the lullaby in D minor');
  assert.ok(hasMotif(M.king, LULLABY.slice(0, 16), true), 'king: the lullaby turns major');
  assert.ok(hasMotif(M.shore, LULLABY.slice(0, 8), true), 'shore: a fragment in the distance');
  assert.ok(hasMotif(M.citadel, [['Ab4', 3], ['C5', 1], ['Db5', 3], ['C5', 1], ['Ab4', 2], ['G4', 1], ['F4', 1], ['G4', 4]], true), 'citadel: squared and minor');
  assert.ok(hasMotif(A._defs.jingle.victory, LULLABY.slice(12, 16), true), 'victory ends on bars 7-8');
  for (const id of ['title', 'ending', 'king']) assert.ok(hasMotif(M[id], WREN, true), `${id}: Wren's theme`);
  assert.ok(hasMotif(M.heights, [['E4', 1], ['B4', 1], ['F#5', 1.5], ['G5', 2.5], ['F#5', 1], ['E5', 1]], true), 'heights: Wren in E minor');
});

// ------------------------------------------------------------------ with a fake AudioContext

test('unlock starts whatever was requested while locked', () => {
  A.music('woods');
  A.ambience('night');
  globalThis.AudioContext = FakeAudioContext;
  A.unlock();
  const ctx = FakeAudioContext.last;
  assert.ok(ctx, 'unlock() should create the context');
  assert.strictEqual(A._state.player.song.id, 'woods');
  assert.strictEqual(A._state.bed.id, 'night');
  const before = ctx.nodes.length;
  A.unlock();
  A.unlock();
  assert.strictEqual(FakeAudioContext.last, ctx);
  assert.strictEqual(ctx.nodes.length, before, 'unlock() must be free once running');
});

test('the scheduler only ever looks a quarter of a second ahead', () => {
  const ctx = FakeAudioContext.last;
  A.ambience(null);
  run(ctx, 3, 0.03);
  assert.strictEqual(A._state.dying.length, 0, 'the faded-out bed is torn down');
  const started = run(ctx, 12, 0.03);
  assert.ok(started.length > 80, 'music should be playing: ' + started.length);
  for (const s of started) {
    assert.ok(s.startTime >= s.scheduledAt - 0.07, `late by ${(s.scheduledAt - s.startTime).toFixed(3)}s`);
    assert.ok(s.startTime <= s.scheduledAt + 0.3, `scheduled ${(s.startTime - s.scheduledAt).toFixed(3)}s ahead`);
  }
});

test('after a stall the scheduler resyncs instead of bursting', () => {
  const ctx = FakeAudioContext.last;
  const usual = run(ctx, 0.3, 0.03).length;
  const before = new Set(ctx.sources);
  ctx.advance(7.3);
  A._tick();
  const burst = ctx.sources.filter((s) => !before.has(s));
  assert.ok(burst.length <= usual * 2 + 12, `${burst.length} voices after a stall (usually ${usual} per 0.3s)`);
  for (const s of burst) assert.ok(s.startTime >= ctx.currentTime - 0.07, 'nothing may be scheduled in the past');
  assert.ok(run(ctx, 3, 0.03).length > 20, 'and the music carries on');
});

test('music() crossfades, ignores repeats and stops', () => {
  const ctx = FakeAudioContext.last, old = A._state.player;
  A.music('heights', { fade: 0.5 });
  const next = A._state.player;
  assert.notStrictEqual(next, old);
  assert.strictEqual(A.musicId, 'heights');
  assert.strictEqual(old.stopped, true);
  const fade = old.out.gain.events.filter((e) => e.t >= ctx.currentTime);
  assert.deepStrictEqual(fade.map((e) => [e.kind, e.v]), [['target', 0], ['target', 0]]);
  assert.ok(fade[0].t === ctx.currentTime && Math.abs(fade[1].t - (ctx.currentTime + 0.5)) < 1e-6, 'fades over the requested time');
  assert.ok(Math.abs(old.disposeAt - (ctx.currentTime + 0.9)) < 1e-6, 'torn down once the fade is over');
  assert.strictEqual(next.out.gain.last.v, next.song.gain);
  A.music('heights');
  assert.strictEqual(A._state.player, next);
  A.stopMusic(0.1);
  assert.strictEqual(A._state.player, null);
  assert.strictEqual(A.musicId, null);
  A.music('title');
  assert.strictEqual(A._state.player.song.id, 'title');
});

test('jingles duck the music bus and let it back up', () => {
  const ctx = FakeAudioContext.last, duck = A._state.mix.duck.gain, duckRev = A._state.mix.duckRev.gain;
  const d = A.jingle('victory');
  assert.ok(d > 4.25 && d < 5.75);
  for (const g of [duck, duckRev]) {
    const low = g.events.filter((e) => e.v < 0.5);
    assert.ok(low.length >= 1 && low[0].t <= ctx.currentTime + 0.2, 'ducks at once');
    assert.strictEqual(g.last.v, 1);
    assert.ok(g.last.t > ctx.currentTime + d - 0.3 && g.last.t < ctx.currentTime + d + 1.5, 'restores after the jingle');
  }
  assert.strictEqual(A._state.jingles.length, 1);
  assert.ok(run(ctx, 0.5, 0.03).length > 4);
  const first = A._state.jingles[0];
  A.jingle('heartup');
  assert.strictEqual(A._state.jingles.length, 1, 'a new stinger replaces the old one');
  assert.ok(first.stopped && A._state.dying.includes(first));
  run(ctx, 1.5, 0.03);
  assert.ok(!A._state.dying.includes(first), 'and the old one is torn down');
});

test('muffle, mute and volume reach the mixer', () => {
  const mix = A._state.mix;
  A.setMuffle(true);
  assert.strictEqual(mix.muffle.frequency.last.v, 700);
  assert.ok(mix.muffleGain.gain.last.v < 1);
  A.setMuffle(false);
  assert.ok(mix.muffle.frequency.last.v >= 18000);
  assert.strictEqual(mix.muffleGain.gain.last.v, 1);
  A.setVolume('music', 0.4);
  assert.strictEqual(mix.musicVol.gain.last.v, 0.4);
  A.setVolume('sfx', 0.6);
  assert.strictEqual(mix.fxVol.gain.last.v, 0.6);
  assert.strictEqual(A.toggleMute(), true);
  assert.strictEqual(mix.master.gain.last.v, 0);
  assert.strictEqual(A.toggleMute(), false);
  assert.strictEqual(mix.master.gain.last.v, 0.8);
  A.setVolume('music', 0.7);
  A.setVolume('sfx', 0.8);
});

test('sfx spam is rate limited, capped and leaves no nodes behind', () => {
  const ctx = FakeAudioContext.last;
  A.stopMusic(0);
  run(ctx, 12, 0.1);
  assert.strictEqual(A._stats.nodes, 0, 'music voices should all be released');
  assert.strictEqual(ctx.sources.length, 0, 'stopped players take their LFOs with them');

  let before = ctx.sources.length;
  for (let i = 0; i < 500; i++) {
    A.sfx('hit', { vol: 0.9, pitch: 1 + (i % 5) * 0.05, pan: (i % 3) - 1 });
    ctx.advance(0.002);
  }
  const voices = ctx.sources.length - before + 0;
  assert.ok(A._stats.nodes > 0);
  assert.ok(voices <= 2 * 41, `500 calls in a second started ${voices} voices`);
  run(ctx, 3, 0.1);
  assert.strictEqual(A._stats.nodes, 0, 'every effect node must be disconnected again');

  const cap = ctx.nodes.length;
  for (let round = 0; round < 4; round++) for (const id of SFX) A.sfx(id);
  assert.ok(A._state.sfxLive.length <= 28, `${A._state.sfxLive.length} effects at once`);
  assert.ok(ctx.nodes.length - cap < 600, 'the voice cap bounds the work per frame');
  run(ctx, 8, 0.1);
  assert.strictEqual(A._stats.nodes, 0);
  assert.strictEqual(ctx.sources.length, 0, 'nothing is left sounding');
});

test('every effect and bed builds a valid graph', () => {
  const ctx = FakeAudioContext.last;
  for (const id of SFX) {
    const n = ctx.sources.length;
    A.sfx(id, { vol: 0.7, pitch: 0.8, pan: 0.5 });
    assert.ok(ctx.sources.length > n, id + ' should make sound');
    const end = A._state.sfxLive[A._state.sfxLive.length - 1] - ctx.currentTime;
    assert.ok(end > 0.01 && end < 6, `${id} lasts ${end.toFixed(2)}s`);
    run(ctx, 6, 0.5);
  }
  assert.strictEqual(A._stats.nodes, 0);
  // hostile options must neither throw nor put a non-finite number on an AudioParam
  warnings.length = 0;
  for (const opts of [{ pitch: 0.01 }, { pitch: 99, vol: 99 }, { vol: NaN, pitch: -1, pan: 9 }, { vol: 'loud', pitch: 'high', pan: 'left' }, null, 7]) {
    for (const id of SFX) A.sfx(id, opts);
    run(ctx, 6, 0.5);
  }
  assert.deepStrictEqual(warnings, []);
  assert.strictEqual(A._stats.nodes, 0);
  for (const id of AMBIENCE) {
    A.ambience(id);
    assert.strictEqual(A._state.bed.id, id);
    assert.ok(A._state.bed.sources.length >= 1, id + ' needs a continuous layer');
    run(ctx, 6, 0.05);
  }
  A.ambience(null);
  assert.strictEqual(A._state.bed, null);
  run(ctx, 8, 0.5);
  assert.strictEqual(A._stats.nodes, 0);
  assert.strictEqual(ctx.sources.length, 0, 'beds stop their noise loops when they are replaced');
});

test('every track and jingle schedules cleanly from start to loop', () => {
  const ctx = FakeAudioContext.last;
  for (const id of TRACKS) {
    A.music(id, { fade: 0 });
    const song = A._defs.music[id];
    const started = run(ctx, song.seconds + 3, 0.1);
    assert.ok(started.length > song.seconds * 2, `${id} scheduled ${started.length} voices`);
    assert.ok(A._state.player.pos >= song.loopIndex, id + ' should have looped');
  }
  A.stopMusic(0);
  for (const id of Object.keys(JINGLES)) {
    A.jingle(id);
    assert.ok(run(ctx, 8, 0.1).length >= 8, id);
  }
  run(ctx, 6, 0.1);
  assert.strictEqual(A._state.jingles.length, 0, 'finished jingles are disposed');
  assert.strictEqual(A._stats.nodes, 0);
});

// ------------------------------------------------------------------ persistence across loads

test('init loads saved settings and survives broken storage', () => {
  delete globalThis.AudioContext;
  store.set('lamplighter.audio', JSON.stringify({ master: 0.5, music: 2, sfx: 'x', muted: true }));
  let B = load();
  B.init();
  assert.deepStrictEqual(['master', 'music', 'sfx'].map(B.getVolume), [0.5, 1, 0.8]);
  assert.strictEqual(B.muted, true);

  store.set('lamplighter.audio', '{not json');
  B = load();
  B.init();
  assert.deepStrictEqual(['master', 'music', 'sfx'].map(B.getVolume), [0.8, 0.7, 0.8]);

  globalThis.localStorage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  B = load();
  B.init();
  B.setVolume('music', 0.3);
  assert.strictEqual(B.getVolume('music'), 0.3);
  assert.strictEqual(B.toggleMute(), true);
});
