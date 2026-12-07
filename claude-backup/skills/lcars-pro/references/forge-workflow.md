# Forge workflow: bulk work and reviews through a local Gemini router

Use this when a build has many independent pieces (modules, drawings, docs) or needs an independent reviewer, and the model that is orchestrating should stay cheap. A local OpenAI-compatible router (default `http://127.0.0.1:8045`, configured by the `local-router-model` skill) serves the Gemini models; the orchestrating model writes briefs, runs the scripts below, and inspects results.

## The rules that protect the account behind the router

- **One request at a time.** `scripts/router_client.py` takes a cross-process lock, waits at least 8 s between requests (`ROUTER_MIN_GAP`), and retries only 429 and 5xx, at most twice (after 45 s and 90 s) while still holding the lock. Never start two router jobs side by side, and never loop faster than the client allows.
- **Give `max_tokens` room.** Default 65536. Reasoning tokens count against it, and a small budget makes the router answer 500.
- **Keep the number of requests low.** Batch images into one review request (at most 5 pair images per request: models skip states when given more), send full context once per job, and prefer patch rounds over regeneration.
- **The key never leaves the config file.** Do not print it, copy it or pass it on a command line.
- Prompts go to a third-party model: leave out personal data, local paths and anything the user would not publish.

## Scripts

| Script | Use |
|---|---|
| `route.py` | One call: `--prompt/--prompt-file`, `--file` (appended), `--image`, `--out`. `--list-models` shows ids (`-low/-medium/-high` suffixes pick the thinking level; the router may serve `-high`). |
| `forge.py run <job.json>` / `run-many <dir>` | Generate, validate, repair. Sequential. Stops at the first router error instead of hammering it. |
| `review.py ab/score/code/distill` | Blind side-by-side scoring, single-screen scoring, code review, free-form distillation. All take `--dry reply.md` for offline tests. |
| `check-module.mjs` | The validator for a console module: registration, shape, content area filled, alive, animation budget, every autopilot task, alert on/off, leaving the module, page errors. Its FAIL lines are written for a model to act on. |

## A job file

```json
{ "id": "station", "model": "gemini-4-neon", "system": "work/briefs/system-module.md", "prompt": "work/briefs/station.md",
  "context": ["references/console.md", "references/framework.md", "assets/lcars-kit.js", "assets/lcars-core.js",
              "assets/console-modules/home.js", "assets/console-modules/fleet.js"],
  "images": [], "mode": "files", "targets": ["assets/console-modules/station.js"],
  "validate": ["node scripts/lint.mjs assets/console-modules/station.js",
               "node scripts/check-module.mjs assets/console-modules/station.js --out work/station/check"],
  "rounds": 3, "max_tokens": 65536 }
```

- `mode: "files"`: the reply contains whole files in fenced blocks whose first line is `FILE: <path>`; use for new files.
- `mode: "patch"`: the reply contains `FILE:` plus SEARCH/REPLACE blocks; use for edits to existing files (matching tolerates trailing whitespace; an empty SEARCH creates the file).
- `targets` is an allow-list: anything else a reply tries to write is refused and reported back to the model. Every file is backed up before the first write; a router error restores the originals.
- A failed round sends the validator output back as the next user message, so write validators whose failure text says what to fix. A truncated reply (`finish=length` or an unclosed fence) asks the model to resend only the unfinished file.

## What makes a brief work

1. State the identity (id, label, title), the composition with coordinates, the content, the intro, the ambient motion, the autopilot tasks and the red-alert behaviour. Vague briefs give generic screens.
2. Attach the authoritative sources (the dialect reference, the framework, the kit and core, two finished modules) instead of paraphrasing APIs.
3. Put the quality bar and the known mistakes in the system brief. Blind reviews of earlier work are the best source: chunky capsule bars, blurred heat maps, captions touching scales, shouting codes over names, saturated polygon fills, loud button fills.
4. Show only your own screens to the model, never the reference. Use the reference only for scoring.
5. Run one job first, look at its screenshot, fix the system brief if the output is systematically off, then run the rest one after another.

## Motion jobs (patch mode)

Motion is a separate pass on a finished module. Use `system-motion.md`-style rules: the module's look, names, data and controls stay; only `enter()`, an idle and small wrapper groups change; edits are SEARCH/REPLACE blocks; the attached context is the motion reference (`references/motion.md`), `lcars-motion.js`, `lcars-core.js`, `lcars-kit.js` and the module itself. The brief is a timeline with numbers: what happens at 0 to 1.5 s, 1.5 to 4.5 s and so on, ending with the hero's set piece and an idle list. The validator is `check-module.mjs`, whose motion phase fails with the measured numbers; its failure text goes back to the model. Lessons: a validator must measure what it claims (a first version measured the idle of a module that was already on screen, and a correct opening failed three rounds); keep node and code growth bounded (one module grew by a third while chasing a wrong metric); small modules and files you know well are faster to patch by hand than to brief; look at the filmstrip (`motion.mjs`), not only the numbers.

## Polish jobs from a blind review (patch mode)

When `review.py ab` returns a gap list for a state, turn the items for one file into one patch job: the system brief states the craft rules (palette through variables, four line weights, flat translucent fills, quiet pills, panels with elbows instead of 1 px boxes, readable type, micro-structure in dead areas, no motion removed), the job brief lists the problems in your own words with numbers, and the only image is your own current screenshot of that state, never the reference. One round each was enough in practice (a vessel drawing, a classified screen, a warp screen and the side pages all passed on the first round); look at the result before trusting the validator, and fix by hand what is concrete and small (a collision, a text colour, a label, a loud pill style in the shell).

## Review loop

1. `shoot.mjs` the states, `sheet.mjs --seed N` and again with `--flip 1` (exact complement), `review.py ab --pairs a --pairs b`.
2. Read `ab.md`: totals, per-state scores, the gap list for your side.
3. Fix the real defects yourself when they are small (collisions, contrast, wrong text); send the craft-level items (weights, layering, density) as patch jobs with your own current screenshot attached.
4. Re-score only the states that changed. Stop when your total is not below the reference and no axis trails by more than 1 point (see `parity-rubric.md`).
