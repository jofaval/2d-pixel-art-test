(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const U = G.U;
  const sfx = (id, o) => G.audio && G.audio.sfx && G.audio.sfx(id, o);

  const TABS = ['Satchel', 'Map', 'Annals', 'Bestiary', 'Options'];
  const T = { SATCHEL: 0, MAP: 1, ANNALS: 2, BEASTS: 3, OPTIONS: 4 };
  const OPTIONS = ['Music', 'Sound', 'Language', 'Flash and shake', 'Fullscreen', 'Save and return to title'];
  const PX = 14;
  const PY = 8;
  const PW = 292;
  const PH = 164;

  function beast(kind) {
    const m = G.spr.mon;
    const b = G.spr.boss;
    switch (kind) {
      case 'gloamling': case 'mistling': case 'cinderling': case 'brute': return m[kind].rest;
      case 'moth': case 'stormmoth': case 'tome': case 'thornling': return m[kind][0];
      case 'bogjaw': return m.bogjaw;
      case 'shade': return G.spr.shade;
      case 'chorister': return G.spr.chorister;
      case 'hollow': return G.spr.hollow.down.idle;
      case 'hollowGuard': return G.spr.hollowGuard.down.idle;
      case 'thornmother': return b.thornmother.closed;
      case 'tollmaw': return b.tollmaw.walk[0];
      case 'tarn': return b.tarn;
      case 'king': return b.king;
      default: return null;
    }
  }

  // ---------------------------------------------------------------- the map of Vael
  const placeOf = (mapId) => Math.max(0, G.vale.PLACES.findIndex((p) => p.maps.indexOf(mapId) >= 0));

  // What there is to find in a map, read straight from its definition.
  const censusCache = {};
  function census(mapId) {
    if (!censusCache[mapId]) {
      const spawns = G.world.parse(G.maps[mapId]).spawns;
      const key = (s) => mapId + '@' + (s.id || s.cx + ',' + s.cy);
      censusCache[mapId] = {
        lamps: spawns.filter((s) => s.t === 'lamp').map((s) => (s.lit ? null : s.id || key(s))),
        annals: spawns.filter((s) => s.lore).map((s) => s.lore),
        chests: spawns.filter((s) => s.t === 'chest').map((s) => 'chest:' + key(s)),
      };
    }
    return censusCache[mapId];
  }

  function tally(place) {
    const st = G.state;
    const out = { lamps: [0, 0], annals: [0, 0], chests: [0, 0] };
    for (const id of place.maps) {
      const c = census(id);
      for (const k of c.lamps) {
        out.lamps[1]++;
        if (k === null || st.lamps[k]) out.lamps[0]++;
      }
      for (const k of c.annals) {
        out.annals[1]++;
        if (st.lore[k]) out.annals[0]++;
      }
      for (const k of c.chests) {
        out.chests[1]++;
        if (st.flags[k]) out.chests[0]++;
      }
    }
    return out;
  }
  G.menuTally = tally;

  function drawMap(ctx, mx, my) {
    const V = G.vale;
    const st = G.state;
    const seen = st.seen || {};
    const night = G.flag('ambush') && !G.flag('dawn');
    ctx.drawImage(V.sheet, mx, my);

    // The dark lies on every country whose great lamp is still cold.
    if (night) {
      Object.keys(V.SHADES).forEach((k, i) => {
        if (G.flag(V.SHADES[k].until)) return;
        ctx.globalAlpha = 0.5 + 0.05 * Math.sin(G.frame * 0.03 + i * 1.7);
        ctx.drawImage(V.shade(k), mx, my);
      });
      ctx.globalAlpha = 1;
    }
    if (G.flag('dawn')) {
      // Morning: every window in the city is lit.
      ctx.fillStyle = G.hex('au4');
      for (const [dx, dy, w, h] of [[-6, -5, 1, 2], [6, -5, 1, 2], [0, -7, 1, 2], [-3, -2, 1, 2], [3, -2, 1, 2], [-1, -2, 3, 3]]) ctx.fillRect(mx + 80 + dx, my + 20 + dy, w, h);
      // And the sun stands behind it.
      ctx.fillStyle = G.hex('au2');
      const reach = 15 + (Math.floor(G.frame / 24) % 2);
      for (let i = 0; i < 7; i++) {
        const a = Math.PI * (1.08 + (i * 0.84) / 6);
        for (let r = reach; r < reach + 3; r++) ctx.fillRect(Math.round(mx + 80 + Math.cos(a) * r * 1.25), Math.round(my + 13 + Math.sin(a) * r * 0.62), 1, 1);
      }
    }

    // The three Wardlamps.
    for (const pl of V.PLACES) {
      if (!pl.lamp) continue;
      const x = mx + pl.lamp[0];
      const y = my + pl.lamp[1];
      if (G.flag(pl.ward)) {
        ctx.globalAlpha = 0.22 + 0.05 * Math.sin(G.frame * 0.1 + x);
        ctx.fillStyle = G.hex('au4');
        ctx.fillRect(x - 5, y - 8, 11, 9);
        ctx.fillRect(x - 3, y - 10, 7, 13);
        ctx.globalAlpha = 1;
        const f = G.spr.flame.s;
        ctx.drawImage(f[(Math.floor(G.frame / 6) + x) % f.length], x - 2, y - 8);
      } else if (night) {
        ctx.fillStyle = G.hex('ink1');
        ctx.fillRect(x - 1, y - 6, 3, 4);
        ctx.fillRect(x, y - 2, 1, 3);
        ctx.fillStyle = G.hex('st1');
        ctx.fillRect(x, y - 5, 1, 2);
      }
    }

    // You are here.
    const here = V.PLACES[placeOf(G.world.id)];
    const bob = Math.round(Math.sin(G.frame * 0.09) * 1.5);
    const flame = G.flag('dawn') ? G.spr.wickDim : G.spr.wick;
    const guide = G.flag('wick') ? flame[Math.floor(G.frame / 8) % flame.length] : G.spr.lantern;
    const gx = mx + here.at[0] - 4;
    const gy = my + here.at[1] - 20 + bob;
    const dark = G.silhouette(guide, 'ink');
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) ctx.drawImage(dark, gx + ox, gy + oy);
    ctx.drawImage(guide, gx, gy);

    // The place under the cursor.
    const pl = V.PLACES[menu.sel];
    const pulse = Math.floor(G.frame / 20) % 2;
    const bx = mx + pl.at[0];
    const by = my + pl.at[1] - 3;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const cx = bx + sx * (10 + pulse);
      const cy = by + sy * (8 + pulse);
      for (const [col, o] of [['ink', 1], ['au4', 0]]) {
        ctx.fillStyle = G.hex(col);
        ctx.fillRect(Math.min(cx, cx - sx * 3) + o, cy + o, 4, 1);
        ctx.fillRect(cx + o, Math.min(cy, cy - sy * 3) + o, 1, 4);
      }
    }

    // Its entry.
    const rx = mx + V.W + 8;
    const rw = PX + PW - 10 - rx;
    const walked = pl.maps.some((m) => seen[m]) || pl === here;
    let y = my + 1;
    for (const l of G.font.wrap(G.maps[pl.maps[0]].name, rw)) {
      G.text(ctx, l, rx, y, { color: 'au3' });
      y += 10;
    }
    y += 3;
    const body = walked ? pl.text : 'You have not walked that road tonight.';
    for (const l of G.font.wrap(body, rw).slice(0, 7)) {
      G.text(ctx, l, rx, y, { color: walked ? 'sa5' : 'st2' });
      y += 10;
    }
    if (!walked) return;
    const t = tally(pl);
    const rows = [];
    if (pl.ward) rows.push(['Wardlamp', G.flag(pl.ward) ? 'lit' : 'dark', G.flag(pl.ward)]);
    if (t.lamps[1]) rows.push(['Waylamps', t.lamps[0] + ' of ' + t.lamps[1], t.lamps[0] === t.lamps[1]]);
    if (t.annals[1]) rows.push(['Annals', t.annals[0] + ' of ' + t.annals[1], t.annals[0] === t.annals[1]]);
    if (t.chests[1]) rows.push(['Chests', t.chests[0] + ' of ' + t.chests[1], t.chests[0] === t.chests[1]]);
    let ry = PY + PH - 9 - rows.length * 10;
    ctx.fillStyle = G.hex('ink2');
    ctx.fillRect(rx, ry - 4, rw, 1);
    for (const [k, v, done] of rows) {
      G.text(ctx, k, rx, ry, { color: 'st3' });
      G.text(ctx, v, rx + rw, ry, { align: 'right', color: done ? 'au3' : 'sa5' });
      ry += 10;
    }
  }

  const menu = (G.menu = {
    tab: 0,
    sel: 0,

    open(tab) {
      G.game.mode = 'pause';
      menu.unsaved = false;
      menu.tab = tab || 0;
      menu.sel = menu.home();
      sfx('pause');
      if (G.audio && G.audio.setMuffle) G.audio.setMuffle(true);
      G.input.clear();
    },
    close() {
      G.game.mode = 'play';
      sfx('ui_back');
      if (G.audio && G.audio.setMuffle) G.audio.setMuffle(!!G.world.theme.indoor);
      G.input.clear();
    },
    count() {
      return [4, G.vale.PLACES.length, G.story.LORE_ORDER.length, Object.keys(G.BESTIARY).length, OPTIONS.length][menu.tab];
    },
    // Where the cursor rests when a tab is opened: the readied glyph, or the place you are standing.
    home() {
      if (menu.tab === T.SATCHEL) return Math.max(0, G.GLYPH_ORDER.indexOf(G.state.glyph));
      if (menu.tab === T.MAP) return placeOf(G.world.id);
      return 0;
    },
    setTab(d) {
      menu.tab = (menu.tab + d + TABS.length) % TABS.length;
      menu.sel = menu.home();
      sfx('ui_move');
    },

    update() {
      const inp = G.input;
      if (inp.pressed('pause') || inp.pressed('magic') || inp.pressed('journal')) return menu.close();
      if (inp.pressed('prev')) menu.setTab(-1);
      if (inp.pressed('next')) menu.setTab(1);
      const n = menu.count();
      if (inp.repeat('up')) {
        menu.sel = (menu.sel + n - 1) % n;
        sfx('ui_move');
      }
      if (inp.repeat('down')) {
        menu.sel = (menu.sel + 1) % n;
        sfx('ui_move');
      }
      const slider = menu.tab === T.OPTIONS && menu.sel < 2;
      const dx = (inp.repeat('right') ? 1 : 0) - (inp.repeat('left') ? 1 : 0);
      if (dx && slider && G.audio && G.audio.setVolume) {
        const kind = menu.sel === 0 ? 'music' : 'sfx';
        G.audio.setVolume(kind, U.clamp(Math.round((G.audio.getVolume(kind) + dx * 0.1) * 10) / 10, 0, 1));
        sfx('ui_move');
      } else if (dx && menu.tab === T.OPTIONS && menu.sel === 2) {
        G.i18n.toggle();
        sfx('ui_move');
      } else if (dx) menu.setTab(dx);
      if (inp.pressed('act')) {
        if (menu.tab === T.SATCHEL) {
          const g = G.GLYPH_ORDER[menu.sel];
          if (G.hasGlyph(g)) {
            G.state.glyph = g;
            sfx('glyph_switch');
          } else sfx('ui_error');
        } else if (menu.tab === T.OPTIONS) {
          if (menu.sel === 2) {
            G.i18n.toggle();
            sfx('ui_ok');
          } else if (menu.sel === 3) {
            G.opts.calm = !G.opts.calm;
            G.saveOpts();
            sfx('ui_ok');
          } else if (menu.sel === 4) G.main.toggleFullscreen();
          else if (menu.sel === 5) {
            if (!G.game.save(true) && !menu.unsaved) {
              // say so once; a second press leaves anyway
              menu.unsaved = true;
              sfx('ui_error');
              return;
            }
            sfx('ui_ok');
            if (G.audio && G.audio.setMuffle) G.audio.setMuffle(false);
            G.game.mode = 'play';
            G.setScene('title');
          }
        }
      }
    },

    draw(ctx) {
      const st = G.state;
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = G.hex('ink0');
      ctx.fillRect(0, 0, G.W, G.H);
      ctx.globalAlpha = 1;
      G.ui.panel(ctx, PX, PY, PW, PH);
      let tx = PX + 12;
      TABS.forEach((t, i) => {
        const on = i === menu.tab;
        const w = G.text(ctx, t, tx, PY + 6, { color: on ? 'au3' : 'st2' });
        if (on) {
          ctx.fillStyle = G.hex('au2');
          ctx.fillRect(tx, PY + 15, w, 1);
        }
        tx += w + 14;
      });
      const flip = { keys: 'Q \u25c0 \u25b6 E', pad: 'LB \u25c0 \u25b6 RB', touch: '\u25c0 \u25b6' }[G.input.device] || '';
      G.text(ctx, flip, PX + PW - 10, PY + 6, { align: 'right', color: 'st1' });
      ctx.fillStyle = G.hex('ink2');
      ctx.fillRect(PX + 6, PY + 19, PW - 12, 1);
      const x0 = PX + 10;
      const y0 = PY + 26;

      if (menu.tab === T.SATCHEL) {
        ctx.fillStyle = G.hex('ink0');
        ctx.fillRect(x0, y0, 40, 36);
        ctx.fillStyle = G.hex('dusk');
        ctx.fillRect(x0 + 1, y0 + 1, 38, 34);
        ctx.drawImage(G.spr.hero.portrait, x0 + 2, y0 + 3);
        G.text(ctx, 'Wren', x0 + 46, y0, { color: 'white' });
        G.text(ctx, G.flag('wick') ? 'the last lamplighter' : 'apprentice', x0 + 46, y0 + 10, { color: 'st3' });
        for (let i = 0; i < st.hearts; i++) ctx.drawImage(G.spr.ui.heart[U.clamp(st.hp - i * 2, 0, 2)], x0 + 46 + i * 10, y0 + 23);
        let y = y0 + 44;
        // `crop` picks the drawn part out of a sprite whose canvas is mostly empty space.
        const row = (icon, text, crop) => {
          const [sx, sy, sw, sh] = crop || [0, 0, icon ? icon.width : 0, icon ? icon.height : 0];
          if (icon) ctx.drawImage(icon, sx, sy, sw, sh, x0 + 9 - (sw >> 1), y - 1 + ((9 - sh) >> 1), sw, sh);
          G.text(ctx, text, x0 + 18, y, { color: 'sa5' });
          y += 12;
        };
        row(G.spr.fx.coin[0], st.glints + ' glints');
        row(G.spr.fx.sword[7], st.sword > 1 ? 'Tempered snuffer' : 'Old snuffer', [12, 3, 12, 11]);
        if (G.flag('taper')) row(G.spr.lantern, G.flag('wick') ? 'Maren\'s lantern (Wick)' : 'Lamplighter\'s taper');
        if (st.tonics) row(G.spr.fx.tonic, 'Sunpetal tonic \u00d7' + st.tonics);
        row(null, 'Walked ' + U.fmtTime(st.time));
        // glyphs
        const gx = x0 + 138;
        G.text(ctx, 'Glyphs', gx, y0, { color: 'au3' });
        G.GLYPH_ORDER.forEach((g, i) => {
          const have = G.hasGlyph(g);
          const yy = y0 + 13 + i * 15;
          const on = i === menu.sel;
          if (on) G.ui.panel(ctx, gx - 3, yy - 2, 138, 17, { plain: true, fill: 'ink2' });
          if (have) ctx.drawImage(G.spr.ui.glyph[g], gx, yy - 1);
          else G.text(ctx, '?', gx + 5, yy + 3, { color: 'st1' });
          G.text(ctx, have ? G.GLYPHS[g].name : '\u2014 \u2014 \u2014', gx + 20, yy + 3, { color: have ? (on ? 'white' : 'sa5') : 'st1' });
          if (have && st.glyph === g) G.text(ctx, 'ready', gx + 130, yy + 3, { align: 'right', color: 'au3' });
          else if (have) G.text(ctx, G.GLYPHS[g].cost + ' lumen', gx + 130, yy + 3, { align: 'right', color: 'bl3' });
        });
        const g = G.GLYPH_ORDER[menu.sel];
        const desc = G.hasGlyph(g) ? G.GLYPHS[g].desc : 'A word you have not been taught.';
        G.font.wrap(desc, 136).slice(0, 3).forEach((l, i) => G.text(ctx, l, gx - 2, y0 + 75 + i * 10, { color: 'st4' }));
        ctx.fillStyle = G.hex('ink2');
        ctx.fillRect(PX + 6, PY + PH - 34, PW - 12, 1);
        G.text(ctx, 'Tonight', x0, PY + PH - 29, { color: 'au3' });
        G.font.wrap(G.story.objective(), PW - 24).slice(0, 2).forEach((l, i) => G.text(ctx, l, x0, PY + PH - 19 + i * 10, { color: 'sa5' }));
      } else if (menu.tab === T.MAP) {
        drawMap(ctx, x0 - 2, y0 - 2);
      } else if (menu.tab === T.ANNALS || menu.tab === T.BEASTS) {
        const annals = menu.tab === T.ANNALS;
        const keys = annals ? G.story.LORE_ORDER : Object.keys(G.BESTIARY);
        const known = (k) => (annals ? !!st.lore[k] : !!st.bestiary[k]);
        const name = (k) => (annals ? G.story.LORE[k][0] : G.BESTIARY[k][0]);
        const rows = 12;
        const top = U.clamp(menu.sel - 5, 0, Math.max(0, keys.length - rows));
        for (let i = top; i < Math.min(keys.length, top + rows); i++) {
          const yy = y0 + (i - top) * 10;
          const on = i === menu.sel;
          if (on) G.text(ctx, '\u25b6', x0 - 2, yy, { color: 'au3' });
          let label = known(keys[i]) ? name(keys[i]) : '\u2014 \u2014 \u2014';
          if (G.font.measure(label) > 104) {
            while (G.font.measure(label + '\u2026') > 104) label = label.slice(0, -1);
            label = label.trimEnd() + '\u2026';
          }
          G.text(ctx, label, x0 + 6, yy, { color: known(keys[i]) ? (on ? 'white' : 'sa5') : 'st1' });
        }
        const found = keys.filter(known).length;
        G.text(ctx, found + ' of ' + keys.length, x0 + 6, PY + PH - 14, { color: 'st2' });
        ctx.fillStyle = G.hex('ink2');
        ctx.fillRect(x0 + 116, y0 - 2, 1, PH - 36);
        const k = keys[menu.sel];
        const rx = x0 + 124;
        if (!known(k)) {
          G.font.wrap(annals ? 'Not yet found. The Aurel left their annals on glowing steles, and in places they did not expect to be read.' : 'Not yet met.', 150).forEach((l, i) => G.text(ctx, l, rx, y0 + i * 10, { color: 'st2' }));
        } else if (annals) {
          const head = G.font.wrap(G.story.LORE[k][0], 150);
          head.forEach((l, i) => G.text(ctx, l, rx, y0 + i * 10, { color: 'au3' }));
          G.font.wrap(G.story.LORE[k][1], 150).slice(0, 12 - head.length).forEach((l, i) => G.text(ctx, l, rx, y0 + 4 + (head.length + i) * 10, { color: 'sa5' }));
        } else {
          const spr = beast(k);
          ctx.fillStyle = G.hex('ink0');
          ctx.fillRect(rx, y0, 150, 62);
          ctx.fillStyle = G.hex('dusk');
          ctx.fillRect(rx + 1, y0 + 1, 148, 60);
          if (spr) {
            const sw = Math.min(148, spr.width);
            const sh = Math.min(60, spr.height);
            ctx.drawImage(spr, (spr.width - sw) >> 1, 0, sw, sh, rx + 75 - (sw >> 1), y0 + 58 - sh, sw, sh);
          }
          G.text(ctx, G.BESTIARY[k][0], rx, y0 + 68, { color: 'au3' });
          G.font.wrap(G.BESTIARY[k][1], 150).slice(0, 4).forEach((l, i) => G.text(ctx, l, rx, y0 + 80 + i * 10, { color: 'sa5' }));
          G.text(ctx, 'Laid to rest: ' + st.bestiary[k], rx, PY + PH - 14, { color: 'st2' });
        }
      } else {
        OPTIONS.forEach((o, i) => {
          const yy = y0 + 4 + i * 16;
          const on = i === menu.sel;
          if (on) G.text(ctx, '\u25b6', x0, yy, { color: 'au3' });
          G.text(ctx, o, x0 + 10, yy, { color: on ? 'white' : 'sa5' });
          if (i < 2) {
            const v = G.audio && G.audio.getVolume ? G.audio.getVolume(i === 0 ? 'music' : 'sfx') : 0;
            for (let k = 0; k < 10; k++) {
              ctx.fillStyle = G.hex(k < Math.round(v * 10) ? (on ? 'au3' : 'au1') : 'ink2');
              ctx.fillRect(x0 + 62 + k * 6, yy + 1, 4, 6);
            }
          } else if (i === 2) G.text(ctx, G.i18n.name, x0 + 121, yy, { align: 'right', color: on ? 'au3' : 'au1' });
          else if (i === 3) G.text(ctx, G.opts.calm ? 'gentle' : 'full', x0 + 121, yy, { align: 'right', color: on ? 'au3' : 'au1' });
        });
        const cx = x0 + 136;
        G.text(ctx, 'Controls', cx, y0, { color: 'au3' });
        const dev = G.input.device;
        const C = dev === 'pad'
          ? [['Stick / D-pad', 'walk'], ['A', 'blade, talk'], ['X', 'cast glyph'], ['B', 'roll'], ['Y / bumpers', 'change glyph'], ['Start', 'this menu']]
          : dev === 'touch'
            ? [['Pad', 'walk'], ['A', 'blade, talk'], ['X', 'cast glyph'], ['B', 'roll'], ['Y', 'change glyph'], ['Menu', 'this menu'], ['Tap', 'advance text']]
            : [['Arrows / WASD', 'walk'], ['Z / J / Space', 'blade, talk'], ['X / K', 'cast glyph'], ['C / L / Shift', 'roll'], ['Q E / 1-4', 'change glyph'], ['Esc / I', 'menu, journal'], ['M   F', 'mute, fullscreen']];
        C.forEach(([k, d], i) => {
          G.text(ctx, k, cx, y0 + 13 + i * 11, { color: 'sa5' });
          G.text(ctx, d, cx + 68, y0 + 13 + i * 11, { color: 'st3' });
        });
        if (menu.unsaved) {
          G.text(ctx, 'This browser is refusing to keep a save, so leaving', x0, PY + PH - 26, { color: 're4' });
          G.text(ctx, 'now will lose the night. Choose again to leave anyway.', x0, PY + PH - 16, { color: 're4' });
        } else {
          G.text(ctx, 'The game saves when you rest at a lit waylamp', x0, PY + PH - 26, { color: 'st2' });
          G.text(ctx, 'and whenever you walk from one place to another.', x0, PY + PH - 16, { color: 'st2' });
        }
      }
    },
  });
})();
