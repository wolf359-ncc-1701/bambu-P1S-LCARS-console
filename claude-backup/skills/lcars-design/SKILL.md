---
name: lcars-design
description: Build interfaces, dashboards, slides, posters, kiosks and motion graphics in the LCARS / Okudagram tradition, at the level of serious fan work. Covers four distinct dialects chosen by use case: a dense engineering console, a HUD framing immersive imagery, a physical fixture panel, and a saturated other-fleet command console. Use when the user asks for LCARS, Okudagram, Star Trek UI, starship console, sci-fi control panel or 24th-century computer styling, in any medium.
---

# LCARS design

LCARS is not one look. Serious work chooses a dialect from what the screen is **for**, and the rules of one dialect are mistakes in another. "Flat, no glow" is correct for a console frame and wrong for a viewscreen. Orange pastel blocks are the 1990s TV cliché; most of the time they are not the right answer.

## Step 1: pick the dialect from the use case

Ask what a person does in front of this screen. Decide, and state the choice in one line.

| Dialect | Person is... | Use for | Reference | Starter |
|---|---|---|---|---|
| **console** | monitoring and diagnosing for hours | dashboards, ops and monitoring, system maps, data-dense slides, posters of a system | [references/console.md](references/console.md) | `assets/console.html` + `console-modules/` |
| **viewscreen** | looking at something else; the UI must get out of the way | video, maps, 3D or photo backdrops, ambient and wallpaper pages, full-bleed title slides | [references/viewscreen.md](references/viewscreen.md) | `assets/viewscreen.html` + `viewscreen-modules/` |
| **fixture** | using one thing, for one purpose, standing up | kiosks, door or room signs, lift or booking panels, single-task tools, product hero pieces | [references/fixture.md](references/fixture.md) | `assets/fixture.html` + `fixture-modules/` |
| **vanguard** | commanding a different ship from a different era | a brand that needs to be bold and futuristic, launch pages, game UI, title sequences | [references/vanguard.md](references/vanguard.md) | `assets/vanguard.html` + `vanguard-modules/` |

Read [references/framework.md](references/framework.md) first, for any dialect: it defines the application every LCARS screen is built as (shell plus modules, the motion contract, autopilot, and the systems model behind an MSD). Then read the chosen dialect reference and start from its starter.

What to copy with a starter (keep the relative paths, or inline everything when the deliverable must be a single file):
- always: the dialect's HTML, its `*-modules/` folder, `lcars-kit.js`, `lcars-core.js` and `fonts/`;
- console and vanguard: also `lcars-ships.js`;
- sound: `lcars-sounds.js` and `sounds/` go together. The sound files are the user's own licensed library: copy them only into the user's own projects, never into something handed to others without asking. Without them, delete the `lcars-sounds.js` script tag and its `LCARS.sfx.attach` line; `LCARS.audio` then plays its synthesised tones. Before drawing any ship or central diagram, read [references/line-art.md](references/line-art.md).

Don't blend dialects in a screen. A console can contain a viewscreen panel, and a fixture may open to reveal a console, but each surface obeys one grammar.

## Step 2: what is common to all four

- **Composed, not reflowed.** Draw one SVG at a fixed coordinate size (1920x1080, or larger) and scale it to fit, letterboxed on black. For other aspect ratios, design extra "wing" columns revealed only when there is room. On phones, compose a dedicated portrait stage rather than shrinking the desktop one until it is illegible.
- **Frames are filled paths, not strokes or CSS borders.** That gives exact control over bar thickness and both radii. Use `LCARS.elbow()`.
- **Real content first.** Keep everything real in the `CONFIG` object and show it at the most legible sizes. Filler numbers are texture; they must never be mistaken for data, so never fill in a figure the reader would believe. Ask or leave it out.
- **Nothing is ever fully still and nothing ever syncs.** Use many tiny elements on unrelated periods (4.7s, 13s, 29s, 47s), negative random delays, and small state flips on fast clocks. One large animation is the mark of an amateur.
- **Discrete state changes.** A control responds by flickering through 3 to 5 steps, not by easing softly.
- **Layered depth by opacity.** Most things sit at .4 to .85; inactive neighbours fall to .09 to .45.
- **Alert is a layout state,** not a banner. The composition itself makes room and recolours.
- **Accessible anyway.** Every SVG button needs `role="button"`, `tabindex`, an accessible name and keyboard parity (`LCARS.block` with `btn: true` does this). Honour `prefers-reduced-motion`. Start with audio off. Real values must meet contrast, even when decoration does not.

Type: Antonio for console and fixture, Oswald for viewscreen, Teko for vanguard, bundled in `assets/fonts/` (OFL; link `fonts/fonts.css` and copy the folder with the page, so it works offline and from file://). All uppercase. For Chinese, pair with Noto Sans SC (weight 500 to 700, tracking 0), set about 8% smaller than the Latin, and avoid fake horizontal condensing unless asked.

## Step 3: build

Load order: `lcars-kit.js` (primitives), `lcars-ships.js` (vessel line art), `lcars-core.js` (application layer). The console starter shows the full pattern: `console.html` is the shell and `console-modules/*.js` are modules and side pages, each registered on a global list (`window.CONSOLE_MODULES` and `window.CONSOLE_PAGES`; the others use `window.FIXTURE_MODULES`, `VG.MODULES` and `window.VS_MODULES`).

To adapt a starter: replace `CONFIG` completely, then search the copied files for leftover demo names (Meridian, Hesper, Corvane) and remove them; delete the demo modules the task does not need and write the ones it does, each with its own composition, intro chain and autopilot tasks; and replace the demo ship with a drawing of the user's actual subject, bound to a systems graph (see line-art.md).

`lcars-kit.js` offers `stage`, `elbow`, `rrect`, `sector`, `block`, `pill`, `lights`, `gaugeV`, `gaugeH`, `trackBar`, `leader`, `boot`, `every`, `wireButtons`, seeded `rng`, filler `FMT` and `audio`. Read the starter for how they compose. Replace the demo content and adapt the composition; don't leave it as a re-skinned demo. The large drawing at the heart of a console is what gives it character. Keep a real blueprint-quality drawing there, of a vessel or the user's own system, and never a generic chart.

**Medium notes**
- Slides: export stills by rendering a stage per slide with `scripts/render-check.mjs`, or use the dialect's stage inside an HTML deck. One idea per slide.
- Video: drive the same SVG with a seekable timeline (HyperFrames or GSAP skills if available), replacing random timers with seeded values so each frame is reproducible.
- Print or Photoshop: flat fills only, built at exact radii. `#FF977B` and the saturated vanguard blues dull in CMYK, so warn the user.

**Sound.** `assets/lcars-sounds.js` maps sampled console sounds onto presses, module opens, page shifts, alerts and system events (see framework.md, Sound); load it after the core and call `LCARS.sfx.attach(app, { base: 'sounds/' })`. `LCARS.audio.chirp` synthesises original tones as a fallback. If the user has their own sound files, wire them with `LCARS.audio.load({ press: 'sounds/press.mp3' })` and `LCARS.audio.play('press')`; a missing file falls back to the synth. Don't download or bundle franchise sound effects into deliverables on your own.

**Naming.** Ships of the user's fleet take the prefix and registry the user specifies. For Federation Starfleet vessels this is `U.S.S.` with an `NCC-` registry (for example `U.S.S. Meridian • NCC-80419`). Keep this in `CONFIG.ship`, never hard-coded.

**Motion is most of the quality.** A static screenshot that looks right can still feel dead. Before reporting, watch boot, a module change, red alert and two minutes of autopilot. Check that:
- the frame arrives first, then structure, then content, then micro detail;
- nothing moves in lockstep;
- input hands control back at once.

## Step 4: the review is the job

Render it and look at it. Run:

```bash
node scripts/render-check.mjs <path-to-html> <output-dir>
```

The default steps shoot the boot screen, press Enter to leave the loader, then shoot main, a later frame and red alert. Pass a JSON list of steps (`wait`, `key`, `click`, `shot`) as a third argument for other states, for example `[{"key":"Enter","wait":5000},{"key":"d","wait":3500,"shot":"module"}]`. It exits 1 on page errors and warns when sound files are missing.

Then check each state (main, alert, each module, boot) against this list, and fix what fails before reporting:

1. **Squint test.** Does the frame recede and the content lead? If the frame is the loudest thing, darken it.
2. **Rhythm.** Do all rows, gaps and columns land on the dialect's pitch? Measure rather than estimate.
3. **Collisions.** Nothing crosses unintentionally. Check every state, since alert and module changes move things.
4. **Density.** Are there large dead areas with nothing at any scale? Add micro-structure (lights, ticks, tiny captions), not larger things.
5. **Hierarchy of colour.** Count the hues. Accent colours should be rare enough to mean something.
6. **Motion.** Capture two frames a few seconds apart and compare. Something small should have changed, and no big thing should have moved without cause.
7. **Interaction.** Press every control, including by keyboard. Check for console errors.
8. **Real content** remains the most legible thing on screen, in English and Chinese if both are used.

If you have a reference the user admires, compare side by side at the same resolution and name concrete differences. "Looks similar" is not a finding.

## Originality and rights

Learn from the work of others, including fan projects such as meWho's, by studying proportions and behaviour. Do not lift their code, SVG art, images or audio: unlicensed work stays its author's even when it is on the web, and appearing in many places is not a licence. Draw original diagrams; don't copy ship schematics or use franchise emblems unless the user supplies them.

The LCARS look is associated with Star Trek, whose trademarks belong to CBS Studios. Fan, personal and internal use is usually low risk. For commercial or public branded work, avoid franchise names and insignia, and tell the user the inspiration may need a legal check.
