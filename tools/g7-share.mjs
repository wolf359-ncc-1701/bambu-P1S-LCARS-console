// Enable automatic sharing for the active physical printer on a trusted G7.
// Private material goes only to the app's private directory through ADB stdin.
// Usage: node tools/g7-share.mjs <adb-device-id> [--disable]
import { execFileSync } from 'node:child_process'
import { createHash, pbkdf2Sync } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export function sharedKey(viewToken, origin, serial, accessCode) {
  if (!/^[0-9a-f]{64}$/.test(viewToken) || !/^https:\/\/[a-z0-9.-]+$/.test(origin) ||
      !/^[a-zA-Z0-9_-]{4,64}$/.test(serial) || !/^[A-Za-z0-9]{8}$/.test(accessCode)) throw Error('Invalid printer or relay')
  // Neither the camera token nor the serial alone can authenticate chamber commands.
  return pbkdf2Sync(accessCode, 'LCARS-G7/2\n'+origin+'\n'+serial+'\n'+viewToken, 600000, 32, 'sha256')
}

const app='com.bambulab.p1screen'
async function main() {
  const [, ,device,mode]=process.argv
  if (!device || !/^[a-zA-Z0-9.:-]{3,90}$/.test(device) || (mode && mode!=='--disable')) {
    throw Error('Usage: node tools/g7-share.mjs <adb-device-id> [--disable]')
  }
  const adb=(args,input) => execFileSync('adb',['-s',device,...args],
    {input,stdio:['pipe','pipe','pipe'],windowsHide:true,timeout:20000})
  const sh=cmd=>adb(['shell',cmd]).toString().trim()
  const local=cmd=>'run-as '+app+' sh -c \''+cmd+'\''
  const file='no_backup/lcars-g7.sync'
  if(sh('getprop ro.product.model')!=='LM-G710' || !/^\d+$/.test(sh('pidof '+app))) throw Error('Open the console on the G7')
  if(mode==='--disable') {
    sh(local('rm -f '+file))
    if(sh(local('test ! -e '+file+' && echo removed'))!=='removed') throw Error('Could not remove access')
    console.log('Automatic access removed. Existing manual keys are unchanged.')
    return
  }
  const folder=join(homedir(),'.lcars-camera')
  const {origin,VIEW_TOKEN}=JSON.parse(readFileSync(join(folder,'iphone.json'),'utf8'))
  if(JSON.parse(readFileSync(join(folder,'deployment.json'),'utf8')).origin!==origin) throw Error('Relay mismatch')
  const generation=()=>adb(['exec-out','run-as '+app+' cat no_backup/lcars-g7.key'])
  const initial=generation()
  const raw=Buffer.from(initial.toString().trim(),'base64')
  if(raw.length!==32) throw Error('Enable G7 chamber sharing first')
  const id=sh('pidof '+app)
  if(!/^\d+$/.test(id)) throw Error('Console unavailable')
  const port=adb(['forward','tcp:0','localabstract:webview_devtools_remote_'+id]).toString().trim()
  if(!/^\d+$/.test(port)) throw Error('WebView unavailable')
  let socket
  try {
    const host='127.0.0.1:'+port
    const tabs=await (await fetch('http://'+host+'/json/list',{signal:AbortSignal.timeout(9000)})).json()
    const tab=tabs.find(t=>/^http:\/\/(127\.0\.0\.1|localhost):8888\//.test(t.url))
    if(!tab) throw Error('Open the bundled console')
    const path=new URL(tab.webSocketDebuggerUrl).pathname
    socket=new WebSocket('ws://'+host+path)
    const expression=String.raw`(()=>{
      const c=window.client
      const s=JSON.parse(window.__lcarsChamber('{"op":"state","probe":true}',Date.now()+1200))
      const x=JSON.parse(localStorage.device)
      const d=(Array.isArray(x)?x:[x]).find(d=>d.serial===s.serial)
      if(!d || c.isDemo || !s.serial || !c.mqttClient?.connected || !s.state.online ||
         s.state.config.broker!=='cloud' || s.serial!==c.connectOptions?.serial ||
         !window.P1ScreenBridge.chamberSharing()) return
      return {serial:s.serial, mac:s.state.config.mac, code:d.code}
    })()`
    const data=await new Promise((yes,no)=>{
      const timer=setTimeout(()=>no(Error('Console timeout')),12000)
      socket.onopen=()=>socket.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression,returnByValue:true}}))
      socket.onerror=()=>{clearTimeout(timer); no(Error('WebView unavailable'))}
      socket.onmessage=e=>{
        const r=JSON.parse(e.data)
        if (r.id!==1) return
        clearTimeout(timer)
        yes(r.result?.result?.value)
      }
    })
    if(!data || !/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(data.mac)) throw Error('Select an online printer and heater')
    const key=sharedKey(VIEW_TOKEN,origin,data.serial,data.code)
    const blob=JSON.stringify({serial:data.serial,mac:data.mac,key:key.toString('base64'),
      generation:createHash('sha256').update(raw).digest('base64')})
    if(!initial.equals(generation())) throw Error('Sharing changed, please retry')
    adb(['shell','-T',local('set -e; umask 077; cat > '+file+'.new; mv '+file+'.new '+file)],Buffer.from(blob))
    if(!adb(['exec-out','run-as '+app+' cat '+file]).equals(Buffer.from(blob))) throw Error('Write not verified')
    console.log('G7 automatic sharing provisioned for the selected printer and heater. No control commands sent.')
  } finally {
    socket?.close()
    adb(['forward','--remove','tcp:'+port])
  }
}

if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(()=>{console.error('Sharing unavailable. Check ADB, G7 sharing, local configuration and the active printer.');process.exitCode=1})
}
