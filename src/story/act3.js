(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const U = G.U;
  const story = G.story;
  const sfx = (id, o) => G.audio && G.audio.sfx && G.audio.sfx(id, o);

  story.scripts.heightsIntro = function* (S) {
    yield* story.wickSay(S, [
      'The wind up here has teeth.',
      '\u2026Wren. I know this road. I came up it once on somebody\'s shoulders, and the lamps below looked like a river of stars.',
    ]);
    G.toast('Gale carries you over open air. Face the gap, and trust the far side.');
  };

  story.scripts.lysRoom = function* (S) {
    yield* story.wickSay(S, [
      '\u2026Oh.',
      'This was mine. The bed. The blue blanket. He KEPT it. A thousand years, and somebody has been dusting.',
      'I do not want to be in here. \u2026No. I do. Give me a moment, tall one.',
    ]);
  };

  story.scripts.ward3 = function* (S) {
    const lamp = G.world.find((e) => e.type === 'wardlamp');
    const p = G.player;
    yield* story.wickSay(S, ['The last one. The Lamp of Parting.', 'I do not want to, Wren. I think I know what it is going to show me. \u2026Together. Before I lose my nerve:']);
    yield 0.3;
    yield S.say(null, '{ember}KINDLE.{/}', { portrait: false, auto: 0.9 });
    G.setFlag('ward3');
    lamp.ignite();
    S.music('memory');
    yield 2.2;
    const ghost = yield* story.keeperEcho(S, lamp, 'Keeper Tarn', [
      'Lamplighter. \u2026I held as long as I could. Nine hundred years. Then the dark got in under my own helm, and I could no longer tell which of us was keeping the gate.',
      'Thank you for the blow that ended it.',
      '@You are the one who carried me up the road.',
      'On my shoulders, Lady Lys. You said the lamps looked like a river of stars. \u2026This is the Lamp of Parting. It will show you the rest. I am sorry for it.',
    ]);
    yield S.fade(true);
    yield S.mural([{ art: 'mem3', pos: 'bottom', text: ['A tower above the city. A lamp as big as a house.', 'The man in the crown has not slept in a year. "Hush now, little flame," he sings, and sets his taper to the wick.', 'Every light in Solenne leans toward it, like grass in a wind. Then every light in Solenne goes out.'] }]);
    yield S.fade(false);
    yield* story.wickSay(S, [
      'He lit it to call me back. And it worked. This much of me came back.',
      'It took everyone else to do it.',
      'The Wardlamps were never a lock, Wren. They are a funeral he would not come to. One to remember. One to mourn.',
    ]);
    yield S.say('Keeper Tarn', '\u2026And one to let go. That part was never ours to do. The gate is open. He is at the top of the hall, where he has always been. At the window.');
    yield* story.fadeGhost(S, ghost);
    G.state.hearts++;
    G.state.hp = G.state.hearts * 2;
    yield* S.give(G.spr.fx.heartBig, 'HEARTH-EMBER', 'The last coal of the last Wardlamp. Your heart can bear more. It will need to.', 'heartup');
    G.world.each('gate', (g) => g.id === 'solenne' && g.open());
    G.state.respawn = { map: G.world.id, x: Math.round(p.x), y: Math.round(p.y) };
    G.game.save(true);
    S.music(G.world.theme.music);
    G.toast('The gate of Solenne stands open.');
  };

  // The King falls to one knee, and the lamp does the rest.
  story.scripts.kingFalls = function* (S) {
    const w = G.world;
    const p = G.player;
    const lamp = w.find((e) => e.type === 'everlamp');
    const wick = w.find((e) => e.type === 'wick');
    S.music(null, { fade: 1.5 });
    yield 1.4;
    yield S.say('The Hollow King', 'No\u2026 more\u2026 dusk.');
    yield S.say('The Hollow King', 'I promised her. There would be no more dusk.');
    yield S.shake(7);
    sfx('boss_roar', { pitch: 0.5 });
    yield S.flash('vi3', 0.9);
    yield 0.9;
    yield S.say(null, 'The Everlamp screams. A thousand years of held breath come pouring out of it.', { portrait: false });
    if (wick) wick.speak = 99;
    yield S.say('Wick', 'Wren. Put me down.');
    yield S.say('Wick', 'It is all right. I know who I am now. I have to go and talk to my father.');
    const king = w.find((e) => e.boss);
    if (wick) wick.free = { x: (p.x + king.x) / 2, y: (p.y + king.y) / 2 + 8 };
    yield 1.4;
    yield S.say('Lys', 'Papa. Look at me.');
    yield S.say('The Hollow King', '\u2026Lys?');
    yield S.say('The Hollow King', 'I lit it for you. I lit all of it for you. Come back. Come back to me, little flame.');
    yield S.say('Lys', 'I can not. I am not supposed to. And it is all right, Papa. It was always going to be all right.');
    yield S.say('Lys', 'Wren. There is a fourth word. He begged the Keepers for it and they could not give it to him, because it can not be taken. It can only be handed over.');
    yield S.say('Lys', 'So. Here. It is the light you give away.');
    yield* story.learn(S, 'dawn', 'DAWN', 'The fourth glyph: a radiance that unmakes the Gloam. It spends nearly all the Lumen you carry \u2014 but Lys is feeding the lantern now. Stand close to the dark, and give it away.');
    // Her light mends what the duel cost; and should the dark win a round, the King stays fallen.
    G.state.hp = G.state.hearts * 2;
    G.setFlag('kingFell');
    king.hideBar = true;
    G.spawnGloam(lamp.x, lamp.y + 30);
    yield S.shake(5);
    S.music('king');
    G.toast('Stand beside the Gloam and cast Dawn with ' + G.input.label('magic') + '. Slain gloamlings drop Lumen.');
  };

  story.scripts.gloamFalls = function* (S) {
    const w = G.world;
    const p = G.player;
    const lamp = w.find((e) => e.type === 'everlamp');
    const wick = w.find((e) => e.type === 'wick');
    const gloam = w.find((e) => e.boss && e.title === 'The Gloam');
    const king = w.find((e) => e.boss && e.kind === 'king' && e !== gloam);
    S.music(null, { fade: 2 });
    yield S.flash('wh0', 1);
    yield S.shake(8);
    sfx('boss_die');
    for (let i = 0; i < 40; i++) {
      G.fx.spawn({ x: gloam.x + U.rrange(-44, 44), y: gloam.y - U.rrange(0, 60), vy: -U.rrange(20, 60), life: 1.6, cols: ['wh0', 'au4', 'au3', 'vi4'], layer: 'glow', size: 2 });
      if (i % 4 === 0) G.fx.anim(G.spr.fx.poofGloam, gloam.x + U.rrange(-40, 40), gloam.y - U.rrange(0, 60), { layer: 'glow' });
      yield 0.05;
    }
    gloam.dead = true;
    w.each('vine', (v) => (v.dead = true));
    lamp.state = 'dawn';
    w.ambientOverride = [255, 232, 200];
    yield S.flash('au4', 0.8);
    sfx('wardlamp');
    if (king) {
      king.state = 'kneel';
      king.draw = function (ctx) {
        ctx.drawImage(G.spr.boss.kingFree, Math.round(this.x - 22), Math.round(this.y - 49));
      };
      king.glow = null;
    }
    yield 2.4;
    S.music('memory');
    yield S.say('Auren', '\u2026It is so quiet.');
    yield S.say('Lys', 'It is only night, Papa. It was only ever night.');
    yield S.say('Auren', 'I was so afraid you were alone in it.');
    yield S.say('Lys', 'I was not. Someone always kept a light.');
    yield S.say('Lys', 'Sing it with me. Once more. And then let me go.');
    yield S.fade(true);
    yield S.mural([{
      art: 'end1', color: 'au4',
      text: [
        '\u266a Hush now, little flame, the sun has gone to bed,',
        '\u266a and night is but a quilt drawn up around your head.',
        '\u266a I will keep a lamp beside you, burning low and long \u2014',
        '\u266a sleep now, little flame; the dark is just a song.',
        '{cream}And the lamp that had held the day for a thousand years let it go.',
      ],
    }]);
    lamp.state = 'dark';
    if (king) king.dead = true;
    w.ambientOverride = [150, 150, 190];
    yield S.fade(false);
    if (wick) wick.speak = 99;
    yield S.say('Lys', 'Tall one. Wren.');
    yield S.say('Lys', 'I am leaving you a spark. Only a small one. So that you will not walk alone.');
    yield S.say('Lys', 'And do not let Pell hold the taper with one hand.');
    if (wick) {
      for (let i = 0; i < 30; i++) {
        G.fx.spawn({ x: wick.x + U.rrange(-4, 4), y: wick.y - 20, vy: -U.rrange(30, 70), vx: U.rrange(-12, 12), life: 1.4, cols: ['wh0', 'au4', 'au3'], layer: 'glow' });
        yield 0.04;
      }
      wick.dim = true;
      wick.free = null;
      wick.speak = 0;
    }
    sfx('mote');
    yield 1.6;
    G.setFlag('dawn');
    G.setFlag('boss:king');
    G.state.bestiary.king = 1;
    w.ambientOverride = null;
    yield S.travel('hearthmere', { link: 'j' });
    S.music('ending');
    const maren = w.find((e) => e.type === 'npc' && e.id === 'maren');
    const pell = w.find((e) => e.type === 'npc' && e.id === 'pell');
    yield 1.5;
    if (pell) {
      pell.wander = 0;
      pell.x = p.x - 90;
      pell.y = p.y + 40;
      yield S.walk(pell, p.x - 16, p.y + 6, 80);
      pell.dir = 'right';
    }
    yield S.say('Pell', 'WREN! The sky! Look at the SKY!');
    if (maren) maren.turned = false;
    yield S.say('Maren', 'I had the strangest dream. Somebody was singing.');
    yield S.say('Maren', '\u2026Why are you looking at me like that? How long was I asleep?');
    yield S.say('Pell', 'Wren, will you teach me? I can nearly reach!');
    yield S.say(null, 'You hold out the taper. Pell takes it in both hands.', { portrait: false });
    yield S.say('Maren', 'Lighting a lamp at sunrise. Wasteful.');
    yield S.say('Maren', '\u2026Leave it lit.');
    yield 1.2;
    G.state.respawn = { map: 'hearthmere', link: 'j' };
    G.state.at = { map: 'hearthmere', link: 'j' };
    G.game.save(true);
    yield S.fade(true);
    G.setScene('credits');
  };
})();
