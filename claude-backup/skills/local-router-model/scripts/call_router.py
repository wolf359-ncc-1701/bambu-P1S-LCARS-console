#!/usr/bin/env python
"""Call a model on the local OpenAI-compatible router (default http://127.0.0.1:8045).

Stdlib only (Python 3.8+). Examples:
  python call_router.py --list-models
  python call_router.py --model gemini-4-neon --preset pelican --out ./runs
  python call_router.py --model gemini-4-neon --prompt "Explain X" --out ./runs

Config resolution (first hit wins):
  base_url: --base-url > $LOCAL_ROUTER_BASE_URL > config.local.json > http://127.0.0.1:8045
  api_key : --api-key  > $LOCAL_ROUTER_API_KEY  > config.local.json
"""
import argparse
import datetime
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

SKILL_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONFIG_PATH = os.path.join(SKILL_DIR, "config.local.json")

PRESETS = {
    "pelican": "Generate an SVG of a pelican riding a bicycle. "
               "Output only the complete SVG code, nothing else.",
}


def load_config():
    try:
        with open(CONFIG_PATH, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def http_json(url, key, body=None, timeout=600):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, method="POST" if data else "GET")
    req.add_header("Authorization", "Bearer " + key)
    req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        sys.exit("HTTP %s from router: %s" % (e.code, e.read().decode("utf-8", "replace")[:2000]))
    except urllib.error.URLError as e:
        sys.exit("Cannot reach router at %s: %s (is it running?)" % (url, e.reason))


def extract_svg(text):
    m = re.search(r"<svg\b.*?</svg>", text or "", re.S | re.I)
    return m.group(0) if m else None


def main():
    cfg = load_config()
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--base-url", default=os.environ.get("LOCAL_ROUTER_BASE_URL") or cfg.get("base_url") or "http://127.0.0.1:8045")
    p.add_argument("--api-key", default=os.environ.get("LOCAL_ROUTER_API_KEY") or cfg.get("api_key"))
    p.add_argument("--model", default=cfg.get("default_model", "gemini-4-neon"))
    p.add_argument("--prompt")
    p.add_argument("--preset", choices=sorted(PRESETS))
    p.add_argument("--system")
    p.add_argument("--max-tokens", type=int, default=16000)
    p.add_argument("--temperature", type=float)
    p.add_argument("--out", default=".", help="directory for output files")
    p.add_argument("--list-models", action="store_true")
    a = p.parse_args()

    if not a.api_key:
        sys.exit("No API key: pass --api-key, set LOCAL_ROUTER_API_KEY, or create %s" % CONFIG_PATH)
    base = a.base_url.rstrip("/")

    if a.list_models:
        for m in http_json(base + "/v1/models", a.api_key).get("data", []):
            print("%-36s %s" % (m["id"], m.get("display_name") or ""))
        return

    prompt = a.prompt or (PRESETS[a.preset] if a.preset else None)
    if not prompt:
        sys.exit("Give --prompt or --preset")

    messages = ([{"role": "system", "content": a.system}] if a.system else []) + [{"role": "user", "content": prompt}]
    body = {"model": a.model, "messages": messages, "max_tokens": a.max_tokens}
    if a.temperature is not None:
        body["temperature"] = a.temperature

    t0 = time.time()
    resp = http_json(base + "/v1/chat/completions", a.api_key, body)
    elapsed = time.time() - t0

    choice = (resp.get("choices") or [{}])[0]
    content = (choice.get("message") or {}).get("content") or ""

    os.makedirs(a.out, exist_ok=True)
    stem = "%s_%s_%s" % (a.preset or "prompt", re.sub(r"[^\w.-]", "_", a.model),
                         datetime.datetime.now().strftime("%Y%m%d-%H%M%S"))
    raw_path = os.path.join(a.out, stem + ".json")
    with open(raw_path, "w", encoding="utf-8") as f:
        json.dump({"request": body, "elapsed_s": round(elapsed, 2), "response": resp}, f, ensure_ascii=False, indent=2)

    result = {
        "requested_model": a.model,
        "served_model": resp.get("model"),
        "finish_reason": choice.get("finish_reason"),
        "elapsed_s": round(elapsed, 2),
        "usage": resp.get("usage"),
        "raw_json": os.path.abspath(raw_path),
    }

    svg = extract_svg(content)
    if svg:
        svg_path = os.path.join(a.out, stem + ".svg")
        with open(svg_path, "w", encoding="utf-8") as f:
            f.write(svg)
        html_path = os.path.join(a.out, stem + ".html")
        with open(html_path, "w", encoding="utf-8") as f:
            f.write("<!doctype html><meta charset=utf-8><title>%s</title>"
                    "<body style='margin:0;display:grid;place-items:center;min-height:100vh;background:#fff'>"
                    "<div style='width:min(90vw,800px)'>%s</div>" % (stem, svg))
        result.update(svg=os.path.abspath(svg_path), html=os.path.abspath(html_path), svg_chars=len(svg))
    else:
        txt_path = os.path.join(a.out, stem + ".txt")
        with open(txt_path, "w", encoding="utf-8") as f:
            f.write(content)
        result["text"] = os.path.abspath(txt_path)

    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
