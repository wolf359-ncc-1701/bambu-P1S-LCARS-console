import { afterEach, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { browseRows, currentSurface, hideNumbers, numberedOptions, numbers, onScreen, registerSurface,
  rowIndex, showNumbers, turnNumbers, waitForList } from './context'
import type { Surface } from './context'

const dispose: Array<() => void> = []
const mount = (s: Surface) => { dispose.push(registerSurface(s)) }
afterEach(() => {
  while (dispose.length) dispose.pop()!()
  hideNumbers()
  vi.useRealTimers()
})

it('uses a typed topmost surface, filters unsafe bindings and invalidates old selections', () => {
  mount({ name: 'home', options: () => ['files', 'lightOn', 'files', 'micOff'], handle: () => true })
  const active = ref(true)
  mount({ name: 'player', options: () => ['recordPause', 'phoneCamera', 'lightOn', 'recordPause'],
    handle: () => false, active: () => active.value })
  expect(showNumbers(false)).toBe(true)
  expect(numberedOptions.value).toEqual(['recordPause'])
  expect(onScreen('pick', 1)).toEqual({ accepted: false })
  expect(turnNumbers(1)).toBe(false)
  dispose.pop()!()
  expect(numbers.visible).toBe(false)
  expect(currentSurface.value?.name).toBe('home')
  expect(showNumbers(false)).toBe(true)
  expect(numberedOptions.value[0]).toBe('files')
  expect(numbers.options).not.toContain('lightOn')
  expect(numbers.options).not.toContain('micOff')
  expect(new Set(numbers.options).size).toBe(numbers.options.length)
  expect(turnNumbers(-1)).toBe(true)
  expect(turnNumbers(1)).toBe(true)
  expect(numbers.page).toBe(0)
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
  mount({ name: 'files', loading: () => loading.value, options: () => [], handle })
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
  mount({ name: 'timelapse', options: () => [], handle })
  expect(await switched).toBe(false)
  expect(await waitForList('files')).toBe(false)
  expect(handle).not.toHaveBeenCalled()
  expect(vi.getTimerCount()).toBe(0)
})
