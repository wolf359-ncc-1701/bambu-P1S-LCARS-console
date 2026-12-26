"""Inspect P1S LCARS signing identifiers or prepare a new, unsigned Full IPA.
Uses only Python 3's standard library. Never reads a signing key or provisioning profile.
"""
import argparse
import copy
import hashlib
import plistlib
import re
import sys
import zipfile
from pathlib import Path

APP = 'Payload/LCARS.app/'
EXT = APP + 'PlugIns/LCARSWidgets.appex/'
MAIN, WIDGET = APP + 'Info.plist', EXT + 'Info.plist'


def require(ok, message):
    if not ok:
        raise ValueError(message)


def identifier(value):
    require(isinstance(value, str) and len(value) <= 220 and
            re.fullmatch(r'[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+', value),
            '请输入完整的 Bundle ID，例如 com.example.P1S')
    return value


def read_info(archive, path):
    item = archive.getinfo(path)
    require(item.file_size < 2 * 1024 * 1024, '异常的 Info.plist 大小')
    data = plistlib.loads(archive.read(item))
    require(isinstance(data, dict), '无法读取 Info.plist')
    return data


def get_id(path):
    with zipfile.ZipFile(path) as archive:
        app = read_info(archive, MAIN)
        require(app.get('CFBundleExecutable') == 'LCARS', '请选择 P1S LCARS 的 IPA')
        return identifier(app['CFBundleIdentifier'])


def check(archive):
    app = read_info(archive, MAIN)
    bundle = identifier(app['CFBundleIdentifier'])
    require(app.get('CFBundleExecutable') == 'LCARS', '不支持这个应用')
    require(WIDGET in archive.namelist(), '未找到灵动岛扩展，请使用 Full 并保留插件')
    ext = read_info(archive, WIDGET)
    require(ext.get('CFBundleIdentifier') == bundle + '.widgets', '主应用和扩展 ID 不匹配')
    ids = app.get('BGTaskSchedulerPermittedIdentifiers', [])
    require(all(bundle + '.tracking.' + k in ids for k in ('*', 'active')),
            '后台跟踪 ID 不匹配，先用原始 Full 包生成对应版本，再签名')
    require(app.get('NSSupportsLiveActivities') and 'processing' in app.get('UIBackgroundModes', []),
            '缺少实时活动或后台处理声明')
    require(app.get('CFBundleVersion') == ext.get('CFBundleVersion'), '版本号不匹配')
    return bundle


def prepare(source, bundle):
    bundle = identifier(bundle)
    with zipfile.ZipFile(source) as z:
        entries = z.infolist()
        require(len(entries) <= 5000 and len(entries) == len(set(z.namelist())) and
                sum(item.file_size for item in entries) < 256 * 1024 * 1024,
                '请使用原始 Full 安装包')
        require(not any('/_CodeSignature/' in n or n.endswith('.mobileprovision') for n in z.namelist()),
                '输入包已有签名，请选择原始未签名 Full 包')
        if check(z) == bundle:
            return source
        result = source.with_name(source.stem + '-custom.ipa')
        require(not result.exists(), '输出文件已存在，请先移走原来的 custom 包')
        with zipfile.ZipFile(result, 'x') as dest:
            for item in entries:
                data = z.read(item)
                if item.filename in (MAIN, WIDGET):
                    info = plistlib.loads(data)
                    if item.filename == MAIN:
                        info['CFBundleIdentifier'] = bundle
                        info['BGTaskSchedulerPermittedIdentifiers'] = [
                            bundle + '.tracking.*', bundle + '.tracking.active']
                    else:
                        info['CFBundleIdentifier'] = bundle + '.widgets'
                    data = plistlib.dumps(info, fmt=plistlib.FMT_BINARY)
                dest.writestr(copy.copy(item), data)
        with zipfile.ZipFile(result) as target:
            require(check(target) == bundle and target.testzip() is None, '新包检查失败')
            require(all(z.read(n) == target.read(n) for n in z.namelist() if n not in (MAIN, WIDGET)),
                    '应用程序或资源有意外变化')
        return result


def main():
    parser = argparse.ArgumentParser(description='核对 LCARS 主应用、组件和跟踪 ID，不会签名或安装')
    parser.add_argument('--source', type=Path)
    options = parser.add_mutually_exclusive_group()
    options.add_argument('--bundle', help='目标主程序 ID')
    options.add_argument('--previous', type=Path, help='沿用已签名旧版的主程序 ID')
    options.add_argument('--check', type=Path, help='仅核对已签名或未签名包的声明')
    args = parser.parse_args()
    source = args.source or Path(__file__).with_name('P1S-LCARS-1.0.3-Full-unsigned.ipa')
    if args.check:
        with zipfile.ZipFile(args.check) as z:
            print('标识与后台声明匹配', check(z))
            print('仅检查应用声明，未检查签名证书。')
        return
    target = args.bundle
    if args.previous:
        target = get_id(args.previous)
    elif not target:
        entered = input('输入原来的主应用 Bundle ID，或拖入已签名旧版 IPA。回车保留原 ID\n').strip().strip('"')
        target = get_id(Path(entered)) if entered.lower().endswith('.ipa') else entered or get_id(source)
    result = prepare(source, target)
    print('主应用', target)
    print('扩展', target + '.widgets')
    print('未签名安装包', result)
    print('SHA256', hashlib.sha256(result.read_bytes()).hexdigest())
    print('请用原来的 Apple ID 签名，保留扩展和以上 ID。')


if __name__ == '__main__':
    try:
        main()
    except (OSError, KeyError, EOFError, ValueError, zipfile.BadZipFile, plistlib.InvalidFileException) as err:
        print('检查失败', err, file=sys.stderr)
        sys.exit(1)
