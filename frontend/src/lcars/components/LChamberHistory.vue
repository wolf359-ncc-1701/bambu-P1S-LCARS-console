<template>
  <!-- Full-screen LCARS Chamber Temperature Archive: inspects multi-day / all logged history
       from the persistent JSONL store (/api/chamber-log) merged with IndexedDB & live buffer. -->
  <div class="chh" :style="{ width: `${w}px` }" @click.stop>
    <!-- ===== Header ===== -->
    <div class="chh-head" :style="{ width: `${w}px` }">
      <span class="chh-bar" aria-hidden="true" />
      <div class="chh-title-wrap ell">
        <span class="chh-title">{{ t('x.ch_hist_title') }}</span>
        <span class="chh-badge num">{{ headerBadge }}</span>
      </div>

      <div class="chh-wins">
        <button
          v-for="(win, idx) in RANGES"
          :key="win.k"
          type="button"
          class="chh-w body-t"
          :class="[{ on: !selectedDate && rangeKey === win.k }, idx === 0 ? 'w-l' : idx === RANGES.length - 1 ? 'w-r' : '']"
          :style="{ left: `${idx * 34}px` }"
          @click="selectRange(win.k)"
        >{{ t(`x.ch_win_${win.k}`) }}</button>
      </div>

      <button type="button" class="chh-sync body-t" :disabled="loading" @click="reload">{{ t('x.ch_sync') }}</button>
      <LBtn class="chh-back" :label="t('x.cf_back')" tone="g3" shape="pr" dot sound="cancel" @press="closeChamberHistory()" />
    </div>

    <!-- ===== Left Oscilloscope + Controls ===== -->
    <div class="chh-main" :style="{ width: `${vw}px` }">
      <!-- Overlays + live/scrub readout -->
      <div class="chh-bar2" :style="{ width: `${vw}px` }">
        <button type="button" class="ov-b ov-l body-t" :class="{ on: showBed, 'ov-bed': showBed }" @click="showBed = !showBed">{{ t('x.ch_bed') }}</button>
        <button type="button" class="ov-b ov-m body-t" :class="{ on: showPtc, 'ov-ptc': showPtc }" @click="showPtc = !showPtc">~PTC</button>
        <button type="button" class="ov-b ov-r num" :class="{ on: showWifi, 'ov-wifi': showWifi }" @click="showWifi = !showWifi">55°</button>

        <div class="chh-ro ell" :style="{ width: `${Math.max(120, vw - 118)}px` }" @click="scrubIdx = -1">
          <template v-if="scrubPt">
            <span class="c-c4 num">{{ formatScrubTime(scrubPt.t) }} • </span>
            <span class="c-o5 num">{{ scrubPt.temp.toFixed(1) }}°</span>
            <span v-if="Number.isFinite(scrubPt.target)" class="c-g5 num"> / {{ scrubPt.target.toFixed(1) }}°</span>
            <span class="c-o4 num"> • {{ Math.round(scrubPt.duty * 100) }}%</span>
            <span v-if="Number.isFinite(scrubPt.bed)" class="c-g6 num"> • {{ Math.round(scrubPt.bed) }}° Z~{{ Math.round(scrubPt.bedZ) }}</span>
          </template>
          <template v-else-if="loading">
            <span class="c-c4 body-t">{{ t('x.ch_loading') }}</span>
          </template>
          <template v-else-if="activeStats">
            <span class="num c-g5">{{ formatTimeTick(viewStart, viewSpan) }} — {{ formatTimeTick(viewEnd, viewSpan) }}</span>
            <span class="c-c4 num"> • {{ totalSamples }}</span>
          </template>
          <template v-else>
            <span class="c-g5 body-t">{{ t('x.ch_hist_empty') }}</span>
          </template>
        </div>
      </div>

      <!-- High-res SVG Chart -->
      <svg
        ref="svgEl"
        class="chh-svg"
        :width="vw"
        :height="SVG_H"
        :viewBox="`0 0 ${vw} ${SVG_H}`"
        @pointerdown="onPtrDown"
        @pointermove="onPtrMove"
        @pointerup="onPtrUp"
        @pointercancel="onPtrUp"
      >
        <line :x1="X0" :y1="Y0" :x2="X0" :y2="Y_BASE" stroke="var(--g2)" stroke-width="1" />
        <line :x1="X1" :y1="Y0" :x2="X1" :y2="Y_BASE" stroke="var(--g2)" stroke-width="1" />
        <line :x1="X0" :y1="Y_SEP" :x2="X1" :y2="Y_SEP" stroke="var(--g2)" stroke-width="1" />
        <line :x1="X0" :y1="Y_BASE" :x2="X1" :y2="Y_BASE" stroke="var(--g3)" stroke-width="1" />

        <g v-for="tk in yTicks" :key="tk.v">
          <line :x1="X0" :y1="tk.y" :x2="X1" :y2="tk.y" stroke="var(--g1)" stroke-width="1" stroke-dasharray="2 4" />
          <text :x="vw - 2" :y="tk.y + 3" text-anchor="end" class="ax-y">{{ tk.label }}</text>
        </g>

        <!-- 55°C WiFi disconnect ceiling marker -->
        <g v-if="showWifi && wifiY !== null">
          <line :x1="X0" :y1="wifiY" :x2="X1" :y2="wifiY" stroke="#FF5A3C" stroke-width="1" stroke-dasharray="3 3" opacity="0.72" />
          <text :x="X0 + 3" :y="Math.max(Y0 + 8, wifiY - 2)" class="ax-wifi">55° WiFi</text>
        </g>

        <!-- 70°C PTC klixon limit marker -->
        <g v-if="showPtc && cutoffY !== null">
          <line :x1="X0" :y1="cutoffY" :x2="X1" :y2="cutoffY" stroke="#FF4A2E" stroke-width="1" stroke-dasharray="2 3" opacity="0.85" />
          <text :x="X1 - 24" :y="Math.max(Y0 + 8, cutoffY - 2)" class="ax-cut">70°</text>
        </g>

        <!-- Segmented target curve -->
        <polyline
          v-for="(seg, idx) in targetSegs"
          :key="`tgt-${idx}`"
          :points="seg"
          fill="none"
          stroke="var(--c4)"
          stroke-width="1.1"
          stroke-dasharray="4 3"
          opacity="0.8"
        />

        <!-- Segmented optional heatbed curve -->
        <polyline
          v-for="(seg, idx) in bedSegs"
          :key="`bed-${idx}`"
          :points="seg"
          fill="none"
          stroke="#9B8CFF"
          stroke-width="1.1"
          opacity="0.75"
        />

        <!-- Segmented optional PTC curve -->
        <polyline
          v-for="(seg, idx) in ptcSegs"
          :key="`ptc-${idx}`"
          :points="seg"
          fill="none"
          stroke="var(--y4)"
          stroke-width="1.2"
          stroke-linejoin="round"
          opacity="0.9"
        />

        <!-- Primary chamber temperature segments -->
        <polyline
          v-for="(seg, idx) in tempSegs"
          :key="`tmp-${idx}`"
          :points="seg"
          fill="none"
          stroke="var(--o5)"
          stroke-width="1.8"
          stroke-linejoin="round"
          stroke-linecap="round"
        />
        <circle v-if="lastPt && !scrubPt" :cx="lastPt.x" :cy="lastPt.y" r="2.6" fill="var(--o6)" />

        <!-- Duty & relay histogram strip -->
        <rect
          v-for="(bar, idx) in dutyBars"
          :key="`b-${idx}`"
          :x="bar.x"
          :y="bar.y"
          :width="bar.w"
          :height="bar.h"
          :fill="bar.fill"
        />

        <!-- Time axis ticks -->
        <text
          v-for="(xt, idx) in xTicks"
          :key="xt.t"
          :x="xOf(xt.t)"
          :y="SVG_H - 4"
          :text-anchor="idx === 0 ? 'start' : idx === xTicks.length - 1 ? 'end' : 'middle'"
          class="ax-x"
        >{{ xt.label }}</text>

        <!-- Scrub crosshair -->
        <g v-if="scrubPt && scrubPos">
          <line :x1="scrubPos.x" :y1="Y0" :x2="scrubPos.x" :y2="Y_BASE" stroke="var(--c4)" stroke-width="1" />
          <circle :cx="scrubPos.x" :cy="scrubPos.y" r="3.2" fill="#000" stroke="var(--c4)" stroke-width="1.5" />
        </g>

        <!-- Empty message -->
        <text v-if="!loading && samples.length < 2" :x="(X0 + X1) / 2" :y="(Y0 + Y1) / 2" text-anchor="middle" class="empty-t">
          {{ t('x.ch_hist_empty') }}
        </text>
      </svg>

      <!-- Pan & zoom navigation bar -->
      <div class="chh-nav" :style="{ width: `${vw}px` }">
        <button type="button" class="nv-b nv-l body-t" :disabled="!canPanLeft" @click="pan(-0.5)">◂ {{ t('x.ch_prev_win') }}</button>
        <button type="button" class="nv-z nv-zi num" :disabled="!canZoomIn" @click="zoom(0.5)">+</button>
        <button type="button" class="nv-z nv-zo num" :disabled="!canZoomOut" @click="zoom(2)">−</button>
        <button type="button" class="nv-b nv-r body-t" :disabled="!canPanRight" @click="pan(0.5)">{{ t('x.ch_next_win') }} ▸</button>

        <button type="button" class="nv-live body-t" :class="{ on: isLiveTail }" @click="jumpLive">{{ t('x.ch_live') }}</button>
      </div>

      <!-- ADB Storage footer -->
      <div class="chh-foot ell num" :style="{ width: `${vw}px` }">{{ storageSummary }}</div>
    </div>

    <!-- ===== Right Dock: KPI Grid + Daily Log Archive ===== -->
    <div class="chh-dock" :style="{ left: `${vw + 8}px` }">
      <div class="kpi" style="left: 0; top: 0; border-color: var(--o4)">
        <div class="kl body-t">{{ t('x.ch_max') }}</div>
        <div class="kv num" :class="activeStats && activeStats.max >= 55 ? 'c-r' : 'c-o5'">{{ activeStats ? `${activeStats.max.toFixed(1)}°` : '--' }}</div>
      </div>
      <div class="kpi" style="left: 65px; top: 0; border-color: var(--c3)">
        <div class="kl body-t">{{ t('x.ch_min') }}</div>
        <div class="kv num c-c4">{{ activeStats ? `${activeStats.min.toFixed(1)}°` : '--' }}</div>
      </div>

      <div class="kpi" style="left: 0; top: 28px; border-color: var(--g4)">
        <div class="kl body-t">{{ t('x.ch_avg') }}</div>
        <div class="kv num c-g6">{{ activeStats ? `${activeStats.avg.toFixed(1)}°` : '--' }}</div>
      </div>
      <div class="kpi" style="left: 65px; top: 28px; border-color: var(--o3)">
        <div class="kl body-t">{{ t('x.ch_span') }}</div>
        <div class="kv num c-o5">{{ activeStats ? `${activeStats.span.toFixed(1)}°` : '--' }}</div>
      </div>

      <div class="kpi" style="left: 0; top: 56px; border-color: var(--c4)">
        <div class="kl body-t">{{ t('x.ch_rmse') }}</div>
        <div class="kv num c-c4">{{ activeStats && activeStats.rmse !== null ? `${activeStats.rmse.toFixed(2)}°` : '--' }}</div>
      </div>
      <div class="kpi" style="left: 65px; top: 56px; border-color: var(--y4)">
        <div class="kl body-t">{{ t('x.ch_pid_duty') }}</div>
        <div class="kv num c-y">{{ activeStats ? `${activeStats.dutyAvg}%` : '--' }}</div>
      </div>

      <div class="kpi" style="left: 0; top: 84px; border-color: var(--g3)">
        <div class="kl body-t">{{ t('x.ch_pts') }}</div>
        <div class="kv num c-g6">{{ totalSamples >= 1000 ? `${(totalSamples / 1000).toFixed(1)}k` : totalSamples }}</div>
      </div>
      <div class="kpi" style="left: 65px; top: 84px; border-color: #FF5A3C">
        <div class="kl body-t">{{ t('x.ch_trips') }}</div>
        <div class="kv num" :class="activeStats && activeStats.cutoffs > 0 ? 'c-r' : 'c-g5'">{{ activeStats ? activeStats.cutoffs : 0 }}</div>
      </div>

      <div class="days-hd body-t">{{ t('x.ch_days') }}</div>
      <div class="days-list lscroll">
        <button
          type="button"
          class="day-row body-t"
          :class="{ on: selectedDate === '' }"
          @click="selectDate('')"
        >
          <span>{{ t('x.ch_win_all') }}</span>
          <span class="num">{{ formatByteSize(chamberLogState.totalBytes) }}</span>
        </button>
        <button
          v-for="f in chamberLogState.files"
          :key="f.date"
          type="button"
          class="day-row num"
          :class="{ on: selectedDate === f.date }"
          @click="selectDate(f.date)"
        >
          <span>{{ f.date.slice(5) }}</span>
          <span>{{ formatByteSize(f.bytes) }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useVoiceSurface } from '../voice/context'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { chamberHistory } from '../chamber'
import {
  computeChamberStats,
  formatByteSize,
  formatScrubTime,
  formatTimeTick,
  splitSampleSegments,
  type ChamberHistoryStats,
  type ChamberSample,
} from '../chamberHistory'
import { chamberLogState, fetchChamberLogFiles, fetchChamberLogQuery } from '../chamberLog'
import { WIFI_CEIL_TEMP } from '../chamberPid'
import { stage } from '../stage'
import { closeChamberHistory, ui, type ChamberHistoryRange as RangeKey } from '../ui'
import LBtn from './LBtn.vue'

const RANGES: readonly { k: RangeKey, ms: number }[] = [
  { k: '1h', ms: 3600_000 },
  { k: '6h', ms: 6 * 3600_000 },
  { k: '24h', ms: 24 * 3600_000 },
  { k: '7d', ms: 7 * 24 * 3600_000 },
  { k: 'all', ms: 0 },
]

const SVG_H = 174
const X0 = 2
const Y0 = 8
const Y1 = 130
const Y_SEP = 135
const Y_BASE = 152

const { t } = useI18n()
const w = computed(() => 532 + stage.wing)
const DOCK = 128
const vw = computed(() => w.value - DOCK - 8)
const X1 = computed(() => vw.value - 30)

const rangeKey = ref<RangeKey>(ui.chamberHistoryRange)
const selectedDate = ref('')
const panWindow = ref<{ from: number, to: number } | null>(null)
const showBed = ref(false)
const showPtc = ref(false)
const showWifi = ref(true)
const scrubIdx = ref(-1)
const svgEl = ref<SVGSVGElement | null>(null)

const loading = ref(false)
const samples = ref<ChamberSample[]>([])
const serverStats = ref<ChamberHistoryStats | null>(null)
const totalSamples = ref(0)
const dataSource = ref<'server' | 'local'>('local')

const activeStats = computed(() => serverStats.value ?? computeChamberStats(samples.value))

const viewSpanBounds = computed(() => {
  if (panWindow.value) return [panWindow.value.from, panWindow.value.to] as const
  if (samples.value.length >= 2) {
    const first = samples.value[0].t
    const last = samples.value[samples.value.length - 1].t
    if (selectedDate.value || rangeKey.value === 'all') {
      return [first, Math.max(first + 60_000, last)] as const
    }
    const ms = RANGES.find(r => r.k === rangeKey.value)?.ms ?? 3600_000
    const end = Math.max(Date.now(), last)
    return [end - ms, end] as const
  }
  const now = Date.now()
  const ms = RANGES.find(r => r.k === rangeKey.value)?.ms || 3600_000
  return [now - ms, now] as const
})

const viewStart = computed(() => viewSpanBounds.value[0])
const viewEnd = computed(() => viewSpanBounds.value[1])
const viewSpan = computed(() => Math.max(60_000, viewEnd.value - viewStart.value))

const isLiveTail = computed(() => !selectedDate.value && panWindow.value === null && scrubIdx.value < 0)

let seq = 0
const reload = async () => {
  const mine = ++seq
  loading.value = true
  try {
    void fetchChamberLogFiles()
    let from: number | undefined
    let to: number | undefined
    if (panWindow.value) {
      from = panWindow.value.from
      to = panWindow.value.to
    } else if (!selectedDate.value && rangeKey.value !== 'all') {
      const ms = RANGES.find(r => r.k === rangeKey.value)?.ms ?? 0
      if (ms > 0) {
        to = Date.now() + 5000
        from = Date.now() - ms
      }
    }
    const res = await fetchChamberLogQuery({
      date: selectedDate.value || undefined,
      from,
      to,
      max: Math.max(240, Math.min(720, Math.round(vw.value * 1.4))),
      liveSamples: chamberHistory.value,
    })
    if (mine !== seq) return
    samples.value = res.samples
    serverStats.value = res.stats
    totalSamples.value = res.total
    dataSource.value = res.source
    scrubIdx.value = -1
  } finally {
    if (mine === seq) loading.value = false
  }
}

const selectRange = (k: RangeKey) => {
  selectedDate.value = ''
  panWindow.value = null
  scrubIdx.value = -1
  rangeKey.value = k
  void reload()
}
watch(() => ui.chamberHistorySeq, () => selectRange(ui.chamberHistoryRange))

const selectDate = (d: string) => {
  panWindow.value = null
  selectedDate.value = d
  void reload()
}

const jumpLive = () => {
  selectedDate.value = ''
  panWindow.value = null
  scrubIdx.value = -1
  void reload()
}

const canZoomIn = computed(() => viewSpan.value > 5 * 60_000)
const canZoomOut = computed(() => viewSpan.value < 14 * 24 * 3600_000)
const canPanLeft = computed(() => samples.value.length > 0 && (!isLiveTail.value || rangeKey.value !== 'all' || panWindow.value !== null))
const canPanRight = computed(() => panWindow.value !== null && panWindow.value.to < Date.now() - 15_000)
useVoiceSurface({
  name: 'history',
  options: () => ['historyHour', 'historySix', 'historyDay', 'historyWeek', 'history', 'dismiss',
    'chartEarlier', 'chartIn', 'chartOut', 'chartLater', 'chartLatest', showBed.value ? 'bedHide' : 'bedTrace',
    showPtc.value ? 'ptcHide' : 'ptcTrace'],
  handle(id, n) {
    switch (id) {
      case 'pick': {
        const file = n && chamberLogState.files[n - 1]
        if (!file) return false
        selectDate(file.date)
        return { accepted: true, detail: file.date }
      }
      case 'chartEarlier': case 'previous': case 'pageUp':
        if (!canPanLeft.value) return false
        pan(-.5); return true
      case 'chartLater': case 'next': case 'pageDown':
        if (!canPanRight.value) return false
        pan(.5); return true
      case 'chartIn': if (!canZoomIn.value) return false
        zoom(.5); return true
      case 'chartOut': if (!canZoomOut.value) return false
        zoom(2); return true
      case 'chartLatest': case 'last': jumpLive(); return true
      case 'bedTrace': case 'bedHide': showBed.value = id === 'bedTrace'; return true
      case 'ptcTrace': case 'ptcHide': showPtc.value = id === 'ptcTrace'; return true
      case 'refreshView': void reload(); return true
    }
  },
})

const pan = (frac: number) => {
  const s = viewStart.value
  const e = viewEnd.value
  const span = Math.max(5 * 60_000, e - s)
  const shift = Math.round(span * frac)
  const now = Date.now()
  let nextTo = e + shift
  let nextFrom = s + shift
  if (nextTo > now) {
    nextTo = now
    nextFrom = now - span
  }
  selectedDate.value = ''
  panWindow.value = { from: nextFrom, to: nextTo }
  void reload()
}

const zoom = (factor: number) => {
  const s = viewStart.value
  const e = viewEnd.value
  const span = Math.max(5 * 60_000, e - s)
  const nextSpan = Math.max(5 * 60_000, Math.min(14 * 24 * 3600_000, Math.round(span * factor)))
  const mid = (s + e) / 2
  const now = Date.now()
  let nextFrom = Math.round(mid - nextSpan / 2)
  let nextTo = Math.round(mid + nextSpan / 2)
  if (nextTo > now) {
    nextTo = now
    nextFrom = now - nextSpan
  }
  selectedDate.value = ''
  panWindow.value = { from: nextFrom, to: nextTo }
  void reload()
}

/* ---- Y scale computation ---- */
const yBounds = computed(() => {
  const list = samples.value
  if (!list.length) return { yMin: 20, yMax: 60, step: 10 }
  let lo = Infinity
  let hi = -Infinity
  for (const s of list) {
    lo = Math.min(lo, s.temp)
    hi = Math.max(hi, s.temp)
    if (Number.isFinite(s.target)) {
      lo = Math.min(lo, s.target)
      hi = Math.max(hi, s.target)
    }
    if (showBed.value && Number.isFinite(s.bed)) {
      lo = Math.min(lo, s.bed)
      hi = Math.max(hi, s.bed)
    }
    if (showPtc.value && Number.isFinite(s.ptc)) {
      hi = Math.max(hi, s.ptc, 70)
    }
  }
  if (showWifi.value && hi >= 48 && lo <= 57) {
    hi = Math.max(hi, 55.6)
  }
  const rawSpan = Math.max(1.2, hi - lo)
  const pad = Math.max(0.4, rawSpan * 0.12)
  const total = rawSpan + pad * 2
  const step = total <= 3 ? 0.5 : total <= 7 ? 1 : total <= 15 ? 2 : total <= 35 ? 5 : 10
  const yMin = Math.floor((lo - pad) / step) * step
  let yMax = Math.ceil((hi + pad) / step) * step
  if (yMax - yMin < step * 2) yMax = yMin + step * 2
  return { yMin, yMax, step }
})

const xOf = (t: number) => {
  const span = Math.max(1, viewEnd.value - viewStart.value)
  const k = Math.max(0, Math.min(1, (t - viewStart.value) / span))
  return Number((X0 + k * (X1.value - X0)).toFixed(1))
}

const yOf = (v: number) => {
  const span = Math.max(0.2, yBounds.value.yMax - yBounds.value.yMin)
  const k = Math.max(0, Math.min(1, (v - yBounds.value.yMin) / span))
  return Number((Y1 - k * (Y1 - Y0)).toFixed(1))
}

const yTicks = computed(() => {
  const { yMin, yMax, step } = yBounds.value
  const steps = Math.round((yMax - yMin) / step)
  const stride = steps > 5 ? Math.ceil(steps / 5) : 1
  const out: { v: number, y: number, label: string }[] = []
  for (let i = 0; i <= steps; i += stride) {
    const v = Number((yMin + i * step).toFixed(1))
    out.push({ v, y: yOf(v), label: Number.isInteger(v) ? `${v}°` : `${v.toFixed(1)}°` })
  }
  if (out.length && yMax - out[out.length - 1].v >= step * stride * 0.7) {
    out.push({ v: yMax, y: yOf(yMax), label: Number.isInteger(yMax) ? `${yMax}°` : `${yMax.toFixed(1)}°` })
  }
  return out
})

const xTicks = computed(() =>
  [0, 0.25, 0.5, 0.75, 1].map((frac) => {
    const t = Math.round(viewStart.value + frac * (viewEnd.value - viewStart.value))
    return { t, label: formatTimeTick(t, viewSpan.value) }
  }),
)

const wifiY = computed(() => {
  if (WIFI_CEIL_TEMP < yBounds.value.yMin - 1 || WIFI_CEIL_TEMP > yBounds.value.yMax + 1) return null
  return yOf(WIFI_CEIL_TEMP)
})

const cutoffY = computed(() => {
  if (70 < yBounds.value.yMin - 2 || 70 > yBounds.value.yMax + 2) return null
  return yOf(70)
})

const gapThreshMs = computed(() => Math.max(15 * 60_000, Math.round(viewSpan.value * 0.05)))
const segments = computed(() => splitSampleSegments(samples.value, gapThreshMs.value))

const toPolys = (pick: (s: ChamberSample) => number) => {
  const out: string[] = []
  for (const seg of segments.value) {
    let path: string[] = []
    for (const sample of seg) {
      const v = pick(sample)
      if (Number.isFinite(v)) path.push(xOf(sample.t) + ',' + yOf(v))
      else {
        if (path.length >= 2) out.push(path.join(' '))
        path = []
      }
    }
    if (path.length >= 2) out.push(path.join(' '))
  }
  return out
}

const tempSegs = computed(() => toPolys(s => s.temp))
const targetSegs = computed(() => toPolys(s => s.target))
const bedSegs = computed(() => (showBed.value ? toPolys(s => s.bed) : []))
const ptcSegs = computed(() => (showPtc.value ? toPolys(s => s.ptc) : []))

const lastPt = computed(() => {
  if (!samples.value.length) return null
  const s = samples.value[samples.value.length - 1]
  return { x: xOf(s.t), y: yOf(s.temp) }
})

const dutyBars = computed(() => {
  const pts = samples.value
  if (!pts.length) return []
  const plotW = Math.max(40, X1.value - X0)
  const barW = Math.max(1.4, Math.min(8, Number((plotW / pts.length).toFixed(1))))
  const maxH = Y_BASE - Y_SEP - 2
  const out: { x: number, y: number, w: number, h: number, fill: string }[] = []
  for (const s of pts) {
    if (!s.relay && s.duty <= 0.02 && s.guard === 0) continue
    const h = Math.max(2, Number((s.duty * maxH).toFixed(1)))
    const fill = s.guard === 2 ? '#FF4A2E' : s.guard === 1 ? 'var(--y4)' : s.relay ? 'var(--o4)' : 'var(--c3)'
    out.push({
      x: Number(Math.max(X0, xOf(s.t) - barW / 2).toFixed(1)),
      y: Number((Y_BASE - 1 - h).toFixed(1)),
      w: barW,
      h,
      fill,
    })
  }
  return out
})

const scrubPt = computed(() => (scrubIdx.value >= 0 && scrubIdx.value < samples.value.length ? samples.value[scrubIdx.value] : null))
const scrubPos = computed(() => (scrubPt.value ? { x: xOf(scrubPt.value.t), y: yOf(scrubPt.value.temp) } : null))

let dragging = false
const pickScrub = (e: PointerEvent) => {
  const el = svgEl.value
  const pts = samples.value
  if (!el || pts.length < 2) {
    scrubIdx.value = -1
    return
  }
  const r = el.getBoundingClientRect()
  if (!r.width) return
  const vx = ((e.clientX - r.left) / r.width) * vw.value
  const frac = Math.max(0, Math.min(1, (vx - X0) / (X1.value - X0)))
  const targetT = viewStart.value + frac * (viewEnd.value - viewStart.value)
  let best = 0
  let bestDist = Infinity
  for (let i = 0; i < pts.length; i++) {
    const d = Math.abs(pts[i].t - targetT)
    if (d < bestDist) {
      bestDist = d
      best = i
    }
  }
  scrubIdx.value = bestDist <= Math.max(30_000, viewSpan.value * 0.015) ? best : -1
}
const onPtrDown = (e: PointerEvent) => {
  dragging = true
  try { svgEl.value?.setPointerCapture(e.pointerId) } catch { /* old WebView */ }
  pickScrub(e)
}
const onPtrMove = (e: PointerEvent) => {
  if (dragging || e.buttons > 0) pickScrub(e)
}
const onPtrUp = () => { dragging = false }

const headerBadge = computed(() => {
  if (chamberLogState.fileCount > 0) {
    return `${chamberLogState.fileCount}${t('x.ch_days_u')} • ${formatByteSize(chamberLogState.totalBytes)}`
  }
  return t('x.ch_log_local')
})

const storageSummary = computed(() => {
  if (dataSource.value === 'server' && chamberLogState.storageDir) {
    return `${chamberLogState.storageDir} • ${totalSamples.value} • ${formatByteSize(chamberLogState.totalBytes)}`
  }
  return `${t('x.ch_log_local')} • ${totalSamples.value}`
})

const onKey = (e: KeyboardEvent) => {
  if (e.key === 'Escape') {
    e.preventDefault()
    closeChamberHistory()
  }
}

let poll = 0
const previousFocus = document.activeElement as HTMLElement | null
onMounted(() => {
  window.addEventListener('keydown', onKey)
  document.querySelector<HTMLButtonElement>('.chh-back')?.focus()
  void reload()
  poll = window.setInterval(() => {
    if (!document.hidden && isLiveTail.value && !loading.value) void reload()
  }, 15_000)
})
onBeforeUnmount(() => {
  seq++
  window.requestAnimationFrame(() => {
    if (previousFocus?.isConnected && document.activeElement === document.body) previousFocus.focus()
  })
  window.removeEventListener('keydown', onKey)
  window.clearInterval(poll)
})
</script>

<style scoped>
.chh {
  position: absolute;
  left: 104px;
  top: 76px;
  height: 268px;
  z-index: 9;
  background: #000;
}
.chh-head { position: absolute; left: 0; top: 0; height: 22px; }
.chh-bar { position: absolute; left: 0; top: 2px; width: 4px; height: 18px; background: var(--o4); }
.chh-title-wrap { position: absolute; left: 10px; top: 1px; max-width: calc(238px + var(--xw, 0px)); height: 20px; line-height: 20px; white-space: nowrap; }
.chh-title { font-size: 15px; font-weight: 400; color: var(--ft); letter-spacing: .04em; }
.chh-badge { margin-left: 8px; font-size: 11px; color: var(--c4); }

.chh-wins { position: absolute; right: 108px; top: 1px; width: 170px; height: 18px; }
.chh-w {
  position: absolute;
  top: 0;
  width: 33px;
  height: 18px;
  border: 0;
  padding: 0;
  background: var(--g2);
  color: var(--g6);
  font: 500 10px/18px var(--lfont-body);
  text-align: center;
  cursor: pointer;
  outline: none;
  -webkit-appearance: none;
}
.chh-w.w-l { border-radius: 9px 0 0 9px; }
.chh-w.w-r { border-radius: 0 9px 9px 0; }
.chh-w.on { background: #000; color: var(--o5); }
.chh-w.on::after {
  content: '';
  position: absolute;
  left: 0; top: 0; right: 0; bottom: 0;
  border: 1.5px solid var(--o4);
  border-radius: inherit;
  pointer-events: none;
}

.chh-sync {
  position: absolute;
  right: 62px;
  top: 1px;
  width: 42px;
  height: 18px;
  border: 0;
  padding: 0;
  background: var(--g1);
  color: var(--c4);
  font: 600 10px/18px var(--lfont-body);
  text-align: center;
  cursor: pointer;
  outline: none;
  -webkit-appearance: none;
}
.chh-sync:active { opacity: .7; }
.chh-back { position: absolute; right: 0; top: 0; width: 58px; height: 20px; font-size: 12px; }

.chh-main { position: absolute; left: 0; top: 25px; height: 243px; }
.chh-bar2 { position: absolute; left: 0; top: 0; height: 18px; }
.ov-b {
  position: absolute;
  top: 0;
  height: 18px;
  border: 0;
  padding: 0;
  background: var(--g1);
  color: var(--g5);
  font: 600 10px/18px var(--lfont-body);
  text-align: center;
  cursor: pointer;
  outline: none;
  -webkit-appearance: none;
}
.ov-l { left: 0; width: 42px; border-radius: 9px 0 0 9px; }
.ov-m { left: 43px; width: 34px; }
.ov-r { left: 78px; width: 34px; border-radius: 0 9px 9px 0; }
.ov-b.on.ov-bed { background: #9B8CFF; color: #000; }
.ov-b.on.ov-ptc { background: var(--y4); color: #000; }
.ov-b.on.ov-wifi { background: #FF5A3C; color: #000; }

.chh-ro {
  position: absolute;
  right: 0;
  top: 0;
  height: 18px;
  line-height: 18px;
  font-size: 11px;
  color: var(--g5);
  text-align: right;
  cursor: pointer;
}

.chh-svg {
  position: absolute;
  left: 0;
  top: 20px;
  display: block;
  touch-action: none;
  cursor: crosshair;
}
.ax-y { font: 400 10px/1 var(--lfont); fill: var(--g5); }
.ax-x { font: 400 10px/1 var(--lfont); fill: var(--g5); }
.ax-wifi { font: 600 9px/1 var(--lfont); fill: #FF5A3C; }
.ax-cut { font: 600 9px/1 var(--lfont); fill: #FF4A2E; }
.empty-t { font: 500 13px/1 var(--lfont-body); fill: var(--g5); }

.chh-nav { position: absolute; left: 0; top: 198px; height: 22px; }
.nv-b, .nv-z, .nv-live {
  position: absolute;
  top: 0;
  height: 22px;
  border: 0;
  padding: 0;
  background: var(--g2);
  color: var(--g6);
  font: 500 11px/22px var(--lfont-body);
  text-align: center;
  cursor: pointer;
  outline: none;
  -webkit-appearance: none;
}
.nv-b:disabled, .nv-z:disabled { opacity: .38; cursor: default; }
.nv-l { left: 0; width: 64px; border-radius: 11px 0 0 11px; }
.nv-zi { left: 66px; width: 32px; font-size: 14px; font-weight: 700; }
.nv-zo { left: 100px; width: 32px; font-size: 14px; font-weight: 700; }
.nv-r { left: 134px; width: 64px; border-radius: 0 11px 11px 0; }
.nv-live { right: 0; width: 64px; border-radius: 11px; background: var(--g1); color: var(--g5); }
.nv-live.on { background: var(--c3); color: #000; font-weight: 600; }

.chh-foot {
  position: absolute;
  left: 0;
  top: 224px;
  height: 18px;
  font-size: 11px;
  line-height: 18px;
  color: var(--g5);
  text-transform: none;
}

.chh-dock { position: absolute; top: 25px; width: 126px; height: 243px; }
.kpi {
  position: absolute;
  width: 61px;
  height: 25px;
  background: var(--g1);
  border-left: 2px solid var(--g4);
  padding: 2px 4px 0 5px;
  box-sizing: border-box;
}
.kl { font-size: 9px; line-height: 10px; color: var(--g5); white-space: nowrap; overflow: hidden; }
.kv { font-size: 13px; line-height: 13px; font-weight: 600; }

.days-hd {
  position: absolute;
  left: 0;
  top: 115px;
  width: 126px;
  height: 15px;
  font-size: 10px;
  line-height: 15px;
  color: var(--c4);
  border-bottom: 1px solid var(--g2);
}
.days-list {
  position: absolute;
  left: 0;
  top: 132px;
  width: 126px;
  height: 110px;
  overflow-y: auto;
}
.day-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
  height: 22px;
  border: 0;
  margin-bottom: 2px;
  padding: 0 6px;
  background: var(--g1);
  color: var(--g6);
  font-size: 11px;
  line-height: 22px;
  cursor: pointer;
  text-align: left;
  outline: none;
  -webkit-appearance: none;
}
.day-row.on { background: var(--o3); color: #000; font-weight: 600; }
</style>
