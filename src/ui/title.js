(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const U = G.U;
  const sfx = (id, o) => G.audio && G.audio.sfx && G.audio.sfx(id, o);
  const music = (id, o) => G.audio && G.audio.music && G.audio.music(id, o);

  // ---------------------------------------------------------------- mural cutscenes (prologue, memories, ending)
  const cine = (G.cine = {
    active: false,
    list: [],
    i: 0,
    phase: 'in',
    t: 0,
    line: 0,
    shown: 0,
    lines: [],
    task: null,
    hold: 0,

    // list: [{ art: 'intro1', text: ['...', '...'] }]
    play(list) {
      cine.list = list;
      cine.i = 0;
      cine.active = true;
      cine.task = { done: false };
      cine.start();
      return cine.task;
    },
    start() {
      cine.phase = 'in';
      cine.t = 0;
      cine.line = 0;
      cine.shown = 0;
      cine.wrap();
    },
    wrap() {
      const p = cine.list[cine.i];
      cine.lines = G.font.wrap(p.text[cine.line] || '', 276);
      cine.total = cine.lines.reduce((n, l) => n + l.length, 0);
      cine.shown = 0;
    },
    finish() {
      cine.active = false;
      cine.task.done = true;
      G.input.clear();
    },
    update() {
      const p = cine.list[cine.i];
      cine.t += G.DT;
      if (G.input.down('pause')) {
        cine.hold += G.DT;
        if (cine.hold > 0.7) {
          cine.hold = 0;
          return cine.finish();
        }
      } else cine.hold = 0;
      if (cine.phase === 'in') {
        if (cine.t > 1.7 || (cine.t > 0.7 && G.input.pressed('act'))) {
          cine.phase = 'text';
          cine.t = 0;
        }
      } else if (cine.phase === 'text') {
        if (cine.shown < cine.total) {
          const before = Math.floor(cine.shown);
          cine.shown = Math.min(cine.total, cine.shown + G.DT * 34);
          if (Math.floor(cine.shown) > before && Math.floor(cine.shown) % 3 === 0) sfx('text', { pitch: 0.7, vol: 0.6 });
          if (G.input.pressed('act')) cine.shown = cine.total;
        } else if (G.input.pressed('act')) {
          sfx('ui_move', { vol: 0.5 });
          if (cine.line < p.text.length - 1) {
            cine.line++;
            cine.wrap();
          } else {
            cine.phase = 'out';
            cine.t = 0;
          }
        }
      } else if (cine.t > 0.6) {
        if (cine.i < cine.list.length - 1) {
          cine.i++;
          cine.start();
        } else cine.finish();
      }
    },
    draw(ctx) {
      const p = cine.list[cine.i];
      ctx.fillStyle = G.hex('ink0');
      ctx.fillRect(0, 0, G.W, G.H);
      const art = typeof p.art === 'string' ? G.spr.mural[p.art] : p.art;
      const a = cine.phase === 'in' ? U.clamp(cine.t / 0.7, 0, 1) : cine.phase === 'out' ? U.clamp(1 - cine.t / 0.6, 0, 1) : 1;
      ctx.globalAlpha = Math.round(a * 6) / 6;
      ctx.drawImage(art, 0, 0);
      ctx.globalAlpha = 1;
      if (cine.phase === 'text') {
        const h = cine.lines.length * 11 + 10;
        const y = p.pos === 'bottom' ? G.H - h - 10 : 10;
        ctx.globalAlpha = 0.82;
        ctx.fillStyle = G.hex('ink0');
        ctx.fillRect(12, y, G.W - 24, h);
        ctx.globalAlpha = 1;
        ctx.fillStyle = G.hex('au1');
        ctx.fillRect(12, y, G.W - 24, 1);
        ctx.fillRect(12, y + h - 1, G.W - 24, 1);
        let left = Math.floor(cine.shown);
        for (let i = 0; i < cine.lines.length && left > 0; i++) {
          const w = G.font.measure(cine.lines[i]);
          G.text(ctx, cine.lines[i], Math.round((G.W - w) / 2), y + 6 + i * 11, { color: p.color || 'sa5', max: left });
          left -= cine.lines[i].length;
        }
        if (cine.shown >= cine.total && G.frame % 40 < 26) G.text(ctx, '\u25bc', G.W - 24, y + h - 10, { color: 'au3' });
      }
      if (cine.hold > 0.1) G.text(ctx, 'Skipping\u2026', G.W - 8, 8, { align: 'right', color: 'st3' });
    },
  });

  G.S.mural = (list) => cine.play(list);

  const INTRO = [
    { art: 'intro1', text: ['Before the roads had names, the Aurel taught the dark to shine.', 'They built Solenne, the city of ten thousand lamps, and for an age the valley of Vael knew no fear of night.'] },
    { art: 'intro2', pos: 'bottom', text: ['They found the light that every living thing carries, and called it Lumen.', 'They learned to speak to it in glyphs: a word to kindle, a word to still, a word to carry.'] },
    { art: 'intro3', text: ['Then, in a single night, every lamp in Solenne went out.', 'No one knows why. No Aurel was ever seen again. We call that night the Hush.'] },
    { art: 'intro4', text: ['A thousand years on, their road-lamps still burn \u2014 because someone has always walked out at dusk to light them.', 'Tonight is the longest night of the year.', 'Tonight, that someone is you.'] },
  ];

  G.scenes.intro = {
    enter() {
      this.task = cine.play(INTRO);
      music('memory');
    },
    update() {
      cine.update();
      if (this.task.done) G.game.newGame();
    },
    draw(ctx) {
      if (cine.active) cine.draw(ctx);
    },
  };

  // ---------------------------------------------------------------- title
  function drawVista(ctx, dawn, t) {
    ctx.drawImage(G.spr.mural[dawn ? 'dawn' : 'title'], 0, 0);
    if (!dawn) {
      for (let i = 0; i < 26; i++) {
        const x = (U.hash2(i, 1, 7) * G.W) | 0;
        const y = (U.hash2(i, 2, 7) * 74) | 0;
        const tw = Math.sin(t * (1 + (i % 5) * 0.4) + i * 2.1);
        if (tw > 0.55) {
          ctx.fillStyle = G.hex('wh0');
          ctx.fillRect(x, y, 1, 1);
          if (tw > 0.9) {
            ctx.fillRect(x - 1, y, 3, 1);
            ctx.fillRect(x, y - 1, 1, 3);
          }
        }
      }
    }
    const wx = 30;
    const wy = 96;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (dawn ? 0.2 : 0.42) + Math.sin(t * 7) * 0.03;
    const st = G.lightStamp(48, G.LIGHTS.lamp);
    ctx.drawImage(st, wx + 31 - 48, wy + 8 - 48);
    ctx.globalAlpha = (dawn ? 0.12 : 0.3) + Math.sin(t * 9 + 1) * 0.03;
    ctx.drawImage(G.lightStamp(24, G.LIGHTS.fire), wx + 21 - 24, wy + 32 - 24);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(G.spr.mural[dawn ? 'watcherDawn' : 'watcher'][Math.floor(t * 5) % 4], wx, wy);
    for (let i = 0; i < 9; i++) {
      const ph = t * 0.4 + i * 1.7;
      const x = 60 + ((i * 37 + Math.sin(ph) * 14 + t * 3) % 250);
      const y = 120 + ((i * 23) % 44) + Math.cos(ph * 1.3) * 5;
      if (Math.sin(ph * 3) > 0) {
        ctx.fillStyle = G.hex(dawn ? 'wh0' : i % 2 ? 'au4' : 'gr5');
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
    }
  }
  G.drawVista = drawVista;

  const title = (G.scenes.title = {
    t: 0,
    sel: 0,
    mode: 'menu',
    items: [],
    track: 0,
    enter() {
      this.t = 0;
      this.mode = 'menu';
      this.items = G.game.hasSave() ? ['Continue', 'New Game', 'Music Room', 'Language'] : ['New Game', 'Music Room', 'Language'];
      this.sel = 0;
      music('title');
      if (G.audio && G.audio.ambience) G.audio.ambience(null);
      if (G.audio && G.audio.setMuffle) G.audio.setMuffle(false);
    },
    update() {
      this.t += G.DT;
      const inp = G.input;
      if (this.t < 0.8) return;
      if (this.mode === 'menu') {
        if (inp.repeat('up')) {
          this.sel = (this.sel + this.items.length - 1) % this.items.length;
          sfx('ui_move');
        }
        if (inp.repeat('down')) {
          this.sel = (this.sel + 1) % this.items.length;
          sfx('ui_move');
        }
        if (inp.pressed('act')) {
          const it = this.items[this.sel];
          sfx('ui_ok');
          if (it === 'Continue') G.game.continueGame();
          else if (it === 'New Game') {
            if (G.game.hasSave()) {
              this.mode = 'confirm';
              this.sel2 = 1;
            } else G.setScene('intro');
          } else if (it === 'Music Room') {
            this.mode = 'music';
            this.track = 0;
          } else if (it === 'Language') {
            G.i18n.toggle();
            sfx('ui_ok');
          }
        }
      } else if (this.mode === 'confirm') {
        if (inp.repeat('up') || inp.repeat('down')) {
          this.sel2 = 1 - this.sel2;
          sfx('ui_move');
        }
        if (inp.pressed('magic') || inp.pressed('pause')) this.mode = 'menu';
        if (inp.pressed('act')) {
          if (this.sel2 === 0) {
            G.game.store.clear();
            sfx('ui_ok');
            G.setScene('intro');
          } else {
            sfx('ui_back');
            this.mode = 'menu';
          }
        }
      } else if (this.mode === 'music') {
        const tracks = (G.audio && G.audio.tracks) || [];
        if (inp.repeat('up') && tracks.length) {
          this.track = (this.track + tracks.length - 1) % tracks.length;
          sfx('ui_move');
        }
        if (inp.repeat('down') && tracks.length) {
          this.track = (this.track + 1) % tracks.length;
          sfx('ui_move');
        }
        if (inp.pressed('act') && tracks.length) music(tracks[this.track].id);
        if (inp.pressed('magic') || inp.pressed('pause')) {
          sfx('ui_back');
          this.mode = 'menu';
          music('title');
        }
      }
    },
    draw(ctx) {
      const t = this.t;
      drawVista(ctx, false, t);
      const a = U.clamp((t - 0.3) / 1.2, 0, 1);
      const logo = G.spr.mural.logo;
      const lx = Math.round((G.W - logo.logoW) / 2) + 4;
      ctx.globalAlpha = Math.round(a * 8) / 8;
      G.text(ctx, 'T H E   L A S T', G.W / 2 + 4, 14, { align: 'center', color: 'sa5', outline: 'ink' });
      ctx.drawImage(logo, lx, 25);
      ctx.fillStyle = G.hex('au2');
      ctx.fillRect(lx + 8, 66, logo.logoW - 16, 1);
      ctx.fillStyle = G.hex('au4');
      ctx.fillRect(G.W / 2 + 2, 65, 4, 3);
      G.text(ctx, 'a tale of the longest night', G.W / 2 + 4, 72, { align: 'center', color: 'au3', outline: 'ink' });
      ctx.globalAlpha = 1;
      if (t < 0.8) return;
      if (this.mode === 'menu' || this.mode === 'confirm') {
        const x = 196;
        const y = 104;
        this.items.forEach((it, i) => {
          const on = i === this.sel && this.mode === 'menu';
          const label = it === 'Language' ? G.t('Language') + ': ' + G.i18n.name : it;
          const right = it === 'Language';
          const labelX = right ? G.W - 8 : x;
          const left = right ? labelX - G.font.measure(label) : x;
          if (on) G.text(ctx, '\u25b6', left - 9 + (G.frame % 40 < 20 ? 0 : 1), y + i * 13, { color: 'au3', outline: 'ink' });
          G.text(ctx, label, labelX, y + i * 13, { align: right ? 'right' : undefined, color: on ? 'white' : 'st3', outline: 'ink' });
        });
        G.text(ctx, G.input.label('act') + ' select' + (G.input.device === 'keys' ? '    M mute    F fullscreen' : ''), G.W - 6, G.H - 11, { align: 'right', color: 'st2' });
        G.text(ctx, 'v' + G.VERSION, 6, G.H - 11, { color: 'st1' });
      }
      if (this.mode === 'confirm') {
        G.ui.panel(ctx, 70, 96, 180, 50);
        G.text(ctx, 'Begin again?', 160, 102, { align: 'center', color: 'au3' });
        G.text(ctx, 'The night you saved will be forgotten.', 160, 113, { align: 'center', color: 'sa5' });
        ['Yes, a new night', 'No, keep it'].forEach((s, i) => {
          if (i === this.sel2) G.text(ctx, '\u25b6', 108, 124 + i * 10, { color: 'au3' });
          G.text(ctx, s, 118, 124 + i * 10, { color: i === this.sel2 ? 'white' : 'st3' });
        });
      } else if (this.mode === 'music') {
        const tracks = (G.audio && G.audio.tracks) || [];
        G.ui.panel(ctx, 150, 84, 164, 90);
        G.text(ctx, '\u266a Music Room', 158, 89, { color: 'au3' });
        const top = U.clamp(this.track - 3, 0, Math.max(0, tracks.length - 6));
        for (let i = top; i < Math.min(tracks.length, top + 6); i++) {
          const on = i === this.track;
          const playing = G.audio && G.audio.musicId === tracks[i].id;
          if (on) G.text(ctx, '\u25b6', 156, 102 + (i - top) * 10, { color: 'au3' });
          G.text(ctx, tracks[i].title, 165, 102 + (i - top) * 10, { color: playing ? 'au4' : on ? 'white' : 'st3' });
        }
        if (!tracks.length) G.text(ctx, 'No sound device.', 165, 106, { color: 'st3' });
        G.text(ctx, G.input.label('act') + ' play    ' + G.input.label('magic') + ' back', 158, 163, { color: 'st2' });
        // The score's particulars, for the curious.
        const cur = tracks[this.track];
        if (cur && cur.key) {
          G.text(ctx, cur.key, 308, 89, { align: 'right', color: 'st3' });
          G.text(ctx, cur.meter + '   ' + Math.round(cur.bpm) + ' bpm', 308, 163, { align: 'right', color: 'st3' });
        }
      }
    },
  });

  // ---------------------------------------------------------------- credits
  G.scenes.credits = {
    t: 0,
    lines: [],
    enter() {
      this.t = 0;
      const st = G.state;
      const lore = Object.keys(st.lore).length;
      const tracks = (G.audio && G.audio.tracks) || [];
      const L = [
        ['big', 'The Last Lamplighter'], ['gold', 'a tale of the longest night'], '', '', '',
        ['gold', 'Wren\'s night'],
        'Time walked:  ' + U.fmtTime(st.time),
        'Annals recovered:  ' + lore + ' of ' + G.story.LORE_ORDER.length,
        'Lamps relit:  ' + Object.keys(st.lamps).length,
        'Times the light guttered:  ' + st.deaths, '', '', '',
        ['gold', 'How it was made'],
        'Every pixel of this game is painted by code', 'the moment it loads, from sixty-four colours.',
        'Every note is synthesised as it plays.', 'There is not one image or sound file in it.', '', '', '',
        ['gold', 'Soundtrack'],
      ];
      for (const tr of tracks) L.push(tr.title);
      L.push('', '', '', ['gold', 'The lamplighters\' creed'], 'We do not fight the night.', 'We keep a light,', 'so no one walks it alone.', '', '', '', '', ['big', 'Thank you'], ['gold', 'for keeping a light.']);
      this.lines = L;
      music('ending');
    },
    update() {
      this.t += G.DT;
      const end = this.lines.length * 13 + 60;
      const speed = G.input.down('act') ? 60 : 14;
      this.scroll = (this.scroll || 0) + speed * G.DT;
      if (this.scroll > end && (G.input.pressed('act') || this.scroll > end + 400)) {
        this.scroll = 0;
        G.setScene('title');
      }
    },
    draw(ctx) {
      drawVista(ctx, true, this.t);
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = G.hex('ink0');
      ctx.fillRect(120, 0, 200, G.H);
      ctx.globalAlpha = 1;
      let y = G.H - (this.scroll || 0);
      for (const l of this.lines) {
        if (y > -24 && y < G.H + 4 && l) {
          if (Array.isArray(l)) {
            if (l[0] === 'big') G.text(ctx, l[1], 220, y - 4, { align: 'center', big: true, color: 'sa5', outline: 'ink' });
            else G.text(ctx, l[1], 220, y, { align: 'center', color: 'au3', outline: 'ink' });
          } else G.text(ctx, l, 220, y, { align: 'center', color: 'sa5', outline: 'ink' });
        }
        y += Array.isArray(l) && l[0] === 'big' ? 22 : 13;
      }
      if (this.scroll > this.lines.length * 13 + 60 && G.frame % 60 < 40) G.text(ctx, G.input.label('act') + ': return to title', 220, G.H - 16, { align: 'center', color: 'au3', outline: 'ink' });
    },
  };

  G.boot = function () {
    const q = typeof location !== 'undefined' ? location.search : '';
    if (/[?&]new\b/.test(q)) G.game.newGame();
    else if (/[?&]continue\b/.test(q)) G.game.continueGame();
    else G.setScene('title');
  };
})();
