import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import type { Cam } from '../plant3d'
import { useOrbit } from './orbit'

/* a stand-in canvas and window: enough of the DOM for the pointer handlers */
class FakeEl extends EventTarget {
  style: Record<string, string> = {}
  offsetWidth = 200
  getBoundingClientRect() { return { left: 0, top: 0, width: 200, height: 200 } }
  setPointerCapture() { /* none */ }
}

const ev = (type: string, x: number, y: number, id = 1) =>
  Object.assign(new Event(type), { clientX: x, clientY: y, pointerId: id, isPrimary: id === 1, pointerType: 'touch', button: 0 })

const CAM: Cam = { yaw: 0, pitch: .4, s: 1, ox: 100, oy: 100 }

let el: FakeEl
let win: EventTarget
let orbit: ReturnType<typeof useOrbit>
let now = 0

const down = (x: number, y: number, id = 1) => el.dispatchEvent(ev('pointerdown', x, y, id))
const move = (x: number, y: number, id = 1) => el.dispatchEvent(ev('pointermove', x, y, id))
const up = (x: number, y: number, id = 1) => win.dispatchEvent(ev('pointerup', x, y, id))
const cancel = (x: number, y: number, id = 1) => win.dispatchEvent(ev('pointercancel', x, y, id))
const tick = (ms: number) => { now += ms; vi.advanceTimersByTime(ms) }
/* run the frame loop for a while */
const frames = (ms: number) => {
  for (let t = 0; t < ms; t += 16) { tick(16); orbit.step(16); orbit.apply(CAM) }
}

beforeEach(() => {
  vi.useFakeTimers()
  now = 1000
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  win = new EventTarget()
  Object.assign(win, { setTimeout, clearTimeout })
  vi.stubGlobal('window', win)
  el = new FakeEl()
  orbit = useOrbit({ el: ref(el as unknown as HTMLElement), size: () => ({ w: 200, h: 200 }), onChange: () => {} })
  orbit.attach()
  orbit.apply(CAM)
})
afterEach(() => {
  orbit.detach()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const doubleTap = (x: number, y: number) => {
  down(x, y); tick(40); up(x, y); tick(80); down(x, y); tick(40); up(x, y)
}

describe('hologram touch', () => {
  it('a drag turns the view and a flick keeps it turning for a moment', () => {
    down(100, 100)
    for (let i = 1; i <= 8; i++) { tick(16); move(100 + i * 10, 100) }
    up(180, 100)
    const yaw0 = orbit.view().yaw
    expect(yaw0).toBeGreaterThan(.5)
    frames(200)
    expect(orbit.view().yaw).toBeGreaterThan(yaw0)
    expect(orbit.ui.engaged).toBe(true)
  })

  it('a double tap zooms in on the spot, a second one goes home', () => {
    doubleTap(60, 60)
    frames(800)
    expect(orbit.view().zoom).toBeCloseTo(2.2, 1)
    tick(400)
    doubleTap(60, 60)
    frames(2000)
    expect(orbit.view()).toEqual({ yaw: 0, pitch: 0, zoom: 1, px: 0, py: 0 })
    expect(orbit.ui.engaged).toBe(false)
  })

  it('goes home by itself after 25 s, even when no frame runs meanwhile', () => {
    down(100, 100)
    for (let i = 1; i <= 8; i++) { tick(16); move(100 + i * 10, 100) }
    tick(200) // held still: no flick
    up(180, 100)
    expect(orbit.ui.engaged).toBe(true)
    tick(26000) // the frame loop sleeps on a still scene
    frames(2000)
    expect(orbit.ui.engaged).toBe(false)
    expect(orbit.view().yaw).toBe(0)
  })

  it('a cancelled touch is neither a tap nor a flick', () => {
    down(100, 100); tick(40); up(100, 100); tick(80)
    down(100, 100); tick(40); cancel(100, 100)
    frames(600)
    expect(orbit.view().zoom).toBe(1)
    expect(orbit.ui.engaged).toBe(false)
  })

  it('a lift that lands off the canvas still ends the touch', () => {
    down(100, 100)
    for (let i = 1; i <= 5; i++) { tick(16); move(100 + i * 20, 100) }
    up(400, 100) // delivered to the window only
    expect(orbit.ui.dragging).toBe(false)
    expect(orbit.touching()).toBe(false)
  })

  it('lifting one of three fingers does not jump the view', () => {
    down(80, 100, 1); down(120, 100, 2); down(150, 150, 3)
    tick(16); move(70, 100, 1); move(130, 100, 2)
    const z = orbit.view().zoom, px = orbit.view().px
    up(70, 100, 1) // fingers 2 and 3 stay
    tick(16); move(130, 100, 2) // finger 2 did not move
    expect(orbit.view().zoom).toBeCloseTo(z, 5)
    expect(orbit.view().px).toBeCloseTo(px, 5)
  })

  it('pitch stays inside its limits', () => {
    down(100, 100)
    for (let i = 1; i <= 40; i++) { tick(16); move(100, 100 + i * 20) }
    const cam = orbit.apply(CAM)
    expect(cam.pitch).toBeLessThanOrEqual(Math.PI / 2 + 1e-9)
  })
})
