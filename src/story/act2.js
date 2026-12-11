(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const story = G.story;

  story.KNOCK.ysa = ['{dim}(Nets hang drying by the door. Nobody answers: Ysa will be out on the dock.)'];

  story.scripts.shoreIntro = function* (S) {
    yield* story.wickSay(S, [
      'Listen.',
      '\u2026Bells. Under the water. Somebody is ringing bells under the water, and I know the tune.',
    ]);
    G.toast('Rime turns deep water to ice for a few breaths. Mind where you are standing when it melts.');
  };

  story.scripts.learn_gale = function* (S) {
    yield S.say(null, 'A glyph turns slowly above the plinth, though there is no wind in here at all.', { portrait: false });
    yield* story.wickSay(S, ['This one I LOVE. It is the word you say when you want to be over THERE.']);
    yield* story.learn(S, 'gale', 'GALE', 'The third glyph: step with the wind. A swift dash straight ahead, over pits and open water, through whatever stands in the way. Old wind-wheels turn when you rush past them.');
    yield* story.wickSay(S, ['"That child ran before she could walk." Somebody used to say that. About me. I can nearly hear who.']);
    G.game.save(true);
  };

  story.scripts.ward2 = function* (S) {
    const lamp = G.world.find((e) => e.type === 'wardlamp');
    const p = G.player;
    yield* story.wickSay(S, ['The Lamp of Mourning. \u2026It feels heavier than the last one. Together, tall one:']);
    yield 0.3;
    yield S.say(null, '{ember}KINDLE.{/}', { portrait: false, auto: 0.9 });
    G.setFlag('ward2');
    lamp.ignite();
    S.music('memory');
    yield 2.2;
    const ghost = yield* story.keeperEcho(S, lamp, 'Keeper Maris', [
      'You are late, lamplighter. A thousand years late.',
      '\u2026No. Forgive me. You are exactly on time. It is we who were early.',
      'And you, little one. Still humming. He taught you that tune before you could speak.',
      '@Who did? Everyone keeps KNOWING me!',
      'This is the Lamp of Mourning. We lit it for someone the King would not grieve. Look, and you will know whom.',
    ]);
    yield S.fade(true);
    yield S.mural([{ art: 'mem2', text: ['Voices, singing across dark water.', 'A small bed is carried down to the shore. Lanterns are set upon the mere, one for every year. There are nine.', 'A man in a crown stands apart and does not sing. The lantern in his hand has never been lit.'] }]);
    yield S.fade(false);
    yield* story.wickSay(S, ['That was\u2026 mine. They were singing for ME.', 'Wren. I think I died.', '\u2026My name was Lys.']);
    yield S.say('Keeper Maris', 'Lys. Yes. Daughter of Auren, who loved you past all sense. He would not come down to the water, child. And so the song was never finished.');
    yield S.say('Keeper Maris', 'The last lamp stands at the gate of Solenne, high on Windscar. Tarn holds it. Held it. Go north, where the bridge fell. You have the wind now.');
    yield* story.wickSay(S, ['\u2026Keep calling me Wick, tall one. Just for now. I am not ready to be the other thing yet.']);
    yield* story.fadeGhost(S, ghost);
    G.state.hearts++;
    G.state.hp = G.state.hearts * 2;
    yield* S.give(G.spr.fx.heartBig, 'HEARTH-EMBER', 'A coal from the Wardlamp, still warm from a thousand years of waiting. Your heart can bear more.', 'heartup');
    G.state.respawn = { map: G.world.id, x: Math.round(p.x), y: Math.round(p.y) };
    G.game.save(true);
    const pick = yield S.ask('Wick', 'Shall I carry us back to the shore?', ['Yes, to the Glimmermere', 'Not yet']);
    if (pick === 0) {
      yield S.travel('shore', { link: '2' });
      G.toast('North of Hearthmere a ravine cuts the old road. Gale will carry you over.');
    }
    S.music(typeof G.world.def.music === 'function' ? G.world.def.music() : G.world.def.music || G.world.theme.music);
  };
})();
