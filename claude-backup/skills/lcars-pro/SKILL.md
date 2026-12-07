---
name: lcars-pro
description: Build, verify and score LCARS / Okudagram interfaces at fan-grade quality - Titan.DS-class multi-module console displays, dashboards, kiosks, viewscreens, posters, slides and motion graphics. Use whenever the user mentions LCARS, Okudagram, Star Trek UI, a starship or engineering console, an MSD, a sci-fi control-room or wall display, or a Titan.DS-style screen, even if they never say LCARS. Ships four dialects (console, viewscreen, fixture, vanguard), a scaffolder, an 11-module console library, headless check, screenshot and parity tools, blind side-by-side scoring against a reference, and a serial Gemini forge for bulk generation through a local router. Supersedes lcars-design.
---

# LCARS pro

LCARS is not one look. Serious work chooses a dialect from what the screen is **for**, and the rules of one dialect are mistakes in another. "Flat, no glow" is correct for a console frame and wrong for a viewscreen. Orange pastel blocks are the 1990s TV cliché; most of the time they are not the right answer.

This skill adds a practical layer on top of the four dialects: a scaffolder that makes a clean project in one command, a library of console modules, tools that check, photograph and measure a page headlessly, a way to score a page blind against a reference, and a forge that lets a cheaper model write modules and reviews while you orchestrate. Everything below is run from this skill's folder (or by absolute path). Node scripts need `playwright-core`, found from the current folder first, then next to the script.

## Quick start: a console display

```bash
node scripts/scaffold.mjs my-site --ship Tethys --registry NCC-82041 --name TETHYS.DS --sounds
node scripts/shoot.mjs my-site/index.html my-site-shots     # screenshots + metrics, exit 1 on page errors
node scripts/lint.mjs my-site                               # leftovers, bare timers, missing files, a11y
```

Then replace the content in `CONFIG` (and the fleet, charts and texts the modules show) with the user's real subject, and iterate with the review loop in step 4.

## Step 1: pick the dialect from the use case

Ask what a person does in front of this screen. Decide, and state the choice in one line.

| Dialect | Person is... | Use for | Reference | Starter |
|---|---|---|---|---|
| **console** | monitoring and diagnosing for hours | dashboards, ops and monitoring, system maps, data-dense slides, wall displays, posters of a system | [references/console.md](references/console.md) | `assets/console.html` + `console-modules/` |
| **viewscreen** | looking at something else; the UI must get out of the way | video, maps, 3D or photo backdrops, ambient and wallpaper pages, full-bleed title slides | [references/viewscreen.md](references/viewscreen.md) | `assets/viewscreen.html` + `viewscreen-modules/` |
| **fixture** | using one thing, for one purpose, standing up | kiosks, door or room signs, lift or booking panels, single-task tools, product hero pieces | [references/fixture.md](references/fixture.md) | `assets/fixture.html` + `fixture-modules/` |
| **vanguard** | commanding a different ship from a different era | a brand that needs to be bold and futuristic, launch pages, game UI, title sequences | [references/vanguard.md](references/vanguard.md) | `assets/vanguard.html` + `vanguard-modules/` |

Read [references/framework.md](references/framework.md) first, for any dialect: it defines the application every LCARS screen is built as (shell plus modules, the motion contract, autopilot, the systems model behind an MSD). Then read the chosen dialect reference. Before drawing any ship or central diagram, read [references/line-art.md](references/line-art.md). Don't blend dialects in one screen: a console can contain a viewscreen panel, and a fixture may open to reveal a console, but each surface obeys one grammar.

## Step 2: what is common to all four

- **Composed, not reflowed.** Draw one SVG at a fixed coordinate size (1920x1080) and scale it to fit. Wider screens reveal wings (the console grows sideways up to 480 units a side and shows the side pages' inner edges); for phones compose a dedicated portrait stage instead of shrinking the desktop one.
- **Frames are filled paths, not strokes or CSS borders.** Use `LCARS.elbow()`.
- **Real content first.** Keep everything real in `CONFIG` and show it at the most legible sizes. Filler numbers are texture and must never be mistaken for data; never fill in a figure the reader would believe.
- **Nothing is ever fully still and nothing ever syncs.** Many tiny elements on unrelated periods, negative random delays, small state flips on fast clocks. One large animation is the mark of an amateur.
- **Discrete state changes** (3 to 5 flicker steps, not soft easing), **layered depth by opacity** (.4 to .85 active, .09 to .45 inactive), **alert is a layout state**, not a banner.
- **Accessible anyway.** Every SVG button has `role="button"`, `tabindex`, an accessible name and keyboard parity (`LCARS.block` with `btn: true` does this). Honour `prefers-reduced-motion`. Audio starts off. Real values meet contrast even when decoration does not.
- **Type:** Antonio for console and fixture, Oswald for viewscreen, Teko for vanguard (bundled in `assets/fonts/`, OFL). All uppercase. For Chinese pair with Noto Sans SC (500 to 700, tracking 0), about 8% smaller than the Latin.

## Step 3: build

**Scaffold.** `node scripts/scaffold.mjs <dir> --ship <Name> [--name X.DS] [--registry NCC-#####] [--class "X Class"] [--dialect console] [--modules a,b,c] [--sounds]`. It copies the starter as `index.html` with the chosen modules (side pages, events and shared helpers always come along), kit, core, ships and fonts, rewrites `CONFIG`, replaces the demo names, and removes the sound layer unless `--sounds` finds a library (`LCARS_SOUNDS_DIR`, else `~/.claude/skills/lcars-design/assets/sounds`). Sounds are the user's own licensed files: copy them only into the user's own local project, never into a package or something handed to others without asking.

**The console module library** (`assets/console-modules/`, navigation order):

| id | Room | Notes |
|---|---|---|
| `home` | Master systems display | top-down vessel from `LCARS.ships.plan`, systems graph, power-up chain |
| `propulsion` | Warp drive | warm header frame, warp core, nacelles, plasma and coil panels |
| `fleet` | Fleet directory | roster, viewer with chroma / edge / matrix / luma filters, spec panel |
| `cartography` | Stellar cartography | pan and zoom chart, course table, side readouts |
| `map` | Star chart | 3D galaxy and region chart in one world, camera moves between views |
| `blueprint` | Starship blueprints | three vessels, plan and profile, dimension lines, section cuts, title block, colourways |
| `station` | Spacedock | live 3D wireframe station on a canvas, ghost to ignition and dolly-in opening, zoom steps, cradle table |
| `genome` | Genome analysis | wide 3D double-helix strip (spinning rungs, tilt sweep), dense codon field, matrix, protein card, integrity test |
| `observatory` | Observatory feed | procedurally drawn sky images, entry list, terminal |
| `engcon` | Main engineering | cutaway with a systems graph, diagnostics, memory-task game |
| `classified` | Classified data | scripted decryption sequence over about 100 s |

Plus `pages.js` (left and right side pages, settings) and `events.js` (events nobody can trigger: info windows, spotlights, voice lines). The navigation column holds up to 14 modules.

**Shell behaviour you get for free:** keys `D` random module, `Shift+D` home, `1`..`0` modules by position, `R` red alert, `Z` and Up/Down zoom-out overview, Left/Right side pages, `F` fullscreen, `M` mute; URL parameters `?module=<id>`, `?automode=high|normal|low`, `?idle=<s>`, `?exclude=a,b`, `?gov=1`; an Auto pill (idle, then active, instant hand-back on any input); wings on ultra-wide screens; modifier keys pass through to the browser.

**Writing a new module.** Follow the contract in framework.md section 1 and the rules in [references/forge-workflow.md](references/forge-workflow.md); copy the idioms of `home.js` and `fleet.js`. Verify it in the real shell with `node scripts/check-module.mjs <module.js>`: registration, shape, the content area filled, alive but not chaotic, at most 200 running animations, every autopilot task runs, red alert on and off, leaving the module, that the shell-owned areas (title elbow at x231-413 y60-160, build label at x231-413 y864-888) are untouched, and, with GPU rendering, the motion phase (opening, idle, update rate).

**Adapting a starter by hand** (instead of the scaffold): replace `CONFIG` completely, search for leftover demo names (Meridian, Hesper, Corvane), delete the demo modules the task does not need, write the ones it does, each with its own composition, intro chain and autopilot tasks, and replace the demo vessel with a drawing of the user's actual subject bound to a systems graph. The large drawing at the heart of a console is what gives it character: a real blueprint-quality drawing of a vessel or of the user's own system, never a generic chart.

**Medium notes.** Slides: render one stage per slide and export stills, or use the dialect's stage inside an HTML deck; one idea per slide. Video: drive the same SVG with a seekable timeline, replacing random timers with seeded values. Print or Photoshop: flat fills at exact radii; `#FF977B` and the saturated vanguard blues dull in CMYK, so warn the user. Applications rather than displays: read [references/app-layer.md](references/app-layer.md).

**Motion is most of the quality.** A still that looks right can feel dead. Read [references/motion.md](references/motion.md) before writing any module's `enter()`. The short version: the shell cuts to the module and holds its layer hidden for 1.5 s under a LOADING MODULE title (`beat`, a core option or a module property); then the module opens in beats of 8 to 14 s (structure draws in, ghost, ignition with a flare, one set piece by the hero) and afterwards the hero keeps moving at a readable scale. Continuous motion is compositor work (`assets/lcars-motion.js`: `LCARS.motion.spin, sway, scan, pulse, ghost, ignite, powerOn, draw, hero, tilt, glow`), JavaScript only flips discrete states and sequences. Framed panels use `LCARS.panel` (header bar, elbow, stem, notches) rather than 1 px boxes. Before reporting, watch boot, a module change, red alert and two minutes of autopilot, and record the openings with `scripts/motion.mjs`.

## Step 4: the review is the job

Render it, measure it, and look at it.

```bash
node scripts/shoot.mjs <page> <outDir> [--steps @scripts/steps/console-default.json] [--viewport WxH]
node scripts/parity.mjs <page> <outDir> [--quick]        # keys, offline, reduced motion, aspect coverage, autopilot
node scripts/motion.mjs <page> <outDir> --segments @segs.json   # real-time GPU recording: filmstrips and motion.json per module
```

`shoot.mjs` saves the states you ask for and writes `metrics.json`: page errors, DOM and SVG node counts, running animations, frame rate, and for a `motion` step the pixels changed and the DOM mutations per second (so CSS-driven and JS-driven motion compare fairly). Then check each state against this list and fix what fails:

1. **Squint test:** does the frame recede and the content lead?
2. **Rhythm:** do rows, gaps and columns land on the dialect's pitch? Measure.
3. **Collisions:** nothing crosses unintentionally, in every state (alert and module changes move things); captions never touch scales or borders.
4. **Density:** no large dead areas; add micro-structure (lights, ticks, tiny captions), not larger things.
5. **Colour hierarchy:** count the hues; accents rare enough to mean something; no saturated multi-hue polygon fills, no loud button fills.
6. **Motion:** two frames a few seconds apart differ a little and no big thing moved without cause.
7. **Interaction:** press every control, by keyboard too; no console errors.
8. **Real content** stays the most legible thing on screen.

**Against a reference the user admires,** do not say "looks similar": score it blind. Take the same states from both, then

```bash
node scripts/sheet.mjs --a <refDir> --b <oursDir> --out <dir1> --seed 1
node scripts/sheet.mjs --a <refDir> --b <oursDir> --out <dir2> --seed 1 --flip 1   # exact complement
python scripts/review.py ab --pairs <dir1> --pairs <dir2> --out <outDir>
```

`review.py ab` sends each pair image (reference and ours side by side, sides swapped between the two runs, at most 5 images per request) to a model that does not know which is which, and writes per-state, per-criterion scores and a gap list for your side. The pass rule and the twelve axes (boot, hero drawing, module breadth, intros, micro-motion, red alert, autopilot, side pages, sound, performance, input, offline and aspect) are in [references/parity-rubric.md](references/parity-rubric.md). Fix real defects yourself; send craft-level items (line-weight hierarchy, layering, density) as patch jobs with your own current screenshot attached, never the reference.

**Deciding between two of your own versions:** do not use absolute scores against the reference; they drift by about a point between batches. Run the two versions as a pair (`sheet.mjs --a <versionA> --b <versionB>`, both orders, `review.py ab`): two requests settle a design question, and a version that wins in both orders is a real preference. Capture both versions the same way (same page, same modules, same state): in one project an image taken from the starter file, which loads five modules, lost to one from the scaffolded site only because its navigation column looked truncated, and the judge's reasons gave it away. For a judge-free check, `python scripts/fingerprint.py --a <refDir> --b <oursDir>` prints pixel statistics per state (lit, warm and blue share, flat fills, line density, luminance histogram and mass-layout distances); see "Reading the judge" in [references/parity-rubric.md](references/parity-rubric.md).

## Bulk work through a local Gemini router (forge)

When there are many independent pieces or you need an independent reviewer, use `scripts/forge.py` (generate, validate, repair) and `scripts/review.py` through the local router; see [references/forge-workflow.md](references/forge-workflow.md). Four rules protect the account behind the router: **one request at a time** (the client locks across processes and waits between requests), **a big `max_tokens`** (65536; reasoning counts against it), **few requests** (batch images, patch instead of regenerating), and **never print or copy the key**. A failed round feeds the validator's output back to the model, so write validators whose failure text says what to fix (`check-module.mjs` does).

## Originality and rights

Learn from the work of others, including fan projects such as meWho's Titan.DS, by studying proportions and behaviour. Do not lift their code, SVG art, images or audio: unlicensed work stays its author's even when it is on the web. Draw original diagrams and vessels; do not copy ship schematics or use franchise emblems unless the user supplies them. When a generator model writes drawings, show it only your own screens and a list of craft problems, never the reference.

The LCARS look is associated with Star Trek, whose trademarks belong to CBS Studios. Fan, personal and internal use is usually low risk. For commercial or public branded work, avoid franchise names and insignia, and tell the user the inspiration may need a legal check.

## References and scripts

| File | Read when |
|---|---|
| [references/framework.md](references/framework.md) | always: shell, modules, motion contract, autopilot, systems model, sound |
| [references/console.md](references/console.md), [viewscreen.md](references/viewscreen.md), [fixture.md](references/fixture.md), [vanguard.md](references/vanguard.md) | the chosen dialect |
| [references/line-art.md](references/line-art.md) | drawing any vessel or central diagram |
| [references/parity-rubric.md](references/parity-rubric.md) | judging against a reference |
| [references/forge-workflow.md](references/forge-workflow.md) | bulk generation or independent review through the router |
| [references/motion.md](references/motion.md) | writing or judging any opening, hero animation or idle motion |
| [references/reference-study.md](references/reference-study.md) | what a mature multi-module display does, with measured numbers |
| [references/app-layer.md](references/app-layer.md) | turning a display into a real application |

Scripts (`scripts/`): `scaffold.mjs`, `shoot.mjs`, `check-module.mjs`, `lint.mjs`, `parity.mjs`, `sheet.mjs`, `fingerprint.py`, `router_client.py`, `route.py`, `forge.py`, `review.py`, `render-check.mjs` (the older screenshot script, kept). Self-tests: `python scripts/test_router_client.py`, `test_forge.py`, `test_review.py`, `test_fingerprint.py`; `node scripts/test_lint.mjs`, `test_scaffold.mjs`.
