"""router_client.py - the only place that talks to the local OpenAI-compatible router.

It protects the account behind the router:
  * strictly serial: a cross-process lock lets one request run at a time;
  * a cooldown (ROUTER_MIN_GAP seconds, default 8) between requests;
  * a generous max_tokens (default 65536; reasoning tokens count against it and a small
    budget makes the router answer 500);
  * gentle retries only for 429 and 5xx: at most 2, after 45 s and 90 s, still holding the lock.
The API key comes from LOCAL_ROUTER_API_KEY or the local-router-model skill's config and is
never printed, logged or written anywhere.
"""
from __future__ import annotations

import base64
import json
import mimetypes
import os
import tempfile
import time
import urllib.error
import urllib.request

DEFAULT_MODEL = "gemini-4-neon"
MAX_TOKENS = 65536
RETRY_WAITS = (45, 90)
STALE_LOCK_S = 25 * 60
WAIT_LOCK_S = 40 * 60
LOCK_NAME = "lcars-router.lock"
GAP_NAME = "lcars-router.last"

_now = time.time
_sleep = time.sleep


class RouterError(Exception):
    def __init__(self, msg, status=None):
        super().__init__(msg)
        self.status = status


def _config_path():
    return os.environ.get("ROUTER_CONFIG") or os.path.join(
        os.path.expanduser("~"), ".claude", "skills", "local-router-model", "config.local.json")


def _cfg():
    try:
        with open(_config_path(), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def _dir():
    return os.environ.get("ROUTER_LOCK_DIR") or tempfile.gettempdir()


def _gap():
    try:
        return float(os.environ.get("ROUTER_MIN_GAP", "8"))
    except ValueError:
        return 8.0


def _pid_alive(pid):
    if pid <= 0:
        return False
    if os.name == "nt":
        import ctypes
        k = ctypes.windll.kernel32
        h = k.OpenProcess(0x1000, False, pid)  # PROCESS_QUERY_LIMITED_INFORMATION
        if not h:
            return False
        code = ctypes.c_ulong()
        ok = k.GetExitCodeProcess(h, ctypes.byref(code))
        k.CloseHandle(h)
        return bool(ok) and code.value == 259  # STILL_ACTIVE
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


class _Lock:
    """Cross-process mutex built on an exclusively created file that holds the owner's pid."""

    def __init__(self):
        self.path = os.path.join(_dir(), LOCK_NAME)
        self.fd = None

    def _stale(self):
        try:
            age = _now() - os.path.getmtime(self.path)
            with open(self.path) as f:
                txt = f.read().strip()
        except OSError:
            return False
        if age > STALE_LOCK_S:
            return True
        return txt.isdigit() and not _pid_alive(int(txt))

    def __enter__(self):
        deadline = _now() + WAIT_LOCK_S
        while True:
            try:
                fd = os.open(self.path, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            except FileExistsError:
                if self._stale():
                    try:
                        os.remove(self.path)
                    except OSError:
                        pass
                    continue
                if _now() > deadline:
                    raise RouterError("timed out waiting for the router lock")
                _sleep(2)
                continue
            os.write(fd, str(os.getpid()).encode())
            self.fd = fd
            return self

    def __exit__(self, *exc):
        try:
            if self.fd is not None:
                os.close(self.fd)
        finally:
            try:
                os.remove(self.path)
            except OSError:
                pass


def _gap_path():
    return os.path.join(_dir(), GAP_NAME)


def _cooldown():
    try:
        with open(_gap_path()) as f:
            last = float(f.read().strip())
    except (OSError, ValueError):
        return
    wait = last + _gap() - _now()
    if wait > 0:
        _sleep(wait)


def _stamp():
    try:
        with open(_gap_path(), "w") as f:
            f.write(repr(_now()))
    except OSError:
        pass


def _post(url, key, body=None, timeout=1500):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, method="POST" if data is not None else "GET")
    req.add_header("Authorization", "Bearer " + key)
    req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raise RouterError("HTTP %s: %s" % (e.code, e.read().decode("utf-8", "replace")[:600]), e.code)
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        raise RouterError("cannot reach router: %s" % getattr(e, "reason", e))


def _endpoint():
    cfg = _cfg()
    key = os.environ.get("LOCAL_ROUTER_API_KEY") or cfg.get("api_key")
    if not key:
        raise RouterError("no API key: set LOCAL_ROUTER_API_KEY or fill the local-router-model config")
    base = (os.environ.get("LOCAL_ROUTER_BASE_URL") or cfg.get("base_url") or "http://127.0.0.1:8045").rstrip("/")
    return base, key, cfg


def default_model():
    return _cfg().get("default_model") or DEFAULT_MODEL


def list_models():
    base, key, _ = _endpoint()
    with _Lock():
        _cooldown()
        try:
            data = _post(base + "/v1/models", key)
        finally:
            _stamp()
    return [m["id"] for m in data.get("data", [])]


def image_part(path):
    mime = mimetypes.guess_type(path)[0] or "image/png"
    with open(path, "rb") as f:
        b64 = base64.b64encode(f.read()).decode("ascii")
    return {"type": "image_url", "image_url": {"url": "data:%s;base64,%s" % (mime, b64)}}


def chat(messages, model=DEFAULT_MODEL, max_tokens=MAX_TOKENS, temperature=None, timeout=1500):
    """One chat completion. Returns {content, served, finish, usage, elapsed_s, truncated}."""
    base, key, _ = _endpoint()
    mt = max(int(max_tokens), 1)
    with _Lock():
        for attempt in range(len(RETRY_WAITS) + 1):
            _cooldown()
            body = {"model": model, "messages": messages, "max_tokens": mt}
            if temperature is not None:
                body["temperature"] = temperature
            t0 = _now()
            try:
                resp = _post(base + "/v1/chat/completions", key, body, timeout)
                _stamp()
                break
            except RouterError as e:
                _stamp()
                if e.status not in (429, 500, 502, 503, 504) or attempt >= len(RETRY_WAITS):
                    raise
                _sleep(RETRY_WAITS[attempt])
                if e.status == 500:
                    mt = min(MAX_TOKENS, mt * 2)
    choice = (resp.get("choices") or [{}])[0]
    finish = choice.get("finish_reason")
    return {
        "content": (choice.get("message") or {}).get("content") or "",
        "served": resp.get("model"),
        "finish": finish,
        "usage": resp.get("usage"),
        "elapsed_s": round(_now() - t0, 1),
        "truncated": finish == "length",
    }
