/* Touch handling for the holograms: the page sets the default pose (its camera), the hand
   adds to it.
     one finger    turn: drag across turns about the vertical axis, drag up/down tilts;
                   a flick keeps turning and slows down
     two fingers   pinch to zoom about the pinch centre, move both to pan
     wheel         zoom about the cursor (desktop)
     double tap    back to the page's pose
   After IDLE_MS without a touch the view eases back on its own, so leaders, cards and the
   page's composition come back by themselves.

   The offsets are kept apart from the page's camera, so a page can keep animating its own
   (a turntable, a view change) underneath and the hand's turn rides on top of it. */
import { reactive, type Ref } from 'vue'
import type { Cam } from '../plant3d'

const D = Math.PI / 180
const IDLE_MS = 25000
const TAP_PX = 8
const DOUBLE_MS = 340

export type OrbitView = { yaw: number, pitch: number, zoom: number, px: number, py: number }

export type OrbitOpts = {
  el: Ref<HTMLElement | null>
  size: () => { w: number, h: number }
  onChange: () => void
  maxZoom?: number
  // absolute pitch limits (the page's pitch plus the hand's tilt stay inside)
  pitchMin?: number
  pitchMax?: number
}

export const useOrbit = (o: OrbitOpts) => {
  const v: OrbitView = { yaw: 0, pitch: 0, zoom: 1, px: 0, py: 0 }
  // what the page shows: engaged while the view is off the page's pose
  const ui = reactive({ engaged: false, zoom: 1, dragging: false })
  const maxZoom = o.maxZoom ?? 6
  const pMin = (o.pitchMin ?? -12) * D, pMax = (o.pitchMax ?? 90) * D
  let base: Cam | null = null
  let velYaw = 0, velPitch = 0 // rad per ms, after a flick
  let homing = false
  const pts = new Map<number, { x: number, y: number }>()
  let pinch: { d: number, mx: number, my: number } | null = null
  let down: { x: number, y: number, t: number, moved: boolean } | null = null
  let lastTap = 0
  let lastMove = 0
  // an eased zoom toward a point (double tap)
  let zoomGoal: { z: number, x: number, y: number } | null = null

  const local = (e: PointerEvent | WheelEvent) => {
    const el = o.el.value!
    const r = el.getBoundingClientRect()
    const k = el.offsetWidth / (r.width || 1)
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k }
  }

  const sync = () => {
    ui.zoom = Math.round(v.zoom * 10) / 10
    ui.engaged = Math.abs(v.yaw) > .01 || Math.abs(v.pitch) > .01 || Math.abs(v.zoom - 1) > .02 || Math.abs(v.px) > 1 || Math.abs(v.py) > 1
  }

  const clampPan = () => {
    const { w, h } = o.size()
    const lx = w * v.zoom * .55, ly = h * v.zoom * .55
    v.px = Math.max(-lx, Math.min(lx, v.px))
    v.py = Math.max(-ly, Math.min(ly, v.py))
  }

  const clampPitch = () => {
    if (!base) return
    v.pitch = Math.max(pMin - base.pitch, Math.min(pMax - base.pitch, v.pitch))
  }

  /* zoom by f keeping the point (mx, my) where it is */
  const zoomAt = (f: number, mx: number, my: number) => {
    if (!base) return
    const z = Math.max(1, Math.min(maxZoom, v.zoom * f))
    const k = z / v.zoom
    const ox = base.ox + v.px, oy = base.oy + v.py
    v.px = mx - (mx - ox) * k - base.ox
    v.py = my - (my - oy) * k - base.oy
    v.zoom = z
    if (z <= 1.001) { v.px *= .8; v.py *= .8 }
    clampPan()
  }

  /* the idle return runs on its own timer: a still scene stops drawing, so the frame loop
     cannot be the one to notice 25 s without a touch */
  let idleTimer = 0
  const armIdle = () => {
    window.clearTimeout(idleTimer)
    idleTimer = window.setTimeout(() => { if (!pts.size && ui.engaged) home() }, IDLE_MS)
  }

  const touch = () => {
    homing = false
    sync()
    armIdle()
    o.onChange()
  }

  const pinchOf = () => {
    const [a, b] = [...pts.values()]
    return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }
  }

  const onDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const p = local(e)
    pts.set(e.pointerId, p)
    try { o.el.value?.setPointerCapture(e.pointerId) } catch { /* old WebView */ }
    velYaw = velPitch = 0
    zoomGoal = null
    ui.dragging = true
    if (pts.size === 1) down = { x: p.x, y: p.y, t: performance.now(), moved: false }
    else {
      down = null
      pinch = pinchOf()
    }
    touch()
  }

  const onMove = (e: PointerEvent) => {
    const prev = pts.get(e.pointerId)
    if (!prev) return
    const p = local(e)
    pts.set(e.pointerId, p)
    if (pts.size >= 2 && pinch) {
      const [a, b] = [...pts.values()]
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2
      v.px += mx - pinch.mx
      v.py += my - pinch.my
      zoomAt(d / pinch.d, mx, my)
      pinch = { d, mx, my }
    } else if (pts.size === 1) {
      const dx = p.x - prev.x, dy = p.y - prev.y
      if (down && Math.hypot(p.x - down.x, p.y - down.y) > TAP_PX) down.moved = true
      if (down && !down.moved) return
      // a full drag across a 250 px view is about a half turn
      // the model follows the finger: drag right, its front turns right
      const dYaw = dx * .0125, dPitch = dy * .0105
      v.yaw += dYaw
      v.pitch += dPitch
      clampPitch()
      const now = performance.now()
      const dt = Math.max(8, now - (lastMove || now - 16))
      lastMove = now
      velYaw = velYaw * .5 + dYaw / dt * .5
      velPitch = velPitch * .5 + dPitch / dt * .5
    }
    touch()
  }

  const onUp = (e: PointerEvent) => {
    if (!pts.delete(e.pointerId)) return
    const now = performance.now()
    // the system took the touch (notification shade, palm, an edge gesture): no tap, no flick
    const cancelled = e.type !== 'pointerup'
    // a third finger lifted: pinch on with the two that stay, from where they are now
    pinch = pts.size >= 2 ? pinchOf() : null
    if (pts.size === 1) {
      // the other finger stays: carry on as a one-finger turn from here, without a jump
      const [q] = [...pts.values()]
      down = { x: q.x, y: q.y, t: now, moved: true }
      velYaw = velPitch = 0
    }
    let goHome = false
    if (pts.size === 0) {
      ui.dragging = false
      if (cancelled) {
        velYaw = velPitch = 0
        lastTap = 0
      } else if (down && !down.moved && now - down.t < 300) {
        if (now - lastTap < DOUBLE_MS) {
          // a double tap on the page's view looks closer at that spot; anywhere else, back home
          if (ui.engaged) goHome = true
          else zoomGoal = { z: Math.min(2.2, maxZoom), x: down.x, y: down.y }
          lastTap = 0
        } else lastTap = now
        velYaw = velPitch = 0
      } else if (now - lastMove > 60) velYaw = velPitch = 0 // held still before lifting: no flick
      down = null
      lastMove = 0
    }
    touch()
    // after touch(), which would clear it
    if (goHome) home()
    // let go just off the page's view (below what shows as turned): settle exactly on it
    if (!pts.size && !ui.engaged && !zoomGoal && !velYaw && !velPitch) Object.assign(v, { yaw: 0, pitch: 0, zoom: 1, px: 0, py: 0 })
  }

  const onWheel = (e: WheelEvent) => {
    e.preventDefault()
    zoomGoal = null
    const p = local(e)
    zoomAt(Math.exp(-e.deltaY * .0015), p.x, p.y)
    touch()
  }

  /* back to the page's pose, eased */
  const home = () => {
    window.clearTimeout(idleTimer)
    homing = true
    zoomGoal = null
    velYaw = velPitch = 0
    o.onChange()
  }
  /* straight back, no easing (the page changed its own view) */
  const reset = () => {
    window.clearTimeout(idleTimer)
    Object.assign(v, { yaw: 0, pitch: 0, zoom: 1, px: 0, py: 0 })
    velYaw = velPitch = 0
    homing = false
    zoomGoal = null
    sync()
    o.onChange()
  }

  /* advance inertia and the return home; true while the view still moves */
  const step = (dt: number) => {
    if (pts.size) return false
    let moving = false
    if (Math.abs(velYaw) > 1e-5 || Math.abs(velPitch) > 1e-5) {
      v.yaw += velYaw * dt
      v.pitch += velPitch * dt
      clampPitch()
      const k = Math.exp(-dt / 420)
      velYaw *= k
      velPitch *= k
      moving = true
    } else velYaw = velPitch = 0
    if (zoomGoal) {
      const k = 1 - Math.exp(-dt / 110)
      const f = (v.zoom + (zoomGoal.z - v.zoom) * k) / v.zoom
      zoomAt(f, zoomGoal.x, zoomGoal.y)
      if (Math.abs(v.zoom - zoomGoal.z) < .01) { zoomGoal = null; armIdle() }
      else moving = true
    }
    if (homing) {
      velYaw = velPitch = 0
      // the shortest way round
      v.yaw = Math.atan2(Math.sin(v.yaw), Math.cos(v.yaw))
      const k = 1 - Math.exp(-dt / 120)
      v.yaw -= v.yaw * k
      v.pitch -= v.pitch * k
      v.zoom += (1 - v.zoom) * k
      v.px -= v.px * k
      v.py -= v.py * k
      if (Math.abs(v.yaw) < .002 && Math.abs(v.pitch) < .002 && Math.abs(v.zoom - 1) < .004 && Math.abs(v.px) < .3 && Math.abs(v.py) < .3) {
        Object.assign(v, { yaw: 0, pitch: 0, zoom: 1, px: 0, py: 0 })
        homing = false
      } else moving = true
    }
    sync()
    return moving
  }

  /* the page's camera with the hand's offsets on top */
  const apply = (cam: Cam): Cam => {
    base = cam
    if (!pts.size && !homing && v.yaw === 0 && v.pitch === 0 && v.zoom === 1 && v.px === 0 && v.py === 0) return cam
    const pitch = Math.max(pMin, Math.min(pMax, cam.pitch + v.pitch))
    return { yaw: cam.yaw + v.yaw, pitch, s: cam.s * v.zoom, ox: cam.ox + v.px, oy: cam.oy + v.py }
  }

  const attach = () => {
    const el = o.el.value
    if (!el) return
    el.style.pointerEvents = 'auto'
    el.style.touchAction = 'none'
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    el.addEventListener('wheel', onWheel, { passive: false })
  }
  const detach = () => {
    const el = o.el.value
    if (!el) return
    el.removeEventListener('pointerdown', onDown)
    el.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onUp)
    window.clearTimeout(idleTimer)
    pts.clear()
    pinch = null
    down = null
    ui.dragging = false
    el.removeEventListener('wheel', onWheel)
  }

  return { ui, apply, step, home, reset, attach, detach, view: () => v, touching: () => pts.size > 0 }
}
