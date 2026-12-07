# Framework: how an LCARS application is built

What separates a living LCARS console from a poster is not the drawing but the application around it. A large fan project (meWho's Titan.DS) grew from a single looping EPS display into a dozen modules over three years, and the structure it settled into is the structure every dialect here uses. `assets/lcars-core.js` implements it. This file is the contract.

## 1. Shell plus modules

- **Shell**: the parts that never leave. Frame elbows and bars, the left instrument column, the right navigation column, the bottom instrument strip, pills (Zoom, Settings, Auto, Red Alert), the title slots. It also owns boot, alert and the frame *mode*.
- **Modules**: swappable content inside the shell. Each module is one task: the ship MSD, propulsion, the fleet directory, a star chart, a sensor array. Users switch with the right column, `D` for random, `Shift+D` for home.
- **Frame modes**: a module may ask the shell to reshape. For example, a module can replace the slate header with a warm full-width header and a large title. Do it with transitions, not by redrawing.
- **Pages**: the stage is a panorama. The main page sits between side pages (for example, a ventral sensor page on the left and settings on the right). The arrow keys pan the world .9s `cubic-bezier(.5,0,.3,1)`; Zoom shows all pages at once.

```js
const app = LCARS.core.app({ svg, world, content, pages: ['left', 'main', 'right'], modules, shell, auto: { idle: 120 } });
app.boot('home');
```

A module is an object:

```js
{
  id: 'propulsion', label: 'Warp Drive', title: 'Propulsion', frame: 'header',   // or 'standard'
  build(layer, ctx) { /* draw once, lazily, into layer */ },
  enter(ctx, { boot }) { /* staged intro using ctx.sc.chain / prepare / release */ },
  exit(ctx) {},                                                                    // optional
  alert(on, ctx) {},                                                               // optional
  tasks: [{ p: 0.3, run(app) { /* one autopilot sub-action */ } }],              // optional
}
```

`ctx.sc` is the module's scope: `after`, `every` and `chain` timers that are cancelled automatically when the module is left. Never use bare `setInterval` in a module.

## 2. The motion contract

- **State drives motion.** One global rule gives every SVG element `transform` and `opacity` .6s ease. Colour changes are instant, as on a real panel, and cost no repaints in between. To animate, change an attribute or style; don't write tweens. Red alert, module frames, colour swaps and page pans are all state changes.
- **Cut, beat, restyle, stagger.** Switching modules removes the old content in one frame with no exit animation. The stage then stays empty for an opening beat (`core.app({ beat: 1500 })`, or a module's own `beat` in ms; none for the first module after boot) while the title reads `LOADING MODULE . <LABEL> . <code>` and the incoming tab blinks; the module's layer is hidden and `enter()` has not run yet, so `ctx.app.state.entering` is true and autopilot tasks do not fire. At the end of the beat the title swaps with a short glitch blink, the tab stops blinking, `enter()` runs and the new content arrives on a timer chain. How that opening is composed (structure, ghost, ignition, set piece, idle) is in [motion.md](motion.md).
- **Timer chains are the score.** Write intros as `[[delay, fn], ...]` with uneven delays (60, 300, 300, 200, 300, 600, 1000…). The irregular rhythm is what makes it feel engineered rather than procedural. A small module can open in 1–7 s; a console module's full opening runs 8–14 s in beats (see motion.md). Always fully cancellable.
- **Staged reveal.** `prepare(nodes, { dx, dy })` sets elements invisible and offset with transitions disabled (`data-init`). `release(node)` lets the global .6s ease carry each one home. Release in chain order: frame, then structure, then content, then micro detail.
- **Boot.** Show a boot card that waits for what the UI needs: fonts loaded (`document.fonts.load`), sounds ready, and a minimum of about 3 s. Its progress is time-driven to about 85%, and each gate that completes moves it on. It offers the audio choice and shows the build date, version and what is new. An audio choice made before it is ready is applied at once and kept; once ready it enters on a click, Enter or Space, or by itself after about 3 s. It then fades to the full shell, which is already present underneath. One loader only: never stack a second one. Until the loader is left, keys and presses reach only the loader, so a stray arrow key cannot zoom or page the shell behind it. The home module then fades in its main drawing at reduced brightness, and after about 3 s runs the **power-up**: systems light in dependency order over about 10–12 s. Each system returns to what it was last set to, so an alert raised during the power-up, or a fault, survives it and later replays. Other dialects use their own single boot (fixture doors, a vanguard countdown, viewscreen curtains) under the same rules.
- **Micro-motion is a layer, not an effect.** Use hundreds of small elements, driven by one shared 100 ms clock (`LCARS.amb`) that flips states instantly, so hundreds of elements cost at most ten small repaints a second:
  - Stepped lights, `core.ambient.lights(nodes, [13, 42])`: cycles of 13–42 s holding at 1, .4 and 0. `LCARS.lights()` gives every dot a faster 1.2–3 s default; calling `core.ambient.lights` on the same dots replaces it (one entry per node and property).
  - Blinks, `ambient.blink(nodes, [1.2, 3])`. Stop one with `LCARS.amb.remove(node)`.
  - Dash bars, `ambient.dashbar` (5–30 s in 7 steps). Scan lines, `ambient.scan` (7–19 s in 24 steps each way).
  - Text-matrix cascades, `matrix`: rows revealed at 160 ms each, then single rows refreshing at random 0.2–8 s.
  - Data blocks: a few recolour every second or two.
- **One-shot flickers** (`flick(n, 1|2|3)`) are for acknowledgement: a .4 s dip, a .7 s jitter or a 14-step digital glitch. Use them on button presses and title swaps.
- **Layers and performance helpers** (`LCARS.core`):
  - `layer(parent)` gives a module a full-stage SVG of its own inside a composited `foreignObject`, so its motion does not repaint the shell. It passes pointer events through: keep `pointer-events: none` on the wrapper and let only drawn shapes take clicks, or empty areas will swallow the shell's buttons.
  - `core.app({ pageShift })` sets how far a page pan moves (default the stage width; the console uses 960 for half-width side pages). Hide side pages with `display: none` while they are off screen.
  - `glow(on)` is the opt-in bloom, with its own frame-rate governor. `governor` (opt in with `governor: true` or `?gov=1`) slows decorative animation on struggling machines.
- **Budget.** About 200 animations running per module at most. Pause everything when the page is hidden (the core does this), and honour `prefers-reduced-motion` (the core turns transitions and animations off; under it every `sc.after` delay collapses to 0 so reveals land in their final state, and chains of after-calls deeper than 6 are dropped so an idle loop cannot spin; `LCARS.motion` returns nothing and applies final states).

## 3. Autopilot

A console nobody is touching should look like a working ship's panel on standby, not a frozen screen. The core runs the console unattended:

- **States:** `off`, `idle` and `active`, mirrored on `html[data-auto-mode]` and shown on an Auto pill (`AUTO•OFF`, `AUTO•IDLE`, `AUTO•ON`). It is on by default. After `idle` seconds (default 120) without input it activates. Clicking the pill toggles it, and a small control beside the pill skips the wait.
- **One clock.** A single tick every 8 s, 20 s or 47 s (high, normal or low). Every action in a tick is delayed by a random 0.5 s up to the tick length minus 3 s, so nothing moves in lockstep.
- **Module changes:** from the third tick, once a module has been shown for its dwell minimum (73, 181 or 293 s), there is an 80% chance per tick of switching. The next module is picked at random, never the current one, and excluded modules are skipped.
- **Sub-actions:** otherwise the current module's `tasks` each fire with probability `p`. Keep them small: rotate a view, toggle a layer, change a display variant, recolour, show a random record.
- **Rare events:**
  - Red alert first comes 4–13 min after activation, lasts 8–31 s, and recurs every 4–13 min.
  - Grayscale turns on after 8–15 min and lasts 2–3 min.
  - After 18 ticks, side-page shifts have a 20% chance per tick. Once shifted, the page returns after 2 or more ticks with a 75% chance each tick.
- **Hand-back:** any key (except modifiers), pointer, wheel or touch input stops it instantly. It cancels alert and grayscale, returns to the main page, plays a falling two-tone chirp, and restarts the idle countdown.
- **URL control:** `?automode=high` starts at once, `?idle=30` shortens the wait, and `?exclude=a,b` skips modules. In code, `auto: { tick, dwell }` override the level timings (milliseconds and seconds).

**Events nobody can trigger.** The autopilot must also produce things a user cannot reach by clicking, or the console reads as a slideshow. Keep them in one file (`console-modules/events.js` in the starter), added to modules' `tasks`, with at most one large event at a time:
- **Info windows:** `LCARS.core.popup(layer, { x, y, w, h, title, sub, body, cols, draw, hold })`. The frame unfolds first (bars, then spine), then the title glitches in and the lines arrive one by one; it holds, then folds away. Examples: a level-3 diagnostic that lists real system states, an explainer on how the warp core works with a small diagram, a vessel dossier, a survey summary.
- **Spotlights:** `LCARS.core.spotlight(group, { scale, toX, clip, dim })`. A panel grows toward attention while its surroundings dim, then returns. Clip it to its own area so it never covers the shell.
- **Multi-step sequences:** panels that appear in order ("in progress", then "complete", then a footer) over a minute or more.
- **Voice lines** at the end of a sequence ("diagnostic complete"). Use them rarely.

**Switches are announced.** The tab of the incoming module blinks from the moment it is requested until its intro has finished. The core emits `pending` and `ready`: `ready` comes when the opening beat ends (or, for a module with no beat, after the intro length that `enter()` may return in ms). Autopilot tasks only act on a module that is on screen and past its beat. The autopilot blinks the target tab for 1.2–2.2 s before it switches, like an operator reaching for it.

Modules also have **ambient loops** that run whether or not the autopilot is on, so even a manually chosen module is never still.

## Sound

`assets/lcars-sounds.js` maps sampled sounds onto the moments a console reacts. Call `LCARS.sfx.attach(app, { base: 'sounds/', sys })`.
- **Presses:** a short beep, pitch-varied 0.92–1.12 by playback rate so repeats never sound identical.
- **Module open:** an acknowledgement, then a processing sound 0.7–1.3 s later as it builds.
- **Page shift and zoom:** each has its own cue.
- **Red alert:** a sequence. A long warning at 0 s, then the klaxon loop at +2.3 s, alternating tracks between activations. A closing tone sounds when it ends.
- **Systems:** cautions and faults speak for themselves, throttled to one every 6 s.
- **Idle:** an idle, unmuted console lets out a faint random blip every 6–20 s.

Sound starts only after a user gesture (the boot card offers Enable and Disable), and it stops when the page is hidden. The synthesised chirps in `lcars-kit.js` are only a fallback. Use sounds the user has the right to use; the bundled set came from the user's own licensed library.

## 4. Systems drive the MSD

An MSD (master systems display) is not a picture of a ship. It is a cutaway in which every region stands for a system, and its colour is that system's state. `LCARS.core.systems(defs)` models the ship as a dependency graph:

```js
const sys = LCARS.core.systems([
  { id: 'deuterium' }, { id: 'antimatter' },
  { id: 'warpCore', deps: ['deuterium', 'antimatter'] },
  { id: 'nacelleP', deps: ['warpCore'] }, { id: 'nacelleS', deps: ['warpCore'] },
  { id: 'impulse', deps: ['deuterium'] },
  { id: 'eps', deps: ['warpCore'] },
  { id: 'shields', deps: ['eps'] }, { id: 'phasers', deps: ['eps'] }, { id: 'sif', deps: ['eps'] },
  { id: 'bridge', deps: ['eps'] },
]);
```

- **States:** `off`, `standby`, `nominal`, `caution` and `alert`. A node is never healthier than its feeds: if a feed is off the node drops to standby, and if a feed is in alert the node drops to caution. A fault therefore visibly cascades downstream, which is what makes the display read as engineering.
- **Binding:** `LCARS.core.bindMsd(sys, { warpCore: [groupA], nacelleP: [groupB] })` writes `data-sys` on each group, and CSS does the colouring. Line art uses `currentColor` for the strokes that should change, so the CSS only sets `color`. Off means dim, standby means half, caution means amber, and alert means red with a slow stepped blink.
- **Power-up** (`bindMsd(...).powerUp(sc)`) lights systems in topological order: reactants, core, conduits, nacelles and coils, then EPS and everything it feeds. That is the order in which a real ship would come alive.
- Real data rows in the side columns should be bound to the same systems, so a block and its region change together.

Engineering facts worth respecting:
- Warp power reaches the nacelles through plasma conduits in the pylons, and EPS taps on the core distribute power to the rest of the ship.
- Impulse runs from fusion reactors on deuterium and can carry essential load if the core is offline.
- Shields at alert draw far more than at cruise, and raised shields block transporters.
- Structural integrity and inertial damping fail in stages, not all at once.

## 5. What a new dialect must provide

Every dialect uses the same core. It differs in its shell, frame grammar, palette, type and which modules it has. Checklist:

1. A shell with boot, frame modes, alert layout and an Auto pill.
2. At least three modules, each with an intro chain, ambient loops and `tasks`.
3. Real content in `CONFIG`; filler only as texture.
4. A systems model if there is any machine on screen.
5. Side pages if the use case benefits (sensors, settings, diagnostics).
6. Keyboard parity for every control, reduced motion, and audio off by default.
