"""Select an installed iPhone and bound cold boots on ephemeral macOS runners."""
import json
import re
import subprocess
import sys


def sim(*args, timeout=60):
    return subprocess.check_output(['xcrun', 'simctl', *args], timeout=timeout, text=True)


devices = json.loads(sim('list', 'devices', 'available', '-j'))['devices']
rows = [(int(m.group(1)), int(m.group(2)), phone['name'], phone['udid'])
        for key, values in devices.items() if (m := re.search(r'iOS-(\d+)-(\d+)', key)) and int(m.group(1)) >= 18
        for phone in values if phone['name'].startswith('iPhone') and phone['isAvailable']]
ordered = sorted(rows, key=lambda r: (-r[0], -r[1], 'Pro' not in r[2], r[2]))
for major, minor, name, udid in ordered[:2]:
    print('Booting', name, major, minor, file=sys.stderr, flush=True)
    try:
        sim('bootstatus', udid, '-b', timeout=400)
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired) as error:
        print(type(error).__name__, 'on', name, file=sys.stderr)
        try:
            sim('shutdown', udid, timeout=20)
        except subprocess.SubprocessError:
            pass
        continue
    print(udid)
    break
else:
    sys.exit('No iPhone simulator finished booting')
