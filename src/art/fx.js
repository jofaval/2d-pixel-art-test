(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const U = G.U;
  const Pix = G.Pix;

  const HEART = ['.kk...kk.', 'kLhk.kRRk', 'kLLLkRRRk', 'kLLLLRRRk', '.kLLLRRk.', '..kLLRk..', '...kLk...', '....k....'];
  const ICONS = {
    kindle: ['......o......', '.....oo......', '.....oyo.....', '....oyyo.....', '...ooyyoo....', '...oyyyyo.o..', '..ooywwyooo..', '..oyywwwyyo..', '..oyywwwyyo..', '..ooywwwyoo..', '...ooyyyoo...', '....ooooo....'],
    rime: ['......w......', '.....wbw.....', '....wbBbw....', '...wbBBBbw...', '...bBBwBBb...', '..bBBwwBBBb..', '..bBBwBBBBb..', '...bBBBBBb...', '...dbBBBbd...', '....dbBbd....', '.....dbd.....', '......d......'],
    gale: ['.............', '......ggg....', '.....g...g...', '.........g...', '.gggggggg....', '.............', '.wwwwwwwwww..', '...........w.', '..ggggg....w.', '.......g..w..', '.......g.....', '....ggg......'],
    dawn: ['......y......', '.y....y....y.', '..y.......y..', '....yyyyy....', '...ywwwwwy...', '...ywwwwwy...', 'yy.ywwwwwy.yy', '...ywwwwwy...', '...ywwwwwy...', '....yyyyy....', '..y.......y..', '.y....y....y.', '......y......'],
  };
  const ICON_LEGEND = {
    kindle: { o: 're3', y: 're4', w: 'au4' },
    rime: { b: 'bl3', B: 'bl4', w: 'wh0', d: 'bl1' },
    gale: { g: 'wa4', w: 'wh0' },
    dawn: { y: 'au3', w: 'au4' },
  };
  const COIN = [
    ['..yyy..', '.yYYYd.', 'yYwYYYd', 'yYwYYYd', 'yYYYYYd', '.yYYYd.', '..ddd..'],
    ['..yyy..', '..yYd..', '.yYwYd.', '.yYwYd.', '.yYYYd.', '..yYd..', '..ddd..'],
    ['...y...', '...Y...', '...w...', '...Y...', '...Y...', '...Y...', '...d...'],
  ];
  const HEART_PICK = ['.rr.rr.', 'rRhrRRr', 'rRRRRRr', '.rRRRr.', '..rRr..', '...r...'];
  const MOTE = [['..b..', '.bwb.', 'bwwwb', '.bwb.', '..b..'], ['.....', '..b..', '.bwb.', '..b..', '.....']];
  const KEY = ['.yyyyy.', 'yY...Yy', 'yY...Yy', '.yyYyy.', '...Y...', '...Y...', '...Y...', '...YYy.', '...Y...', '...YYy.', '...y...'];
  const TONIC = ['..sss..', '..www..', '...w...', '..wRw..', '.wRRRw.', 'wRRhRRw', 'wRRRRRw', 'wRRRRRw', '.wRRRw.', '..www..'];
  const VESSEL = ['..yyyyy..', '.ybbbbby.', 'ybBwBBbby', 'ybwBBBBby', 'ybBBBBBby', 'ybBBBBbby', 'ybbBBbbdy', '.ybbbddy.', '..yyyyy..'];
  const TABLET = ['.3333333.', '344444443', '34g4gg443', '344444443', '34gg4g443', '344444443', '34g4g4g43', '344444432', '.2222222.'];
  const EMBER = ['.rrrrr.', 'rroooor', 'rooyyor', 'royywor', 'rooyyor', 'rroooor', '.rrrrr.'];

  function slash(frame) {
    const p = new Pix(30, 44);
    const cx = 4;
    const cy = 22;
    const R = 21;
    const [a0, a1, T] = [[-82, -5, 5], [-62, 58, 7.5], [12, 84, 4]][frame];
    for (let y = 0; y < 44; y++) {
      for (let x = 0; x < 30; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const r = Math.hypot(dx, dy);
        const a = (Math.atan2(dy, dx) * 180) / Math.PI;
        if (a < a0 || a > a1 || r > R) continue;
        const t = (a - a0) / (a1 - a0);
        const th = T * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.08)), 0.75);
        if (r < R - th) continue;
        const k = (R - r) / Math.max(0.5, th);
        if (t < 0.28 && t * 3.6 < U.bayer(x, y)) continue;
        p.set(x, y, k < 0.34 ? 'wh0' : k < 0.7 ? 'au4' : 'au3');
      }
    }
    return p;
  }

  function sword(dir) {
    const p = new Pix(27, 27);
    const a = (dir * Math.PI) / 4;
    const cx = 13;
    const cy = 13;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    for (let k = 3; k <= 12; k++) {
      p.set(cx + ux * k, cy + uy * k, k === 12 ? 'wh0' : 'st5');
      p.set(cx + ux * k - uy * 0.9, cy + uy * k + ux * 0.9, k > 10 ? 'st5' : 'st4');
    }
    for (let j = -2; j <= 2; j++) p.set(cx + ux * 3 - uy * j, cy + uy * 3 + ux * j, 'au2');
    p.set(cx + ux * 1.5, cy + uy * 1.5, 'br2').set(cx + ux * 0.5, cy + uy * 0.5, 'au3');
    return p.outline('ink');
  }

  function orb(r, cols, f) {
    const s = r * 2 + 3;
    const p = new Pix(s, s);
    const c = r + 1;
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const d = Math.hypot(x - c + (f ? 0.3 : -0.2), y - c + (f ? -0.3 : 0.2));
        const j = U.hash2(x, y, f + 3) * 0.6;
        if (d <= r * 0.38) p.set(x, y, cols[3]);
        else if (d <= r * 0.68 + j * 0.4) p.set(x, y, cols[2]);
        else if (d <= r + j - 0.3) p.set(x, y, (x + y + f) % 3 ? cols[1] : cols[0]);
      }
    }
    return p;
  }

  function spark(f, cols) {
    const p = new Pix(13, 13);
    const len = [6, 4, 2][f];
    for (let k = f; k <= len; k++) {
      const col = k < 2 ? cols[0] : cols[1];
      p.set(6 + k, 6, col).set(6 - k, 6, col).set(6, 6 + k, col).set(6, 6 - k, col);
      if (k < len - 1 && k > 0) {
        const d = Math.round(k * 0.7);
        p.set(6 + d, 6 + d, cols[1]).set(6 - d, 6 - d, cols[1]).set(6 + d, 6 - d, cols[1]).set(6 - d, 6 + d, cols[1]);
      }
    }
    return p;
  }

  function poof(f, cols) {
    const p = new Pix(18, 18);
    const r = 3 + f * 1.6;
    const pts = [[9, 9], [9 - 3 - f, 10], [9 + 3 + f, 8], [8, 6 - f], [10, 12 + f]];
    pts.forEach(([x, y], i) => {
      const rr = Math.max(1, r - i * 0.8 - f * 0.7);
      p.ell(x, y, rr, rr, (px, py, nx, ny) => {
        if (f >= 2 && (1 - nx * nx - ny * ny) * (3.4 - f) < U.bayer(px, py)) return null;
        return -nx - ny > 0.5 ? cols[0] : -nx - ny > -0.5 ? cols[1] : cols[2];
      });
    });
    return p;
  }

  function iceBlock(w, h) {
    const p = new Pix(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const cut = (x < 2 && y < 2) || (x > w - 3 && y < 2) || (x < 1 && y > h - 2) || (x > w - 2 && y > h - 2);
        if (cut) continue;
        const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
        const streak = (x + y) % 9 === 3 && x > 2 && x < w - 3 && y > 2 && y < h * 0.7;
        if (edge) p.set(x, y, y === 0 || x === 0 ? 'bl5' : 'bl2');
        else if (streak) p.set(x, y, 'wh0');
        else if ((x + y) & 1) p.set(x, y, y < 3 ? 'bl5' : 'bl4');
      }
    }
    return p;
  }

  // Dithered radial light used by the lightmap; rgb is a raw light colour, not a palette entry.
  const stampCache = {};
  G.lightStamp = function (radius, rgb) {
    const key = radius + ':' + rgb.join(',');
    let c = stampCache[key];
    if (c) return c;
    const s = radius * 2;
    c = stampCache[key] = G.makeCanvas(s, s);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(s, s);
    const d = img.data;
    const levels = 6;
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const dist = Math.hypot(x - radius + 0.5, y - radius + 0.5) / radius;
        if (dist >= 1) continue;
        const v = Math.pow(1 - dist, 1.5);
        const q = Math.min(1, Math.floor(v * levels + U.bayer(x, y)) / levels);
        const i = (y * s + x) * 4;
        d[i] = rgb[0];
        d[i + 1] = rgb[1];
        d[i + 2] = rgb[2];
        d[i + 3] = Math.round(q * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  };

  G.LIGHTS = {
    lamp: [255, 214, 140], fire: [255, 160, 80], frost: [150, 215, 255], gloam: [190, 120, 255], moon: [170, 200, 255],
    white: [255, 250, 235], gold: [255, 232, 160], green: [170, 250, 170], teal: [120, 230, 215], rose: [255, 170, 190], ember: [255, 120, 60],
  };

  G.art.add(function buildFx() {
    const fx = (G.spr.fx = {});
    const ui = (G.spr.ui = {});
    const heart = (L, R) => G.sprite(HEART, { k: 'ink', L, R, h: L === 're2' ? 'ro2' : L }).canvas();
    ui.heart = [heart('st0', 'st0'), heart('re2', 'st0'), heart('re2', 're2')];
    ui.glyph = {};
    for (const k of Object.keys(ICONS)) ui.glyph[k] = G.sprite(ICONS[k], ICON_LEGEND[k]).pad(1).outline('ink').canvas();
    const coinL = { y: 'au2', Y: 'au3', w: 'au4', d: 'au1' };
    const coin = COIN.map((r) => G.sprite(r, coinL).pad(1).outline('ink').canvas());
    fx.coin = [coin[0], coin[1], coin[2], coin[1]];
    fx.heart = G.sprite(HEART_PICK, { r: 're1', R: 're2', h: 'ro2' }).pad(1).outline('ink').canvas();
    fx.mote = MOTE.map((r) => G.sprite(r, { b: 'bl3', w: 'wh0' }).canvas());
    fx.key = G.sprite(KEY, { y: 'au2', Y: 'au3' }).pad(1).outline('ink').canvas();
    fx.tonic = G.sprite(TONIC, { s: 'br3', w: 'bl4', R: 're2', h: 'ro2' }).pad(1).outline('ink').canvas();
    fx.vessel = G.sprite(VESSEL, { y: 'au2', b: 'bl2', B: 'bl3', w: 'wh0', d: 'bl1' }).pad(1).outline('ink').canvas();
    fx.tablet = G.sprite(TABLET, { 2: 'st2', 3: 'st3', 4: 'st4', g: 'wa3' }).pad(1).outline('ink').canvas();
    fx.heartBig = new Pix(9, 8).grid(HEART, { k: 'au2', L: 're2', R: 're2', h: 'ro2' }).scale(1).pad(1).outline('ink').canvas();
    fx.emberIcon = G.sprite(EMBER, { r: 're2', o: 're4', y: 'au4', w: 'wh0' }).canvas();

    const s = [slash(0), slash(1), slash(2)];
    fx.slash = {
      right: s.map((p) => p.canvas()),
      down: s.map((p) => p.rot90().canvas()),
      left: s.map((p) => p.rot90().rot90().canvas()),
      up: s.map((p) => p.rot90().rot90().rot90().canvas()),
    };
    fx.sword = [0, 1, 2, 3, 4, 5, 6, 7].map((d) => sword(d).canvas());
    const FIRE = ['re2', 're3', 're4', 'au4'];
    const FROST = ['bl2', 'bl3', 'bl4', 'wh0'];
    const GLOAM = ['vi1', 'vi2', 'vi4', 'vi5'];
    const GREEN = ['gr1', 'gr2', 'gr4', 'gr5'];
    const GOLD = ['au2', 'au3', 'au4', 'wh0'];
    fx.ember = [orb(4, FIRE, 0).canvas(), orb(4, FIRE, 1).canvas()];
    fx.frost = [orb(3, FROST, 0).canvas(), orb(3, FROST, 1).canvas()];
    fx.gloamOrb = [orb(4, GLOAM, 0).canvas(), orb(4, GLOAM, 1).canvas()];
    fx.gloamBig = [orb(7, GLOAM, 0).canvas(), orb(7, GLOAM, 1).canvas()];
    fx.spore = [orb(3, GREEN, 0).canvas(), orb(3, GREEN, 1).canvas()];
    fx.dawnOrb = [orb(5, GOLD, 0).canvas(), orb(5, GOLD, 1).canvas()];
    fx.thorn = G.sprite(['.t.', 'tTt', '.t.'], { t: 'sa4', T: 'sa5' }).pad(1).outline('ink').canvas();
    fx.spark = [0, 1, 2].map((f) => spark(f, ['wh0', 'au4']).canvas());
    fx.sparkFrost = [0, 1, 2].map((f) => spark(f, ['wh0', 'bl4']).canvas());
    fx.sparkGloam = [0, 1, 2].map((f) => spark(f, ['wh0', 'vi4']).canvas());
    fx.poof = [0, 1, 2, 3].map((f) => poof(f, ['wh0', 'sa5', 'sa4']).canvas());
    fx.poofGloam = [0, 1, 2, 3].map((f) => poof(f, ['vi5', 'vi4', 'vi2']).canvas());
    fx.poofFire = [0, 1, 2, 3].map((f) => poof(f, ['au4', 're4', 're2']).canvas());
    fx.ice = iceBlock(22, 26).canvas();
    fx.iceBig = iceBlock(58, 50).canvas();
  });
})();
