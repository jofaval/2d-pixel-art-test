(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const U = G.U;
  const SAVE_KEY = 'lamplighter.save.v1';
  const sfx = (id, o) => G.audio && G.audio.sfx && G.audio.sfx(id, o);

  G.newState = function () {
    return {
      hearts: 3, hp: 6, lumen: 0, lumenMax: 6, glints: 0, keys: {}, tonics: 0, sword: 1,
      glyphs: [], glyph: null, flags: {}, lore: {}, lamps: {}, bestiary: {}, seen: {}, time: 0, deaths: 0,
      respawn: { map: 'lamphouse', link: '@' }, at: { map: 'lamphouse', link: '@' },
    };
  };
  G.state = G.newState();
  G.flag = (k) => !!G.state.flags[k];
  G.setFlag = function (k, v) {
    if (v === false) delete G.state.flags[k];
    else G.state.flags[k] = 1;
  };

  // Preferences that outlive any one save.
  const OPTS_KEY = 'lamplighter.opts.v1';
  G.opts = { calm: false };
  try {
    const raw = globalThis.localStorage && localStorage.getItem(OPTS_KEY);
    if (raw) Object.assign(G.opts, JSON.parse(raw));
  } catch (e) {
    /* storage unavailable: defaults will do */
  }
  G.saveOpts = function () {
    try {
      if (globalThis.localStorage) localStorage.setItem(OPTS_KEY, JSON.stringify(G.opts));
    } catch (e) {
      /* storage unavailable: the choice lasts for this visit */
    }
  };

  const store = {
    get() {
      try {
        const raw = globalThis.localStorage && localStorage.getItem(SAVE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return null;
      }
    },
    set(v) {
      try {
        if (globalThis.localStorage) localStorage.setItem(SAVE_KEY, JSON.stringify(v));
        return true;
      } catch (e) {
        return false;
      }
    },
    clear() {
      try {
        if (globalThis.localStorage) localStorage.removeItem(SAVE_KEY);
      } catch (e) {
        /* storage unavailable: nothing to clear */
      }
    },
  };

  const fadePat = [];
  function fadePattern(ctx, level) {
    const i = U.clamp(Math.round(level * 16), 0, 16);
    if (!fadePat[i]) {
      const c = G.makeCanvas(4, 4);
      const x = c.getContext('2d');
      x.fillStyle = G.hex('ink0');
      for (let py = 0; py < 4; py++) for (let px = 0; px < 4; px++) if (U.bayer(px, py) < i / 16) x.fillRect(px, py, 1, 1);
      fadePat[i] = ctx.createPattern(c, 'repeat');
    }
    return fadePat[i];
  }

  const game = (G.game = {
    mode: 'play',
    hitstop: 0,
    fade: 0,
    fadeDir: 0,
    fadeThen: null,
    hurtFlash: 0,
    lumenFlash: 0,
    godMode: false,
    banner: null,
    boss: null,
    deadT: 0,
    saveNote: 0,

    hasSave: () => !!store.get(),

    newGame() {
      G.state = G.newState();
      game.begin();
    },

    continueGame() {
      const s = store.get();
      if (!s) return game.newGame();
      G.state = Object.assign(G.newState(), s);
      game.begin();
    },

    begin() {
      const st = G.state;
      game.mode = 'play';
      game.boss = null;
      game.fade = 1;
      game.fadeDir = -1;
      G.player.deadState = false;
      G.player.control = true;
      G.player.inv = 0;
      G.fx.clear();
      G.script.reset();
      G.story.watchers.length = 0;
      G.setScene('game');
      G.world.load(st.at.map, st.at);
      if (!G.flag('intro')) G.story.begin();
    },

    save(silent) {
      const ok = store.set(G.state);
      if (!silent && ok) {
        game.saveNote = 2;
        sfx('save');
      }
      return ok;
    },

    // Fade out, swap maps, fade in.
    travel(to, arrive, then) {
      if (game.mode === 'fade') return;
      const prev = game.mode;
      game.mode = 'fade';
      game.fadeDir = 1;
      G.player.moving = false;
      game.fadeThen = function () {
        G.fx.clear();
        G.world.load(to, arrive);
        G.state.at = Object.assign({ map: to }, arrive);
        // Falling never costs more than the walk from the last door or the last lamp, whichever was nearer in time.
        G.state.respawn = Object.assign({}, G.state.at);
        game.save(true);
        game.fadeDir = -1;
        game.mode = prev === 'script' ? 'script' : 'play';
        if (then) then();
      };
    },

    onMapLoaded(id) {
      const def = G.world.def;
      const th = G.world.theme;
      const music = typeof def.music === 'function' ? def.music() : def.music || th.music;
      if (G.audio && G.audio.music && !game.boss) {
        G.audio.music(music);
        G.audio.ambience((typeof def.ambience === 'function' ? def.ambience() : def.ambience) || th.ambience || null);
        if (G.audio.setMuffle) G.audio.setMuffle(!!th.indoor);
      }
      if (def.name && def.name !== game.lastArea) {
        game.banner = { text: def.name, sub: def.sub || '', t: 0 };
        game.lastArea = def.name;
      }
      game.boss = null;
      if (G.weather) G.weather.set(def.weather !== undefined ? def.weather : th.weather, th);
      if (G.flag('wick') && !G.world.find((e) => e.type === 'wick')) G.world.add(G.makeWick());
      if (G.story.onMap) G.story.onMap(id);
      game.checkTriggers(true);
    },

    // ---- map triggers: { id, if: 'braziers:a', then: ['open:gate1', 'sfx:secret'] }
    cond(c) {
      const [kind, arg] = c.split(':');
      const w = G.world;
      const all = (type, test) => {
        let n = 0;
        let ok = true;
        for (const e of w.ents) {
          if (e.dead || e.type !== type || e.group !== arg) continue;
          n++;
          if (!test(e)) ok = false;
        }
        return n > 0 && ok;
      };
      if (kind === 'braziers') return all('brazier', (e) => e.lit);
      if (kind === 'plates') return all('plate', (e) => e.down);
      if (kind === 'wheels') return all('wheel', (e) => e.on);
      if (kind === 'kills') return !w.find((e) => e.type === 'enemy' && e.group === arg);
      if (kind === 'lamps') {
        let n = 0;
        w.each('lamp', (e) => e.lit && n++);
        return n >= +arg;
      }
      if (kind === 'flag') return G.flag(arg);
      if (kind === 'noflag') return !G.flag(arg);
      if (kind === 'burnt') return !w.find((e) => e.type === 'bramble' && e.spec && e.spec.group === arg);
      return false;
    },

    triggerDone(group) {
      const list = G.world.def.triggers || [];
      for (const t of list) {
        if (t.if.indexOf(':' + group) > 0 && G.flag('trig:' + G.world.id + ':' + t.id)) return true;
      }
      return false;
    },

    checkTriggers(initial) {
      const list = G.world.def.triggers;
      if (!list) return;
      for (const t of list) {
        const key = 'trig:' + G.world.id + ':' + t.id;
        if (G.flag(key)) continue;
        const conds = Array.isArray(t.if) ? t.if : [t.if];
        if (!conds.every(game.cond)) continue;
        if (!t.repeat) G.setFlag(key);
        for (const act of t.then) game.act(act, initial);
      }
    },

    act(a, quiet) {
      const [kind, arg] = a.split(':');
      const w = G.world;
      if (kind === 'open') {
        w.each('gate', (e) => e.id === arg && e.open(quiet));
        w.each('ward', (e) => e.id === arg && e.open());
      } else if (kind === 'chest') w.each('chest', (e) => e.sid === arg && e.reveal());
      else if (kind === 'sfx') {
        if (!quiet) sfx(arg);
      } else if (kind === 'flag') G.setFlag(arg);
      else if (kind === 'script') G.story.zone(arg);
      else if (kind === 'toast') {
        if (!quiet) G.toast(arg);
      }
    },

    onLampLit(lamp) {
      // A lamp you have lit is a lamp you come back to, whether or not you stopped to rest at it.
      const p = G.player;
      G.state.respawn = { map: G.world.id, x: Math.round(p.safeX), y: Math.round(p.safeY), dir: 'down' };
      if (G.story.onLamp) G.story.onLamp(lamp);
      game.checkTriggers();
    },

    restAt(lamp) {
      const st = G.state;
      st.hp = st.hearts * 2;
      st.lumen = st.lumenMax;
      st.respawn = { map: G.world.id, x: Math.round(G.player.x), y: Math.round(G.player.y), dir: 'down' };
      st.at = Object.assign({}, st.respawn);
      G.fx.sparkle(G.player.x, G.player.y - 12, 14);
      G.fx.ring(lamp.x, lamp.y - 26, { r0: 3, r1: 26, life: 0.5, cols: ['au4', 'au3', 'au2'], layer: 'glow' });
      sfx('heal');
      // only claim what is true: some browsers (private windows, mostly) refuse to keep anything
      G.toast(game.save() ? 'Rested by lamplight. Progress saved.' : 'Rested by lamplight. But this browser is refusing to keep a save.');
    },

    onIceMelt(cx, cy) {
      G.fx.splash(cx * 16 + 8, cy * 16 + 8);
      sfx('ice_melt', { vol: 0.5 });
    },

    onPlayerDeath() {
      const st = G.state;
      if (st.tonics > 0) {
        st.tonics--;
        st.hp = Math.min(st.hearts * 2, 6);
        G.player.deadState = false;
        G.player.state = 'move';
        G.player.inv = 2;
        sfx('heal');
        G.fx.sparkle(G.player.x, G.player.y - 12, 20, ['wh0', 'ro2', 're3']);
        G.toast('The sunpetal tonic catches you as you fall.');
        return;
      }
      game.mode = 'dead';
      game.deadT = 0;
      // whatever journey was under way is over
      game.fadeThen = null;
      if (game.fadeDir > 0) game.fadeDir = -1;
      st.deaths++;
      if (G.audio && G.audio.music) {
        G.audio.stopMusic(0.5);
        G.audio.jingle('gameover');
      }
    },

    respawn() {
      const st = G.state;
      st.hp = st.hearts * 2;
      st.lumen = st.lumenMax;
      G.player.deadState = false;
      G.player.control = true;
      G.player.inv = 1.5;
      game.boss = null;
      game.mode = 'play';
      game.fadeThen = null;
      st.at = Object.assign({}, st.respawn);
      game.fade = 1;
      game.fadeDir = -1;
      G.fx.clear();
      G.script.reset();
      G.world.load(st.respawn.map, st.respawn);
      game.save(true);
    },

    update() {
      G.state.time += G.DT;
      if (game.hurtFlash > 0) game.hurtFlash -= G.DT;
      if (game.lumenFlash > 0) game.lumenFlash -= G.DT;
      if (game.saveNote > 0) game.saveNote -= G.DT;
      if (game.banner) {
        game.banner.t += G.DT;
        if (game.banner.t > 3.6) game.banner = null;
      }
      G.ui.update();

      if (game.fadeDir) {
        game.fade = U.clamp(game.fade + game.fadeDir * G.DT * 3.4, 0, 1);
        if (game.fadeDir > 0 && game.fade >= 1) {
          game.fadeDir = 0;
          const fn = game.fadeThen;
          game.fadeThen = null;
          if (fn) fn();
        } else if (game.fadeDir < 0 && game.fade <= 0) game.fadeDir = 0;
      }

      if (game.mode === 'pause') {
        G.menu.update();
        return;
      }
      if (game.mode === 'dead') {
        game.deadT += G.DT;
        G.fx.update();
        if (game.deadT > 2.2 && (G.input.pressed('act') || game.deadT > 9)) game.respawn();
        return;
      }
      if (game.mode === 'play' && G.input.pressed('pause')) {
        G.menu.open(0);
        return;
      }
      if (game.mode === 'play' && G.input.pressed('journal')) {
        G.menu.open(2);
        return;
      }

      G.script.update();
      if (G.cine.active) {
        G.cine.update();
        return;
      }
      if (G.dialog.active) {
        G.dialog.update();
        if (G.weather) G.weather.update();
        return;
      }
      if (game.hitstop > 0) {
        game.hitstop--;
        return;
      }
      if (game.mode !== 'fade') G.world.update();
      G.story.tick();
      G.fx.update();
      if (G.weather) G.weather.update();
    },

    draw(ctx) {
      if (G.cine.active) {
        G.cine.draw(ctx);
        return;
      }
      G.world.draw(ctx);
      G.ui.drawHud(ctx);
      if (G.dialog.active) G.dialog.draw(ctx);
      if (game.fade > 0) {
        ctx.fillStyle = fadePattern(ctx, game.fade);
        ctx.fillRect(0, 0, G.W, G.H);
      }
      if (game.mode === 'dead') G.ui.drawGameOver(ctx, game.deadT);
      if (game.mode === 'pause') G.menu.draw(ctx);
      G.ui.drawToasts(ctx);
    },

    store,
  });

  G.scenes.game = {
    enter() {},
    update: game.update,
    draw: game.draw,
  };
})();
