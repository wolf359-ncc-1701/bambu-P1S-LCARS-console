import { afterEach, beforeEach, expect, it, vi } from 'vitest'

beforeEach(() => {
  vi.resetModules()
  vi.stubGlobal('window', {})
  vi.stubGlobal('__BUILD_ID__', 'v2-local-test')
})
afterEach(() => { vi.unstubAllGlobals() })

async function report(body: unknown) {
  const request = vi.fn(async () => ({ ok: true, json: async () => body }))
  vi.stubGlobal('fetch', request)
  const { checkVersion, update } = await import('./update')
  await checkVersion()
  expect(request).toHaveBeenCalledWith(expect.stringMatching(/^v2-version\.json\?t=/), { cache: 'no-store' })
  return update
}

it.each([
  { version: 'v1-live' },
  { channel: 'p1s-v1', version: 'v2-next' },
  { channel: 'p1s-v2', version: 'old' },
  { channel: 'p1s-v2', version: 'v2-' },
  { channel: 'p1s-v2', version: 2 },
])('ignores an unrelated or incomplete build %j', async body => {
  expect(await report(body)).toMatchObject({ served: '', pending: false })
})

it('keeps the current preview and recognizes a newer V2 build', async () => {
  expect(await report({ channel: 'p1s-v2', version: 'v2-local-test' })).toMatchObject({ pending: false })
  expect(await report({ channel: 'p1s-v2', version: 'v2-next' })).toMatchObject({ served: 'v2-next', pending: true })
})
