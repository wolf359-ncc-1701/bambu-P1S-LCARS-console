---
name: local-router-model
description: Use when the user wants to call, test or benchmark a model (Gemini, GPT-OSS, Claude variants, etc.) through the local OpenAI-compatible router at 127.0.0.1:8045, including the "pelican riding a bicycle" SVG test (鹈鹕骑车), or asks to run a prompt on another model in a subagent.
---

# Local router model calls

Calls go through `scripts/call_router.py` (stdlib Python, no installs). It reads
base URL, key and default model from `config.local.json` next to this file
(env `LOCAL_ROUTER_BASE_URL` / `LOCAL_ROUTER_API_KEY` override it). Never print
or paste the key into chat or into files outside this skill.

## Workflow

1. **Resolve the model ID.** Display names ("Gemini 4 Neon") are not IDs.
   Run `python <skill-dir>/scripts/call_router.py --list-models` and pick the
   id (`gemini-4-neon`). Suffixes `-low/-medium/-high/-xhigh` select thinking level.
2. **Dispatch a subagent** (Agent tool, `general-purpose`) so the long call and
   raw output stay out of the main context. Prompt it with this contract:
   - run `python "<skill-dir>/scripts/call_router.py" --model <id> (--preset pelican | --prompt "<text>") --out "<output dir>"`
     with the Bash tool and `timeout: 600000` (a pelican run on gemini-4-neon took ~75 s; xhigh variants take longer)
   - return the script's JSON summary verbatim plus a 1–3 sentence quality note
     (for SVG: open the `.svg` with Read and describe what is drawn and any defects)
3. **Show the result.** For an SVG, open the generated `.html` in the browser
   pane (`preview_start` with a `file:///` URL) or send the `.svg` via SendUserFile.
   Report served model, latency, token usage and finish_reason.

## Quick reference

| Need | Command |
|---|---|
| List models | `--list-models` |
| Pelican benchmark | `--model gemini-4-neon --preset pelican --out runs` |
| Custom prompt | `--prompt "..." [--system "..."] [--max-tokens N] [--temperature T]` |
| Other router | `--base-url http://host:port --api-key ...` |

Outputs in `--out`: `<stem>.json` (request + raw response + latency), and
`<stem>.svg` + `<stem>.html` when the reply contains `<svg>`, otherwise `<stem>.txt`.

## Common mistakes

- `served_model` can differ from the requested one (router maps `gemini-4-neon`
  to `gemini-4-neon-high`). Report both.
- `finish_reason: "length"` with no SVG → raise `--max-tokens`; reasoning tokens count against it.
- "Cannot reach router" → the local router app is not running; ask the user to start it.
