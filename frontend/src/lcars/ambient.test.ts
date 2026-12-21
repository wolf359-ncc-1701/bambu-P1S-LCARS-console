import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const screen = new EventTarget() as EventTarget & { hidden: boolean }
const listeners = new Set<() => void>()
const media = {
  matches: false,
  addListener: (fn: () => void) => listeners.add(fn),
  removeListener: (fn: () => void) => listeners.delete(fn),
}

beforeEach(() => {
  vi.useFakeTimers()
  screen.hidden = false
  media.matches = false
  vi.stubGlobal('document', screen)
  vi.stubGlobal('window', { setInterval, clearInterval, setTimeout, clearTimeout, matchMedia: () => media })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('ambient clock', () => {
  it('shares one clock, suspends while hidden or reduced and releases the last listener', async () => {
    const { ambientAdd, ambientRemove } = await import('./ambient')
    const a = { style: {}, isConnected: true } as HTMLElement
    const b = { style: {}, isConnected: true } as HTMLElement
    for (const node of [a, b]) ambientAdd(node, ['1', '.4'], [100, 100])
    expect(vi.getTimerCount()).toBe(1)
    vi.advanceTimersByTime(100)
    expect(a.style.opacity).toBeTruthy()
    screen.hidden = true
    screen.dispatchEvent(new Event('visibilitychange'))
    expect(vi.getTimerCount()).toBe(0)
    media.matches = true
    screen.hidden = false
    screen.dispatchEvent(new Event('visibilitychange'))
    expect(vi.getTimerCount()).toBe(0)
    media.matches = false
    listeners.forEach(fn => fn())
    expect(vi.getTimerCount()).toBe(1)
    ambientRemove(a)
    Object.assign(b, { isConnected: false })
    vi.advanceTimersByTime(100)
    expect(vi.getTimerCount()).toBe(0)
    expect(listeners.size).toBe(0)
  })
})

const control = () => {
  const classes = new Set<string>()
  const element = {
    matches: vi.fn(() => false),
    classList: {
      contains: (name: string) => classes.has(name),
      add: (name: string) => classes.add(name),
      remove: (...names: string[]) => names.forEach(name => classes.delete(name)),
    },
    getBoundingClientRect: vi.fn(),
  }
  return { classes, element, el: element as unknown as Element }
}

describe('control contact', () => {
  it('blocks a blind press until the button and its outer group are visible', async () => {
    const { unrevealed } = await import('./ambient')
    const group = { opacity: '0', parentElement: null }
    const button = { opacity: '1', parentElement: { closest: () => group } }
    const label = { closest: () => button } as unknown as Element
    vi.stubGlobal('getComputedStyle', (node: Element) => node)
    expect(unrevealed(label)).toBe(true)
    group.opacity = '.55'
    expect(unrevealed(label)).toBe(false)
    button.opacity = '0'
    expect(unrevealed(label)).toBe(true)
    expect(unrevealed(null)).toBe(false)
  })

  it('restarts a rapid press, clears on unmount and ignores disabled controls', async () => {
    const { hit, clearHit } = await import('./ambient')
    const { classes, element, el } = control()
    classes.add('strobe')
    hit(el)
    expect([...classes]).toEqual(['strobe', 'hit-a'])
    vi.advanceTimersByTime(100)
    hit(el)
    vi.advanceTimersByTime(219)
    expect([...classes]).toEqual(['strobe', 'hit-b'])
    vi.advanceTimersByTime(1)
    expect([...classes]).toEqual(['strobe'])
    hit(el)
    clearHit(el)
    expect([...classes]).toEqual(['strobe'])
    element.matches.mockReturnValue(true)
    hit(el)
    expect([...classes]).toEqual(['strobe'])
    expect(element.getBoundingClientRect).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('restarts the whole title blink on a second route change and respects reduced motion', async () => {
    const { flick } = await import('./ambient')
    const { classes, element, el } = control()
    flick(el, 2)
    vi.advanceTimersByTime(110)
    flick(el, 2)
    vi.advanceTimersByTime(199)
    expect([...classes]).toEqual(['flk2'])
    expect(element.getBoundingClientRect).toHaveBeenCalledTimes(2)
    vi.advanceTimersByTime(1)
    expect(classes.size).toBe(0)
    media.matches = true
    flick(el, 2)
    expect(classes.size).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
  })
})
