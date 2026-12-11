(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const A = (G.audio = G.audio || {});

  // The Last Lamplighter - audio engine.
  // Everything is synthesized. The graph and scheduling code only ever talk to a
  // BaseAudioContext, so the exact same code runs live and inside renderOffline().
  //
  //   music voice -> strip (vol, tone, pan) -+-> track fade -> duck ------+
  //                                          +-> reverb, tempo delay -----+-> music sum -> muffle -> music vol -+
  //   jingle voices: the same, but past the duck -------------------------+                                     |
  //   sfx voice -> sfx bus ------+                                                                              +-> master -> limiter -> out
  //   ambience  -> ambience bus -+-> sfx vol (with a reverb of its own for bells, drips, thunder) --------------+

  const STORE_KEY = 'lamplighter.audio';
  const LOOKAHEAD = 0.25;
  const TICK_MS = 30;
  const LATE_OK = 0.06;
  const MAX_VOICES = 44;
  const MAX_SFX = 28;
  const MAX_SFX_LOW = 14;
  const SFX_GAP = 0.025;
  const DUCK = 0.3;
  const MUFFLE_HZ = 700;
  const OPEN_HZ = 20000;
  const MUFFLE_GAIN = 0.7;
  const AMBIENCE_FADE = 1.5;
  const AMBIENCE_LEVEL = 0.8;
  const REVERB_SECONDS = 2.3;
  const REVERB_RETURN = 1.0;
  // Chrome/WebKit compressors add automatic make-up gain; this takes it back out so
  // that anything below the threshold passes at unity.
  const LIMITER = { threshold: -5, knee: 5, ratio: 14, attack: 0.003, release: 0.16, trim: 0.808 };
  const BUILTIN = { sine: 1, triangle: 1, sawtooth: 1, square: 1 };
  const KINDS = ['master', 'music', 'sfx'];

  const vol = { master: 0.8, music: 0.7, sfx: 0.8 };
  const defs = { music: {}, jingle: {}, sfx: {}, ambience: {} };
  const stats = { nodes: 0, dropped: 0 };
  const warned = {};
  const state = {
    inited: false, unlocked: false, failed: false, ctx: null, mix: null, timer: null,
    player: null, jingles: [], bed: null, bedId: null, dying: [],
    muffled: false, hidden: false, hideTimer: null,
    sfxLast: {}, sfxLive: [], sfxExtras: []
  };

  function noop() {}

  // Timers must never keep a Node process (the test runner) alive.
  function later(fn, ms) {
    const id = setTimeout(fn, ms);
    if (id && id.unref) id.unref();
    return id;
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function hz(f) { return clamp(f, 20, 18000); }

  function prng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function warnOnce(msg) {
    if (warned[msg]) return;
    warned[msg] = true;
    if (typeof console !== 'undefined' && console.warn) console.warn('[audio] ' + msg);
  }

  function gainNode(ctx, v) {
    const g = ctx.createGain();
    g.gain.value = v;
    return g;
  }

  // Interruptible fades use setTargetAtTime only: it always starts from wherever the param really
  // is, so nothing here depends on reading AudioParam.value back in the middle of an automation
  // (which not every browser reports).
  function fadeTo(param, value, t, seconds) {
    param.cancelScheduledValues(t);
    param.setTargetAtTime(value, t, Math.max(0.004, seconds / 3));
  }

  // About -26 dB when the fade time is up, then quickly down to nothing.
  function fadeOut(param, t, seconds) {
    fadeTo(param, 0, t, seconds);
    param.setTargetAtTime(0, t + seconds, 0.04);
  }

  // ---------------------------------------------------------------- per-context kit

  const WAVES = {
    pulse12: function (n) { return [Math.sin(n * Math.PI * 0.125) / n, 0]; },
    pulse25: function (n) { return [Math.sin(n * Math.PI * 0.25) / n, 0]; },
    pulse50: function (n) { return [Math.sin(n * Math.PI * 0.5) / n, 0]; },
    pluck: function (n) { return [0, 1 / Math.pow(n, 1.35)]; },
    bass: function (n) { return [0, [0, 1, 0.5, 0.3, 0.15, 0.1, 0.05][n] || 0]; },
    flute: function (n) { return [0, [0, 1, 0.4, 0.2, 0.1, 0.05, 0.03][n] || 0]; },
    organ: function (n) { return [0, [0, 1, 0.55, 0.3, 0.28, 0, 0.1, 0, 0.08][n] || 0]; }
  };

  function Kit(ctx) {
    this.ctx = ctx;
    this.rnd = prng(0x51ed270b);
    this.waves = {};
    this.noises = {};
    this.voices = 0;
    this.cap = MAX_VOICES;
  }

  Kit.prototype.wave = function (name) {
    let w = this.waves[name];
    if (w) return w;
    const N = 32, re = new Float32Array(N + 1), im = new Float32Array(N + 1), fn = WAVES[name];
    for (let n = 1; n <= N; n++) {
      const c = fn(n), soft = 1 / (1 + Math.pow(n / 20, 3));
      re[n] = c[0] * soft;
      im[n] = c[1] * soft;
    }
    w = this.ctx.createPeriodicWave(re, im);
    this.waves[name] = w;
    return w;
  };

  Kit.prototype.setWave = function (osc, name) {
    if (BUILTIN[name]) osc.type = name;
    else osc.setPeriodicWave(this.wave(name));
  };

  // Loop-seamless noise: the head of the buffer is cross-faded with what would have followed its tail.
  Kit.prototype.noise = function (color) {
    let b = this.noises[color];
    if (b) return b;
    const sr = this.ctx.sampleRate, n = Math.floor(sr * 2.5), x = Math.floor(sr * 0.2);
    const raw = new Float32Array(n + x);
    const rnd = prng(color === 'white' ? 11 : color === 'pink' ? 23 : 37);
    let b0 = 0, b1 = 0, b2 = 0, last = 0, sum = 0;
    for (let i = 0; i < n + x; i++) {
      const w = rnd() * 2 - 1;
      let v = w;
      if (color === 'pink') {
        b0 = 0.99765 * b0 + w * 0.099046;
        b1 = 0.963 * b1 + w * 0.2965164;
        b2 = 0.57 * b2 + w * 1.0526913;
        v = b0 + b1 + b2 + w * 0.1848;
      } else if (color === 'brown') {
        last = (last + 0.02 * w) / 1.02;
        v = last;
      }
      raw[i] = v;
      sum += v * v;
    }
    const k = 0.22 / Math.sqrt(sum / (n + x));
    b = this.ctx.createBuffer(1, n, sr);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) {
      let v = raw[i];
      if (i < x) {
        const p = (i / x) * Math.PI * 0.5;
        v = raw[i] * Math.sin(p) + raw[n + i] * Math.cos(p);
      }
      d[i] = clamp(v * k, -1, 1);
    }
    this.noises[color] = b;
    return b;
  };

  // Decaying noise whose highs die faster than its lows, plus a few early reflections.
  function makeImpulse(ctx, seconds) {
    const sr = ctx.sampleRate, n = Math.floor(sr * seconds), buf = ctx.createBuffer(2, n, sr);
    const pre = Math.floor(sr * 0.012), fadeFrom = Math.floor(n * 0.88);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch), rnd = prng(0x9e37 + ch * 977);
      let lp = 0;
      for (let i = pre; i < n; i++) {
        const t = (i - pre) / sr;
        const a = 1 - Math.exp((-6.2832 * (700 + 7500 * Math.exp(-t * 2.6))) / sr);
        lp += a * (rnd() * 2 - 1 - lp);
        d[i] = lp * Math.exp((-6.9 * t) / seconds) * Math.min(1, t / 0.003);
        if (i >= fadeFrom) d[i] *= (n - i) / (n - fadeFrom);
      }
      for (let k = 0; k < 6; k++) {
        const at = pre + Math.floor(sr * (0.004 + rnd() * 0.05));
        d[at] += (rnd() > 0.5 ? 0.6 : -0.6) * (1 - k * 0.12);
      }
    }
    return buf;
  }

  // ---------------------------------------------------------------- mixer

  function Mixer(ctx, v) {
    const m = this;
    m.ctx = ctx;
    m.kit = new Kit(ctx);

    m.master = gainNode(ctx, v.master);
    m.limiter = ctx.createDynamicsCompressor();
    m.limiter.threshold.value = LIMITER.threshold;
    m.limiter.knee.value = LIMITER.knee;
    m.limiter.ratio.value = LIMITER.ratio;
    m.limiter.attack.value = LIMITER.attack;
    m.limiter.release.value = LIMITER.release;
    m.out = gainNode(ctx, LIMITER.trim);
    const rumble = ctx.createBiquadFilter();
    rumble.type = 'highpass';
    rumble.frequency.value = 22;
    rumble.Q.value = 0.7;
    m.master.connect(rumble);
    rumble.connect(m.limiter);
    m.limiter.connect(m.out);
    m.out.connect(ctx.destination);

    m.musicVol = gainNode(ctx, v.music);
    m.muffleGain = gainNode(ctx, 1);
    m.muffle = ctx.createBiquadFilter();
    m.muffle.type = 'lowpass';
    m.muffle.frequency.value = OPEN_HZ;
    m.muffle.Q.value = 0.6;
    m.musicSum = gainNode(ctx, 1);
    m.duck = gainNode(ctx, 1);
    m.duckRev = gainNode(ctx, 1);
    m.duck.connect(m.musicSum);
    m.musicSum.connect(m.muffle);
    m.muffle.connect(m.muffleGain);
    m.muffleGain.connect(m.musicVol);
    m.musicVol.connect(m.master);

    const impulse = makeImpulse(ctx, REVERB_SECONDS);
    m.revIn = gainNode(ctx, 1);
    m.duckRev.connect(m.revIn);
    m.revIn.connect(reverb(ctx, impulse, m.musicSum));

    m.fxVol = gainNode(ctx, v.sfx);
    m.sfxBus = gainNode(ctx, 1);
    m.ambBus = gainNode(ctx, AMBIENCE_LEVEL);
    m.fxRevIn = gainNode(ctx, 1);
    m.sfxBus.connect(m.fxVol);
    m.ambBus.connect(m.fxVol);
    m.fxRevIn.connect(reverb(ctx, impulse, m.fxVol));
    m.fxVol.connect(m.master);
  }

  function reverb(ctx, impulse, dest) {
    const hp = ctx.createBiquadFilter(), conv = ctx.createConvolver(), ret = gainNode(ctx, REVERB_RETURN);
    hp.type = 'highpass';
    hp.frequency.value = 170;
    hp.Q.value = 0.5;
    conv.buffer = impulse;
    hp.connect(conv);
    conv.connect(ret);
    ret.connect(dest);
    return hp;
  }

  // ---------------------------------------------------------------- one-shot primitives

  function track(src, nodes) {
    stats.nodes += nodes.length;
    src.onended = function () {
      stats.nodes -= nodes.length;
      for (let i = 0; i < nodes.length; i++) nodes[i].disconnect();
    };
  }

  // Linear attack, optional hold, exponential decay that is ramped to true zero at the end.
  function perc(param, t, a, h, d, v) {
    const t1 = t + a, t2 = t1 + h, tau = d / 4.6, end = t2 + d, tf = end - Math.min(0.02, d * 0.3);
    param.setValueAtTime(0, t);
    param.linearRampToValueAtTime(v, t1);
    if (h > 0) param.setValueAtTime(v, t2);
    param.setTargetAtTime(0, t2, tau);
    param.setValueAtTime(v * Math.exp(-(tf - t2) / tau), tf);
    param.linearRampToValueAtTime(0, end);
    return end;
  }

  // o: { t, v, a, h, d } envelope; { w, f, f2, ft, seq, vib } oscillator or { n, rate } noise;
  //    { lp | hp | bp, c2, ct, q } filter with optional sweep; { trem: [rate, depth, wave] }.
  function shot(K, dest, o) {
    const ctx = K.ctx, t = o.t;
    const a = Math.max(0.002, o.a || 0.003), h = o.h || 0, d = Math.max(0.012, o.d || 0.1);
    const end = t + a + h + d, off = end + 0.02;
    const g = ctx.createGain();
    const nodes = [g];
    let src;
    if (o.n) {
      src = ctx.createBufferSource();
      src.buffer = K.noise(o.n);
      src.loop = true;
      if (o.rate) src.playbackRate.value = o.rate;
    } else {
      src = ctx.createOscillator();
      K.setWave(src, o.w || 'sine');
      const fp = src.frequency;
      fp.setValueAtTime(o.f, t);
      if (o.f2) fp.exponentialRampToValueAtTime(Math.max(1, o.f2), t + (o.ft || a + h + d));
      if (o.seq) for (let i = 0; i < o.seq.length; i += 2) fp.setValueAtTime(o.seq[i + 1], t + o.seq[i]);
      if (o.vib) {
        const l = ctx.createOscillator(), lg = gainNode(ctx, o.vib[1]);
        l.frequency.value = o.vib[0];
        l.connect(lg);
        lg.connect(src.detune);
        l.start(t);
        l.stop(off);
        nodes.push(l, lg);
      }
    }
    nodes.push(src);
    let tail = src;
    const fc = o.lp || o.hp || o.bp;
    if (fc) {
      const f = ctx.createBiquadFilter();
      f.type = o.lp ? 'lowpass' : o.hp ? 'highpass' : 'bandpass';
      f.Q.value = o.q || 0.7;
      f.frequency.setValueAtTime(hz(fc), t);
      if (o.c2) f.frequency.exponentialRampToValueAtTime(hz(o.c2), t + (o.ct || a + h + d));
      tail.connect(f);
      tail = f;
      nodes.push(f);
    }
    tail.connect(g);
    g.gain.value = 0;
    perc(g.gain, t, a, h, d, o.v);
    if (o.trem) {
      const tg = gainNode(ctx, 1 - o.trem[1] * 0.5), l = ctx.createOscillator(), lg = gainNode(ctx, o.trem[1] * 0.5);
      l.type = o.trem[2] || 'sine';
      l.frequency.value = o.trem[0];
      l.connect(lg);
      lg.connect(tg.gain);
      l.start(t);
      l.stop(off);
      g.connect(tg);
      tg.connect(dest);
      nodes.push(tg, l, lg);
    } else {
      g.connect(dest);
    }
    if (o.n) src.start(t, K.rnd() * 2.4);
    else src.start(t);
    src.stop(off);
    track(src, nodes);
    return end;
  }

  // Two-operator FM. o: { t, f, f2, ft, ratio, i0, i1, itau, a, h, d, v }
  function shotFM(K, dest, o) {
    const ctx = K.ctx, t = o.t, ratio = o.ratio || 2;
    const a = Math.max(0.002, o.a || 0.002), h = o.h || 0, d = Math.max(0.02, o.d || 0.3);
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
    const fm = o.f * ratio;
    car.frequency.setValueAtTime(o.f, t);
    mod.frequency.setValueAtTime(fm, t);
    if (o.f2) {
      car.frequency.exponentialRampToValueAtTime(o.f2, t + (o.ft || d));
      mod.frequency.exponentialRampToValueAtTime(o.f2 * ratio, t + (o.ft || d));
    }
    mg.gain.setValueAtTime((o.i0 == null ? 1 : o.i0) * fm, t);
    mg.gain.setTargetAtTime((o.i1 || 0) * fm, t, o.itau || d / 5);
    mod.connect(mg);
    mg.connect(car.frequency);
    car.connect(g);
    g.connect(dest);
    g.gain.value = 0;
    const end = perc(g.gain, t, a, h, d, o.v);
    car.start(t);
    mod.start(t);
    car.stop(end + 0.02);
    mod.stop(end + 0.02);
    track(car, [car, mod, mg, g]);
    return end;
  }

  // ---------------------------------------------------------------- instruments

  const VIB = { rate: 5.3, depth: 11, delay: 0.3 };
  const SOFT_VIB = { rate: 5, depth: 8, delay: 0.24 };

  // a/d/s/r envelope; ring = struck/plucked (ignores note length, decays over d).
  // lp < 40 is a multiple of the note frequency, otherwise Hz; fenv = [start multiple, time constant].
  // kt = key tracking (higher notes play softer); tone = strip filters shared by every note.
  const PATCHES = {
    pulse50: { wave: 'pulse50', a: 0.006, d: 0.3, s: 0.72, r: 0.1, gain: 0.2, kt: 0.35, vib: VIB, tone: 5200 },
    pulse25: { wave: 'pulse25', a: 0.006, d: 0.3, s: 0.72, r: 0.1, gain: 0.35, kt: 0.35, vib: VIB, tone: 5200 },
    pulse12: { wave: 'pulse12', a: 0.006, d: 0.3, s: 0.72, r: 0.1, gain: 0.54, kt: 0.35, vib: VIB, tone: 5200 },
    tri: { wave: 'triangle', a: 0.008, d: 0.4, s: 0.85, r: 0.12, gain: 0.3, kt: 0.25, vib: VIB },
    flute: { wave: 'flute', a: 0.035, d: 0.4, s: 0.9, r: 0.14, gain: 0.24, kt: 0.2, vib: SOFT_VIB },
    sine: { wave: 'sine', a: 0.012, d: 0.4, s: 0.9, r: 0.16, gain: 0.22, kt: 0.2 },
    saw: { wave: 'sawtooth', lp: 7, q: 0.6, a: 0.008, d: 0.3, s: 0.75, r: 0.1, gain: 0.39, kt: 0.3, vib: VIB },
    pad: { wave: 'sawtooth', uni: [-9, 8], lp: 1500, q: 0.4, a: 0.5, d: 1.2, s: 0.85, r: 1.0, gain: 0.19, gate: 1 },
    strings: { wave: 'sawtooth', uni: [-7, 6], lp: 3200, q: 0.4, a: 0.1, d: 0.6, s: 0.85, r: 0.4, gain: 0.3, gate: 0.98, vib: { rate: 5.6, depth: 8, delay: 0.35 } },
    choir: {
      wave: 'sawtooth', uni: [-12, 0, 11], lp: 1900, q: 0.5, a: 0.4, d: 1, s: 0.9, r: 0.9, gain: 0.12, gate: 1,
      vib: { rate: 4.6, depth: 9, delay: 0.5 },
      tone: [{ type: 'lowpass', f: 2600, q: 0.5 }, { type: 'peaking', f: 650, q: 1.6, g: 7 }, { type: 'peaking', f: 1150, q: 2.2, g: 4 }]
    },
    organ: { wave: 'organ', uni: [-4, 4], a: 0.03, d: 0.5, s: 0.95, r: 0.3, gain: 0.145, gate: 1, tone: 4200 },
    brass: { wave: 'sawtooth', uni: [-5, 5], lp: 7, fenv: [0.3, 0.035], q: 0.8, a: 0.03, d: 0.3, s: 0.8, r: 0.16, gain: 0.3, kt: 0.2, vib: { rate: 5, depth: 7, delay: 0.4 } },
    harp: { wave: 'pluck', lp: 5, fenv: [3, 0.09], q: 0.5, a: 0.003, d: 1.0, ring: true, gain: 0.2, kt: 0.3 },
    pizz: { wave: 'pluck', lp: 2.5, fenv: [3, 0.03], q: 0.5, a: 0.003, d: 0.28, ring: true, gain: 0.38, kt: 0.3 },
    lute: { wave: 'pulse25', lp: 4.5, fenv: [3, 0.05], q: 0.6, a: 0.003, d: 0.6, ring: true, gain: 0.34, kt: 0.3 },
    musicbox: { fm: true, ratio: 5.07, i0: 1.1, i1: 0.22, itau: 0.06, a: 0.002, d: 1.3, gain: 0.5, kt: 0.5 },
    glock: { fm: true, ratio: 4, i0: 0.9, i1: 0.02, itau: 0.05, a: 0.002, d: 0.7, gain: 0.5, kt: 0.5 },
    bell: { fm: true, ratio: 3.52, i0: 2.4, i1: 0.25, itau: 0.5, a: 0.003, d: 3.2, gain: 0.41, kt: 0.4 },
    bass: { wave: 'bass', a: 0.006, d: 0.35, s: 0.8, r: 0.07, gain: 0.3, gate: 0.9 },
    pbass: { wave: 'pulse25', lp: 6, fenv: [2.5, 0.06], q: 0.8, a: 0.005, d: 0.2, s: 0.6, r: 0.06, gain: 0.24, gate: 0.85, sub: ['sine', 1, 0.7] },
    sub: { wave: 'sine', a: 0.02, d: 0.5, s: 0.9, r: 0.2, gain: 0.21, gate: 1 },
    timpani: { wave: 'triangle', bend: [1.25, 0.05], lp: 420, q: 0.6, a: 0.003, d: 0.9, ring: true, gain: 0.6 }
  };

  const ONE = [0];

  function playTone(K, strip, p, freq, t, dur, vel) {
    const ctx = K.ctx, a = Math.max(0.003, p.a || 0.005), uni = p.uni || ONE;
    let peak = (p.gain || 0.2) * Math.pow(vel, 1.4) / Math.sqrt(uni.length);
    if (p.kt) peak *= Math.pow(440 / freq, p.kt);
    const env = ctx.createGain(), g = env.gain, nodes = [env];
    let end, hold;
    g.value = 0;
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(peak, t + a);
    if (p.ring) {
      const tau = p.d / 3, tf = t + a + p.d * 1.5;
      hold = p.d;
      g.setTargetAtTime(0, t + a, tau);
      g.setValueAtTime(peak * Math.exp(-(tf - t - a) / tau), tf);
      end = tf + 0.03;
      g.linearRampToValueAtTime(0, end);
    } else {
      const r = p.r || 0.1;
      hold = Math.max(dur * (p.gate || 0.93), a + 0.01);
      if (p.s < 1) g.setTargetAtTime(peak * p.s, t + a, (p.d || 0.3) / 3);
      g.setTargetAtTime(0, t + hold, r / 4);
      end = t + hold + r * 1.6;
    }
    let head = env;
    if (p.lp) {
      const f = ctx.createBiquadFilter();
      const fc = Math.min(15000, (p.lp < 40 ? freq * p.lp : p.lp) * (0.6 + 0.5 * vel));
      f.type = 'lowpass';
      f.Q.value = p.q || 0.5;
      if (p.fenv) {
        f.frequency.setValueAtTime(Math.min(15000, fc * p.fenv[0]), t);
        f.frequency.setTargetAtTime(fc, t, p.fenv[1]);
      } else {
        f.frequency.value = fc;
      }
      f.connect(env);
      head = f;
      nodes.push(f);
    }
    const oscs = [];
    for (let i = 0; i < uni.length; i++) {
      const o = ctx.createOscillator();
      K.setWave(o, p.wave);
      if (p.bend) {
        o.frequency.setValueAtTime(freq * p.bend[0], t);
        o.frequency.exponentialRampToValueAtTime(freq, t + p.bend[1]);
      } else {
        o.frequency.value = freq;
      }
      o.detune.value = uni[i] + (K.rnd() - 0.5) * 5;
      o.connect(head);
      o.start(t);
      o.stop(end);
      oscs.push(o);
      nodes.push(o);
    }
    if (p.sub) {
      const o = ctx.createOscillator(), sg = gainNode(ctx, p.sub[2]);
      K.setWave(o, p.sub[0]);
      o.frequency.value = freq * p.sub[1];
      o.connect(sg);
      sg.connect(head);
      o.start(t);
      o.stop(end);
      nodes.push(o, sg);
    }
    let vg = null;
    const lfo = strip.lfo;
    if (lfo && p.vib && hold > p.vib.delay + 0.08) {
      vg = gainNode(ctx, 0);
      vg.gain.setValueAtTime(0, t + p.vib.delay);
      vg.gain.linearRampToValueAtTime(p.vib.depth, t + p.vib.delay + 0.3);
      lfo.connect(vg);
      for (let i = 0; i < oscs.length; i++) vg.connect(oscs[i].detune);
      nodes.push(vg);
    }
    env.connect(strip.input);
    K.voices++;
    stats.nodes += nodes.length;
    oscs[0].onended = function () {
      K.voices--;
      stats.nodes -= nodes.length;
      if (vg) {
        try { lfo.disconnect(vg); } catch (e) { /* strip already torn down */ }
      }
      for (let i = 0; i < nodes.length; i++) nodes[i].disconnect();
    };
  }

  function playFM(K, strip, p, freq, t, dur, vel) {
    const ctx = K.ctx, a = Math.max(0.002, p.a || 0.002);
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), env = ctx.createGain();
    const fm = freq * p.ratio * (1 + (K.rnd() - 0.5) * 0.004);
    const bright = (0.45 + 0.55 * vel) * Math.min(1.4, Math.pow(440 / freq, 0.4));
    let peak = (p.gain || 0.2) * Math.pow(vel, 1.4);
    if (p.kt) peak *= Math.pow(440 / freq, p.kt);
    car.frequency.value = freq;
    mod.frequency.value = fm;
    mg.gain.setValueAtTime(p.i0 * bright * fm, t);
    mg.gain.setTargetAtTime((p.i1 || 0) * bright * fm, t, p.itau || 0.1);
    mod.connect(mg);
    mg.connect(car.frequency);
    car.connect(env);
    const g = env.gain, tau = p.d / 3, tf = t + a + p.d * 1.5, end = tf + 0.03;
    g.value = 0;
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(peak, t + a);
    g.setTargetAtTime(0, t + a, tau);
    g.setValueAtTime(peak * Math.exp(-(tf - t - a) / tau), tf);
    g.linearRampToValueAtTime(0, end);
    env.connect(strip.input);
    car.start(t);
    mod.start(t);
    car.stop(end);
    mod.stop(end);
    K.voices++;
    stats.nodes += 4;
    car.onended = function () {
      K.voices--;
      stats.nodes -= 4;
      car.disconnect();
      mod.disconnect();
      mg.disconnect();
      env.disconnect();
    };
  }

  // Drum kit: single-letter names used by kit voices in the music notation.
  const DRUMS = {
    k: function (K, d, t, v) {
      shot(K, d, { t: t, f: 152, f2: 46, ft: 0.1, a: 0.002, d: 0.26, v: 0.45 * v });
      shot(K, d, { t: t, n: 'white', lp: 2400, a: 0.002, d: 0.02, v: 0.4 * v });
    },
    d: function (K, d, t, v) {
      shot(K, d, { t: t, f: 108, f2: 66, ft: 0.09, a: 0.003, d: 0.3, v: 0.36 * v });
      shot(K, d, { t: t, n: 'pink', lp: 500, a: 0.003, d: 0.06, v: 0.5 * v });
    },
    s: function (K, d, t, v) {
      shot(K, d, { t: t, n: 'white', bp: 1900, q: 0.6, a: 0.002, d: 0.17, v: 1.3 * v });
      shot(K, d, { t: t, w: 'triangle', f: 215, f2: 160, ft: 0.06, a: 0.002, d: 0.09, v: 0.26 * v });
    },
    r: function (K, d, t, v) {
      shot(K, d, { t: t, w: 'triangle', f: 640, f2: 560, a: 0.002, d: 0.035, v: 0.22 * v });
      shot(K, d, { t: t, n: 'white', hp: 3000, a: 0.002, d: 0.02, v: 0.4 * v });
    },
    h: function (K, d, t, v) { shot(K, d, { t: t, n: 'white', bp: 7600, q: 0.9, a: 0.002, d: 0.035, v: 1.1 * v }); },
    o: function (K, d, t, v) { shot(K, d, { t: t, n: 'white', bp: 7200, q: 0.8, a: 0.002, d: 0.24, v: 0.8 * v }); },
    x: function (K, d, t, v) { shot(K, d, { t: t, n: 'white', bp: 5200, q: 1.4, a: 0.012, d: 0.05, v: 1.0 * v }); },
    j: function (K, d, t, v) { shot(K, d, { t: t, n: 'white', bp: 6800, q: 1.8, a: 0.003, d: 0.12, v: 0.9 * v }); },
    u: function (K, d, t, v) { shot(K, d, { t: t, f: 205, f2: 132, ft: 0.07, a: 0.002, d: 0.22, v: 0.4 * v }); },
    t: function (K, d, t, v) { shot(K, d, { t: t, f: 150, f2: 96, ft: 0.07, a: 0.002, d: 0.26, v: 0.42 * v }); },
    l: function (K, d, t, v) { shot(K, d, { t: t, f: 108, f2: 68, ft: 0.08, a: 0.002, d: 0.32, v: 0.42 * v }); },
    b: function (K, d, t, v) {
      shot(K, d, { t: t, f: 84, f2: 40, ft: 0.25, a: 0.003, d: 1.0, v: 0.42 * v });
      shot(K, d, { t: t, n: 'brown', lp: 220, a: 0.004, d: 0.3, v: 0.8 * v });
    },
    c: function (K, d, t, v) { shot(K, d, { t: t, n: 'white', bp: 5600, q: 0.4, a: 0.003, d: 1.1, v: 0.8 * v }); },
    w: function (K, d, t, v) {
      const f = 1250 * (0.8 + 0.5 * K.rnd());
      shot(K, d, { t: t, f: f, f2: f * 1.7, ft: 0.03, a: 0.003, d: 0.1, v: 0.26 * v });
    },
    v: function (K, d, t, v) {
      const f = 520 * (0.85 + 0.3 * K.rnd());
      shot(K, d, { t: t, f: f, f2: f * 1.5, ft: 0.04, a: 0.003, d: 0.14, v: 0.3 * v });
    },
    q: function (K, d, t, v) { shot(K, d, { t: t, f: 1050, a: 0.002, d: 0.05, v: 0.3 * v }); },
    g: function (K, d, t, v) { shot(K, d, { t: t, n: 'white', bp: 3200, q: 4, a: 0.002, d: 0.025, v: 1.2 * v }); },
    z: function (K, d, t, v) {
      shot(K, d, { t: t, n: 'white', bp: 1300, q: 1, a: 0.002, d: 0.014, v: 1.0 * v });
      shot(K, d, { t: t + 0.012, n: 'white', bp: 1300, q: 1, a: 0.002, d: 0.014, v: 1.0 * v });
      shot(K, d, { t: t + 0.024, n: 'white', bp: 1200, q: 0.8, a: 0.002, d: 0.13, v: 1.1 * v });
    }
  };

  // ---------------------------------------------------------------- music player

  function makeDelay(ctx, spec, dest) {
    const input = gainNode(ctx, 1), dl = ctx.createDelay(2), dr = ctx.createDelay(2);
    const lp = ctx.createBiquadFilter(), hop = gainNode(ctx, 0.7), fb = gainNode(ctx, spec.fb);
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    lp.Q.value = 0.4;
    dl.delayTime.value = spec.time;
    dr.delayTime.value = spec.time;
    input.connect(dl);
    dl.connect(lp);
    lp.connect(hop);
    hop.connect(dr);
    dr.connect(fb);
    fb.connect(dl);
    const nodes = [input, dl, dr, lp, hop, fb];
    if (ctx.createStereoPanner) {
      const pl = ctx.createStereoPanner(), pr = ctx.createStereoPanner();
      // the first echo is the louder one, so it sits nearer the centre to keep left and right even
      pl.pan.value = -0.3;
      pr.pan.value = 0.6;
      lp.connect(pl);
      dr.connect(pr);
      pl.connect(dest);
      pr.connect(dest);
      nodes.push(pl, pr);
    } else {
      lp.connect(dest);
      dr.connect(dest);
    }
    return { input: input, nodes: nodes };
  }

  function makeStrip(ctx, v, player) {
    const input = gainNode(ctx, v.vol), nodes = [input], patch = v.patch || {};
    let tail = input;
    const tone = typeof patch.tone === 'number' ? [{ type: 'lowpass', f: patch.tone, q: 0.5 }] : patch.tone || [];
    for (let i = 0; i < tone.length; i++) {
      const f = ctx.createBiquadFilter();
      f.type = tone[i].type;
      f.frequency.value = tone[i].f;
      f.Q.value = tone[i].q || 0.7;
      if (tone[i].g) f.gain.value = tone[i].g;
      tail.connect(f);
      tail = f;
      nodes.push(f);
    }
    if (v.pan && ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = v.pan;
      tail.connect(pan);
      pan.connect(player.out);
      nodes.push(pan);
    } else {
      tail.connect(player.out);
    }
    if (v.rev > 0) {
      const s = gainNode(ctx, v.rev);
      tail.connect(s);
      s.connect(player.rev);
      nodes.push(s);
    }
    if (v.dly > 0) {
      const s = gainNode(ctx, v.dly);
      tail.connect(s);
      s.connect(player.delay.input);
      nodes.push(s);
    }
    let lfo = null;
    if (patch.vib) {
      lfo = ctx.createOscillator();
      lfo.frequency.value = patch.vib.rate;
      lfo.start();
    }
    return { input: input, nodes: nodes, lfo: lfo, patch: patch };
  }

  function Player(mix, song, t0, jingle) {
    const ctx = mix.ctx, self = this;
    this.mix = mix;
    this.song = song;
    this.loop = !jingle;
    this.out = gainNode(ctx, 0);
    this.rev = gainNode(ctx, 0);
    this.out.connect(jingle ? mix.musicSum : mix.duck);
    this.rev.connect(jingle ? mix.revIn : mix.duckRev);
    this.delay = makeDelay(ctx, song.delay, this.out);
    this.strips = song.voices.map(function (v) { return makeStrip(ctx, v, self); });
    this.pos = 0;
    this.idx = 0;
    this.secT = t0;
    this.endT = 0;
    this.stopped = false;
    this.done = false;
  }

  Player.prototype.fadeIn = function (now, dur) {
    const level = this.song.gain;
    if (dur <= 0) {
      this.out.gain.value = level;
      this.rev.gain.value = level;
      return;
    }
    this.out.gain.setTargetAtTime(level, now, dur / 4);
    this.rev.gain.setTargetAtTime(level, now, dur / 4);
  };

  // Fades out; tick() tears the graph down once the audio clock has passed disposeAt.
  Player.prototype.stop = function (now, fade) {
    this.stopped = true;
    fadeOut(this.out.gain, now, fade);
    fadeOut(this.rev.gain, now, fade);
    this.disposeAt = now + fade + 0.4;
  };

  Player.prototype.dispose = function () {
    this.stopped = true;
    for (let i = 0; i < this.strips.length; i++) {
      const s = this.strips[i];
      for (let j = 0; j < s.nodes.length; j++) s.nodes[j].disconnect();
      if (s.lfo) {
        try { s.lfo.stop(); } catch (e) { /* never started */ }
        s.lfo.disconnect();
      }
    }
    for (let i = 0; i < this.delay.nodes.length; i++) this.delay.nodes[i].disconnect();
    this.out.disconnect();
    this.rev.disconnect();
  };

  // Schedules everything that starts before now + horizon. Events that are already in the
  // past are dropped instead of being fired in a burst, so after a stalled or throttled timer
  // the song simply re-enters on its original beat grid.
  Player.prototype.tick = function (now, horizon) {
    if (this.stopped || this.done) return;
    const song = this.song, limit = now + horizon;
    for (;;) {
      const sec = song.sections[song.order[this.pos]], ev = sec.events;
      while (this.idx < ev.length) {
        const e = ev[this.idx], at = this.secT + e.t;
        if (at >= limit) return;
        if (at > now - LATE_OK) this.play(e, at < now ? now : at);
        this.idx++;
      }
      if (this.secT + sec.dur >= limit) return;
      this.secT += sec.dur;
      this.idx = 0;
      if (++this.pos >= song.order.length) {
        if (!this.loop) {
          this.done = true;
          this.endT = this.secT;
          return;
        }
        this.pos = song.loopIndex;
      }
    }
  };

  Player.prototype.play = function (e, at) {
    const st = this.strips[e.v], K = this.mix.kit;
    if (e.k) {
      const hit = DRUMS[e.k];
      if (hit) hit(K, st.input, at, e.vel * (0.9 + 0.2 * K.rnd()));
      return;
    }
    if (K.voices >= K.cap) {
      stats.dropped++;
      return;
    }
    const p = st.patch, vel = e.vel * (0.94 + 0.12 * K.rnd()), t = at + K.rnd() * 0.004;
    if (p.fm) playFM(K, st, p, mtof(e.m), t, e.d, vel);
    else playTone(K, st, p, mtof(e.m), t, e.d, vel);
  };

  // ---------------------------------------------------------------- sound effects

  function Sfx(K, t, out, v, pitch) {
    this.K = K;
    this.t = t;
    this.out = out;
    this.vol = v;
    this.pitch = pitch;
    this.end = t;
  }

  Sfx.prototype.prep = function (o) {
    const p = this.pitch;
    o.t = this.t + (o.at || 0);
    o.v = (o.v == null ? 0.2 : o.v) * this.vol;
    if (p !== 1) {
      if (o.f) o.f *= p;
      if (o.f2) o.f2 *= p;
      if (o.lp) o.lp *= p;
      if (o.hp) o.hp *= p;
      if (o.bp) o.bp *= p;
      if (o.c2) o.c2 *= p;
      if (o.seq) for (let i = 1; i < o.seq.length; i += 2) o.seq[i] *= p;
    }
    return o;
  };

  Sfx.prototype.tone = function (o) {
    const e = shot(this.K, this.out, this.prep(o));
    if (e > this.end) this.end = e;
    return this;
  };

  Sfx.prototype.noise = function (o) {
    if (!o.n) o.n = 'white';
    return this.tone(o);
  };

  Sfx.prototype.fm = function (o) {
    const e = shotFM(this.K, this.out, this.prep(o));
    if (e > this.end) this.end = e;
    return this;
  };

  Sfx.prototype.rnd = function (lo, hi) { return lo + (hi - lo) * this.K.rnd(); };
  Sfx.prototype.pick = function (list) { return list[Math.floor(this.K.rnd() * list.length)]; };

  function fire(mix, def, t, opts) {
    const K = mix.kit, ctx = mix.ctx;
    let v = def.vol, pitch = 1, pan = 0;
    if (opts) {
      if (opts.vol >= 0) v *= Math.min(4, opts.vol);
      if (opts.pitch > 0) pitch = clamp(+opts.pitch, 0.25, 4);
      if (opts.pan >= -1 || opts.pan < 0) pan = clamp(+opts.pan, -1, 1);
    }
    if (def.vary) pitch *= 1 + (K.rnd() - 0.5) * def.vary;
    let out = mix.sfxBus, extra = null;
    if (pan || def.rev) {
      const head = pan && ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
      if (head.pan) head.pan.value = pan;
      head.connect(mix.sfxBus);
      extra = [head];
      if (def.rev) {
        const send = gainNode(ctx, def.rev);
        head.connect(send);
        send.connect(mix.fxRevIn);
        extra.push(send);
      }
      out = head;
    }
    const s = new Sfx(K, t, out, v, pitch);
    def.build(s);
    if (extra && mix === state.mix) {
      stats.nodes += extra.length;
      state.sfxExtras.push({ end: s.end + 0.1, nodes: extra });
    }
    return s.end;
  }

  // Panner / reverb-send nodes of finished effects have no source of their own to end them.
  function pruneExtras(now) {
    const list = state.sfxExtras;
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const x = list[i];
      if (x.end < now) {
        stats.nodes -= x.nodes.length;
        for (let j = 0; j < x.nodes.length; j++) x.nodes[j].disconnect();
      } else {
        list[n++] = x;
      }
    }
    list.length = n;
  }

  // ---------------------------------------------------------------- ambience beds

  function Bed(mix, def, t0) {
    const ctx = mix.ctx;
    this.mix = mix;
    this.K = mix.kit;
    this.ctx = ctx;
    this.def = def;
    this.t0 = t0;
    this.level = def.vol == null ? 1 : def.vol;
    this.nodes = [];
    this.sources = [];
    this.jobs = [];
    this.dead = false;
    this.out = this.gain(0);
    this.revOut = this.gain(0);
    this.wet = this.gain(1);
    const send = this.gain(def.rev == null ? 0.5 : def.rev);
    this.out.connect(mix.ambBus);
    this.revOut.connect(mix.fxRevIn);
    this.wet.connect(this.out);
    this.wet.connect(send);
    send.connect(this.revOut);
    def.build(this, t0);
  }

  Bed.prototype.keep = function (n) { this.nodes.push(n); return n; };
  Bed.prototype.gain = function (v) { return this.keep(gainNode(this.ctx, v)); };
  Bed.prototype.rnd = function (lo, hi) { return lo + (hi - lo) * this.K.rnd(); };

  Bed.prototype.filter = function (type, f, q) {
    const n = this.ctx.createBiquadFilter();
    n.type = type;
    n.frequency.value = f;
    n.Q.value = q || 0.7;
    return this.keep(n);
  };

  Bed.prototype.pan = function (p) {
    if (!this.ctx.createStereoPanner) return this.gain(1);
    const n = this.ctx.createStereoPanner();
    n.pan.value = p;
    return this.keep(n);
  };

  Bed.prototype.noise = function (color, rate) {
    const n = this.ctx.createBufferSource();
    n.buffer = this.K.noise(color);
    n.loop = true;
    if (rate) n.playbackRate.value = rate;
    n.start(this.t0, this.K.rnd() * 2.4);
    this.sources.push(n);
    return this.keep(n);
  };

  Bed.prototype.lfo = function (rate, depth, param) {
    const o = this.ctx.createOscillator(), g = this.gain(depth);
    o.frequency.value = rate;
    o.connect(g);
    g.connect(param);
    o.start(this.t0);
    this.sources.push(o);
    this.keep(o);
  };

  Bed.prototype.chain = function () {
    for (let i = 1; i < arguments.length; i++) arguments[i - 1].connect(arguments[i]);
    return arguments[arguments.length - 1];
  };

  // fn(time) schedules something at `time` and returns the seconds until its next call.
  Bed.prototype.every = function (fn, delay) {
    this.jobs.push({ next: this.t0 + (delay || 0), fn: fn });
  };

  // A slow random walk on an AudioParam - gusts, swells, flicker.
  Bed.prototype.wander = function (param, lo, hi, minDt, maxDt) {
    const self = this;
    param.value = (lo + hi) / 2;
    this.every(function (t) {
      const dt = self.rnd(minDt, maxDt);
      param.setTargetAtTime(self.rnd(lo, hi), t, dt * 0.4);
      return dt;
    }, 0);
  };

  Bed.prototype.tick = function (now, horizon) {
    if (this.dead) return;
    for (let i = 0; i < this.jobs.length; i++) {
      const job = this.jobs[i];
      while (job.next < now + horizon) {
        const at = Math.max(job.next, now);
        job.next = at + Math.max(0.01, job.fn(at));
      }
    }
  };

  Bed.prototype.fadeIn = function (now, dur) {
    if (dur <= 0) {
      this.out.gain.value = this.level;
      this.revOut.gain.value = this.level;
      return;
    }
    this.out.gain.setTargetAtTime(this.level, now, dur / 4);
    this.revOut.gain.setTargetAtTime(this.level, now, dur / 4);
  };

  Bed.prototype.stop = function (now, fade) {
    this.dead = true;
    fadeOut(this.out.gain, now, fade);
    fadeOut(this.revOut.gain, now, fade);
    this.disposeAt = now + fade + 0.4;
  };

  Bed.prototype.dispose = function () {
    this.dead = true;
    for (let i = 0; i < this.sources.length; i++) {
      try { this.sources[i].stop(); } catch (e) { /* already stopped */ }
    }
    for (let i = 0; i < this.nodes.length; i++) this.nodes[i].disconnect();
    this.nodes.length = 0;
    this.sources.length = 0;
  };

  // ---------------------------------------------------------------- live context

  function contextClass() { return globalThis.AudioContext || globalThis.webkitAudioContext; }
  function live() { return !!state.ctx && state.ctx.state === 'running'; }

  function load() {
    try {
      const store = globalThis.localStorage;
      const raw = store && store.getItem(STORE_KEY);
      if (!raw) return;
      const o = JSON.parse(raw);
      KINDS.forEach(function (k) {
        if (typeof o[k] === 'number' && isFinite(o[k])) vol[k] = clamp(o[k], 0, 1);
      });
      A.muted = !!o.muted;
    } catch (e) { /* storage unavailable or corrupt: keep defaults */ }
  }

  function save() {
    try {
      const store = globalThis.localStorage;
      if (store) store.setItem(STORE_KEY, JSON.stringify({ master: vol.master, music: vol.music, sfx: vol.sfx, muted: A.muted }));
    } catch (e) { /* storage unavailable */ }
  }

  function applyMaster() {
    if (!state.mix) return;
    const target = A.muted || state.hidden ? 0 : vol.master;
    state.mix.master.gain.setTargetAtTime(target, state.ctx.currentTime, 0.02);
  }

  function applyMuffle(mix, on, now) {
    mix.muffle.frequency.setTargetAtTime(on ? MUFFLE_HZ : OPEN_HZ, now, on ? 0.08 : 0.15);
    mix.muffleGain.gain.setTargetAtTime(on ? MUFFLE_GAIN : 1, now, 0.1);
  }

  function boot() {
    try {
      const AC = contextClass();
      state.ctx = new AC({ latencyHint: 'interactive' });
    } catch (e) {
      state.failed = true;
      state.ctx = null;
      warnOnce('could not create an AudioContext: ' + e.message);
      return;
    }
    state.mix = new Mixer(state.ctx, { master: A.muted || state.hidden ? 0 : vol.master, music: vol.music, sfx: vol.sfx });
    if (state.muffled) applyMuffle(state.mix, true, state.ctx.currentTime);
    state.ctx.onstatechange = guarded(reconcile);
    state.timer = setInterval(guarded(tick), TICK_MS);
    if (state.timer && state.timer.unref) state.timer.unref();
  }

  function swapMusic(id, fade) {
    const now = state.ctx.currentTime, old = state.player;
    if (old) {
      old.stop(now, fade);
      state.dying.push(old);
    }
    state.player = null;
    if (id === null) return;
    const p = new Player(state.mix, defs.music[id], now + 0.06, false);
    p.fadeIn(now, old ? fade : 0.03);
    p.tick(now, LOOKAHEAD);
    state.player = p;
  }

  function swapBed(id) {
    const now = state.ctx.currentTime;
    if (state.bed) {
      state.bed.stop(now, AMBIENCE_FADE);
      state.dying.push(state.bed);
    }
    state.bed = null;
    if (id === null) return;
    const b = new Bed(state.mix, defs.ambience[id], now + 0.02);
    b.id = id;
    b.fadeIn(now, AMBIENCE_FADE);
    state.bed = b;
  }

  // Brings what is sounding in line with what was requested (possibly before unlock).
  function reconcile() {
    if (!live()) return;
    const want = A.musicId, have = state.player ? state.player.song.id : null;
    if (want !== have) swapMusic(want, 0.4);
    if (state.bedId !== (state.bed ? state.bed.id : null)) swapBed(state.bedId);
  }

  // A new stinger cuts off one that is still sounding; the music bus stays ducked until it ends.
  const startJingle = guarded(function (def) {
    const mix = state.mix, now = state.ctx.currentTime;
    while (state.jingles.length) {
      const old = state.jingles.pop();
      old.stop(now, 0.15);
      state.dying.push(old);
    }
    const p = new Player(mix, def, now + 0.04, true);
    p.fadeIn(now, 0);
    p.tick(now, LOOKAHEAD);
    state.jingles.push(p);
    const back = Math.max(now + 0.2, now + def.seconds - 0.2);
    [mix.duck.gain, mix.duckRev.gain].forEach(function (g) {
      fadeTo(g, DUCK, now, 0.15);
      g.setTargetAtTime(1, back, 0.3);
    });
  });

  // The game loop must never die because of audio.
  function guarded(fn) {
    return function (a, b) {
      try {
        return fn(a, b);
      } catch (e) {
        warnOnce(e && e.message ? e.message : String(e));
        return undefined;
      }
    };
  }

  function tick() {
    if (!live()) return;
    const now = state.ctx.currentTime;
    if (state.player) state.player.tick(now, LOOKAHEAD);
    if (state.bed) state.bed.tick(now, LOOKAHEAD);
    const js = state.jingles;
    for (let i = js.length - 1; i >= 0; i--) {
      js[i].tick(now, LOOKAHEAD);
      if (js[i].done && now > js[i].endT + 4) {
        js[i].dispose();
        js.splice(i, 1);
      }
    }
    const dying = state.dying;
    for (let i = dying.length - 1; i >= 0; i--) {
      if (now >= dying[i].disposeAt) {
        dying[i].dispose();
        dying.splice(i, 1);
      }
    }
    if (state.sfxExtras.length) pruneExtras(now);
  }

  function onVisibility() {
    state.hidden = !!document.hidden;
    const ctx = state.ctx;
    if (!ctx) return;
    applyMaster();
    clearTimeout(state.hideTimer);
    if (state.hidden) {
      state.hideTimer = later(function () {
        if (state.hidden && ctx.state === 'running') ctx.suspend();
      }, 150);
    } else if (state.unlocked && ctx.state !== 'running') {
      const p = ctx.resume();
      if (p && p.then) p.then(reconcile, noop);
    }
  }

  // ---------------------------------------------------------------- public API

  A.muted = false;
  A.musicId = null;
  A.tracks = [];

  A.init = function () {
    if (state.inited) return;
    state.inited = true;
    load();
    if (typeof document !== 'undefined' && document.addEventListener) {
      state.hidden = !!document.hidden;
      document.addEventListener('visibilitychange', onVisibility);
    }
  };

  A.unlock = function () {
    if (live() || state.failed || !contextClass()) return;
    try {
      if (!state.inited) A.init();
      if (!state.ctx) boot();
      if (!state.ctx) return;
      state.unlocked = true;
      if (state.ctx.state !== 'running' && !state.hidden) {
        const p = state.ctx.resume();
        if (p && p.then) p.then(reconcile, noop);
      }
      reconcile();
    } catch (e) {
      state.failed = true;
      warnOnce('audio disabled: ' + e.message);
    }
  };

  A.music = guarded(function (id, opts) {
    if (id === undefined) id = null;
    if (id !== null && !defs.music[id]) {
      warnOnce('unknown music id: ' + id);
      return;
    }
    if (id === A.musicId) return;
    A.musicId = id;
    if (live()) swapMusic(id, opts && opts.fade != null ? Math.max(0, +opts.fade || 0) : 1.2);
  });

  A.stopMusic = function (fade) {
    A.music(null, { fade: fade == null ? 1.2 : fade });
  };

  A.jingle = function (id) {
    const def = defs.jingle[id];
    if (!def) {
      warnOnce('unknown jingle id: ' + id);
      return 0;
    }
    if (live()) startJingle(def);
    return def.seconds;
  };

  A.sfx = guarded(function (id, opts) {
    const def = defs.sfx[id];
    if (!def) {
      warnOnce('unknown sfx id: ' + id);
      return;
    }
    if (!live()) return;
    const now = state.ctx.currentTime, last = state.sfxLast[id];
    if (last !== undefined && now - last < def.gap) return;
    const list = state.sfxLive;
    let n = 0;
    for (let i = 0; i < list.length; i++) if (list[i] > now) list[n++] = list[i];
    list.length = n;
    if (n >= (def.prio > 0 ? MAX_SFX : MAX_SFX_LOW)) return;
    state.sfxLast[id] = now;
    list.push(fire(state.mix, def, now + 0.004, opts));
  });

  A.ambience = guarded(function (id) {
    if (id === undefined) id = null;
    if (id !== null && !defs.ambience[id]) {
      warnOnce('unknown ambience id: ' + id);
      return;
    }
    if (id === state.bedId) return;
    state.bedId = id;
    if (live()) swapBed(id);
  });

  A.setVolume = function (kind, v) {
    if (KINDS.indexOf(kind) < 0) {
      warnOnce('unknown volume kind: ' + kind);
      return;
    }
    v = +v;
    vol[kind] = isFinite(v) ? clamp(v, 0, 1) : vol[kind];
    if (state.mix) {
      const now = state.ctx.currentTime;
      if (kind === 'master') applyMaster();
      else (kind === 'music' ? state.mix.musicVol : state.mix.fxVol).gain.setTargetAtTime(vol[kind], now, 0.02);
    }
    save();
  };

  A.getVolume = function (kind) {
    return KINDS.indexOf(kind) < 0 ? 0 : vol[kind];
  };

  A.toggleMute = function () {
    A.muted = !A.muted;
    applyMaster();
    save();
    return A.muted;
  };

  A.setMuffle = function (on) {
    state.muffled = !!on;
    if (state.mix) applyMuffle(state.mix, state.muffled, state.ctx.currentTime);
  };

  A.list = function (kind) {
    return defs[kind] ? Object.keys(defs[kind]) : [];
  };

  // TEST HOOK. Renders at unity volumes so measurements do not depend on saved settings.
  // A compressor node needs a moment after its context starts before it passes transients at
  // full level, so the render begins with a short silent lead-in that is trimmed off again.
  A.renderOffline = function (kind, id, seconds, sampleRate, opts) {
    const OAC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
    if (!OAC) return Promise.resolve(null);
    const def = defs[kind] && defs[kind][id];
    if (!def) return Promise.reject(new Error('unknown ' + kind + ' id: ' + id));
    const sr = sampleRate || 44100, lead = 0.3;
    const secs = seconds || (kind === 'ambience' ? 12 : kind === 'sfx' ? (def.len || 1.5) + 1 : def.seconds + 2.5);
    const frames = Math.ceil(secs * sr), skip = Math.round(lead * sr);
    const ctx = new OAC(2, frames + skip, sr);
    const mix = new Mixer(ctx, { master: 1, music: 1, sfx: 1 });
    const step = 0.2, horizon = step + 0.1;
    let ticker = null;
    if (kind === 'music' || kind === 'jingle') {
      ticker = new Player(mix, def, lead, kind === 'jingle');
      ticker.fadeIn(0, 0);
    } else if (kind === 'ambience') {
      ticker = new Bed(mix, def, lead);
      ticker.fadeIn(0, 0);
    } else {
      fire(mix, def, lead, opts);
    }
    if (ticker && typeof ctx.suspend === 'function') {
      // the offline twin of the live scheduler: pause every 0.2 s of audio and schedule the next slice
      ticker.tick(0, lead + horizon);
      for (let k = 1; lead + k * step < secs + lead - 0.01; k++) {
        const t = lead + k * step;
        ctx.suspend(t).then(function () {
          ticker.tick(t, horizon);
          ctx.resume();
        });
      }
    } else if (ticker) {
      // no suspend() on this offline context: everything is scheduled up front instead
      mix.kit.cap = Infinity;
      ticker.tick(0, lead + secs);
    }
    function trim(full) {
      const out = ctx.createBuffer(2, frames, sr);
      for (let ch = 0; ch < 2; ch++) out.getChannelData(ch).set(full.getChannelData(ch).subarray(skip, skip + frames));
      return out;
    }
    const done = ctx.startRendering();
    if (done && done.then) return done.then(trim);
    return new Promise(function (resolve) {
      ctx.oncomplete = function (e) { resolve(trim(e.renderedBuffer)); };
    });
  };

  // ---------------------------------------------------------------- hooks for sfx.js / music.js

  A._defs = defs;
  A._stats = stats;
  A._state = state;
  A._tick = tick;
  A._lib = { shot: shot, shotFM: shotFM, mtof: mtof, prng: prng, clamp: clamp, PATCHES: PATCHES, DRUMS: DRUMS, Mixer: Mixer, Player: Player };

  A._sfx = function (id, o, build) {
    defs.sfx[id] = {
      id: id, build: build, vol: o.vol == null ? 1 : o.vol, gap: o.gap || SFX_GAP,
      prio: o.prio == null ? 1 : o.prio, vary: o.vary || 0, rev: o.rev || 0, len: o.len || 0
    };
  };

  A._ambience = function (id, def) { defs.ambience[id] = def; };
})();
