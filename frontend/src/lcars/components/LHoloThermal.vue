<template>
  <!-- Exploded hot end and heatbed as a hologram. Heated parts take the colour of their
       measured temperature; a feed turns the drive gears and moves the filament. Leaders run
       from the parts to the page's controls and follow the parts as they breathe. -->
  <div class="ht" :style="{ width: `${w}px`, height: `${h}px` }">
    <canvas ref="cv" class="ht-cv" :style="{ width: `${w}px`, height: `${h}px` }" />
    <svg class="ht-ov" :class="{ off: holo.orbit && holo.orbit.ui.engaged && holo.orbit.ui.zoom > 1.3 }" :width="w" :height="h" aria-hidden="true">
      <g fill="none" stroke-width="1.2">
        <path v-for="(l, i) in leaders" :key="i" :ref="el => setLd(el as SVGPathElement | null, i)" :data-sys="l.sys" stroke="currentColor" />
      </g>
      <circle v-for="(l, i) in leaders" :key="`d${i}`" :ref="el => setDot(el as SVGCircleElement | null, i)" r="3" :data-sys="l.sys" fill="currentColor" />
    </svg>
    <LHoloHud v-if="holo.orbit" :ui="holo.orbit.ui" corner="tl" @home="holo.orbit.home()" />
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import LHoloHud from './LHoloHud.vue'
import type { Cam } from '../plant3d'
import { hexToRgb, type GroupStyle } from '../holo/gl'
import { BED_S, EXPLODE, FAN_C, GEAR_A, GEAR_B, GEAR_M, PARTS, buildThermal } from '../holo/thermal'
import { Y, type V3 } from '../holo/mesh'
import { TAU, heatColor, useHolo, type HoloFrame, type HoloOut } from '../holo/useHolo'

type Leader = { part: 'ext' | 'block' | 'bed', x: number, y: number, sys: string }

const props = withDefaults(defineProps<{
  w: number
  h: number
  nozzle: number
  nozzleTarget: number
  bed: number
  bedTarget: number
  feed?: number // bumps on every inject / withdraw
  feedDir?: number // +1 inject, -1 withdraw
  color?: string // filament colour
  leaders?: Leader[]
}>(), { feed: 0, feedDir: 1, color: '', leaders: () => [] })
const emit = defineEmits<{ (e: 'fallback'): void }>()

const cv = ref<HTMLCanvasElement | null>(null)
const ldEls: (SVGPathElement | null)[] = []
const dotEls: (SVGCircleElement | null)[] = []
const setLd = (el: SVGPathElement | null, i: number) => { ldEls[i] = el }
const setDot = (el: SVGCircleElement | null, i: number) => { dotEls[i] = el }

const CENTER: V3 = [0, 0, 48]
let breath = 0
let gear = 0
let gearB = 0 // the driven gear keeps its own phase (a ratio on a wrapped angle would jump)
let gearM = 0
let fan = 0
let filZ = 0
let feedLeft = 0
watch(() => props.feed, () => { feedLeft = 2600 })

const heatingCore = () => props.nozzleTarget > 0 && props.nozzleTarget - props.nozzle > 3
const heatingBed = () => props.bedTarget > 0 && props.bedTarget - props.bed > 2

/* explode: the resting offsets from thermal.ts, plus a slow breath that grows with distance
   from the nozzle (hot end parts above, bed layers below) */
const BREATH_K: Record<string, number> = {
  block: 1, heater: 1, sock: 1, brk: 2, clip: 2, sink: 3, heFan: 3, heFanBlades: 3,
  ext: 4, gearA: 4, gearB: 4, gearM: 4, idler: 4, cutter: 4, sensor: 4,
  pei: -1, mag: -1.5, bed: -2, trace: -2, therm: -2.3, tray: -2.8, frame: -3.4,
}
const explode = (): Record<string, number> => {
  const b = Math.sin(breath) * 1.4
  const out: Record<string, number> = {}
  for (const k in EXPLODE) out[k] = EXPLODE[k] + b * (BREATH_K[k] ?? 0)
  return out
}

const camFor = (): Cam => {
  // fit the stack (about 215 mm tall, bed footprint about 130 mm across on screen)
  const s = Math.min(props.w / 160, props.h / 240)
  return { yaw: -28 * Math.PI / 180, pitch: 16 * Math.PI / 180, s, ox: props.w * .46, oy: props.h * .5 }
}
const project = (cam: Cam, p: V3): [number, number] => {
  const x = p[0] - CENTER[0], y = p[1] - CENTER[1], z = p[2] - CENTER[2]
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw)
  const Xr = x * cy - y * sy, Yr = x * sy + y * cy
  return [cam.ox + Xr * cam.s, cam.oy - (z * Math.cos(cam.pitch) + Yr * Math.sin(cam.pitch)) * cam.s]
}

const render = ({ step, P }: HoloFrame): HoloOut => {
  breath = (breath + step * .0009) % TAU
  const coreHot = props.nozzle > 50 || props.nozzleTarget > 0
  if (feedLeft > 0) {
    feedLeft = Math.max(0, feedLeft - step)
    gear = (gear + step * .006 * props.feedDir) % TAU
    gearB = (gearB - step * .006 * props.feedDir) % TAU
    gearM = (gearM - step * .006 * 3.5 * props.feedDir) % TAU
    filZ = (filZ - step * .012 * props.feedDir) % 6
  }
  // the hotend fan runs whenever the nozzle is hot
  if (coreHot) fan = (fan + step * .02) % TAU
  const ex = explode()
  const bedHot = props.bed > 35 || props.bedTarget > 0
  const coreCol = coreHot ? heatColor(P, props.nozzle / 280) : P.g4
  const bedCol = bedHot ? heatColor(P, (props.bed - 20) / 90) : P.g3
  const pulse = .78 + .22 * Math.sin(breath * 6)
  const fil = props.color ? hexToRgb(props.color) : P.o5
  const gc = feedLeft > 0 ? P.o4 : P.c4
  const at = (k: string): [number, number, number] => [0, 0, ex[k]]
  const groups: Record<string, GroupStyle> = {
    datum: { color: P.g3, alpha: .5 },
    nozzle: { color: coreCol, alpha: 1, off: at('nozzle') },
    block: { color: coreCol, alpha: heatingCore() ? pulse : 1, off: at('block') },
    heater: { color: coreHot ? heatColor(P, Math.min(1, props.nozzle / 280 + .2)) : P.o4, alpha: heatingCore() ? pulse : .9, off: at('heater') },
    sock: { color: coreHot ? coreCol : P.g3, alpha: .3, off: at('sock') },
    brk: { color: P.c4, alpha: .8, off: at('brk') },
    clip: { color: P.o4, alpha: .8, off: at('clip') },
    sink: { color: P.c3, alpha: .8, off: at('sink') },
    heFan: { color: P.c3, alpha: .75, off: at('heFan') },
    heFanBlades: { color: coreHot ? P.c5 : P.g4, alpha: .9, off: at('heFanBlades'), spin: { pivot: FAN_C, axis: Y, angle: fan || 1e-6 } },
    ext: { color: P.c3, alpha: .85, off: at('ext') },
    gearA: { color: gc, alpha: 1, off: at('gearA'), spin: { pivot: GEAR_A, axis: Y, angle: gear || 1e-6 } },
    gearB: { color: gc, alpha: 1, off: at('gearB'), spin: { pivot: GEAR_B, axis: Y, angle: gearB || 1e-6 } },
    gearM: { color: gc, alpha: 1, off: at('gearM'), spin: { pivot: GEAR_M, axis: Y, angle: gearM || 1e-6 } },
    idler: { color: P.c4, alpha: .85, off: at('idler') },
    cutter: { color: P.o4, alpha: .8, off: at('cutter') },
    sensor: { color: P.o4, alpha: .85, off: at('sensor') },
    fil: { color: fil, alpha: props.nozzle < 170 ? .35 : .9, off: [0, 0, filZ] },
    pei: { color: bedHot ? P.c5 : P.g4, alpha: .8, off: at('pei') },
    mag: { color: P.g3, alpha: .65, off: at('mag') },
    bed: { color: bedHot ? P.c4 : P.g4, alpha: .85, off: at('bed') },
    trace: { color: bedCol, alpha: heatingBed() ? pulse : .95, off: at('trace') },
    therm: { color: P.o4, alpha: .85, off: at('therm') },
    tray: { color: P.g4, alpha: .6, off: at('tray') },
    frame: { color: P.c3, alpha: .75, off: at('frame') },
  }
  return { cam: camFor(), groups, center: CENTER, fog: 170 }
}

/* leaders from each part's right face to its control row */
const anchorOf = (part: Leader['part']): V3 => {
  const ex = explode()
  // the ceramic heater module on the block's +x face, the extruder housing's right wall
  if (part === 'ext') return [18, 0, PARTS.ext + 19 + ex.ext]
  if (part === 'block') return [13.2, 0, PARTS.block + 5 + ex.block]
  return [BED_S * 128.5, 0, -1.2 + ex.pei]
}
const placeLeaders = (out: HoloOut) => {
  props.leaders.forEach((l, i) => {
    const [ax, ay] = project(out.cam, anchorOf(l.part))
    const knee = l.x - 10
    ldEls[i]?.setAttribute('d', `M${ax.toFixed(1)} ${ay.toFixed(1)} H${knee} V${l.y} H${l.x}`)
    dotEls[i]?.setAttribute('cx', ax.toFixed(1))
    dotEls[i]?.setAttribute('cy', ay.toFixed(1))
  })
}

const holo = useHolo({
  canvas: cv,
  size: () => ({ w: props.w, h: props.h }),
  deps: () => [props.nozzle, props.nozzleTarget, props.bed, props.bedTarget, props.feed, props.color, props.w, props.h, props.leaders],
  onFallback: () => emit('fallback'),
  scene: {
    meshKey: () => 'thermal',
    build: buildThermal,
    // the parts breathe all the time; it is a slow, cheap scene
    animating: () => true,
    render,
    after: placeLeaders,
    scanEvery: () => (heatingCore() || heatingBed() ? 3600 : 0),
    scanRange: [-60, 165],
    revealMs: 1100,
  },
  pitchMin: -35,
})
</script>

<style scoped>
.ht { position: absolute; }
.ht-cv, .ht-ov { position: absolute; left: 0; top: 0; }
.ht-ov { pointer-events: none; transition: opacity .15s steps(2, end); }
.ht-ov.off { opacity: 0; }
.lcars[data-tier=high] .ht-cv { filter: drop-shadow(0 0 2px rgba(255, 151, 123, .4)); }
.ht-ov [data-sys] { opacity: 1; }
</style>
