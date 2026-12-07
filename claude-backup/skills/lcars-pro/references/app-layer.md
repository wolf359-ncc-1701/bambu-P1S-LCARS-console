# From display to application: LCARS in a real app

Turning an LCARS console from a decorative screen into an always-on appliance UI requires fixed geometry, instant feedback, hardware-safe power management, and clean data separation. The rules and numbers below are distilled from a working 640×360 Vue 3 + TypeScript printer console targeting old Android WebViews (Chrome 57+).

## 1. Stage recomposition for a small screen

Instead of responsive reflow, the app keeps a fixed-height stage and scales it as a single unit onto black letterboxing (`stage.ts`, `lcars.css`).

| Parameter | Value / Rule | Purpose |
|---|---|---|
| Base stage | `640 × 360` px (`BASE_W`, `STAGE_H`) | Matches a landscape phone (Redmi Note 4X) 1:1 in CSS px. |
| Wide-screen wing | Up to `780` px (`MAX_W`), minimum `72` px (`MIN_WING`) | Ultra-wide screens (e.g. 19.5:9) reveal a right wing (`stage.wing`) instead of black bars; narrower extras letterbox. |
| Portrait screens | `vh > vw * 1.15` | Locks width to `640` (`wing = 0`), rotates `90deg`, scales by `min(ah/640, aw/360)`. |
| WebView CSS floor | Chrome 57+ rules in `lcars.css` | Core styles forbid flex `gap`, `inset`, `backdrop-filter`, `box-shadow`, and `blur`; colour changes are instant, and only `opacity`/`transform` transition. |
| Resize safety | Ignore `!vw \|\| !vh`; throttle with `rAF` | Survives mid-layout zero-size WebView frames; skips `transform` (`'none'`) at 1:1 scale with zero offset. |

**Bezel alignment and calibration (`align.ts`, `stage.ts`):**
- Physical enclosures obscure edges. `align.ts` stores four `insets` (`t`, `r`, `b`, `l`) and an `offset` (`x`, `y`) in **real device pixels** (`CSS px × devicePixelRatio`), converting via `alignCss()` during stage fit so a 10 px nudge is physically consistent across builds.
- **Safe clamps:** Each inset is capped at `span / 4` (leaving at least half the screen); offset is capped at `±span / 4`. Clamping runs both on edit (`clampInset`, `clampOffset`) and inside `stage.ts` so settings transferred from a larger screen can never push the console off-screen without overwriting saved values.
- **Live calibration:** `startAlign()` snapshots the current state and sets `align.editing = true` (which freezes pixel drift); `selectEdge(e)` toggles between moving one edge and moving the whole stage by `step` (`1–100` px, default `10`); `endAlign(keep)` commits or reverts; `resetAlign()` clears insets/offset while keeping `step`.

## 2. Component set and input ergonomics

Overlays (confirm, keypad, notices) are rendered once by the shell and invoked through promise/state helpers in `ui.ts` (`notice()` auto-clears after `3600 ms`; `run()` wraps async commands with `ok`/`deny` cues and red error notices). A dedicated viewscreen component is not in the attached files (only `.vs-t`/`.vs-k`/`.vs-st` CSS hooks and `LHoloPrinter` inside `LStandby.vue`).

| Component | Interface (Props / Service / Emits) | Notes |
|---|---|---|
| `LBtn.vue` | Props: `label`, `sub?`, `code?`, `tone?` (`'g3'`), `shape?` (`''\|'pl'\|'pr'\|'pp'`), `active?`, `disabled?`, `dot?`, `aria?`, `sound?` (`'press'`). Emit: `press`. | Active state uses `t-on` (black fill + 2 px `--ft` outline). Centred (`pp`/`.ctr`) labels apply optical ink centring (`applyOptical`). |
| `LToggle.vue` | Props: `on`, `label`, `sub?`, `disabled?`, `compact?` (cap `72 → 50` px). Emit: `toggle(boolean)`. | Dark label bar + instant-flip capsule end-cap; plays `toggleOn`/`toggleOff`. |
| `LSlider.vue` | Props: `value` (live), `target` (setpoint), `min?` (`0`), `max`, `step?` (`5`), `w?` (`220`), `h?` (`26`), `n?` (`24`), `color?`, `hot?` (`>62%`), `unit?` (`'°'`), `disabled?`, `aria?`. Emit: `commit(number)`. | Lit cells show live value; bracket marks setpoint (always shown, even at `min`); drag previews and commits only on release. |
| `LSeg.vue` | Props: `value`, `max`, `target?`, `n?` (`20`), `w?` (`160`), `h?` (`10`), `gap?` (`2`), `color?`, `hot?` (`>60%`), `off?`, `pulse?`. | Read-only SVG segmented bar; `pulse` steps the leading lit cell at `0.7s step-end`. |
| `LKeypad.vue` | Service: `keypad({ title, sub, value?, min, max, unit?, maxLen?, presets? }) => Promise<number \| null>`. | Opens `fresh: true` (first digit replaces existing value); per-digit pitch; out-of-range `SET` flashes `kp-deny` (`340 ms`) + `deny` cue. |
| `LConfirm.vue` | Service: `confirmPanel({ title, body, ok, cancel, tone?: 'o'\|'r'\|'c' }) => Promise<boolean>`. | Plays `confirm` on open; `cancel` / `set` on choice. |
| `LBoot.vue` | Emit: `done`. | 24-cell bar gating on `Antonio` font load (`1200 ms` race) + first printer push; exits at `progress ≥ 1 && elapsed > 1400 ms`, hard cap `3200 ms`, or click; `300 ms` fade. |
| `LRedAlert.vue` | Store-driven (`device.print_error` + lazy HMS tables). | Chevron emblem, 36 outward-pulsing pillars, `Resume`, `Alert Log` (`/alerts`), and `Ack` (`ui.ackedError`). |
| `LStandby.vue` | Emit: `wake`. | Black AOD layer with `LHoloPrinter`, clock/date, job progress/temps, and 6-line live or layer-estimated G-code window. |
| `LLights.vue` | Props: `n?` (`6`), `seed?` (`1`), `period?` (`[1.2, 3]`), `palette?`. | Irregular cluster gaps via `(i * 7 + seed * 3) % 5 === 0`; animated by `v-amb`. |

**Touch and keyboard ergonomics:**
- **Instant press flash (`ambient.ts`, `lcars.css`):** Android WebViews often skip `:active` on a 40 ms tap. The shell calls `hitFrom()` on `pointerdown` to flash a `var(--o6)` block on `::before` (`z-index: -1`, `isolation: isolate`) for `170 ms`, alternating `.hit-a`/`.hit-b` to restart without forced reflow and clearing by `220 ms` timer (never `animationend`). Retained under reduced motion because it is feedback, not decoration.
- **Pointer hygiene:** `LSlider` uses `touch-action: none`, tracks only `e.isPrimary` + one `pointerId`, detects portrait rotation (`r.height > r.width * 2`) to read `clientY`, and cancels on `pointercancel`, `window.blur`, unmount, or mid-drag `disabled`. `LStandby` wakes on `pointerdown.prevent.stop` and swallows the trailing `click` in capture phase (up to `700 ms`) so wake taps never hit buttons beneath.
- **Keyboard parity:** `LBtn` (`e.detail === 0`) and `LToggle` (`KeyboardEvent`/`detail === 0`) trigger `hit()`; `LToggle` exposes `role="switch"` + Enter/Space; `LSlider` exposes `role="slider"` + Left/Right `nudge()`; `LKeypad` binds `0–9`, `Backspace`, `Enter`, `Escape`; `LConfirm` binds `Enter`/`Escape`; `LStandby` wakes on any `keydown`.

## 3. Motion in an app

- **Pure-CSS staged intro (`lcars.css`):** `releaseChain()` in `ambient.ts` is now a no-op. Elements carry `.stg` (`stgStamp`, `.27s step-end backwards`: `0%→0`, `1%→.55`, `34%→.15`, `67%→1`) or `.stg.sx` / `.stg.sy` (4-step axis wipes: `0 → .3 → .6 → .85 → none`). Two delay chains control arrival on DOM insertion (including `v-if` branches):
  - Main page chain `data-o="1..6"`: `0.06, 0.36, 0.66, 0.86, 1.16, 1.76 s` (uneven cadence: frame → structure → content → controls → detail).
  - Quick overlay/sub-pane chain `data-q="1..5"`: `0.04, 0.10, 0.16, 0.22, 0.28 s`.
- **Stepped one-shots:** `flk1` (`120 ms`), `flk2` (`180 ms`), `vtk` value-change tick (`240 ms` via `v-tick`, batched per `rAF` in `pulse()` to avoid reflows—bind only to discrete values, never live temperatures), `strobe` (`280 ms × 4` main nav; `.s3` `200 ms × 3` sub-tabs via double-`rAF` `useStrobe()`), and `sweep` (`420 ms` alert entry).
- **One shared ambient clock (`ambient.ts`):** Every `v-amb` / `ambientAdd` light runs as a state machine (`lightCycle` steps opacity `1 → .4 → .1 → .85` over random `[1.2, 3]` s periods) on a single `100 ms` interval—at most 10 cheap writes/sec. Disconnected nodes (`!el.isConnected`) auto-prune and stop the timer when empty. `LRedAlert.vue` likewise steps all 36 bars from one `100 ms` timer (2 s loop, `25 ms` outward stagger) to avoid 36 GPU composited layers.
- **Visibility and reduced motion:** `ambient.ts`, `LRedAlert.vue`, and `LStandby.vue` bail on `document.hidden`; `LStandby.vue` runs its `~12 fps` (`80 ms`) toolhead `rAF` loop only when `holo && printing`. `@media (prefers-reduced-motion: reduce)` kills CSS animations/transitions and disables `ambientAdd`, `flick`, and `pulse`.

## 4. Always-on concerns

An appliance phone glued next to a printer runs for weeks (`kiosk.ts`, `standby.ts`, `night.ts`). Everything degrades to a no-op when `window.P1ScreenBridge` is absent.

| Light state | Backlight (`LEVEL`) | When used |
|---|---|---|
| `full` | `-1` (system) | Active user or red alert; also restored on page reload. |
| `print` | `0.5` | Print running, no recent touch. |
| `night` | `0.18` | Active user during night window (caps brightness even if idle dimming is off). |
| `standby` | `0.08` | Standby screen over a running print. |
| `ambient` | `0.035` | Standby screen with no active job. |
| `sleep` | `0.035` + `setSleepAllowed(true)` | Optional idle screen-off (`sleepIdle`) to save the LCD backlight. |

- **Standby & wake:** Enters standby after `3 min` idle (`STANDBY_AFTER_MS`), stopping the camera; holds off standby/sleep for `10 min` after a job finishes (`AFTER_JOB_MS`). Backlight policy polls every `20 s`, while `wake()` lifts dimming immediately on touch and `wakeScreen()` turns a sleeping panel on for alerts or new jobs. On reload, `initKiosk()` explicitly resets `setBrightness(-1)` and `setSleepAllowed(false)` because native window flags survive reloads.
- **Night mode (`night.ts`):** Daily hour window `[from, to)` (default `23`–`7`, wraps midnight; `from === to` disables). Mutes event audio (touch feedback and red alert still play), caps brightness at `night`, and prevents job completion from lighting the screen.
- **Burn-in / image-retention guard:** Main stage shifts through 8 offsets within `±2 px` every `30 min` (`stage.ts`, paused while aligning). `LStandby.vue` drifts through 8 offsets up to `±14 px` X / `±12 px` Y every `90 s`.
- **Thermal & frame-time governor (`kiosk.ts`):** Polls battery every `20 s`; `tier` drops from `'high'` to `'low'` at `≥ 42 °C` (`HOT_ON`) and recovers at `≤ 38 °C` (`HOT_OFF`). Independently, `reportFrame(ms)` ignores pauses `> 200 ms`, drops to `'low'` after `> 40` frames `> 28 ms`, and holds `'low'` for at least `5 min` (`300000 ms`) + `> 600` fast frames before climbing back.
- **Persistence:** All `localStorage` access is wrapped in `try/catch` (private mode / bad JSON) with validated defaults: `lcars_dim` (bool, default on), `lcars_standby` (bool, on), `lcars_sleep_idle` (bool, off), `lcars_sound` (bool, off), `lcars_night` (JSON `{ on, from, to }`, integer hours `0–23`), and `lcars_align` (JSON `{ insets, offset, step }`, finite rounded numbers, step `1–100`).

## 5. Internationalisation

- **Single language per control:** `LBtn` renders one language at a time (`label` + optional same-language `sub`), avoiding cluttered bilingual labels.
- **Unified Latin/CJK font stack (`lcars.css`):**
  - Latin and digits always render in `Antonio` (`100 700`, `font-display: block`, Latin `unicode-range`).
  - Chinese glyphs come from two custom OFL subsets (`cjk-fonts.css`, built by `scripts/build-cjk-fonts.py`) whose outlines are pre-scaled and raised to match Antonio's capital/digit ink centre and line box, so both scripts share one font size and line height.
  - **Size split:** Labels `13 px` and up use `WD-XL Lubrifont` (`'LCARS Label SC/TC'`, single weight, `font-synthesis: none` to block fake bold); body text `12 px` and under (plus confirm/keypad/alert/date/file text at any size) uses `Glow Sans Condensed` (`'LCARS Hei SC/TC'`). Cross-script common glyphs sit in lazily loaded chunks; English mode downloads none.
- **Script overrides & tracking:** `--lfont` and `--lfont-body` are redeclared in full on `[lang=zh-Hant]` and `[lang=zh-Hans]` (CSS `var()` resolves at use site; HMS tables exist only in Simplified, so `LRedAlert.vue` tags fault text with `hmsLang(locale)`). `.lcars:lang(zh)` zeroes letter-spacing (`.cap` too), except `.lb` adds `0.02em` because Lubrifont sets tight. Optical centring re-runs when `locale` changes; `LStandby.vue` formats dates per locale (`zh-TW`/`zh-CN`/`en-GB`); English `voice:*` audio cues stay silent in Chinese (`voice.allowed()`).

## 6. Sound

Sampled LCARS cues (`sfx.ts`) use Web Audio decoded once into an in-memory `AudioBuffer` map (using callback `decodeAudioData` for old WebViews) with a fixed low master gain (`0.35`). Sound is **off by default** (`lcars_sound`).

- **Event mapping:** 28 cues in `CUES` cover tactile actions (`press`, `nav`, `toggleOn/Off`, `key`, `set`, `cancel`, `commit`, `deny`, `confirm`, `blip`), printer/job events (`ok`, `printStart`, `printDone`, `pause`, `feed`, `fed`, `dryOn/Off`, `library`, `ready`, `autoOn`, `handback`), alerts (`caution`, `alertOn`, `klaxon`, `alertOff`), and English voice lines (`voice:diagnostic` 15 min gap, `voice:library` 60 min gap, `voice:unable` 4 s gap). Telemetry never makes sound.
- **Variation & throttling:** Pools (`keyok1..4`, `blip`) and playback-rate jitter (`[.97, 1.03]`; keypad digits `.92 + digit * .02`) avoid mechanical repeats. Per-cue `gap` (`65 ms` on keys up to `6000 ms` on `caution`) starts only when playback actually fires. Idle unmuted consoles emit a soft `blip` (`vol [.1, .14]`) every `25–55 s`.
- **Freshness & red alert:** Tactile cues drop if decode exceeds `400 ms` (events `4000 ms`). `alertStart()` plays `alertOn`, waits `2300 ms`, then loops `klaxon` for at most `min(duration * 3, 9) s`; an `alertGen` counter blocks late decodes after dismissal.
- **Unlock, prewarm & mute:** Capturing listeners on `pointerdown`, `touchend`, `click`, and `keydown` call `ctx.resume()` plus a silent 1-sample (`22050 Hz`) buffer for Android 7 WebViews, warming 11 tactile cues immediately and 8 event cues `3000 ms` later. Muting (`setSound(false)`) or `document.hidden` stops the klaxon, zeroes gain on mute, and calls `ctx.suspend()`. Night mode (`quiet.active()`) blocks non-tactile cues except `alertOn`.

## 7. Data binding and fault cascades

`systems.ts` models the printer as a 7-node replicator plant driving both MSD blocks and readouts through `[data-sys]` (`off` `--g3` 0.5 opacity, `standby` `--g5` 0.7 opacity, `nominal` `--c4`, `caution` `--o4`, `alert` `#FF4A2E`).

| System | Upstream `DEPS` | Raw state rules (`DevicePrint`) |
|---|---|---|
| `link` | — | MQTT connected + device present → `nominal`; else `off`. |
| `stores` | `link` | No AMS → `off`; any AMS `humidity >= 4` → `caution`; else `nominal`. |
| `feed` | `link` | `tray_now !== tray_tar` → `caution`; `255` → `standby`; else `nominal`. |
| `core` | `link` | Nozzle: `target <= 0` → `temp > 50 °C ? caution : standby`; else `\|target - temp\| > 3 °C ? caution : nominal`. |
| `pad` | `link` | Bed: same thermal rule with `35 °C` cold threshold and `3 °C` band. |
| `coolant` | `link` | `fan_gear > 0` → `nominal`; else `standby`. |
| `chamber` | `core`, `pad`, `feed` | `print_error` or `Failed` → `alert`; `Prepare`/`Slicing`/`Pause` → `caution`; `Running`/`Finish` → `nominal`; else `standby`. |

- **Cascade rule:** Evaluated in topological order (`RANK`: `off 0`, `standby 1`, `nominal 2`, `caution 3`, `alert 4`). If any upstream feed is `off`, dependents (except `chamber`) become `off`; if an upstream feed is `alert`, dependents ranked below `caution` escalate to `caution`.
- **Whole-frame condition:** `condition` sets `data-alert` on the shell (`none` offline, `red` on `print_error`, `yellow` on `Pause`/`Failed`/any `hms`, `green` otherwise), recolouring `--fa/--fb/--fc/--ft`. Non-Vue MQTT link changes trigger reactivity via `linkVersion.value`; `etaAt()` freezes the final predicted end time at `Finish`/`Failed` (`min(lastEta, now)`) so completed jobs stop drifting with the clock.

## 8. Testing and release habits

No test files are included in the attached excerpts, but four production engineering habits are clearly visible:
- **Version & build tagging:** `LBoot.vue` renders `import.meta.env.APP_VERSION`; `kiosk.ts` attaches `window.__BUILD_ID__`, route URL, and User-Agent to every remote error log.
- **On-device + remote diagnostics (`kiosk.ts`):** Global `error` and `unhandledrejection` handlers write to a 30-entry in-UI ring buffer and flush up to 50 entries every `5 s` (and on `pagehide`) to `POST /api/log` (enabling `keepalive` only when payload `< 20000` bytes).
- **Unmistakable simulation mode (`lcars.css`):** `.lcars[data-sim]` switches the frame to violet (`--fa: #4c3f7a`, `--fb: #8a74d0`, `--ft: #C4B2FF`) so simulated runs can never be mistaken for live hardware while still allowing yellow/red alerts to override.
- **Pure, headless logic:** Stage sizing (`stageWidthFor`), night windows (`inWindow`), alignment clamps (`clampInset`, `clampOffset`), system graphs (`computeSystems`), and ETA pinning (`etaAt`) are exported as pure functions independent of DOM/Vue.

## Before shipping an LCARS app

1. Lock stage height and scale cleanly onto black; only expose a wing column past a clear width threshold (`≥ 72 px`).
2. Avoid modern CSS features that break older target WebViews (no `backdrop-filter`, `box-shadow`, or `blur`; keep colour swaps instant).
3. Clamp all persisted bezel insets and offsets at runtime so settings from another screen cannot hide the UI.
4. Flash press feedback on `pointerdown` (not `:active`), and mirror it for keyboard activation.
5. Guard drag controls against multi-touch, portrait rotation, `pointercancel`, `blur`, and mid-drag disable; swallow wake-tap clicks on standby overlays.
6. Drive staged reveals with pure CSS `step-end` animations and consolidate decorative lights onto one coarse (`100 ms`) clock.
7. Pause every timer, `rAF` loop, and Web Audio context when `document.hidden`, and honour `prefers-reduced-motion`.
8. Reset native brightness and screen-sleep flags on startup so reloads never inherit stale dimmed/sleep states.
9. Implement both pixel drift (main + standby) and an idle screen-off option for LCD backlights.
10. Gate heavy GPU views behind thermal (`42 / 38 °C`) and frame-time hysteresis (`5 min` hold) so hot devices do not flap.
11. Wrap every `localStorage` read/write in `try/catch` and validate ranges on load.
12. Match CJK and Latin cap/digit metrics into one line box, separate label vs body sizes (`13 px` cutoff), and disable `font-synthesis`.
13. Default sound to off, unlock Web Audio on real user gestures with prewarming, throttle cues, and respect night mode.
14. Derive system states and cascades from a single dependency graph so frame condition, MSD, and readouts never disagree.
15. Stamp build/app version in boot UI and crash logs, and style simulation mode with an unmistakable frame colour.