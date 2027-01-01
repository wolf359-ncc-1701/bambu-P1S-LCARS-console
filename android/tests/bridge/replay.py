"""Exercise the production G7 bridge with a loopback TLS peer and a delayed reader."""

import argparse
import os
from pathlib import Path
import secrets
import subprocess
import tempfile

here = Path(__file__).resolve().parent
bridge = here.parents[1] / "app/src/main/java/com/bambulab/p1screen/WsTlsBridge.java"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--iterations", type=int, default=20, choices=range(1, 501), metavar="1..500")
parser.add_argument("--gradle", type=Path, default=Path(os.environ.get("GRADLE_USER_HOME", Path.home() / ".gradle")))
args = parser.parse_args()
cache = args.gradle.resolve() / "caches/modules-2/files-2.1/org.nanohttpd"
jars = []
for name in ("nanohttpd", "nanohttpd-websocket"):
    jar = next((cache / name / "2.3.1").glob(f"*/{name}-2.3.1.jar"), None)
    if not jar:
        parser.error(f"Missing {name} 2.3.1. Build the Android console first or set --gradle.")
    jars.append(str(jar))

with tempfile.TemporaryDirectory(prefix="lcars-bridge-") as temp:
    env = dict(os.environ, REPLAY_TEST_PASS=secrets.token_hex(24))
    def run(*command, timeout=60):
        subprocess.run(command, cwd=temp, env=env, check=True, timeout=timeout)

    # javac only sees the scheduler shim in this test directory.
    (Path(temp) / "Log.java").write_text("""package android.util;
public final class Log {
  public static int d(String t, String msg) { return 0; }
  public static int e(String t, String msg, Throwable ex) { return 0; }
}
""", encoding="utf8")
    run("keytool", "-genkeypair", "-alias", "loopback", "-keyalg", "EC", "-groupname", "secp256r1",
        "-dname", "CN=localhost", "-validity", "1", "-storetype", "PKCS12", "-keystore", "loopback.p12",
        "-storepass:env", "REPLAY_TEST_PASS", "-noprompt")
    run("javac", "-encoding", "UTF-8", "-cp", os.pathsep.join(jars), "-d", "out",
        bridge, here / "BridgeReplay.java", "Log.java")
    run("java", "-cp", os.pathsep.join(["out", *jars]), "com.bambulab.p1screen.BridgeReplay",
        str(args.iterations), timeout=max(90, args.iterations * 5))
