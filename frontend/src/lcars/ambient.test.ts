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

describe('control contact', () => {
  it('restarts a rapid press, clears on unmount and ignores disabled controls', async () => {
    const { hit, clearHit } = await import('./ambient')
    const attrs = new Map<string, string>()
    const el = {
      matches: () => attrs.has('disabled'),
      setAttribute: attrs.set.bind(attrs),
      getAttribute: attrs.get.bind(attrs),
      removeAttribute: attrs.delete.bind(attrs),
    } as unknown as Element
    hit(el)
    const first = attrs.get('data-contact')
    vi.advanceTimersByTime(100)
    hit(el)
    vi.advanceTimersByTime(100)
    expect(attrs.get('data-contact')).toBeDefined()
    expect(attrs.get('data-contact')).not.toBe(first)
    vi.advanceTimersByTime(100)
    expect(attrs.size).toBe(0)
    hit(el)
    clearHit(el)
    expect(attrs.size).toBe(0)
    attrs.set('disabled', '')
    hit(el)
    expect(attrs.has('data-contact')).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })
})
