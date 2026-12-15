"""Run with python android/tests/test_charge_guard.py from any host with a JDK and bash."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
MAIN = HERE.parent / "app/src/main"
BASH = (Path(os.environ.get("ProgramFiles", "C:/Program Files")) / "Git/bin/bash.exe"
        if os.name == "nt" else shutil.which("bash"))


class ChargeGuardTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name)
        self.switch = self.path / "mock"
        self.switch.write_text("1")
        source = (MAIN / "res/raw/charge_guard.sh").read_text(encoding="utf-8")
        # Never run the production prologue or let a test touch a system device.
        script = "node=\nfor file in mock\n" + source[source.index("\ndo\n") + 1:]
        self.assertNotIn("/sys/", script)
        self.assertNotIn("su ", script)
        self.script = script.replace("read -r -t 75", "read -r -t 1")

    def test_policy(self):
        source = MAIN / "java/com/bambulab/p1screen/ChargePolicy.java"
        subprocess.run(["javac", "-d", self.path, source, HERE / "ChargePolicyTest.java"], check=True)
        subprocess.run(["java", "-ea", "-cp", self.path, "com.bambulab.p1screen.ChargePolicyTest"],
                       check=True)

    def run_script(self, commands, output, final="1", success=True):
        result = subprocess.run([BASH, "--noprofile", "--norc", "-c", self.script],
                                cwd=self.path, input=commands.encode("ascii"), capture_output=True, timeout=8)
        self.assertEqual(result.stdout.decode("ascii").split(), output.split(), result.stderr)
        self.assertEqual(self.switch.read_text().strip(), final)
        self.assertEqual(result.returncode == 0, success)

    def test_hysteresis_and_release(self):
        self.run_script("pause\npause\nallow\nstop\n", "ready:charger paused paused ready off")

    def test_stop_while_paused(self):
        self.run_script("pause\nstop\n", "ready:charger paused off")

    def test_unexpected_eof(self):
        self.run_script("pause\n", "ready:charger paused")

    def test_heartbeat_timeout_with_open_pipe(self):
        with subprocess.Popen([BASH, "--noprofile", "--norc", "-c", self.script], cwd=self.path,
                              stdin=subprocess.PIPE, stdout=subprocess.PIPE) as proc:
            proc.stdin.write(b"pause\n")
            proc.stdin.flush()
            self.assertEqual(proc.stdout.readline().strip(), b"ready:charger")
            self.assertEqual(proc.stdout.readline().strip(), b"paused")
            self.assertEqual(self.switch.read_text().strip(), "0")
            proc.wait(timeout=6)
            self.assertEqual(self.switch.read_text().strip(), "1")

    def test_existing_pause_is_not_ours(self):
        self.switch.write_text("0")
        self.run_script("allow\n", "busy", "0", False)

    def test_unknown_switch_value(self):
        self.switch.write_text("unknown")
        self.run_script("pause\n", "unsupported", "unknown", False)

    def test_reject_unknown_command_and_restore(self):
        self.run_script("pause\nother\n", "ready:charger paused", success=False)


if __name__ == "__main__":
    unittest.main(verbosity=2)
