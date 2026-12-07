"""Build an arm64 iOS IPA for subsequent signing. Uses Xcode or Zig and LLD."""
import argparse
import os
from pathlib import Path
import plistlib
import shutil
import stat
import subprocess
import tempfile
import zipfile


ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "ios/LCARSConsole.m"
APP = "LCARSConsole"
MINIMUM = "15.4"
FRAMEWORKS = ("Foundation", "CoreFoundation", "UIKit", "WebKit")


def run(*args):
    subprocess.run(args, check=True)


def make_import_stubs(directory):
    """Generate link-time imports matching the public device framework ABI."""
    def stub(name, install, symbols=(), classes=()):
        lines = [
            "--- !tapi-tbd", "tbd-version: 4", "targets: [ arm64-ios ]",
            f"install-name: '{install}'", "exports:", "  - targets: [ arm64-ios ]",
        ]
        if symbols:
            lines.append("    symbols: [ " + ", ".join(f"'{s}'" for s in symbols) + " ]")
        if classes:
            lines.append("    objc-classes: [ " + ", ".join(classes) + " ]")
        (directory / f"lib{name}.tbd").write_text("\n".join(lines + ["...", ""]), encoding="ascii")

    def framework(name, symbols=(), classes=()):
        stub(name, f"/System/Library/Frameworks/{name}.framework/{name}", symbols, classes)

    stub("System", "/usr/lib/libSystem.B.dylib", (
        "__NSConcreteStackBlock", "__NSConcreteGlobalBlock", "__Block_object_assign",
        "__Block_object_dispose", "___stack_chk_guard", "___stack_chk_fail",
        "_memcpy", "_memset",
    ))
    stub("objc", "/usr/lib/libobjc.A.dylib", (
        "__objc_empty_cache", "_objc_alloc", "_objc_alloc_init", "_objc_msgSend",
        "_objc_msgSendSuper2", "_objc_opt_class", "_objc_release", "_objc_retain",
        "_objc_retainAutoreleasedReturnValue", "_objc_autoreleaseReturnValue",
        "_objc_claimAutoreleasedReturnValue", "_objc_retainBlock", "_objc_storeStrong",
        "_objc_unsafeClaimAutoreleasedReturnValue", "_objc_setProperty_nonatomic_copy",
        "_objc_autoreleasePoolPush", "_objc_autoreleasePoolPop",
    ))
    framework("Foundation", ("_NSStringFromClass",), (
        "NSObject", "NSString", "NSCharacterSet", "NSUserDefaults", "NSURL", "NSURLRequest",
    ))
    framework("CoreFoundation", ("___CFConstantStringClassReference",))
    framework("UIKit", ("_UIApplicationMain",), (
        "UIResponder", "UIViewController", "UIColor", "UIButton", "UILabel", "UIAlertAction",
        "UIAlertController", "UIWindow",
    ))
    framework("WebKit", classes=("WKWebView", "WKWebViewConfiguration"))


def compile_executable(work, binary, zig, lld):
    if zig:
        make_import_stubs(work)
        target = f"aarch64-ios.{MINIMUM}"
        obj = work / "console.o"
        run(zig, "cc", "-target", target, "-Os", "-fobjc-arc", "-fblocks",
            "-fno-sanitize=all", "-Werror", "-c", SRC, "-o", obj)
        # Use the iOS device linker. Some Windows Zig releases crash in their built-in Mach-O linker.
        driver = ("-flavor", "darwin") if lld.stem != "ld64.lld" else ()
        run(lld, *driver, "-arch", "arm64", "-platform_version", "ios", MINIMUM, "18.5",
            "-e", "_main", "-adhoc_codesign", "-o", binary, obj,
            *(work / f"lib{name}.tbd" for name in ("System", "objc", *FRAMEWORKS)))
    else:
        sdk = subprocess.check_output(["xcrun", "--sdk", "iphoneos", "--show-sdk-path"], text=True).strip()
        frameworks = [arg for name in FRAMEWORKS for arg in ("-framework", name)]
        run("xcrun", "--sdk", "iphoneos", "clang", "-target", f"arm64-apple-ios{MINIMUM}",
            "-isysroot", sdk, "-Os", "-fobjc-arc", "-fblocks", *frameworks, SRC, "-o", binary)


def archive(app_dir, destination):
    destination.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(destination, "w", zipfile.ZIP_DEFLATED) as ipa:
        for file in sorted(app_dir.iterdir()):
            executable = file.name == APP
            info = zipfile.ZipInfo(f"Payload/{app_dir.name}/{file.name}")
            info.create_system = 3
            info.external_attr = (stat.S_IFREG | (0o755 if executable else 0o644)) << 16
            ipa.writestr(info, file.read_bytes(), compress_type=zipfile.ZIP_DEFLATED)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--zig", type=Path, help="Path to Zig 0.15.2 for the Windows cross-build")
    parser.add_argument("--lld", type=Path, help="Path to LLD 19+ with the Darwin linker")
    parser.add_argument("--output", type=Path, default=ROOT / "dist/ios/LCARS-CONSOLE-V1.3.2beta2.ipa")
    args = parser.parse_args()
    if bool(args.zig) != bool(args.lld):
        parser.error("Provide both --zig and --lld for a cross-build, or neither for Xcode.")
    with tempfile.TemporaryDirectory(prefix="lcars-ios-") as temp:
        work = Path(temp)
        app_dir = work / f"{APP}.app"
        app_dir.mkdir()
        compile_executable(work, app_dir / APP, args.zig, args.lld)
        with (SRC.parent / "Info.plist").open("rb") as stream:
            info = plistlib.load(stream)
        assert info["MinimumOSVersion"] == MINIMUM
        with (app_dir / "Info.plist").open("wb") as stream:
            plistlib.dump(info, stream, fmt=plistlib.FMT_BINARY)
        for scale in (2, 3):
            icon_name = f"AppIcon60x60@{scale}x.png"
            shutil.copyfile(SRC.parent / "icons" / icon_name, app_dir / icon_name)
        (app_dir / "PkgInfo").write_bytes(b"APPL????")
        if os.name != "nt":
            (app_dir / APP).chmod(0o755)
        archive(app_dir, args.output)
    print(args.output.resolve())


if __name__ == "__main__":
    main()
