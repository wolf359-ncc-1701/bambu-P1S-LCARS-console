"""Offline tests for review.py: unblinding, averaging, JSON extraction, error text. The router is never called."""
import json
import os
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import review  # noqa: E402


def scores(v):
    return {c: v for c in review.CRITERIA}


class T(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="review 测试 ")

    def run_cli(self, *args):
        return subprocess.run([sys.executable, os.path.join(HERE, "review.py"), *args], capture_output=True, text=True, encoding="utf-8")

    def test_extract_json_handles_fences_and_prose(self):
        self.assertEqual(review.extract_json('Sure!\n```json\n{"a": 1}\n```\n'), {"a": 1})
        with self.assertRaises(ValueError):
            review.extract_json("no json here")

    def test_ab_unblinds_and_averages(self):
        pairs = os.path.join(self.tmp, "p1")
        os.makedirs(pairs)
        json.dump({"main": "AB", "alert": "BA"}, open(os.path.join(pairs, "key.json"), "w"))
        for n in ("main", "alert"):
            open(os.path.join(pairs, n + ".pair.jpg"), "wb").write(b"\xff\xd8\xff\xd9")
        reply = {"states": {
            "main": {"A": scores(8), "B": scores(6), "winner": "A", "why": "x", "weaker": "B", "gaps": ["thin line weights"]},
            "alert": {"A": scores(5), "B": scores(9), "winner": "B", "why": "y", "weaker": "A", "gaps": ["wave is too fat"]}}}
        rp = os.path.join(self.tmp, "reply.md")
        open(rp, "w").write("```json\n" + json.dumps(reply) + "\n```")
        out = os.path.join(self.tmp, "out")
        r = self.run_cli("ab", "--pairs", pairs, "--out", out, "--dry", rp)
        self.assertEqual(r.returncode, 0, r.stderr)
        d = json.load(open(os.path.join(out, "ab.json")))
        # main: key AB -> left A is REF(a). alert: key BA -> left is OURS(b), so position A = b
        self.assertEqual(d["states"]["main"]["a"]["mean"], 8.0)
        self.assertEqual(d["states"]["main"]["b"]["mean"], 6.0)
        self.assertEqual(d["states"]["alert"]["b"]["mean"], 5.0)
        self.assertEqual(d["states"]["alert"]["a"]["mean"], 9.0)
        self.assertEqual(d["states"]["main"]["wins"], {"a": 1, "b": 0, "tie": 0})
        self.assertEqual(d["states"]["alert"]["wins"], {"a": 1, "b": 0, "tie": 0})
        self.assertEqual(d["states"]["main"]["gaps_b"], ["thin line weights"])
        self.assertEqual(d["states"]["alert"]["gaps_b"], ["wave is too fat"])
        self.assertEqual(d["overall"], {"a": 8.5, "b": 5.5})

    def test_chunking_and_only(self):
        pairs = os.path.join(self.tmp, "pc")
        os.makedirs(pairs)
        with open(os.path.join(pairs, "key.json"), "w") as f:
            json.dump({"a": "AB", "b": "AB", "c": "AB"}, f)
        reply = {"states": {n: {"A": scores(7), "B": scores(5), "winner": "A", "why": "", "weaker": "B", "gaps": []} for n in "abc"}}
        rp = os.path.join(self.tmp, "r3.md")
        with open(rp, "w") as f:
            json.dump(reply, f)
        out = os.path.join(self.tmp, "oc")
        r = self.run_cli("ab", "--pairs", pairs, "--out", out, "--dry", rp, "--chunk", "2")
        self.assertEqual(r.returncode, 0, r.stderr)
        with open(os.path.join(out, "ab.json")) as f:
            self.assertEqual(sorted(json.load(f)["states"]), ["a", "b", "c"])
        out2 = os.path.join(self.tmp, "oc2")
        r = self.run_cli("ab", "--pairs", pairs, "--out", out2, "--dry", rp, "--only", "b")
        with open(os.path.join(out2, "ab.json")) as f:
            self.assertEqual(sorted(json.load(f)["states"]), ["b"])

    def test_non_json_reply_gives_clear_error(self):
        pairs = os.path.join(self.tmp, "p")
        os.makedirs(pairs)
        json.dump({"main": "AB"}, open(os.path.join(pairs, "key.json"), "w"))
        open(os.path.join(pairs, "main.pair.jpg"), "wb").write(b"\xff\xd8\xff\xd9")
        rp = os.path.join(self.tmp, "bad.md")
        open(rp, "w").write("I cannot do that.")
        r = self.run_cli("ab", "--pairs", pairs, "--out", os.path.join(self.tmp, "o"), "--dry", rp)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("review error", r.stderr)

    def test_code_sorts_by_severity(self):
        rp = os.path.join(self.tmp, "code.md")
        json.dump({"verdict": "ok", "findings": [{"id": "F2", "severity": "low", "file": "a.js", "line": 3, "problem": "p", "fix": "f"},
                                                  {"id": "F1", "severity": "high", "file": "a.js", "line": 1, "problem": "p", "fix": "f"}]}, open(rp, "w"))
        src = os.path.join(self.tmp, "a.js")
        open(src, "w").write("let a;")
        out = os.path.join(self.tmp, "c")
        r = self.run_cli("code", "--files", src, "--out", out, "--dry", rp)
        self.assertEqual(r.returncode, 0, r.stderr)
        d = json.load(open(os.path.join(out, "code.json")))
        self.assertEqual([f["id"] for f in d["findings"]], ["F1", "F2"])

    def test_score_adds_mean(self):
        rp = os.path.join(self.tmp, "s.md")
        json.dump({"screens": {"x": dict(scores(6), issues=["a"])}}, open(rp, "w"))
        img = os.path.join(self.tmp, "x.png")
        open(img, "wb").write(b"\x89PNG")
        out = os.path.join(self.tmp, "s")
        r = self.run_cli("score", "--images", img, "--out", out, "--dry", rp)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(json.load(open(os.path.join(out, "score.json")))["screens"]["x"]["mean"], 6.0)


if __name__ == "__main__":
    unittest.main(verbosity=1)
