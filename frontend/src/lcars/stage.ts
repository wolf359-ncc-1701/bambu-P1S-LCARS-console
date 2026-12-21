/* The console is composed on a fixed 360 px tall stage (a Redmi Note 4X in landscape is
   exactly 640x360 CSS px) and scaled to fit, letterboxed on black. Wider screens (an LG G7
   at 19.5:9) reveal a wing column on the right, up to 780 px, instead of black bars; the
   composition itself never reflows. A portrait screen turns the stage a quarter.

   For a screen that stays on for weeks the whole stage also drifts by a pixel or two every
   half hour (image-retention guard for LCD panels), always inside its own margin.

   Display alignment (align.ts) pulls edges in for a bezel and moves the console: the stage
   is fitted into the area left inside the insets, then shifted by the offset. */
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { align, alignCss } from './align'

export const STAGE_H = 360
export const BASE_W = 640
export const MAX_W = 780
// a wing narrower than this is not worth a column: letterbox instead
const MIN_WING = 72

// area: the usable screen area inside the alignment insets, in CSS px of the viewport
export const stage = reactive({ w: BASE_W, wing: 0, cutLeft: 0, cutRight: 0, scale: 1, area: { x: 0, y: 0, w: 0, h: 0 } })

const SHIFTS: [number, number][] = [[0, 0], [1, 1], [2, 0], [1, -1], [0, -2], [-1, -1], [-2, 0], [-1, 1]]
const SHIFT_MS = 30 * 60 * 1000

export const stageWidthFor = (vw: number, vh: number) => {
  const w = Math.min(MAX_W, Math.floor(STAGE_H * vw / vh))
  return w - BASE_W >= MIN_WING ? w : BASE_W
}

// A landscape phone has room for a full-height canvas, including behind the camera.
// On the right, spend part of the additional width on an instrument rail at the cutout.
// On the left the existing 92-unit navigation stem can absorb it without losing a column.
export const phoneStage = (width: number, height: number, cut?: { side: string, margin: number }) => {
  const exact = width * STAGE_H / height
  const w = exact >= BASE_W + MIN_WING ? Math.min(812, exact) : BASE_W
  const scale = Math.min(width / w, height / STAGE_H)
  const safe = Math.min(58, Math.max(0, Math.ceil(((cut?.margin || 0) - (width - w * scale) / 2) / scale)))
  const cutRight = cut?.side === 'right' ? Math.min(safe, Math.max(0, w - BASE_W - MIN_WING)) : 0
  const cutLeft = cut?.side === 'left' ? safe : 0
  return { w, cutLeft, cutRight, wing: w - BASE_W - cutRight, scale }
}

export const useStageFit = () => {
  const style = ref<Record<string, string>>({})
  let raf = 0
  let shiftIdx = 0
  let shiftTimer = 0

  const fit = () => {
    raf = 0
    const vw = window.innerWidth
    const vh = window.innerHeight
    // a WebView mid-layout can report a zero size; wait for the next resize
    if (!vw || !vh) return
    const portrait = vh > vw * 1.15
    // no drift while aligning: the boundary must hold still
    const [dx, dy] = align.editing || window.lcarsIOS ? [0, 0] : SHIFTS[shiftIdx % SHIFTS.length]
    // the alignment, held to this screen: values saved on a larger screen (or a sharper one)
    // can never push the console off this one. The saved values themselves are kept.
    const a = alignCss()
    const l = Math.min(vw / 4, Math.max(0, a.l))
    const r = Math.min(vw / 4, Math.max(0, a.r))
    const t = Math.min(vh / 4, Math.max(0, a.t))
    const b = Math.min(vh / 4, Math.max(0, a.b))
    const ox = Math.max(-vw / 4, Math.min(vw / 4, a.x))
    const oy = Math.max(-vh / 4, Math.min(vh / 4, a.y))
    const aw = vw - l - r
    const ah = vh - t - b
    stage.area = { x: l, y: t, w: aw, h: ah }
    stage.cutLeft = stage.cutRight = 0
    if (portrait) {
      stage.w = BASE_W
      stage.wing = 0
      const s = Math.min(ah / BASE_W, aw / STAGE_H)
      stage.scale = s
      const x = l + (aw + STAGE_H * s) / 2 + ox + dx
      const y = t + (ah - BASE_W * s) / 2 + oy + dy
      style.value = { width: `${BASE_W}px`, transform: `translate(${x}px, ${y}px) rotate(90deg) scale(${s})` }
    } else {
      const phone = window.lcarsIOS && phoneStage(aw, ah, window.lcarsIOS.cutout)
      const w = phone?.w ?? stageWidthFor(aw, ah)
      stage.w = w
      stage.cutLeft = phone?.cutLeft ?? 0
      stage.cutRight = phone?.cutRight ?? 0
      stage.wing = phone?.wing ?? w - BASE_W
      const s = phone?.scale ?? Math.min(aw / w, ah / STAGE_H)
      stage.scale = s
      const x = l + (aw - w * s) / 2 + ox + dx
      const y = t + (ah - STAGE_H * s) / 2 + oy + dy
      style.value = { width: `${w}px`, transform: s === 1 && !x && !y ? 'none' : `translate(${x}px, ${y}px) scale(${s})` }
    }
  }

  const onResize = () => {
    if (!raf) raf = window.requestAnimationFrame(fit)
  }

  // alignment edits refit at once
  watch(() => [align.insets.t, align.insets.r, align.insets.b, align.insets.l, align.offset.x, align.offset.y, align.editing], onResize)

  onMounted(() => {
    fit()
    window.addEventListener('resize', onResize)
    window.addEventListener('orientationchange', onResize)
    shiftTimer = window.setInterval(() => {
      shiftIdx++
      onResize()
    }, SHIFT_MS)
  })
  onBeforeUnmount(() => {
    window.cancelAnimationFrame(raf)
    window.clearInterval(shiftTimer)
    window.removeEventListener('resize', onResize)
    window.removeEventListener('orientationchange', onResize)
  })
  return style
}
