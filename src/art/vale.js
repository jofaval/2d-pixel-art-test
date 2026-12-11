(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const U = G.U;
  const Pix = G.Pix;

  // Maren's map of the valley, as it hangs folded in every lamplighter's satchel.
  // Drawn once into a canvas; the journal lays markers and the night's shadow over it.
  const MW = 160;
  const MH = 124;

  // Where each place sits on the sheet, and which maps belong to it.
  const PLACES = [
    { id: 'hearthmere', at: [80, 88], maps: ['hearthmere', 'lamphouse', 'inn', 'archive'], text: 'Three lamps, one inn and a great many opinions, built from stones the Aurel left lying about.' },
    { id: 'woods', at: [121, 88], maps: ['woods'], shade: 'east', text: 'The east road is older than the trees. The Aurel planted them in rows; they have had a thousand years to wander.' },
    { id: 'athenaeum', at: [137, 60], maps: ['athenaeum'], shade: 'east', ward: 'ward1', lamp: [147, 61], text: 'Here the Aurel kept every name. The roots have been reading them ever since.' },
    { id: 'shore', at: [50, 93], maps: ['shore'], shade: 'west', text: 'Where the dead were sung across. Not to anywhere. Only across. On still nights the water hums it back.' },
    { id: 'cloister', at: [33, 70], maps: ['cloister'], shade: 'west', ward: 'ward2', lamp: [25, 68], text: 'House of the cantors, drowned to its rafters. The choir has not noticed.' },
    { id: 'heights', at: [80, 47], maps: ['heights'], shade: 'north', ward: 'ward3', lamp: [91, 41], text: 'The pilgrim stair to the city. The wind takes its toll at every step.' },
    { id: 'solenne', at: [80, 19], maps: ['solenne'], shade: 'crown', text: 'Every lamp was lit at once, on the last dusk. By morning there was no one left to put them out.' },
  ];

  // The Gloam's hold on the valley, lifted lamp by lamp.
  const SHADES = {
    east: { until: 'ward1', blobs: [[128, 90, 31, 27], [138, 60, 20, 15]] },
    west: { until: 'ward2', blobs: [[35, 76, 34, 27]] },
    north: { until: 'ward3', blobs: [[80, 40, 60, 15], [34, 34, 22, 16], [126, 34, 22, 16]] },
    crown: { until: 'dawn', blobs: [[80, 17, 21, 12]] },
  };

  const ROADS = {
    east: [[87, 88], [100, 87], [110, 84], [122, 87], [131, 79], [136, 67]],
    west: [[73, 89], [65, 91], [56, 93], [48, 91]],
    causeway: [[46, 89], [41, 81], [36, 74]],
    north: [[80, 81], [80, 71], [77, 62], [82, 54], [79, 47]],
    stair: [[79, 46], [84, 41], [77, 36], [83, 31], [78, 26], [80, 22]],
  };
  const RIVER = [[57, 44], [53, 52], [50, 58]];
  const RIVER2 = [[57, 80], [61, 88], [60, 98], [57, 108], [59, 121]];

  // Engraver's capitals: small enough to letter a sheet this size.
  const CAPS = {
    A: ['010', '101', '111', '101', '101'], C: ['011', '100', '100', '100', '011'], D: ['110', '101', '101', '101', '110'],
    E: ['111', '100', '110', '100', '111'], G: ['011', '100', '101', '101', '011'], H: ['101', '101', '111', '101', '101'],
    I: ['1', '1', '1', '1', '1'], L: ['100', '100', '100', '100', '111'], M: ['10001', '11011', '10101', '10001', '10001'],
    N: ['1001', '1101', '1011', '1001', '1001'], O: ['010', '101', '101', '101', '010'], R: ['110', '101', '110', '101', '101'],
    S: ['011', '100', '010', '001', '110'], T: ['111', '010', '010', '010', '010'], W: ['10001', '10001', '10101', '11011', '10001'],
  };
  function caps(p, str, x, y, col) {
    for (const ch of str) {
      const g = CAPS[ch];
      if (!g) continue;
      for (let j = 0; j < 5; j++) for (let i = 0; i < g[j].length; i++) if (g[j][i] === '1') p.set(x + i, y + j, col);
      x += g[0].length + 1;
    }
  }

  function along(pts, fn) {
    let n = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let s = 0; s < steps; s++) fn(Math.round(x0 + ((x1 - x0) * s) / steps), Math.round(y0 + ((y1 - y0) * s) / steps), n++);
    }
    const last = pts[pts.length - 1];
    fn(last[0], last[1], n);
  }

  function nearLine(pts, x, y, r) {
    let hit = false;
    along(pts, (px, py) => {
      if (Math.abs(px - x) <= r && Math.abs(py - y) <= r) hit = true;
    });
    return hit;
  }

  function parchment(p) {
    for (let y = 0; y < MH; y++) {
      for (let x = 0; x < MW; x++) {
        const edge = Math.min(x, y, MW - 1 - x, MH - 1 - y);
        const n = U.fbm(x / 26, y / 26, 41, 3);
        const b = U.bayer(x, y);
        let c = 'sa5';
        if (n > 0.5 + b * 0.22) c = 'sa4';
        if (edge < 7 && (7 - edge) / 7 > b * 0.9 + 0.12) c = 'sa4';
        if (edge < 3 && (3 - edge) / 3 > b * 0.8 - 0.1) c = 'sa3';
        p.set(x, y, c);
      }
    }
    // Two old folds.
    for (let y = 3; y < MH - 3; y++) if (U.hash2(7, y, 3) > 0.3) p.set(53, y, 'sa4');
    for (let y = 3; y < MH - 3; y++) if (U.hash2(9, y, 5) > 0.3) p.set(107, y, 'sa4');
    for (let x = 3; x < MW - 3; x++) if (U.hash2(x, 11, 7) > 0.3) p.set(x, 62, 'sa4');
    p.frame(2, 2, MW - 4, MH - 4, 'br3');
    p.frame(4, 4, MW - 8, MH - 8, 'sa3');
    for (const [cx, cy] of [[3, 3], [MW - 4, 3], [3, MH - 4], [MW - 4, MH - 4]]) p.rect(cx - 1, cy - 1, 3, 3, 'br2').set(cx, cy, 'au3');
  }

  function peak(p, cx, base, h, snow) {
    const half = Math.round(h * 0.72);
    for (let i = 0; i <= h; i++) {
      const w = Math.round((half * i) / h);
      const y = base - h + i;
      for (let x = cx - w; x <= cx + w; x++) {
        const right = x > cx + Math.round((U.hash2(cx, i, 2) - 0.5) * 2);
        let c = right ? (U.bayer(x, y) > 0.45 ? 'sa3' : 'sa2') : 'sa4';
        if (snow && i < h * 0.34) c = right ? 'st4' : 'wh0';
        p.set(x, y, c);
      }
      p.set(cx - w, y, 'br2').set(cx + w, y, 'br1');
    }
    p.set(cx, base - h - 1, 'br2');
  }

  // The city's crag: a flat-topped grey mass that stands apart from the sandstone range.
  function crag(p, cx, top, base) {
    for (let y = top; y <= base; y++) {
      const t = (y - top) / (base - top);
      const w = Math.round(9 + t * 15 + (U.hash2(3, y, 8) - 0.5) * 2);
      for (let x = cx - w; x <= cx + w; x++) {
        const right = x > cx + 2 + Math.round((U.hash2(y, 5, 6) - 0.5) * 3);
        let c = right ? (U.bayer(x, y) > 0.5 ? 'st2' : 'st1') : U.bayer(x, y) > 0.7 ? 'st3' : 'st4';
        if (y === top) c = 'st5';
        p.set(x, y, c);
      }
      p.set(cx - w, y, 'br2').set(cx + w, y, 'br1');
    }
    // Clefts and ledges.
    const r = U.rng(31);
    for (let i = 0; i < 9; i++) {
      const x = cx + r.int(-14, 16);
      const y = r.int(top + 4, base - 6);
      const len = r.int(2, 5);
      for (let k = 0; k < len; k++) if (p.get(x, y + k) && Math.abs(x - cx) < 8 + ((y + k - top) / (base - top)) * 14) p.set(x + (k > 2 ? 1 : 0), y + k, x > cx + 2 ? 'ink2' : 'st2');
    }
  }

  function lake(p) {
    const cx = 36;
    const cy = 73;
    for (let y = 48; y < 98; y++) {
      for (let x = 6; x < 66; x++) {
        const d = Math.hypot((x - cx) / 23, (y - cy) / 16) + (U.fbm(x / 8, y / 8, 17, 2) - 0.5) * 0.42;
        if (d < 1) p.set(x, y, d > 0.9 ? 'wa2' : d > 0.78 ? 'wa3' : d < 0.5 && (0.5 - d) * 2.2 > U.bayer(x, y) ? 'wa5' : 'wa4');
      }
    }
    const r = U.rng(77);
    for (let i = 0; i < 26; i++) {
      const x = r.int(16, 54);
      const y = r.int(60, 86);
      const w = r.int(2, 4);
      let ok = true;
      for (let k = -1; k <= w; k++) if (p.get(x + k, y) !== G.u32('wa4') && p.get(x + k, y) !== G.u32('wa5')) ok = false;
      if (ok) for (let k = 0; k < w; k++) p.set(x + k, y, 'wa3');
    }
  }

  function river(p, pts) {
    along(pts, (x, y, n) => {
      p.set(x, y, 'wa3').set(x + 1, y, 'wa4');
      if (n % 5 === 2) p.set(x + 1, y, 'wa5');
    });
  }

  function road(p, pts, col) {
    along(pts, (x, y, n) => {
      if (n % 2 === 0) p.set(x, y, col);
    });
  }

  function tree(p, x, y, dark) {
    const a = dark ? 'gr2' : 'gr3';
    const b = dark ? 'gr1' : 'gr2';
    p.rect(x - 1, y - 4, 3, 3, a).set(x - 2, y - 3, a).set(x + 2, y - 3, b);
    p.set(x + 1, y - 2, b).set(x, y - 2, b).set(x + 1, y - 3, b);
    p.set(x - 1, y - 4, dark ? 'gr3' : 'gr4');
    p.set(x, y - 1, 'br2').set(x, y, 'br1');
  }

  function forest(p) {
    const r = U.rng(9);
    const spots = [];
    for (let i = 0; i < 400 && spots.length < 74; i++) {
      const x = r.int(104, 153);
      const y = r.int(64, 112);
      const d = Math.hypot((x - 129) / 24, (y - 89) / 22) + (U.fbm(x / 9, y / 9, 5, 2) - 0.5) * 0.5;
      if (d > 1) continue;
      if (nearLine(ROADS.east, x, y - 2, 3)) continue;
      if (Math.hypot(x - 137, y - 60) < 9) continue;
      if (spots.some((s) => Math.abs(s[0] - x) < 4 && Math.abs(s[1] - y) < 3)) continue;
      spots.push([x, y, d < 0.55 || y < 76]);
    }
    spots.sort((a, b) => a[1] - b[1]);
    for (const [x, y, dark] of spots) tree(p, x, y, dark);
  }

  function house(p, x, y, roof, tall) {
    const h = tall ? 4 : 3;
    p.rect(x - 2, y - h, 5, h, 'br1');
    p.rect(x - 1, y - h + 1, 3, h - 1, 'wh0');
    p.set(x, y - 1, 'br2');
    for (let i = 0; i < 3; i++) p.rect(x - 2 + i, y - h - 1 - i, 5 - i * 2, 1, i === 0 ? roof[1] : roof[0]);
    p.set(x - 3, y - h, roof[1]).set(x + 3, y - h, roof[1]);
  }

  function village(p) {
    const red = ['re2', 're1'];
    const plum = ['vi2', 'vi1'];
    const slate = ['st2', 'st1'];
    p.rect(77, 86, 7, 4, 'sa4');
    house(p, 72, 85, red);
    house(p, 79, 82, plum);
    house(p, 74, 93, slate);
    house(p, 86, 93, red);
    // The lamphouse, with its lit window.
    house(p, 87, 86, plum, true);
    p.set(87, 84, 'au3');
    p.set(80, 88, 'br1').set(80, 87, 'br1').set(80, 86, 'au3');
    // Fields.
    for (let i = 0; i < 4; i++) for (let x = 0; x < 9; x++) if ((x + i) % 3) p.set(68 + x + i, 107 + i * 2, 'au2');
    for (let i = 0; i < 3; i++) for (let x = 0; x < 7; x++) if ((x + i) % 3) p.set(86 + x - i, 108 + i * 2, 'gr4');
  }

  function citadel(p, x, y) {
    p.rect(x - 7, y - 3, 15, 4, 'st1');
    p.rect(x - 2, y - 9, 5, 7, 'st1');
    p.rect(x - 7, y - 6, 3, 4, 'st1').rect(x + 5, y - 6, 3, 4, 'st1');
    p.set(x - 6, y - 7, 'st1').set(x + 6, y - 7, 'st1');
    p.rect(x - 1, y - 11, 3, 2, 'st1').set(x, y - 12, 'st1').set(x, y - 13, 'br1');
    p.rect(x - 6, y - 5, 1, 2, 'ink1').rect(x + 6, y - 5, 1, 2, 'ink1').rect(x, y - 7, 1, 2, 'ink1');
    p.rect(x - 3, y - 2, 1, 2, 'ink1').rect(x + 3, y - 2, 1, 2, 'ink1');
    p.rect(x - 1, y - 2, 3, 3, 'ink1').set(x, y - 3, 'ink1');
    p.rect(x - 8, y + 1, 17, 1, 'br2');
  }

  function athenaeum(p, x, y) {
    p.rect(x - 5, y - 1, 11, 2, 'st2');
    for (const dx of [-4, -2, 2, 4]) p.rect(x + dx, y - 5, 1, 4, 'st3');
    p.rect(x - 5, y - 6, 11, 1, 'st2');
    p.rect(x - 3, y - 8, 7, 2, 'st3').rect(x - 1, y - 9, 3, 1, 'st3');
    p.set(x - 3, y - 8, 'st2').set(x + 3, y - 8, 'st2');
    p.rect(x, y - 4, 1, 3, 'ink1');
    // Roots.
    p.set(x - 5, y - 4, 'gr2').set(x - 6, y - 3, 'gr2').set(x - 5, y - 2, 'gr2').set(x + 5, y - 7, 'gr2').set(x + 6, y - 6, 'gr2').set(x + 5, y - 3, 'gr3');
    p.set(x - 2, y - 9, 'gr3').set(x + 4, y - 1, 'gr2');
  }

  function cloister(p, x, y) {
    for (let j = -3; j <= 4; j++) for (let i = -8; i <= 8; i++) if (Math.hypot(i / 8.4, j / 3.6) < 1) p.set(x + i, y + j, Math.hypot(i / 8.4, j / 3.6) > 0.78 ? 'sa3' : 'sa4');
    p.rect(x - 4, y - 3, 7, 4, 'st3');
    p.rect(x - 3, y - 2, 1, 3, 'ink1').rect(x - 1, y - 2, 1, 3, 'ink1').rect(x + 1, y - 2, 1, 3, 'ink1');
    p.rect(x + 3, y - 8, 3, 9, 'st2').set(x + 4, y - 9, 'st2').set(x + 4, y - 10, 'br1');
    p.set(x + 4, y - 6, 'ink1').set(x + 4, y - 5, 'au2');
    p.rect(x - 4, y - 4, 7, 1, 'st2');
  }

  function boat(p, x, y) {
    p.rect(x - 2, y, 5, 1, 'br2').rect(x - 1, y + 1, 3, 1, 'br1').set(x, y - 1, 'br1').set(x, y - 2, 'br1').set(x + 1, y - 2, 'wh0');
  }

  function aqueduct(p, x, y) {
    for (let i = 0; i < 4; i++) {
      const bx = x + i * 5;
      const broken = i === 2;
      p.rect(bx, y - (broken ? 3 : 6), 1, broken ? 3 : 6, 'st2');
      if (!broken && i < 3 && i !== 1) p.rect(bx, y - 7, 6, 1, 'st3').set(bx + 1, y - 6, 'st2').set(bx + 4, y - 6, 'st2');
    }
    p.rect(x + 15, y - 6, 1, 6, 'st2');
  }

  function compass(p, x, y) {
    for (let i = 1; i <= 6; i++) {
      p.set(x, y - i, i > 3 ? 're2' : 'br2').set(x, y + i, 'br2').set(x - i, y, 'br2').set(x + i, y, 'br2');
    }
    for (let i = 1; i <= 2; i++) p.set(x - i, y - i, 'br3').set(x + i, y - i, 'br3').set(x - i, y + i, 'br3').set(x + i, y + i, 'br3');
    p.set(x - 1, y - 2, 're2').set(x + 1, y - 2, 're2');
    p.set(x, y, 'au3');
  }

  function build() {
    const p = new Pix(MW, MH);
    parchment(p);

    // Windscar: two ranks of peaks, parted where the stair climbs to the city.
    const back = [[22, 30, 14], [40, 27, 17], [58, 29, 15], [102, 29, 15], [120, 27, 17], [138, 30, 13]];
    const front = [[13, 40, 9], [30, 43, 13], [48, 44, 12], [64, 42, 14], [96, 42, 14], [112, 44, 12], [129, 43, 12], [146, 40, 9]];
    for (const [x, base, h] of back) peak(p, x, base, h, true);
    for (const [x, base, h] of front) peak(p, x, base, h, h > 12);
    crag(p, 80, 21, 46);
    citadel(p, 80, 20);

    river(p, RIVER);
    lake(p);
    river(p, RIVER2);
    cloister(p, 33, 70);
    aqueduct(p, 93, 68);
    forest(p);
    athenaeum(p, 137, 61);
    village(p);

    road(p, ROADS.east, 'br2');
    road(p, ROADS.west, 'br2');
    road(p, ROADS.north, 'br2');
    road(p, ROADS.stair, 'sa5');
    road(p, ROADS.causeway, 'wh0');
    // The ford.
    p.rect(59, 90, 5, 1, 'br3').rect(59, 92, 5, 1, 'br3');
    boat(p, 22, 80);
    compass(p, 17, 109);

    caps(p, 'SOLENNE', 95, 9, 'br2');
    caps(p, 'WINDSCAR', 9, 49, 'br2');
    caps(p, 'GLIMMERMERE', 9, 96, 'br2');
    caps(p, 'HEARTHMERE', 64, 99, 'br2');
    caps(p, 'MOSSGATE', 113, 114, 'br2');

    const c = p.canvas();
    const ctx = G.ctxOf(c);
    G.text(ctx, 'VAEL', 9, 7, { color: 're1' });
    ctx.fillStyle = G.hex('re1');
    ctx.fillRect(9, 16, 21, 1);
    return c;
  }

  // Night lies on the sheet as a wash with a ragged edge; drawn translucent, so the country beneath can still be read.
  function shade(blobs, level) {
    const p = new Pix(MW, MH);
    for (let y = 5; y < MH - 5; y++) {
      for (let x = 5; x < MW - 5; x++) {
        let v = 0;
        for (const [cx, cy, rx, ry] of blobs) {
          const d = Math.hypot((x - cx) / rx, (y - cy) / ry) + (U.fbm(x / 10, y / 10, 23, 2) - 0.5) * 0.4;
          v = Math.max(v, 1 - d);
        }
        if (v <= 0) continue;
        if (Math.min(1, v * 4 + level) > U.bayer(x, y)) p.set(x, y, 'vi0');
      }
    }
    return p.canvas();
  }

  G.vale = { W: MW, H: MH, PLACES, SHADES };

  G.art.add(function buildVale() {
    let sheet = null;
    const shades = {};
    Object.defineProperty(G.vale, 'sheet', { get: () => sheet || (sheet = build()) });
    G.vale.shade = (name) => shades[name] || (shades[name] = shade(SHADES[name].blobs, 0.06));
  });
})();
