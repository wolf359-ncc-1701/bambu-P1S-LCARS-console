// Configuration is kept outside the source tree. This command never reads printer credentials.
import { spawnSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createInterface } from 'node:readline/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { current, pending, makePair, validate, deploymentURL, put, finish, checkAccess } from './pair.mjs'

const root = fileURLToPath(new URL('.',import.meta.url))
const cli = join(root,'node_modules','wrangler','bin','wrangler.js')
const home = join(homedir(),'.lcars-camera')
const mode = process.argv[2] || '--deploy'
const line = async question => {
  if (!process.stdin.isTTY) throw Error('请在交互式终端运行部署程序。')
  const tty = createInterface({input:process.stdin,output:process.stdout})
  try {return (await tty.question(question)).trim()} finally {tty.close()}
}
function wrangler(args, extra={}, capture=false) {
  const env = {...process.env, WRANGLER_SEND_METRICS:'false',WRANGLER_HIDE_BANNER:'true',...extra}
  // Keep the role keys out of all process arguments, shell history and environment overlays.
  delete env.PUBLISH_TOKEN
  delete env.VIEW_TOKEN
  const p = spawnSync(process.execPath,[cli,...args],{
    cwd:root,env,stdio:capture?'pipe':'inherit',encoding:'utf8',windowsHide:true
  })
  if (capture) return p.status === 0 ? p.stdout : ''
  if (p.status !== 0) throw Error('Wrangler 执行未完成。请解决上方提示再运行同一命令。')
}

async function chooseAccount(id) {
  let raw = wrangler(['whoami','--json'],{},true)
  if (!raw) {
    console.log('请在浏览器里登录自己的 Cloudflare 账户。')
    wrangler(['login'])
    raw = wrangler(['whoami','--json'],{},true)
  }
  if (!raw) throw Error('未取得 Cloudflare 账户，请检查网络和登录状态。')
  const accounts = JSON.parse(raw).accounts.filter(a => /^[a-f0-9]{32}$/.test(a.id))
  const preferred = id || process.env.CLOUDFLARE_ACCOUNT_ID
  if (preferred) {
    if (!accounts.some(a => a.id === preferred)) throw Error('请切换回原先部署此中继的 Cloudflare 账户。')
    return preferred
  }
  if (accounts.length === 1) return accounts[0].id
  if (!accounts.length) throw Error('当前登录没有可用的 Cloudflare 账户。')
  accounts.forEach((a,i)=>console.log(i+1,a.name))
  const choice = Number(await line('选择 Cloudflare 账户序号 → '))
  if (!Number.isInteger(choice) || !accounts[choice-1]) throw Error('账户序号无效。')
  return accounts[choice-1].id
}

async function deploy(pair,dir,dry=false) {
  const scratch = mkdtempSync(join(dir,'wrangler-'))
  try {
    const {PUBLISH_TOKEN,VIEW_TOKEN} = pair
    put(scratch,'secrets.json',{PUBLISH_TOKEN,VIEW_TOKEN})
    const out = join(scratch,'result.ndjson')
    const args = ['deploy','--name',pair.name,'--config','wrangler.jsonc',
      '--var','CHANNEL:'+pair.channel,'--secrets-file',join(scratch,'secrets.json')]
    if (dry) args.push('--dry-run','--outdir',join(scratch,'compiled'))
    wrangler(args,{CLOUDFLARE_ACCOUNT_ID:pair.account,WRANGLER_OUTPUT_FILE_PATH:out})
    if (dry) return
    let url = existsSync(out) ? deploymentURL(pair.name,readFileSync(out,'utf8')) : ''
    if (!url) url = (await line('请粘贴上方该 Worker 的完整 https://…workers.dev 地址 → ')).replace(/\/$/,'')
    if (pair.origin && url !== pair.origin) throw Error('Worker 地址与原配置不一致，请检查账户与域名。')
    pair.origin = url
    validate(pair)
    finish(dir,pair)
    unlinkSync(join(dir,'pending.json'))
    console.log('\n中继地址   ' + url)
    console.log('只给 G7     ' + join(dir,'g7.json'))
    console.log('只给 iPhone ' + join(dir,'iphone.json'))
    console.log('两份文件均含独立密钥。请私下传给对应设备，保留本机备份，切勿提交或公开。')
  } finally {
    // Only remove the unique temporary directory created by this invocation.
    rmSync(scratch,{recursive:true,force:true})
  }
}

async function verify(pair, tries) {
  for (let i=0;i<tries;i++) {
    try {
      const ready = await checkAccess(pair)
      console.log('HTTPS、匿名拒绝、密钥分工已验证。' + (ready ? 'G7 已在线。' : 'G7 暂未连接，可以继续配置。'))
      return
    } catch {
      if (i+1 < tries) await delay(2200)
    }
  }
  throw Error('在线鉴权未通过。新域名生效或网络恢复后运行 npm run verify。通过前不要启动 G7。')
}

async function main() {
  const [major,minor] = process.versions.node.split('.').map(Number)
  if (major < 22 || (major === 22 && minor < 19) || major === 23) throw Error('请安装 Node.js 24 LTS。')
  if (!['--verify','--deploy','--rotate','--check'].includes(mode) || process.argv.length>3) throw Error('未知参数。')
  if (mode === '--check') {
    // No cloud login, no real configuration, no deployment.
    const temp = mkdtempSync(join(tmpdir(),'lcars-check-'))
    try {
      const pair = makePair()
      pair.account = '0'.repeat(32)
      await deploy(pair,temp,true)
      console.log('本地打包通过。未连接打印机，未创建公网服务。')
    } finally { rmSync(temp,{recursive:true,force:true}) }
    return
  }
  mkdirSync(home,{recursive:true,mode:0o700})
  if (!lstatSync(home).isDirectory()) throw Error('本机配置目录不可用。')
  const retry = pending(home)
  const old = retry || current(home)
  if (mode === '--verify') {
    if (retry || !old) throw Error('请先运行 npm run deploy 完成部署。')
    return verify(old,1)
  }
  if (mode === '--rotate' && retry) throw Error('请先运行 npm run deploy 完成上次部署，再单独执行 npm run rotate。')
  if (mode === '--rotate' && !old) throw Error('请先完成首次部署。')
  if (mode === '--rotate' && await line('将同时撤销两端原有密钥。继续请输入 ROTATE → ') !== 'ROTATE') {
    console.log('已取消，未改动任何密钥。')
    return
  }
  const account = await chooseAccount(old?.account)
  const pair = retry || (mode === '--rotate' || !old ? makePair(old) : old)
  pair.account = account
  validate(pair,false)
  console.log('本次仅部署 ' + pair.name + '。' + (retry ? '继续未完成的部署。' : ''))
  put(home,'pending.json',pair)
  await deploy(pair,home)
  await verify(pair,4)
}
main().catch(e=>{
  // Do not print objects, request headers, environment or a tool's JSON output.
  console.error(e instanceof SyntaxError ? '配置格式错误，请检查本机文件和 Wrangler 登录。' : e.message)
  process.exitCode = 1
})
