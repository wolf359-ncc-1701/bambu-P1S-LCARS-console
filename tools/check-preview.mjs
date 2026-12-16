// Run in the repository root after assembleDebug and package-server.mjs.
// Read the actual packaged assets so a second, mismatched web build is caught.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { unzipSync } from 'fflate'

const read = readFileSync
const json = bytes => JSON.parse(Buffer.from(bytes).toString('utf8'))
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const release = json(read('preview.json'))
const manifest = read('dist/assets/v2-version.json')
const { channel, version, release: tag, built, sha256, bundle, size } = json(manifest)
assert.equal(release.channel, 'p1s-v2')
assert.equal(channel, release.channel)
assert.equal(tag, release.version)
assert.match(tag, /^V2\.0\.\d+-preview\.\d+$/)
assert.match(version, /^v2-[A-Za-z0-9][A-Za-z0-9._-]{0,60}$/)
assert.equal(bundle, 'v2-web.zip')
const update = read('dist/assets/' + bundle)
assert.equal(sha(update), sha256)
assert.equal(update.length, size)

const web = unzipSync(update)
assert.deepEqual(json(web['v2-version.json']), { version, channel, release: tag, built })
assert.ok(web['index.html'])
assert.ok(Object.keys(web).some(name => /^assets\/CutawayView-.+\.js$/.test(name)))
for (const name of ['version.json', 'web.zip', bundle]) assert.ok(!web[name], name)
// The outer metadata contains the checksum of the zip. The inner one cannot.
web['v2-version.json'] = manifest
const expected = Object.fromEntries(Object.entries(web).map(([name, bytes]) => [name, sha(bytes)]))
function check(path, prefix, includeUpdate) {
  const contents = unzipSync(read(path), { filter: ({ name }) => name.startsWith(prefix) && !name.endsWith('/') })
  const names = Object.keys(contents).map(name => name.slice(prefix.length))
  const files = includeUpdate ? { ...expected, [bundle]: sha256 } : expected
  assert.deepEqual(names.sort(), Object.keys(files).sort(), 'Unexpected assets in ' + path)
  for (const name of names) {
    assert.equal(sha(contents[prefix + name]), files[name], path + ' / ' + name)
  }
  console.log(path, names.length, 'verified files')
}
check('dist/apk/debug/app-debug.apk', 'assets/web/', false)
check('dist/assets/lcars-v2-server.zip', 'dist/web/', true)
console.log(tag, version, channel, sha256)
