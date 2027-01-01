import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import { randomBytes } from 'node:crypto'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { readFile } from 'node:fs/promises'

const key = () => randomBytes(32).toString('hex')
const view = key(), upload = key(), teamKey = key()
const script = await readFile(new URL('worker.mjs', import.meta.url), 'utf8')
function fixture(v=view, p=upload, source=script, team=teamKey) {
  return new Miniflare(convertV4MiniflareOptions({ name: 'relay-test', modules: true, script:source, compatibilityDate:'2025-09-01',
    durableObjects:{ CAMERA: { className:'Camera', useSQLite:true } }, bindings:{VIEW_TOKEN:v,PUBLISH_TOKEN:p,TEAM_TOKEN:team} }))
}
function get(mf, path, token, headers={}, method='GET') {
  if (token) headers.Authorization = 'Bearer ' + token
  return mf.dispatchFetch('https://lcars.test' + path, {method, headers, redirect:'manual'})
}
const ws = { Upgrade: 'websocket' }
const jpeg = Uint8Array.from([255,216,1,2,3,255,217])
const received = s => new Promise((resolve,reject) => {
  const timer = setTimeout(()=>reject(Error('WS timeout')), 3000)
  s.addEventListener('message', e => {
    clearTimeout(timer)
    resolve(typeof e.data === 'string' ? e.data : new Uint8Array(e.data))
  }, {once:true})
})
async function until(test) {
  for(let i=0;i<40;i++) { const result = await test(); if(result) return result; await delay(50) }
  throw Error('Missing relay event')
}
test('HTTPS only, fail closed, no role mixing or hidden proxy routes',async t=>{
  const m=fixture()
  t.after(()=>m.dispose())
  for(const path of ['/tls','/api/getDeviceInfo','/api/log','/','/v1/other']) {
    assert.equal((await get(m,path,upload)).status,404)
  }
  for(const token of [null,'',upload,key()]) assert.equal((await get(m,'/v1/frame.jpg',token)).status,401)
  assert.equal((await get(m,'/v1/status',view,{},'POST')).status,403)
  assert.equal((await get(m,'/v1/publish',view,{...ws})).status,401)
  assert.equal((await get(m,'/v1/publish',upload)).status,426)
  assert.equal((await get(m,'/v1/control',view)).status,426)
  assert.equal((await get(m,'/v1/control',upload,{...ws})).status,401)
  assert.equal((await get(m,'/v1/control',view,{...ws})).status,503)
  assert.equal((await get(m,'/v1/status',view,{Origin:'https://untrusted.invalid'})).status,403)
  assert.equal((await get(m,'/v1/status?key=x',view)).status,403)
  assert.equal((await m.dispatchFetch('http://lcars.test/v1/status')).status,403)
  assert.equal((await get(m,'/v1/frame.jpg',view)).status,503)
  const res=await get(m,'/v1/status',view)
  assert.match(res.headers.get('Cache-Control'),/no-store/)
  assert.deepEqual(await res.json(),{service:'lcars-camera-v1',publisher:false})
})
test('missing or identical keys are rejected',async t=>{
  for(const pair of [['',''],[view,view],[view,'short']]) {
    const m=fixture(...pair)
    try{ assert.equal((await get(m,'/v1/status',view)).status,503) } finally { await m.dispose() }
  }
})
test('on-demand JPEG, no replay, old frames expire, disconnection and replacement',async t=>{
  const m=fixture()
  t.after(()=>m.dispose())
  const link=await get(m,'/v1/publish',upload,{...ws})
  assert.equal(link.status,101)
  const s=link.webSocket
  s.accept()
  const pong=received(s);s.send('ping');assert.equal(await pong,'pong')
  assert.equal((await (await get(m,'/v1/status',view)).json()).publisher,true)
  s.send(jpeg.slice().buffer)
  await delay(100)
  const demand=received(s)
  assert.equal((await get(m,'/v1/frame.jpg',view)).status,204)
  assert.equal(await demand,'watch')
  s.send(jpeg.slice().buffer)
  const result=await until(async()=>{const r=await get(m,'/v1/frame.jpg',view);return r.status===200&&r})
  const id=result.headers.get('X-Frame-Id')
  assert.match(id,/^[0-9a-f-]{36}$/)
  assert.equal(result.headers.get('content-type'),'image/jpeg')
  assert.match(result.headers.get('cache-control'),/no-store/)
  assert.deepEqual(new Uint8Array(await result.arrayBuffer()),jpeg)
  assert.equal((await get(m,'/v1/frame.jpg',view,{'X-Last-Frame':id})).status,204)
  await delay(5200)
  assert.equal((await get(m,'/v1/frame.jpg',view)).status,204)
  const replacement=(await get(m,'/v1/publish',upload,{...ws})).webSocket
  replacement.accept()
  const watching=received(replacement)
  assert.equal((await get(m,'/v1/frame.jpg',view)).status,204)
  assert.equal(await watching,'watch')
  // A leading 1 or 2 is reserved for control traffic, even when truncated.
  replacement.send(Uint8Array.from([9,2,3,4,5]).buffer)
  await until(async()=> (await get(m,'/v1/frame.jpg',view)).status===503)
  try{s.close()}catch{}
  try{replacement.close()}catch{}
})
test('authenticated remote chamber transactions are opaque, bounded and request-scoped',async t=>{
  const m=fixture()
  t.after(()=>m.dispose())
  const publisher=(await get(m,'/v1/publish',upload,{...ws})).webSocket
  publisher.accept()
  const viewer=(await get(m,'/v1/control',view,{...ws})).webSocket
  viewer.accept()
  const id=randomBytes(16)
  const question=randomBytes(16)
  const request=randomBytes(64)
  const response=randomBytes(96)
  const first=received(publisher)
  viewer.send(Uint8Array.from([1,...id]).buffer)
  assert.deepEqual(await first,Uint8Array.from([1,...id]))
  const challenge=received(viewer)
  publisher.send(Uint8Array.from([1,...id,...question]).buffer)
  assert.deepEqual(await challenge,Uint8Array.from([1,...id,...question]))
  const sealed=received(publisher)
  viewer.send(Uint8Array.from([2,...id,...request]).buffer)
  assert.deepEqual(await sealed,Uint8Array.from([2,...id,...request]))
  const reply=received(viewer)
  publisher.send(Uint8Array.from([2,...id,...response]).buffer)
  assert.deepEqual(await reply,Uint8Array.from([2,...id,...response]))
  const status=await (await get(m,'/v1/status',view)).json()
  assert.equal(status.publisher,true)
  try{publisher.close()}catch{}
  try{viewer.close()}catch{}
})

const capability = { 'X-LCARS-Control': 'cancel-v1' }
const packet = (code, id, size = 0) => {
  const data = new Uint8Array(17 + size)
  data[0] = code
  data.set(id, 1)
  return data
}
const closed = (socket, ms = 3000) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(Error('missing close')), ms)
  socket.addEventListener('close', event => {
    clearTimeout(timer)
    resolve(event.code)
    try { socket.close() } catch {}
  }, {once:true})
})
async function connect(m, publish = false, headers = {}) {
  const res = await get(m, publish ? '/v1/publish' : '/v1/control', publish ? upload : view, {...ws,...headers})
  assert.equal(res.status, 101)
  if (publish) assert.equal(res.headers.get('X-LCARS-Control'), headers['X-LCARS-Control'] ?? null)
  if (publish) assert.equal(res.headers.get('X-LCARS-Heartbeat'), headers['X-LCARS-Heartbeat'] ?? null)
  res.webSocket.accept()
  return res.webSocket
}
async function forward(src, dst, bytes) {
  const next = received(dst)
  src.send(bytes.buffer)
  assert.deepEqual(await next, bytes)
}
async function begin(m, publisher, id = randomBytes(16)) {
  const viewer = await connect(m)
  await forward(viewer, publisher, packet(1, id))
  return { viewer, id }
}
async function finish(publisher, {viewer, id}) {
  await forward(publisher, viewer, packet(1, id, 16))
  await forward(viewer, publisher, packet(2, id, 28))
  const done = closed(viewer)
  await forward(publisher, viewer, packet(2, id, 28))
  assert.equal(await done, 1000)
}
async function ping(socket) {
  const pong = received(socket)
  socket.send('ping')
  assert.equal(await pong, 'pong')
}
const hibernate = m => m.unsafeEvictDurableObject('relay-test', 'Camera', {
  name: 'single-camera-v1/main', webSockets: 'hibernate',
})

test('hibernating DO restores publisher, per-id stages and negotiated cancellation', async t => {
  const m = fixture()
  t.after(() => m.dispose())
  const p = await connect(m, true, capability)
  const a = await begin(m, p)
  const b = await begin(m, p)
  await forward(p, b.viewer, packet(1, b.id, 16))
  await hibernate(m)
  const abort = received(p)
  a.viewer.close()
  assert.deepEqual(await abort, packet(3, a.id))
  await forward(b.viewer, p, packet(2, b.id, 28))
  await hibernate(m)
  await forward(p, b.viewer, packet(2, b.id, 64))
  const c = await begin(m, p)
  const offline = closed(c.viewer)
  await hibernate(m)
  p.close()
  assert.equal(await offline, 1011)
  assert.equal((await get(m, '/v1/control', view, {...ws})).status, 503)
})

test('legacy publisher never gets cancellation, late control bytes cannot invalidate a JPEG', async t => {
  const m = fixture()
  t.after(() => m.dispose())
  const p = await connect(m, true)
  const seen = []
  p.addEventListener('message', e => seen.push(typeof e.data === 'string' ? e.data : new Uint8Array(e.data)[0]))
  const watch = received(p)
  await get(m, '/v1/frame.jpg', view)
  assert.equal(await watch, 'watch')
  p.send(jpeg.slice().buffer)
  const frame = await until(async () => (await get(m, '/v1/frame.jpg', view)).headers.get('X-Frame-Id'))
  const old = await begin(m, p)
  await forward(p, old.viewer, packet(1, old.id, 16))
  await forward(old.viewer, p, packet(2, old.id, 40))
  old.viewer.close()
  await delay(450)
  p.send(packet(2, old.id, 60).buffer)
  p.send(Uint8Array.of(1, 2, 3, 4, 5).buffer)
  p.send(packet(2, randomBytes(16), 4 * 1024 * 1024).buffer)
  const live = await begin(m, p)
  p.send(packet(1, old.id, 16).buffer)
  p.send(packet(2, randomBytes(16), 42).buffer)
  await finish(p, live)
  p.send(packet(2, live.id, 28).buffer)
  const replay = await connect(m)
  const rejected = closed(replay)
  replay.send(packet(1, old.id).buffer)
  assert.equal(await rejected, 1003)
  assert.equal((await get(m, '/v1/frame.jpg', view)).headers.get('X-Frame-Id'), frame)
  assert.deepEqual(seen, ['watch', 1, 2, 1, 2])
})

test('bad viewer order, id collisions and cross-id requests are isolated', async t => {
  const m = fixture()
  t.after(() => m.dispose())
  const p = await connect(m, true)
  const live = await begin(m, p)
  const seen = []
  p.addEventListener('message', e => seen.push(new Uint8Array(e.data)[0]))
  async function reject(viewer, data) {
    const bad = closed(viewer)
    viewer.send(data)
    assert.equal(await bad, 1003)
  }
  await reject(await connect(m), packet(1, live.id).buffer)
  await reject(await connect(m), packet(2, live.id, 28).buffer)
  await reject(await connect(m), 'bad')
  await reject(await connect(m), Uint8Array.of(1).buffer)
  const early = await begin(m, p)
  await reject(early.viewer, packet(2, early.id, 28).buffer)
  const twice = await begin(m, p)
  await reject(twice.viewer, packet(1, randomBytes(16)).buffer)
  for (const [id, size] of [[live.id, 28], [null, 27], [null, 8193]]) {
    const other = await begin(m, p)
    await forward(p, other.viewer, packet(1, other.id, 16))
    await reject(other.viewer, packet(2, id ?? other.id, size).buffer)
  }
  await finish(p, live)
  assert.deepEqual(seen, [1, 1, 1, 1, 1, 2])
})

test('publisher errors and malformed replies fail only their owner', async t => {
  const m = fixture()
  t.after(() => m.dispose())
  const p = await connect(m, true, capability)
  const live = await begin(m, p)
  for (const [code, size] of [[1, 15], [2, 28], [2, 27], [2, 2*1024*1024 + 1], [3, 0]]) {
    const {viewer, id} = await begin(m, p)
    if (code === 2 && size !== 28) {
      await forward(p, viewer, packet(1, id, 16))
      await forward(viewer, p, packet(2, id, 8192))
    }
    const bad = closed(viewer)
    if (code === 3) p.send(packet(code, id, size).buffer)
    else {
      const abort = received(p)
      p.send(packet(code, id, size).buffer)
      assert.deepEqual(await abort, packet(3, id))
    }
    assert.equal(await bad, code === 3 ? 1011 : 1003)
  }
  await finish(p, live)
  await finish(p, await begin(m, p))
})

test('idle and half-open controls count against the limit and expire during hibernation', async t => {
  const m = fixture()
  t.after(() => m.dispose())
  const p = await connect(m, true, capability)
  const idle = await connect(m)
  await ping(idle)
  const a = await begin(m, p)
  const b = await begin(m, p)
  const c = await begin(m, p)
  await forward(p, a.viewer, packet(1, a.id, 16))
  assert.equal((await get(m, '/v1/control', view, {...ws})).status, 429)
  const ended = Promise.all([idle, a.viewer, b.viewer, c.viewer].map(s => closed(s, 8000)))
  const aborts = []
  p.addEventListener('message', e => aborts.push(new Uint8Array(e.data)))
  await hibernate(m)
  assert.deepEqual(await ended, [1011, 1011, 1011, 1011])
  await until(() => aborts.length === 3)
  for (const {id} of [a, b, c]) assert.ok(aborts.some(bytes => Buffer.from(bytes).equals(packet(3, id))))
  await finish(p, await begin(m, p))
})

test('publisher replacement terminates old viewers and resets negotiated features', async t => {
  const m = fixture()
  t.after(() => m.dispose())
  const first = await connect(m, true, capability)
  await ping(first)
  const a = await begin(m, first)
  const offline = closed(a.viewer)
  const replaced = closed(first)
  const next = await connect(m, true)
  assert.equal(await offline, 1011)
  assert.equal(await replaced, 1000)
  await finish(next, await begin(m, next, a.id))
})

test('a stalled sealed reply expires without blocking the next sync or forwarding a late reply', async t => {
  const m = fixture()
  t.after(() => m.dispose())
  const p = await connect(m, true, capability)
  const {viewer, id} = await begin(m, p)
  await forward(p, viewer, packet(1, id, 16))
  await forward(viewer, p, packet(2, id, 28))
  const timeout = closed(viewer, 19000)
  const aborted = []
  p.addEventListener('message', e => {
    if (new Uint8Array(e.data)[0] === 3) aborted.push(new Uint8Array(e.data))
  })
  await hibernate(m)
  await finish(p, await begin(m, p))
  assert.equal(await timeout, 1011)
  await until(() => aborted.length)
  assert.deepEqual(aborted, [packet(3, id)])
  const next = await begin(m, p)
  p.send(packet(2, id, 64).buffer)
  await finish(p, next)
})

test('a disconnected phone behind a half-open proxy cannot report online indefinitely', async t => {
  const m = fixture(view, upload, script.replace('const MAX_SILENCE = 75000','const MAX_SILENCE = 1800'))
  t.after(() => m.dispose())
  const publisher = await connect(m, true, {...capability, 'X-LCARS-Heartbeat':'ping-v1'})
  const online = async () => (await (await get(m, '/v1/status', view)).json()).publisher
  assert.equal(await online(),true)
  await delay(1150)
  await ping(publisher)
  await hibernate(m)
  await delay(800)
  assert.equal(await online(),true)
  const status = await (await get(m, '/v1/status', view)).json()
  assert(Number.isFinite(status.heartbeatAgeMs) && status.heartbeatAgeMs < 1800)
  const stale = closed(publisher,5000)
  await delay(1900)
  assert.equal(await online(),false)
  assert.equal(await stale,1011)
  assert.equal((await get(m,'/v1/control',view,{...ws})).status,503)
  assert.equal((await get(m,'/v1/frame.jpg',view)).status,503)
  const legacy = await connect(m, true)
  await delay(1900)
  assert.equal(await online(),true)
  await finish(legacy, await begin(m, legacy))
})

const teamCap = { 'X-LCARS-Team': 'gate-v1' }
async function teamClient(m) {
  const res=await get(m, '/v1/team',teamKey,{...ws})
  assert.equal(res.status,101)
  res.webSocket.accept()
  return res.webSocket
}
async function teamRound(g,guest) {
  const id=randomBytes(16)
  await forward(guest,g,packet(17,id))
  await forward(g,guest,packet(17,id,16))
  await forward(guest,g,packet(18,id,60))
  await forward(g,guest,packet(18,id,80))
}

test('team admission is independent and a legacy publisher never receives team bytes', async t=>{
  const m=fixture()
  t.after(()=>m.dispose())
  for(const token of [null,view,upload,key()]) assert.equal((await get(m,'/v1/team',token,{...ws})).status,401)
  for(const path of ['/v1/publish','/v1/control','/v1/frame.jpg','/v1/status'])
    assert.equal((await get(m,path,teamKey,{...ws})).status,401)
  assert.equal((await get(m,'/v1/team',teamKey)).status,426)
  assert.equal((await get(m,'/v1/team',teamKey,{...ws,Origin:'https://other.invalid'})).status,403)
  assert.equal((await get(m,'/v1/team?x=y',teamKey,{...ws})).status,403)
  const p=await connect(m,true,capability)
  assert.equal((await get(m,'/v1/team',teamKey,{...ws})).status,503)
  await finish(p,await begin(m,p))
  for (const k of [view,upload,'']) {
    const broken = fixture(view,upload,script,k)
    try {
      assert.equal((await get(broken,'/v1/team',k,{...ws})).status,503)
      assert.equal((await get(broken,'/v1/status',view)).status,200)
    } finally { await broken.dispose() }
  }
})
test('team persistent transaction and owner traffic survive hibernation; no frame crossover', async t=>{
  const m=fixture()
  t.after(()=>m.dispose())
  const p=await connect(m,true,{...teamCap,...capability})
  const guest=await teamClient(m)
  const owner=await begin(m,p)
  await teamRound(p,guest)
  await hibernate(m)
  await teamRound(p,guest)
  await finish(p,owner)
  const id=randomBytes(16)
  await forward(guest,p,packet(17,id))
  p.send(packet(1,id,16).buffer)
  await forward(p,guest,packet(17,id,16))
  await forward(guest,p,packet(18,id,28))
  await forward(p,guest,packet(18,id,28))
  const invalid=closed(guest)
  guest.send(packet(17,id).buffer)
  assert.equal(await invalid,1003)
  assert.equal((await (await get(m,'/v1/status',view)).json()).publisher,true)
})
test('each lane rejects the other protocol, bounds payload and cancels only its own request', async t=>{
  const m=fixture()
  t.after(()=>m.dispose())
  const p=await connect(m,true,{...teamCap,...capability})
  for (const [client,code] of [[await teamClient(m),1],[await connect(m),17]]) {
    const failure=closed(client)
    client.send(packet(code,randomBytes(16)).buffer)
    assert.equal(await failure,1003)
  }
  const censored=await teamClient(m)
  const id=randomBytes(16)
  await forward(censored,p,packet(17,id))
  await forward(p,censored,packet(17,id,16))
  const reject=closed(censored)
  const abort=received(p)
  censored.send(packet(18,id,1025).buffer)
  assert.equal(await reject,1003)
  assert.deepEqual(await abort,packet(19,id))
  const clients=[]
  for (let i=0;i<20;i++) clients.push(await teamClient(m))
  assert.equal((await get(m,'/v1/team',teamKey,{...ws})).status,429)
  await finish(p,await begin(m,p))
  await teamRound(p,clients[0])
  for(const c of clients)c.close()
})
