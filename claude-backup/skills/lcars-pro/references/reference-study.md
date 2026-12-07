# Reference study: how a mature multi-module LCARS display behaves

This standalone reference synthesises observed behaviour, timings, and architectural patterns from a mature fan-made multi-module LCARS display system (Titan.DS by meWho), alongside a TNG-era technical-manual systems model for Master Systems Display (MSD) logic. Provenance tags mark evidence sources throughout: **`[measured]`** = timed or observed in live runs; **`[code]`** = read directly from shipped client logic; **`[uncertain]`** = coarse sampling, unobserved path, or conflicting runs.

## Architecture

The entire display is a single large inline SVG (~3,200 nodes) holding the frame chrome, active module slot, and pre-rendered side pages `[code/measured]`. Almost all motion is state-driven CSS transitions: a global rule assigns every SVG element `0.6 s ease` on transform and opacity and `0.4 s ease` on fill, stroke, fill-opacity, and stroke-opacity, with no per-element delays `[code]`. JavaScript only flips state attributes on the root or module container or applies inline styles; staggers are written as `setTimeout` chains scaled by a speed multiplier (`1` / `0.4` / `0.08`) `[code]`. A lightweight JS animation engine is reserved solely for text-matrix cascades and info-box reveals, while continuous ambient loops are pure CSS keyframes with per-element randomised duration, negative delay, and direction `[code]`. The reference omits `prefers-reduced-motion` handling and uses almost no `will-change` `[code]`.

## Loader and boot timeline

**Loader anatomy `[measured/code]`:** Full-screen black backdrop with a centred ~620×310 px vector panel, top-left system-initialisation tab, outlined title, build badge (flashes when the stored last-visit build is older) plus new-module tag, mute/fullscreen key hints, and two outlined audio buttons (Enable / Disable, 69×24 px) that appear once the panel mounts. A status label swaps from Loading to Initializing (scale `0.5`, staged by `60 / 80 / 120 / 200 ms` timeouts) above a 10–11 bar LED strip pulsing opacity `0.3–1` over `0.9 s` alternate with a `-0.1 s` per-bar phase wave, ~16 pulsing dots (`0.83–1.5 s`), and a thin progress bar growing `0.1` to `190` units.

**Readiness gates and fake progress `[code]`:** The progress bar is a fixed `3,000 ms` ease-in-out CSS transition—it does not track actual downloads. Real readiness requires five gates: document load complete, CSS parsed, all audio cues decoded, fonts ready, and a HEAD check on build metadata. Hand-over needs no click (a timer fires `3.2 s` after UI build); clicking Enable/Disable or pressing Enter, Space, A, or E skips the remaining wait (`+200 ms`), and a query parameter can bypass the loader completely.

| Stage (cached boot `[measured]`) | Window | Behaviour and parameters |
|---|---|---|
| Loader panel entry | `0–0.6 s` | Scale `0.8 → 1`, opacity `0.2 → 1`, `0.6 s ease`, single run |
| Loader idle | `0–3.3 s` | LED travelling wave, dot pulse, `3,000 ms` fake progress bar |
| Hard cut to chrome | `3.2–3.4 s` | Loader fades to `0` in `0.2 s` (removed `+0.6 s`); full frame already present; centre black ~`400 ms` (no chrome stagger) |
| Ship module fade-in | `3.9–4.5 s` | `300 ms` delay, then root opacity `0 → 1` (`0.6 s ease`); elements start dim at `0.3` |
| Side label draw-in | `~3.5–6.0 s` | Label lines draw via `stroke-dashoffset`, `1 s ease-out`, random start `-200..500 ms`, duration `0.4–1 s` |
| Ship power-up chain | `+2.9 s` first run (`+4.2 s` replay) | ~`12 s` sequence (`0.3 → 1` brightness via default `0.4–0.6 s ease`), replays every `47 s`: stardrive outline `0` → internals `+0.4` → port pylon `+0.06` (starboard uses `0.6 s` delay) → pylon internals `+0.7` → nacelle outline `+0.5` → coils `+1.0` (`100 ms × index`, `0.1 s` each) → saucer outline `+0.5` → collector `+0.3` (`0.15 s`) → saucer dimmers 1/2/3 (`+0.7`, `+1.0`, `+1.0`, hard display toggles) → idle loops `+2.0` `[code/measured]` |

*Cold/uncached hand-over `[measured]`*: loader UI appears ~`1.7 s`, bar completes `4.4 s`, dims `4.5–5.0 s`, main display fades in `5.4–6.0 s`, loader removed `6.0 s`. *Info popup (any time) `[code/measured]`*: `400 ms` delay; brackets slide `±300 px` (`300 ms` ease-out cubic); lights fade `300 ms` (`200 ms` overlap); title blinks `+150 ms`; text matrix `+100 ms`; exit reverses (lights `100 ms`, brackets `300 ms` ease-in quad, `80 ms` offset).

## Module changes, easing and stagger

Module switches follow one rule: **cut out, restyle frame, stagger in**—there is no exit animation `[measured]`.

| Elapsed after click | Event `[measured/code]` |
|---|---|
| `0 to <80 ms` | Old module DOM removed in a single hard cut; active selector gets outline highlight + `3.8 s` slow blink |
| `0–300 ms` | Frame elbows/bars reshape via global `0.4 / 0.6 s` transitions; background graphic shifts to per-module transform |
| `~300 ms` | Title and footer text swap + one-shot blink (`+50 ms` add, `+700 ms` remove; `400 ms` opacity `1 → 0.4 → 1`). Right-column title tab may blink for `~0.8–1.0 s` until the new module's start transition fires `[measured]` |
| `300–1,100 ms` | Module-intro timer chain (`300, 300, 200, 300, 300 ms`); root fades in (`0.6 s`); title colour bar appears; blocker element reveals via `scaleX` transition |
| `560–1,100 ms` | Clashing host chrome fades to `0` (`0.6 s`), then switches to `display: none` at `~1.1 s` |
| Complex intro (Warp Drive) | Initial `40–230 px` offsets (`-170 x`, `±100 y`, `+200 x`, `-160 x`, `+230 x`, `-40 x`) and opacity `0` applied with transitions disabled, then released over a 17-step chain (`60, 600, 1000, 300, 250, 200, 200, 400, 400, 150, 350, 600, 600, 200, 200, 1000, 100 ms`; ~`6.6 s`, scaled by `1 / 0.4 / 0.08`) `[code]` |
| Complex intro (Star Map) | Frame reshapes `240–480 ms`; map graphic fades up `1,040–1,700 ms`; full intro runs ~`15 s`. Clicking back during this intro had no effect, so return-from-map timing is `[uncertain]` |
| Return to home | Content cuts `<80 ms`; frame snaps back `0.6 s`; title flashes `"LOADING ..."` ~`300 ms`; ship fades in `300–800 ms`; power-up chain restarts at `+2.9 s` |

**Easing and stagger rules `[code]`:**
- **Defaults:** plain CSS `ease` everywhere—`600 ms` transform/opacity, `400 ms` fill/stroke, `200 ms` button filter, instant button press.
- **Special curves:** ship brightness steps `100–150 ms`; label lines `1 s ease-out`; info popup `300 ms` ease-out cubic / ease-in quad; nacelle panel `cubic-bezier(.3, 0, .09, 1)`; companion starfield frame morph `400 ms cubic-bezier(.55, -.63, 0, 1)` (anticipation overshoot).
- **Stagger & "init" trick:** Slide-ins (`40–230 px` translate + opacity) are positioned while transitions are temporarily disabled, then released by `60–1,000 ms` timer chains (typically `150–600 ms`), never via `animation-delay`. Per-index delays are used only for text rows (`160 ms × row × 0.25–1.5`) and warp coils (`100 ms × index`).

## Red alert

Toggled by a single root attribute; entry and exit are **symmetric transitions starting together at `t = 0`**, not a staggered chain `[code]`. *(Caveat: in-transition timing curves come from runtime probes rather than mid-motion frames `[uncertain]`.)*

- **Layout response (at 1920×1080, SVG scale `0.492`, settles ~`0.75 s`) `[measured/code]`:** Bottom bar group moves up `116 px` (`-236` SVG units); footer up `40 px` (`-80` units); left top group shifts left `351 px`, down `49 px` (`-713, +100` units) at scale `0.75`; right group shifts `+100` units at scale `0.75`; top-centre shifts `-60` units at scale `0.7`; gauges slide `350–380 px`; Red Alert button drops `~36 px` (`+73` units) and blinks on a `2 s` loop (dips at ~`0.2 s` and `0.8 s`); side display buttons blink on a `1.3 s` loop. Header title stays fixed; clashing bars fade out and switch to `display: none`.
- **Colour & module remapping `[measured/code]`:** ~70 fills and ~70 strokes transition over `0.4 s`. On the home EPS view, colour change is minimal beyond a red ship outline strobing on a `4.7 s` stepped keyframe (stroke-width `0 → 4 → 10 → 12 px`, opacity `0.8`). Other modules remap grey/cyan CSS tokens to orange/red, or hide bottom clusters behind `0.3`-opacity overlays.
- **Bottom bar wave maths `[measured/code]`:** Two mirrored rows of `86` bars (indices `6–91`; ~indices `6–45` visible at 16:9, scaling with aspect ratio). Rest sizes taper from `9×47 px` (index 6) to `3×33 px` (index 45) at ~`20.6 px` pitch. Each bar is a red base plus a half-width orange sub-rect (`scaleX 0.5`, pulsing opacity; sub-bars `scaleY 0.4 → 1 → 0.4`). Bars scale about their own centres on a `2 s ease-out` loop: `0%` `scale(0.7, 0.7)` → `37%` `scale(2.0, 1.0)` → hold to `42%` → rest by `70%` (peak = `2.86×` rest width, `1.43×` rest height at `+0.74 s`). Phase delay = `(index − 1) × 25 ms` (index 6 at `125 ms`, index 45 at `1,100 ms`), producing a symmetrical outward wave at ~`800 px/s`.
- **Central emblem (`x = 960`, bottom-centre, click target to cancel) `[measured]`:** Solid red wings `212×156 px` with rounded shoulders; central label block `126×33 px` (`0.59 W × 0.16 W`) holding bold condensed "ALERT" (`~0.10 W` cap height, estimated from outlined paths `[uncertain]`) above "CONDITION: RED" and short red end-tabs. Nine stacked bars above and nine below (`60×5 px`, `11 px` pitch, `44 px` orange inset line at `8 px` inset), static opacity tapering outward: `1.0` (inner 4), `0.8`, `0.65`, `0.5`, `0.35`, `0.2`. Same `2 s` loop: bars scale `(0.85, 0.7) → (1.05, 1.0)` at `15–30%`, return by `60%`; orange line `scaleY 0.4 → 1`; base opacity `0.75 → 1` (`5–40%`); outward phase step `54 ms` to `488 ms` at the outer bars.
- **Audio sequence (event order) `[measured/code]`:** On activation: (1) `t = 0 s` long warning tone (`2.06 s`, gain `0.65`); (2) `t = +1.0 s` executing chime (`1.42 s`); (3) `t = +2.3 s` alternating `5.02 s` siren loop (loops its first `2.0 s`; alternates between two variants across activations, random first choice; volumes `0.55` / `1.0`), with an optional power-up sweep around `+3.2 s`. On deactivation: immediate exit-task tone (`0.93 s`, gain `0.6`) and siren halts. A dedicated shortcut silences only the alert channel.

## Micro-motion families and performance

On the home view, ~`500` CSS animations exist (~`190` actively running) alongside ~`26` colour transitions per second `[measured]`. The core principle is **desynchronisation**: assign random periods, negative start delays, alternating/reverse directions, and mix smooth curves with hard-stepped holds.

| Family `[code/measured]` | Count | Period / cadence | Motion shape |
|---|---|---|---|
| Stepped indicator lights | 431 (173 active) | `13–42 s`, alternate, linear | Hard holds/jumps at opacity `1 / 0.4 / 0`; random delay `-0.35..-80 s` |
| Dash clip-mask bars | Few | `5–10` / `12–38` / `20–28` / `37–57` / `82–104 s`; companion blink `10.1–30 s` | Scale `0–0.85`; mixed `ease` / `ease-in-out` / `steps(7)` per keyframe; alternate or reverse |
| Indefinite blinks | Tens | `1.2–3 s` normal, `3–6 s` slow, `6–9 s` slower | Alternate; random negative delay within `-period..0` and random easing |
| One-shot & glitch blinks | On demand | `0.4–1 s` | `1 → 0.4 → 1`, plus a 14-keyframe glitch (`0 / 0.3 / 0.5 / 0.7`), weighted `3:3:1` (`+50 / -700 ms`) |
| Telemetry scan graphs | ~30 | `7.3–18.7 s` | Scan lines & moving boxes; linear alternate / alternate-reverse |
| Warp grid, field & ticks | ~25 | `7–47 s` (`17.3 s` grid line) | Slow drift and `stroke-dashoffset` travel |
| Random button recolour | 4 / `4.1 s` | Triggered after `1–2,500 ms` each | Label text re-randomised; `67%` also blink; `0.4 s` fill transition |
| Hull / saucer cell ticks | Ticks `1.1–1.9 s` | `30%` cells mutate; warning pair `13 s`; coils `1.3 s` (`60%`); bridge `0.9 s`; outer `1.39 s`; impulse `3.79 s` | Random class swaps with `0.16–0.4 s` fade |
| Text-matrix cascades | Several blocks | Reveal `160 ms`/row; shift `200 ms`/row; scatter `8 s`; row blinks `1.6–2.4 s`; wait `0–6 s` | Opacity `0 / 0.4 / 0.65 / 1`; reverse or shuffled order; optional `400 ms` dark phase |
| Rotating planet sphere | 1 | `12 s` | Continuous landmass translate |

*Sibling-display contrasts `[measured/code]`*: A denser bridge display spawns ~`2,500` animations at boot (chart ticks scaling `3.1 s` / fading `4.7 s`, long keyframe holds at `3%`, `35–37%`, `60–64%`); a minimal turbolift panel uses only a `1 s` countdown blink and `200 ms` dashoffset steps; a companion starfield view stays light at ~`47` animations (`430` SVG nodes), curtain covers, `0.8 s` flicker fades, and `26` scanner lights (`5.3 s`).

**Performance techniques `[code/measured]`:**
- Keep ~60% of motion on compositor-friendly `transform`/`opacity`; cap fill/stroke transitions at `0.4 s`.
- Pause inactive animations (`324` of `517` paused on main view) by toggling inherited CSS custom properties wired to `animation-play-state`; set occluded alert chrome to `display: none`.
- Gate every JS interval (`20` visibility checks) and pause JS animation engines when the document is hidden.
- Use `visibility` with `step-end` for hard blinks inside dash bars instead of opacity tweens.
- Budget `filter` carefully (`82` filtered buttons at `200 ms`, only `1` `will-change`) and avoid heavy SVG + CSS 3D combinations on weak GPUs. For new builds, add `prefers-reduced-motion` (freeze loops, cap fades `≤150 ms`) and cap active animations around `200` per module.

## Auto-mode state machine

Persisted settings: auto mode enabled by default, idle delay `120 s` (`15 s–60 min`), activity level (`high` / `normal` / `low`), allow/mute red alert, allow grayscale, allow display shift, and excluded-module pool `[code]`. URL query options can launch directly into active mode with temporary overrides that clear upon user interruption `[code]`.

**States & hand-back `[measured/code]`:** `OFF` → `IDLE` (countdown) → `ACTIVE` (status pill blinks). Default load enters `IDLE` automatically with no click (reaching `ACTIVE` around `t = 126 s` on a cold boot). Clicking the pill toggles mode; an adjacent trigger skips the idle countdown (first tick ~`0.6 s`). Any non-modifier keydown (excluding Ctrl/Meta/Shift/Alt/Tab), pointerdown, wheel, or touchmove **immediately deactivates** `ACTIVE`: runs the module deactivation hook, cancels all queued sub-actions, forces red alert off, restores the user's grayscale preference, pans back to centre, plays a descending two-tone exit cue, and restarts the `IDLE` countdown.

**Single master tick loop `[code]`:** Period `P` = `8.0 s` (high), `20.05 s` (normal), `47.15 s` (low). Every tick evaluates in order:

| Step | Rule & timing `[code]` | Observed behaviour `[measured]` |
|---|---|---|
| 1. First tick | Sync rare-event timers; schedule first red alert in `rand(4–13 min)`; if current module is excluded, switch immediately | Confirmed immediate sync |
| 2. Red alert | Toggle when elapsed exceeds timer; on `rand(8–31 s)`, off gap `rand(4–13 min)`; siren optionally muted | Normal: `18 s` on; High: `11–26 s` and `20–40 s` runs |
| 3. Grayscale | Turn on after `rand(8–15 min)`, turn off after `rand(2–3 min)` | Triggered at `690 s` (normal) and `791 s` (high) |
| 4. Display shift | Non-ultrawide only: eligible after `18P + 4 s` (`365 s` normal, `148 s` high), `20%`/tick to pan left/right (`50/50`); return eligible after `2P + 4 s` (`44 s` / `20 s`), `75%`/tick | High-mode shift windows `12–25 s`; normal right-shift at `712 s` |
| 5. Module swap | From tick 3+, if pool `> 1` and dwell `> Dc` (`73 s` high, `181 s` normal, `293 s` low) and `rand < 0.8`: uniform random pick excluding current (effective dwell ~`Dc` to `Dc + 2.5P`) | Normal: `182–199 s`; High: `78–97 s` in one run, but `180–200 s` in a URL-launched high run `[uncertain]` |
| 6. Module task | Queue module sub-actions at random offsets `0.5 s` to `S = max(min(0.67P, 5 s), P − 3 s)` (`5 s` high, `17 s` normal, `44 s` low) so actions never fire in lockstep | Continuous desynchronised micro-events |

**Per-module auto sub-actions `[code/measured]`:**
- *Home EPS:* `70%` reset rotation if rotated, else `17%` rotate by random `45°` multiple (`0.4–2 s` transition); `40%` recolour; `33–80%` toggle saucer lights; `8%` enlarge stardrive icon (reverts `2.5 s`).
- *Warp Drive:* `23%` extra effect; after `47 s` on variant A or B, `85%`/tick to swap (`75%` swap / `25%` alternate transition); else `3–9` independent micro-effects at `14–37%` each; tracer sub-view auto-exits after `25–70 s`. *(Warp-core explanation popup was never observed `[uncertain]`.)*
- *Stellar Cartography:* always engage auto-nav; `25%` cycle graph; `15%` toggle ship grid; `15%` toggle warp bar.
- *Picture-of-the-Day:* sends frame commands each tick (monitor lines, brightness drift, window tasks) plus `17–30%` each for opacity, bracket colour, sizing, scan effect, and random target; voice muted.
- *Fleet Directory:* `30%` reset to default if modified; else `6%` special, `39%` toggle one of four filters, `25%` random ship (ship also cycles on its own timer; info overlay slides in for ~`57 s` `[measured]`).
- *Autonomous-loop modules (no tick task):* starship blueprints replay line-draw intros every `23 s` / `27.3 s` / `47.3 s` in random colourways; DNA runs continuous codon-rebuild scans (`24–36 s` intervals); Star Map blinks labels ~`1 Hz` and slides its zoom indicator; Spacedock shuffles panels every `1.5–3.3 s`; Discovery plays a ~`100 s` sequential classified-decryption panel reveal `[measured]`.

## Module inventory

Thirteen primary modules share the host chrome (keyboard shortcuts: random module, home, red alert, fullscreen, mute, zoom-out, arrows/swipes for side pages and zoom, plus command-prefix module aliases) `[code/measured]`:

| Module | Role and key controls |
|---|---|
| Home (EPS power grid) | Top-view ship over radial power-grid saucer; `45°` rotation modes, blinking power cells, nacelle running lights |
| Starship blueprints (×3: classic, D, F) | Full-screen vector line art drawn on load over coordinate grid + spec block; toggles for blur, intro loop, random effects, random colourway |
| Dense engineering console (G) | Full-panel cutaway console with diagnostics, interactive memory-task game, and dedicated exit button |
| Classified decryption console (Discovery) | Top-view ship, staged "quantum decryption" diagnostic panels, and black-alert status widget |
| Warp Drive propulsion | Dual displays (A: reactant injectors; B: warp core & rotating coils) + Tracer walkthrough, pause, and intermix fuel controls (speed scales with ratio, default `22:1`, faster toward `1:1`) |
| Star Map | Alpha/Beta quadrant region grid, faction overlays, drifting starfield, 3D galaxy disc view, region picker |
| Astronomy Picture-of-the-Day | Live daily space-image viewer inside LCARS chrome with terminal loader, playlist, optional voice (needs internet) |
| Spacedock | 3D wireframe orbital station rings, spin/zoom controls, core wireframe toggle, hologram plates (heavy GPU load) |
| Stellar Cartography | Coloured nebula starfield projection, nav console, warp readout, live graphs, compass dial (needs internet) |
| DNA analysis | Genome comparison, 3D double-helix strip, base-pair stream, codon rebuild card, spin/freeze/bond/integrity controls |
| Fleet Directory | Glowing hull showcase with chroma / edge-trace / matrix / luma modes, ship carousel, specs, random-ship picker |

*Additional views `[measured/code]`*: Left diagnostic pan, Right settings pan, Zoom-out 3-screen ultra-wide triptych, settings/about overlays, and seasonal effects. In offline desktop builds, internet-dependent modules (Picture-of-the-Day and Stellar Cartography) are hidden, while multi-window tiling (`2/3/4/6` windows), synced red alert, and host CPU/RAM/bandwidth gauges are added `[code]`.

## Side pages and pan mechanics

Side pages are **not** mounted or swapped dynamically: the main MSD, frame chrome, and both side pages coexist inside one wide inline SVG, hidden (`visibility: hidden`) until revealed and controlled by one root attribute `[code/measured]`. Panning translates the shared root by exactly `960 px` (half of a `1920 px` viewport) left or right, leaving **50% of the main display anchored on screen** while the side page fills the other half edge-to-edge `[measured]`. Transition runs `0.6–0.8 s` with CSS `ease` (`±0.2 s` timing uncertainty `[uncertain]`); keyboard pan input is throttled at `900 ms` `[code]`.

| Side page (at 1920×1080) `[measured]` | Density & layout | Primary contents |
|---|---|---|
| Left (diagnostic / ventral) | ~60 labelled elements; tight `10–14 px` type, `8–12 px` gaps; every block bordered | Top dot-light bar & ship-class title; Ventral View radar dial + hull schematic; 2-col tile sidebar + XY zoom pad + 4-row table + About bar; dense `3×2` vertical slider meters (`6` meters, `85×300 px`, `0–100` scale); `3×3` utility button grid; bottom 5-tile strip |
| Right (settings / warp shell) | ~40 labelled elements; larger framed panels, more internal whitespace | Framed Static Warp Shell plot + XY & Y zoom pads + 4 named sliders + `4×4` numeric table; right column with Extra Screen Margin toggle, 4-square button block, decorative stripes; bottom row of 8 toggle tiles (`75×90 px`: Grayscale, Light Mode, Soft Glow, Buffer, numeric tiles) + bar meters |

## Star map intro and 3D idle camera

**Intro choreography (~`15 s`) `[measured/code]`:** `0–0.7 s` black frame → `1.9 s` tilted galaxy disc (aspect ~`0.45`) with radial sector lines → `3.5–5.0 s` tilts toward face-on, revealing sector cages and arm labels → `5.8–7.4 s` shrinks/slides up-left as quadrant labels appear → `8.3–9.1 s` perspective starfield grid sweeps past → `9.7–10.5 s` flat region grid → `11.4–12.1 s` faction cells fill by column (`delay = sqrt(column) × 130 ms`, `160 ms` each `[code]`) → `12.9–15.2 s` labels and side picker settle.

**Region ↔ Galaxy transitions `[measured/code]`:** Switching to Galaxy fades the region grid/labels over ~`4.5 s` while camera `z` tweens `15 → 14.9` (`600 ms`, in-out cubic); starfield and faction labels fly past (`0.7–1.6 s`), the tilted disc enters (`2.4 s`), settles face-on (`3.2–4.0 s`), and enters slow spin. Returning to Region takes ~`8.3 s` (disc tilts out `0–1.6 s`, recedes over grid `2–4 s`, starfield `5.6 s`, cells refill `6.4–8.3 s`).

**3D idle camera & geometry `[code/measured]`:**
- **Camera:** Fixed at `z = 14.9` with no orbit (defined zoom bounds `3–15` are unused in idle). All motion transforms the galaxy disc group instead.
- **Sway, spin & drift:** Tilt (`X`) sways `0 → -0.6` (`25%`) → `-1.3 rad` (`-74.5°`, `50%`) → `0` (`70–75%`) over `47.7 s` per pass alternating (`~95 s` full cycle, `0–4 s` pauses). Spin (`Z`) runs `0.32π → -0.42π → 0.3π` over `73 s` alternating (`0.2–3 s` pauses). Yaw oscillates `±9°` (`±0.05π`) over `11 s` alternating. Drift moves `Y` (`0.8 → 2.4 → 0 → 1`) and `Z` (`4 → 8 → 0 → 5`) on the same `47.7 s` loop, bringing the disc close near edge-on.
- **Depth without fog or particles:** Zero fog and zero particle systems; depth reads from ellipse projection, z-offsets, and opacity. The disc is a 16-segment textured circle (radius `10`, additive, depth-test off) stacked in three layers (`z = +0.5 / 0 / -0.5`, opacities `0.2 / 0.54 / 0.2`; middle layer pulses `5.17 s` with overshoot + `2 s` pause). Annular wireframe sector cages (inner `R 2.6`, outer `R 7`, 3 copies at line widths `3.5 / 4 / 5 px`, opacities `0.7 / 0.22 / 0.14`) share the `5.17 s` pulse. Arm arcs flicker every `3–9 s` (`1–3` steps, `250–1,200 ms`); text-sprite labels blink every `7.013 s` (`5–10` labels to `13%` opacity). Region view uses a `24×13` cell grid (opacity `0.6–0.9`) where `65%` of `1 s` ticks mutate `1–4` cells plus a `110 ms` number flicker.
- **Planar 2D mode:** Decelerates idle sway over `0.8 s` and halts until 3D is re-selected; settle tween tilts `X` to `-0.7..-1.1 rad` (`1.3 s`) then `0` (`1.4 s`) with a `0.8 s` Y/Z bump, freezing face-on with sector cages visible.
- **Map autopilot `[code]`:** Region → Galaxy: `60%` after `13 s` (first visit) or `30%` after `39 s`; `40%` show-all, `20%` per toggle. Galaxy → Region: `30%` after `39 s`; `20%` arcs, `23%` info text (min `13 s` gap), `15%` info panel; 3D→2D `30%` after `31 s`; 2D→3D `75%` after `15 s`; pause `25%` after `30 s`; resume `80%` after `8 s`.

## Sound map by event type

Audio relies on a compact bank of short cues varied by playback rate (`0.5–1.5` for confirmation stacks; `0.93–1.1` for random UI blips) and staggered multi-hits (double/triple rising or falling steps for toggles and sliders) `[code]`. An ambient bed loops a ~`4.0 s` low hum layered with sparse `0.07 s` computer blips at random intervals (gain `0.2–0.6`, `25%` rate-shifted `0.83–1.2`) `[code]`. *(Ambient blips and random rate shifts cause slight run-to-run variation `[measured]`.)*

| Event type | Cue type and timing `[measured/code]` |
|---|---|
| Control / rail / card press | Short confirmation beep stack (`6–17 ms`) |
| Open module (standard / heavy / map) | Affirmative chime (`+430 ms`) + processing chatter (`+2.65 s`); or accent beep (`+1.0 s`) + deployed chime (`+2.9 s`); or long-task tone (`+1.66 s`) |
| Exit module to home | Short beep (`14 ms`) + negative/exit tone (`+180 ms`) |
| Red alert ON | Long warning tone (`2.06 s`, gain `0.65`, `0 s`) → executing chime (`1.42 s`, `+1.0 s`) → alternating `5.0 s` siren tracks looping `0–2 s` (`+2.3 s`) + optional power-up sweep (`+3.2 s`) |
| Red alert OFF | Exit-task tone (`0.93 s`, gain `0.6`, `6 ms`); siren stops immediately |
| Side pan (Left / Right) | Short beep (`2 ms`) + negative/settle tone (`+0.9 s`) |
| Zoom out / zoom normal | Out: deployed chime (`7–11 ms`) + optional power-up sweep (`+1.3 s`); normal: short beep (`5 ms`) |
| Auto mode ON / OFF / interrupt | Pill ON: negative tone (`16 ms`) + low warning (`+3.7 s`); pill OFF: double short beep (`27 ms`); user interrupt: descending two-tone exit cue |
| Visual filter toggle / mode switch | Rising/falling short beep pair (`6 ms`); off adds power-down sweep (`+500 ms`); mode switches fire power-up sweep + accent beep (`~560–585 ms`) |
| Mute / unmute | Mute is silent; unmute immediately restarts the ambient hum loop (`3 ms`) |
| Boot after audio enabled (~`3.6 s`) | Ambient hum starts → short beep → negative/status tone (`+1.2 s`) → processing chatter (`+2.2 s`) |
| System alerts & state transitions | Distinct low & high warning tones; denied/error negative tone (`~1.0 s`); power-up & power-down sweeps (`~2.0 s` each) |

## MSD systems dependency graph and status states

Derived from TNG-era technical-manual documentation `[code/reference]` to ground interactive MSD logic (note: colour coding is not specified in those manuals and must come from the LCARS palette; the closest canon analogue is the bridge "main situational monitor" cross-section mirrored in Main/Aft Engineering; software-defined panels poll every `30 ms` and lock to full-capability layouts on alert). Navigational deflector internals are an undocumented gap `[uncertain]`.

| System | Placement / units | Dependencies & outputs | Limits, readouts & fault cascade |
|---|---|---|---|
| Warp core | Engineering centerline | Needs deuterium (shared w/ impulse), antimatter, dilithium; feeds plasma via 2 conduits + EPS taps (`5 / 10 / 20 m`) | Intermix `~25:1` idle, `10:1` W1, `~1:1` W8; `~715 atm`; cochranes: W1=`1`, W6=`392`, W9=`1,516`. Fault: vent plasma → impulse; ejection `~0.08 s` |
| Warp nacelles | 2 nacelles; `18` coil pairs + `18` injectors each | Plasma conduits; injector rate scales w/ warp; timing offsets steer | Shields cut coupling `≤32%`; nacelle loss risks hull split; `10` explosive latches jettison at `~30 m/s` |
| EPS grid | Microwave waveguides + saucer cross-connect | Main from warp + impulse; aux from saucer impulse + fusion | `~36 h` reduced backup; external spine umbilicals supply power when docked |
| Impulse | Main deck 23, saucer deck 10; tanks deck 9 | Shared deuterium; outputs `10¹⁴–10¹⁷ W` | Auto-derate `>101%` throttle, hard cap `115%`; aligned to ship axis when docked |
| Deflector shields | `12` generators (`5` primary d10, `3` eng d31, `2`/nacelle) | EPS + liquid-helium cooling (`~208 MW`) | Cruise `~5%` (`~1.15 GW`); alert `85%`; up to `7` sync (`~2.7 GW`); backup `65%` for `12 h`; blocks transporters & cuts warp `≤32%` |
| Structural integrity (SIF) | `5` groups (`3` saucer d11, `2` stardrive d32) | EPS; saucer relies on stardrive SIF until separated | Hull deforms `~7.4 m/s²`, irreversible damage `~19.5 m/s²`. Loss ladder: `2` down = Yellow; `3–4` = Yellow + decel; all `5` = Red |
| Inertial damping / gravity | Damping d11 & d33; `4` gravity zones (`400`/saucer, `200`/eng) | EPS; stators need power pulse every `~60 min` | Gravity holds `~240 min` before dropping to `0.8 G`; crew injury `~30 m/s²` |
| Tactical | `12` main + `2` lateral phaser arrays (`~200` emitters each); `2` torpedo tubes (d25 & d35, `4` loaders each) | Phasers draw from warp core; saucer core takes tactical on separation | Phaser recharge `0.5 s`; full-power endurance `~45 min` (`~15 min` saucer impulse); cancelling red alert unloads armed warheads |
| Life support | Highest priority; saucer d6/9/13, eng d11/21/24; `52` shelters (`65` crew each) | Shared air, power, water; `2` primary air systems + `3rd` backup | Primary switchover `~96 h`; `3rd` gives `50%` for `24 h`; shelters `36 h`; fires held by force fields or vacuum vent; lifeboats `≤1,400` |
| Computer & ODN | `3` cores (`2` hot-redundant saucer d5–14, `1` eng d30–37; `~380` subprocessors, `3.35` cochrane field); `5` main + `2` backup optical buses | EPS | Spare core auto-promotes on failure; secondary loads (holodeck) suspended |
| Transporters | Personnel: `4` saucer d6, `2` eng d14; cargo d4, d38–39; `6` emergency (out-only); `17` emitters, `15` sensor clusters | Mode buffers (`1`/pair, `~87 s` reset), coils, scanners; blocked by shields | Pattern hold `≤420 s`; `≥2` faulty scanners force abort |
| Sensors & separation | Long-range behind main deflector (forward backup); `18` separation latches | Deflector `>55%` blanks some long-range sensors; umbilicals sever sequentially | Separation tolerates `~1.5` faults/`10` dockings; saucer warp field decays `~2 min` |

**Operating states:** *Cruise* = min bridge crew `4`, `1` SIF + `1` shield generator per hull. *Yellow alert* = full-capability panels, auto Level 4 diagnostics, Ops suspends non-readiness work. *Red alert* = bridge powered up, tactical ready, shields `85%`, emergency viewport release armed. *Damage readouts* = SIF groups down, shield generator states, EPS tap flows, tube load state, transporter buffer timers, latch count, air-processor and fire-field status.

## Author design rules and lessons

Paraphrased from the creator's development logs (note: roughly a third of log entries were unavailable, and build/art authoring tools are undocumented `[uncertain]`):

- **Keep idle screens alive:** design autopilot as a "simulated user" so fullscreen displays double as living ambient consoles.
- **Use controlled randomness:** anchor sequences to recognizable focal points (e.g., line reveals starting on the primary hull before branching randomly) so motion feels organic rather than noisy.
- **Give users granular control:** expose timing, activity level, module exclusion, red-alert mute/volume, grayscale, and shareable URL presets that clear cleanly on user interruption.
- **Enforce host-frame unity:** every module should share the host palette and chrome geometry while earning its own signature intro animation and domain-linked tempo (such as scaling propulsion speed with intermix ratio).
- **Make heavy overlays optional:** allow toggling grids and glow off, and warn users before enabling bright/light display modes.
- **Respect weak hardware:** warn where SVG + CSS 3D transforms may stutter or crash, and offer pre-rendered video fallbacks.
- **Design standalone builds to be offline-first:** package desktop apps self-contained, automatically hide internet-dependent modules, and support multi-window tiling with synchronised alert states.

## How to use this when building

- [ ] **Drive motion from state + global CSS transitions:** put `0.6 s` transform/opacity and `0.4 s` colour defaults on SVG elements, use a transition-disabled init flag for slide offsets, and stagger reveals with timer chains rather than `animation-delay`.
- [ ] **Cut out, restyle, stagger in on module swaps:** skip exit animations (`<80 ms` hard cut), let the chrome reshape in `~300 ms`, then run a distinct per-module intro with cancelable timers.
- [ ] **Build a self-starting idle autopilot on one master clock:** enter `IDLE` automatically (default `2 min`) with an `OFF / IDLE / ON` pill, drive everything from one tick interval (`8 / 20 / 47 s`), and scatter sub-actions randomly across `0.5 s .. P − 3 s`.
- [ ] **Guarantee instant, clean user hand-back:** on any input, immediately clear red alert, temporary filters, side pans, and pending timers, play an exit audio cue, and restart the idle countdown.
- [ ] **Make Red Alert symmetric and unchained:** trigger layout compression, colour remapping, a `2 s` outward-travelling bar wave (`25 ms`/bar phase), a clickable central emblem, and a 3-stage audio sequence (`0 s` warning → `+1.0 s` executing → `+2.3 s` alternating `2 s` siren loop) from one root toggle.
- [ ] **Desynchronise micro-motion and budget GPU cost:** assign random periods, negative delays, and mixed smooth/stepped keyframes, pause off-screen/hidden loops via CSS custom properties + visibility listeners, cap active animations at `~200`/module, and support `prefers-reduced-motion`.
- [ ] **Pan side pages on one wide canvas:** pre-render left diagnostic and right settings panels inside the main SVG and pan `50%` of viewport width (`0.6 s ease`) so half the primary display stays anchored.
- [ ] **Layer lightweight 3D views without heavy shaders:** fake galaxy depth with multi-layer additive discs, pulsing wireframe cages, and slow alternating group sway/spin (`47–73 s`) rather than fog or particle systems, and offer a frozen planar 2D mode.
- [ ] **Synthesise variety from a tiny audio cue palette:** pitch-shift and multi-stack short confirmation tones, pair a looping ambient hum with sparse soft blips, and keep mute silent while resuming the ambient bed immediately on unmute.
- [ ] **Ground MSD readouts in a real dependency graph:** link alerts and damage displays to causal cascades (warp/impulse → EPS → shields/SIF/life support, shields blocking transporters and cutting warp coupling, SIF generator-loss ladder driving Yellow/Red states).