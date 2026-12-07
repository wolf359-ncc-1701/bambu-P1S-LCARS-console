#!/usr/bin/env python3
"""forge.py - generate -> validate -> repair, one Gemini request at a time.

  python forge.py run work/jobs/station.json [--dry reply.md] [--rounds N] [--root DIR]
  python forge.py run-many work/jobs [--root DIR]          # strictly sequential, stops on router errors

Job file (paths are relative to the root, normally the project folder):
  {"id": "station", "model": "gemini-4-neon", "system": "work/briefs/system.md", "prompt": "work/briefs/station.md",
   "context": ["skill/assets/lcars-core.js"], "images": [], "mode": "files" | "patch",
   "targets": ["skill/assets/console-modules/station.js"], "validate": ["node skill/scripts/shoot.mjs ..."],
   "rounds": 3, "max_tokens": 65536}

All router traffic goes through router_client: serial lock, cooldown, big max_tokens, gentle retries.
Results land in work/<id>/ (r<N>/reply.md, r<N>/validate.log, result.json, backup/).
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import router_client as rc  # noqa: E402

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass


class ForgeError(Exception):
    pass


FORMAT = {
    "files": (
        "OUTPUT FORMAT. Reply with the COMPLETE content of every file you create or replace, each in its own fenced "
        "code block whose FIRST line is a comment of the form `FILE: <path>` (use //, # or <!-- --> as the language needs). "
        "Write only these paths:\n{allowed}\n"
        "Never abbreviate code with placeholders such as '...' or 'unchanged'. Keep prose outside the blocks to a few lines."),
    "patch": (
        "OUTPUT FORMAT. Reply with edits only, one block per change, exactly:\n"
        "FILE: <path>\n<<<<<<< SEARCH\n(existing lines, copied exactly, unique in the file)\n=======\n(replacement lines)\n>>>>>>> REPLACE\n"
        "An empty SEARCH creates (or overwrites) the file with the replacement. Write only these paths:\n{allowed}\n"
        "Keep prose outside the blocks to a few lines."),
}

MARK = re.compile(r"^\s*(?://|#|--|;|/\*|<!--)?\s*FILE:\s*(\S+?)\s*(?:\*/|-->)?\s*$")
PRE = re.compile(r"^[\s#*`>\-]*FILE:\s*`?([^\s`*]+)`?[\s*`]*$")
TRUNC_MSG = ("Your reply was cut off ({what}). Resend ONLY the unfinished file(s) in full, more compactly "
             "(fewer comments, no repetition). Files that were complete have already been applied.")


def parse_reply(text, mode):
    """Return edits: {"file", "full", "search", "replace", "truncated"}."""
    return _parse_files(text) if mode == "files" else _parse_patches(text)


def _parse_files(text):
    edits, lines, i, prev = [], text.splitlines(), 0, None
    while i < len(lines):
        ln = lines[i]
        if ln.strip().startswith("```"):
            j, body = i + 1, []
            while j < len(lines) and lines[j].strip() != "```":
                body.append(lines[j])
                j += 1
            closed = j < len(lines)
            fname = None
            if body:
                m = MARK.match(body[0])
                if m:
                    fname, body = m.group(1), body[1:]
            if fname is None:
                fname = prev
            if fname:
                edits.append({"file": fname, "full": "\n".join(body) + "\n", "search": None, "replace": None, "truncated": not closed})
            i, prev = j + 1, None
            continue
        m = PRE.match(ln)
        prev = m.group(1) if m else (prev if not ln.strip() else None)
        i += 1
    return edits


def _parse_patches(text):
    edits, cur, state, s, r = [], None, 0, [], []
    for ln in text.splitlines():
        t = ln.strip()
        if state == 0:
            if t == "<<<<<<< SEARCH":
                state, s, r = 1, [], []
                continue
            m = PRE.match(ln) or MARK.match(ln)
            if m:
                cur = m.group(1)
        elif state == 1:
            if t == "=======":
                state = 2
            else:
                s.append(ln)
        else:
            if t == ">>>>>>> REPLACE":
                if cur is None:
                    raise ForgeError("a SEARCH/REPLACE block has no FILE: line before it")
                edits.append({"file": cur, "full": None, "search": "\n".join(s), "replace": "\n".join(r), "truncated": False})
                state = 0
            else:
                r.append(ln)
    if state != 0:
        edits.append({"file": cur or "?", "full": None, "search": "\n".join(s), "replace": "\n".join(r), "truncated": True})
    return edits


def _apply_patch(content, search, replace, fname):
    if search == "":
        return replace if replace.endswith("\n") else replace + "\n"
    n = content.count(search)
    if n == 1:
        return content.replace(search, replace, 1)
    if n > 1:
        raise ForgeError("SEARCH block is ambiguous in %s (%d matches); include more surrounding lines" % (fname, n))
    cl, sl = content.split("\n"), search.split("\n")
    hits = [i for i in range(len(cl) - len(sl) + 1) if [x.rstrip() for x in cl[i:i + len(sl)]] == [x.rstrip() for x in sl]]
    if len(hits) == 1:
        i = hits[0]
        return "\n".join(cl[:i] + replace.split("\n") + cl[i + len(sl):])
    raise ForgeError("SEARCH block not found in %s (starts with %r)" % (fname, search[:80]))


def _norm(p):
    return os.path.normcase(os.path.abspath(p))


def _load_json(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _allowed(path, allowed, root):
    ap = _norm(path)
    for a in allowed:
        aa = _norm(os.path.join(root, a))
        if ap == aa or ap.startswith(aa.rstrip("\\/") + os.sep):
            return True
    return False


def apply_edits(edits, allowed, root, backup_dir):
    """Apply all edits atomically: compute every new content first, then write. Returns written relative paths."""
    root = os.path.abspath(root)
    new = {}
    for e in edits:
        if e.get("truncated"):
            continue
        full = os.path.join(root, e["file"])
        if not _norm(full).startswith(_norm(root) + os.sep) or not _allowed(full, allowed, root):
            raise ForgeError("path not allowed: %s" % e["file"])
        if e["full"] is not None:
            new[full] = e["full"]
        else:
            cur = new.get(full)
            if cur is None:
                cur = _read(full, root) if os.path.exists(full) else ""
            new[full] = _apply_patch(cur, e["search"], e["replace"], e["file"])
    created_path = os.path.join(backup_dir, "_created.json")
    created = _load_json(created_path, [])
    written = []
    for full, content in new.items():
        rel = os.path.relpath(full, root)
        bpath = os.path.join(backup_dir, rel)
        if os.path.exists(full):
            if not os.path.exists(bpath):
                os.makedirs(os.path.dirname(bpath), exist_ok=True)
                shutil.copy2(full, bpath)
        elif rel not in created:
            created.append(rel)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "w", encoding="utf-8", newline="\n") as f:
            f.write(content)
        written.append(rel)
    if created:
        os.makedirs(backup_dir, exist_ok=True)
        _save(created_path, created)
    return written


def restore(backup_dir, root):
    if not os.path.isdir(backup_dir):
        return
    for dp, _, fs in os.walk(backup_dir):
        for fn in fs:
            if fn == "_created.json" and dp == backup_dir:
                continue
            src = os.path.join(dp, fn)
            dst = os.path.join(root, os.path.relpath(src, backup_dir))
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copy2(src, dst)
    for rel in _load_json(os.path.join(backup_dir, "_created.json"), []):
        try:
            os.remove(os.path.join(root, rel))
        except OSError:
            pass


def validate(cmds, root, timeout=600):
    log = []
    for c in cmds:
        try:
            p = subprocess.run(c, shell=True, cwd=root, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout)
            out, code = (p.stdout or "") + (p.stderr or ""), p.returncode
        except subprocess.TimeoutExpired:
            out, code = "TIMEOUT after %ss" % timeout, 124
        log.append("$ %s\n[exit %d]\n%s" % (c, code, out[-6000:]))
        if code != 0:
            return False, "\n".join(log)
    return True, "\n".join(log)


def _read(p, root):
    with open(p if os.path.isabs(p) else os.path.join(root, p), encoding="utf-8", errors="replace") as f:
        return f.read()


def _save(path, data):
    with open(path, "w", encoding="utf-8") as f:
        f.write(data if isinstance(data, str) else json.dumps(data, ensure_ascii=False, indent=1))


def run_job(job_path, rounds=None, dry=None, root=None):
    root = os.path.abspath(root or os.getcwd())
    job = json.loads(_read(job_path, root))
    jid, mode = job["id"], job.get("mode", "files")
    max_rounds = rounds or job.get("rounds", 3)
    wd = os.path.join(root, "work", jid)
    backup = os.path.join(wd, "backup")
    os.makedirs(wd, exist_ok=True)

    system = (_read(job["system"], root) + "\n\n" if job.get("system") else "")
    system += FORMAT[mode].format(allowed="\n".join("- " + t for t in job["targets"]))
    prompt = _read(job["prompt"], root)
    for c in job.get("context", []):
        prompt += "\n\n### FILE: %s\n```\n%s\n```" % (c, _read(c, root))
    imgs = [rc.image_part(os.path.join(root, i)) for i in job.get("images", [])]
    user = [{"type": "text", "text": prompt}] + imgs if imgs else prompt
    messages = [{"role": "system", "content": system}, {"role": "user", "content": user}]

    res = {"id": jid, "status": "fail", "rounds": 0, "usage": {"prompt_tokens": 0, "completion_tokens": 0},
           "written": [], "served": None, "error": None}
    t0 = time.time()
    for n in range(1, max_rounds + 1):
        rd = os.path.join(wd, "r%d" % n)
        os.makedirs(rd, exist_ok=True)
        if dry:
            if n > 1:
                break
            res["rounds"] = n
            r = {"content": _read(dry, root), "truncated": False, "usage": None, "served": "dry", "finish": "stop"}
        else:
            res["rounds"] = n
            print("[forge] %s round %d/%d -> %s" % (jid, n, max_rounds, job.get("model") or rc.default_model()), flush=True)
            try:
                r = rc.chat(messages, model=job.get("model") or rc.default_model(), max_tokens=job.get("max_tokens", rc.MAX_TOKENS))
            except rc.RouterError as e:
                restore(backup, root)
                res.update(status="error", error=str(e))
                break
        res["served"] = r.get("served")
        for k in ("prompt_tokens", "completion_tokens"):
            res["usage"][k] += int((r.get("usage") or {}).get(k) or 0)
        _save(os.path.join(rd, "reply.md"), r["content"])
        messages.append({"role": "assistant", "content": r["content"]})

        problem = None
        try:
            edits = parse_reply(r["content"], mode)
        except ForgeError as e:
            edits, problem = [], "Could not parse your reply: %s" % e
        cut = [e["file"] for e in edits if e.get("truncated")]
        if problem is None and not edits:
            problem = ("No usable %s blocks were found. Follow the OUTPUT FORMAT exactly." % ("FILE" if mode == "files" else "SEARCH/REPLACE"))
        if problem is None:
            try:
                res["written"] = sorted(set(res["written"]) | set(apply_edits(edits, job["targets"], root, backup)))
            except ForgeError as e:
                problem = "Could not apply your edits: %s" % e
                m = re.search(r"not found in (\S+)", str(e))
                if m and os.path.exists(os.path.join(root, m.group(1))):
                    problem += "\nCurrent content of %s:\n```\n%s\n```" % (m.group(1), _read(m.group(1), root))
        if problem is None and (r.get("truncated") or cut):
            problem = TRUNC_MSG.format(what=("unfinished: " + ", ".join(cut)) if cut else "finish=length")
        if problem is None:
            ok, log = validate(job.get("validate", []), root)
            _save(os.path.join(rd, "validate.log"), log)
            if ok:
                res["status"] = "pass"
                break
            problem = "The result failed validation. Fix it.\n```\n%s\n```" % log[-6000:]
        _save(os.path.join(rd, "problem.txt"), problem)
        messages.append({"role": "user", "content": problem + "\nReply in the same OUTPUT FORMAT."})

    res["elapsed_s"] = round(time.time() - t0, 1)
    _save(os.path.join(wd, "result.json"), res)
    print("[forge] %s -> %s (%d round(s), %s tokens out)" % (jid, res["status"], res["rounds"], res["usage"]["completion_tokens"]), flush=True)
    return res


def run_many(jobs_dir, root=None):
    root = os.path.abspath(root or os.getcwd())
    out = []
    for fn in sorted(os.listdir(os.path.join(root, jobs_dir))):
        if not fn.endswith(".json"):
            continue
        res = run_job(os.path.join(jobs_dir, fn), root=root)
        out.append(res)
        if res["status"] == "error":
            print("[forge] stopping: router error, not hammering it (%s)" % res["error"], flush=True)
            break
    return out


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("run")
    a.add_argument("job")
    a.add_argument("--dry")
    a.add_argument("--rounds", type=int)
    a.add_argument("--root")
    b = sub.add_parser("run-many")
    b.add_argument("dir")
    b.add_argument("--root")
    o = p.parse_args()
    if o.cmd == "run":
        r = run_job(o.job, rounds=o.rounds, dry=o.dry, root=o.root)
        sys.exit(0 if r["status"] == "pass" else 1)
    rs = run_many(o.dir, root=o.root)
    sys.exit(0 if rs and all(r["status"] == "pass" for r in rs) else 1)


if __name__ == "__main__":
    main()
