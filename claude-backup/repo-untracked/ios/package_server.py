"""Package the matching LCARS web build and backend for the iOS app."""
import argparse
from pathlib import Path
import subprocess
import tempfile
import zipfile


ROOT = Path(__file__).resolve().parent.parent
LAUNCHER = """process.chdir(__dirname)
process.env.PORT ??= '8888'
process.env.NODE_ENV = 'production'
require('./server.cjs')
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "dist/ios/LCARS-SERVER-V1.3.2beta2.zip")
    args = parser.parse_args()
    web = ROOT / "dist/web"
    if not (web / "index.html").is_file():
        parser.error("Build the V1.3.2beta2 web assets first (npm run build).")
    with tempfile.TemporaryDirectory(prefix="lcars-server-") as temp:
        bundle = Path(temp) / "server.cjs"
        subprocess.run([
            "node", "-e",
            "require('esbuild').buildSync({entryPoints:['backend/src/index.ts'], bundle:true,"
            "platform:'node', format:'cjs', external:['bufferutil','utf-8-validate'],"
            "outfile:process.argv[1]})",
            bundle,
        ], cwd=ROOT, check=True)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(args.output, "w", zipfile.ZIP_DEFLATED) as package:
            package.write(bundle, "server.cjs")
            package.writestr("start.cjs", LAUNCHER)
            package.writestr("start.cmd", '@echo off\r\nnode "%~dp0start.cjs"\r\npause\r\n')
            package.write(ROOT / "LICENSE", "LICENSE")
            package.write(ROOT / "ios/README.zh.md", "README.zh.md")
            for file in sorted(web.rglob("*")):
                if file.is_file():
                    package.write(file, str(file.relative_to(ROOT)))
    print(args.output.resolve())


if __name__ == "__main__":
    main()
