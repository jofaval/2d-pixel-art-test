(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const U = G.U;
  const sfx = (id, o) => G.audio && G.audio.sfx && G.audio.sfx(id, o);

  function scaled(canvas, n) {
    const c = G.makeCanvas(canvas.width * n, canvas.height * n);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(canvas, 0, 0, c.width, c.height);
    return c;
  }
  const cache = {};
  const once = (k, fn) => cache[k] || (cache[k] = fn());
  const npcPortrait = (id) => () => G.spr.npc[id].portrait;

  const story = (G.story = {
    watchers: [],

    speakers: {
      Wren: { portrait: () => G.spr.hero.portrait, pitch: 1.1 },
      Maren: { portrait: npcPortrait('maren'), pitch: 0.8 },
      Wick: { portrait: () => once('wick', () => scaled(G.spr.wick[0], 3)), pitch: 1.7, color: 're4' },
      Lys: { portrait: () => once('wick', () => scaled(G.spr.wick[0], 3)), pitch: 1.6, color: 'au4' },
      Bram: { portrait: npcPortrait('bram'), pitch: 0.7 },
      Corvin: { portrait: npcPortrait('corvin'), pitch: 0.95 },
      Pell: { portrait: () => G.spr.pell.portrait, pitch: 1.5 },
      Hesper: { portrait: npcPortrait('hesper'), pitch: 0.85 },
      Garrick: { portrait: npcPortrait('garrick'), pitch: 0.75 },
      Odette: { portrait: npcPortrait('odette'), pitch: 1.0 },
      Tam: { portrait: npcPortrait('tam'), pitch: 0.7 },
      Edda: { portrait: npcPortrait('edda'), pitch: 1.05 },
      Peddler: { portrait: npcPortrait('peddler'), pitch: 0.9 },
      Fenn: { portrait: npcPortrait('fenn'), pitch: 0.9 },
      Ysa: { portrait: npcPortrait('ysa'), pitch: 1.0 },
      'Keeper Ilven': { portrait: npcPortrait('keeper'), pitch: 0.9, color: 'bl4' },
      'Keeper Maris': { portrait: npcPortrait('keeper'), pitch: 1.1, color: 'bl4' },
      'Keeper Tarn': { portrait: npcPortrait('keeper'), pitch: 0.7, color: 'bl4' },
      'The Hollow King': { portrait: () => once('king', () => { const c = G.makeCanvas(36, 36); c.getContext('2d').drawImage(G.spr.boss.king, 4, 0, 36, 36, 0, 0, 36, 36); return c; }), pitch: 0.5, color: 'vi4' },
      Auren: { portrait: () => once('auren', () => { const c = G.makeCanvas(36, 36); c.getContext('2d').drawImage(G.spr.boss.kingFree, 4, 0, 36, 36, 0, 0, 36, 36); return c; }), pitch: 0.6, color: 'au3' },
    },

    names: {
      maren: 'Maren', bram: 'Bram', corvin: 'Corvin', pell: 'Pell', hesper: 'Hesper', garrick: 'Garrick', odette: 'Odette', tam: 'Tam',
      edda: 'Edda', peddler: 'Peddler', fenn: 'Fenn', ysa: 'Ysa',
    },

    // The night has five movements; most villagers have something to say in each.
    phase() {
      if (G.flag('dawn')) return 'dawn';
      if (G.flag('ward2')) return 'night3';
      if (G.flag('ward1')) return 'night2';
      if (G.flag('wick')) return 'night1';
      return 'dusk';
    },

    objective() {
      if (G.flag('dawn')) return 'It is morning. Walk home.';
      if (G.flag('ward3')) return 'Enter Solenne. Find the King at his window.';
      if (G.flag('gale')) return G.flag('ward2') ? 'Cross the ravine north of Hearthmere and climb Windscar Heights to the gate of Solenne.' : 'Relight the Lamp of Mourning in the Sunken Cloister.';
      if (G.flag('ward1')) return 'Cross the river west of Hearthmere with Rime. Seek the Sunken Cloister on the Glimmermere.';
      if (G.flag('rime')) return 'Relight the Lamp of Remembering, deep in the Rootbound Athenaeum.';
      if (G.flag('wick')) return 'Go east through Mossgate Woods. Find the Wardlamp in the Rootbound Athenaeum.';
      if (G.flag('taper')) return 'Light the three lamps of Hearthmere: the square, the river road, the east gate.';
      return 'Talk to Maren.';
    },

    LORE: {
      hush: ['Roadside Stele: Of the Hush', 'On the last dusk of the Aurel, every lamp in Solenne was lit at once. By morning there was no one left to put them out. We who tended the far roads came home to an empty city, and a silence we had no better name for.'],
      keepers: ['Of the Keepers', 'Before there were kings there were Keepers, and the Keepers had one rule: a lamp is lit for the one who has not yet come home. It is never lit against the night. The night has done nothing wrong.'],
      milestone: ['Milestone', 'Lamplighter \u2014 if you are reading this by your own light: thank you. We do not fight the night. We keep a light, so no one walks it alone.\n\u2014 the ones who walked this road before you'],
      lumen: ['Of Lumen', 'Lumen is not fire. Fire eats. Lumen is the light a living thing carries simply by being awake to the world. The Aurel learned to draw it out like thread: a little, freely given, will keep a lamp for a year.'],
      athenaeum: ['Lintel of the Athenaeum', 'ENTER AND BE REMEMBERED. Here the Aurel kept every name. When a lamp went out its name was read aloud, so that the dark would know whom it was holding.'],
      words: ['Of the Four Words', 'Kindle, to begin. Rime, to hold still. Gale, to carry. And the fourth, which is not written here, because it cannot be taken. It can only be handed over.'],
      auren: ['Annal: The Lamp-King', 'Auren came to the Lamp-throne young and laughing. On feast days he lit the road-lamps with his own hands. He had a daughter, Lys, who was afraid of the dark, and he was not ashamed to carry a lantern to her room each night and sit until she slept.'],
      fever: ['Annal: The Dusk Fever', 'The fever came in the year of the long rains. It took the old and the very young, and always at dusk, as though the day in leaving pulled them along behind it. The King\'s daughter fell ill on the first night of winter.'],
      vow: ['Annal: The Vow', 'Nine nights he sat at her bedside. On the tenth she was gone. They say he stood at the window until dawn and then said only: "There will be no more dusk in Vael. I will see to it."'],
      cloister: ['Of the Cloister', 'At Glimmermere the dead of the Aurel were sung across the water. Not to anywhere. Only across. The cantors held that grief is a river: you do not dam it. You learn the crossing.'],
      everlamp: ['Annal: The Everlamp', 'A lamp to hold the whole of the day. The Keepers warned him: a lamp burns only what it is given, and no one may give for another. He answered that a king gives for everyone. That is what a king is for.'],
      maris: ['Keeper Maris, her last entry', 'He has asked us for the Fourth Word. We told him the truth: it cannot be taught to one who is still holding on. He believes we are hiding it from him.'],
      night: ['Annal, unfinished', 'He lit it at dusk, singing. We felt it take: first the warmth from our hands, then the names from our mouths. Ilven is writing this because I can no longer remember how to hold the'],
      three: ['Of the Three Lamps', 'We could not undo it. We could only finish what he would not begin. Three lamps, lit in order: one to remember her, one to mourn her, one to let her go. A funeral held open like a door, until someone walks through.'],
      gate: ['Gate of Solenne', 'Traveller: the King within is not wicked. He is a father standing at a window. Be gentle. Be quick.'],
      child: ['Scratched low on the wall, in a child\'s hand', 'hush now little flame\nthe sun has gone to bed\n(the rest is worn away by a thousand years of someone\'s thumb)'],
    },
    LORE_ORDER: ['hush', 'keepers', 'milestone', 'lumen', 'athenaeum', 'words', 'auren', 'fever', 'vow', 'cloister', 'everlamp', 'maris', 'night', 'three', 'gate', 'child'],

    TALK: {
      maren: {
        dusk: [['Square first, then the river road, then the gate. The gate last, always: so the road sees the village lit behind you.'], ['Off you go. I will be along once my knees and I have finished negotiating.']],
        dawn: [['Sixty years I have lit those lamps and never once seen them look small. Look at that sky, Wren.', 'You were not the last after all. I am glad. It is a poor trade that ends with its best apprentice.']],
      },
      maren_bed: {
        night1: [['{dim}(Maren sleeps without dreaming. Her hands are cold, but not as cold as they were.)', '@Wick|Her little light is still in there. Stubborn. I like her.']],
        night2: [['{dim}(On the sill someone has left a bowl of soup, long gone cold. Bram\'s doing.)', '@Wick|When I hum, her breathing follows. I do not know why I know that tune.']],
        night3: [['{dim}(A lamp burns by the bed. Half the village has taken a turn keeping it.)', '@Wick|Hold on, old one. We are nearly at the end of the night.']],
      },
      bram: {
        dusk: [['Wren! The round is yours tonight, I hear. So Maren\'s knees finally won the argument.', 'Mind the gate lamp. It has been sulking all week. Takes three tries to catch.']],
        night1: [['They carried Maren past my door. I have sent soup. It is what I do when I do not know what to do.']],
        night2: [['Half the valley is in here tonight and nobody is ordering. They only want to sit where it is bright. I have never been prouder of a room.']],
        night3: [['Storm coming down off Windscar. And you are going UP into it. Of course you are. Eat something first.']],
        dawn: [['Would you look at that sky. First round is on the house. Every round is on the house.']],
      },
      fenn: {
        dusk: [['Evening. I have a tune older than the road. No words left on it: they wore off, like a doorstep.', '\u266a \u2026hm-hm, hmm. Hm-hm, hmm\u2026']],
        night1: [['Funny thing. Since the lamps flickered I cannot stop playing the old one. The hands just go there.']],
        night2: [['A lullaby, you reckon? \u2026Aye. That would fit. You only ever hum the ones somebody sang to you.']],
        night3: [['I will play until the lamps come back or my fingers go. Whichever is first.']],
        dawn: [['The words came back to me this morning. All of them, like they had only stepped out.', '\u266a Hush now, little flame, the sun has gone to bed\u2026']],
      },
      corvin: {
        dusk: [['Ah, the apprentice. Did you know the Aurel wrote "lamplighter" and "guest" with the same glyph? One who is expected.'], ['The stele beneath the aqueduct is original. Read it. Reading keeps stones honest.']],
        night1: [['The verse again: "Three lamps keep the Hollow Crown: one to remember, one to mourn, one to let go." The first stands in the Athenaeum. East, through Mossgate.'], ['Your\u2026 spark. Might I examine\u2014 no. No, it is glaring at me. Forgive me.', '@Wick|I am not a "specimen". I am a PERSON. Probably.']],
        night2: [['Rime! The Word of Stillness. I have read about it my entire life and you simply have it, in your pocket.', 'The mere-bridge has been out for years. I suspect that will no longer trouble you. The Cloister lies west, across the water.']],
        night3: [['Gale. The Breath. Wren\u2026 the ravine north of the aqueduct. No one has crossed to Windscar in living memory, and Solenne is up there.', 'Be\u2014 no, you will not be careful. Be quick, then.']],
        dawn: [['I am going to have to rewrite everything. EVERYTHING. I have never been so happy.']],
      },
      pell: {
        dusk: [['Wren! Wren! Can I carry the taper? Just to the corner? I will hold it with BOTH hands!'], ['When I am big I am going to be a lamplighter. Maren says first I have to be able to reach the lamp.']],
        night1: [['Is Maren going to wake up?', '\u2026You will fix it. You fix all the lamps.']],
        night2: [['I stayed up. I am guarding the square lamp. It has not gone out once. I have been REALLY looking at it.']],
        night3: [['I am not scared. I am not.', '\u2026Can your fire-friend stay a bit?', '@Wick|\u2026I like this one.']],
        dawn: [['WREN! The sky! Will you teach me? I can nearly reach!']],
      },
      hesper: {
        dusk: [['That snuffer of Maren\'s is good steel under the soot. Bring it by when you have the coin and I will put a proper edge on it.']],
        night1: [['Gloam in the square. Never thought I would see it. Iron will not hold it, you know. Only light.', 'So I have stopped making nails and started making lanterns.']],
        dawn: [['I am keeping the forge lit anyway. Habit. Good habit.']],
      },
      garrick: {
        dusk: [['Evening, Wren. The woods are restless. That gate lamp is all that stands between us and a long dark road, so \u2014 no pressure.']],
        night1: [['I froze. Thirty years on this gate, and I froze.', 'You did not. Go on through. I will hold here. Properly, this time.']],
        night2: [['The lamps on the Mossgate road are burning again. Your doing? There are hunters on the path. First time in years.']],
        night3: [['Whatever is up on Windscar knows you are coming. The dark is all leaning one way tonight.']],
        dawn: [['Thirty years I have watched this road for what might come out of the woods. I never once thought it would be morning.']],
      },
      odette: {
        dusk: [['Sunpetals close at dusk, dear. Sensible flowers. They know when to rest.'], ['Tell Maren her knee-salve is ready. She will pretend she does not need it.']],
        night1: [['I have sat with Maren. The Gloam does not hurt them, you know. It only\u2026 borrows. That is the cruelty of it: it is not cruel at all.']],
        night3: [['The petals have all turned toward the mountain tonight. In the dark. I have never seen that.']],
        dawn: [['Every one of them open. Every single one.']],
      },
      tam: {
        dusk: [['Cabbages do not care what night it is. That is what I like about cabbages.']],
        night1: [['The soil has gone grey along the east fence. Not dry. Grey. As if the colour walked out of it.']],
        night2: [['\u2026It is coming back. The colour. Ever since you went into those woods.']],
        night3: [['"Storm on the Heights, bring the washing in," I says to Edda. "What washing," she says, "the world is ending." Still. Principle of the thing.']],
        dawn: [['Look at that. Not a cabbage out of place.']],
      },
      edda: {
        dusk: [['Longest Night supper is at the Moth. Bram is doing the pie. You will come, after your round?']],
        night1: [['We lit every candle in the house. All of them. I counted thirty-one.']],
        night2: [['I keep thinking of all those lamps on all those roads, and one person walking between them.', '\u2026Have you eaten?']],
        dawn: [['I am going to sleep for a week. Right after I have looked at this for a while.']],
      },
      peddler: {
        dusk: [['Lamp-oil, wick-cord, needles, buttons! \u2026No? Suit yourself. I am away east at first light. If the road is still there.']],
        night1: [['Forty years I have been up and down this valley. There used to be a lit lamp every mile. Now you can walk to Glimmermere and count them on one hand.']],
        dawn: [['I will be honest: I only stayed because I was too frightened to leave. Best decision I ever made.']],
      },
      ysa: {
        night1: [['Nothing is biting. Fish know when the water is listening.']],
        night2: [['You walked across. On the WATER. \u2026I am going to sit down.'], ['The Cloister? Out past the reeds. We do not fish there. Some nights the bells ring under the water. Nobody rings them.']],
        night3: [['They have stopped. The bells. First quiet night on this lake since I was a girl.', '\u2026I think I miss them.']],
        dawn: [['Mist is lifting. You can see clear to the far shore. I had forgotten there was one.']],
      },
    },

    KNOCK: {
      tam: ['{dim}(A dog barks once, thoughtfully.)', '{dim}(From inside, Tam\'s voice:) "If that is the Gloam, we are out!"'],
      smithy: ['{dim}(The forge ticks as it cools.)'],
      slate: ['{dim}(Through the shutter, a child is counting candles.) "\u2026twenty-nine, thirty, thirty-one."'],
      odette: ['{dim}(It smells of drying herbs. A note on the door:) "IN THE GARDEN. WHERE ELSE."'],
    },

    when(cond, gen) {
      story.watchers.push({ cond, gen });
    },
    tick() {
      if (!story.watchers.length || G.script.busy || G.game.mode !== 'play') return;
      for (let i = 0; i < story.watchers.length; i++) {
        const w = story.watchers[i];
        if (w.cond()) {
          story.watchers.splice(i, 1);
          G.script.run(w.gen);
          return;
        }
      }
    },

    simple(who, text) {
      return function* (S) {
        yield S.say(who, text, who ? undefined : { portrait: false });
      };
    },

    // Lines starting with "@Name|" are spoken by someone else (usually Wick butting in).
    *lines(S, who, list) {
      for (const raw of list) {
        let speaker = who;
        let text = raw;
        if (raw[0] === '@') {
          const k = raw.indexOf('|');
          speaker = raw.slice(1, k);
          text = raw.slice(k + 1);
          if (speaker === 'Wick' && !G.flag('wick')) continue;
          const w = G.world.find((e) => e.type === 'wick');
          if (w) w.speak = 3;
        } else if (raw[0] === '{') speaker = null;
        yield S.say(speaker, text, speaker ? undefined : { portrait: false });
      }
    },

    talk(npc) {
      const id = npc.id;
      const handler = story.special[id];
      if (handler) {
        const g = handler(npc);
        if (g) return g;
      }
      return function* (S) {
        const table = story.TALK[id] || {};
        const order = ['dawn', 'night3', 'night2', 'night1', 'dusk'];
        let ph = story.phase();
        let sets = table[ph];
        for (let i = order.indexOf(ph); !sets && i < order.length; i++) sets = table[order[i]];
        if (!sets) sets = [['\u2026']];
        const key = 'talk:' + id + ':' + ph;
        const n = G.state.flags[key] || 0;
        G.state.flags[key] = n + 1;
        yield* story.lines(S, story.names[id] || npc.name || '', sets[n % sets.length]);
      };
    },

    special: {
      bram(npc) {
        if (!G.flag('wick')) return null;
        return function* (S) {
          const table = story.TALK.bram;
          const ph = story.phase();
          yield* story.lines(S, 'Bram', (table[ph] || table.night1)[0]);
          const pick = yield S.ask('Bram', 'What will it be?', ['Sunpetal tonic  (30 glints)', 'A bowl of soup  (5 glints)', 'Nothing, thanks']);
          if (pick === 0) {
            if (G.state.tonics >= 3) yield S.say('Bram', 'You are carrying three already. Any more and you will slosh.');
            else if (G.state.glints < 30) yield S.say('Bram', 'Thirty glints, Wren. I would give it to you, but Odette charges ME.');
            else {
              G.state.glints -= 30;
              G.state.tonics++;
              yield* S.give(G.spr.fx.tonic, 'SUNPETAL TONIC', 'Brewed at noon, when the petals are widest. If your light gutters, it will catch you once.');
            }
          } else if (pick === 1) {
            if (G.state.glints < 5) yield S.say('Bram', '\u2026Sit down. It is on the house. Do not tell anyone.');
            else G.state.glints -= 5;
            G.player.heal(99);
            sfx('heal');
            yield S.say(null, 'Barley, leeks, and something Bram refuses to name. You feel entirely restored.', { portrait: false });
          }
        };
      },
      hesper() {
        if (!G.flag('wick') || G.state.sword >= 2 || G.flag('dawn')) return null;
        return function* (S) {
          yield S.say('Hesper', 'Give me that snuffer and an hour. A hundred and twenty glints and it will cut the dark like bread.');
          const pick = yield S.ask('Hesper', 'Well?', ['Temper the blade  (120 glints)', 'Not yet']);
          if (pick !== 0) return;
          if (G.state.glints < 120) {
            yield S.say('Hesper', 'You are short. I am not a charity, I am a blacksmith. Come back with the coin.');
            return;
          }
          G.state.glints -= 120;
          G.state.sword = 2;
          yield S.fade(true);
          sfx('clang');
          yield 0.5;
          sfx('clang', { pitch: 1.2 });
          yield 0.5;
          yield S.fade(false);
          yield* S.give(G.spr.fx.sword[6], 'TEMPERED SNUFFER', 'Two hundred years of soot, gone. The edge hums a little when you swing it. Your blade strikes twice as hard.');
        };
      },
      odette() {
        if (story.phase() !== 'night2' || G.flag('gift:odette')) return null;
        return function* (S) {
          yield S.say('Odette', 'You have that look Maren used to get before a long round. Here.');
          G.setFlag('gift:odette');
          G.state.tonics = Math.min(3, G.state.tonics + 1);
          yield* S.give(G.spr.fx.tonic, 'SUNPETAL TONIC', 'Brewed at noon. "It remembers daylight for you," Odette says.');
        };
      },
      peddler() {
        if (!G.flag('wick') || G.flag('buy:vessel') || G.flag('dawn')) return null;
        return function* (S) {
          yield S.say('Peddler', 'Now THIS I have carried since Solenne-side. Aurel glass. Holds light the way a jug holds water. Ninety glints.');
          const pick = yield S.ask('Peddler', 'Interested?', ['Buy the vessel  (90 glints)', 'Maybe later']);
          if (pick !== 0) return;
          if (G.state.glints < 90) {
            yield S.say('Peddler', 'Ninety. I can count, friend. It is most of what I do.');
            return;
          }
          G.state.glints -= 90;
          G.setFlag('buy:vessel');
          G.state.lumenMax += 2;
          G.state.lumen = G.state.lumenMax;
          yield* S.give(G.spr.fx.vessel, 'LUMEN VESSEL', 'A bulb of Aurel glass, warm to the touch. You can hold more Lumen.', 'heartup');
        };
      },
    },

    knock(id) {
      return function* (S) {
        const list = story.KNOCK[id] || ['{dim}(No answer.)'];
        const key = 'knock:' + id;
        const n = G.state.flags[key] || 0;
        G.state.flags[key] = n + 1;
        yield S.say(null, list[n % list.length], { portrait: false });
      };
    },

    readLore(id, fresh) {
      return function* (S) {
        const [title, text] = story.LORE[id];
        if (fresh) sfx('secret', { vol: 0.5 });
        yield S.say(null, '{gold}' + title + '{/}\n' + text, { portrait: false });
        if (fresh) {
          const n = Object.keys(G.state.lore).length;
          G.toast('Recorded in the journal  (' + n + ' of ' + story.LORE_ORDER.length + ')');
        }
      };
    },

    loot(spec) {
      return function* (S) {
        const [kind, arg] = spec.split(':');
        const st = G.state;
        yield 0.35;
        if (kind === 'glints') {
          st.glints += +arg;
          yield* S.give(G.spr.fx.coin[0], arg + ' GLINTS', 'Aurel coin. Each one holds a mote of someone\'s afternoon, long ago.');
        } else if (kind === 'heart') {
          st.hearts++;
          st.hp = st.hearts * 2;
          yield* S.give(G.spr.fx.heartBig, 'HEARTH-EMBER', 'A coal that never cools. You tuck it under your scarf. Your heart can bear more.', 'heartup');
        } else if (kind === 'vessel') {
          st.lumenMax += 2;
          st.lumen = st.lumenMax;
          yield* S.give(G.spr.fx.vessel, 'LUMEN VESSEL', 'A bulb of Aurel glass, warm to the touch. You can hold more Lumen.', 'heartup');
        } else if (kind === 'key') {
          const k = G.world.def.keyring || G.world.id;
          st.keys[k] = (st.keys[k] || 0) + 1;
          yield* S.give(G.spr.fx.key, 'SMALL KEY', 'Brass, and older than the door it opens.');
        } else if (kind === 'tonic') {
          st.tonics = Math.min(3, st.tonics + 1);
          yield* S.give(G.spr.fx.tonic, 'SUNPETAL TONIC', 'If your light gutters, it will catch you once.');
        } else if (kind === 'lore') {
          st.lore[arg] = 1;
          yield* S.give(G.spr.fx.tablet, 'A FRAGMENT OF THE ANNALS', story.LORE[arg][0] + '. Recorded in the journal.');
        }
      };
    },

    blocked(need) {
      return function* (S) {
        if (need === 'gatelit') {
          if (!G.flag('taper')) yield S.say(null, 'The road east is no place to go empty-handed.', { portrait: false });
          else if (G.flag('wick')) yield S.say('Wick', 'Not THAT way! The gate-lamp, tall one. Light it first!');
          else yield S.say('Garrick', 'Not past the gate without the gate-lamp lit, Wren. Maren\'s rule, not mine.');
        } else if (need === 'ward1' && G.flag('wick')) {
          yield S.say('Wick', 'Not this road. Not yet. There is a great lamp still dark behind us, in the Athenaeum. I can feel it, like a draught.');
          yield S.say('Wick', 'A round is walked one lamp at a time. East first.');
        } else if (need === 'ward2' && G.flag('wick')) {
          yield S.say('Wick', G.flag('ward1') ? 'The mountain will keep. The second lamp is across the Glimmermere, west over the river. One at a time, tall one.' : 'The mountain will keep. The first lamp is east, in the Athenaeum. One at a time, tall one.');
        } else yield S.say(null, 'Not yet.', { portrait: false });
      };
    },

    sleep() {
      return function* (S) {
        if (!G.flag('wick')) {
          yield S.say(null, 'Your bed. It is not time for it. There are lamps to light.', { portrait: false });
          return;
        }
        yield S.say('Wick', 'Sleep? NOW? \u2026Fine. A minute. I will keep watch. I am very good at being awake.');
        yield S.fade(true);
        G.player.heal(99);
        G.state.lumen = G.state.lumenMax;
        G.state.respawn = { map: G.world.id, x: Math.round(G.player.x), y: Math.round(G.player.y) };
        yield 0.8;
        sfx('heal');
        yield S.fade(false);
        G.game.save();
      };
    },

    // Everything the prologue needs to remember lives in flags, so that a fall, a detour indoors or a closed tab
    // in the middle of it leaves the night where it was instead of stranding it.
    onMap(id) {
      story.watchers.length = 0; // they were watching things on the map that has just been left
      if (id !== 'hearthmere') return;
      if (G.flag('ambush') && !G.flag('wick')) G.setFlag('ambush', false); // the gate is quiet again until the lamp is tried
      else if (G.flag('wick') && !G.flag('gatelit')) story.stageGate();
    },
    // Wick is awake and the gate lamp is still dark: the Gloam stands in the gateway and Maren lies where she fell.
    stageGate() {
      const w = G.world;
      const lamp = w.byId('h3');
      const brute = G.spawnEnemy('brute', 56 * 16, 19 * 16 + 14, { group: 'brute', held: true });
      brute.auto = { x: 54 * 16, y: 19 * 16 + 14, speed: 3 };
      const maren = w.add(G.things.npc({ id: 'maren', cx: 0, cy: 0 }, w));
      maren.x = lamp.x + 12;
      maren.y = lamp.y + 14;
      story.fell(maren);
      w.ambientOverride = [70, 64, 110];
      if (G.weather) G.weather.set(null);
      if (G.audio && G.audio.music) G.audio.music('boss');
      G.toast('Face the East Gate lamp and cast Kindle with ' + G.input.label('magic') + '.');
    },
    fell(maren) {
      maren.fallen = true;
      maren.solid = false;
      maren.prompt = null;
      maren.draw = function (ctx) {
        const spr = G.spr.npc.maren.blink;
        ctx.save();
        ctx.translate(Math.round(this.x), Math.round(this.y - 4));
        ctx.rotate(Math.PI / 2);
        ctx.drawImage(spr, -12, -9);
        ctx.restore();
      };
    },
    onLamp(lamp) {
      if (lamp.story === 'h1' || lamp.story === 'h2') {
        const both = G.state.lamps.h1 && G.state.lamps.h2;
        G.toast(both ? 'Two lit. One left: the East Gate.' : 'The lamp catches. One of three.');
      } else if (lamp.story === 'h3') {
        if (G.flag('wick') && !G.flag('gatelit')) G.script.run(story.scripts.ambush3);
      } else if (!G.flag('hint:rest')) {
        G.setFlag('hint:rest');
        G.toast('A lamp you have lit is where you wake if you fall. Rest at it to heal and save.');
      }
    },
    lampGate(lamp) {
      if (lamp.story !== 'h3' || G.flag('wick')) return true;
      if (!(G.state.lamps.h1 && G.state.lamps.h2)) {
        G.script.run(story.simple(null, 'Maren always lights the gate last. "So the road sees the village lit behind you."'));
        return false;
      }
      if (!G.flag('ambush')) G.script.run(story.scripts.ambush);
      return false;
    },
    zone(id, z) {
      const fn = story.scripts[id];
      if (fn) G.script.run(fn);
      else if (z && z.dead === undefined) return;
    },

    begin() {
      G.script.run(story.scripts.opening);
    },

    scripts: {},
  });

  // ---------------------------------------------------------------- prologue
  const mix = (a, b, t) => [Math.round(U.lerp(a[0], b[0], t)), Math.round(U.lerp(a[1], b[1], t)), Math.round(U.lerp(a[2], b[2], t))];

  story.scripts.opening = function* (S) {
    G.setFlag('intro');
    G.game.hideHud = true;
    yield 1.0;
    yield S.say('Maren', 'There you are, Wren. Dusk is nearly on us, and my knees have filed a formal complaint.');
    yield S.say('Maren', 'So tonight the round is yours. All three lamps: the square, the river road, the east gate.');
    yield S.say('Maren', 'It is the Longest Night. If ever there were a night to keep them burning, this is the one.');
    yield* S.give(G.spr.lantern, 'LAMPLIGHTER\'S TAPER', 'A brass pole with a hooded wick. It has lit the lamps of Hearthmere for two hundred years.');
    yield S.say('Maren', 'And take the snuffer-blade down off its hook. Not for the lamps. For the road between them.');
    yield* S.give(G.spr.fx.sword[6], 'OLD SNUFFER', 'Half tool, half short sword. Maren swears she has only ever used it on brambles.');
    yield S.say('Maren', 'You know what we say. We do not fight the night. We keep a light\u2014');
    yield S.say('Maren', '\u2014so no one walks it alone. Good. Go on, then. I will be right behind you. Eventually.');
    G.setFlag('taper');
    G.game.hideHud = false;
    G.toast('Move with ' + G.input.hint('move') + '.  ' + G.input.label('act') + ': talk, read, light lamps.');
  };

  story.scripts.ambush = function* (S) {
    const w = G.world;
    const p = G.player;
    const base = w.ambient();
    G.setFlag('ambush');
    sfx('no_lumen');
    yield 0.5;
    yield S.say(null, 'You raise the taper. The flame leans away from the lamp, gutters, and goes out.', { portrait: false });
    S.music(null, { fade: 2 });
    if (G.audio && G.audio.ambience) G.audio.ambience(null);
    for (let i = 0; i <= 24; i++) {
      w.ambientOverride = mix(base, [70, 64, 110], i / 24);
      yield 0.04;
    }
    G.weather.set(null);
    yield 0.4;
    yield S.say('Garrick', 'Wren. Step back from the gate.');
    yield S.say('Garrick', 'The crickets have stopped.');
    yield S.shake(3);
    sfx('boss_roar', { pitch: 1.5, vol: 0.5 });
    const gy = Math.round(p.y / 16);
    for (let i = 0; i < 3; i++) {
      const e = G.spawnEnemy('gloamling', 58 * 16 + 8 - i * 6, (19 + (i % 2)) * 16 + 10, { group: 'ambush' });
      G.fx.gloam(e.x, e.y - 6, 10);
    }
    void gy;
    yield 0.7;
    yield S.say('Garrick', 'GLOAM! Inside the lamplight? It never comes this close\u2014 Wren, your blade!');
    S.music('boss');
    G.toast('Swing the snuffer-blade with ' + G.input.label('act') + '.  ' + G.input.label('roll') + ' to roll clear.');
    story.when(() => !w.find((e) => e.type === 'enemy' && e.group === 'ambush'), story.scripts.ambush2);
  };

  story.scripts.ambush2 = function* (S) {
    const w = G.world;
    const p = G.player;
    yield 0.7;
    yield S.say('Garrick', 'Is that all of\u2014');
    yield S.shake(5);
    sfx('boss_roar', { vol: 0.8 });
    const brute = G.spawnEnemy('brute', 58 * 16, 19 * 16 + 14, { group: 'brute', held: true });
    G.fx.gloam(brute.x, brute.y - 12, 30);
    brute.auto = { x: 55 * 16, y: 19 * 16 + 14, speed: 14 };
    yield 1.6;
    yield S.say(null, 'It pours through the gate like spilled ink, and it keeps pouring.', { portrait: false });
    let maren = w.find((e) => e.type === 'npc' && e.id === 'maren');
    if (!maren) maren = w.add(G.things.npc({ id: 'maren', cx: 47, cy: 19 }, w));
    maren.turned = false;
    yield S.walk(maren, p.x + 14, p.y - 2, 90);
    maren.dir = 'right';
    yield S.say('Maren', 'WREN! Behind me. Now.');
    yield S.flash('au4', 0.9);
    sfx('lamp');
    G.fx.ring(maren.x, maren.y - 14, { r0: 4, r1: 60, life: 0.6, cols: ['wh0', 'au4', 'au3'], layer: 'glow', thick: 2, light: { r: 96, c: 'gold' } });
    brute.auto = { x: 57 * 16, y: 19 * 16 + 14, speed: 60 };
    yield 0.8;
    yield S.say('Maren', 'Two hundred years this lamp has burned. You do NOT get to\u2014');
    yield S.shake(6);
    yield S.flash('vi3', 0.7);
    sfx('hurt', { pitch: 0.7 });
    G.fx.gloam(maren.x, maren.y - 10, 24);
    story.fell(maren);
    yield 1.0;
    yield S.say(null, 'Maren folds. Her lantern rolls across the cobbles and comes to rest against your boot.', { portrait: false });
    yield S.say(null, 'Inside the glass, something small and furious wakes up.', { portrait: false });
    G.setFlag('wick');
    const wick = w.add(G.makeWick());
    wick.x = p.x;
    wick.y = p.y + 4;
    G.fx.sparkle(p.x, p.y - 10, 24);
    sfx('brazier');
    yield 0.8;
    wick.speak = 20;
    yield S.say('Wick', '\u2026Oh! Oh, it is DARK. Who let it get this dark?');
    yield S.say('Wick', 'You. Tall one. You smell of lamp-oil and worry. You are a lamplighter.');
    yield S.say('Wick', 'Good. Then hold me up and say it with me. It is the first word. EVERYONE knows the first word.');
    G.state.glyphs.push('kindle');
    G.state.glyph = 'kindle';
    G.state.lumen = G.state.lumenMax;
    G.setFlag('kindle');
    yield* S.give(G.spr.ui.glyph.kindle, 'KINDLE', 'The first glyph: a bolt of living flame. Cast it with ' + G.input.label('magic') + '. It draws on your Lumen, which returns with rest and with every blow you land.', 'glyph');
    yield S.say('Wick', 'The gate-lamp! That thing cannot abide a lit lamp. Go on \u2014 KINDLE it!');
    wick.speak = 0;
    G.toast('Face the East Gate lamp and cast Kindle with ' + G.input.label('magic') + '.');
    brute.auto = { x: 54 * 16, y: 19 * 16 + 14, speed: 3 };
  };

  story.scripts.ambush3 = function* (S) {
    const w = G.world;
    G.setFlag('gatelit');
    yield S.flash('au4', 1);
    yield S.shake(5);
    sfx('wardlamp');
    const lamp = w.byId('h3');
    for (let i = 0; i < 3; i++) G.fx.ring(lamp.x, lamp.y - 26, { r0: 4, r1: 70 + i * 30, life: 0.7 + i * 0.15, cols: ['wh0', 'au4', 'au3', 'au2'], layer: 'glow', thick: 2, light: { r: 120, c: 'gold' } });
    w.each('enemy', (e) => e.die && e.die(true));
    S.music(null, { fade: 1.5 });
    const from = w.ambientOverride || w.ambient();
    w.ambientOverride = null;
    const to = w.ambient();
    for (let i = 0; i <= 20; i++) {
      w.ambientOverride = mix(from, to, i / 20);
      yield 0.05;
    }
    w.ambientOverride = null;
    yield 0.6;
    const wick = w.find((e) => e.type === 'wick');
    if (wick) wick.speak = 6;
    yield S.say('Wick', 'HA! That is how it is DONE!');
    yield S.say('Wick', '\u2026Tall one. Why is the old one lying down? Why is she not getting up?');
    yield S.fade(true);
    yield 0.6;
    yield S.travel('lamphouse', { link: '@' });
    S.music('memory');
    G.player.dir = 'left';
    yield 0.8;
    yield S.say('Corvin', 'She breathes. But there is no dreaming in her. I have read of this: "Gloam-touched". The lamp inside a person, turned down to almost nothing.');
    yield S.say('Wick', 'I can hear it. Hers. It is tiny, but it is not out.');
    yield S.say('Wick', '\u2026Things that are not out can be lit again. That is the whole job, is it not?');
    yield S.say('Corvin', 'There is a lamplighter\'s verse, older than the village. "Three lamps keep the Hollow Crown: one to remember, one to mourn, one to let go."');
    yield S.say('Corvin', 'The Wardlamps. If the Gloam walks in Hearthmere, they are failing. The nearest stands in the Rootbound Athenaeum, east through Mossgate Woods.');
    yield S.say('Wick', 'Then that is where we are going. I do not remember who I am, tall one, but I remember what lamps are FOR.');
    yield S.say('Wick', 'I am Wick. Probably. It is what it says on the lantern. You be the legs. I will be the light.');
    G.state.respawn = { map: 'lamphouse', link: '@' };
    G.state.hp = G.state.hearts * 2;
    G.game.save();
    S.music('hearthmere');
    G.toast('Wick lights your way. East, through the gate, to Mossgate Woods.');
  };
})();
