# The Last Lamplighter

*A tale of the longest night.* A complete pixel-art action adventure that runs in any browser — no install, no build step, no dependencies, and **not a single image or sound file**: every pixel is painted by code when the page loads, and every note is synthesised as it plays.

![Title screen](docs/screenshots/title.png)

> We do not fight the night. We keep a light, so no one walks it alone.
> — the lamplighters' creed

## Play

Open `index.html` in a modern browser (double-clicking the file works), or serve the folder:

```sh
npm start                  # http://localhost:8080  (plain Node, nothing to install)
HOST=0.0.0.0 npm start     # ...and reachable from a phone on the same network
```

The repository root is the whole game, so any static host can serve it as it stands.

A first playthrough should take somewhere around an hour. The game saves whenever you rest at a lit waylamp and whenever you walk from one place to another; if you fall, you wake beside the last lamp you lit, or at the last door you came through.

The game starts in English. Choose **Language** on the title screen or in **Options** to switch to Castellano (Spain); your choice is saved in the browser.

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Walk | Arrow keys / `W` `A` `S` `D` | Stick / D-pad |
| Blade · talk · read · confirm | `Z` / `J` / `Space` / `Enter` | A |
| Cast the readied glyph | `X` / `K` | X |
| Roll (brief invulnerability) | `C` / `L` / `Shift` | B |
| Change glyph | `Q` `E` or `1`–`4` | Y / bumpers |
| Satchel, map, annals, bestiary, options | `Esc` / `P`, `I` | Start / Select |
| Mute · fullscreen | `M` · `F` | |

Three quick blade strokes chain into a heavier third. Every blow you land restores a little Lumen, the light that glyphs spend.

A few things worth knowing before the gate lamp goes out:

- Light every waylamp you pass. It is the job, and a lit lamp is where you wake.
- A round is walked one lamp at a time: the roads out of Hearthmere open east, then west, then north, each when the great lamp before it is burning again.
- A boss that is open — blooming, stunned, spent after a lunge — will not hurt you for standing against it, so get close and make it count. A boss with its guard up is not worth swinging at: a blow that rings off a shield earns no Lumen.
- Glyphs force openings, but the same word holds a boss a little less each time until it has had a few seconds to forget. Mix them, and let the boss make its own mistakes.
- Bram's sunpetal tonic catches you once when you fall. Carry three into anything with a name.

**On a phone or tablet** a thumb pad and four buttons appear the first time you touch the screen (and step aside again if you pick up a keyboard or gamepad). Tap the picture to turn the page in conversations. Landscape gives the larger view.

![Playing on a phone](docs/screenshots/touch.png)

## The story

Vael is a valley of villages built among the bones of the **Aurel**, the Lamplit Folk, who wove light itself into stone and song — and who vanished in a single night a thousand years ago. People call that night **the Hush**. The road-lamps the Aurel left behind still burn, because someone has always walked out at dusk to light them.

You are **Wren**, apprentice to old Maren, the last lamplighter of Hearthmere. On the longest night of the year the lamps begin to fail, something walks in the dark between them, and a small, furious spark wakes up inside Maren's lantern. She calls herself **Wick**. She remembers nothing but a lullaby.

The whole game is one night: dusk in the village, moonlight in Mossgate Woods, the deepest hour on the mist-bound Glimmermere, a storm on Windscar Heights, the dead city of Solenne — and, if you keep the light, morning.

| | |
| --- | --- |
| ![Hearthmere at dusk](docs/screenshots/village.png) | ![Maren](docs/screenshots/dialogue.png) |
| ![The Athenaeum's door in Mossgate Woods](docs/screenshots/woods.png) | ![Crossing on ice in the Rootbound Athenaeum](docs/screenshots/ice.png) |
| ![The Thornmother](docs/screenshots/boss.png) | ![The causeway on the Glimmermere](docs/screenshots/shore.png) |

## What is in it

- **Seven regions**, each with its own hour of the night, colour script, weather and music: Hearthmere (and its inn, archive and lamphouse), Mossgate Woods, the Rootbound Athenaeum, the Glimmermere, the Sunken Cloister, Windscar Heights, and Solenne.
- **A glyph magic system** in which every word is both a weapon and a key:
  - **Kindle** — a bolt of living flame. Lights lamps and braziers, burns away thorns.
  - **Rime** — a wave of frost. Freezes foes where they stand (strike to shatter), turns water to ice you can walk on.
  - **Gale** — step with the wind across pits and open water; sets old wind-wheels turning.
  - **Dawn** — the word the Aurel never learned.
- **Combat with weight**: a three-stroke combo, a dodge roll, hit-stop, knockback, screen shake, thirteen kinds of enemy with distinct habits (shield-bearing Hollows that must be baited, lurking Bogjaws, flame-proof Cinderlings…) and **four bosses** with readable tells, each of which an automated pilot beats using nothing but the buttons a player has.
- **Three dungeons** of braziers, brambles, pressure plates, locked doors, frozen crossings and chasms — with progression that is verified by automated tests.
- **A village that lives through the night**: a dozen characters whose words change with every act, shops, a cat named Soot, and sixteen fragments of Aurel history to piece together in the journal.
- **A journal worth opening**: satchel, annals, a bestiary, and Maren's hand-lettered map of the valley, on which the dark visibly lifts as each great lamp is relit and which keeps count of the waylamps, annals and chests each place still holds.
- **Dynamic lighting**: every lamp, brazier, spell and firefly is a real light on a dithered lightmap; lighting a waylamp visibly pushes the dark back.
- **An original soundtrack** of twelve pieces (about nineteen minutes) built on one leitmotif — the lullaby — plus fifty-eight sound effects, five fanfares and seven ambience beds, all generated live with the Web Audio API. There is a Music Room on the title screen.
- **Comfort**: separate music and sound volumes, a "gentle" setting that softens screen flashes and shake, keyboard, gamepad and touch.

| | |
| --- | --- |
| ![The map of Vael](docs/screenshots/map.png) | ![The fourth word](docs/screenshots/dawn.png) |

### Soundtrack

| # | Title | Where |
| --- | --- | --- |
| 1 | The Last Lamplighter | Title |
| 2 | Hearthmere at Dusk | The village |
| 3 | Mossgate by Firefly | Mossgate Woods |
| 4 | The Overgrown Athenaeum | The Rootbound Athenaeum |
| 5 | Glimmermere | The lake shore |
| 6 | Cloister of the Drowned Choir | The Sunken Cloister |
| 7 | Windscar Heights | The climb |
| 8 | Solenne, the Dead City | The citadel |
| 9 | What the Gloam Made | Boss battles |
| 10 | The Hollow King | The final battle |
| 11 | What the Flame Remembers | Wick's memories |
| 12 | First Light | Ending and credits |

## Art direction

**Warm light against cool dusk.** Environments lean cool — moss teal, slate, violet shadow — while everything alive, kind or magical glows warm. The Gloam is the one thing that is neither.

Everything is drawn from **Lamplight 64**, a bespoke palette of thirteen hue-shifted ramps (shadows drift toward dusk violet, highlights toward lamp gold). Nothing in the game uses a colour outside it, and lighting is applied as a separate dithered pass on top.

| Ramp | Colours |
| --- | --- |
| Ink | `#0f0c1a` `#1a1830` `#2a2847` |
| Slate | `#2c2c44` `#40425f` `#5c6180` `#8088a0` `#a9adb8` `#d4d2c8` |
| Sandstone | `#3d2f3a` `#5e4a4c` `#84695c` `#ad8f72` `#d2b88f` `#efe0b9` |
| Lampgold | `#5a3420` `#8a5524` `#c28a2c` `#edc045` `#fff0a0` |
| Moss | `#142a2e` `#1d4037` `#2c5f3f` `#48843f` `#7dab45` `#b8d164` |
| Mere | `#10203c` `#183a5a` `#1f5f78` `#2f8f96` `#68c4b4` `#c0eedc` |
| Timber | `#24161f` `#3e2429` `#603a30` `#875438` `#b07a4b` `#d6a871` |
| Ember | `#3f1226` `#7a1f30` `#b83232` `#e4622f` `#f79a3e` `#ffd66b` |
| Gloam | `#1b0f30` `#341a52` `#57297a` `#8540a4` `#b96fd0` `#e8b4ef` |
| Rime | `#162050` `#263f8a` `#3f6fc4` `#6aa9e8` `#a8dcf8` `#e9f8ff` |
| Skin | `#6d3c35` `#a8644c` `#d8956e` `#f3c69c` |
| Rose | `#8e3a5c` `#d0607e` `#f4a0a0` |
| Parchment | `#fbf6e6` |

How the picture is made:

- **Characters** are paper dolls: hand-pixelled heads and bodies (as text grids in `src/art/chars.js`) composited and outlined in code, so every villager shares one silhouette language.
- **The ground of each map is baked once into a single canvas, per pixel** (`src/art/terrain.js`): noise-displaced borders between materials, embossed edges, ambient occlusion under walls, and thousands of scattered details, so no two tiles look alike.
- **Props, houses, bosses and murals** are painted procedurally with a small toolkit of shaded primitives, masonry and ordered dithering, all lit from the top-left.
- **Wickhand**, the game's proportional pixel typeface, is defined in `src/font.js`; the display size is the same font run through EPX smoothing.

Open `tools/gallery.html` to browse every sprite, prop, mural and the palette.

## Under the hood

```
index.html            the page: one canvas, a list of script tags
src/
  boot.js util.js palette.js gfx.js font.js input.js touch.js main.js   core
  art/                sprites, props, terrain painter, murals, the map   (all art is code)
  audio/              synth engine, sound effects, the score    (all sound is code)
  world/              map loader, collision, rendering; the maps as text
  game/               player, glyphs, enemies, bosses, objects, particles, lighting, weather
  ui/                 HUD, dialogue, scripted sequences, menus, title, cutscenes
  story/              dialogue, lore and the scripted beats of each act
tests/                Node test suite (no dependencies)
tools/                static server and the art gallery
```

Plain ES2020 in classic `<script>` tags: no modules, no bundler, no framework. The internal resolution is 320×180, scaled by a whole number of device pixels so it stays crisp on any screen; the simulation runs at a fixed 60 Hz. It has been run in Chrome, Firefox and WebKit (Safari's engine).

### Tests

```sh
npm test
```

The suite runs the real game headlessly under Node with a do-nothing canvas:

- **Maps** — every map is well-formed, every exit is paired, every arrival point is standable, every annal is placed exactly once, the journal's counts can all be completed, and the typeface can draw every character the script uses.
- **Reachability** — flood-fills each map on the real collision data with and without each glyph, proving the critical path exists *and* that the gates genuinely need the glyphs they are meant to need. The model is then held to account: all 666 crossings it allows are made in person (cast Rime and walk the ice, or ride Gale across), and every brazier, bramble and wind-wheel is worked with a real cast from somewhere the hero can stand. The reverse is checked too: no bolt of Kindle, fired from anywhere the hero can be without the right glyph, reaches a brazier that Rime or Gale is meant to guard.
- **Story** — walks the whole plot from the prologue to the credits through the real scripts and puzzles, and checks that the night cannot be walked out of order or left in a state it cannot recover from: fall during the ambush, wander off in the middle of it, or come back to it from a saved game, and the scene is waiting where you left it. (Here the bosses are woken for real but felled by fiat; they are fought properly in the next suite.)
- **Bosses** — a pilot that can only press buttons (`tests/helpers/pilot.js`: it looks a third of a second ahead, steps out of what would hurt, rolls through what it cannot step out of, strikes when the boss is open) beats the Thornmother, the Tollmaw, Keeper Tarn, the Hollow King and the Gloam, with no god mode, starting from exactly the hearts the story hands out. The same suite pins down the rules of fair play: an open boss never hurts whoever is striking it, a glyph cannot hold a boss open forever, and falling to the Gloam does not mean fighting the King twice.
- **Robustness** — a seeded "monkey" mashes the controls for 2,400 frames on every map while invariants are checked; plus death and where it returns you, saving, shops and menus.
- **Audio** — the score parses, loops are bar-aligned, the lullaby appears where it should, and the engine is a safe no-op without Web Audio.

Append `?debug` to the URL for a frame-rate readout; `?new` skips the title straight into a new game.
