// End-to-end, without a real login, camera, printer or controller.
// Usage: node ios/Tests/transport.mjs path/to/Payload/LCARS.app/Web output-directory
import assert from 'node:assert/strict'
import {readFileSync,mkdirSync} from 'node:fs'
import {resolve,sep} from 'node:path'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright-core')
const mqtt=require('mqtt-packet')
const serial='TEST00000000001'
const fixture=JSON.parse(readFileSync(new URL('../../frontend/src/lcars/demoFixture.json',import.meta.url)))
const root=resolve(process.argv[2]||'dist/web'), out=resolve(process.argv[3]||'dist/screens')
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true,args:['--disable-background-networking','--mute-audio']})
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const image=await (async()=>{
  const page=await browser.newPage()
  const jpg=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=640;c.height=360;const ctx=c.getContext('2d');ctx.fillStyle='#142331';ctx.fillRect(0,0,640,360);ctx.fillStyle='#79d2fe';ctx.font='bold 28px system-ui';ctx.fillText('P1S   /   CAMERA TEST',80,164);ctx.fillStyle='#f8a585';ctx.fillRect(80,184,318,8);return c.toDataURL('image/jpeg').split(',')[1]})
  await page.close();return jpg
})()
try {
 for(const global of [false,true]){
  const region=global?'global':'china'
  const p=await browser.newPage({locale:'zh-CN',hasTouch:true,deviceScaleFactor:global?2:3,viewport:global?{width:812,height:375}:{width:912,height:420}})
  const live={...fixture.print,command:'push_status',sequence_id:'0',gcode_state:'RUNNING',mc_percent:74,layer_num:352,total_layer_num:480,mc_remaining_time:54,task_id:'77',subtask_id:'101',subtask_name:'TEST MODEL',gcode_file:'model.gcode.3mf',stg_cur:255,print_error:0,hms:[],s_obj:[]}
  let feed,frames=0,cloud='',relay='',subscriptions=0
  const logs=[],errors=[],states=[],controls=[],actions=[],sounds=[]
  const g7=JSON.parse(readFileSync(new URL('./chamber-fixture.json',import.meta.url)))
  let paired='',reachable=true,tracking=false,enabled=false,manual=0
  const brokers=new Map()
  p.on('console',m=>{if(m.type()==='error'||m.text().includes('connect failed'))errors.push(m.text().slice(0,120))})
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(8500)
  await p.route('**/*',r=>{
   const u=new URL(r.request().url())
   if(u.origin!=='http://localhost'){errors.push('unexpected external request');return r.abort()}
   const path=resolve(root,'.'+decodeURIComponent(u.pathname))
   assert(path.startsWith(root+sep))
   return r.fulfill({path})
  })
  await p.routeWebSocket(/.*/, ws=>{errors.push('unapproved socket');ws.close()})
  await p.exposeFunction('native',async m=>{
   switch(m.op){
    case 'interaction':return true
    case 'sound':if(m.file)sounds.push(m.file);return true
    case 'g7Select':
      if(global && relay && m.serial===relay && cloud)paired='G7'
      return paired
    case 'g7Pair':manual++;assert.equal(m.source,'file');paired='192.168.1.200';return paired
    case 'g7Forget':paired='';return true
    case 'g7':{
      assert(paired)
      if(!reachable) throw Error('G7 offline')
      const r=m.request
      if(r.op==='files')return {files:[],totalBytes:0}
      if(r.op==='history')return {rows:[]}
      assert(['state','control'].includes(r.op))
      if(r.op==='control'){
        assert.equal(r.revision,g7.revision)
        assert.deepEqual(r.action,{kind:'fan',value:true})
        g7.state.hold.alwaysOnFan=true
        g7.revision='lab-2'
        actions.push(r.action)
      }
      g7.at=g7.state.seen=Date.now()
      return {...structuredClone(g7),route:global?'relay':'lan'}
    }
    case 'bootstrap': return {chamberHost:paired,user:cloud,supported:true,enabled,serial:relay,origin:relay?'https://unit.workers.dev':''}
    case 'user': cloud=m.user;if(!cloud)relay='';return true
    case 'http':{
     const {host,path,method,body,headers}=m
     assert.equal(host,global?'api.bambulab.com':'api.bambulab.cn')
     logs.push(path)
     if (method==='GET')assert.equal(headers.authorization,'Bearer synthetic-test-token')
     const obj=path.endsWith('/login')?{accessToken:'synthetic-test-token'}:
      path.endsWith('/preference')?{uid:'123456',nickname:'LCARS LAB'}:
      path.endsWith('/bind')?{devices:[{dev_id:serial,name:'P1S TEST',dev_access_code:'notSaved'}]}:
      path.endsWith('/tasks')?{hits:[]}:{}
     if(method==='POST')assert(Object.keys(JSON.parse(body)).length>0)
     return {status:200,text:JSON.stringify(obj)}
    }
    case 'open':{
     assert.equal(m.host,(global?'us':'cn')+'.mqtt.bambulab.com')
     const id=m.id
     const send=pkt=>{const bytes=mqtt.generate(pkt).toString('base64')
        setTimeout(()=>p.evaluate(([id,data])=>window.lcarsIOS.socketEvent(id,'message',data),[id,bytes]).catch(()=>{}),5)}
     const pub=obj=>send({cmd:'publish',topic:'device/'+serial+'/report',payload:JSON.stringify(obj),qos:0})
     feed=patch=>{Object.assign(live,patch);pub({print:live})}
     const parser=mqtt.parser({protocolVersion:4})
     parser.on('error',e=>errors.push(e.message))
     parser.on('packet',pkt=>{
        switch(pkt.cmd){
        case 'connect':assert.equal(pkt.username,'u_123456');assert.equal(pkt.password.toString(),'synthetic-test-token');send({cmd:'connack',sessionPresent:false,returnCode:0});break
        case 'subscribe':subscriptions++;send({cmd:'suback',messageId:pkt.messageId,granted:pkt.subscriptions.map(()=>0)});feed({});break
        case 'pingreq':send({cmd:'pingresp'});break
        case 'publish':{
         if(pkt.qos===1)send({cmd:'puback',messageId:pkt.messageId})
         const msg=JSON.parse(pkt.payload.toString())
         if(msg.info)pub({info:{...msg.info,result:'success',module:fixture.module}})
         if(msg.pushing)feed({})
         if(msg.print){controls.push(msg.print.command);pub({print:{...msg.print,result:'success'}})}
         if(msg.system){
           assert.equal(pkt.topic,'device/'+serial+'/request')
           controls.push([msg.system.command, msg.system.led_node, msg.system.led_mode])
           pub({system:{...msg.system,result:'success'}})
         }
        }}
     })
     brokers.set(id,parser)
     setTimeout(()=>p.evaluate(id=>window.lcarsIOS.socketEvent(id,'open',''),id).catch(()=>{}),12)
     return true
    }
    case 'write':brokers.get(m.id)?.parse(Buffer.from(m.bytes,'base64'));return true
    case 'close':brokers.delete(m.id);return true
    case 'availability':return {supported:true,enabled,tracking,canTrack:true,trackingState:tracking?'tracking':'idle'}
    case 'activity':enabled=m.enabled;return enabled
    case 'followJob':
      if (m.enabled) {
        assert.equal(m.report.job,serial+'|77|101')
        assert.equal(m.report.phase,'RUNNING')
        assert.equal(paired,'G7')
      }
      tracking=m.enabled
      return true
    case 'status':states.push(m);return true
    case 'relay':assert.equal(m.serial,serial);if(m.token.startsWith('b'))return {status:401};relay=serial;return {status:200,online:true}
    case 'frame': assert.equal(m.serial,relay);frames++;return {status:200,id:'fake-'+frames,age:4,data:image}
    case 'ready':case 'end':return true
    default:throw Error('unexpected bridge operation '+m.op)
   }
  })
  await p.addInitScript(()=>{if(location.protocol!=='http:')return;window.webkit={messageHandlers:{lcars:{postMessage:m=>window.native(m)}}}; localStorage.setItem('app_locale','zh')})
  const shot=async name=>p.screenshot({path:out+'/'+region+'-'+name+'.png'})
  try {
    await p.goto('http://localhost/index.html')
    await p.waitForFunction(()=>window.lcarsIOS?.navigate&&document.querySelector('.home'))
    await p.evaluate(side=>{
      window.lcarsIOS.cutout={side,margin:59}
      window.dispatchEvent(new Event('resize'))
    },global?'right':'left')
    await p.waitForTimeout(2600)
    const bounds=await p.evaluate(()=>{const r=document.querySelector('.lcars').getBoundingClientRect();return [r.left,r.top,r.right-innerWidth,r.bottom-innerHeight]})
    assert(bounds.every(x=>Math.abs(x)<=1), 'unexpected stage margins '+bounds)
    await p.evaluate(()=>{location.hash='#/setting/device/add'})
    const login=p.locator('.cloud-login-form')
    await login.waitFor()
    if(global)await login.locator('.region-tabs .van-tab').nth(1).click()
    await login.locator('input').nth(0).fill(global?'lcars@example.invalid':'13800000000')
    await login.locator('.verification-code-btn').click()
    await login.locator('input').nth(1).fill('012345')
    await login.locator('.save-btn').click()
    await p.locator('.cloud-device-add-btn').waitFor()
    await sleep(650)
    await p.locator('.cloud-device-add-btn').click()
    await p.waitForFunction(()=>window.client.mqttClient?.connected&&document.querySelector('.home'))
    await sleep(2000)
    await shot('home')
    assert.equal(subscriptions,1)
    const raw=await p.evaluate(()=>JSON.stringify(localStorage))
    assert(!raw.includes('synthetic-test-token')&&!raw.includes('notSaved'))
    await p.evaluate(()=>window.lcarsIOS.navigate('connection'))
    await p.locator('.ios-pane input').first().waitFor()
    await sleep(500)
    await p.locator('.ios-pane .toggle').click()
    feed({mc_percent:75})
    await sleep(500)
    await p.locator('.ios-pane input').first().fill('https://unit.workers.dev')
    const key=p.locator('.ios-pane input[type=password]')
    await key.fill('b'.repeat(64));await p.locator('.commands button').last().click()
    await p.waitForFunction(()=>document.querySelector('.state').innerText.includes('无效'))
    assert(!relay)
    const importer=p.locator('.ios-pane input[type=file]')
    const config=(name,tokenName)=>({name,mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify({origin:'https://unit.workers.dev',[tokenName]:'a'.repeat(64)}))})
    await importer.setInputFiles(config('g7.json','PUBLISH_'+'TOKEN'))
    await p.waitForFunction(()=>document.querySelector('.state').textContent.includes('iphone.json'))
    await importer.setInputFiles(config('iphone.json','VIEW_TOKEN'))
    await p.waitForFunction(()=>document.querySelector('.state').innerText.includes('核对'))
    assert(!relay)
    assert.equal(await key.inputValue(),'a'.repeat(64))
    await p.locator('.commands button').last().click()
    await p.waitForFunction(()=>document.querySelector('.state').innerText.includes('在线'))
    assert.equal(await key.inputValue(),'')
    assert(!await p.evaluate(()=>JSON.stringify(localStorage).includes('a'.repeat(64))))
    assert(!tracking)
    if(global){
      await p.locator('.ios-pane .track:enabled').waitFor()
      await p.locator('.ios-pane .track').click()
      await p.waitForFunction(()=>document.querySelector('.ios-pane .track').innerText.includes('结束'))
      assert(tracking)
      await shot('tracking')
      await p.locator('.ios-pane .track').click()
      await p.waitForFunction(()=>document.querySelector('.ios-pane .track').innerText.includes('跟踪'))
      assert(!tracking)
    }
    await shot('relay')
    await p.evaluate(()=>window.lcarsIOS.navigate('camera'))
    await p.waitForFunction(()=>document.querySelector('.vs img')?.naturalWidth===640)
    await sleep(1750)
    await shot('camera')
    assert(frames>=2)
    feed({gcode_state:'PAUSE',mc_percent:76});await sleep(350)
    await p.evaluate(()=>window.lcarsIOS.navigate('chamber'))
    if(global){
      await p.locator('.ch .fan:enabled').waitFor()
      assert.equal(manual,0)
      assert.equal(paired,'G7')
      await sleep(900)
      await p.locator('.ch .peer-link').click()
    }else{
      await p.locator('.ch .unset .go-cfg').waitFor()
      await sleep(1200)
      await p.locator('.ch .unset .go-cfg').click()
      await p.locator('.g7 .more').waitFor()
      await sleep(950)
      await p.locator('.g7 .more').click()
      await p.locator('.g7 .pair-file').waitFor()
      await sleep(600)
      await shot('pairing')
      await p.locator('.g7 .pair-file').click()
      assert.equal(manual,1)
    }
    await p.waitForFunction(()=>document.querySelector('.g7 .line b')?.innerText.includes('已同步'))
    await sleep(950)
    await shot('paired')
    await p.locator('.g7 .control').click()
    await p.locator('.ch .fan:enabled').waitFor()
    await sleep(1150)
    await shot('chamber')
    const token=await p.evaluate(()=>window.keepDocument=Math.random())
    await p.evaluate(()=>window.__P1ScreenOnAppLifecycle('background'))
    await sleep(260)
    await p.evaluate(()=>window.__P1ScreenOnAppLifecycle('foreground'))
    await sleep(620)
    assert.equal(token,await p.evaluate(()=>window.keepDocument))
    assert((await p.evaluate(()=>location.hash)).includes('m=chamber'))
    await p.locator('.ch .fan:enabled').waitFor()
    assert.equal(await p.locator('.ch .fan').getAttribute('aria-pressed'),'false')
    await p.locator('.ch .fan').click()
    await p.locator('.ch .fan[aria-pressed=true]:enabled').waitFor()
    assert.equal(actions.length,1)
    g7.state.hold.target=37
    g7.revision='lab-3'
    await p.waitForFunction(()=>document.querySelector('.ch .sl-v')?.innerText.includes('37.0'))
    if(global){
      // A fresh document with no sessionStorage simulates WebContent reclamation.
      // The app must rebuild a known page, reauthenticate and never replay a command.
      const coldBoot=async()=>{
        await p.evaluate(()=>sessionStorage.clear())
        await p.goto('about:blank')
        await p.goto('http://localhost/index.html')
        await p.waitForFunction(()=>window.lcarsIOS?.navigate && window.client?.mqttClient?.connected)
        assert.equal(manual,0)
        assert.equal(actions.length,1)
      }
      await coldBoot()
      await p.locator('.ch .fan[aria-pressed=true]:enabled').waitFor()
      await p.waitForFunction(()=>document.querySelector('.ch .sl-v')?.innerText.includes('37.0'))
      await p.evaluate(()=>window.lcarsIOS.navigate('connection'))
      await p.locator('.ios-pane').waitFor()
      await sleep(900)
      await p.locator('.ops .sub-b').nth(2).click()
      await p.locator('.g7 .line b').first().waitFor()
      await p.waitForFunction(()=>localStorage.getItem('lcars_ios_page_v1')==='/setting?v=chamber')
      await coldBoot()
      await p.waitForFunction(()=>document.querySelector('.g7 .line b')?.innerText.includes('已同步'))
      await p.locator('.g7 .control').click()
      await p.locator('.ch .fan:enabled').waitFor()
      assert.equal(actions.length,1)
    }
    // No control when the G7 selects a different printer or the local connection fails.
    g7.serial='OTHER'
    await p.locator('.ch .fan:disabled').waitFor()
    g7.serial=serial
    await p.locator('.ch .fan:enabled').waitFor()
    reachable=false
    await p.locator('.ch .fan:disabled').waitFor()
    await shot('offline')
    reachable=true
    await p.locator('.ch .fan:enabled').waitFor()
    assert.equal(actions.length,1)
    assert.equal(relay,serial)
    assert(sounds.length>0,'iPhone sounds')
    const count=frames
    await sleep(1600);assert.equal(count,frames)
    assert(states.some(x=>x.percent===75&&x.layers===480&&x.phase==='RUNNING'))
    assert(states.some(x=>x.percent===76&&x.phase==='PAUSE'))
    assert(!states.some(x=>Object.values(x).includes('TEST MODEL')))
    assert(!controls.length)
    // Deliberate request to the fake MQTT parser. The test has no outbound network access.
    await p.evaluate(()=>Promise.race([
      window.client.setLight('chamber_light',true),
      new Promise((_,reject)=>setTimeout(()=>reject(Error('no light ACK')),2500))
    ]))
    assert.deepEqual(controls,[['ledctrl','chamber_light','on']])
    await p.evaluate(()=>window.lcarsIOS.navigate('connection'))
    await sleep(850)
    await p.locator('.iphone-head button').first().click()
    await p.locator('.delete-btn').click()
    await p.locator('.cloud-login-form').waitFor()
    assert.equal(cloud,'');assert.equal(relay,'')
    assert.deepEqual(errors,[])
    console.log('PASS',region,'cloud requests',logs.length,'subscriptions',subscriptions,'activity events',states.length,'frames',frames,'mock light acknowledgements',controls.length)
  }catch(e){
    await shot('failure')
    console.log(region, await p.evaluate(()=>[location.hash,document.body.innerText.slice(-260)]),logs,errors,states.slice(-2))
    throw e
  }finally{await p.close()}
 }
}finally{await browser.close()}
