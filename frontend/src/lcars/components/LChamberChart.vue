<template>
  <!-- Time-series LCARS oscilloscope for bay temperature, active setpoint, PTC core estimate,
       and relay/guard duty pulses. Touch-scrubbing reads any historical sample without leaving the screen. -->
  <div class="cc">
    <div class="cc-bar">
      <button
        v-for="(w, i) in HIST_WINDOWS"
        :key="w.k"
        type="button"
        class="cc-w body-t"
        :class="[{ on: winKey === w.k }, i === 0 ? 'w-l' : i === HIST_WINDOWS.length - 1 ? 'w-r' : '']"
        :style="{ left: `${i * 34}px` }"
        @click="winKey = w.k; scrubIdx = -1"
      >{{ t(`x.ch_win_${w.k}`) }}</button>

      <button
        type="button"
        class="cc-ptc body-t"
        :class="{ on: showPtc }"
        :aria-pressed="showPtc"
        @click="showPtc = !showPtc"
      >PTC</button>

      <button
        type="button"
        class="cc-hist body-t"
        @click="openChamberHistory()"
      >{{ t('x.ch_hist_btn') }}</button>

      <div class="cc-ro body-t ell">
        <template v-if="scrubPt">
          <span class="c-c4"><span class="num">{{ formatClockHM(scrubPt.t) }}</span> • <span class="num">{{ scrubPt.temp.toFixed(1) }}°</span></span>
        </template>
        <template v-else-if="chart.stats">
          {{ t('x.ch_span') }} <span class="num c-o5">{{ chart.stats.span.toFixed(1) }}°</span>
        </template>
        <template v-else>
          <span class="c-g5">--</span>
        </template>
      </div>
    </div>

    <svg
      ref="svgEl"
      class="cc-svg"
      width="300"
      height="102"
      viewBox="0 0 300 102"
      @pointerdown="onPtrDown"
      @pointermove="onPtrMove"
      @pointerup="clearScrub"
      @pointercancel="clearScrub"
      @pointerleave="clearScrub"
    >
      <!-- plot frame hairlines -->
      <line :x1="X0" :y1="Y0" :x2="X0" :y2="Y_BASE" stroke="var(--g2)" stroke-width="1" />
      <line :x1="X1" :y1="Y0" :x2="X1" :y2="Y_BASE" stroke="var(--g2)" stroke-width="1" />
      <line :x1="X0" :y1="Y_SEP" :x2="X1" :y2="Y_SEP" stroke="var(--g2)" stroke-width="1" />
      <line :x1="X0" :y1="Y_BASE" :x2="X1" :y2="Y_BASE" stroke="var(--g3)" stroke-width="1" />

      <!-- horizontal temperature grid -->
      <g v-for="tk in yTickPos" :key="tk.v">
        <line :x1="X0" :y1="tk.y" :x2="X1" :y2="tk.y" stroke="var(--g1)" stroke-width="1" stroke-dasharray="2 4" />
        <text :x="298" :y="tk.y + 3" text-anchor="end" class="ax-y">{{ tk.v }}°</text>
      </g>

      <!-- Auto hysteresis deadband when active -->
      <rect
        v-if="autoBand"
        :x="X0"
        :y="autoBand.y"
        :width="X1 - X0"
        :height="autoBand.h"
        fill="#1C3C55"
        opacity="0.38"
      />

      <!-- subtle 55°C WiFi thermal limit reference during Hold -->
      <line
        v-if="ch.hold.on && wifiY !== null"
        :x1="X0"
        :y1="wifiY"
        :x2="X1"
        :y2="wifiY"
        stroke="#FF5A3C"
        stroke-width="1"
        stroke-dasharray="2 3"
        opacity="0.55"
      />

      <!-- 70°C PTC klixon limit line when PTC overlay is active -->
      <g v-if="showPtc && cutoffY !== null">
        <line :x1="X0" :y1="cutoffY" :x2="X1" :y2="cutoffY" stroke="#FF4A2E" stroke-width="1" stroke-dasharray="2 3" opacity="0.85" />
        <text :x="X0 + 3" :y="Math.max(Y0 + 7, cutoffY - 2)" class="ax-cut">70°</text>
      </g>

      <!-- target reference line -->
      <path
        v-if="targetPts"
        :d="targetPts"
        fill="none"
        stroke="var(--c4)"
        stroke-width="1"
        stroke-dasharray="4 3"
        opacity="0.78"
      />

      <!-- optional estimated PTC core curve -->
      <path
        v-if="showPtc && ptcPts"
        :d="ptcPts"
        fill="none"
        stroke="var(--y4)"
        stroke-width="1.2"
        stroke-linejoin="round"
        opacity="0.92"
      />

      <!-- primary bay chamber temperature trace -->
      <path
        v-if="tempPts"
        :d="tempPts"
        fill="none"
        stroke="var(--o5)"
        stroke-width="1.8"
        stroke-linejoin="round"
        stroke-linecap="round"
      />
      <circle
        v-if="lastPt && !scrubPt"
        :cx="lastPt.x"
        :cy="lastPt.y"
        r="2.4"
        fill="var(--o6)"
      />

      <!-- discrete relay / PTC guard pulse strip -->
      <rect
        v-for="(seg, idx) in pulseRects"
        :key="idx"
        :x="seg.x"
        :y="Y_SEP + 1"
        :width="seg.w"
        height="6"
        :fill="seg.fill"
      />

      <!-- time axis labels -->
      <text
        v-for="(xt, idx) in chart.xTicks"
        :key="xt.t"
        :x="xOf(xt.t)"
        y="99"
        :text-anchor="idx === 0 ? 'start' : idx === chart.xTicks.length - 1 ? 'end' : 'middle'"
        class="ax-x"
      >{{ xt.label }}</text>

      <!-- scrub reticle -->
      <g v-if="scrubPt && scrubPos">
        <line :x1="scrubPos.x" :y1="Y0" :x2="scrubPos.x" :y2="Y_BASE" stroke="var(--c4)" stroke-width="1" />
        <circle :cx="scrubPos.x" :cy="scrubPos.y" r="3" fill="#000" stroke="var(--c4)" stroke-width="1.4" />
      </g>

      <!-- sampling placeholder when fewer than 2 samples exist -->
      <text v-if="chart.rawCount < 2" :x="(X0 + X1) / 2" y="45" text-anchor="middle" class="empty-t">{{ t('x.ch_sampling') }}</text>
    </svg>

    <div class="cc-ft body-t">
      <span class="ft-l ell">
        <template v-if="chart.stats">
          {{ t('x.ch_min') }} <span class="num c-g6">{{ chart.stats.min.toFixed(1) }}°</span> • {{ t('x.ch_max') }} <span class="num c-g6">{{ chart.stats.max.toFixed(1) }}°</span>
        </template>
        <template v-else>{{ t('x.ch_sampling') }}</template>
      </span>
      <span class="ft-r ell">
        <template v-if="ch.printer.linked && Number.isFinite(ch.printer.bedTemp)">
          {{ t('x.ch_bed_z', { b: Math.round(ch.printer.bedTemp), z: `${Math.round(ch.printer.bedZ)}mm` }) }}
        </template>
        <template v-else-if="chart.stats">
          {{ t('x.ch_avg_duty') }} <span class="num c-o5">{{ chart.stats.dutyAvg }}%</span>
        </template>
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { chamber as ch, chamberHistory } from '../chamber'
import { GAP_MS, HIST_WINDOWS, buildChamberChart, formatClockHM, type HistWindowKey } from '../chamberHistory'
import { WIFI_CEIL_TEMP } from '../chamberPid'
import { openChamberHistory } from '../ui'

const X0 = 2
const X1 = 270
const Y0 = 6
const Y1 = 74
const Y_SEP = 77
const Y_BASE = 85

const { t } = useI18n()
const winKey = ref<HistWindowKey>('15m')
const showPtc = ref(false)
const scrubIdx = ref(-1)
const svgEl = ref<SVGSVGElement | null>(null)
const now = ref(Date.now())

let tick = 0
onMounted(() => {
  tick = window.setInterval(() => {
    if (!document.hidden) now.value = Date.now()
  }, 4000)
})
onBeforeUnmount(() => window.clearInterval(tick))

const winMs = computed(() => HIST_WINDOWS.find(w => w.k === winKey.value)?.ms ?? 900_000)
const effectiveNow = computed(() => {
  const list = chamberHistory.value
  const last = list.length ? list[list.length - 1].t : 0
  return Math.max(now.value, last)
})
const chart = computed(() =>
  buildChamberChart(chamberHistory.value, {
    windowMs: winMs.value,
    now: effectiveNow.value,
    showPtc: showPtc.value,
    maxPts: 110,
  }),
)

const xOf = (t: number) => {
  const span = Math.max(1, chart.value.tEnd - chart.value.tStart)
  const k = Math.max(0, Math.min(1, (t - chart.value.tStart) / span))
  return Number((X0 + k * (X1 - X0)).toFixed(1))
}
const yOf = (v: number) => {
  const span = Math.max(0.5, chart.value.yMax - chart.value.yMin)
  const k = Math.max(0, Math.min(1, (v - chart.value.yMin) / span))
  return Number((Y1 - k * (Y1 - Y0)).toFixed(1))
}

const yTickPos = computed(() => chart.value.yTicks.map(v => ({ v, y: yOf(v) })))

const wifiY = computed(() => {
  if (WIFI_CEIL_TEMP < chart.value.yMin - 1 || WIFI_CEIL_TEMP > chart.value.yMax + 1) return null
  return yOf(WIFI_CEIL_TEMP)
})

const cutoffY = computed(() => {
  if (70 < chart.value.yMin - 2 || 70 > chart.value.yMax + 2) return null
  return yOf(70)
})

const autoBand = computed(() => {
  if (ch.hold.on || !ch.auto || !Number.isFinite(ch.startT) || !Number.isFinite(ch.stopT) || ch.stopT <= ch.startT) return null
  const top = yOf(ch.stopT)
  const bot = yOf(ch.startT)
  if (bot - top < 1) return null
  return { y: top, h: Number((bot - top).toFixed(1)) }
})

const trace = (key: 'temp' | 'target' | 'ptc') => {
  let prev = -Infinity
  const path: string[] = []
  for (const s of chart.value.pts) {
    if (!Number.isFinite(s[key])) { prev = -Infinity; continue }
    const cmd = s.t - prev > GAP_MS ? 'M' : 'L'
    path.push(cmd + xOf(s.t) + ',' + yOf(s[key]))
    prev = s.t
  }
  return path.join(' ')
}
const tempPts = computed(() => trace('temp'))
const targetPts = computed(() => trace('target'))
const ptcPts = computed(() => trace('ptc'))

const lastPt = computed(() => {
  const pts = chart.value.pts
  if (!pts.length) return null
  const s = pts[pts.length - 1]
  return { x: xOf(s.t), y: yOf(s.temp) }
})

const pulseRects = computed(() => {
  const pts = chart.value.raw
  if (pts.length < 2) return []
  const out: { x: number, w: number, fill: string }[] = []
  const kindOf = (s: (typeof pts)[number]) => (s.guard === 2 ? 'cut' : s.guard === 1 ? 'ptc' : s.relay ? 'on' : '')
  const colorOf = (k: string) => (k === 'cut' ? '#FF4A2E' : k === 'ptc' ? 'var(--y4)' : 'var(--o4)')

  // Draw intervals from original samples. Never project a stale relay to the present.
  for (let i = 0; i < pts.length; i++) {
    const k = kindOf(pts[i])
    if (!k) continue
    const x = xOf(pts[i].t)
    const next = pts[i + 1]?.t ?? chart.value.tEnd
    const end = xOf(Math.min(next, pts[i].t + GAP_MS))
    const fill = colorOf(k)
    const last = out[out.length - 1]
    if (last && last.fill === fill && x <= last.x + last.w + .01) {
      last.w = Math.max(last.w, end - last.x)
    } else {
      out.push({ x, w: Math.max(1.5, end - x), fill })
    }
  }
  out.sort((a, b) => Number(a.fill === '#FF4A2E') - Number(b.fill === '#FF4A2E'))
  return out
})

const scrubPt = computed(() => (scrubIdx.value >= 0 && scrubIdx.value < chart.value.raw.length ? chart.value.raw[scrubIdx.value] : null))
const scrubPos = computed(() => (scrubPt.value ? { x: xOf(scrubPt.value.t), y: yOf(scrubPt.value.temp) } : null))

const pickScrub = (e: PointerEvent) => {
  const el = svgEl.value
  const pts = chart.value.raw
  if (!el || pts.length < 2) {
    scrubIdx.value = -1
    return
  }
  const r = el.getBoundingClientRect()
  if (!r.width) return
  const vx = ((e.clientX - r.left) / r.width) * 300
  const frac = Math.max(0, Math.min(1, (vx - X0) / (X1 - X0)))
  const targetT = chart.value.tStart + frac * (chart.value.tEnd - chart.value.tStart)
  let best = 0
  let bestDist = Infinity
  for (let i = 0; i < pts.length; i++) {
    const d = Math.abs(pts[i].t - targetT)
    if (d < bestDist) {
      bestDist = d
      best = i
    }
  }
  scrubIdx.value = bestDist > GAP_MS ? -1 : best
}
const onPtrDown = (e: PointerEvent) => pickScrub(e)
const onPtrMove = (e: PointerEvent) => {
  if (e.buttons > 0 || scrubIdx.value >= 0) pickScrub(e)
}
const clearScrub = () => { scrubIdx.value = -1 }
</script>

<style scoped>
.cc { position: relative; width: 300px; height: 142px; }
.cc-bar { position: absolute; left: 0; top: 0; width: 300px; height: 20px; }
.cc-w {
  position: absolute;
  top: 0;
  width: 33px;
  height: 18px;
  border: 0;
  padding: 0;
  background: var(--g2);
  color: var(--g6);
  font: 500 11px/18px var(--lfont-body);
  text-align: center;
  cursor: pointer;
  outline: none;
  -webkit-appearance: none;
}
.cc-w::before { content: ''; position: absolute; left: 0; right: 0; top: -5px; bottom: -5px; }
.cc-w.w-l { border-radius: 9px 0 0 9px; }
.cc-w.w-r { border-radius: 0 9px 9px 0; }
.cc-w.on { background: #000; color: var(--ft); }
.cc-w.on::after {
  content: '';
  position: absolute;
  left: 0; top: 0; right: 0; bottom: 0;
  border: 1.5px solid var(--ft);
  border-radius: inherit;
  pointer-events: none;
}

.cc-ptc {
  position: absolute;
  left: 138px;
  top: 0;
  width: 32px;
  height: 18px;
  border: 0;
  border-radius: 9px;
  padding: 0;
  background: var(--g1);
  color: var(--g5);
  font: 600 10px/18px var(--lfont);
  letter-spacing: .04em;
  text-align: center;
  cursor: pointer;
  outline: none;
  -webkit-appearance: none;
}
.cc-ptc::before { content: ''; position: absolute; left: -2px; right: -2px; top: -5px; bottom: -5px; }
.cc-ptc.on { background: var(--y4); color: #000; }

.cc-hist {
  position: absolute;
  left: 173px;
  top: 0;
  width: 38px;
  height: 18px;
  border: 0;
  border-radius: 9px;
  padding: 0;
  background: var(--c2);
  color: #000;
  font: 600 10px/18px var(--lfont-body);
  text-align: center;
  cursor: pointer;
  outline: none;
  -webkit-appearance: none;
}
.cc-hist::before { content: ''; position: absolute; left: -2px; right: -2px; top: -5px; bottom: -5px; }
.cc-hist:active { opacity: .72; }

.cc-ro {
  position: absolute;
  left: 214px;
  top: 0;
  width: 86px;
  height: 18px;
  line-height: 18px;
  font-size: 11px;
  color: var(--g5);
  text-align: right;
}

.cc-svg {
  position: absolute;
  left: 0;
  top: 22px;
  display: block;
  touch-action: none;
  cursor: crosshair;
}
.ax-y { font: 400 10px/1 var(--lfont); fill: var(--g5); }
.ax-x { font: 400 10px/1 var(--lfont); fill: var(--g5); }
.ax-cut { font: 600 9px/1 var(--lfont); fill: #FF4A2E; }
.empty-t { font: 500 12px/1 var(--lfont-body); fill: var(--g5); }

.cc-ft {
  position: absolute;
  left: 0;
  top: 126px;
  width: 300px;
  height: 16px;
  font-size: 11px;
  line-height: 16px;
  color: var(--g5);
}
.ft-l { position: absolute; left: 0; top: 0; max-width: 155px; }
.ft-r { position: absolute; right: 0; top: 0; max-width: 142px; text-align: right; color: var(--g6); }
</style>
