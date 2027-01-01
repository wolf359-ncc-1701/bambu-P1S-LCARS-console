// Optional JVM integration test. Run with a temporary certificate for 127.0.0.1.
// node loopback.mjs <server.crt> <server.key> <java executable> <test classpath>
import {Miniflare,convertV4MiniflareOptions} from 'miniflare'
import {spawn} from 'node:child_process'
import {readFile} from 'node:fs/promises'
import {randomBytes} from 'node:crypto'
const [cert,key,java,cp,mode]=process.argv.slice(2)
const bindings={TEAM_TOKEN:randomBytes(32).toString('hex'),VIEW_TOKEN:randomBytes(32).toString('hex'),PUBLISH_TOKEN:randomBytes(32).toString('hex')}
const mf=new Miniflare(convertV4MiniflareOptions({
  host:'127.0.0.1',port:0,https:true,httpsCert:await readFile(cert,'utf8'),httpsKey:await readFile(key,'utf8'),
  modules:true,script:await readFile(new URL('worker.mjs',import.meta.url),'utf8'),
  bindings,compatibilityDate:'2025-09-01',durableObjects:{CAMERA:{className:'Camera',useSQLite:true}}
}))
try{
  const {port,protocol}=await mf.ready
  if(protocol!=='https:') throw Error('HTTPS is required')
  const child=spawn(java,['-Djava.awt.headless=true','-cp',cp,mode==='team'?'com.wolf359.lcarsteam.TeamLoopback':'com.wolf359.lcarsrelay.RelayLoopback',port,cert],{
    stdio:'inherit',windowsHide:true,timeout:30000,
    env:{...process.env,FIXTURE_TEAM:bindings.TEAM_TOKEN,FIXTURE_UPLOAD:bindings.PUBLISH_TOKEN,FIXTURE_VIEW:bindings.VIEW_TOKEN}})
  process.exitCode=await new Promise((resolve,reject)=>{
    child.on('error',reject)
    child.on('exit',code=>resolve(code??1))
  })
}finally{await mf.dispose()}
