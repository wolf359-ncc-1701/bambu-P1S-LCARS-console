import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import { randomBytes } from 'node:crypto'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { readFile } from 'node:fs/promises'

const key = () => randomBytes(32).toString('hex')
const view = key(), upload = key()
const script = await readFile(new URL('worker.mjs', import.meta.url), 'utf8')
function fixture(v=view, p=upload) {
  return new Miniflare(convertV4MiniflareOptions({ modules: true, script, compatibilityDate:'2025-09-01',
    durableObjects:{ CAMERA: { className:'Camera', useSQLite:true } }, bindings:{VIEW_TOKEN:v,PUBLISH_TOKEN:p} }))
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
  replacement.send(Uint8Array.from([1,2,3,4,5]).buffer)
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
