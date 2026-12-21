import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, readFileSync, rmSync, unlinkSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {current, pending, validate, makePair, finish, put, checkAccess, deploymentURL} from './pair.mjs'

function pair() {
  const r = makePair()
  r.account = '0'.repeat(32)
  r.origin = 'https://' + r.name + '.operator.workers.dev'
  return r
}

test('pair commissioning and rotation keep role files independent',t=>{
  const dir = mkdtempSync(join(tmpdir(),'lcars-pair-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  assert.equal(current(dir),null)
  const p=pair()
  put(dir,'pending.json',p)
  assert.deepEqual(pending(dir),p)
  finish(dir,p)
  unlinkSync(join(dir,'pending.json'))
  assert.deepEqual(current(dir),p)
  assert.equal(pending(dir),null)
  for (const [file,key] of [['g7.json','PUBLISH_TOKEN'],['iphone.json','VIEW_TOKEN']]) {
    const fields = JSON.parse(readFileSync(join(dir,file),'utf8'))
    assert.deepEqual(fields,{origin:p.origin,[key]:p[key]})
  }
  const r = makePair(p)
  for (const field of ['name','account','origin']) assert.equal(r[field],p[field])
  for (const field of ['channel','VIEW_TOKEN','PUBLISH_TOKEN']) assert.notEqual(r[field],p[field])
  finish(dir,r)
  assert.deepEqual(current(dir),r)
  put(dir,'iphone.json',{origin:p.origin,VIEW_TOKEN:r.VIEW_TOKEN,PUBLISH_TOKEN:r.PUBLISH_TOKEN})
  assert.throws(()=>current(dir))
})

test('only deployment targets for this Worker and account host are accepted',()=>{
  const p=pair()
  const record = url => JSON.stringify({worker_name:p.name,type:'deploy',targets:[url]})
  assert.equal(deploymentURL(p.name,record(p.origin)+'\n'),p.origin)
  assert.equal(deploymentURL(p.name,record(p.origin.slice(8)+'/')),p.origin)
  for(const bad of [p.origin+'.invalid',p.origin+'?bad',p.origin.replace('https:','http:'),'https://wrong.test',p.origin+'@evil.invalid']) {
    assert.equal(deploymentURL(p.name,record(bad)),'')
    assert.throws(()=>validate({...p,origin:bad}))
  }
  assert.throws(()=>validate({...p,PUBLISH_TOKEN:p.VIEW_TOKEN}))
})
test('status check does not request camera frames or accept redirects',async()=>{
  const p=pair()
  const api = async(url,opts)=>{
    assert.equal(url,p.origin+'/v1/status')
    assert.equal(opts.redirect,'error')
    return opts.headers.Authorization==='Bearer '+p.VIEW_TOKEN ?
      Response.json({service:'lcars-camera-v1',publisher:false}) : new Response(null,{status:401})
  }
  assert.equal(await checkAccess(p,api),false)
  await assert.rejects(checkAccess(p,async()=>Response.json({})))
  await assert.rejects(checkAccess(p,async()=>new Response(null,{status:302})))
  await assert.rejects(checkAccess(p,async()=>new Response(null,{status:401})))
})
