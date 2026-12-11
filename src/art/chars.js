(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const Pix = G.Pix;

  // Characters are paper dolls: a 13-row head (2 hat rows + 11 face rows) over a 9-row body, on an 18x25 cell.
  // Interiors are hand-pixelled; the ink outline is generated, so every villager shares one silhouette language.
  const CW = 18;
  const CH = 25;
  const HEAD_Y = 1;
  const BODY_Y = 14;

  const HEAD = {
    wren: {
      down: [
        '.........h......',
        '........hH......',
        '.....hHHhhh.....',
        '...hHHHhhhhhh...',
        '..hhHHhhhhhhhh..',
        '..hhhhhhhhhhhh..',
        '..hhhhhhhhhhhh..',
        '..hdhhdhhhdhhd..',
        '..hshssshssshh..',
        '..hssessssessh..',
        '..dssEssssEssd..',
        '...sspsssspsS...',
        '....ssssssss....',
      ],
      up: [
        '.........h......',
        '........hH......',
        '.....hHHhhh.....',
        '...hHHHhhhhhh...',
        '..hhHHhhhhhhhh..',
        '..hhhhhhhhhhhh..',
        '..hhhhhhhhhhhh..',
        '..hhhhhhhhhhhh..',
        '..hhhhhhhhhhhh..',
        '..hdhhhdhhhdhh..',
        '..dhhdhhhdhhhd..',
        '...dddhhdhddd...',
        '....dddddddd....',
      ],
      side: [
        '.........h......',
        '........hH......',
        '.....hHHhhh.....',
        '...hHHHhhhhhh...',
        '..hhHHhhhhhhhh..',
        '..hhhhhhhhhhhh..',
        '..hhhhhhhhhhhh..',
        '..hhhhhhhhdhhh..',
        '..hhhhhhdsshss..',
        '..hhhhhhdssses..',
        '..dhhhhhdsssEs..',
        '...dhhhdSsspss..',
        '....ddhdSssss...',
      ],
    },
    maren: {
      down: [
        '......gGGg......',
        '.....gGGGgq.....',
        '.....ggGGgq.....',
        '...gGGGggggqq...',
        '..ggGGgggggggq..',
        '..gggggggggggq..',
        '..ggggssssgggq..',
        '..gssssssssssq..',
        '..gsqqssssqqsq..',
        '..gssEssssEssq..',
        '..qsSsssssssSq..',
        '...sspsSSspsS...',
        '....sssssssS....',
      ],
    },
    bram: {
      down: [
        '................',
        '................',
        '.....ssssss.....',
        '...ssssssssss...',
        '..bssssssssssb..',
        '..bssssssssssb..',
        '..bbssssssssbb..',
        '..bssessssessb..',
        '..bssEssssEssb..',
        '..bsspsssspssb..',
        '..bbBbbbbbbBbb..',
        '...bbbBnnBbbb...',
        '....bbbbbbbb....',
      ],
    },
    corvin: {
      down: [
        '................',
        '................',
        '.....hHHhhh.....',
        '...hHHHhhhhhh...',
        '..hhHHhhhhhhhh..',
        '..hhhhhhhhhhhh..',
        '..hhhhsssshhhh..',
        '..hhssssssssdh..',
        '..hsoEoggoEosh..',
        '..dsooossooosd..',
        '..dsssssssssSd..',
        '..dssssSSsssSd..',
        '..ddsssssssSdd..',
      ],
    },
    hesper: {
      down: [
        '................',
        '.............rr.',
        '.....rRRrrr.rr..',
        '...rRRRrrrrrrr..',
        '..rrRRrrrrrrrr..',
        '..rrrrrrrrrrrr..',
        '..hrrrrrrrrrrh..',
        '..hssssssssssh..',
        '..hsnnssssnnsh..',
        '..hssessssesSh..',
        '..hssEssssEsSh..',
        '...sssSSSsssS...',
        '....sssssssS....',
      ],
    },
    ysa: {
      down: [
        '................',
        '................',
        '.....yYYyyy.....',
        '....yYYYyyyy....',
        '....yyyyyyyy....',
        '....rrrrrrrr....',
        'yyYYYyyyyyyyyyyy',
        '.nnnnnnnnnnnnnn.',
        '..hssssssssssh..',
        '..hssessssessh..',
        '..hssEssssEsSh..',
        '...sspsssspsS...',
        '....sssssssS....',
      ],
    },
    garrick: {
      down: [
        '................',
        '................',
        '.....gGGggg.....',
        '...gGGGgggggg...',
        '..ggGGgggggggg..',
        '..gggggggggggg..',
        '..ggqqqqqqqqgg..',
        '..gqssssssssqg..',
        '..gqnnssssnnqg..',
        '..gqsEssssEsqg..',
        '..gqssssssssqg..',
        '..ggSSsSSsSSgg..',
        '...ggSSSSSSgg...',
      ],
    },
    hollow: {
      down: [
        '.......vv.......',
        '......vVVv......',
        '.....mMMmmm.....',
        '...mMMMmmmmmm...',
        '..mmMMmmmmmmmm..',
        '..mmmmmmmmmmmm..',
        '..mggggggggggm..',
        '..mnnnnnnnnnnm..',
        '..mnnwnnnnwnnm..',
        '..mnnnnnnnnnnm..',
        '..mmmnnnnnnmmm..',
        '...mmmmnnmmmm...',
        '....mmmmmmmm....',
      ],
      side: [
        '.......vv.......',
        '......vVVv......',
        '.....mMMmmm.....',
        '...mMMMmmmmmm...',
        '..mmMMmmmmmmmm..',
        '..mmmmmmmmmmmm..',
        '..mmmmmmgggggg..',
        '..mmmmmmnnnnnn..',
        '..mmmmmmnnnwnn..',
        '..mmmmmmnnnnnn..',
        '..mmmmmmmnnnnm..',
        '...mmmmmmmmmm...',
        '....mmmmmmmm....',
      ],
    },
    odette: {
      down: [
        '................',
        '................',
        '.....rRRrrr.....',
        '...rRRRrrrrrr...',
        '..rrRRrrrrrrrr..',
        '..rrrrrrrrrrrr..',
        '..rwwwwwwwwwwr..',
        '..rwsssssssswr..',
        '..rsWWssssWWsr..',
        '..rssEssssEssr..',
        '..rsSsssssssSr..',
        '..rrspsSSspsrr..',
        '...rrrssssrrr...',
      ],
    },
  };

  const BODY = {
    tunic: {
      down: [
        '....aaaaaaaa....',
        '...cCaaaaaaCc...',
        '...ccttttaAcc...',
        '...cxttttaAxc...',
        '...sxTtttTAxs...',
        '....xBBBBBBx....',
        '.....llkkll.....',
        '.....llkkll.....',
        '....bbbkkbbb....',
      ],
      downStep: [
        '....aaaaaaaa....',
        '...cCaaaaaaCc...',
        '...ccttttaAcc...',
        '...cxttttaAxs...',
        '...sxTtttTAx....',
        '....xBBBBBBx....',
        '.....llkkll.....',
        '.....llkkbb.....',
        '....bbb.........',
      ],
      up: [
        '....aaaaaaaa....',
        '...cCaaaaaaCc...',
        '...ccccaAcccc...',
        '...cxccaAccxc...',
        '...sxcccAccxs...',
        '....xxxxxxxx....',
        '.....llkkll.....',
        '.....llkkll.....',
        '....bbbkkbbb....',
      ],
      upStep: [
        '....aaaaaaaa....',
        '...cCaaaaaaCc...',
        '...ccccaAcccc...',
        '...sxccaAccxc...',
        '....xcccAccxs...',
        '....xxxxxxxx....',
        '.....llkkll.....',
        '.....bbkkll.....',
        '.........bbb....',
      ],
      side: [
        '..aaaaaaaaa.....',
        '.aAAccCaaat.....',
        '.A..cccCCtt.....',
        '....cxcCCtt.....',
        '....cxxsstT.....',
        '.....xxBBBB.....',
        '.......lll......',
        '.......lll......',
        '.......bbbb.....',
      ],
      sideStep: [
        '.aaaaaaaaaa.....',
        'aA..ccCaaat.....',
        '....cccCCCt.....',
        '....cxctCCs.....',
        '....cxxtttT.....',
        '.....xxBBBB.....',
        '......llkll.....',
        '.....bb...ll....',
        '..........bbb...',
      ],
      raise: [
        '....aaaaaaaa....',
        '...cCaaaaaaCc...',
        '...ccttttaAcc...',
        '....xttttaAx....',
        '....xTtttTAx....',
        '....xBBBBBBx....',
        '.....llkkll.....',
        '.....llkkll.....',
        '....bbbkkbbb....',
      ],
    },
    robe: {
      down: [
        '....aaaaaaaa....',
        '...cCaaaaaaCc...',
        '...cccccccccc...',
        '...cxccccccxc...',
        '...sxccccccxs...',
        '....cccCcccc....',
        '....cccCcccc....',
        '...ccccCccccc...',
        '...xxxxxxxxxx...',
      ],
    },
  };

  // Raised arms for the "found something!" pose; drawn over the head at y = 9.
  const RAISED_ARMS = [
    'ss............ss',
    'cc............cc',
    'cc............cc',
    '.cc..........cc.',
    '..cc........cc..',
    '...c........c...',
  ];

  const WREN = {
    h: 're3', H: 're4', d: 're2', s: 'sk3', S: 'sk2', p: 'ro2', e: 'ink1', E: 'ink1',
    c: 'wa2', C: 'wa3', x: 'wa1', a: 'au3', A: 'au2', t: 'sa5', T: 'sa4', B: 'br2', l: 'st1', b: 'br3', k: 'ink',
  };

  function check(rows, name) {
    for (const r of rows) if (r.length !== 16) throw new Error('Bad sprite row width in ' + name + ': "' + r + '"');
    return rows;
  }

  function blinked(legend) {
    return Object.assign({}, legend, { e: legend.s });
  }

  // Derives a back-of-head view from a front view: the silhouette, filled with shaded hair.
  function backOf(rows) {
    return rows.map((r, y) =>
      r.replace(/[^.]/g, (ch, x) => {
        if ('sSeEpnowg'.indexOf(ch) < 0 || (ch === 'g' && y < 8)) return ch;
        return y >= 12 || (y >= 9 && x % 3 === 1 && (x + y) % 2 === 0) ? 'D' : 'M';
      })
    );
  }

  function compose(head, body, legend, opts) {
    opts = opts || {};
    const p = new Pix(CW, CH);
    const drop = (opts.drop || 0) + (opts.kid ? 2 : 0);
    if (opts.kid) body = body.filter((_, i) => i !== 2 && i !== 3);
    const b = opts.flipBody ? new Pix(16, body.length).grid(body, legend).flipH() : new Pix(16, body.length).grid(body, legend);
    p.blit(b, 1, BODY_Y + drop);
    p.grid(head, legend, 1, HEAD_Y + drop);
    if (opts.arms) p.grid(RAISED_ARMS, legend, 1, 9);
    return p.outline(opts.outline || 'ink');
  }

  // Full walking set for a character with all three head views.
  function walker(heads, body, legend, kid, outline) {
    const set = {};
    const views = [
      ['down', heads.down, body.down, body.downStep, true],
      ['up', heads.up, body.up, body.upStep, true],
      ['right', heads.side, body.side, body.sideStep, false],
    ];
    for (const [dir, head, idle, step, mirror] of views) {
      const fIdle = compose(head, idle, legend, { kid, outline });
      const fA = compose(head, step, legend, { drop: 1, kid, outline });
      const fB = mirror ? compose(head, step, legend, { drop: 1, flipBody: true, kid, outline }) : fA;
      set[dir] = { idle: fIdle.canvas(), walk: [fA.canvas(), fIdle.canvas(), fB.canvas(), fIdle.canvas()] };
    }
    set.down.blink = compose(heads.down, body.down, blinked(legend), { kid, outline }).canvas();
    set.right.blink = compose(heads.side, body.side, blinked(legend), { kid, outline }).canvas();
    return set;
  }

  function portraitOf(pix) {
    const p = new Pix(CW, 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < CW; x++) p.d[y * CW + x] = pix.d[y * CW + x];
    return p.scale(2).canvas();
  }

  const NPCS = {
    maren: {
      head: 'maren', body: 'robe',
      legend: { g: 'st4', G: 'st5', q: 'st3', s: 'sk3', S: 'sk2', p: 'ro2', E: 'ink1', c: 'wa2', C: 'wa3', x: 'wa1', a: 'au3', A: 'au2' },
    },
    bram: {
      head: 'bram', body: 'tunic',
      legend: { b: 'br3', B: 'br4', n: 'br1', s: 'sk3', S: 'sk2', p: 'ro1', e: 'ink1', E: 'ink1', c: 'br2', C: 'br3', x: 'br1', a: 'sa5', A: 'sa4', t: 'sa5', T: 'sa4', l: 'st1', k: 'ink' },
    },
    corvin: {
      head: 'corvin', body: 'robe',
      legend: { h: 'st1', H: 'st2', d: 'st0', s: 'sk3', S: 'sk2', o: 'bl4', g: 'st4', E: 'ink1', c: 'vi2', C: 'vi3', x: 'vi1', a: 'au2', A: 'au1' },
    },
    hesper: {
      head: 'hesper', body: 'tunic',
      legend: { r: 're2', R: 're3', h: 'br1', n: 'br0', s: 'sk1', S: 'sk0', e: 'ink', E: 'ink', c: 'st2', C: 'st3', x: 'st1', a: 'br3', A: 'br2', t: 'br3', T: 'br2', B: 'ink2', l: 'st0', b: 'br1', k: 'ink' },
    },
    ysa: {
      head: 'ysa', body: 'tunic',
      legend: { y: 'au3', Y: 'au4', n: 'au1', r: 'ro1', h: 'br2', s: 'sk2', S: 'sk1', p: 'ro1', e: 'ink1', E: 'ink1', c: 'bl1', C: 'bl2', x: 'bl0', a: 'wh0', A: 'st4', t: 'bl2', T: 'bl1', B: 'br2', l: 'sa3', b: 'br2', k: 'ink' },
    },
    garrick: {
      head: 'garrick', body: 'tunic',
      legend: { g: 'gr2', G: 'gr3', q: 'gr0', n: 'br1', s: 'sk2', S: 'sk1', E: 'ink1', c: 'gr2', C: 'gr3', x: 'gr1', a: 'gr1', A: 'gr0', t: 'br3', T: 'br2', B: 'br1', l: 'br2', b: 'br1', k: 'ink' },
    },
    odette: {
      head: 'odette', body: 'robe',
      legend: { r: 'ro0', R: 'ro1', w: 'st5', W: 'st3', s: 'sk3', S: 'sk2', p: 'ro2', E: 'ink1', c: 'gr2', C: 'gr3', x: 'gr1', a: 'sa5', A: 'sa4' },
    },
    tam: {
      head: 'bram', body: 'tunic',
      legend: { b: 'st2', B: 'st3', n: 'st0', s: 'sk2', S: 'sk1', p: 'ro1', e: 'ink1', E: 'ink1', c: 'au1', C: 'au2', x: 'au0', a: 'sa4', A: 'sa3', t: 'gr3', T: 'gr2', l: 'br2', k: 'ink' },
    },
    edda: {
      head: 'maren', body: 'robe',
      legend: { g: 'br3', G: 'br4', q: 'br2', s: 'sk3', S: 'sk2', p: 'ro2', E: 'ink1', c: 'ro0', C: 'ro1', x: 'vi1', a: 'sa5', A: 'sa4' },
    },
    peddler: {
      head: 'ysa', body: 'tunic',
      legend: { y: 're2', Y: 're3', n: 're0', r: 'au3', h: 'st1', s: 'sk3', S: 'sk2', p: 'ro2', e: 'ink1', E: 'ink1', c: 'br3', C: 'br4', x: 'br1', a: 'gr3', A: 'gr2', t: 'sa4', T: 'sa3', B: 'br1', l: 'st1', b: 'br2', k: 'ink' },
    },
    fenn: {
      head: 'wren', body: 'tunic',
      legend: { h: 'st1', H: 'st2', d: 'st0', s: 'sk2', S: 'sk1', p: 'ro1', e: 'ink1', E: 'ink1', c: 'gr2', C: 'gr3', x: 'gr1', a: 're2', A: 're1', t: 'sa5', T: 'sa4', B: 'br2', l: 'br2', b: 'br1', k: 'ink' },
    },
    keeper: {
      head: 'garrick', body: 'robe',
      legend: { g: 'bl2', G: 'bl3', q: 'bl0', n: 'bl1', s: 'bl4', S: 'bl3', E: 'bl5', c: 'bl2', C: 'bl3', x: 'bl1', a: 'bl4', A: 'bl3' },
      ghost: true,
    },
  };

  const WICK = [
    ['...o...', '..oo...', '..oyo..', '.oyyo..', '.oyyyo.', 'oyeyeyo', 'oyyyyyo', '.oyyyo.', '..ooo..'],
    ['....o..', '...oo..', '..oyo..', '.oyyo..', '.oyyyo.', 'oyeyeyo', 'oyyyyyo', '.oyyyo.', '..ooo..'],
    ['..o....', '..oo...', '..oyo..', '..oyyo.', '.oyyyo.', 'oyeyeyo', 'oyyyyyo', '.oyyyo.', '..ooo..'],
  ];

  const LANTERN = ['.mmm.', '.m.m.', 'mmmmm', 'mLLLm', 'mLwLm', 'mLLLm', 'mmmmm'];

  const CAT = {
    sit: ['......n.n.', '......nnn.', '......nyn.', '.n....nnn.', 'n....nnn..', 'n...nnnn..', 'n..nnnnn..', '.nnnnnnn..', '..nnn.nn..'],
    walkA: ['n..........n.n', 'n..........nnn', '.n.........nyn', '.nnnnnnnnnnnn.', '..nnnnnnnnnn..', '..nnnnnnnnnn..', '..n.n....n.n..', '..n.n....n.n..'],
    walkB: ['...........n.n', 'nn.........nnn', '..n........nyn', '.nnnnnnnnnnnn.', '..nnnnnnnnnn..', '..nnnnnnnnnn..', '...nn....nn...', '..n..n..n..n..'],
    sleep: ['............', '....nnnn.n..', '..nnnnnnnnn.', '.nnnnnnnnnnn', '.nnnnnnnnnnn', '..nnnnnnnnn.'],
  };

  const ROLL = [
    '....cccc....',
    '..ccCCcccc..',
    '.cCCcccccxc.',
    '.cCccchhhxx.',
    'ccccchhHhhxx',
    'cccchhhhhdxx',
    'ccccahhhddxx',
    'cxcaaaddxxxx',
    '.xxAaaxxxxx.',
    '.xxxAAxxxxx.',
    '..xxxxxxxx..',
    '....xxxx....',
  ];

  G.art.add(function buildChars() {
    for (const set of Object.values(HEAD)) for (const k of Object.keys(set)) check(set[k], 'head');
    for (const set of Object.values(BODY)) for (const k of Object.keys(set)) check(set[k], 'body');

    const hero = walker(HEAD.wren, BODY.tunic, WREN);
    hero.raise = compose(HEAD.wren.down, BODY.tunic.raise, WREN, { arms: true }).canvas();
    hero.portrait = portraitOf(compose(HEAD.wren.down, BODY.tunic.down, WREN));
    const roll = new Pix(12, 12).grid(ROLL, WREN).pad(1).outline('ink');
    hero.roll = [roll, roll.rot90(), roll.rot90().rot90(), roll.rot90().rot90().rot90()].map((p) => p.canvas());
    G.spr.hero = hero;

    // Pell idolises Wren, haircut included.
    const pellLegend = Object.assign({}, WREN, { h: 'au3', H: 'au4', d: 'au2', c: 're2', C: 're3', x: 're1', a: 'sa5', A: 'sa4', t: 'bl3', T: 'bl2' });
    const pell = walker(HEAD.wren, BODY.tunic, pellLegend, true);
    pell.portrait = portraitOf(compose(HEAD.wren.down, BODY.tunic.down, pellLegend, { kid: true }));
    G.spr.pell = pell;

    G.spr.npc = {};
    for (const [name, def] of Object.entries(NPCS)) {
      const head = HEAD[def.head].down;
      const body = BODY[def.body].down;
      const idle = compose(head, body, def.legend);
      const leg = Object.assign({ M: def.legend.g || def.legend.h || def.legend.r || def.legend.b || 'st2', D: def.legend.q || def.legend.d || def.legend.n || 'st1' }, def.legend);
      G.spr.npc[name] = {
        idle: idle.canvas(),
        blink: compose(head, body, blinked(def.legend)).canvas(),
        back: compose(backOf(head), BODY[def.body].up || body, leg).canvas(),
        portrait: portraitOf(idle),
        ghost: !!def.ghost,
      };
    }

    // The Hollow: Aurel armour that kept walking after its wearer's light was taken.
    const hollowHeads = { down: HEAD.hollow.down, side: HEAD.hollow.side, up: backOf(HEAD.hollow.down) };
    const hollowBase = { m: 'st2', M: 'st3', n: 'ink0', w: 'vi5', g: 'au1', v: 'vi2', V: 'vi4', D: 'st1', s: 'st1', S: 'st0', c: 'st2', C: 'st3', x: 'st1', a: 'au1', A: 'au0', t: 'st1', T: 'st0', B: 'au1', l: 'st0', b: 'st1', k: 'ink' };
    G.spr.hollow = walker(hollowHeads, BODY.tunic, hollowBase);
    G.spr.hollowGuard = walker(hollowHeads, BODY.tunic, Object.assign({}, hollowBase, { m: 'au1', M: 'au2', D: 'au0', c: 'au1', C: 'au2', x: 'au0', g: 'au3', a: 'vi2', A: 'vi1', t: 'vi1', T: 'vi0', v: 're2', V: 're4', w: 're5' }));
    const shade = { g: 'vi1', G: 'vi2', q: 'ink0', n: 'ink0', s: 'ink0', S: 'ink0', E: 'vi5', c: 'vi1', C: 'vi2', x: 'vi0', a: 'vi3', A: 'vi2' };
    const chor = { g: 'wa1', G: 'wa2', q: 'ink1', n: 'ink1', s: 'wa0', S: 'wa0', E: 'wa5', c: 'wa1', C: 'wa2', x: 'wa0', a: 'wa3', A: 'wa2' };
    G.spr.shade = compose(HEAD.garrick.down, BODY.robe.down, shade, { outline: 'vi3' }).canvas();
    G.spr.chorister = compose(HEAD.garrick.down, BODY.robe.down, chor, { outline: 'wa3' }).canvas();

    const wickLegend = { o: 're4', y: 'au4', e: 'br1' };
    G.spr.wick = WICK.map((rows) => G.sprite(rows, wickLegend).canvas());
    G.spr.wickDim = WICK.map((rows) => G.sprite(rows, { o: 'au2', y: 'au3', e: 'br1' }).canvas());
    G.spr.lantern = G.sprite(LANTERN, { m: 'au1', L: 'au3', w: 'au4' }).pad(1).outline('ink').canvas();
    G.spr.lanternDark = G.sprite(LANTERN, { m: 'au1', L: 'st1', w: 'st2' }).pad(1).outline('ink').canvas();

    const catLegend = { n: 'ink2', y: 'au3' };
    G.spr.cat = {};
    for (const [k, rows] of Object.entries(CAT)) G.spr.cat[k] = G.sprite(rows, catLegend).pad(1).outline('ink').canvas();
  });

  G.CHAR = { W: CW, H: CH, FEET: 23 };
})();
