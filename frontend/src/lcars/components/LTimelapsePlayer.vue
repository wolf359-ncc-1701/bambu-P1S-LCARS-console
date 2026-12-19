<template>
  <!-- A downloaded timelapse, played here: the WebView cannot play AVI, so each frame (a
       JPEG inside the AVI) is decoded and drawn on a canvas at the file's frame rate. Picture
       and scrubber on the left; on the right the dock: back, play, frame steps, speed. -->
  <div class="tp" :style="{ width: `${w}px`, height: `${h}px` }" @click.stop>
    <div class="tp-head" :style="{ width: `${vw}px` }">
      <span class="tp-t ell">{{ title }}</span>
      <span class="tp-r num">{{ rec.w }}×{{ rec.h }} • {{ fpsText }} FPS</span>
    </div>

    <div class="tp-view" :style="{ width: `${vw}px`, height: `${VH}px` }" @click="toggle">
      <canvas ref="cv" class="tp-cv" :width="rec.w || 1280" :height="rec.h || 720" :style="picBox" />
      <div v-if="failed" class="tp-msg">{{ t('x.tl_bad_frame') }}</div>
      <svg class="tp-ov" :width="vw" :height="VH" aria-hidden="true">
        <path :d="`M.5 18 V.5 H18 M${vw - 18} .5 H${vw - .5} V18 M${vw - .5} ${VH - 18} V${VH - .5} H${vw - 18} M18 ${VH - .5} H.5 V${VH - 18}`" stroke="var(--c4)" fill="none" />
      </svg>
    </div>

    <!-- the scrubber: a 38 px tall touch strip round an 8 px rail -->
    <div
      ref="bar"
      class="tp-bar"
      :style="{ width: `${vw}px` }"
      role="slider"
      tabindex="0"
      :aria-label="t('x.tl_position')"
      :aria-valuemin="1"
      :aria-valuemax="count"
      :aria-valuenow="shown + 1"
      @pointerdown="barDown"
      @pointermove="barMove"
      @pointerup="barUp"
      @pointercancel="barUp"
      @keydown.left.prevent="step(-1)"
      @keydown.right.prevent="step(1)"
    >
      <div class="tp-rail"><div class="tp-fill" :style="{ width: `${pct}%` }" /></div>
      <div class="tp-knob" :style="{ left: `calc(${pct}% - 3px)` }" />
    </div>
    <div class="tp-foot num" :style="{ width: `${vw}px` }">
      <span class="c-o5">{{ clock(shown) }}</span><span>/ {{ clock(count - 1) }}</span>
      <span class="tp-fr">#{{ String(shown + 1).padStart(4, '0') }} / {{ count }}</span>
    </div>

    <!-- ===== the dock ===== -->
    <div class="dock" :style="{ left: `${vw + 6}px` }">
      <LBtn class="d-back" :label="t('x.cf_back')" tone="g3" shape="pr" dot sound="cancel" @press="emit('close')" />
      <LBtn class="d-play" :label="playing ? t('x.tl_pause') : t('x.tl_play')" :tone="playing ? 'c3' : 'o3'" shape="pl" sound="key" @press="toggle" />
      <LBtn class="d-st d-st1" label="−1" :aria="t('x.tl_prev')" tone="g2" shape="pl" sound="key" @press="step(-1)" />
      <LBtn class="d-st d-st2" label="+1" :aria="t('x.tl_next')" tone="g2" shape="pr" sound="key" @press="step(1)" />
      <LBtn class="d-sp" :label="`${speed}×`" :sub="t('x.tl_speed')" tone="y" shape="pp" sound="key" @press="nextSpeed" />
      <LBtn class="d-ends d-e1" :label="t('x.tl_start')" tone="g2" shape="pl" sound="key" @press="seek(0)" />
      <LBtn class="d-ends d-e2" :label="t('x.tl_end')" tone="g2" shape="pr" sound="key" @press="seek(count - 1)" />
      <div class="d-info cap">{{ sizeText }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useVoiceSurface } from '../voice/context'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { LocalReader, type LocalRec } from '../timelapse/store'
import { stage } from '../stage'
import { ui } from '../ui'
import LBtn from './LBtn.vue'

const props = defineProps<{ w: number, h: number, rec: LocalRec, title: string }>()
const emit = defineEmits<{ (e: 'close'): void }>()
const { t } = useI18n()

const DOCK = 202
const VH = 268 - 24 - 38 - 16
const vw = computed(() => props.w - DOCK)
const count = computed(() => props.rec.offsets.length)
const fps = computed(() => props.rec.fps || 24)
const fpsText = computed(() => (Number.isInteger(fps.value) ? String(fps.value) : fps.value.toFixed(2)))
const sizeText = computed(() => `${(props.rec.size / 1048576).toFixed(1)} MB • ${count.value} ${t('x.tl_frames')}`)

/* the picture keeps its aspect inside the view */
const picBox = computed(() => {
  const ar = (props.rec.w || 16) / (props.rec.h || 9)
  let pw = vw.value, ph = pw / ar
  if (ph > VH) { ph = VH; pw = ph * ar }
  return { width: `${pw}px`, height: `${ph}px`, left: `${(vw.value - pw) / 2}px`, top: `${(VH - ph) / 2}px` }
})

const cv = ref<HTMLCanvasElement | null>(null)
const bar = ref<HTMLElement | null>(null)
const reader = new LocalReader(props.rec)
const shown = ref(0) // the frame on the canvas
const playing = ref(false)
const failed = ref(false)
const SPEEDS = [.5, 1, 2, 4, 8]
const speed = ref(1)
const pct = computed(() => (count.value > 1 ? (shown.value / (count.value - 1)) * 100 : 0))

const clock = (frame: number) => {
  const s = Math.max(0, frame) / fps.value
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(1).padStart(4, '0')}`
}

/* ---- decoding: one frame in flight; a newer request replaces a waiting one, so a fast
   scrub or a high speed skips frames instead of piling up decodes ---- */
let want = 0
let busy = false
let alive = true
const draw = async () => {
  if (busy) return
  busy = true
  try {
    while (alive) {
      const i = want
      // a frame that will not decode is shown as such; a newer request still gets drawn
      try {
        const blob = await reader.frame(i)
        const bmp = await createImageBitmap(blob)
        try {
          if (!alive) break
          const ctx = cv.value?.getContext('2d')
          ctx?.drawImage(bmp, 0, 0, cv.value!.width, cv.value!.height)
          shown.value = i
          failed.value = false
        } finally {
          // the decoded picture holds GPU memory until it is closed
          bmp.close()
        }
      } catch (e) {
        console.warn('[timelapse] frame', i, e)
        failed.value = true
      }
      if (want === i) break
    }
  } finally {
    busy = false
  }
}
const show = (i: number) => {
  want = Math.max(0, Math.min(count.value - 1, Math.round(i)))
  void draw()
}

/* ---- playback: the frame follows the clock; slow decodes drop frames ---- */
let raf = 0
let t0 = 0
let f0 = 0
const tick = (now: number) => {
  raf = 0
  if (!playing.value) return
  if (!t0) t0 = now
  const target = f0 + Math.floor((Math.max(0, now - t0) / 1000) * fps.value * speed.value)
  if (target >= count.value - 1) {
    show(count.value - 1)
    playing.value = false
    return
  }
  if (target !== want) show(target)
  raf = requestAnimationFrame(tick)
}
const play = () => {
  if (count.value < 2) return
  if (want >= count.value - 1) show(0)
  playing.value = true
  t0 = 0
  f0 = want
  cancelAnimationFrame(raf)
  raf = requestAnimationFrame(tick)
}
const pause = () => {
  playing.value = false
  cancelAnimationFrame(raf)
  raf = 0
}
const toggle = () => (playing.value ? pause() : play())
const seek = (i: number) => {
  const was = playing.value
  pause()
  show(i)
  if (was && i < count.value - 1) play()
}
const step = (d: number) => {
  pause()
  show(want + d)
}
useVoiceSurface({
  name: 'player',
  options: () => [playing.value ? 'recordPause' : 'recordPlay', 'recordBack', 'recordForward', 'first', 'last', 'recordClose'],
  handle(id) {
    switch (id) {
      case 'recordPlay': if (!playing.value) play(); return true
      case 'recordPause': pause(); return true
      case 'recordForward': case 'pageDown': seek(want + Math.round(fps.value * 10)); return true
      case 'recordBack': case 'pageUp': seek(want - Math.round(fps.value * 10)); return true
      case 'next': step(1); return true
      case 'previous': step(-1); return true
      case 'first': seek(0); return true
      case 'last': seek(count.value - 1); return true
      case 'recordClose': case 'goBack': case 'dismiss': emit('close'); return true
    }
  },
})
const nextSpeed = () => {
  speed.value = SPEEDS[(SPEEDS.indexOf(speed.value) + 1) % SPEEDS.length]
  // keep the place: restart the clock from the frame now wanted
  if (playing.value) {
    t0 = 0
    f0 = want
  }
}

/* ---- the scrubber ---- */
let dragging = false
let resume = false
const frameAt = (e: PointerEvent) => {
  const r = bar.value!.getBoundingClientRect()
  const k = Math.max(0, Math.min(1, (e.clientX - r.left) / (r.width || 1)))
  return k * (count.value - 1)
}
const barDown = (e: PointerEvent) => {
  if (dragging) return // a second finger on the bar
  dragging = true
  resume = playing.value
  pause()
  try { bar.value?.setPointerCapture(e.pointerId) } catch { /* old WebView */ }
  show(frameAt(e))
}
const barMove = (e: PointerEvent) => {
  if (dragging) show(frameAt(e))
}
const barUp = () => {
  if (!dragging) return
  dragging = false
  if (resume && want < count.value - 1) play()
}

const onHidden = () => { if (document.hidden) pause() }
onMounted(() => {
  void stage // the stage scale is applied by the shell
  show(0)
  ui.hold++
  document.addEventListener('visibilitychange', onHidden)
})
onBeforeUnmount(() => {
  alive = false
  ui.hold = Math.max(0, ui.hold - 1)
  pause()
  document.removeEventListener('visibilitychange', onHidden)
})
</script>

<style scoped>
.tp { position: absolute; left: 0; top: 0; z-index: 5; background: #000; }
.tp-head { position: absolute; left: 0; top: 0; height: 24px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--g1); }
.tp-t { font-size: 14px; line-height: 16px; color: var(--c4); letter-spacing: .04em; text-transform: none; max-width: 60%; }
.tp-r { font-size: 12px; color: var(--g5); }
.tp-view { position: absolute; left: 0; top: 24px; overflow: hidden; background: #000; cursor: pointer; }
.tp-cv { position: absolute; }
.tp-ov { position: absolute; left: 0; top: 0; pointer-events: none; }
.tp-msg { position: absolute; left: 0; right: 0; top: 45%; text-align: center; color: var(--o4); font-size: 15px; }
.tp-bar { position: absolute; left: 0; top: 214px; height: 38px; touch-action: none; cursor: pointer; outline: none; }
.tp-rail { position: absolute; left: 0; right: 0; top: 15px; height: 8px; background: var(--g2); }
.tp-fill { height: 8px; background: var(--c3); }
.tp-knob { position: absolute; top: 8px; width: 6px; height: 22px; background: var(--o4); }
.tp-foot { position: absolute; left: 0; top: 252px; height: 16px; font-size: 12px; line-height: 16px; color: var(--g5); white-space: nowrap; }
.tp-foot span { margin-right: 6px; }
.tp-fr { position: absolute; right: 0; top: 0; margin: 0 !important; }

.dock { position: absolute; top: 0; width: 196px; height: 268px; }
.d-back { position: absolute; left: 108px; top: 0; width: 88px; height: 40px; font-size: 16px; }
.d-play { position: absolute; left: 0; top: 0; width: 104px; height: 40px; font-size: 16px; }
.d-st { position: absolute; top: 48px; width: 96px; height: 44px; font-size: 18px; }
.d-st1 { left: 0; }
.d-st2 { left: 100px; }
.d-sp { position: absolute; left: 0; top: 100px; width: 196px; height: 48px; font-size: 20px; }
.d-ends { position: absolute; top: 156px; width: 96px; height: 40px; font-size: 14px; }
.d-e1 { left: 0; }
.d-e2 { left: 100px; }
.d-info { position: absolute; left: 0; top: 208px; width: 196px; text-align: center; line-height: 16px; }
</style>
