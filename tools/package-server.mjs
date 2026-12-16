// Run after the web build. Keep the web updater's manifest and archive together.
import { build } from 'esbuild'
import { zipSync } from 'fflate'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'

const read = path => readFileSync(path)
const manifest = JSON.parse(read('dist/web/v2-version.json'))
const web = read('dist/web/v2-web.zip')
if (createHash('sha256').update(web).digest('hex') !== manifest.sha256 || web.length !== manifest.size) {
  throw new Error('Web archive and v2-version.json do not match')
}
const result = await build({
  entryPoints: ['backend/src/index.ts'], platform: 'node', target: 'node22',
  bundle: true, format: 'cjs', write: false, legalComments: 'eof',
})
const files = {
  'server.cjs': result.outputFiles[0].contents,
  'LICENSE': read('LICENSE'),
  'start.cmd': Buffer.from('@echo off\r\ncd /d "%~dp0"\r\nset NODE_ENV=production\r\nnode server.cjs\r\n'),
  'README.txt': Buffer.from('Node.js 22+ required. Run node server.cjs from this folder or open start.cmd on Windows.\nDefault port 8899. Only use on a trusted local network.\n'),
}
const add = dir => {
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const path = dir + '/' + item.name
    if (item.isDirectory()) add(path)
    else if (item.isFile()) files[path] = read(path)
  }
}
add('dist/web')
mkdirSync('dist/assets', { recursive: true })
writeFileSync('dist/assets/lcars-v2-server.zip', zipSync(files, { level: 6 }))
for (const name of ['v2-version.json', 'v2-web.zip']) writeFileSync('dist/assets/' + name, files['dist/web/' + name])
