(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const A = G.audio;
  if (!A || !A._defs) return;

  // The Last Lamplighter - score.
  //
  // NOTATION (read it like a lead sheet)
  //   A voice is a string of bars separated by "|". The tokens of a bar share the bar
  //   equally, so in 3/4  "F#4 - A4"  is half note + quarter and  "E4"  is a dotted half.
  //   The number of tokens must divide the meter's numerator or be a multiple of it.
  //     F#4 Bb3 C5      a note (scientific pitch, C4 = middle C)
  //     -               hold: lengthens the previous note (ties across groups and barlines)
  //     .               rest
  //     [A4 B4]         a group shares one slot: two eighths in a quarter slot, [A4 - - B4] is dotted
  //     D3+A3+F#4       several notes at once
  //     !  ?  ^         suffixes: accent, ghost (soft), staccato           e.g.  A4!  h?  D5^
  //     pp p mp mf f ff dynamics from here on (each section starts mf)
  //     %  %2  %4       repeat the previous bar / 2 bars / 4 bars
  //     $name  $name+12 insert a phrase, optionally transposed by semitones
  //   Lead-sheet helpers, resolved against the section's "chords" line (same bar rules,
  //   e.g.  "D | Gmaj7 | Bm7 | Asus4 - A | D/F#"):
  //     1 3 5 7 8 10 .. chord degrees above the root (8 = octave, 10 = third above that);
  //                     5, 3' shift an octave down/up; 0 is the bass note of a slash chord
  //     *               the whole chord in close position inside the voice's octave window
  //                     (major-seventh chords leave the root to the bass)
  //   Kit voices use one letter per drum (see DRUMS in engine.js):
  //     k kick  d frame drum  s snare  r rim  h/o closed/open hat  x shaker  j tambourine
  //     u/t/l toms  b boom  c crash  w/v water drips  q wood block  g tick  z clap
  //
  // TRACK   { id, title, key, meter, bpm, swing, gain, delay: { beats, fb }, voices, phrases, sections, order, loop }
  //         bpm counts quarter notes, or dotted quarters in 6/8, 9/8 and 12/8. swing delays every
  //         off-beat eighth by that fraction of an eighth. gain is the loudness trim found by measurement.
  //         loop names the section the track returns to after its last one (default: the first).
  // VOICE   { patch | kit: true, vol, pan, rev, dly, oct, base, strum }
  //         patch is a name from PATCHES in engine.js or { base: name, ...overrides }; rev/dly are send
  //         levels; base (e.g. 'C3') is where degree 1 sits: the first such root at or above it.
  // SECTION { chords, <voice>: '...', bpm, transpose, like }
  //         like: 'A' inherits another section; give a voice null to drop it.

  const PATCHES = A._lib.PATCHES;
  const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const DYN = { ppp: 0.3, pp: 0.4, p: 0.52, mp: 0.66, mf: 0.8, f: 0.94, ff: 1.08 };
  const NOTE = /^([A-G])([#b]?)(\d)([!?^]*)$/;
  const DEGREE = /^(\d{1,2})([',]*)([!?^]*)$/;
  const HIT = /^([a-z])([!?^]*)$/;
  const CHORD = /^([A-G][#b]?)([a-z0-9]*)(?:\/([A-G][#b]?))?$/;
  const RESERVED = { like: 1, bpm: 1, chords: 1, transpose: 1 };
  // [third, fifth, seventh, ninth] in semitones above the root
  const QUALITY = {
    '': [4, 7], m: [3, 7], 5: [7, 7], sus4: [5, 7], sus2: [2, 7], dim: [3, 6], aug: [4, 8],
    6: [4, 7, 9], m6: [3, 7, 9], 7: [4, 7, 10], maj7: [4, 7, 11], m7: [3, 7, 10], '7sus4': [5, 7, 10],
    m7b5: [3, 6, 10], dim7: [3, 6, 9], mmaj7: [3, 7, 11],
    add9: [4, 7, null, 14], madd9: [3, 7, null, 14], 9: [4, 7, 10, 14], maj9: [4, 7, 11, 14], m9: [3, 7, 10, 14]
  };

  const errors = (A._errors = []);
  const phrases = (A._phrases = {});

  function fail(where, msg) { throw new Error(where + ': ' + msg); }

  function pitchClass(name) {
    return (SEMI[name[0]] + (name[1] === '#' ? 1 : name[1] === 'b' ? 11 : 0)) % 12;
  }

  function midiOf(name) {
    const m = NOTE.exec(name);
    if (!m) throw new Error('bad pitch ' + name);
    return 12 * (+m[3] + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  }

  function suffix(s) {
    let vf = 1;
    if (s.indexOf('!') >= 0) vf = 1.28;
    if (s.indexOf('?') >= 0) vf = 0.55;
    return { vf: vf, st: s.indexOf('^') >= 0 };
  }

  function lex(src, lib, shift, depth, out, where) {
    const raw = String(src).replace(/([|\[\]])/g, ' $1 ').trim().split(/\s+/);
    for (let i = 0; i < raw.length; i++) {
      const s = raw[i];
      if (s[0] === '$') {
        const m = /^\$(\w+?)([+-]\d+)?$/.exec(s);
        if (!m || lib[m[1]] == null) fail(where, 'unknown phrase ' + s);
        if (depth > 8) fail(where, 'phrase recursion ' + s);
        lex(lib[m[1]], lib, shift + (+m[2] || 0), depth + 1, out, where);
      } else if (s) {
        out.push({ s: s, shift: shift });
      }
    }
    return out;
  }

  function parseToken(tok, mode, where) {
    const s = tok.s;
    if (s === '-') return { hold: true };
    if (s === '.') return { rest: true };
    if (mode === 'chord') {
      const m = CHORD.exec(s);
      if (!m || !QUALITY[m[2]]) fail(where, 'bad chord "' + s + '"');
      const root = (pitchClass(m[1]) + tok.shift + 120) % 12;
      return { chord: { name: s, root: root, q: QUALITY[m[2]], bass: m[3] ? (pitchClass(m[3]) + tok.shift + 120) % 12 : root } };
    }
    if (DYN[s]) return { dyn: DYN[s] };
    const notes = s.split('+').map(function (part) {
      let m;
      if (mode === 'kit') {
        m = HIT.exec(part);
        if (!m || !A._lib.DRUMS[m[1]]) fail(where, 'bad drum "' + part + '"');
        return Object.assign({ k: m[1] }, suffix(m[2]));
      }
      if (part[0] === '*') return Object.assign({ all: true }, suffix(part.slice(1)));
      if ((m = NOTE.exec(part))) return Object.assign({ m: midiOf(part.replace(/[!?^]+$/, '')) + tok.shift }, suffix(m[4]));
      if ((m = DEGREE.exec(part))) {
        let oct = 0;
        for (let i = 0; i < m[2].length; i++) oct += m[2][i] === "'" ? 12 : -12;
        return Object.assign({ deg: +m[1], oct: oct }, suffix(m[3]));
      }
      return fail(where, 'bad token "' + part + '"');
    });
    return { notes: notes };
  }

  // -> array of bars; a bar is an array of slots ({notes}|{rest}|{hold}|{dyn}|{g: [...]})
  function parseBars(src, mode, lib, where) {
    const toks = lex(src, lib, 0, 0, [], where), bars = [], stack = [];
    let cur = [];
    function close() {
      if (stack.length) fail(where, 'unclosed [ in bar ' + (bars.length + 1));
      if (!cur.length) return;
      const rep = cur.length === 1 && cur[0].rep;
      if (rep) {
        if (bars.length < rep) fail(where, 'nothing to repeat at bar ' + (bars.length + 1));
        const from = bars.length - rep;
        for (let i = 0; i < rep; i++) bars.push(bars[from + i]);
      } else {
        bars.push(cur);
      }
      cur = [];
    }
    for (let i = 0; i < toks.length; i++) {
      const s = toks[i].s, into = stack.length ? stack[stack.length - 1].g : cur;
      if (s === '|') close();
      else if (s === '[') {
        const g = { g: [] };
        into.push(g);
        stack.push(g);
      } else if (s === ']') {
        if (!stack.pop()) fail(where, 'stray ] in bar ' + (bars.length + 1));
      } else if (/^%\d*$/.test(s)) {
        if (cur.length || stack.length) fail(where, '% must stand alone in bar ' + (bars.length + 1));
        cur.push({ rep: +s.slice(1) || 1 });
      } else {
        into.push(parseToken(toks[i], mode, where + ' bar ' + (bars.length + 1)));
      }
    }
    close();
    return bars;
  }

  function slotCount(slots) {
    let n = 0;
    for (let i = 0; i < slots.length; i++) if (!slots[i].dyn) n++;
    return n;
  }

  function walk(slots, t0, len, st, out) {
    const each = len / slotCount(slots);
    let t = t0;
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (s.dyn) {
        st.vel = s.dyn;
        continue;
      }
      if (s.g) walk(s.g, t, each, st, out);
      else if (s.hold) {
        if (st.last) for (let j = 0; j < st.last.length; j++) st.last[j].d += each;
      } else if (s.rest) st.last = null;
      else if (s.chord) {
        st.last = [{ t: t, d: each, chord: s.chord }];
        out.push(st.last[0]);
      } else {
        st.last = s.notes.map(function (n) {
          const e = { t: t, d: each, vel: Math.min(1.3, st.vel * n.vf), st: n.st };
          if (n.k) e.k = n.k;
          else if (n.all) e.all = true;
          else if (n.deg != null) {
            e.deg = n.deg;
            e.oct = n.oct;
          } else e.m = n.m;
          out.push(e);
          return e;
        });
      }
      t += each;
    }
  }

  function walkBars(bars, grid, where) {
    const out = [], st = { vel: DYN.mf, last: null };
    for (let b = 0; b < bars.length; b++) {
      const n = slotCount(bars[b]);
      if (!n || (grid % n !== 0 && n % grid !== 0)) fail(where, 'bar ' + (b + 1) + ' has ' + n + ' slots in a ' + grid + '-step bar');
      walk(bars[b], b * grid, grid, st, out);
    }
    return out;
  }

  function chordAt(line, t) {
    let found = null;
    for (let i = 0; i < line.length; i++) {
      if (line[i].t <= t + 1e-6 && t < line[i].t + line[i].d - 1e-6) found = line[i].chord;
    }
    return found;
  }

  function degreeOf(ch, n) {
    let up = 0;
    while (n > 7) {
      n -= 7;
      up += 12;
    }
    const q = ch.q;
    const iv = n === 1 ? 0 : n === 2 ? 2 : n === 3 ? q[0] : n === 4 ? 5 : n === 5 ? q[1] : n === 6 ? 9 : q[2] != null ? q[2] : 12;
    return iv + up;
  }

  function above(base, pc) { return base + ((((pc - base) % 12) + 12) % 12); }

  // Close position inside [base, base + 11]. Major-seventh chords are voiced rootless (the bass
  // has the root) so the root never lands a semitone above the seventh.
  function voicing(ch, base) {
    const ivs = ch.q[2] === 11 ? [ch.q[0], ch.q[1], 11] : [0, ch.q[0], ch.q[1]];
    if (ch.q[2] != null && ch.q[2] !== 11) ivs.push(ch.q[2]);
    if (ch.q[3] != null) ivs.push(ch.q[3]);
    const seen = {}, out = [];
    ivs.forEach(function (iv) {
      const m = above(base, ch.root + iv);
      if (!seen[m]) {
        seen[m] = true;
        out.push(m);
      }
    });
    return out.sort(function (a, b) { return a - b; });
  }

  function compile(def) {
    const id = def.id, mm = /^(\d+)\/(\d+)$/.exec(def.meter || '4/4');
    if (!mm) fail(id, 'bad meter');
    const grid = +mm[1], den = +mm[2];
    const beats = den === 8 && grid % 3 === 0 && grid > 3 ? grid / 3 : (grid * 4) / den;
    const lib = Object.assign({}, phrases, def.phrases);
    const names = Object.keys(def.voices);
    const voices = names.map(function (n) {
      const v = def.voices[n];
      const spec = typeof v.patch === 'string' ? { base: v.patch } : v.patch || {};
      if (!v.kit && !PATCHES[spec.base]) fail(id + '/' + n, 'unknown patch ' + spec.base);
      return {
        name: n, kit: !!v.kit, patch: v.kit ? {} : Object.assign({}, PATCHES[spec.base], spec),
        vol: v.vol == null ? 0.8 : v.vol, pan: v.pan || 0, rev: v.rev || 0, dly: v.dly || 0,
        oct: v.oct || 0, base: midiOf(v.base || 'C3'), strum: v.strum || 0
      };
    });

    function resolve(name, seen) {
      const s = def.sections[name];
      if (!s) fail(id, 'unknown section ' + name);
      if (!s.like) return s;
      if (seen.indexOf(name) >= 0) fail(id, 'circular like: ' + name);
      return Object.assign({}, resolve(s.like, seen.concat(name)), s);
    }

    function build(name) {
      const raw = resolve(name, []), where = id + '/' + name;
      const stepSec = ((60 / (raw.bpm || def.bpm)) * beats) / grid;
      const tr = raw.transpose || 0;
      Object.keys(raw).forEach(function (k) {
        if (!RESERVED[k] && names.indexOf(k) < 0) fail(where, 'unknown voice "' + k + '"');
      });
      let nbars = 0, line = null;
      if (raw.chords) {
        const cb = parseBars(raw.chords, 'chord', lib, where + '/chords');
        nbars = cb.length;
        line = walkBars(cb, grid, where + '/chords');
        if (tr) line.forEach(function (c) {
          c.chord = { name: c.chord.name, root: (c.chord.root + tr + 120) % 12, q: c.chord.q, bass: (c.chord.bass + tr + 120) % 12 };
        });
      }
      const parts = {}, barsOf = {}, events = [];
      voices.forEach(function (v, vi) {
        if (raw[v.name] == null) return;
        const w = where + '/' + v.name;
        const bars = parseBars(raw[v.name], v.kit ? 'kit' : 'note', lib, w);
        if (nbars && bars.length !== nbars) fail(w, bars.length + ' bars, but the section has ' + nbars);
        nbars = bars.length;
        barsOf[v.name] = bars.length;
        const sheet = (parts[v.name] = []);
        walkBars(bars, grid, w).forEach(function (e) {
          const t = swung(e.t) * stepSec;
          if (e.k) {
            sheet.push({ t: e.t, d: e.d, k: e.k, vel: e.vel });
            events.push({ t: t, v: vi, k: e.k, d: 0, vel: e.vel });
            return;
          }
          let ms;
          if (e.all || e.deg != null) {
            const ch = line && chordAt(line, e.t);
            if (!ch) fail(w, 'no chord for a degree at step ' + e.t);
            if (e.all) ms = voicing(ch, v.base);
            else ms = [(e.deg === 0 ? above(v.base, ch.bass) : above(v.base, ch.root) + degreeOf(ch, e.deg)) + e.oct];
          } else {
            ms = [e.m + tr];
          }
          ms.forEach(function (m, i) {
            m += 12 * v.oct;
            sheet.push({ t: e.t, d: e.d, m: m, vel: e.vel });
            events.push({ t: t + i * v.strum, v: vi, m: m, d: e.d * stepSec * (e.st ? 0.45 : 1), vel: e.vel });
          });
        });
      });
      if (!nbars) fail(where, 'empty section');
      events.sort(function (a, b) { return a.t - b.t; });
      return { name: name, bars: nbars, steps: nbars * grid, dur: nbars * grid * stepSec, stepSec: stepSec, events: events, parts: parts, barsOf: barsOf, chords: line };
    }

    // Swing delays every second swing unit (default: off-beat eighths of the grid step).
    const swing = def.swing || 0, unit = def.swingUnit || 0.5;
    function swung(t) {
      if (!swing) return t;
      const k = t / unit, r = Math.round(k);
      return Math.abs(k - r) < 1e-6 && r % 2 === 1 ? t + swing * unit : t;
    }

    const sections = [], index = {};
    const order = def.order.map(function (name) {
      if (index[name] == null) {
        index[name] = sections.length;
        sections.push(build(name));
      }
      return index[name];
    });
    const loopIndex = def.loop ? def.order.indexOf(def.loop) : 0;
    if (loopIndex < 0) fail(id, 'loop section is not in the order');
    let seconds = 0, loopSeconds = 0;
    order.forEach(function (s, i) {
      seconds += sections[s].dur;
      if (i >= loopIndex) loopSeconds += sections[s].dur;
    });
    const d = def.delay || {};
    return {
      id: id, title: def.title || id, key: def.key || '', meter: def.meter || '4/4', bpm: def.bpm, grid: grid,
      gain: def.gain == null ? 1 : def.gain,
      delay: { time: Math.min(1.9, (60 / def.bpm) * (d.beats == null ? 0.75 : d.beats)), fb: d.fb == null ? 0.3 : d.fb },
      voices: voices, sections: sections, order: order, orderNames: def.order.slice(), loopIndex: loopIndex,
      seconds: seconds, loopSeconds: loopSeconds
    };
  }

  function register(kind, def) {
    try {
      const song = compile(def);
      A._defs[kind][def.id] = song;
      if (kind === 'music') {
        A.tracks.push({ id: song.id, title: song.title, key: song.key, meter: song.meter, bpm: song.bpm, seconds: song.seconds });
      }
    } catch (e) {
      errors.push(e.message);
      if (typeof console !== 'undefined' && console.error) console.error('[audio] ' + e.message);
    }
  }

  function track(def) { register('music', def); }
  function jingle(def) { register('jingle', def); }

  A._compile = compile;

  // ------------------------------------------------------------------ leitmotifs
  // "Lamplighter's Lullaby" - D major, 3/4, four bars per phrase (the 4th phrase repeats the 2nd).
  phrases.L1 = 'F#4 - A4 | B4 - A4 | F#4 E4 D4 | E4 |';
  phrases.L2 = 'F#4 - A4 | D5 - B4 | A4 F#4 E4 | D4 |';
  phrases.L3 = 'B4 - D5 | E5 - D5 | B4 A4 F#4 | A4 |';
  phrases.LULL = '$L1 $L2 $L3 $L2';
  phrases.LH1 = 'D | G | Bm | A |';
  phrases.LH2 = 'D | G | A - A7 | D |';
  phrases.LH3 = 'Bm | G6 | D/F# | Asus4 - A |';
  // Wren's theme - stacked fifths and a dotted answer. Written to fit the lullaby's harmony bar
  // for bar, so the two can be sung together (title A2, ending III).
  phrases.Wa = 'D4 A4 E5 | F#5 [- E5] D5 | B4 C#5 D5 | E5 [- C#5] A4 |';
  phrases.Wb = 'D4 A4 E5 | G5 [- F#5] D5 | E5 C#5 [B4 C#5] | D5 |';
  phrases.Wc = 'D5 [- C#5] B4 | G4 [- A4] B4 | D5 [C#5 B4] A4 | E5 D5 [C#5 B4] |';
  phrases.Wd = 'D4 A4 E5 | G5 [- F#5] D5 | E5 [F#5 E5] C#5 | D5 |';
  phrases.WREN = '$Wa $Wb $Wc $Wd';

  // ------------------------------------------------------------------ 1. title
  track({
    id: 'title', title: 'The Last Lamplighter', key: 'D major', meter: '3/4', bpm: 84, gain: 1.2,
    delay: { beats: 1, fb: 0.25 },
    voices: {
      box: { patch: 'musicbox', vol: 0.9, pan: 0.1, rev: 0.4, dly: 0.2, oct: 1 },
      flute: { patch: 'flute', vol: 0.75, pan: -0.1, rev: 0.35, dly: 0.12 },
      lead: { patch: 'pulse25', vol: 0.72, pan: 0.12, rev: 0.3, dly: 0.15 },
      strings: { patch: 'strings', vol: 0.7, pan: -0.3, rev: 0.4 },
      harp: { patch: 'harp', vol: 0.7, pan: 0.3, rev: 0.3, base: 'G2' },
      pad: { patch: 'pad', vol: 0.5, rev: 0.45, base: 'A3' },
      bass: { patch: 'bass', vol: 0.6, base: 'A1' },
      drums: { kit: true, vol: 0.8, rev: 0.2 }
    },
    sections: {
      // a music box alone in the dark: the first half of the lullaby
      intro: {
        bpm: 76,
        chords: '$LH1 $LH2',
        box: 'f $L1 $L2',
        harp: 'mp . | . | . | . | 1 5 8 | 1 5 8 | 1 5 7 | [1 5] [8 10] 12',
        pad: 'p . | . | . | . | . | . | * | *'
      },
      // the whole lullaby, in bloom; the strings already hint at Wren (bar 8)
      A: {
        chords: '$LH1 $LH2 $LH3 $LH2',
        flute: 'mp $L1+12 mf $L2+12 f $L3+12 mf $L2+12',
        box: 'p . | . | . | . | . | . | . | . | mp $L3 $L2',
        strings: 'mp A3 - - | D4 - - | D4 - B3 | C#4 E4 A4 | A4 - F#4 | G4 - - | C#4 D4 C#4 | D4 A4 E5 | D5 - B4 | G4 - B4 | F#4 - D4 | D4 - C#4 | A3 - D4 | B3 - D4 | C#4 D4 C#4 | D4',
        harp: 'mp [1 5] [8 10] [8 5] | % | % | [1 5] [8 10] [12 10] | [1 5] [8 10] [8 5] | % | [1 5] [7 10] [7 5] | [1 5] [8 10] [12 10] | [1 5] [8 10] [8 5] | % | [0 5] [8 10] [8 5] | [1 5] [8 10] [8 10] | [1 5] [8 10] [8 5] | % | [1 5] [7 10] [7 5] | [1 5] [8 10] 12',
        pad: 'p * | * | * | * | * | * | * | * | * | * | * | * - * | * | * | * | *',
        bass: 'mp 1 | 1 | 1 | 1 - 5 | 1 | 1 | 1 - 5 | D2 - C#2 | 1 | 1 | 0 | 1 | 1 | 1 | 1 - 5 | 1'
      },
      // Wren's theme
      B: {
        bpm: 92,
        chords: 'D | Gmaj7 | Bm | A | D | G | A7 | D | Bm | Em7 | D/F# | Asus4 - A | D | G | A7 | D',
        lead: 'mf $WREN',
        strings: 'mp A3 - - | B3 - - | D4 - - | C#4 - E4 | A3 - - | B3 - D4 | G4 - - | F#4 A4 D5 | D4 - F#4 | G4 - - | D4 - - | E4 - - | A3 - - | B3 - D4 | G4 - - | F#4',
        box: 'p . | . | . | . | . | . | . | F#4 - A4 | . | . | . | . | . | . | . | F#4 - A4',
        harp: 'mf [1 5] [8 10] [12 10] | % | % | % | % | % | [1 5] [7 10] [12 10] | [1 5] [8 10] [12 15] | [1 5] [8 10] [12 10] | [1 5] [7 10] [12 10] | [0 5] [8 10] [12 10] | [1 5] [8 10] [8 10] | [1 5] [8 10] [12 10] | % | [1 5] [7 10] [12 10] | [1 5] [8 10] [12 15]',
        pad: 'mp * | * | * | * | * | * | * | * | * | * | * | * - * | * | * | * | *',
        bass: 'mf 1 [- 1] 5 | 1 - 5 | 1 [- 1] 5 | 1 - 3 | 1 [- 1] 5 | 1 - 5 | 1 [- 1] 5 | D2 - C#2 | 1 [- 1] 5 | 1 - 5 | 0 | 1 - 1 | 1 [- 1] 5 | 1 - 5 | 1 [- 1] 5 | 1',
        drums: 'p d x x | d x [x x] | %2 | %2 | d x x | d [x x] [s? s?] | d x x | d x [x x] | %2 | %2 | d x x | d [s? s?] [s s]'
      },
      // the lullaby's second half with Wren's theme beneath it
      A2: {
        bpm: 88,
        chords: '$LH3 $LH2',
        flute: 'f $L3+12 mf $L2+12',
        lead: 'mp $L3 $L2',
        box: 'mp $L3 $L2',
        strings: 'mf $Wc-12 $Wd-12',
        harp: 'mf [1 5] [8 10] [12 10] | % | [0 5] [8 10] [12 10] | [1 5] [8 10] [8 10] | [1 5] [8 10] [12 10] | % | [1 5] [7 10] [12 10] | [1 5] [8 10] 12',
        pad: 'mp * | * | * | * - * | * | * | * | *',
        bass: 'mf 1 - 5 | 1 - 5 | 0 | 1 - 1 | 1 [- 1] 5 | 1 - 5 | 1 [- 1] 5 | 1',
        drums: 'mp c+b x x | d x [x x] | d x x | d x [x x] | b x x | d x [x x] | d x x | d [s? s?] .'
      },
      out: {
        bpm: 80,
        chords: 'G/D | D | G/D | D',
        box: 'mf . B4 A4 | F#4 | . | .',
        strings: 'mp D4 | D4 | B3 | A3',
        harp: 'mp 0 8 10 | 1 5 10 | 0 8 10 | 1',
        pad: 'mp * | * | p * | *',
        bass: 'mp 0 | 0 | 0 | 0'
      }
    },
    order: ['intro', 'A', 'B', 'A2', 'out']
  });

  // ------------------------------------------------------------------ 2. hearthmere
  track({
    id: 'hearthmere', title: 'Hearthmere at Dusk', key: 'G major', meter: '6/8', bpm: 58, gain: 1.3,
    delay: { beats: 0.667, fb: 0.2 },
    voices: {
      lead: { patch: 'flute', vol: 0.85, pan: 0.05, rev: 0.3, dly: 0.12 },
      fiddle: { patch: 'strings', vol: 0.7, pan: -0.3, rev: 0.35 },
      chime: { patch: 'glock', vol: 0.5, pan: 0.35, rev: 0.4, dly: 0.2, oct: 1 },
      lute: { patch: 'lute', vol: 0.8, pan: 0.25, rev: 0.25, base: 'G2' },
      bass: { patch: 'bass', vol: 0.65, base: 'C2' },
      perc: { kit: true, vol: 0.9, rev: 0.15 }
    },
    sections: {
      intro: {
        chords: 'G | G',
        lute: 'mp 1 5 8 10 8 5 | %',
        perc: 'p d . x r . x | %'
      },
      A: {
        chords: 'G | Em7 | C | G/B | Em | G/D | C D | D',
        lead: 'mf B4 - D5 G5 - D5 | E5 - - D5 - B4 | C5 - D5 E5 - G5 | D5 - - B4 - G4 | E5 - G5 F#5 - E5 | D5 - B4 G4 - B4 | C5 - E5 D5 - B4 | A4',
        lute: 'mp 1 5 8 10 8 5 | % | % | 0 5 8 10 8 5 | 1 5 8 10 8 5 | 0 8 10 12 10 8 | 1 5 8 1 5 8 | 1 5 8 10 8 5',
        bass: 'mp 1 - - 5 - - | % | % | 0 - - 0 - - | 1 - - 5 - - | 0 - - 0 - - | 1 - - 1 - - | 1 - - 5 - -',
        perc: 'p d . x r . x | d . x r x x | %2 | %2 | %2'
      },
      A2: {
        like: 'A',
        chords: 'G | Em7 | C | G/B | Em | G/D | C D7 | G',
        lead: 'mf B4 - D5 G5 - D5 | E5 - - D5 - B4 | C5 - D5 E5 - G5 | D5 - - B4 - G4 | E5 - G5 F#5 - E5 | D5 - B4 G4 - B4 | C5 - E5 D5 - A4 | G4',
        fiddle: 'mp G4 B4 | G4 | E4 G4 | G4 D4 | B4 | B4 - G4 D4 - - | E4 F#4 | B3',
        lute: 'mp 1 5 8 10 12 10 | % | % | 0 5 8 10 8 5 | 1 5 8 10 12 10 | 0 8 10 12 10 8 | 1 5 8 1 5 8 | 1 5 8 10 8 5',
        perc: 'p d . x r . j | d . x r x x | %2 | %2 | %2'
      },
      B: {
        chords: 'C | G/B | Am7 | D | Em | C | Am7 D7 | G',
        lead: 'mf E5 G5 | F#5 - E5 D5 - - | C5 E5 | D5 - C5 B4 - A4 | G4 - B4 E5 - B4 | C5 - E5 G5 - E5 | A4 - C5 F#4 - A4 | G4',
        lute: 'mp 1 8 10 12 10 8 | 0 8 10 12 10 8 | 1 8 10 12 10 8 | % | % | % | 1 5 8 1 5 8 | 1 5 8 10 8 5',
        bass: 'mp 1 - - - - 5 | 0 - - - - 0 | 1 - - - - 5 | % | % | % | 1 - - 1 - - | 1 - - 5 - -',
        perc: 'p d . x r . x | d . x r x x | %2 | %2 | %2'
      },
      B2: {
        like: 'B',
        fiddle: 'mp C5 E5 | D5 - C5 B4 - - | A4 C5 | F#4 | E4 - G4 B4 - G4 | E4 - G4 C5 - G4 | E4 D4 | B3',
        chime: 'p E5 G5 | F#5 - E5 D5 - - | C5 E5 | D5 | . | . | . | . . . D5 G5 B5',
        perc: 'p d . x r . j | d x x r x x | %2 | %2 | %2'
      }
    },
    order: ['intro', 'A', 'A2', 'B', 'B2'],
    loop: 'A'
  });

  // ------------------------------------------------------------------ 3. woods
  track({
    id: 'woods', title: 'Mossgate by Firefly', key: 'A dorian', meter: '4/4', bpm: 100, swing: 0.1, gain: 1.3,
    delay: { beats: 0.75, fb: 0.35 },
    voices: {
      arp: { patch: 'glock', vol: 0.5, pan: -0.25, rev: 0.4, dly: 0.3, base: 'D4' },
      lead: { patch: { base: 'pulse25', a: 0.02, r: 0.16 }, vol: 0.85, pan: 0.1, rev: 0.4, dly: 0.25 },
      alto: { patch: 'flute', vol: 0.55, pan: -0.1, rev: 0.45 },
      fly: { patch: 'glock', vol: 0.5, pan: 0.45, rev: 0.5, dly: 0.55 },
      pad: { patch: 'pad', vol: 0.5, rev: 0.5, base: 'E3' },
      bass: { patch: 'sub', vol: 0.6, base: 'A1' },
      perc: { kit: true, vol: 0.6, rev: 0.25 }
    },
    phrases: {
      TW: '1 5 7 5 10 5 7 5',
      TB: '1 5 8 10 12 10 8 5'
    },
    sections: {
      intro: {
        chords: 'Am7 | D | Am7 | D',
        arp: 'mf $TW | % | % | %',
        pad: 'p . | . | * | *',
        fly: 'p . | . . . [. E6] | . | . [. A6] . .'
      },
      A: {
        chords: 'Am7 | D | Am7 | D | G | D/F# | Am7 | Em7',
        lead: 'mp [A4 C5] [E5 F#5] E5 - | . [D5 E5] F#5 [E5 D5] | C5 [- B4] A4 - | . . [F#4 A4] D5 | [B4 D5] [G5 F#5] D5 - | . [A4 D5] F#5 [E5 D5] | E5 [- D5] C5 [B4 A4] | B4 - - .',
        arp: 'mp $TW | % | % | % | % | % | % | %',
        pad: 'p * | * | * | * | * | * | * | *',
        bass: 'mp 1 - - [. 5] | 1 | %2 | 1 - - [. 5] | 0 | 1 - - [. 5] | 1',
        fly: 'p . | . | . | [. B6] . . . | . | . | . | . . [. E6] [. A6]'
      },
      A2: {
        like: 'A',
        chords: 'Am7 | D | Am7 | D | G | D/F# | Am7 | Am7',
        lead: 'mp [A4 C5] [E5 F#5] E5 - | . [D5 E5] F#5 [E5 D5] | C5 [- B4] A4 - | . . [F#4 A4] D5 | [B4 D5] [G5 F#5] D5 - | . [A4 D5] F#5 [E5 D5] | E5 [- D5] C5 [B4 G4] | A4 - - .',
        alto: 'p E4 | F#4 | E4 | D4 F#4 | G4 | A4 | G4 E4 | E4 - - .',
        arp: 'mp $TW | % | % | 1 5 7 5 10 5 [7 10] [12 10] | $TW | % | % | 1 5 7 5 10 5 [7 10] [12 10]',
        perc: 'pp . x . [x x] | . x . x | %2 | %2 | %2',
        fly: 'p . | . | . | . . . [. D6] | . | . | . | [. A6] . [. E6] .'
      },
      B: {
        chords: 'Cmaj7 | D/C | Bm7 | Em7 | Cmaj7 | D | Em7 | Em7',
        lead: 'mf G5 - E5 [- D5] | F#5 - - [E5 D5] | D5 - B4 [- A4] | B4 - - . | [C5 E5] [G5 B5] A5 - | F#5 - A5 [- F#5] | G5 [- F#5] E5 [D5 B4] | E5 - - .',
        alto: 'p E4 G4 | A4 | F#4 | G4 - - . | E4 G4 | A4 D5 | B4 G4 | G4 - - .',
        arp: 'mp $TB | % | % | % | % | % | % | %',
        pad: 'p * | * | * | * | * | * | * | *',
        bass: 'mp 1 | 0 | 1 | 1 - - [. 5] | 1 | 1 | 1 | 1 - [. 1] 5',
        perc: 'p d x . [x x] | . x d x | %2 | %2 | %2',
        fly: 'p . | . | . | . . [. F#6] . | . | . | . | . [. B6] . .'
      }
    },
    order: ['intro', 'A', 'A2', 'B', 'A2'],
    loop: 'A'
  });

  // ------------------------------------------------------------------ 4. athenaeum
  track({
    id: 'athenaeum', title: 'The Overgrown Athenaeum', key: 'C minor', meter: '5/4', bpm: 88, gain: 1.55,
    delay: { beats: 1.5, fb: 0.35 },
    voices: {
      pizz: { patch: 'pizz', vol: 0.75, pan: -0.2, rev: 0.35, dly: 0.25, base: 'F2' },
      lead: { patch: 'flute', vol: 0.8, pan: 0.1, rev: 0.5, dly: 0.25 },
      bell: { patch: 'bell', vol: 0.55, pan: 0.3, rev: 0.6, dly: 0.4 },
      strings: { patch: 'strings', vol: 0.4, pan: -0.1, rev: 0.5, base: 'G3' },
      drone: { patch: 'organ', vol: 0.6, rev: 0.4, base: 'G1' },
      perc: { kit: true, vol: 0.7, rev: 0.4 }
    },
    phrases: { OST: '1 5 10 9 10 5 8 5 7 5', OS2: '1 5 10 12 10 5 8 5 10 5' },
    sections: {
      A1: {
        chords: 'Cm7 | Cm7 | Abmaj7 | Gm7',
        pizz: 'mf $OST | % | % | %',
        drone: 'p 1+5 | - | 1+5 | 1+5',
        bell: 'mp G5 . . . . | . . . Eb5 . | . | D5 . . . .',
        perc: 'p l . . g . | % | % | %'
      },
      A2: {
        chords: 'Cm7 | Cm7 | Abmaj7 | Abmaj7 | Fm7 | Fm7 | Gm7 | Gm7',
        lead: 'mp G4 - - C5 D5 | Eb5 - - D5 C5 | C5 - - Ab4 Bb4 | C5 - - - . | Ab4 - - C5 Eb5 | F5 - - Eb5 C5 | D5 - - Bb4 C5 | D5 - - - .',
        pizz: 'mp $OST | % | % | % | % | % | % | %',
        drone: 'pp 1+5 | - | 1+5 | - | 1+5 | - | 1+5 | -',
        bell: 'p . | . . . G5 . | . | . . . Eb5 . | . | . . . C6 . | . | . . . D5 .',
        perc: 'p l . . g . | % | % | % | % | % | % | %'
      },
      B: {
        chords: 'Eb | Bb | Cm7 | Abmaj7 | Fm7 | Gsus4 | G | G',
        lead: 'mf Bb4 - - Eb5 G5 | F5 - - D5 Bb4 | Eb5 - - D5 C5 | Bb4 - - C5 - | Ab4 - - C5 F5 | G5 - - F5 D5 | B4 - - D5 G5 | F5 - - D5 .',
        strings: 'p * | * | * | * | * | * | * | *',
        pizz: 'mp $OS2 | % | % | % | % | % | % | %',
        drone: 'pp 1+5 | 1+5 | 1+5 | 1+5 | 1+5 | 1+5 | 1+5 | -',
        bell: 'p . | . . . F5 . | . | . . . Eb5 . | . | . . . D5 . | . | G5 . . D5 .',
        perc: 'p l q . g . | % | % | % | % | % | % | l q . g g'
      },
      A3: {
        like: 'A2',
        chords: 'Cm7 | Cm7 | Ab | Ab | Fm7 | Fm7 | Gm7 | Gm7',
        lead: 'mp G4 - - C5 D5 | Eb5 - - D5 C5 | C5 - - Ab4 Bb4 | C5 - - - . | Ab4 - - C5 Eb5 | F5 - - G5 Ab5 | G5 - - F5 D5 | C5 - - - .',
        strings: 'pp * | * | * | * | * | * | * | *'
      }
    },
    order: ['A1', 'A2', 'B', 'A3']
  });

  // ------------------------------------------------------------------ 5. shore
  track({
    id: 'shore', title: 'Glimmermere', key: 'Eb major', meter: '9/8', bpm: 50, gain: 1.58,
    delay: { beats: 1, fb: 0.4 },
    voices: {
      harp: { patch: { base: 'harp', d: 1.5 }, vol: 0.9, pan: -0.2, rev: 0.5, dly: 0.15, base: 'Ab2' },
      flute: { patch: 'flute', vol: 0.85, pan: 0.15, rev: 0.6, dly: 0.3 },
      box: { patch: 'musicbox', vol: 0.6, pan: 0.4, rev: 0.75, dly: 0.45, oct: 1 },
      pad: { patch: 'pad', vol: 0.7, rev: 0.6, base: 'Bb3' },
      bass: { patch: 'sub', vol: 0.6, base: 'Ab1' }
    },
    phrases: {
      H1: '1 5 8 9 10 12 14 - -',
      H2: '. . 12 10 9 8 5 - -',
      H3: '1 5 8 10 - - . . .'
    },
    sections: {
      intro: {
        chords: 'Ebadd9 | Ebadd9',
        harp: 'p $H1 | $H2',
        pad: 'pp * | -'
      },
      A: {
        chords: 'Ebadd9 | Ebadd9 | Abmaj7 | Abm | Eb/G | Cm7 | Abmaj7 | Bbsus4 - Bb',
        flute: 'mp . Bb4 - | G5 - F5 | Eb5 | . Cb5 Bb4 | - - Eb5 | D5 - C5 | Bb4 - C5 | Eb5 - D5',
        harp: 'p $H1 | $H2 | $H1 | $H2 | $H1 | $H2 | $H1 | $H1',
        pad: 'pp * | * | * | * | * | * | * | * - *',
        bass: 'pp 1 | - | 1 | 1 | 0 | 1 | 1 | 1'
      },
      // the lullaby, far across the water
      B: {
        chords: 'Eb | Ab | Cm7 | Bb | Cm7 | Abm6 | Eb/Bb | Bb7sus4',
        box: 'p G4 - Bb4 | C5 - Bb4 | G4 F4 Eb4 | F4 | . | . | . | .',
        flute: 'mp . | . | . | . | G5 - F5 | Eb5 - Cb5 | Bb4 - Eb5 | F5',
        harp: 'p $H3 | % | % | % | $H1 | $H2 | $H1 | $H2',
        pad: 'pp * | * | * | * | * | * | * | *',
        bass: 'pp 1 | 1 | 1 | 1 | 1 | 1 | 0 | 1'
      },
      A2: {
        chords: 'Ebadd9 | Ebadd9 | Abmaj7 | Abm | Eb/G | Cm7 | Abmaj7 - Bb7 | Ebadd9',
        flute: 'mp . Bb4 - | G5 - F5 | Eb5 | . Cb5 Bb4 | - - Eb5 | G5 - F5 | Eb5 - D5 | Eb5',
        box: 'pp . | . | . | . | . | . | Bb4 G4 F4 | Eb4',
        harp: 'p $H1 | $H2 | $H1 | $H2 | $H1 | $H2 | $H1 | $H2',
        pad: 'pp * | * | * | * | * | * | * - * | *',
        bass: 'pp 1 | - | 1 | 1 | 0 | 1 | 1 - 1 | 1'
      }
    },
    order: ['intro', 'A', 'B', 'A2'],
    loop: 'A'
  });

  // ------------------------------------------------------------------ 6. cloister
  track({
    id: 'cloister', title: 'Cloister of the Drowned Choir', key: 'G aeolian', meter: '4/4', bpm: 63, gain: 1.48,
    delay: { beats: 1.5, fb: 0.3 },
    voices: {
      chant: { patch: { base: 'choir', a: 0.08, r: 0.4, uni: [-4, 4], lp: 2600, gain: 0.21 }, vol: 0.75, pan: 0.05, rev: 0.6 },
      organ: { patch: 'organ', vol: 0.8, pan: -0.25, rev: 0.5 },
      choir: { patch: 'choir', vol: 0.5, rev: 0.6, base: 'D3' },
      bell: { patch: 'bell', vol: 0.4, pan: 0.3, rev: 0.6, dly: 0.3 },
      pedal: { patch: 'sub', vol: 0.55, base: 'G1' },
      drips: { kit: true, vol: 0.9, pan: -0.3, rev: 0.7 }
    },
    sections: {
      intro: {
        chords: 'G5 | G5 | Eb | Gm',
        bell: 'mf G4 . . . | . . D5 . | Bb4 . . . | . . G4 .',
        choir: 'mp * | * | * | *',
        pedal: 'p 1 | - | 1 | 1',
        drips: 'mf . . . w | . v . . | . . w . | . . . [w w?]'
      },
      A: {
        chords: 'Gm | Eb | Cm | D5 | Gm | Eb | Ab | Gm',
        chant: 'mp D4 - G4 A4 | Bb4 - G4 - | C5 - Bb4 G4 | A4 | D5 - C5 Bb4 | G4 - Bb4 - | C5 - Bb4 Ab4 | G4',
        bell: 'mp G4 . . . | . . D5 . | . | D5 . . A4 | G4 . . . | . . Bb4 . | Ab4 . . . | . . G4 .',
        choir: 'p * | * | * | * | * | * | * | *',
        pedal: 'p 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1',
        drips: 'mp . . . w | . v . . | . | . w . [. w] | . . . v | . . w . | . | . v . .'
      },
      B: {
        chords: 'Bb | F/A | Gm | Eb | Bb/D | Eb | Cm7 | D',
        chant: 'mf F4 - Bb4 C5 | D5 - C5 A4 | Bb4 - C5 Bb4 | G4 | F4 - Bb4 D5 | Eb5 - D5 C5 | Bb4 - C5 - | D5',
        organ: 'mp D4 | C4 | D4 - Eb4 D4 | Bb3 | D4 F4 | G4 | Eb4 | F#4',
        bell: 'mp Bb4 . . . | . | D5 . . . | . | F5 . . . | . . Bb4 . | . | D5 . . .',
        choir: 'mp * | * | * | * | * | * | * | *',
        pedal: 'p 1 | 0 | 1 | 1 | 0 | 1 | 1 | 1',
        drips: 'mp . . w . | . | . v . . | . . . w | . | . . v . | . | w . . .'
      },
      A2: {
        like: 'A',
        organ: 'p Bb3 | Bb3 | C4 Eb4 | D4 | Bb3 D4 | Eb4 | Eb4 | D4'
      }
    },
    order: ['intro', 'A', 'B', 'A2'],
    loop: 'A'
  });

  // ------------------------------------------------------------------ 7. heights
  track({
    id: 'heights', title: 'Windscar Heights', key: 'E minor', meter: '4/4', bpm: 138, gain: 1.24,
    delay: { beats: 0.75, fb: 0.25 },
    voices: {
      lead: { patch: 'pulse25', vol: 0.75, pan: 0.08, rev: 0.25, dly: 0.2 },
      brass: { patch: 'brass', vol: 0.6, pan: -0.25, rev: 0.3 },
      arp: { patch: { base: 'lute', d: 0.16 }, vol: 0.7, pan: 0.35, rev: 0.2, base: 'E4' },
      strings: { patch: 'strings', vol: 0.45, pan: -0.1, rev: 0.35, base: 'B3' },
      bass: { patch: 'pbass', vol: 0.55, base: 'A1' },
      drums: { kit: true, vol: 0.68, rev: 0.12 }
    },
    phrases: {
      GAL: '[1 - 1 1] [1 - 1 1] [1 - 1 1] [1 - 8 1]',
      GA2: '[1 - 1 1] [1 - 1 1] [5 - 5 5] [8 - 1 1]',
      ARP: '[1 5 8 5] [10 5 8 5] [1 5 8 5] [10 5 8 5]',
      BEAT: '[k - h h] [s - h h] [k - k h] [s - h h]',
      FILL: '[k - h h] [s - h h] [k - s s] [s s t l]'
    },
    sections: {
      intro: {
        chords: 'Em | Em | C | D',
        bass: 'mf $GAL | % | % | %',
        brass: 'mp . | . | [E4 - - G4] C5 . . | [F#4 - - A4] D5 . .',
        strings: 'p * | - | * | *',
        drums: 'mp [k - h h] [h - h h] [k - h h] [h - h h] | % | $BEAT | $FILL'
      },
      // Wren's theme, squared into 4/4 and turned minor
      A: {
        chords: 'Em | C | D | Bm | Em | Am7 | D - C D | Em | C | Am | Em | D - Bm - | Em | G | D - C D | Em',
        lead: 'f E4 B4 F#5 [- G5] | - - F#5 E5 | C5 D5 E5 [- F#5] | - - D5 B4 | E4 B4 F#5 [- A5] | - - G5 E5 | F#5 [- D5] C5 D5 | E5 | E5 [- D5] C5 - | A4 [- B4] C5 - | E5 [D5 C5] B4 - | F#5 E5 D5 [C5 B4] | E4 B4 F#5 [- B5] | - - A5 G5 | F#5 [- D5] C5 D5 | E5',
        strings: 'mp * | * | * | * | * | * | * - * * | * | * | * | * | * - * - | * | * | * - * * | *',
        bass: 'mf $GAL | % | % | % | % | % | % | % | % | % | % | % | % | % | % | %',
        drums: 'mf [c+k - h h] [s - h h] [k - k h] [s - h h] | $BEAT | % | % | % | % | % | $FILL | $BEAT | % | % | % | % | % | % | $FILL'
      },
      B: {
        chords: 'Am | Em | F | B7 | Am | Em | C - D - | Bsus4 - B -',
        lead: 'mf C5 - E5 A5 | G5 - - [F#5 E5] | A4 - C5 F5 | F#5 - D#5 - | C5 - E5 A5 | B5 - - [A5 G5] | E5 G5 F#5 A5 | B5 - - .',
        arp: 'mp $ARP | % | % | % | % | % | % | %',
        strings: 'mp * | * | * | * | * | * | * - * - | * - * -',
        bass: 'mf 1 1 1 1 1 1 1 1 | % | % | % | % | % | % | %',
        drums: 'mf [c+k h] [h h] [s h] [h h] | [k h] [h k] [s h] [h h] | %2 | %2 | [k h] [h h] [s h] [h h] | [k k] [s s] [t t] [l l]'
      },
      A2: {
        like: 'A',
        brass: 'mf . | [E4 - - G4] C5 . . | . | [D4 - - F#4] B4 . . | . | [E4 - - A4] C5 . . | . | . [E4 - - G4] B4 E5 | G4 [- F#4] E4 - | C4 [- D4] E4 - | G4 [F#4 E4] D4 - | A4 G4 F#4 [E4 D4] | . | [D4 - - G4] B4 . . | . | . [E4 - - G4] B4 E5',
        arp: 'p $ARP | % | % | % | % | % | % | % | % | % | % | % | % | % | % | %',
        bass: 'mf $GA2 | % | % | % | % | % | % | $GAL | $GA2 | % | % | % | % | % | % | $GAL'
      }
    },
    order: ['intro', 'A', 'B', 'A2'],
    loop: 'A'
  });

  // ------------------------------------------------------------------ 8. citadel
  track({
    id: 'citadel', title: 'Solenne, the Dead City', key: 'F minor', meter: '4/4', bpm: 63, gain: 1.68,
    delay: { beats: 1.5, fb: 0.35 },
    voices: {
      brass: { patch: { base: 'brass', uni: [-14, 9] }, vol: 0.8, pan: -0.15, rev: 0.5, dly: 0.2 },
      bell: { patch: 'bell', vol: 0.55, pan: 0.2, rev: 0.6, dly: 0.3 },
      cello: { patch: 'strings', vol: 0.6, pan: 0.25, rev: 0.5 },
      choir: { patch: 'choir', vol: 0.6, rev: 0.6, base: 'F3' },
      drone: { patch: 'organ', vol: 0.7, rev: 0.5, base: 'C2' },
      boom: { kit: true, vol: 0.65, rev: 0.35 }
    },
    sections: {
      // a fanfare that never finishes, over a harmony that no longer agrees with it
      A: {
        chords: 'Fm | Fm | Db | Db | Bbm | Bbm | Csus4 | C',
        brass: 'mf . | [C4 - - C4] F4 - . | . | [C4 - - C4] F4 - G4 | Ab4 | . . [C4 - - C4] F4 | - - G4 Ab4 | G4',
        choir: 'pp * | * | * | * | * | * | * | *',
        drone: 'pp 1+5 | - | 1+5 | - | 1+5 | - | 1+5 | 1+5',
        boom: 'mf b . l . | b . l [. l] | %2 | %2 | b . l . | b . l l'
      },
      // the lullaby as the stones remember it: minor, squared, one note wrong
      B: {
        chords: 'Fm | Bbm | Db | C | Fm | Bbm | Fm/C - Gb - | Fm',
        bell: 'mf Ab4 - - C5 | Db5 - - C5 | Ab4 - G4 F4 | G4 | Ab4 - - C5 | F5 - - Db5 | C5 - Ab4 Gb4 | F4',
        cello: 'p C4 Ab3 | Bb3 F3 | Ab3 F3 | G3 E3 | F3 Ab3 | Bb3 F3 | Ab3 Bb3 | Ab3',
        brass: 'p . | . | . | . | . | . | . | . . [C4 - - C4] F4',
        choir: 'p * | * | * | * | * | * | * - * - | *',
        drone: 'pp 1+5 | 1+5 | 1+5 | 1+5 | 1+5 | 1+5 | 0 - 1 - | 1+5',
        boom: 'mp b . l . | b . l [. l] | %2 | %2 | %2'
      },
      B2: {
        like: 'B',
        chords: 'Db | Eb | Db | C | Fm | Bbm | Fm/C - Gb - | Fm',
        bell: 'mf Db5 - - F5 | G5 - - F5 | Db5 - C5 Ab4 | C5 | Ab4 - - C5 | F5 - - Db5 | C5 - Ab4 Gb4 | F4',
        cello: 'p F3 Ab3 | G3 Bb3 | Ab3 F3 | G3 E3 | F3 Ab3 | Bb3 F3 | Ab3 Bb3 | Ab3',
        brass: 'p . | . | . | . | . | . | . | .'
      }
    },
    order: ['A', 'B', 'A', 'B2']
  });

  // ------------------------------------------------------------------ 9. boss
  track({
    id: 'boss', title: 'What the Gloam Made', key: 'B minor', meter: '4/4', bpm: 156, gain: 1.26,
    delay: { beats: 0.75, fb: 0.22 },
    voices: {
      lead: { patch: 'pulse25', vol: 0.8, pan: 0.05, rev: 0.2, dly: 0.18 },
      alto: { patch: 'pulse50', vol: 0.55, pan: -0.2, rev: 0.2 },
      arp: { patch: { base: 'pulse12', a: 0.004, d: 0.08, s: 0.35, r: 0.05, vib: null }, vol: 0.55, pan: 0.3, rev: 0.15, base: 'B3' },
      strings: { patch: 'strings', vol: 0.4, pan: -0.1, rev: 0.3, base: 'B3' },
      bass: { patch: 'pbass', vol: 0.5, base: 'A1' },
      drums: { kit: true, vol: 0.65, rev: 0.1 }
    },
    phrases: {
      ARP: '[1 5 8 10] [8 5 8 10] [1 5 8 10] [8 5 8 10]',
      DRIVE: '1 1 8 1 1 1 8 1',
      DR2: '1 1 8 1 5 5 8 5',
      AR2: '[1 8 5 8] [10 8 5 8] [1 8 5 8] [12 8 5 8]',
      HOOK: 'F#5 - . F#5 E5 D5 C#5 D5 | B4 - - - . . B4 D5 | E5 - . E5 D5 C#5 B4 C#5 | A#4 - - - . . F#4 A#4 | F#5 - . F#5 E5 D5 C#5 D5 | B4 - - - . . D5 F#5 | G5 - . G5 F#5 E5 D5 E5 |'
    },
    sections: {
      intro: {
        chords: 'Bm | Bm | G | F#7',
        bass: 'f $DRIVE | % | % | %',
        arp: 'mf $ARP | % | % | %',
        drums: 'mf k h h h k h h h | k h h h k h s s | k h s h k k s h | [k k] [s s] [t t] [l l]'
      },
      A: {
        chords: 'Bm | G | A | F#7 | Bm | G | Em | F#7',
        lead: 'f $HOOK F#5 - - - C#5 - A#4 -',
        arp: 'mp $ARP | % | % | % | % | % | % | %',
        bass: 'f $DRIVE | % | % | % | % | % | % | %',
        drums: 'f c+k h s h k k s h | k h s h k k s h | % | k h s h k k s [s s] | k h s h k k s h | % | % | k h s h [k k] [s s] [t t] [l l]'
      },
      A2: {
        like: 'A',
        lead: 'f $HOOK F#5 - - - - - . .',
        alto: 'mf D5 - . D5 C#5 B4 A4 B4 | G4 - - - . . G4 B4 | C#5 - . C#5 B4 A4 G4 A4 | E4 - - - . . C#4 E4 | D5 - . D5 C#5 B4 A4 B4 | G4 - - - . . B4 D5 | E5 - . E5 D5 C#5 B4 C#5 | C#5 - - - - - . .',
        bass: 'f $DR2 | % | % | % | % | % | % | $DRIVE'
      },
      B: {
        chords: 'G | A | Bm | Bm | G | A | D | F#7 | G | A | Bm | D/F# | Em | F# | Bm | F#7',
        lead: 'mf D5 - - - - - B4 D5 | E5 - - - - - C#5 E5 | F#5 - - - - - E5 D5 | B4 - - - . . . . | D5 - - - - - B4 D5 | E5 - - - - - C#5 E5 | A5 - - - - - G5 F#5 | F#5 - - - E5 - C#5 - | f B4 D5 G5 - F#5 - D5 - | C#5 E5 A5 - G5 - E5 - | D5 F#5 B5 - A5 - F#5 - | A5 - - - F#5 - D5 - | G5 - - F#5 E5 - D5 E5 | F#5 - - - A#4 - C#5 - | B4 - - - . . . . | .',
        strings: 'mp * | * | * | * | * | * | * | * | mf * | * | * | * | * | * | * | *',
        arp: 'p . | . | . | . | . | . | . | . | mp $ARP | % | % | % | % | % | % | %',
        bass: 'mf 1 - - 1 - - 1 - | % | % | % | % | % | % | % | f $DRIVE | % | % | % | % | % | % | %',
        drums: 'mf c+k h h h s h h h | k h h k s h h h | %2 | %2 | k h h h s h h h | k h h k s h [s s] [s s] | f c+k h s h k k s h | k h s h k k s h | % | % | % | % | % | [k k] [s s] [t t] [l l]'
      },
      C: {
        chords: 'Em | Em | F#7 | F#7 | Em | G | F#sus4 | F#7',
        lead: 'mf E5 - . E5 D5 E5 G5 - | E5 - . E5 D5 E5 B5 - | A#5 - - - F#5 - C#5 - | F#5 - . . . . . . | E5 - . E5 D5 E5 G5 - | B5 - . B5 A5 B5 D6 - | C#6 - - - - - B5 - | A#5 - - - . . . .',
        strings: 'mp * | * | * | * | * | * | * | *',
        arp: 'mp $AR2 | % | % | % | % | % | % | %',
        bass: 'f $DRIVE | % | % | % | % | % | % | %',
        drums: 'mf k h s h k k s h | % | % | k h s h k k [s s] [s s] | k h s h k k s h | % | k h s h k h s h | [s s] [s s] [s s] [t l]'
      }
    },
    order: ['intro', 'A', 'A2', 'B', 'C'],
    loop: 'A'
  });

  // ------------------------------------------------------------------ 10. king
  track({
    id: 'king', title: 'The Hollow King', key: 'D minor / D major', meter: '6/8', bpm: 84, gain: 1.19,
    delay: { beats: 0.667, fb: 0.22 },
    voices: {
      lead: { patch: 'brass', vol: 0.8, pan: -0.1, rev: 0.35 },
      pulse: { patch: 'pulse25', vol: 0.7, pan: 0.15, rev: 0.25, dly: 0.15 },
      box: { patch: 'musicbox', vol: 0.75, pan: 0.2, rev: 0.5, dly: 0.25, oct: 1 },
      flute: { patch: 'flute', vol: 0.6, pan: -0.15, rev: 0.4 },
      strings: { patch: 'strings', vol: 0.45, pan: 0.1, rev: 0.4, base: 'A3' },
      choir: { patch: 'choir', vol: 0.45, rev: 0.5, base: 'F#3' },
      ost: { patch: 'pbass', vol: 0.5, base: 'A1' },
      timp: { patch: 'timpani', vol: 0.4, rev: 0.3, base: 'A1' },
      drums: { kit: true, vol: 0.68, rev: 0.12 }
    },
    phrases: {
      OST: 'D2 A2 D3 Eb3 D3 A2',
      K1: 'F4 - A4 | Bb4 - A4 | F4 E4 D4 | E4 |',
      K2: 'F4 - A4 | D5 - Bb4 | A4 F4 E4 | D4 |',
      K3: 'Bb4 - D5 | E5 - D5 | Bb4 A4 F4 | A4 |',
      KM: 'D5 - A4 D5 - F5 | E5 - D5 Bb4 - - | Bb4 - G4 Bb4 - D5 | C#5 - - A4 - . |',
      MARCH: 'k h h s h h | k h k s h h',
      ROLL: 'k h h s h h | k h h s s s'
    },
    sections: {
      intro: {
        chords: 'Dm | Dm | Dm | Dm | Bb | Bb | Gm | A',
        ost: 'f $OST | % | % | % | $OST-4 | % | $OST+5 | $OST-5',
        timp: 'mf 1 . . . . . | 1 . . 1 . . | %2 | 1 . . . . . | 1 . . 1 . . | 1 . . . . . | 1 . . 1 1 1',
        strings: 'pp . | . | * | * | * | * | * | *',
        drums: 'p . | . | . | . | x . x x . x | % | % | s? s? s? s s s'
      },
      // the lullaby, minor: three quarters to the bar against the ostinato's two beats
      A: {
        chords: 'Dm | Gm | Bb | A | Dm | Gm | Dm/A - A7 | Dm | Bb | C | Bb | Asus4 - A | Dm | Gm | Dm/A - A7 | Dm',
        lead: 'f $K1 $K2 ff $K3 f $K2',
        pulse: 'mp . | . | . | . | . | . | . | . | $K3+12 $K2+12',
        ost: 'mf $OST | $OST+5 | $OST-4 | $OST-5 | $OST | $OST+5 | $OST-5 | $OST | $OST-4 | $OST-2 | $OST-4 | $OST-5 | $OST | $OST+5 | $OST-5 | $OST',
        timp: 'mf 1 . . 1 . . | % | % | 1 . . 1 1 1 | 1 . . 1 . . | % | 0 . . 0 . . | 1 . . 1 1 1 | 1 . . 1 . . | % | % | 1 . . 1 1 1 | 1 . . 1 . . | % | 0 . . 0 . . | 1 . . 1 1 1',
        strings: 'mp * | * | * | * | * | * | * - * | * | * | * | * | * - * | * | * | * - * | *',
        drums: 'mf $MARCH | $ROLL | $MARCH | $ROLL | $MARCH | $ROLL | $MARCH | $ROLL'
      },
      // the Hollow King's own figure
      B: {
        chords: 'Dm | Bb | Gm | A | Dm | Bb | Edim | A7 | Dm | Bb | Gm | A | Dm | Bb | Edim | Asus4 - A',
        pulse: 'f $KM D5 - A4 D5 - F5 | G5 - F5 D5 - - | E5 - G5 Bb5 - G5 | A5 - - E5 - C#5 | $KM D5 - F5 A5 - F5 | G5 - F5 D5 - - | E5 - G5 Bb5 - G5 | A5',
        lead: 'mf D4 | D4 | D4 Bb3 | A3 | D4 | F4 | G4 E4 | E4 | D4 | D4 | D4 Bb3 | A3 | F4 | F4 | G4 E4 | E4',
        ost: 'mf $OST | $OST-4 | $OST+5 | $OST-5 | $OST | $OST-4 | $OST+5 | $OST-5 | $OST | $OST-4 | $OST+5 | $OST-5 | $OST | $OST-4 | $OST+5 | $OST-5',
        timp: 'mf 1 . . 1 . . | % | % | 1 . . 1 1 1 | 1 . . 1 . . | % | 1 . . . . . | 1 . . 1 1 1 | 1 . . 1 . . | % | % | 1 . . 1 1 1 | 1 . . 1 . . | % | 1 . . . . . | 1 1 1 1 1 1',
        strings: 'mp * | * | * | * | * | * | * | * | * | * | * | * | * | * | * | * - *',
        drums: 'f c+k h h s h h | k h k s h h | $ROLL | $MARCH | $ROLL | $MARCH | $ROLL | $MARCH | k h h s h h | s s s s s s'
      },
      // Lys steps forward: the lullaby in D major at half speed, then Wren's theme rising under it
      C: {
        chords: 'D | D | G | G | Bm | Bm | A | A | D | D | G | G | A | A A7 - | D | D | D | G | Bm | A | G | A | Bm | Asus4 - A',
        box: 'mf F#4 | - A4 - | B4 | - A4 - | F#4 - E4 | - D4 - | E4 | - | F#4 | - A4 - | D5 | - B4 - | A4 - F#4 | - E4 - | D4 | - | . | . | . | . | . | . | . | .',
        flute: 'mf F#4 | - A4 - | B4 | - A4 - | F#4 - E4 | - D4 - | E4 | - | F#4 | - A4 - | D5 | - B4 - | A4 - F#4 | - E4 - | D4 | - | . | . | . | . | . | . | . | .',
        pulse: 'mf . | . | . | . | . | . | . | . | . | . | . | . | . | . | . | . | $Wa f D5 E5 F#5 | E5 F#5 G5 | F#5 - B5 | A5',
        lead: 'mp . | . | . | . | . | . | . | . | . | . | . | . | . | . | . | . | D4 | D4 | D4 | C#4 | B3 D4 | C#4 E4 | D4 F#4 | E4',
        ost: 'mp 1 5 8 10 8 5 | % | % | % | % | % | % | % | % | % | % | % | % | % | % | % | mf 1 5 8 10 8 5 | % | % | % | % | % | % | %',
        timp: 'p 1 . . . . . | . | 1 . . . . . | . | 1 . . . . . | . | 1 . . . . . | . | 1 . . . . . | . | 1 . . . . . | . | 1 . . . . . | . | 1 . . . . . | . | mf 1 . . 1 . . | % | % | % | % | % | 1 . . 1 1 1 | 1 1 1 1 1 1',
        choir: 'p * | * | * | * | * | * | * | * | * | * | * | * | * | * | * | * | mp * | * | * | * | mf * | * | * | * - *',
        strings: 'p * | * | * | * | * | * | * | * | * | * | * | * | * | * | * | * | mp * | * | * | * | mf * | * | * | * - *',
        drums: 'p x . x x . x | % | % | % | % | % | % | % | % | % | % | % | % | % | % | % | mp k . x s? . x | % | % | % | mf k h h s h h | % | k h k s h s | s s s s s s'
      },
      // and the grief closes over again
      D: {
        chords: 'Bb | Bb | Gm | Gm | Eb | Eb | A7 | A7',
        lead: 'ff D5 | - | Bb4 | - | G4 | - | E4 | -',
        pulse: 'mf . | . | . | . | Bb4 - G4 Bb4 - Eb5 | D5 - - Bb4 - - | C#5 | - - - . . .',
        ost: 'f $OST-4 | % | $OST+5 | % | $OST+1 | % | $OST-5 | %',
        timp: 'f 1 . . 1 . . | 1 . . 1 1 1 | %2 | %2 | 1 . . 1 . . | 1 1 1 1 1 1',
        strings: 'mf * | * | * | * | * | * | * | *',
        drums: 'f c+k h h s h h | k h k s h h | $MARCH | $MARCH | k h h s h h | s s s s s s'
      }
    },
    order: ['intro', 'A', 'B', 'C', 'D']
  });

  // ------------------------------------------------------------------ 11. memory
  track({
    id: 'memory', title: 'What the Flame Remembers', key: 'D major', meter: '3/4', bpm: 76, gain: 1.52,
    delay: { beats: 1, fb: 0.28 },
    voices: {
      box: { patch: 'musicbox', vol: 0.95, pan: 0.05, rev: 0.4, dly: 0.22, oct: 1 },
      low: { patch: { base: 'musicbox', d: 1.6, i0: 0.7 }, vol: 0.35, pan: -0.15, rev: 0.35, base: 'G2' },
      alto: { patch: 'flute', vol: 0.5, pan: 0.25, rev: 0.45 },
      pad: { patch: 'pad', vol: 0.5, rev: 0.5, base: 'A3' }
    },
    phrases: {
      ACC: '1 5 10 | % | % | % | % | % | 1 5 7 | 1 5 10 | 1 5 10 | % | 0 5 8 | 1 10 10 | 1 5 10 | % | 1 5 7 | 1 5 10 |'
    },
    sections: {
      A: {
        chords: '$LH1 $LH2 $LH3 $LH2',
        box: 'mp $L1 mf $L2 $L3 mp $L2',
        low: 'p $ACC'
      },
      link: {
        chords: 'G/D | A7',
        box: 'p . B4 - | A4',
        low: 'p 0 8 10 | 1 7 10'
      },
      // second time round the box fills its long notes, as music boxes do
      A2: {
        like: 'A',
        box: 'mp F#4 - A4 | B4 - A4 | F#4 E4 D4 | E4 [. C#5] A4 | mf F#4 - A4 | D5 - B4 | A4 F#4 E4 | D4 [. F#4] A4 | B4 - D5 | E5 - D5 | B4 A4 F#4 | A4 - [. E4] | mp F#4 - A4 | D5 - B4 | A4 F#4 E4 | D4',
        alto: 'p . D4 F#4 | G4 - E4 | D4 - B3 | C#4 D4 E4 | A4 - F#4 | B4 - G4 | C#4 D4 C#4 | D4 - F#4 | D5 - B4 | G4 - B4 | F#4 - D4 | D4 - C#4 | D4 - F#4 | B4 - G4 | E4 D4 C#4 | D4',
        pad: 'pp * | * | * | * | * | * | * | * | * | * | * | * - * | * | * | * | *'
      }
    },
    order: ['A', 'link', 'A2', 'link']
  });

  // ------------------------------------------------------------------ 12. ending
  track({
    id: 'ending', title: 'First Light', key: 'D major', meter: '3/4', bpm: 88, gain: 1.2,
    delay: { beats: 1, fb: 0.25 },
    voices: {
      box: { patch: 'musicbox', vol: 0.75, pan: 0.1, rev: 0.4, dly: 0.2, oct: 1 },
      flute: { patch: 'flute', vol: 0.65, pan: -0.1, rev: 0.35, dly: 0.12 },
      lead: { patch: 'pulse25', vol: 0.6, pan: 0.12, rev: 0.3, dly: 0.15 },
      brass: { patch: 'brass', vol: 0.55, pan: -0.25, rev: 0.35 },
      strings: { patch: 'strings', vol: 0.55, pan: 0.25, rev: 0.4 },
      harp: { patch: 'harp', vol: 0.6, pan: 0.3, rev: 0.3, base: 'G2' },
      pad: { patch: 'pad', vol: 0.4, rev: 0.45, base: 'A3' },
      bass: { patch: 'bass', vol: 0.55, base: 'A1' },
      drums: { kit: true, vol: 0.6, rev: 0.2 }
    },
    sections: {
      I: {
        bpm: 76,
        chords: '$LH1 $LH2',
        box: 'f $L1 $L2',
        harp: 'mp . | . | 1 5 10 | 1 5 10 | 1 5 10 | 1 5 10 | 1 5 7 | 1 5 [8 10]'
      },
      II: {
        bpm: 80,
        chords: '$LH3 $LH2',
        box: 'mf $L3 $L2',
        flute: 'mf $L3 $L2',
        strings: 'mp D4 | D4 - B3 | A3 - D4 | D4 - C#4 | A3 - D4 | B3 - D4 | C#4 D4 C#4 | D4 A4 E5',
        harp: 'mp [1 5] [8 10] [8 5] | % | [0 5] [8 10] [8 5] | [1 5] [8 10] [8 10] | [1 5] [8 10] [8 5] | % | [1 5] [7 10] [7 5] | [1 5] [8 10] [12 15]',
        pad: 'p * | * | * | * - * | mp * | * | * | *',
        bass: 'mp . | . | . | . | 1 | 1 | 1 - 5 | 1'
      },
      // dawn: the lullaby in full, Wren's theme walking beside it
      III: {
        chords: 'D | Gmaj7 | Bm | A | $LH2 $LH3 $LH2',
        lead: 'mf $L1+12 f $L2+12 $L3+12 mf $L2+12',
        box: 'mf $LULL',
        flute: 'mf $L1 f $L2 $L3 mf $L2',
        brass: 'mf $WREN-12',
        strings: 'mp $WREN-12',
        harp: 'mf [1 5] [8 10] [12 10] | % | % | % | % | % | [1 5] [7 10] [12 10] | [1 5] [8 10] [12 15] | [1 5] [8 10] [12 10] | % | [0 5] [8 10] [12 10] | [1 5] [8 10] [8 10] | [1 5] [8 10] [12 10] | % | [1 5] [7 10] [12 10] | [1 5] [8 10] [12 15]',
        pad: 'mp * | * | * | * | * | * | * | * | * | * | * | * - * | * | * | * | *',
        bass: 'mf 1 [- 1] 5 | 1 - 5 | 1 [- 1] 5 | 1 - 3 | 1 [- 1] 5 | 1 - 5 | 1 [- 1] 5 | D2 - C#2 | 1 [- 1] 5 | 1 - 5 | 0 | 1 - 1 | 1 [- 1] 5 | 1 - 5 | 1 [- 1] 5 | 1',
        drums: 'mp c+b x x | d x [x x] | d x x | d [x x] [s? s?] | b x x | d x [x x] | d x x | d [s? s?] [s s] | c+b x x | d x [x x] | d x x | d [x x] [s? s?] | b x x | d x [x x] | d [x x] [s? s] | [s s] [s s] [s s]'
      },
      // "...the dark is just a song": bars 6-8 of the lullaby, drawn out
      IV: {
        bpm: 76,
        chords: 'G | D/F# | Gmaj7 | A7sus4 - A7 | D | D',
        flute: 'mf D5 - B4 | A4 | F#4 | E4 | D4 | -',
        box: 'mp D5 - B4 | A4 | F#4 | E4 | D4 | -',
        strings: 'mp B3 - D4 | D4 | B3 | D4 - C#4 | A3 | -',
        harp: 'mf [1 5] [8 10] 12 | [0 5] [8 10] 12 | [1 5] [8 10] 12 | [1 5] [7 10] [7 10] | [1 5] [8 10] [12 15] | 17',
        pad: 'mp * | * | * | * - * | * | *',
        bass: 'mf 1 | 0 | 1 | 1 | 1 | -',
        drums: 'mp c+b . . | . | . | . . [s? s?] | b . . | .'
      },
      // credits: the music box keeps turning, and Wren answers it
      coda: {
        bpm: 76,
        chords: 'D | G | D | G | Bm | Em7 | G | A | D | G | D | G | Em7 | A7 | D | D',
        box: 'f F#4 - A4 | B4 - A4 | F#4 - A4 | D5 | B4 - D5 | E5 - D5 | B4 - A4 | A4 | F#4 - A4 | B4 - A4 | F#4 - A4 | D5 | E5 - D5 | B4 - C#5 | D5 | -',
        flute: 'mp . | . | . | D4 A4 E5 | D5 | . | . | . | . | . | . | D4 A4 E5 | D5 | . | . | D4 A4 E5',
        harp: 'mf 1 5 10 | % | % | % | % | 1 7 10 | 1 5 10 | % | % | % | % | % | 1 7 10 | 1 7 10 | 1 5 10 | %',
        pad: 'mp * | * | * | * | * | * | * | * | * | * | * | * | * | * | * | *',
        bass: 'mf 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1'
      }
    },
    order: ['I', 'II', 'III', 'IV', 'coda'],
    loop: 'coda'
  });

  // ------------------------------------------------------------------ jingles
  jingle({
    id: 'item', title: 'Found Something', meter: '3/4', bpm: 164, gain: 1.26,
    voices: {
      lead: { patch: 'pulse25', vol: 0.5, rev: 0.3, dly: 0.15 },
      bell: { patch: 'glock', vol: 0.5, pan: 0.2, rev: 0.4, oct: 1 },
      harp: { patch: 'harp', vol: 0.45, pan: -0.2, rev: 0.3, base: 'G2' },
      pad: { patch: 'strings', vol: 0.35, rev: 0.4, base: 'A3' },
      bass: { patch: 'bass', vol: 0.5, base: 'A1' }
    },
    sections: {
      A: {
        chords: 'G | D',
        lead: 'f [D4 E4] [F#4 A4] [B4 D5] | F#5',
        bell: 'mf [D4 E4] [F#4 A4] [B4 D5] | F#5',
        harp: 'mf [1 5] [8 10] [12 15] | [1 5] [8 10] 12',
        pad: 'mp . | *',
        bass: 'mf 1 | 1'
      }
    },
    order: ['A']
  });

  jingle({
    id: 'glyph', title: 'A Glyph Learned', meter: '4/4', bpm: 120, gain: 1.55,
    delay: { beats: 0.75, fb: 0.3 },
    voices: {
      bell: { patch: 'glock', vol: 0.5, pan: -0.15, rev: 0.5, dly: 0.3 },
      box: { patch: 'musicbox', vol: 0.45, pan: 0.25, rev: 0.5, dly: 0.2 },
      pad: { patch: 'pad', vol: 0.45, rev: 0.5, base: 'A3' },
      bass: { patch: 'sub', vol: 0.45, base: 'A1' }
    },
    sections: {
      A: {
        chords: 'Bbmaj7 - Cadd9 - | D',
        bell: 'mf [Bb4 D5 F5 A5] [D6 A5 F5 D5] [C5 E5 G5 D6] [E6 D6 G5 E5] | [D5 F#5 A5 D6] F#6 - -',
        box: 'mp . | . [D5 A5] D6 -',
        pad: 'p * - * - | mf *',
        bass: 'mp 1 - 1 - | 1'
      }
    },
    order: ['A']
  });

  jingle({
    id: 'victory', title: 'A Light Restored', meter: '3/4', bpm: 144, gain: 1.17,
    voices: {
      brass: { patch: 'brass', vol: 0.9, pan: 0.1, rev: 0.35 },
      horn: { patch: 'brass', vol: 0.6, pan: -0.2, rev: 0.35 },
      bell: { patch: 'glock', vol: 0.4, pan: 0.3, rev: 0.45 },
      pad: { patch: 'strings', vol: 0.3, rev: 0.4, base: 'A3' },
      bass: { patch: 'bass', vol: 0.45, base: 'A1' },
      timp: { kit: true, vol: 0.6, rev: 0.25 }
    },
    sections: {
      // a call on D, then bar 2 and bars 7-8 of the lullaby
      A: {
        chords: 'D | G | A7 | D',
        brass: 'f [D5 - - D5] [D5 F#5] A5 | B5 - A5 | A5 F#5 E5 | D5',
        horn: 'mf [A4 - - A4] [A4 D5] F#5 | D5 | C#5 D5 C#5 | F#4',
        bell: 'mf . | . | . | [D5 F#5] A5 D6',
        pad: 'mf * | * | * | *',
        bass: 'f 1 | 1 | 1 - 5 | 1',
        timp: 'f b . . | b . [s? s?] | [s s] [s s] [s s] | c+b . .'
      }
    },
    order: ['A']
  });

  jingle({
    id: 'gameover', title: 'The Light Gutters', meter: '3/4', bpm: 90, gain: 1.9,
    voices: {
      box: { patch: 'musicbox', vol: 0.65, pan: 0.1, rev: 0.55, dly: 0.25, oct: 1 },
      harp: { patch: 'harp', vol: 0.4, pan: -0.2, rev: 0.4, base: 'G2' },
      pad: { patch: 'strings', vol: 0.3, rev: 0.5, base: 'A3' },
      bass: { patch: 'sub', vol: 0.4, base: 'A1' }
    },
    sections: {
      // bars 7-8 of the lullaby, in the minor
      A: {
        chords: 'Dm/A - A7 | Dm',
        box: 'mp A4 F4 E4 | D4',
        harp: 'p 0 3 7 | 1 5 [8 10]',
        pad: 'p * - * | *',
        bass: 'p 0 | 1'
      }
    },
    order: ['A']
  });

  jingle({
    id: 'heartup', title: 'A Stronger Flame', meter: '3/4', bpm: 180, gain: 1.45,
    voices: {
      flute: { patch: 'flute', vol: 0.7, rev: 0.35 },
      bell: { patch: 'glock', vol: 0.45, pan: 0.25, rev: 0.45 },
      harp: { patch: 'harp', vol: 0.45, pan: -0.2, rev: 0.3, base: 'G2' },
      pad: { patch: 'strings', vol: 0.3, rev: 0.4, base: 'A3' }
    },
    sections: {
      A: {
        chords: 'G | D',
        flute: 'mf B4 - D5 | F#5',
        bell: 'mp . | [F#5 A5] D6 -',
        harp: 'mf [1 5] [8 10] [12 10] | [1 5] [8 10] 12',
        pad: 'mp * | *'
      }
    },
    order: ['A']
  });
})();
