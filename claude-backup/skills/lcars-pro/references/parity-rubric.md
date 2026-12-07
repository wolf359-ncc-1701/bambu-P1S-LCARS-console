# Parity rubric: judging an LCARS display system against a reference

Use it to decide whether a new console is at least as good as a reference you admire. Twelve axes; each is scored 0-10 for both sides, using a measurement where one exists and a blind visual review where it does not. A side passes when its total is not below the reference and no axis trails by more than 1 point. Anything that trails is named in the report with the evidence.

Reference values below come from observing Titan.DS (meWho) in the user's own research notes; they are numbers and behaviours, not code or art.

| # | Axis | Measured by | Reference behaviour to meet or beat |
|---|---|---|---|
| 1 | Boot and loader | blind visual review of the boot state, plus a timeline check | Loader panel with pulsing bars and dots, fake 3 s progress that also waits for fonts and sounds, audio enable/disable, build label, hard cut to a complete frame, then the home module fades in at reduced brightness |
| 2 | Hero drawing (MSD) | blind review of `main`: criteria diagram + density | Blueprint-grade vessel with about four line weights, systems drawn as groups, one concentrated fault region, labelled leaders |
| 3 | Module breadth and difference | module count (script) and a blind review of a montage | 13 modules, each a different composition; target at least 11 |
| 4 | Module intro | `motion.mjs` filmstrip of each opening (beats visible: empty, structure, ghost, ignition, set piece, idle) plus the `check-module.mjs` motion phase | Cut out, 1.2-2.4 s empty beat with a LOADING MODULE title, restyle frame, stagger in; uneven delays 60-1000 ms; a per-module opening of 8-18 s ending in one large hero move; cancellable; opening at least 1.5% of the picture per 400 ms and still evolving after 5 s |
| 5 | Micro-motion density and desync | `shoot.mjs` motion step: mutationsPerSec, elementsChanged, changedPct; `motion.mjs` idle window: change per 100 ms and screen updates per second (60-100 Hz, compositor-driven); the hero must keep moving, not only lights | About 500 CSS animations with about 190 running, about 26 colour transitions per second, per-element random period, negative delay and direction; nothing in lockstep |
| 6 | Red alert | blind review of `alert`, plus behaviour check | Layout makes room (bars rise, instruments shrink), bar wave with a 25 ms stagger per bar on a 2 s loop, emblem, outline strobe, sounds in sequence, per-module recolour |
| 7 | Autopilot | scripted run with `?automode=high&idle=5` and an event log | Self-starting idle countdown, one fixed tick (8/20/47 s), random sub-actions offset 0.5 s up to tick length minus 3 s, module changes after a dwell, rare alert and grayscale, instant hand-back on any input |
| 8 | Side pages and zoom-out | blind review of `left`, `right`, `zoom` | One panorama pan of half the stage width (0.6-0.8 s ease), pages pre-rendered and hidden, zoom-out overview |
| 9 | Sound mapping | count of mapped events, audio off by default | Presses, module open, page shift, zoom, alert sequence, warnings, ambient blips; pitch variation; mute key |
| 10 | Performance | `shoot.mjs` fps and node counts in the same environment | 3200 nodes, groups paused when hidden, animation-play-state switched per module, visibility gates |
| 11 | Input and accessibility | key script and a11y lint | D random module, Shift+D home, R alert, F fullscreen, M mute, Z zoom, arrows pan, URL parameters; every SVG button keyboard operable; reduced motion honoured (Titan has none, so this one is a lead) |
| 12 | Offline and packaging | open from `file://` with the network off; screenshots at 16:9, ultra-wide and portrait | Works offline from one folder; aspect-ratio wings or a dedicated portrait stage |

## Visual criteria (used by `review.py ab` and `review.py score`)

`frame`, `diagram`, `density`, `colour`, `type`, `authentic`, each 0-10 where 5 is competent, 7 is polished and 9 is indistinguishable from a professional production. The reviewer sees only the two screens, never which is the reference, and every pair is scored in two runs with the sides swapped by different seeds.

## Mapping states to axes

| Axis | States reviewed |
|---|---|
| 1 | `boot` |
| 2 | `main` |
| 3 | one screenshot per module |
| 6 | `alert` |
| 8 | `left`, `right`, `zoom` |

## Reading the judge

The model judge is noisy and its absolute scores drift between batches. In one project the same reference image scored 7.08 in one batch and 8.83 in another, and an unchanged page scored 7.4, then 6.3 and 6.5, two batches later. Treat a swing of one point on a single state as noise.

- Compare REF minus OURS inside one batch, run every batch twice with the sides flipped, and re-run an identical batch before believing a change. Give a verdict only from the pooled means of three or more batches.
- Its gap lists contradict each other from run to run (bold against muted, round buttons against flat bars, "add coral" against "less coral"). Act on a remark only when it repeats over several batches, and prefer a measurement against the reference: the luminance histogram of the hero drawing (median, 10th and 90th percentile), the share of warm and of blue pixels, the stroke-weight classes.
- Head-to-head beats absolute scoring. Put two of your own versions side by side as one pair, run both orders, and read the wins: two requests answer a design question. In this project a variant with more coral lost four comparisons out of four, which the noisy absolute scores could not show; a red-alert contour, a side-elevation ship and a tidier main drawing each won two out of two, and heavier outer elbows tied.
- Capture the two versions identically. An image taken from the starter file (five modules, so the right-hand navigation stops early) lost 2 to 0 against one taken from the scaffolded site (eleven modules) for three states, and the judge's reasons named the truncated column; re-captured from the same site, two of those three comparisons reversed. Read the reasons for a confound before trusting a verdict.
- `scripts/fingerprint.py` measures what the judge talks about without asking it: lit, warm and blue pixel share, flat-fill share, strong-edge share, luminance histogram distance, and where the visual mass sits. Use stricter thresholds for "blue" than slate-blue frames (a JPEG reference and a PNG capture differ right at the slate boundary). In this project the reference carried about twice our warm share, which tempted a coral change that the head-to-head then rejected, so treat a measured gap as a hypothesis and test it.
- Worked example: the reference saucer has a median luminance of 26 and about a tenth of its area pure black. Our first volume-shaded saucer measured 34 with no black at all, and four batches in a row asked for "less cyan wash, deeper black voids". Matching the reference's histogram (a third of the cells left empty, stepped dark tones, dim interior lines) answered that remark and is a change you can verify without the judge.

## Verdict

Write `docs/scorecard.md` with the twelve rows (reference value, our value, difference, evidence link), the total for each side, and the list of axes that trail by more than 1 point with the cause. Do not round a trailing axis up.
