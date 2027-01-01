// No Cloudflare account or printer credentials in either client file.
import { randomBytes } from 'node:crypto'
import { existsSync, lstatSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const hex = n => randomBytes(n).toString('hex')
const role = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const validHost = (name,url) => typeof url === 'string' && url.startsWith('https://' + name + '.') &&
  /^https:\/\/lcars-camera-[a-f0-9]{12}\.[a-z0-9][a-z0-9-]{0,62}\.workers\.dev$/.test(url)

export function deploymentURL(name, output) {
  // Read Wrangler's structured deployment record, never arbitrary links from stdout.
  for (const line of output.trim().split('\n').reverse()) {
    if (!line) continue
    const entry = JSON.parse(line)
    if (entry.type !== 'deploy' || entry.worker_name !== name || !Array.isArray(entry.targets)) continue
    for (let target of entry.targets) {
      if (typeof target !== 'string') continue
      if (!target.includes('://')) target = 'https://' + target
      target = target.replace(/\/$/, '')
      if (validHost(name,target)) return target
    }
  }
  return ''
}

function read(dir,name) {
  const path = join(dir,name)
  if (!existsSync(path)) return null
  const stat = lstatSync(path)
  if (!stat.isFile() || stat.size > 4096) throw Error('本机配置无效，请核对 ' + name)
  try { return JSON.parse(readFileSync(path,'utf8')) }
  catch { throw Error('本机配置无法解析，请核对 ' + name) }
}

export function put(dir,name,value) {
  const tmp = join(dir,'.' + name + '-' + hex(8))
  writeFileSync(tmp, JSON.stringify(value,null,2)+'\n',{mode:0o600,flag:'wx'})
  renameSync(tmp,join(dir,name))
}

export function makePair(previous) {
  return {
    name:previous?.name || 'lcars-camera-' + hex(6),
    account:previous?.account || '',
    origin:previous?.origin || '',
    channel:hex(16),
    PUBLISH_TOKEN:hex(32), VIEW_TOKEN:hex(32)
  }
}
export function validate(pair, requireURL = true) {
  if (!pair || typeof pair.name !== 'string' || !/^lcars-camera-[0-9a-f]{12}$/.test(pair.name) ||
      !/^[0-9a-f]{32}$/.test(pair.channel) || !/^[0-9a-f]{32}$/.test(pair.account) ||
      !role(pair.PUBLISH_TOKEN) || !role(pair.VIEW_TOKEN) || pair.PUBLISH_TOKEN === pair.VIEW_TOKEN ||
      ((requireURL || pair.origin) && !validHost(pair.name,pair.origin))) {
    throw Error('中继本机配置不匹配。请恢复完整的 .lcars-camera 文件夹后重试。')
  }
  return pair
}
export function current(dir) {
  const meta = read(dir,'deployment.json')
  const g = read(dir,'g7.json')
  const i = read(dir,'iphone.json')
  if (!meta && !g && !i) return null
  if (!meta || !g || !i || meta.origin !== g.origin || meta.origin !== i.origin ||
      'VIEW_TOKEN' in g || 'PUBLISH_TOKEN' in i) throw Error('请恢复完整且未改动的两份配置。')
  return validate({...meta,PUBLISH_TOKEN:g.PUBLISH_TOKEN,VIEW_TOKEN:i.VIEW_TOKEN})
}
// An optional, separate team role. Never place this token in the original
// owner exports or enroll a different Worker with it.
export function deploymentSecrets(dir,pair) {
  const {PUBLISH_TOKEN,VIEW_TOKEN} = validate(pair,false)
  const out = {PUBLISH_TOKEN,VIEW_TOKEN}
  const team = read(join(dir,'team'),'cloud.json')
  if (team === null) return out
  if (!pair.origin || team.origin !== pair.origin || !role(team.TEAM_TOKEN) ||
      [PUBLISH_TOKEN,VIEW_TOKEN].includes(team.TEAM_TOKEN) ||
      Object.keys(team).some(k=>!['origin','TEAM_TOKEN','paused'].includes(k)) ||
      ('paused' in team && typeof team.paused !== 'boolean')) throw Error('队内中继配置与当前服务不匹配。')
  // Explicitly overwrite an old role when suspended, even with --keep-vars.
  out.TEAM_TOKEN = team.paused ? 'paused' : team.TEAM_TOKEN
  return out
}
export function pending(dir) {
  const value = read(dir,'pending.json')
  return value ? validate(value,false) : null
}
export function finish(dir,pair) {
  const {name,account,origin,channel,PUBLISH_TOKEN,VIEW_TOKEN} = validate(pair)
  put(dir,'deployment.json',{name,account,origin,channel})
  put(dir,'g7.json',{origin,PUBLISH_TOKEN})
  put(dir,'iphone.json',{origin,VIEW_TOKEN})
}

export async function checkAccess(pair,send=fetch) {
  validate(pair)
  const status = async token => {
    const response = await send(pair.origin + '/v1/status', {
      headers: token ? { Authorization:'Bearer ' + token } : {},
      redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)
    })
    return response
  }
  // Do not open /frame.jpg. The commissioning test must never start the camera.
  if ((await status()).status !== 401 || (await status(pair.PUBLISH_TOKEN)).status !== 401) {
    throw Error('匿名访问或角色隔离检查未通过，请核对 Worker。')
  }
  const response = await status(pair.VIEW_TOKEN)
  if (response.status !== 200) throw Error('查看端状态码 ' + response.status)
  const json = await response.json()
  if (json.service !== 'lcars-camera-v1' || typeof json.publisher !== 'boolean') throw Error('中继协议不匹配。')
  return json.publisher
}
