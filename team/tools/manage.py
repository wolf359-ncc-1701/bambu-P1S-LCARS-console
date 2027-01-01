"""Owner PC: pause or resume only the G7 team channel. No printer command access."""
import json, os, subprocess, sys, secrets, shutil
from pathlib import Path
import ipaddress
conf = Path.home()/'.lcars-camera'/'team'/'gateway.json'
target = json.loads(conf.read_bytes())
ip = ipaddress.ip_address(target['listen'])
if ip not in ipaddress.ip_network('100.64.0.0/10'): raise SystemExit('Invalid G7 address')
adb = shutil.which('adb') or str(Path(os.environ['ANDROID_HOME'])/'platform-tools'/'adb.exe')
endpoint = f'{ip}:5555'
app = 'com.wolf359.lcarsrelay'
active = 'no_backup/lcars-team.json'
paused = 'no_backup/lcars-team.paused'
def run(*args):
    r = subprocess.run([adb,*args],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=30)
    if r.returncode: raise RuntimeError('ADB')
    return r.stdout
def sh(text):
    return run('-s',endpoint,'shell',text).decode('utf8').strip()
def status():
    f=sh("run-as "+app+" sh -c 'if test -f "+active+" && test ! -e "+paused+"; then echo on; elif test -f "+paused+" && test ! -e "+active+"; then echo off; fi'")
    if f not in ('on','off'): raise RuntimeError('Check service configuration')
    path=active if f=='on' else paused
    data=json.loads(run('-s',endpoint,'exec-out','run-as '+app+' cat '+path))
    if not secrets.compare_digest(json.dumps(data,sort_keys=True),json.dumps(target,sort_keys=True)):
        raise RuntimeError('Unexpected relay pairing')
    return f
def execute(mode):
    if mode not in ['status','pause','resume']: raise SystemExit('Usage: manage.py status | pause | resume')
    run('connect',endpoint)
    if sh('getprop ro.product.model')!='LM-G710':raise RuntimeError('Check G7')
    v=status()
    if mode!='status':
        enable=mode=='resume'
        next_state='on' if enable else 'off'
        if v!=next_state:
            src,dst=(paused,active) if enable else (active,paused)
            sh("run-as "+app+" sh -c 'test ! -e "+dst+" && mv "+src+' '+dst+"'")
            v=status()
            if v!=next_state:raise RuntimeError('Could not change team access')
    print('G7 队员访问配置已启用' if v=='on' else 'G7 队员访问已暂停')
if __name__=='__main__':
    try:execute(sys.argv[1] if len(sys.argv)>1 else 'status')
    except Exception as exc:
        print('无法确认 G7 队内配置，请检查本机 Tailscale、ADB 和 G7 状态。',type(exc).__name__)
        sys.exit(1)
