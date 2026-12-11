(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});

  // "Wickhand" — the game's own proportional pixel typeface. Cap height 7, two rows of descender.
  // Rows are separated by '/', an empty row is blank, '#' is ink.
  const GLYPHS = {
    A: '.##./#..#/#..#/####/#..#/#..#/#..#',
    B: '###./#..#/#..#/###./#..#/#..#/###.',
    C: '.##./#..#/#.../#.../#.../#..#/.##.',
    D: '###./#..#/#..#/#..#/#..#/#..#/###.',
    E: '####/#.../#.../###./#.../#.../####',
    F: '####/#.../#.../###./#.../#.../#...',
    G: '.##./#..#/#.../#.##/#..#/#..#/.###',
    H: '#..#/#..#/#..#/####/#..#/#..#/#..#',
    I: '###/.#./.#./.#./.#./.#./###',
    J: '..##/...#/...#/...#/...#/#..#/.##.',
    K: '#..#/#..#/#.#./##../#.#./#..#/#..#',
    L: '#.../#.../#.../#.../#.../#.../####',
    M: '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#',
    N: '#..#/##.#/##.#/#.##/#.##/#..#/#..#',
    O: '.##./#..#/#..#/#..#/#..#/#..#/.##.',
    P: '###./#..#/#..#/###./#.../#.../#...',
    Q: '.##./#..#/#..#/#..#/#..#/#.#./.#.#',
    R: '###./#..#/#..#/###./#.#./#..#/#..#',
    S: '.###/#.../#.../.##./...#/...#/###.',
    T: '#####/..#../..#../..#../..#../..#../..#..',
    U: '#..#/#..#/#..#/#..#/#..#/#..#/.##.',
    V: '#...#/#...#/#...#/#...#/.#.#./.#.#./..#..',
    W: '#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#',
    X: '#...#/#...#/.#.#./..#../.#.#./#...#/#...#',
    Y: '#...#/#...#/.#.#./..#../..#../..#../..#..',
    Z: '####/...#/..#./.#../#.../#.../####',
    a: '//.##./...#/.###/#..#/.###',
    b: '#.../#.../###./#..#/#..#/#..#/###.',
    c: '//.###/#.../#.../#.../.###',
    d: '...#/...#/.###/#..#/#..#/#..#/.###',
    e: '//.##./#..#/####/#.../.###',
    f: '..##/.#../###./.#../.#../.#../.#..',
    g: '//.###/#..#/#..#/#..#/.###/...#/.##.',
    h: '#.../#.../###./#..#/#..#/#..#/#..#',
    i: '#//#/#/#/#/#',
    j: '..#//..#/..#/..#/..#/..#/#.#/.#.',
    k: '#.../#.../#..#/#.#./##../#.#./#..#',
    l: '#./#./#./#./#./#./.#',
    m: '//##.#./#.#.#/#.#.#/#.#.#/#.#.#',
    n: '//###./#..#/#..#/#..#/#..#',
    o: '//.##./#..#/#..#/#..#/.##.',
    p: '//###./#..#/#..#/#..#/###./#.../#...',
    q: '//.###/#..#/#..#/#..#/.###/...#/...#',
    r: '//#.##/##../#.../#.../#...',
    s: '//.###/#.../.##./...#/###.',
    t: '.#../.#../###./.#../.#../.#../..##',
    u: '//#..#/#..#/#..#/#..#/.###',
    v: '//#...#/#...#/#...#/.#.#./..#..',
    w: '//#...#/#...#/#.#.#/#.#.#/.#.#.',
    x: '//#..#/#..#/.##./#..#/#..#',
    y: '//#..#/#..#/#..#/#..#/.###/...#/.##.',
    z: '//####/...#/.##./#.../####',
    0: '.##./#..#/#.##/##.#/#..#/#..#/.##.',
    1: '.#./##./.#./.#./.#./.#./###',
    2: '.##./#..#/...#/..#./.#../#.../####',
    3: '###./...#/...#/.##./...#/...#/###.',
    4: '#..#/#..#/#..#/####/...#/...#/...#',
    5: '####/#.../###./...#/...#/#..#/.##.',
    6: '.##./#.../#.../###./#..#/#..#/.##.',
    7: '####/...#/...#/..#./.#../.#../.#..',
    8: '.##./#..#/#..#/.##./#..#/#..#/.##.',
    9: '.##./#..#/#..#/.###/...#/...#/.##.',
    '.': '//////#',
    ',': '//////.#/#.',
    '!': '#/#/#/#/#//#',
    '?': '.##./#..#/...#/..#./.#..//.#..',
    "'": '#/#',
    '"': '#.#/#.#',
    ':': '///#///#',
    ';': '///.#///.#/#.',
    '-': '////###',
    '\u2014': '////#####',
    _: '//////####',
    '(': '.#/#./#./#./#./#./.#',
    ')': '#./.#/.#/.#/.#/.#/#.',
    '[': '##/#./#./#./#./#./##',
    ']': '##/.#/.#/.#/.#/.#/##',
    '/': '..#/..#/.#./.#./.#./#../#..',
    '\\': '#../#../.#./.#./.#./..#/..#',
    '+': '///.#./###/.#.',
    '=': '///###//###',
    '*': '/#.#/.#./#.#',
    '%': '#..#/...#/..#./..#./.#../#.../#..#',
    '&': '.#.../#.#../#.#../.#.../#.#.#/#..#./.##.#',
    '#': '/.#.#./#####/.#.#./#####/.#.#.',
    '<': '//..#/.#./#../.#./..#',
    '>': '//#../.#./..#/.#./#..',
    '@': '.###./#...#/#.###/#.#.#/#.###/#..../.###.',
    '^': '.#./#.#',
    '~': '///.#.#/#.#.',
    '|': '#/#/#/#/#/#/#',
    '\u2026': '//////#.#.#',
    '\u266a': '..###/..#.#/..#../..#../.##../###../.#...',
    '\u2665': '/.#.#./#####/#####/.###./..#..',
    '\u25bc': '///#####/.###./..#..',
    '\u25b2': '//..#../.###./#####',
    '\u25b6': '/#../##./###/##./#..',
    '\u25c0': '/..#/.##/###/.##/..#',
    '\u25c6': '/..#../.###./#####/.###./..#..',
    '\u00d7': '///#.#/.#./#.#',
    '\u2605': '/..#../..#../#####/.###./.#.#./#...#',
    'á': '...#./...../.##./...#/.###/#..#/.###',
    'é': '...#./...../.##./#..#/####/#.../.###',
    'í': '..#./...../#/#/#/#/#',
    'ó': '...#./...../.##./#..#/#..#/#..#/.##.',
    'ú': '..#../...../#..#/#..#/#..#/#..#/.###',
    'ü': '#..#./...../#..#/#..#/#..#/#..#/.###',
    'ñ': '.#.#./.....//###./#..#/#..#/#..#/#..#',
    'Á': '..#../...../.##./#..#/#..#/####/#..#/#..#/#..#',
    'É': '..#../...../####/#.../#.../###./#.../#.../####',
    'Í': '..#../...../###/.#./.#./.#./.#./.#./###',
    'Ó': '..#../...../.##./#..#/#..#/#..#/#..#/#..#/.##.',
    'Ú': '..#../...../#..#/#..#/#..#/#..#/#..#/#..#/.##.',
    'Ü': '#..#./...../#..#/#..#/#..#/#..#/#..#/#..#/.##.',
    'Ñ': '.#.#./...../##..#/###.#/#.#.#/#..##/#..##/#...#/#...#',
    '¡': '#//////#',
    '¿': '.##./#..#/...#/..#./.#..//.#..',
    '«': '//..#...#/.#...#./#...#../.#...#./..#...#',
    '»': '//#...#../.#...#./..#...#/.#...#./#...#..',
  };

  const CELL_H = 9;
  const SPACE_W = 3;
  const TAGS = {
    gold: 'au3', red: 're3', ember: 're4', blue: 'bl3', frost: 'bl4', green: 'gr4', violet: 'vi4', gray: 'st3',
    dim: 'st2', white: 'white', teal: 'wa4', rose: 'ro1', cream: 'sa5',
  };

  const font = (G.font = { lineH: 10, glyphs: {}, tags: TAGS });
  let atlas = null;
  let atlasBig = null;
  const tinted = {};
  const tintedBig = {};

  function build() {
    const keys = Object.keys(GLYPHS);
    let total = 0;
    const parsed = keys.map((ch) => {
      const rows = GLYPHS[ch].split('/');
      const w = rows.reduce((m, r) => Math.max(m, r.length), 0);
      total += w + 1;
      return { ch, rows, w };
    });
    const pix = new G.Pix(total, CELL_H);
    let x = 0;
    for (const g of parsed) {
      for (let y = 0; y < g.rows.length; y++) {
        for (let i = 0; i < g.rows[y].length; i++) if (g.rows[y][i] === '#') pix.set(x + i, y, 'white');
      }
      font.glyphs[g.ch] = { x, w: g.w };
      x += g.w + 1;
    }
    atlas = pix.canvas();
    atlasBig = pix.epx().canvas();
  }

  function atlasFor(color, big) {
    if (!atlas) build();
    const cache = big ? tintedBig : tinted;
    const base = big ? atlasBig : atlas;
    let c = cache[color];
    if (!c) {
      c = cache[color] = G.makeCanvas(base.width, base.height);
      const ctx = c.getContext('2d');
      ctx.drawImage(base, 0, 0);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = G.hex(color);
      ctx.fillRect(0, 0, c.width, c.height);
    }
    return c;
  }

  function adv(ch) {
    if (ch === ' ') return SPACE_W + 1;
    const g = font.glyphs[ch] || font.glyphs['?'];
    return g.w + 1;
  }

  const tokenCache = new Map();
  // Splits "{gold}text{/}" markup into per-character tokens: { ch, c } with c = palette colour or null.
  font.tokens = function (str) {
    if (typeof str !== 'string') return str;
    if (G.t) str = G.t(str);
    let t = tokenCache.get(str);
    if (t) return t;
    if (!atlas) build();
    t = [];
    let col = null;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === '{') {
        const end = str.indexOf('}', i);
        if (end > 0) {
          const tag = str.slice(i + 1, end);
          col = tag === '/' ? null : TAGS[tag] || (G.PAL[tag] ? tag : null);
          i = end;
          continue;
        }
      }
      t.push({ ch, c: col });
    }
    if (tokenCache.size > 600) tokenCache.clear();
    tokenCache.set(str, t);
    return t;
  };

  font.measure = function (str) {
    const t = font.tokens(str);
    let w = 0;
    for (let i = 0; i < t.length; i++) w += adv(t[i].ch);
    return Math.max(0, w - 1);
  };

  // Word-wraps to pixel width; '\n' forces a break. Returns an array of token arrays.
  font.wrap = function (str, maxW) {
    const t = font.tokens(str);
    const lines = [];
    let line = [];
    let lineW = 0;
    let word = [];
    let wordW = 0;
    const flushWord = () => {
      if (!word.length) return;
      if (line.length && lineW + wordW > maxW) {
        while (line.length && line[line.length - 1].ch === ' ') line.pop();
        lines.push(line);
        line = [];
        lineW = 0;
      }
      for (const tok of word) line.push(tok);
      lineW += wordW;
      word = [];
      wordW = 0;
    };
    for (const tok of t) {
      if (tok.ch === '\n') {
        flushWord();
        lines.push(line);
        line = [];
        lineW = 0;
      } else if (tok.ch === ' ') {
        flushWord();
        if (line.length) {
          line.push(tok);
          lineW += adv(' ');
        }
      } else {
        word.push(tok);
        wordW += adv(tok.ch);
      }
    }
    flushWord();
    if (line.length || !lines.length) lines.push(line);
    return lines;
  };

  function drawRun(ctx, toks, x, y, color, forceColor, max, scale, wave, big) {
    let cx = x;
    const n = max === undefined ? toks.length : Math.min(toks.length, max);
    for (let i = 0; i < n; i++) {
      const tok = toks[i];
      if (tok.ch !== ' ') {
        const g = font.glyphs[tok.ch] || font.glyphs['?'];
        const src = atlasFor(forceColor ? color : tok.c || color, big);
        const dy = wave ? Math.round(Math.sin(G.frame * 0.12 + i * 0.7) * wave) : 0;
        if (big) ctx.drawImage(src, g.x * 2, 0, g.w * 2, CELL_H * 2, cx, y + dy, g.w * 2, CELL_H * 2);
        else if (scale === 1) ctx.drawImage(src, g.x, 0, g.w, CELL_H, cx, y + dy, g.w, CELL_H);
        else ctx.drawImage(src, g.x, 0, g.w, CELL_H, cx, y + dy * scale, g.w * scale, CELL_H * scale);
      }
      cx += adv(tok.ch) * scale;
    }
  }

  // opts: color, shadow, outline, align ('left'|'center'|'right'), max (glyph count), scale, wave, alpha
  G.text = function (ctx, str, x, y, opts) {
    opts = opts || {};
    const toks = font.tokens(str);
    const big = !!opts.big;
    const scale = big ? 2 : opts.scale || 1;
    const color = opts.color || 'white';
    x = Math.round(x);
    y = Math.round(y);
    if (opts.align === 'center') x -= Math.round((font.measure(toks) * scale) / 2);
    else if (opts.align === 'right') x -= font.measure(toks) * scale;
    const prevAlpha = ctx.globalAlpha;
    if (opts.alpha !== undefined) ctx.globalAlpha = prevAlpha * opts.alpha;
    if (opts.outline) {
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (ox || oy) drawRun(ctx, toks, x + ox, y + oy, opts.outline, true, opts.max, scale, opts.wave, big);
        }
      }
    }
    if (opts.shadow) drawRun(ctx, toks, x, y + (big ? 2 : scale), opts.shadow, true, opts.max, scale, opts.wave, big);
    drawRun(ctx, toks, x, y, color, false, opts.max, scale, opts.wave, big);
    ctx.globalAlpha = prevAlpha;
    return font.measure(toks) * scale;
  };

  font.has = (ch) => ch === ' ' || ch === '\n' || !!GLYPHS[ch];
  font.chars = Object.keys(GLYPHS);
})();
