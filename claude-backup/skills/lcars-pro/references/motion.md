# Motion in the console dialect

Read this before writing any module's `enter()` or a hero animation. The look of a console is judged on stills; whether it feels alive is judged on how it opens and what keeps moving. The rules here come from recording a mature multi-module display and ours in real time, frame by frame (see `reference-study.md` and, in the project docs, `motion-study.md`). Pixel counts alone mislead: a display can move more pixels and still look dead beside one whose motion is one large readable move plus dense small stepping everywhere.

A mature multi-module display gives each module its own theatrical opening of 8 to 18 seconds and then keeps one large thing moving for as long as the module is on screen. These are the rules, with numbers.

## The opening (what the shell does for you, then what your `enter()` does)

Beat 0, 0 to 1.5 s: the shell cuts to your module, hides your layer for 1.5 s (`m.beat`, default from the app) and writes `LOADING MODULE . <LABEL> . <code>` into the title. Nothing of yours is visible. `enter()` is called at 1.5 s and everything below is relative to that moment. The first module after boot has no beat.

Beat 1, +0 to 2.5 s, STRUCTURE: frames, hairlines, grids, outlines draw themselves in. Panel frames slide in 40 to 230 units from the side they belong to while fading from 0; paths draw with `LCARS.motion.draw`. Nothing is filled yet.

Beat 2, +1.5 to 4.5 s, GHOST: content appears dim and grey (`ghost`, opacity .16 to .25, desaturated), staggered by row or column. The hero exists only as a faint wireframe or ghost image.

Beat 3, +3 to 7 s, IGNITION: elements light up in a travelling order (left to right, centre outward, top to bottom) with a brightness flare (`ignite`, flare 2 decaying over 420 ms). The hero flares brightest, last.

Beat 4, +5 to 10 s, SET PIECE: the hero makes its one big move. Examples: a 3D tilt sweep with its parts spinning up and slowing down (`tilt`, `spin` with a decelerating playback rate); a beam travelling along a conduit from the source to its targets; a camera pull-back or journey (tilt, shrink, slide) across several scenes; a scanner passing once over the whole drawing; a counter running up to its value. Then the hero settles into its idle motion without a visible seam.

The whole opening lasts 8 to 14 s; `enter()` returns that number in ms. Delays are uneven everywhere (for example 60, 600, 300, 250, 400, 150, 350 ms, never a constant step). Two panels never start in the same millisecond. Mix stagger orders ('sequence', 'center', 'random') inside one opening; order reads as intent.

## Idle

The hero keeps moving at a readable scale for as long as the module is shown: a slow 3D sway of its box (`sway`), a steady rotation (`spin`), a linear scan (`scan`), a travelling dash, a breathing opacity (`pulse`). Around it, medium things change in discrete steps (rows shifting, values updating, bars refilling) and small lights flip on the shared ambient clock. At any moment at least three independent things move at three different scales. At least 0.4% of the picture changes within any 100 ms; the idle must never look like a screenshot.

Every 20 to 60 s something deliberate happens again: a scan re-sweeps, a drawing redraws itself in a new colourway, a bracket jumps to a new target. Use `ctx.sc.every` or chained `ctx.sc.after` for these events.

## Rules

1. Anything that loops continuously is a Web Animation or CSS keyframe on transform or opacity (`LCARS.motion.spin/sway/scan/pulse`, `el.animate(...)`). In an SVG module never `requestAnimationFrame`, never `setInterval` below 100 ms, never per-frame attribute writes. The automatic check measures how often the screen updates (at least 30 per second) and fails JavaScript-driven loops. JavaScript only flips discrete states (a light, a digit, a row) and sequences the opening. A hero drawn on a canvas or in WebGL (a 3D station, a star chart) is the exception: it keeps one `requestAnimationFrame` loop owned by the module and cancelled through `ctx.sc.onClear`; make its smoothing frame-rate independent (`k = 1 - Math.pow(1 - k60, dt / 40)`), write text readouts at 15 Hz or less, and drive its opening through the same parameters the loop already has (camera zoom and elevation, spin boost, an alpha multiplier for the ghost) instead of a second loop.
2. Every timer goes through `ctx.sc` (`after`, `every`, `chain`). Pass `{ sc: ctx.sc }` to `powerOn`, `draw`, `tilt`, `ignite` so everything is cancelled when the user leaves; animations you create yourself with `el.animate` must be cancelled with `ctx.sc.onClear(() => anim.cancel())`.
3. `enter()` runs on every visit: it first puts the hero and all prepared nodes back to their opening state (opacity 0, ghost, collapsed pose), so a second visit plays the full opening again. Keep module state in a closure; never rely on `this` inside callbacks.
4. Reduced motion: every `LCARS.motion` function returns null (or a duration) and applies the final state; do not assume an animation object exists.
5. Colour in motion: ghost (grey, low opacity) to flare (brightness 2) to rest. Orange is for state only. Flat colour fills; no blurred glows on frames (a drop-shadow glow is allowed on the hero only, via `LCARS.motion.glow`, 4 to 8 px).
6. Budget: at most 200 running animations at once; prefer one animation on a group over one per child (a hundred rungs that must turn with different phases may each have one: use negative delays, not timers).
7. Check yourself against the numbers: opening mean change at least 1.5% of the picture per 400 ms and still evolving after 5 s; idle at least 0.4% per 100 ms; screen updates at least 30 per second.

## LCARS.motion (`assets/lcars-motion.js`, loaded after `lcars-core.js`)

```
spin(node, { period = 6, axis = 'Y', from = 0, to = 360, delay, sc })   -> animation or null
sway(node, { tx, ty, rx, ry, rz, scale, period = 12, ease, delay, sc })  -> animation or null   (alternate between two poses)
scan(node, { dx, dy, period = 12, delay, sc })                           -> animation or null   (linear back and forth)
pulse(node, { from = .35, to = 1, period = 2.4, ease, delay, sc })       -> animation or null
ghost(nodes, { opacity = .2 })                      dim and desaturate at once
ignite(node, { flare = 2, ms = 420, sc })           snap to full with a decaying brightness flare -> ms
powerOn(nodes, { step = [60, 160], order = 'sequence' | 'random' | 'center', ghost = true, sc }) -> total ms
draw(paths, { dur = [500, 1400], stagger = [0, 900], order = 'random', fill = false, sc })        -> total ms
hero(parent, x, y, w, h, { perspective = 1100, origin }) -> { fo, root, box, svg, g }   an SVG-in-HTML box that can be turned in 3D: draw into `g`, animate `box`
tilt(box, from, to, { ms = 3200, ease, sc })        pose = { x, y, z, rx, ry, rz, s } -> ms
glow(node, color, px), stagger(n, [min, max], order) -> delays, own(anim, sc)
```

`spin` on a flat SVG group with axis 'X' or 'Y' reads as a flip (its extent follows |cos|), which is how a helix rung or a ring turns; with `hero()` the whole box turns in real perspective. A pre-ghosted node keeps its ghost until `ignite` or `powerOn` releases it, so ghost first and release later.

## Idle loops under reduced motion

`ctx.sc.after` collapses every delay to 0 when the user prefers reduced motion, so reveals land in their final state at once. A callback that schedules itself again (an idle loop such as `scheduleNext`) would then spin at full speed; the core drops after-chains deeper than 6, but still start loops only where they are needed and return early with `if (LCARS.REDUCED) return;` in anything that creates animations by hand.

## Verifying motion

- `node scripts/check-module.mjs <module.js>` runs a motion phase with GPU rendering when the machine has it: the opening must change at least 1.5% of the picture per 400 ms on average and keep evolving after 5 s, the idle at least 0.4% per 100 ms, and the screen must update at 30 Hz or better. Failures say what to change. `--motion 0` skips the phase.
- `node scripts/motion.mjs <page> <outDir> --pre ... --trigger ... --intro 13500,400 --idle-after 4000 --idle 2400,100` records an opening and an idle window in real time (CDP screencast) and writes filmstrips (`sheet-intro.jpg`, `sheet-idle.jpg`) and `motion.json`; `--segments` records many modules in one run. Press Escape before a segment so the autopilot's idle timer is reset (a programmatic `app.go()` sends no input event). Build a larger storyboard from the sampled frames with a tile sheet and read it: the beats must be visible (empty, structure, ghost, ignition, set piece, idle).
- Compare against the reference with the same recorder, not with screenshots.
