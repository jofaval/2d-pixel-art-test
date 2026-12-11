(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const U = G.U;
  const sfx = (id, o) => G.audio && G.audio.sfx && G.audio.sfx(id, o);

  const TABS = ['Satchel', 'Annals', 'Bestiary', 'Options'];
  const OPTIONS = ['Music', 'Sound', 'Fullscreen', 'Save and return to title'];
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

  const menu = (G.menu = {
    tab: 0,
    sel: 0,

    open(tab) {
      G.game.mode = 'pause';
      menu.tab = tab || 0;
      menu.sel = menu.tab === 0 ? Math.max(0, G.GLYPH_ORDER.indexOf(G.state.glyph)) : 0;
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
      return [4, G.story.LORE_ORDER.length, Object.keys(G.BESTIARY).length, OPTIONS.length][menu.tab];
    },
    setTab(d) {
      menu.tab = (menu.tab + d + TABS.length) % TABS.length;
      menu.sel = 0;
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
      const slider = menu.tab === 3 && menu.sel < 2;
      const dx = (inp.repeat('right') ? 1 : 0) - (inp.repeat('left') ? 1 : 0);
      if (dx && slider && G.audio && G.audio.setVolume) {
        const kind = menu.sel === 0 ? 'music' : 'sfx';
        G.audio.setVolume(kind, U.clamp(Math.round((G.audio.getVolume(kind) + dx * 0.1) * 10) / 10, 0, 1));
        sfx('ui_move');
      } else if (dx) menu.setTab(dx);
      if (inp.pressed('act')) {
        if (menu.tab === 0) {
          const g = G.GLYPH_ORDER[menu.sel];
          if (G.hasGlyph(g)) {
            G.state.glyph = g;
            sfx('glyph_switch');
          } else sfx('ui_error');
        } else if (menu.tab === 3) {
          if (menu.sel === 2) G.main.toggleFullscreen();
          else if (menu.sel === 3) {
            G.game.save(true);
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

      if (menu.tab === 0) {
        ctx.fillStyle = G.hex('ink0');
        ctx.fillRect(x0, y0, 40, 36);
        ctx.fillStyle = G.hex('dusk');
        ctx.fillRect(x0 + 1, y0 + 1, 38, 34);
        ctx.drawImage(G.spr.hero.portrait, x0 + 2, y0 + 3);
        G.text(ctx, 'Wren', x0 + 46, y0, { color: 'white' });
        G.text(ctx, G.flag('wick') ? 'the last lamplighter' : 'apprentice lamplighter', x0 + 46, y0 + 10, { color: 'st3' });
        for (let i = 0; i < st.hearts; i++) ctx.drawImage(G.spr.ui.heart[U.clamp(st.hp - i * 2, 0, 2)], x0 + 46 + i * 10, y0 + 23);
        let y = y0 + 44;
        const row = (icon, text) => {
          if (icon) ctx.drawImage(icon, x0 + 5 - (icon.width >> 1) + 4, y - 1 + ((9 - icon.height) >> 1));
          G.text(ctx, text, x0 + 18, y, { color: 'sa5' });
          y += 12;
        };
        row(G.spr.fx.coin[0], st.glints + ' glints');
        row(G.spr.fx.sword[7], st.sword > 1 ? 'Tempered snuffer' : 'Old snuffer');
        if (G.flag('taper')) row(G.spr.lantern, G.flag('wick') ? 'Maren\'s lantern (Wick)' : 'Lamplighter\'s taper');
        if (st.tonics) row(G.spr.fx.tonic, 'Sunpetal tonic \u00d7' + st.tonics);
        row(null, 'Walked ' + U.fmtTime(st.time));
        // glyphs
        const gx = x0 + 138;
        G.text(ctx, 'Glyphs', gx, y0, { color: 'au3' });
        G.GLYPH_ORDER.forEach((g, i) => {
          const have = G.hasGlyph(g);
          const yy = y0 + 12 + i * 17;
          const on = i === menu.sel;
          if (on) G.ui.panel(ctx, gx - 3, yy - 2, 138, 18, { plain: true, fill: 'ink2' });
          if (have) ctx.drawImage(G.spr.ui.glyph[g], gx, yy - 1);
          else G.text(ctx, '?', gx + 5, yy + 3, { color: 'st1' });
          G.text(ctx, have ? G.GLYPHS[g].name : '\u2014 \u2014 \u2014', gx + 20, yy + 3, { color: have ? (on ? 'white' : 'sa5') : 'st1' });
          if (have && st.glyph === g) G.text(ctx, 'ready', gx + 130, yy + 3, { align: 'right', color: 'au3' });
          else if (have) G.text(ctx, G.GLYPHS[g].cost + ' lumen', gx + 130, yy + 3, { align: 'right', color: 'bl3' });
        });
        const g = G.GLYPH_ORDER[menu.sel];
        const desc = G.hasGlyph(g) ? G.GLYPHS[g].desc : 'A word you have not been taught.';
        G.font.wrap(desc, 136).slice(0, 4).forEach((l, i) => G.text(ctx, l, gx - 2, y0 + 82 + i * 10, { color: 'st4' }));
        ctx.fillStyle = G.hex('ink2');
        ctx.fillRect(PX + 6, PY + PH - 34, PW - 12, 1);
        G.text(ctx, 'Tonight', x0, PY + PH - 29, { color: 'au3' });
        G.font.wrap(G.story.objective(), PW - 24).slice(0, 2).forEach((l, i) => G.text(ctx, l, x0, PY + PH - 19 + i * 10, { color: 'sa5' }));
      } else if (menu.tab === 1 || menu.tab === 2) {
        const keys = menu.tab === 1 ? G.story.LORE_ORDER : Object.keys(G.BESTIARY);
        const known = (k) => (menu.tab === 1 ? !!st.lore[k] : !!st.bestiary[k]);
        const name = (k) => (menu.tab === 1 ? G.story.LORE[k][0] : G.BESTIARY[k][0]);
        const rows = 12;
        const top = U.clamp(menu.sel - 5, 0, Math.max(0, keys.length - rows));
        for (let i = top; i < Math.min(keys.length, top + rows); i++) {
          const yy = y0 + (i - top) * 10;
          const on = i === menu.sel;
          if (on) G.text(ctx, '\u25b6', x0 - 2, yy, { color: 'au3' });
          let label = known(keys[i]) ? name(keys[i]) : '\u2014 \u2014 \u2014';
          while (G.font.measure(label) > 104) label = label.slice(0, -2);
          G.text(ctx, label, x0 + 6, yy, { color: known(keys[i]) ? (on ? 'white' : 'sa5') : 'st1' });
        }
        const found = keys.filter(known).length;
        G.text(ctx, found + ' of ' + keys.length, x0 + 6, PY + PH - 14, { color: 'st2' });
        ctx.fillStyle = G.hex('ink2');
        ctx.fillRect(x0 + 116, y0 - 2, 1, PH - 36);
        const k = keys[menu.sel];
        const rx = x0 + 124;
        if (!known(k)) {
          G.font.wrap(menu.tab === 1 ? 'Not yet found. The Aurel left their annals on glowing steles, and in places they did not expect to be read.' : 'Not yet met.', 150).forEach((l, i) => G.text(ctx, l, rx, y0 + i * 10, { color: 'st2' }));
        } else if (menu.tab === 1) {
          G.text(ctx, G.story.LORE[k][0], rx, y0, { color: 'au3' });
          G.font.wrap(G.story.LORE[k][1], 150).slice(0, 11).forEach((l, i) => G.text(ctx, l, rx, y0 + 14 + i * 10, { color: 'sa5' }));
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
          }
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
        G.text(ctx, 'The game saves when you rest at a lit waylamp', x0, PY + PH - 26, { color: 'st2' });
        G.text(ctx, 'and whenever you walk from one place to another.', x0, PY + PH - 16, { color: 'st2' });
      }
    },
  });
})();
