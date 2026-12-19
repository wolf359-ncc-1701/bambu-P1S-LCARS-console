import { afterEach, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { browseRows, currentSurface, fileMatch, onScreen, registerSurface, rowIndex, waitForList, waitForReady, waitForSurface } from './context'
import type { Surface } from './context'

const dispose: Array<() => void> = []
const mount = (s: Surface) => { dispose.push(registerSurface(s)) }
afterEach(() => {
  while (dispose.length) dispose.pop()!()
  vi.useRealTimers()
})

it('only uses the active topmost view and releases it on unmount', () => {
  const main = vi.fn(() => true)
  const sheet = vi.fn(() => false)
  const active = ref(false)
  mount({ name: 'home', handle: main })
  mount({ name: 'history', active: () => active.value, handle: sheet })
  expect(currentSurface.value?.name).toBe('home')
  expect(onScreen('home')).toEqual({ accepted: true })
  active.value = true
  expect(onScreen('chartIn')).toEqual({ accepted: false })
  expect(main).toHaveBeenCalledOnce()
  expect(sheet).toHaveBeenCalledExactlyOnceWith('chartIn', undefined)
  dispose.pop()!()
  expect(currentSurface.value?.name).toBe('home')
})

it('resolves on mount, aborts a pending read and waits only for local playback data', async () => {
  vi.useFakeTimers()
  const task = new AbortController()
  const wait = waitForSurface(['timelapse'], task.signal)
  await nextTick()
  const local = ref(true)
  const surface: Surface = { name: 'timelapse', handle: vi.fn(), localLoading: () => local.value, loading: () => true }
  mount(surface)
  expect(await wait).toBe(surface)
  const ready = waitForReady(surface, 1300, task.signal, true)
  local.value = false
  expect(await ready).toBe(true)
  const remote = waitForReady(surface, 1300, task.signal)
  task.abort()
  expect(await remote).toBe(false)
  expect(await waitForSurface(['timelapse'], task.signal)).toBeUndefined()
  expect(vi.getTimerCount()).toBe(0)
})

it('selects only an existing row and never clicks a DOM control', () => {
  const select = vi.fn()
  const rows = ['a', 'b', 'c']
  const container = { scrollTop: 0, clientHeight: 40, querySelectorAll: () =>
    rows.map((_, i) => ({ offsetHeight: 20, offsetTop: i * 20 })) }
  const pick = (n: number) => browseRows('pick', n, rows, 0, select, container as unknown as HTMLElement)
  for (const v of [0, -1, 1.5, 4, 100, Infinity, NaN]) expect(pick(v)?.accepted).toBe(false)
  expect(pick(3)).toEqual({ accepted: true, detail: '3 / 3' })
  expect(select).toHaveBeenCalledExactlyOnceWith('c')
  expect(container.scrollTop).toBe(30)
  expect(rowIndex('previous', 2, 0)).toBe(-1)
  expect(rowIndex('pageDown', 16, 8, undefined, 9)).toBe(15)
  expect(rowIndex('pageUp', 16, 8, undefined, 9)).toBe(0)
  expect(rowIndex('pick', 130, 0, 100)).toBe(-1)
  expect(rowIndex('lightOn', 10, 2)).toBeUndefined()
})

it('waits for the same file list and fails on timeout or replacement without selecting', async () => {
  vi.useFakeTimers()
  const loading = ref(true)
  const handle = vi.fn()
  mount({ name: 'files', loading: () => loading.value, handle })
  const pending = waitForList('files')
  await nextTick()
  loading.value = false
  expect(await pending).toBe(true)
  loading.value = true
  const slow = waitForList('files')
  await vi.advanceTimersByTimeAsync(1300)
  expect(await slow).toBe(false)
  const switched = waitForList('files')
  await nextTick()
  mount({ name: 'timelapse', handle })
  expect(await switched).toBe(false)
  expect(await waitForList('files')).toBe(false)
  expect(handle).not.toHaveBeenCalled()
  expect(vi.getTimerCount()).toBe(0)
})

it('matches a complete data label before partial matches and never guesses among duplicates', () => {
  const files = ['风扇-支架_左.gcode.3mf', '风扇(支架)右.3mf', '支架.3mf', 'Outer_Shell.gcode.3MF'].map(name => ({ name }))
  expect(fileMatch(files, '支架')).toBe(2)
  expect(fileMatch(files, '风扇支架')).toBe(-2)
  expect(fileMatch(files, '支架左')).toBe(0)
  expect(fileMatch(files, 'outer shell')).toBe(3)
  expect(fileMatch([...files, files[3]], 'outer shell')).toBe(-2)
  for (const name of ['../../outer shell', '3mf', 'gcode', '', '  ', '33', 'shell\n']) {
    expect(fileMatch(files, name)).toBe(-1)
  }
})
