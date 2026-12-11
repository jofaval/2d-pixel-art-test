(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const U = G.U;
  const sfx = (id, o) => G.audio && G.audio.sfx && G.audio.sfx(id, o);

  const ui = (G.ui = {
    toasts: [],

    // Dusk-blue panel with a lampgold rule: the frame for every box in the game.
    panel(ctx, x, y, w, h, o) {
      o = o || {};
      ctx.fillStyle = G.hex('ink0');
      ctx.fillRect(x, y + 1, w, h - 2);
      ctx.fillRect(x + 1, y, w - 2, h);
      ctx.fillStyle = G.hex(o.fill || 'ink1');
      ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
      ctx.fillStyle = G.hex(o.line || 'au1');
      ctx.fillRect(x + 2, y + 1, w - 4, 1);
      ctx.fillRect(x + 2, y + h - 2, w - 4, 1);
      ctx.fillRect(x + 1, y + 2, 1, h - 4);
      ctx.fillRect(x + w - 2, y + 2, 1, h - 4);
      ctx.fillStyle = G.hex(o.corner || 'au3');
      for (const [cx, cy] of [[x + 1, y + 1], [x + w - 3, y + 1], [x + 1, y + h - 3], [x + w - 3, y + h - 3]]) ctx.fillRect(cx, cy, 2, 2);
      if (!o.plain) {
        ctx.fillStyle = G.hex('ink2');
        ctx.fillRect(x + 3, y + 2, w - 6, 1);
      }
    },

    keycap(ctx, x, y, label) {
      const w = G.font.measure(label) + 5;
      ctx.fillStyle = G.hex('ink0');
      ctx.fillRect(x, y + 1, w, 10);
      ctx.fillRect(x + 1, y, w - 2, 12);
      ctx.fillStyle = G.hex('sa5');
      ctx.fillRect(x + 1, y + 1, w - 2, 9);
      ctx.fillStyle = G.hex('sa3');
      ctx.fillRect(x + 1, y + 9, w - 2, 2);
      G.text(ctx, label, x + 3, y + 2, { color: 'ink0' });
      return w;
    },

    toast(text) {
      if (ui.toasts.length && ui.toasts[ui.toasts.length - 1].text === text) return;
      // Long hints stay up long enough to be read with half an eye on a fight.
      ui.toasts.push({ text, t: 0, life: U.clamp(1.6 + text.replace(/\{[^}]*\}/g, '').length * 0.05, 3.2, 7) });
      if (ui.toasts.length > 3) ui.toasts.shift();
    },

    update() {
      if (ui.toasts.length) {
        ui.toasts[0].t += G.DT;
        if (ui.toasts[0].t > ui.toasts[0].life) ui.toasts.shift();
      }
    },

    drawHud(ctx) {
      const st = G.state;
      const p = G.player;
      if (G.game.hideHud) return;
      let x = 5;
      if (st.glyphs.length) {
        ui.panel(ctx, 3, 3, 21, 21, { plain: true });
        const icon = G.spr.ui.glyph[st.glyph];
        if (icon) ctx.drawImage(icon, 3 + ((21 - icon.width) >> 1), 3 + ((21 - icon.height) >> 1));
        x = 28;
      }
      for (let i = 0; i < st.hearts; i++) {
        const v = U.clamp(st.hp - i * 2, 0, 2);
        const low = st.hp <= 2 && v > 0 && G.frame % 40 < 20;
        ctx.drawImage(G.spr.ui.heart[v], x + i * 10, 5 + (low ? -1 : 0));
      }
      if (st.glyphs.length) {
        const w = st.lumenMax * 4 + 2;
        ctx.fillStyle = G.hex('ink0');
        ctx.fillRect(x - 1, 15, w + 2, 7);
        ctx.fillStyle = G.hex(G.game.lumenFlash > 0 && G.frame % 6 < 3 ? 're2' : 'bl0');
        ctx.fillRect(x, 16, w, 5);
        const fill = Math.round((st.lumen / st.lumenMax) * (w - 2));
        if (fill > 0) {
          ctx.fillStyle = G.hex('bl3');
          ctx.fillRect(x + 1, 17, fill, 3);
          ctx.fillStyle = G.hex('bl5');
          ctx.fillRect(x + 1, 17, fill, 1);
        }
        ctx.fillStyle = G.hex('ink0');
        for (let i = 1; i < st.lumenMax; i++) if (i % 2 === 0) ctx.fillRect(x + i * 4, 17, 1, 3);
      }
      // purse
      let ry = 4;
      const coin = G.spr.fx.coin[0];
      const txt = String(st.glints);
      const tw = G.font.measure(txt);
      ctx.drawImage(coin, G.W - 6 - tw - 11, ry);
      G.text(ctx, txt, G.W - 5, ry + 1, { align: 'right', color: 'au4', outline: 'ink' });
      ry += 11;
      const keys = st.keys[G.world.def && (G.world.def.keyring || G.world.id)] || 0;
      if (keys > 0) {
        ctx.drawImage(G.spr.fx.key, G.W - 26, ry - 1);
        G.text(ctx, '\u00d7' + keys, G.W - 5, ry + 2, { align: 'right', color: 'white', outline: 'ink' });
        ry += 13;
      }
      if (st.tonics > 0) {
        ctx.drawImage(G.spr.fx.tonic, G.W - 27, ry - 1);
        G.text(ctx, '\u00d7' + st.tonics, G.W - 5, ry + 2, { align: 'right', color: 'white', outline: 'ink' });
      }

      const boss = G.game.boss;
      if (boss && boss.hp > 0 && !boss.hideBar) {
        const bw = 150;
        const bx = (G.W - bw) >> 1;
        const by = G.H - 13;
        G.text(ctx, boss.title, G.W / 2, by - 11, { align: 'center', color: 'sa5', outline: 'ink' });
        ctx.fillStyle = G.hex('ink0');
        ctx.fillRect(bx - 2, by - 1, bw + 4, 7);
        ctx.fillStyle = G.hex('au1');
        ctx.fillRect(bx - 1, by, bw + 2, 5);
        ctx.fillStyle = G.hex('ink1');
        ctx.fillRect(bx, by + 1, bw, 3);
        const fw = Math.round(bw * U.clamp(boss.hp / boss.maxHp, 0, 1));
        ctx.fillStyle = G.hex(boss.barCol || 'vi3');
        ctx.fillRect(bx, by + 1, fw, 3);
        ctx.fillStyle = G.hex(boss.barHi || 'vi5');
        ctx.fillRect(bx, by + 1, fw, 1);
      }

      // interaction prompt
      const t = p.target;
      if (t && t.prompt && G.game.mode === 'play' && !G.dialog.active) {
        const label = t.prompt;
        const key = G.input.label('act');
        const w = G.font.measure(label) + G.font.measure(key) + 9;
        const sx = Math.round(t.x - G.world.cx - w / 2);
        const sy = Math.round(t.y - G.world.cy - (t.promptY || (t.def ? Math.min(46, t.def.h) : 26)) - 13 + Math.sin(G.frame * 0.12));
        const kw = ui.keycap(ctx, U.clamp(sx, 2, G.W - w - 2), U.clamp(sy, 2, G.H - 14), key);
        G.text(ctx, label, U.clamp(sx, 2, G.W - w - 2) + kw + 3, U.clamp(sy, 2, G.H - 14) + 2, { color: 'white', outline: 'ink' });
      }

      const b = G.game.banner;
      if (b) {
        const a = U.clamp(Math.min(b.t / 0.5, (3.6 - b.t) / 0.7), 0, 1);
        const y = 46 - Math.round((1 - U.easeOut(Math.min(1, b.t / 0.6))) * 6);
        const w = G.font.measure(b.text) * 2;
        ctx.globalAlpha = a;
        ctx.fillStyle = G.hex('ink0');
        ctx.fillRect((G.W - w) / 2 - 22, y + 19, w + 44, 3);
        ctx.fillStyle = G.hex('au2');
        ctx.fillRect((G.W - w) / 2 - 21, y + 20, w + 42, 1);
        ctx.fillStyle = G.hex('au4');
        ctx.fillRect(G.W / 2 - 2, y + 19, 4, 3);
        ctx.globalAlpha = 1;
        G.text(ctx, b.text, G.W / 2, y, { align: 'center', big: true, color: 'sa5', outline: 'ink', alpha: a });
        if (b.sub) G.text(ctx, b.sub, G.W / 2, y + 26, { align: 'center', color: 'au3', outline: 'ink', alpha: a });
      }

      if (G.game.hurtFlash > 0) {
        ctx.globalAlpha = Math.min(0.5, G.game.hurtFlash * 1.4);
        ctx.fillStyle = G.hex('re2');
        ctx.fillRect(0, 0, G.W, 3);
        ctx.fillRect(0, G.H - 3, G.W, 3);
        ctx.fillRect(0, 0, 3, G.H);
        ctx.fillRect(G.W - 3, 0, 3, G.H);
        ctx.globalAlpha = 1;
      }
      if (G.game.saveNote > 0) {
        const a = Math.min(1, G.game.saveNote);
        ctx.drawImage(G.spr.lantern, G.W - 12, G.H - 14);
        G.text(ctx, 'Saved', G.W - 15, G.H - 11, { align: 'right', color: 'au3', outline: 'ink', alpha: a });
      }
    },

    drawToasts(ctx) {
      const t = ui.toasts[0];
      if (!t || G.dialog.active || G.game.mode === 'pause' || (G.cine && G.cine.active)) return;
      const a = U.clamp(Math.min(t.t / 0.2, (t.life - t.t) / 0.4), 0, 1);
      const lines = G.font.wrap(t.text, 250);
      const w = Math.max.apply(null, lines.map((l) => G.font.measure(l))) + 14;
      const h = lines.length * 10 + 7;
      const x = (G.W - w) >> 1;
      const y = G.H - 30 - h + Math.round((1 - a) * 4);
      ctx.globalAlpha = a;
      ui.panel(ctx, x, y, w, h, { plain: true });
      lines.forEach((l, i) => G.text(ctx, l, G.W / 2, y + 4 + i * 10, { align: 'center', color: 'sa5' }));
      ctx.globalAlpha = 1;
    },

    drawGameOver(ctx, t) {
      ctx.globalAlpha = Math.min(0.78, t * 0.6);
      ctx.fillStyle = G.hex('ink0');
      ctx.fillRect(0, 0, G.W, G.H);
      ctx.globalAlpha = 1;
      if (t > 0.8) {
        G.text(ctx, 'The light gutters\u2026', G.W / 2, 62, { align: 'center', big: true, color: 'sa5', outline: 'ink', alpha: Math.min(1, t - 0.8) });
        G.text(ctx, '\u201cWe keep a light, so no one walks the night alone.\u201d'.replace(/[\u201c\u201d]/g, '"'), G.W / 2, 92, { align: 'center', color: 'st3', alpha: Math.min(1, t - 1.2) });
      }
      if (t > 2.2 && G.frame % 60 < 40) {
        const key = G.input.label('act');
        const w = G.font.measure('Rekindle') + G.font.measure(key) + 9;
        const kw = ui.keycap(ctx, (G.W - w) >> 1, 116, key);
        G.text(ctx, 'Rekindle', ((G.W - w) >> 1) + kw + 3, 118, { color: 'au3', outline: 'ink' });
      }
    },
  });
  G.toast = ui.toast;

  // ---------------------------------------------------------------- dialogue box
  const BOX = { x: 8, y: G.H - 54, w: 304, h: 48 };
  const dialog = (G.dialog = {
    active: false,
    who: '',
    pages: [],
    page: 0,
    shown: 0,
    total: 0,
    hold: 0,
    task: null,
    choices: null,
    sel: 0,
    portrait: null,
    pitch: 1,

    say(who, text, o) {
      o = o || {};
      const info = (G.story.speakers && G.story.speakers[who]) || {};
      dialog.portrait = o.portrait === false ? null : typeof info.portrait === 'function' ? info.portrait() : null;
      dialog.pitch = info.pitch || 1;
      dialog.color = info.color || 'au3';
      const tw = BOX.w - 16 - (dialog.portrait ? 42 : 0);
      const lines = G.font.wrap(text, tw);
      dialog.pages = [];
      for (let i = 0; i < lines.length; i += 3) dialog.pages.push(lines.slice(i, i + 3));
      dialog.who = who || '';
      dialog.page = 0;
      dialog.shown = 0;
      dialog.hold = 0;
      dialog.choices = o.choices || null;
      dialog.sel = 0;
      dialog.active = true;
      dialog.auto = o.auto || 0;
      dialog.task = { done: false, value: 0 };
      dialog.countPage();
      G.input.consume('act');
      return dialog.task;
    },

    countPage() {
      dialog.total = dialog.pages[dialog.page].reduce((n, l) => n + l.length, 0);
    },

    charAt(n) {
      let k = n;
      for (const l of dialog.pages[dialog.page]) {
        if (k < l.length) return l[k].ch;
        k -= l.length;
      }
      return ' ';
    },

    update() {
      const done = dialog.shown >= dialog.total;
      const last = dialog.page === dialog.pages.length - 1;
      if (!done) {
        if (dialog.hold > 0) dialog.hold -= G.DT;
        else {
          const before = Math.floor(dialog.shown);
          dialog.shown = Math.min(dialog.total, dialog.shown + G.DT * 52);
          const now = Math.floor(dialog.shown);
          if (now > before) {
            const ch = dialog.charAt(now - 1);
            if ('.!?\u2026\u2014'.indexOf(ch) >= 0 && now < dialog.total) dialog.hold = 0.17;
            else if (ch === ',' || ch === ';' || ch === ':') dialog.hold = 0.08;
            if (ch !== ' ' && now % 2 === 0) sfx('text', { pitch: dialog.pitch * (0.96 + Math.random() * 0.08) });
          }
        }
        if (G.input.pressed('act') || G.input.pressed('magic')) dialog.shown = dialog.total;
        return;
      }
      if (last && dialog.choices) {
        if (G.input.repeat('up')) {
          dialog.sel = (dialog.sel + dialog.choices.length - 1) % dialog.choices.length;
          sfx('ui_move');
        }
        if (G.input.repeat('down')) {
          dialog.sel = (dialog.sel + 1) % dialog.choices.length;
          sfx('ui_move');
        }
      }
      if (dialog.auto) {
        dialog.auto -= G.DT;
        if (dialog.auto > 0) return;
      } else if (!G.input.pressed('act')) return;
      if (!last) {
        dialog.page++;
        dialog.shown = 0;
        dialog.countPage();
        sfx('ui_move', { vol: 0.5 });
        return;
      }
      if (dialog.choices) sfx('ui_ok');
      dialog.active = false;
      dialog.task.value = dialog.sel;
      dialog.task.done = true;
      G.input.consume('act');
    },

    draw(ctx) {
      const b = BOX;
      ui.panel(ctx, b.x, b.y, b.w, b.h);
      let tx = b.x + 9;
      if (dialog.portrait) {
        const pr = dialog.portrait;
        ctx.fillStyle = G.hex('ink0');
        ctx.fillRect(b.x + 5, b.y + 5, 38, 38);
        ctx.fillStyle = G.hex('dusk');
        ctx.fillRect(b.x + 6, b.y + 6, 36, 36);
        ctx.drawImage(pr, 0, 0, Math.min(36, pr.width), Math.min(36, pr.height), b.x + 6 + ((36 - Math.min(36, pr.width)) >> 1), b.y + 6 + (36 - Math.min(36, pr.height)), Math.min(36, pr.width), Math.min(36, pr.height));
        ctx.fillStyle = G.hex('au1');
        ctx.fillRect(b.x + 5, b.y + 5, 38, 1);
        ctx.fillRect(b.x + 5, b.y + 42, 38, 1);
        ctx.fillRect(b.x + 5, b.y + 5, 1, 38);
        ctx.fillRect(b.x + 42, b.y + 5, 1, 38);
        tx += 42;
      }
      if (dialog.who) {
        const w = G.font.measure(dialog.who) + 12;
        ui.panel(ctx, b.x + 6, b.y - 10, w, 13, { plain: true });
        G.text(ctx, dialog.who, b.x + 12, b.y - 8, { color: dialog.color });
      }
      let left = Math.floor(dialog.shown);
      const lines = dialog.pages[dialog.page];
      const oy = b.y + 8 + (lines.length === 1 ? 10 : lines.length === 2 ? 5 : 0);
      for (let i = 0; i < lines.length; i++) {
        if (left <= 0) break;
        G.text(ctx, lines[i], tx, oy + i * 11, { color: 'sa5', max: left });
        left -= lines[i].length;
      }
      const done = dialog.shown >= dialog.total;
      const last = dialog.page === dialog.pages.length - 1;
      if (done && last && dialog.choices) {
        const cw = Math.max.apply(null, dialog.choices.map((c) => G.font.measure(c))) + 22;
        const ch = dialog.choices.length * 11 + 7;
        const cx = b.x + b.w - cw - 4;
        const cy = b.y - ch + 4;
        ui.panel(ctx, cx, cy, cw, ch, { plain: true });
        dialog.choices.forEach((c, i) => {
          if (i === dialog.sel) G.text(ctx, '\u25b6', cx + 6 + (G.frame % 40 < 20 ? 0 : 1), cy + 4 + i * 11, { color: 'au3' });
          G.text(ctx, c, cx + 14, cy + 4 + i * 11, { color: i === dialog.sel ? 'white' : 'st3' });
        });
      } else if (done && !dialog.auto && G.frame % 40 < 26) {
        G.text(ctx, '\u25bc', b.x + b.w - 13, b.y + b.h - 11 + (G.frame % 40 < 13 ? 0 : 1), { color: 'au3' });
      }
    },
  });

  // ---------------------------------------------------------------- scripted sequences
  // Story beats are generator functions: `yield S.say(...)`, `yield S.wait(1)`, `yield` (one frame).
  const script = (G.script = {
    cur: null,
    queue: [],
    tasks: [],
    reset() {
      script.cur = null;
      script.queue = [];
      script.tasks = [];
      G.dialog.active = false;
      if (G.world) G.world.focus = null;
    },
    run(gen) {
      if (!gen) return;
      const it = typeof gen === 'function' ? gen(S) : gen;
      if (script.cur) script.queue.push(it);
      else script.begin(it);
    },
    begin(it) {
      script.cur = { it, wait: null, result: undefined };
      // The hero stops whatever they were in the middle of, rather than standing frozen in it for the whole scene:
      // a swing is put away, a roll comes to its feet, a ride on the wind is seen through to its landing.
      const p = G.player;
      if (p.dash) {
        p.x = p.dash.x1;
        p.y = p.dash.y1;
        p.dash = null;
      }
      p.atk = null;
      if (p.state === 'attack' || p.state === 'roll' || p.state === 'cast' || p.state === 'hurt' || p.state === 'dash') p.state = 'move';
      G.player.control = false;
      G.player.moving = false;
      if (G.game.mode === 'play') G.game.mode = 'script';
      script.step();
    },
    get busy() {
      return !!script.cur;
    },
    update() {
      for (const t of script.tasks) if (!t.done && t.tick) t.tick();
      script.tasks = script.tasks.filter((t) => !t.done);
      const c = script.cur;
      if (!c) return;
      if (c.wait !== null) {
        if (typeof c.wait === 'number') {
          c.wait -= G.DT;
          if (c.wait > 0) return;
        } else {
          if (!c.wait.done) return;
          c.result = c.wait.value;
        }
        c.wait = null;
      }
      script.step();
    },
    step() {
      const c = script.cur;
      for (let guard = 0; guard < 200; guard++) {
        let r;
        try {
          r = c.it.next(c.result);
        } catch (err) {
          console.error('Script error', err);
          r = { done: true };
        }
        c.result = undefined;
        if (r.done) {
          script.cur = null;
          if (script.queue.length) script.begin(script.queue.shift());
          else {
            G.player.control = true;
            if (G.game.mode === 'script') G.game.mode = 'play';
            G.input.clear();
          }
          return;
        }
        const v = r.value;
        if (v === undefined || v === null) {
          c.wait = 0;
          return;
        }
        if (typeof v === 'number') {
          c.wait = v;
          return;
        }
        if (v.done) {
          c.result = v.value;
          continue;
        }
        c.wait = v;
        return;
      }
    },
  });

  const S = (G.S = {
    say: (who, text, o) => G.dialog.say(who, text, o),
    ask: (who, text, choices) => G.dialog.say(who, text, { choices }),
    wait: (sec) => sec,
    sfx: (id, o) => {
      sfx(id, o);
      return { done: true };
    },
    music: (id, o) => {
      if (G.audio && G.audio.music) G.audio.music(id, o);
      return { done: true };
    },
    jingle: (id) => (G.audio && G.audio.jingle ? G.audio.jingle(id) || 2 : 2),
    walk(e, x, y, speed) {
      const t = { done: false };
      e.auto = { x, y, speed: speed || 46 };
      t.tick = () => {
        if (!e.auto) t.done = true;
      };
      script.tasks.push(t);
      return t;
    },
    face(e, dir) {
      e.dir = dir;
      return { done: true };
    },
    fade(out, speed) {
      const t = { done: false };
      G.game.fadeDir = out ? 1 : -1;
      t.tick = () => {
        if (G.game.fadeDir === 0 || (out && G.game.fade >= 1) || (!out && G.game.fade <= 0)) t.done = true;
      };
      script.tasks.push(t);
      return t;
    },
    cam(x, y) {
      G.world.focus = x === undefined ? null : { x, y };
      return { done: true };
    },
    shake(n) {
      G.world.shake = n;
      return { done: true };
    },
    flash(col, a) {
      G.world.flashCol = col || 'wh0';
      G.world.flash = a || 0.8;
      return { done: true };
    },
    flag(k, v) {
      G.setFlag(k, v);
      return { done: true };
    },
    toast(t) {
      G.toast(t);
      return { done: true };
    },
    travel(to, arrive) {
      const t = { done: false };
      G.game.travel(to, arrive, () => {
        t.done = true;
      });
      return t;
    },
    // Hold an item aloft with a fanfare and a line of text.
    *give(sprite, title, text, jingle) {
      G.player.control = true;
      G.player.raiseItem(sprite, 9);
      G.player.control = false;
      G.fx.sparkle(G.player.x, G.player.y - 40, 16);
      if (G.audio && G.audio.jingle) G.audio.jingle(jingle || 'item');
      yield S.say(null, '{gold}' + title + '{/}\n' + text, { portrait: false });
      G.player.item = null;
      G.player.state = 'move';
    },
  });
})();
