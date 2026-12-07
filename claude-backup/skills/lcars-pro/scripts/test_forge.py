"""Offline tests for forge: parsing, safe apply, repair loop, restore, ordering. The router is faked."""
import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import forge  # noqa: E402

F = "```"


def block(path, body, lang="js", marker="//"):
    return "%s%s\n%s FILE: %s\n%s\n%s\n" % (F, lang, marker, path, body, F)


class Parse(unittest.TestCase):
    def test_full_file_blocks(self):
        t = "intro\n" + block("a/x.js", "let a = 1;") + "\n" + block("b/y.html", "<p>hi</p>", "html", "<!--").replace("<!-- FILE: b/y.html", "<!-- FILE: b/y.html -->")
        e = forge.parse_reply(t, "files")
        self.assertEqual([x["file"] for x in e], ["a/x.js", "b/y.html"])
        self.assertEqual(e[0]["full"], "let a = 1;\n")
        self.assertFalse(e[0]["truncated"])

    def test_marker_before_fence(self):
        t = "**FILE: z/q.py**\n%spython\nprint(1)\n%s\n" % (F, F)
        e = forge.parse_reply(t, "files")
        self.assertEqual(e[0]["file"], "z/q.py")
        self.assertEqual(e[0]["full"], "print(1)\n")

    def test_unclosed_fence_is_truncated(self):
        t = "%sjs\n// FILE: a.js\nlet a = [1,\n" % F
        e = forge.parse_reply(t, "files")
        self.assertTrue(e[0]["truncated"])

    def test_patch_blocks(self):
        t = ("FILE: a.js\n<<<<<<< SEARCH\nold1\n=======\nnew1\n>>>>>>> REPLACE\n"
             "FILE: b.js\n<<<<<<< SEARCH\nold2\nold3\n=======\nnew2\n>>>>>>> REPLACE\n")
        e = forge.parse_reply(t, "patch")
        self.assertEqual([(x["file"], x["search"], x["replace"]) for x in e], [("a.js", "old1", "new1"), ("b.js", "old2\nold3", "new2")])

    def test_patch_unfinished_is_truncated(self):
        e = forge.parse_reply("FILE: a.js\n<<<<<<< SEARCH\nold\n=======\nnew", "patch")
        self.assertTrue(e[0]["truncated"])


class Apply(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp(prefix="forge 空格 ")
        self.bk = os.path.join(self.root, "bk")
        os.makedirs(os.path.join(self.root, "src"))
        with open(os.path.join(self.root, "src", "a.js"), "w") as f:
            f.write("line1\nline2\nline3\n")

    def edit(self, **k):
        e = {"file": "src/a.js", "full": None, "search": None, "replace": None, "truncated": False}
        e.update(k)
        return e

    def test_full_write_backs_up(self):
        w = forge.apply_edits([self.edit(full="NEW\n")], ["src/"], self.root, self.bk)
        self.assertEqual(w, [os.path.join("src", "a.js")])
        self.assertEqual(open(os.path.join(self.bk, "src", "a.js")).read(), "line1\nline2\nline3\n")

    def test_outside_allowlist_rejected(self):
        with self.assertRaises(forge.ForgeError):
            forge.apply_edits([self.edit(file="other/b.js", full="x")], ["src/"], self.root, self.bk)

    def test_traversal_rejected(self):
        with self.assertRaises(forge.ForgeError):
            forge.apply_edits([self.edit(file="../evil.js", full="x")], ["src/", "../"], self.root, self.bk)

    def test_patch_applies_and_tolerates_trailing_space(self):
        forge.apply_edits([self.edit(search="line2  ", replace="LINE2")], ["src/a.js"], self.root, self.bk)
        self.assertEqual(open(os.path.join(self.root, "src", "a.js")).read(), "line1\nLINE2\nline3\n")

    def test_patch_not_found_and_ambiguous(self):
        with self.assertRaises(forge.ForgeError) as c:
            forge.apply_edits([self.edit(search="nope", replace="x")], ["src/"], self.root, self.bk)
        self.assertIn("not found in src", str(c.exception))
        with open(os.path.join(self.root, "src", "a.js"), "w") as f:
            f.write("a\na\n")
        with self.assertRaises(forge.ForgeError) as c:
            forge.apply_edits([self.edit(search="a", replace="b")], ["src/"], self.root, self.bk)
        self.assertIn("ambiguous", str(c.exception))

    def test_atomic_when_second_edit_fails(self):
        with self.assertRaises(forge.ForgeError):
            forge.apply_edits([self.edit(full="CHANGED\n"), self.edit(file="src/new.js", search="zzz", replace="y")], ["src/"], self.root, self.bk)
        self.assertEqual(open(os.path.join(self.root, "src", "a.js")).read(), "line1\nline2\nline3\n")


class Loop(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp(prefix="forge 空格 ")
        for d in ("work", "src"):
            os.makedirs(os.path.join(self.root, d), exist_ok=True)
        self._chat = forge.rc.chat

    def tearDown(self):
        forge.rc.chat = self._chat

    def job(self, jid="t1", validate=None, mode="files", targets=("src/",), name="job.json"):
        with open(os.path.join(self.root, "work", "p.md"), "w") as f:
            f.write("make it")
        j = {"id": jid, "prompt": "work/p.md", "mode": mode, "targets": list(targets), "validate": validate or [], "rounds": 3}
        path = os.path.join(self.root, "work", name)
        with open(path, "w") as f:
            json.dump(j, f)
        return path

    def fake(self, replies):
        seen = []

        def chat(messages, model=None, max_tokens=None, **k):
            seen.append(list(messages))
            r = replies[len(seen) - 1]
            if isinstance(r, Exception):
                raise r
            return {"content": r, "served": "fake", "finish": "stop", "usage": {"prompt_tokens": 1, "completion_tokens": 2}, "truncated": False, "elapsed_s": 0}
        forge.rc.chat = chat
        return seen

    PY_OK = 'python -c "import sys; sys.exit(0 if \'GOOD\' in open(\'src/m.js\').read() else 1)"'

    def test_dry_pass_and_fail(self):
        rp = os.path.join(self.root, "reply.md")
        with open(rp, "w") as f:
            f.write(block("src/m.js", "GOOD"))
        r = forge.run_job(self.job(validate=[self.PY_OK]), dry=rp, root=self.root)
        self.assertEqual(r["status"], "pass")
        with open(rp, "w") as f:
            f.write(block("src/m.js", "BAD"))
        r = forge.run_job(self.job(validate=[self.PY_OK]), dry=rp, root=self.root)
        self.assertEqual(r["status"], "fail")
        self.assertEqual(r["rounds"], 1)

    def test_repair_round_gets_validation_log(self):
        seen = self.fake([block("src/m.js", "BAD"), block("src/m.js", "GOOD")])
        r = forge.run_job(self.job(validate=[self.PY_OK]), root=self.root)
        self.assertEqual((r["status"], r["rounds"]), ("pass", 2))
        second_user = seen[1][-1]["content"]
        self.assertIn("failed validation", second_user)
        self.assertIn("[exit 1]", second_user)

    def test_router_error_restores_targets(self):
        with open(os.path.join(self.root, "src", "m.js"), "w") as f:
            f.write("ORIG")
        self.fake([block("src/m.js", "BAD"), forge.rc.RouterError("HTTP 503", 503)])
        r = forge.run_job(self.job(validate=[self.PY_OK]), root=self.root)
        self.assertEqual(r["status"], "error")
        self.assertEqual(open(os.path.join(self.root, "src", "m.js")).read(), "ORIG")

    def test_truncated_reply_asks_to_continue(self):
        seen = self.fake(["%sjs\n// FILE: src/m.js\nlet x = [1,\n" % F, block("src/m.js", "GOOD")])
        r = forge.run_job(self.job(validate=[self.PY_OK]), root=self.root)
        self.assertEqual((r["status"], r["rounds"]), ("pass", 2))
        self.assertIn("cut off", seen[1][-1]["content"])

    def test_disallowed_path_gets_feedback_not_a_write(self):
        seen = self.fake([block("secret/x.js", "GOOD"), block("src/m.js", "GOOD")])
        r = forge.run_job(self.job(validate=[self.PY_OK]), root=self.root)
        self.assertEqual(r["status"], "pass")
        self.assertIn("path not allowed", seen[1][-1]["content"])
        self.assertFalse(os.path.exists(os.path.join(self.root, "secret")))

    def test_run_many_is_sequential_and_stops_on_router_error(self):
        os.makedirs(os.path.join(self.root, "jobs"))
        for k in ("a", "b", "c"):
            p = self.job(jid=k, validate=['python -c "open(\'order.txt\',\'a\').write(\'%s\')"' % k], targets=("src/", "order.txt"), name="x.json")
            os.replace(p, os.path.join(self.root, "jobs", k + ".json"))
        self.fake([block("src/a.js", "1"), block("src/b.js", "2"), forge.rc.RouterError("HTTP 500", 500)])
        rs = forge.run_many("jobs", root=self.root)
        self.assertEqual([r["status"] for r in rs], ["pass", "pass", "error"])
        self.assertEqual(open(os.path.join(self.root, "order.txt")).read(), "ab")


if __name__ == "__main__":
    unittest.main(verbosity=1)
