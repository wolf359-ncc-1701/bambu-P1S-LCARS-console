/* One shared 100 ms clock for decorative lights. Only write changed states. */
import type { Directive } from 'vue'

type Entry = {
  el: HTMLElement | SVGElement
  states: string[]
  durs: number[]
  i: number
  next: number
  // 'opacity' is written as a style; anything else is an SVG attribute (fill, transform, stroke-dashoffset)
  prop: string
}

const reduced = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : undefined
const paused = () => reduced?.matches || document.hidden

const entries: Entry[] = []
let timer = 0

const rand = (a: number, b: number) => a + Math.random() * (b - a)

// Keep the registered lights across a pause, but let the WebView sleep.
// addListener also works on the older WebViews without MediaQueryList events.
const syncClock = () => {
  if (entries.length && !paused()) {
    if (!timer) timer = window.setInterval(tick, 100)
  } else if (timer) {
    window.clearInterval(timer)
    timer = 0
  }
  if (!entries.length) {
    document.removeEventListener('visibilitychange', syncClock)
    reduced?.removeListener(syncClock)
  }
}

const tick = () => {
  const now = Date.now()
  for (let k = 0; k < entries.length; k++) {
    const e = entries[k]
    if (!e.el.isConnected) {
      // removed without an unmount hook (e.g. a v-for shrank): drop it
      entries.splice(k--, 1)
      if (!entries.length) syncClock()
      continue
    }
    if (now < e.next) continue
    e.i = (e.i + 1) % e.states.length
    if (e.prop === 'opacity') e.el.style.opacity = e.states[e.i]
    else e.el.setAttribute(e.prop, e.states[e.i])
    e.next = now + e.durs[e.i]
  }
}

export const ambientAdd = (el: HTMLElement | SVGElement, states: string[], durs: number[], prop = 'opacity') => {
  if (!el) return
  ambientRemove(el)
  const e: Entry = { el, states, durs, prop, i: Math.floor(Math.random() * states.length), next: 0 }
  e.next = Date.now() + Math.random() * durs[e.i]
  entries.push(e)
  if (entries.length === 1) {
    document.addEventListener('visibilitychange', syncClock)
    reduced?.addListener(syncClock)
    syncClock()
  }
}

export const ambientRemove = (el: Element) => {
  for (let k = entries.length - 1; k >= 0; k--) {
    if (entries[k].el !== el) continue
    entries.splice(k, 1)
    if (!entries.length) syncClock()
    break
  }
}

/* A stepped light: holds at 1, .4 and .1 for a random share of its period (seconds). */
export const lightCycle = (el: HTMLElement | SVGElement, period: [number, number] = [1.2, 3]) => {
  const p = rand(period[0], period[1]) * 1000
  const a = rand(.35, .6), b = rand(.15, .3)
  ambientAdd(el, ['1', '.4', '.1', '.85'], [p * a, p * b, p * (1 - a - b) * .5, p * (1 - a - b) * .5])
}

/* v-amb="[1.2, 3]" on any element gives it a stepped light cycle; children with
   [data-amb] are cycled instead when the element is a container. */
export const vAmb: Directive<HTMLElement | SVGElement, [number, number] | undefined> = {
  mounted(el, binding) {
    const kids = el.querySelectorAll<HTMLElement>('[data-amb]')
    if (kids.length) kids.forEach(k => lightCycle(k, binding.value))
    else lightCycle(el, binding.value)
  },
  beforeUnmount(el) {
    const kids = el.querySelectorAll('[data-amb]')
    if (kids.length) kids.forEach(k => ambientRemove(k))
    else ambientRemove(el)
  },
}

/* Acknowledge a press: a short stepped dip, restarted on every call. */
const flickTimers = new WeakMap<Element, number>()
export const flick = (el: Element | null | undefined, kind: 1 | 2 = 1) => {
  if (!el || paused()) return
  const cls = `flk${kind}`
  window.clearTimeout(flickTimers.get(el))
  el.classList.remove('flk1', 'flk2')
  // restart the animation; getBoundingClientRect also works on SVG elements
  void el.getBoundingClientRect()
  el.classList.add(cls)
  flickTimers.set(el, window.setTimeout(() => el.classList.remove(cls), kind === 1 ? 140 : 200))
}

/* Staged intro is pure CSS now (.stg + data-o in lcars.css). Kept as a no-op so views can
   still mark where their intro starts. */
export const releaseChain = (_root: Element | null, _beats?: number[]) => () => {}

/* v-tick="value": the element flashes once (240 ms, stepped) whenever its value changes.
   Bind it to discrete values (layers, targets, percentages), never to live temperatures. */
/* One-shot class pulses (tick, sweep, heartbeat) with their own timers. Restarts are
   batched into one animation frame, so several readouts changing in one telemetry push
   cost no forced reflows. */
const pulseTimers = new WeakMap<Element, Map<string, number>>()
const queued = new Map<Element, [string, number]>()
let pulseRaf = 0
export const pulse = (el: Element | null | undefined, cls: string, ms: number) => {
  if (!el || paused()) return
  el.classList.remove(cls)
  queued.set(el, [cls, ms])
  if (pulseRaf) return
  pulseRaf = window.requestAnimationFrame(() => {
    pulseRaf = 0
    queued.forEach(([c, d], node) => {
      if (!node.isConnected || paused()) return
      node.classList.add(c)
      let timers = pulseTimers.get(node)
      if (!timers) pulseTimers.set(node, timers = new Map())
      window.clearTimeout(timers.get(c))
      timers.set(c, window.setTimeout(() => node.classList.remove(c), d))
    })
    queued.clear()
  })
}

export const vTick: Directive<HTMLElement | SVGElement, unknown> = {
  updated(el, binding) {
    if (binding.value === binding.oldValue) return
    pulse(el, 'vtk', 260)
  },
  beforeUnmount(el) {
    queued.delete(el)
    pulseTimers.get(el)?.forEach(id => window.clearTimeout(id))
  },
}

/* Press feedback, shown the moment a finger lands (pointerdown), not on release: an Android
   WebView often never paints :active for a quick tap. A bright block flashes over the control
   (on its ::before, so it never replaces the control's own entrance or strobe animation), holds
   long enough to be seen on a 40 ms tap, and steps off. Two identical classes alternate so rapid
   presses restart it without a forced reflow. */
export const HIT_SELECTOR = '.lb:not([disabled]), .pill, .tg-cap, [data-hit]'
// A backwards-filled stamp is in the hit tree even at opacity zero. A control can
// be inside a delayed group (thermal presets, for example) or be stamped itself.
export const unrevealed = (target: EventTarget | null) => {
  const selector = '.stg, .pane > *'
  let el = (target as Element | null)?.closest?.(selector)
  while (el) {
    if (getComputedStyle(el).opacity === '0') return true
    el = el.parentElement?.closest(selector)
  }
  return false
}

const hitTimers = new WeakMap<Element, number>()
export const clearHit = (el: Element | null) => {
  if (!el || !hitTimers.has(el)) return
  window.clearTimeout(hitTimers.get(el))
  hitTimers.delete(el)
  el.classList.remove('hit-a', 'hit-b')
}
export const hit = (el: Element | null | undefined) => {
  if (!el || el.matches('[disabled], [aria-disabled="true"]')) return
  const next = el.classList.contains('hit-a') ? 'hit-b' : 'hit-a'
  el.classList.remove('hit-a', 'hit-b')
  el.classList.add(next)
  // removed by time, not animationend (which a throttled page may never send)
  window.clearTimeout(hitTimers.get(el))
  hitTimers.set(el, window.setTimeout(() => clearHit(el), 220))
}
/* The shell calls this for every pointerdown: the control under the finger, if any, flashes. */
export const hitFrom = (target: EventTarget | null) => {
  const t = target as Element | null
  if (!t?.closest) return
  // a toggle flashes its state cap; anything else flashes itself
  const sw = t.closest('[role=switch]')
  if (sw) {
    if (sw.getAttribute('aria-disabled') !== 'true') hit(sw.querySelector('.tg-cap') ?? sw)
    return
  }
  hit(t.closest(HIT_SELECTOR))
}
