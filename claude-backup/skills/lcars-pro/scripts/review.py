#!/usr/bin/env python3
"""review.py - Gemini reviews for LCARS work. Every request goes through router_client (serial, big max_tokens).

  review.py ab --pairs <dirRun1> [--pairs <dirRun2>] --out <dir> [--label-a REF] [--label-b OURS]
      Blind side-by-side scoring. Each --pairs dir comes from `sheet.mjs` (<name>.pair.jpg + key.json); use a
      different --seed per dir so the sides swap differently. One request per dir, all states in the same request.
      Writes ab.json (unblinded, averaged over the runs) and ab.md.
  review.py score --images a.png [b.png ...] --out <dir> [--context "what this screen is"]
      Score single screens (no comparison) and list concrete defects. Writes score.json.
  review.py code --files a.js b.js --out <dir> [--focus "what to look for"]
      Code review with severity-ranked findings. Writes code.json and code.md.
  review.py distill --files notes.md ... --prompt-file brief.md --out <dir> [--name out]
      Free-form transformation of files (summaries, docs). Writes <name>.md.
Add --dry reply.md to any command to parse a canned reply instead of calling the router (tests).
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import router_client as rc  # noqa: E402

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

CRITERIA = ["frame", "diagram", "density", "colour", "type", "authentic"]

AB_SYSTEM = """You are a strict senior UI art director who knows the LCARS / Okudagram tradition: Picard-era consoles, \
Master Systems Displays, and fan-grade display systems of the Titan.DS class. Each image shows two screens side by side: \
A is the LEFT half, B is the RIGHT half. Judge craft, not quantity of detail.

Score each side 0-10 on:
- frame: elbows, bars, column rhythm, margins; does the frame recede so the content leads (squint test)?
- diagram: the hero drawing; blueprint-grade line art, a hierarchy of line weights, a clear focal point.
- density: micro-structure at small scale (lights, ticks, captions, tiny data); no dead areas, no clutter.
- colour: restrained hue count, rare accents that mean something, no pure white, consistent ramps.
- type: condensed uppercase consistency, sizes, legibility of real content, alignment.
- authentic: would an LCARS expert accept it as professional fan-grade work, not a pastel cliche or generic sci-fi HUD?
Scale: 5 = competent, 7 = polished, 9 = indistinguishable from a professional production. Be harsh and specific.
For the weaker side of each state list up to 3 concrete, fixable differences (what to change and where).
Reply with JSON only, no prose, exactly:
{"states": {"<state>": {"A": {"frame": 0, "diagram": 0, "density": 0, "colour": 0, "type": 0, "authentic": 0}, \
"B": {"frame": 0, "diagram": 0, "density": 0, "colour": 0, "type": 0, "authentic": 0}, \
"winner": "A|B|tie", "why": "one sentence", "weaker": "A|B", "gaps": ["..."]}}}"""

SCORE_SYSTEM = """You are a strict senior UI art director who knows the LCARS / Okudagram tradition. Score each screen 0-10 on \
frame, diagram, density, colour, type, authentic (5 = competent, 7 = polished, 9 = professional production quality) and list \
up to 5 concrete defects, most important first. Reply with JSON only:
{"screens": {"<name>": {"frame": 0, "diagram": 0, "density": 0, "colour": 0, "type": 0, "authentic": 0, "issues": ["..."]}}}"""

CODE_SYSTEM = """You are a meticulous code reviewer for browser JavaScript that animates SVG/Canvas LCARS consoles. Report only real \
defects: wrong behaviour, leaks (timers outside the module scope, listeners never removed), crashes, accessibility holes, and \
frame-rate hazards. Reply with JSON only:
{"verdict": "one sentence", "findings": [{"id": "F1", "severity": "high|med|low", "file": "", "line": 0, "problem": "", "fix": ""}]}"""


def _balance(t):
    """Close what the model left open and drop closers it added twice: replies sometimes lose or double a bracket."""
    out, stack, in_str, esc = [], [], False, False
    for ch in t:
        if in_str:
            out.append(ch)
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
            continue
        if ch == '"':
            in_str = True
            out.append(ch)
        elif ch in "{[":
            stack.append("}" if ch == "{" else "]")
            out.append(ch)
        elif ch in "}]":
            if stack:
                out.append(stack.pop())
        else:
            out.append(ch)
    if in_str:
        out.append('"')
    out.extend(reversed(stack))
    return "".join(out)


def extract_json(text):
    t = re.sub(r"^```(?:json)?\s*|\s*```\s*$", "", text.strip(), flags=re.M)
    a, b = t.find("{"), t.rfind("}")
    if a < 0:
        raise ValueError("no JSON object in the reply")
    if b <= a:
        b = len(t) - 1                                   # a reply cut before any closing brace: the repair below closes it
    try:
        return json.loads(t[a:b + 1])
    except ValueError:
        # a bracket lost or doubled, a trailing comma, a reply cut inside a string: repair locally instead of paying for another request
        return json.loads(re.sub(r",\s*([}\]])", r"\1", _balance(t[a:])))


def ask(messages, a, name):
    """One router call (or the canned --dry reply). Returns the reply text and saves it as <out>/<name>.raw.md."""
    os.makedirs(a.out, exist_ok=True)
    saved = os.path.join(a.out, name + ".raw.md")
    if a.dry:
        text = open(a.dry, encoding="utf-8").read()
    elif getattr(a, "resume", False) and os.path.exists(saved):
        text = open(saved, encoding="utf-8").read()                       # an earlier run already paid for this reply
        print("[review] %s: reused from %s" % (name, saved), flush=True)
    else:
        r = rc.chat(messages, model=a.model or rc.default_model(), max_tokens=a.max_tokens)
        text = r["content"]
        print("[review] %s: %s, %ss, %s" % (name, r["served"], r["elapsed_s"], r["usage"]), flush=True)
        if r["truncated"]:
            raise ValueError("the reply was cut off (finish=length); raise --max-tokens or send fewer images")
    with open(os.path.join(a.out, name + ".raw.md"), "w", encoding="utf-8") as f:
        f.write(text)
    return text


def mean(xs):
    xs = [x for x in xs if isinstance(x, (int, float))]
    return round(sum(xs) / len(xs), 2) if xs else None


def cmd_ab(a):
    runs = []
    only = [s for s in (a.only or "").split(",") if s]
    for k, d in enumerate(a.pairs):
        with open(os.path.join(d, "key.json"), encoding="utf-8") as f:
            key = json.load(f)
        names = [n for n in key if not only or n in only]
        got, pending = {}, names
        # At most `chunk` images per request (models skip states when given too many); whatever a reply leaves
        # out is asked for once more in a smaller follow-up request.
        for attempt in range(2):
            for ci in range(0, len(pending), a.chunk):
                grp = pending[ci:ci + a.chunk]
                content = [{"type": "text", "text": "Score every state below, exactly one entry per state: %s. Each image: A = left half, B = right half." % ", ".join(grp)}]
                for name in grp:
                    content.append({"type": "text", "text": "STATE %s:" % name})
                    content.append(rc.image_part(os.path.join(d, name + ".pair.jpg")) if not a.dry else {"type": "text", "text": "(image)"})
                tag = "ab_run%d_p%d_c%d" % (k + 1, attempt, ci // a.chunk)
                reply = ask([{"role": "system", "content": AB_SYSTEM}, {"role": "user", "content": content}] if not a.dry else None, a, tag)
                states = extract_json(reply).get("states", {})
                got.update({n: states[n] for n in grp if n in states})
            pending = [n for n in names if n not in got]
            if not pending:
                break
        if pending:
            print("[review] warning: run %d has no scores for: %s" % (k + 1, ", ".join(pending)), file=sys.stderr)
        runs.append((key, got))
    agg = {}
    for key, states in runs:
        for name, s in states.items():
            if name not in key:
                continue
            side = {"A": "a" if key[name] == "AB" else "b", "B": "b" if key[name] == "AB" else "a"}
            e = agg.setdefault(name, {"a": {c: [] for c in CRITERIA}, "b": {c: [] for c in CRITERIA}, "wins": {"a": 0, "b": 0, "tie": 0}, "gaps_a": [], "gaps_b": []})
            for pos in ("A", "B"):
                for c in CRITERIA:
                    e[side[pos]][c].append((s.get(pos) or {}).get(c))
            w = s.get("winner")
            e["wins"][side[w] if w in side else "tie"] += 1
            if s.get("weaker") in side:
                e["gaps_" + side[s["weaker"]]] += [g for g in (s.get("gaps") or []) if g not in e["gaps_" + side[s["weaker"]]]]
    out = {"runs": len(runs), "labels": {"a": a.label_a, "b": a.label_b}, "states": {}, "overall": {}}
    for name, e in agg.items():
        st = {"wins": e["wins"], "gaps_a": e["gaps_a"], "gaps_b": e["gaps_b"]}
        for sd in ("a", "b"):
            st[sd] = {c: mean(e[sd][c]) for c in CRITERIA}
            st[sd]["mean"] = mean(list(st[sd].values()))
        out["states"][name] = st
    for sd in ("a", "b"):
        out["overall"][sd] = mean([s[sd]["mean"] for s in out["states"].values()])
    with open(os.path.join(a.out, "ab.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    la, lb = a.label_a, a.label_b
    md = ["| state | %s | %s | wins %s/%s/tie |" % (la, lb, la, lb), "|---|---|---|---|"]
    for name, s in out["states"].items():
        md.append("| %s | %s | %s | %d/%d/%d |" % (name, s["a"]["mean"], s["b"]["mean"], s["wins"]["a"], s["wins"]["b"], s["wins"]["tie"]))
    md.append("| **overall** | **%s** | **%s** | |" % (out["overall"]["a"], out["overall"]["b"]))
    md.append("\n### Gaps to fix (%s)" % lb)
    for name, s in out["states"].items():
        for g in s["gaps_b"]:
            md.append("- %s: %s" % (name, g))
    with open(os.path.join(a.out, "ab.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(md) + "\n")
    print(json.dumps({"overall": out["overall"], "out": os.path.abspath(os.path.join(a.out, "ab.json"))}))


def cmd_score(a):
    content = [{"type": "text", "text": (a.context + "\n" if a.context else "") + "Score each screen."}]
    for p in a.images:
        content += [{"type": "text", "text": "SCREEN %s:" % os.path.splitext(os.path.basename(p))[0]}, rc.image_part(p)]
    reply = ask([{"role": "system", "content": SCORE_SYSTEM}, {"role": "user", "content": content}] if not a.dry else None, a, "score")
    data = extract_json(reply)
    for s in data.get("screens", {}).values():
        s["mean"] = mean([s.get(c) for c in CRITERIA])
    with open(os.path.join(a.out, "score.json"), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    print(json.dumps({k: v.get("mean") for k, v in data.get("screens", {}).items()}))


def cmd_code(a):
    body = "Review these files." + ((" Focus: " + a.focus) if a.focus else "")
    for p in a.files:
        body += "\n\n### FILE: %s\n```\n%s\n```" % (os.path.basename(p), open(p, encoding="utf-8", errors="replace").read())
    reply = ask([{"role": "system", "content": CODE_SYSTEM}, {"role": "user", "content": body}] if not a.dry else None, a, "code")
    data = extract_json(reply)
    order = {"high": 0, "med": 1, "low": 2}
    data["findings"] = sorted(data.get("findings", []), key=lambda f: order.get(f.get("severity"), 3))
    with open(os.path.join(a.out, "code.json"), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    md = ["%s\n" % data.get("verdict", "")] + ["- **%s** `%s:%s` %s\n  fix: %s" % (x.get("severity"), x.get("file"), x.get("line"), x.get("problem"), x.get("fix")) for x in data["findings"]]
    with open(os.path.join(a.out, "code.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(md) + "\n")
    print(json.dumps({"findings": len(data["findings"]), "high": sum(1 for x in data["findings"] if x.get("severity") == "high")}))


def cmd_distill(a):
    body = open(a.prompt_file, encoding="utf-8").read()
    for p in a.files:
        body += "\n\n### FILE: %s\n```\n%s\n```" % (os.path.basename(p), open(p, encoding="utf-8", errors="replace").read())
    text = ask([{"role": "user", "content": body}] if not a.dry else None, a, "distill_raw")
    path = os.path.join(a.out, a.name + ".md")
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)
    print(json.dumps({"out": os.path.abspath(path), "chars": len(text)}))


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    for name in ("ab", "score", "code", "distill"):
        s = sub.add_parser(name)
        s.add_argument("--out", default="work/review")
        s.add_argument("--model")
        s.add_argument("--max-tokens", type=int, default=rc.MAX_TOKENS)
        s.add_argument("--dry")
        s.add_argument("--resume", action="store_true", help="reuse <out>/<name>.raw.md replies from an earlier run instead of asking again")
        if name == "ab":
            s.add_argument("--pairs", action="append", required=True)
            s.add_argument("--chunk", type=int, default=5, help="max pair images per request")
            s.add_argument("--only", help="comma separated states to score (default: all in key.json)")
            s.add_argument("--label-a", default="REF")
            s.add_argument("--label-b", default="OURS")
        if name == "score":
            s.add_argument("--images", nargs="+", required=True)
            s.add_argument("--context", default="")
        if name in ("code", "distill"):
            s.add_argument("--files", nargs="+", required=True)
        if name == "code":
            s.add_argument("--focus", default="")
        if name == "distill":
            s.add_argument("--prompt-file", required=True)
            s.add_argument("--name", default="distill")
    a = p.parse_args()
    try:
        {"ab": cmd_ab, "score": cmd_score, "code": cmd_code, "distill": cmd_distill}[a.cmd](a)
    except (rc.RouterError, ValueError, OSError) as e:
        sys.exit("review error: %s" % e)


if __name__ == "__main__":
    main()
