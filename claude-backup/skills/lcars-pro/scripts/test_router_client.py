"""Offline tests for router_client: lock, cooldown, retry policy, key hygiene. No network."""
import os
import sys
import tempfile
import threading
import time
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import router_client as rc  # noqa: E402

OK = {"model": "m-high", "choices": [{"message": {"content": "hi"}, "finish_reason": "stop"}], "usage": {"total_tokens": 3}}


class Fake:
    def __init__(self):
        self.t = 1000.0
        self.sleeps = []

    def now(self):
        return self.t

    def sleep(self, s):
        self.sleeps.append(s)
        self.t += s


class T(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        os.environ.update(ROUTER_LOCK_DIR=self.tmp, ROUTER_MIN_GAP="8", LOCAL_ROUTER_API_KEY="sk-secret-123",
                          LOCAL_ROUTER_BASE_URL="http://x", ROUTER_CONFIG=os.path.join(self.tmp, "none.json"))
        self.f = Fake()
        self._saved = (rc._now, rc._sleep, rc._post)
        rc._now, rc._sleep = self.f.now, self.f.sleep

    def tearDown(self):
        rc._now, rc._sleep, rc._post = self._saved

    def script(self, outcomes):
        calls = []

        def post(url, key, body=None, timeout=0):
            calls.append((key, body))
            o = outcomes[len(calls) - 1]
            if isinstance(o, Exception):
                raise o
            return o
        rc._post = post
        return calls

    def test_lock_is_exclusive(self):
        rc._now, rc._sleep = time.time, lambda s: time.sleep(0.01)
        order = []
        first = rc._Lock()
        first.__enter__()

        def waiter():
            with rc._Lock():
                order.append("second")
        th = threading.Thread(target=waiter)
        th.start()
        time.sleep(0.15)
        order.append("release")
        first.__exit__(None, None, None)
        th.join(5)
        self.assertEqual(order, ["release", "second"])

    def test_stale_lock_of_dead_process_is_taken_over(self):
        rc._now, rc._sleep = time.time, lambda s: time.sleep(0.01)
        with open(os.path.join(self.tmp, rc.LOCK_NAME), "w") as f:
            f.write("99999999")
        with rc._Lock():
            pass

    def test_cooldown_waits_the_gap(self):
        with open(os.path.join(self.tmp, rc.GAP_NAME), "w") as f:
            f.write(repr(self.f.t))
        self.script([OK])
        rc.chat([{"role": "user", "content": "x"}])
        self.assertEqual(self.f.sleeps, [8.0])

    def test_500_retries_once_and_doubles_tokens(self):
        calls = self.script([rc.RouterError("HTTP 500: boom", 500), OK])
        r = rc.chat([{"role": "user", "content": "x"}], max_tokens=20000)
        self.assertEqual(r["content"], "hi")
        self.assertEqual([c[1]["max_tokens"] for c in calls], [20000, 40000])
        self.assertEqual(self.f.sleeps, [45])

    def test_tokens_capped(self):
        calls = self.script([rc.RouterError("HTTP 500", 500), OK])
        rc.chat([{"role": "user", "content": "x"}], max_tokens=50000)
        self.assertEqual(calls[1][1]["max_tokens"], rc.MAX_TOKENS)

    def test_gives_up_after_two_retries(self):
        calls = self.script([rc.RouterError("HTTP 503", 503)] * 3)
        with self.assertRaises(rc.RouterError):
            rc.chat([{"role": "user", "content": "x"}])
        self.assertEqual(len(calls), 3)
        self.assertEqual(self.f.sleeps, [45, 90])

    def test_400_is_not_retried(self):
        calls = self.script([rc.RouterError("HTTP 400: bad", 400)])
        with self.assertRaises(rc.RouterError):
            rc.chat([{"role": "user", "content": "x"}])
        self.assertEqual(len(calls), 1)
        self.assertEqual(self.f.sleeps, [])

    def test_key_only_goes_to_transport_never_into_errors(self):
        calls = self.script([rc.RouterError("HTTP 400: bad", 400)])
        with self.assertRaises(rc.RouterError) as cm:
            rc.chat([{"role": "user", "content": "x"}])
        self.assertEqual(calls[0][0], "sk-secret-123")
        self.assertNotIn("sk-secret-123", str(cm.exception))

    def test_truncated_flag(self):
        self.script([{"model": "m", "choices": [{"message": {"content": "par"}, "finish_reason": "length"}]}])
        r = rc.chat([{"role": "user", "content": "x"}])
        self.assertTrue(r["truncated"])

    def test_lock_released_after_error(self):
        self.script([rc.RouterError("HTTP 400", 400)])
        with self.assertRaises(rc.RouterError):
            rc.chat([{"role": "user", "content": "x"}])
        self.assertFalse(os.path.exists(os.path.join(self.tmp, rc.LOCK_NAME)))


if __name__ == "__main__":
    unittest.main(verbosity=1)
