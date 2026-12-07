#!/usr/bin/env python3
"""route.py - one Gemini call through the local router: text, files and images.

Always goes through router_client (serial lock, cooldown, big max_tokens, gentle retries).

  python route.py --list-models
  python route.py --model gemini-4-neon --prompt-file brief.md --file src.js --out runs --name review
  python route.py --prompt "Describe this" --image a.png --image b.png --out runs --echo
"""
from __future__ import annotations

import argparse
import datetime
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import router_client as rc  # noqa: E402

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass


def read(path):
    with open(path, encoding="utf-8", errors="replace") as f:
        return f.read()


def build_messages(prompt, system=None, files=(), images=()):
    for fp in files:
        prompt += "\n\n### FILE: %s\n```\n%s\n```" % (os.path.basename(fp), read(fp))
    user = [{"type": "text", "text": prompt}] + [rc.image_part(i) for i in images] if images else prompt
    return ([{"role": "system", "content": system}] if system else []) + [{"role": "user", "content": user}]


def slim(messages):
    out = []
    for m in messages:
        c = m["content"]
        if not isinstance(c, str):
            c = [x if x.get("type") == "text" else {"type": "image_url", "image_url": "[omitted]"} for x in c]
        out.append(dict(m, content=c))
    return out


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--model", default=None)
    p.add_argument("--prompt")
    p.add_argument("--prompt-file")
    p.add_argument("--system")
    p.add_argument("--system-file")
    p.add_argument("--file", action="append", default=[], help="text file appended to the prompt (repeatable)")
    p.add_argument("--image", action="append", default=[], help="image attached to the prompt (repeatable)")
    p.add_argument("--max-tokens", type=int, default=rc.MAX_TOKENS)
    p.add_argument("--temperature", type=float)
    p.add_argument("--out", default=".")
    p.add_argument("--name", default="reply")
    p.add_argument("--echo", action="store_true", help="also print the reply text")
    p.add_argument("--list-models", action="store_true")
    a = p.parse_args()

    try:
        if a.list_models:
            print("\n".join(rc.list_models()))
            return
        prompt = a.prompt or (read(a.prompt_file) if a.prompt_file else None)
        if not prompt:
            sys.exit("Give --prompt or --prompt-file")
        system = a.system or (read(a.system_file) if a.system_file else None)
        messages = build_messages(prompt, system, a.file, a.image)
        model = a.model or rc.default_model()
        r = rc.chat(messages, model=model, max_tokens=a.max_tokens, temperature=a.temperature)
    except rc.RouterError as e:
        sys.exit("router error: %s" % e)

    os.makedirs(a.out, exist_ok=True)
    stem = "%s_%s" % (a.name, datetime.datetime.now().strftime("%H%M%S"))
    txt = os.path.join(a.out, stem + ".md")
    with open(txt, "w", encoding="utf-8") as f:
        f.write(r["content"])
    with open(os.path.join(a.out, stem + ".json"), "w", encoding="utf-8") as f:
        json.dump({"request": {"model": model, "max_tokens": a.max_tokens, "messages": slim(messages)}, "result": {k: v for k, v in r.items() if k != "content"}}, f, ensure_ascii=False, indent=1)
    print(json.dumps({"requested": model, "served": r["served"], "finish": r["finish"], "elapsed_s": r["elapsed_s"],
                      "usage": r["usage"], "chars": len(r["content"]), "images": len(a.image), "out": os.path.abspath(txt)}, ensure_ascii=False))
    if a.echo:
        print("-----")
        print(r["content"])


if __name__ == "__main__":
    main()
