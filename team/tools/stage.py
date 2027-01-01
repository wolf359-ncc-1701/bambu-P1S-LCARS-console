"""Prepare owner-local Android inputs. Never copy the owner's full config to assets."""
from pathlib import Path
import argparse, base64, json, shutil, ipaddress, re
root=Path(__file__).resolve().parents[2]
p=argparse.ArgumentParser()
p.add_argument('--stage',type=Path,required=True)
p.add_argument('--libs',type=Path,required=True)
p.add_argument('--access',type=Path)
p.add_argument('--qa',action='store_true')
a=p.parse_args()
stage=a.stage.resolve()
if root in stage.parents or stage==root or not stage.name.startswith(('team-build-','team-qa-')):
    raise SystemExit('Select an isolated, owner-only staging folder outside the repository')
if a.qa != stage.name.startswith('team-qa-'): raise SystemExit('Select the matching variant')
if stage.exists(): raise SystemExit('Select a new staging directory')
if a.qa:
    info={}
else:
    if not a.access or root in a.access.resolve().parents:raise SystemExit('Use a protected enrollment record outside the repository')
    info=json.loads(a.access.read_bytes())
    if set(info)!={'address','node','key','auth','relay','origin'}:raise SystemExit('Unexpected credential fields')
    if not (ipaddress.ip_address(info['address']) in ipaddress.ip_network('100.64.0.0/10')
        and re.fullmatch(r'https://lcars-camera-[a-f0-9]{12}\.[a-z0-9][a-z0-9-]{0,62}\.workers\.dev',info['origin'])
        and re.fullmatch(r'[a-f0-9]{64}',info['relay'])
        and re.fullmatch(r'[A-Za-z0-9_-]{6,64}',info['node'])
        and re.fullmatch(r'tskey-auth-[a-zA-Z0-9_-]{21,}',info['auth'])
        and len(base64.b64decode(info['key'],validate=True))==32):
        raise SystemExit('Incomplete provisioning')
assets=stage/'assets'
web=assets/'web'
shutil.copytree(root/'team/web/dist',web)
(assets/'bootstrap.json').write_text(json.dumps(info,separators=(',',':')),encoding='utf-8')
(web/'sfx').mkdir()
cues=('keyok1 keyok2 keyok3 keyok4 scrshow computerbeep_20 computerbeep_21 computerbeep_1 input_ok_3_clean '
      'computerbeep_54 computerbeep_42 input_ok_1_clean denybeep3 denybeep1 consolewarning critical alert24 '
      'computer_activate communications_end_transmission computerbeep_73 processing2 input_ok_4 scrscroll1')
for name in cues.split():
    shutil.copyfile(root/'frontend/public/sfx'/(name+'.mp3'),web/'sfx'/(name+'.mp3'))
for abi in ['arm64-v8a','armeabi-v7a','x86_64','x86']:
    folder=stage/'libs'/abi
    folder.mkdir(parents=True)
    shutil.copyfile(a.libs/abi/'liblcarslink.so',folder/'liblcarslink.so')
licenses=assets/'notices'
licenses.mkdir()
for f in (root/'frontend/src/lcars/fonts').glob('OFL-*.txt'):shutil.copy2(f,licenses)
shutil.copyfile(root/'LICENSE',licenses/'LCARS.txt')
if (a.libs/'THIRD-PARTY-NOTICES.txt').exists():
    shutil.copyfile(a.libs/'THIRD-PARTY-NOTICES.txt',licenses/'THIRD-PARTY-NOTICES.txt')
elif not a.qa:
    raise SystemExit('Generate license notices first')
print('Inputs ready. Variant:', 'QA' if a.qa else 'team')
