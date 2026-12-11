(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const story = G.story;
  const sfx = (id, o) => G.audio && G.audio.sfx && G.audio.sfx(id, o);

  const wickSay = function* (S, lines) {
    const w = G.world.find((e) => e.type === 'wick');
    if (w) w.speak = 30;
    for (const l of lines) yield S.say('Wick', l);
    if (w) w.speak = 0;
  };
  story.wickSay = wickSay;

  // A Keeper's echo steps out of the lit Wardlamp, speaks, and is gone.
  function* keeperEcho(S, lamp, name, lines) {
    const ghost = G.things.npc({ id: 'keeper', cx: 0, cy: 0 }, G.world);
    ghost.x = lamp.x + 30;
    ghost.y = lamp.y + 16;
    ghost.solid = false;
    ghost.prompt = null;
    G.world.add(ghost);
    G.fx.sparkle(ghost.x, ghost.y - 12, 20, ['wh0', 'bl5', 'bl4']);
    sfx('rime', { pitch: 0.7, vol: 0.6 });
    yield 0.9;
    for (const l of lines) {
      if (l[0] === '@') yield* wickSay(S, [l.slice(1)]);
      else yield S.say(name, l);
    }
    return ghost;
  }
  story.keeperEcho = keeperEcho;

  function* fadeGhost(S, ghost) {
    G.fx.sparkle(ghost.x, ghost.y - 12, 26, ['wh0', 'bl5', 'bl4']);
    sfx('mote');
    ghost.dead = true;
    yield 0.6;
  }
  story.fadeGhost = fadeGhost;

  // Teach a glyph: the pose, the jingle, the bookkeeping.
  function* learn(S, glyph, title, text) {
    const st = G.state;
    if (st.glyphs.indexOf(glyph) < 0) st.glyphs.push(glyph);
    st.glyphs.sort((a, b) => G.GLYPH_ORDER.indexOf(a) - G.GLYPH_ORDER.indexOf(b));
    st.glyph = glyph;
    st.lumen = st.lumenMax;
    // 'dawn' as a flag means morning has come, which is the ending's to declare, not the glyph's.
    if (glyph !== 'dawn') G.setFlag(glyph);
    yield* S.give(G.spr.ui.glyph[glyph], title, text, 'glyph');
  }
  story.learn = learn;

  story.scripts.woodsIntro = function* (S) {
    yield* wickSay(S, [
      'It is so GREEN. Was it always this green?',
      '\u2026There are lamps out here. Dark ones. That is not right. A road should not have to wonder if anyone is coming.',
    ]);
    G.toast('Unlit waylamps along the road can be lit by hand, or with Kindle from afar.');
  };

  story.scripts.learn_rime = function* (S) {
    yield S.say(null, 'A glyph hangs above the plinth like breath on a cold morning.', { portrait: false });
    yield* wickSay(S, ['I know this one! It is\u2014 it is the word for when you want everything to just STOP for a moment.']);
    yield* learn(S, 'rime', 'RIME', 'The second glyph: a wave of frost. It freezes foes where they stand (strike them to shatter), turns water to ice you can walk on, and smothers flame. Switch glyphs with ' + G.input.hint('swap') + '.');
    yield* wickSay(S, ['\u2026Someone taught me that one. With a bowl of water and a great deal of patience. I cannot see their face.']);
    G.game.save(true);
  };

  story.scripts.ward1 = function* (S) {
    const lamp = G.world.find((e) => e.type === 'wardlamp');
    const p = G.player;
    yield* wickSay(S, ['This is it. The Lamp of Remembering. Hold me up, tall one. Together:']);
    yield 0.3;
    yield S.say(null, '{ember}KINDLE.{/}', { portrait: false, auto: 0.9 });
    G.setFlag('ward1');
    lamp.ignite();
    S.music('memory');
    yield 2.2;
    const ghost = yield* keeperEcho(S, lamp, 'Keeper Ilven', [
      '\u2026Ah. A lamplighter. After all this time, a lamplighter. And carrying\u2014',
      'Oh. Oh, child. Is that you in there?',
      '@Do I know you?',
      'You sat on the plinth in my vault and made me read to you until my voice gave out. I am Ilven. I kept the names.',
      'This is the Lamp of Remembering, first of three. It burns on what the Aurel could not bear to forget. Let it show you.',
    ]);
    yield S.fade(true);
    yield S.mural([{ art: 'mem1', text: ['A room. Rain on the glass.', 'A man with ink on his fingers sets a lantern on the sill.', '"There," he says. "Now the dark will have to mind its manners."'] }]);
    yield S.fade(false);
    yield* wickSay(S, ['\u2026I remember someone who was not afraid of the dark FOR me. So I did not have to be.']);
    yield S.say('Keeper Ilven', 'Two lamps remain. The Lamp of Mourning stands in the Cloister on the Glimmermere, where we sang our dead across the water. Maris keeps it.');
    yield S.say('Keeper Ilven', 'The river will not stop you now. You carry the word for stillness. Go gently, little flame. Go quickly, lamplighter.');
    yield* fadeGhost(S, ghost);
    G.state.hearts++;
    G.state.hp = G.state.hearts * 2;
    yield* S.give(G.spr.fx.heartBig, 'HEARTH-EMBER', 'A coal from the Wardlamp, pressed into your palm by a hand that was not there. Your heart can bear more.', 'heartup');
    G.state.respawn = { map: G.world.id, x: Math.round(p.x), y: Math.round(p.y) };
    G.game.save(true);
    const pick = yield S.ask('Wick', 'Shall I carry us out? I can find my way back to the open air from any lamp I have lit.', ['Yes, to the woods', 'Not yet']);
    if (pick === 0) {
      yield S.travel('woods', { link: '2' });
      G.toast('West of Hearthmere, the river waits. Rime will make a road of it.');
    }
    S.music(typeof G.world.def.music === 'function' ? G.world.def.music() : G.world.def.music || G.world.theme.music);
  };
})();
