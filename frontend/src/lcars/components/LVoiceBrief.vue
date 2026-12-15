<template>
  <!-- A sibling of .content. Only the painted parts intercept taps. The header,
       navigation stem and the HomeView print controls remain visible and live. -->
  <section class="brief" :class="[mode, { cut: controls }]" :style="{ '--rail': rail + 'px' }" :aria-label="t('x.' + mode)">
    <header>
      <svg width="86" height="40" aria-hidden="true"><path :d="corner" fill="var(--metal)" /></svg>
      <strong>{{ t('x.' + mode) }}</strong>
      <span class="state ell">{{ state }}</span>
      <span class="name body-t ell">{{ data.job?.subtask_name }}</span>
      <button type="button" class="lb pr" :aria-label="t('x.close')" @click.stop="emit('close')">{{ t('x.close') }}</button>
    </header>

    <template v-if="mode !== 'thermal'">
      <div class="summary">
        <div v-if="data.job" class="hero">
          <div class="percent">{{ data.progress ?? blank }}<small v-if="data.progress != null">%</small></div>
          <div class="duration" :class="{ long: (data.hours ?? 0) >= 100 }">
            <div class="field">{{ t('x.t_minus') }}</div>
            <template v-if="data.minutes != null">
              <template v-if="data.hours">{{ data.hours }}<small>{{ t('x.u_hr') }}</small></template>{{ data.minutes }}<small>{{ t('x.u_min') }}</small>
            </template>
            <template v-else>{{ blank }}</template>
          </div>
          <div class="eta">
            <div class="field">{{ t('x.eta') }} <span>{{ data.day }}</span></div>
            {{ data.eta || blank }}
          </div>
        </div>
        <div v-else class="idle">
          <span>{{ !connected ? t('x.no_link') : knownState ? t('x.gc_idle') : blank }}</span>
          <span>{{ clockText(now) }}</span>
        </div>
        <div v-if="data.progress != null" class="track">
          <LPbar :value="data.progress" :w="532 + stage.wing" :h="7" :running="data.running && mode === 'status'" />
        </div>
      </div>

      <div class="facts">
        <div class="line">
          <div><div class="field">{{ t('x.layer') }}</div>{{ data.layer ?? blank }}<small v-if="data.total"> / {{ data.total }}</small></div>
          <div class="material">
            <div class="field">{{ t('filament') }}<span v-if="data.material?.external">{{ t('x.aux_feed') }}</span></div>
            <div class="ell body-t">
              <template v-if="data.material">
                <i v-if="data.material.color" :style="{ background: data.material.color }"></i>
                {{ data.material.label }} {{ data.material.type || blank }}
              </template>
              <template v-else>{{ blank }}</template>
            </div>
          </div>
          <div><div class="field">{{ t('x.k_batt') }}</div>{{ power }}<small v-if="data.cellTemp != null" class="cell-temp">{{ data.cellTemp }}°C</small></div>
        </div>
        <div class="line">
          <div v-for="s in data.thermal" :key="s.key">
            <div class="field">{{ t(s.key) }}</div>{{ s.current ?? blank }}<small v-if="s.current != null">{{ s.unit }}</small>
          </div>
        </div>
      </div>
    </template>

    <template v-else>
      <div class="sensors">
        <div class="readings legend">
          <span></span><span>{{ t('x.live') }}</span><span>{{ t('x.target') }}</span><span>{{ t('x.ch_hold_err') }}</span>
        </div>
        <div v-for="s in data.thermal" :key="s.key" class="readings channel">
          <span>{{ t(s.key) }}</span>
          <span class="current">{{ s.current ?? blank }}<small v-if="s.current != null">{{ s.unit }}</small></span>
          <span>{{ s.target == null ? blank : s.target === 0 ? t('x.off') : s.target }}<small v-if="s.target">{{ s.unit }}</small></span>
          <span :class="{ drift: s.delta != null && Math.abs(s.delta) > 3 }">{{ s.delta == null ? blank : (s.delta > 0 ? '+' : '') + s.delta }}</span>
        </div>
      </div>
      <aside>
        <div class="field">{{ t('x.k_batt') }} <span v-if="data.powerState">{{ t(data.powerState) }}</span></div>
        <div>{{ power }}<small v-if="data.cellTemp != null" class="cell-temp">{{ data.cellTemp }}°C</small></div>
        <LPbar v-if="data.power != null" :value="data.power" :w="rail - 12" />
      </aside>
      <div v-if="!controls" class="aux">
        <div class="field">{{ t('x.layer') }}</div>
        <div>{{ data.layer ?? blank }}<small v-if="data.total"> / {{ data.total }}</small></div>
        <div class="field">{{ t('x.t_minus') }}</div>
        <div v-if="data.minutes != null"><template v-if="data.hours">{{ data.hours }}<small>{{ t('x.u_hr') }}</small></template>{{ data.minutes }}<small>{{ t('x.u_min') }}</small></div>
        <div v-else>{{ blank }}</div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { GcodeState } from '@bambulab-p1screen/printer-api'
import { chamber, chamberLive } from '../chamber'
import { elbow } from '../geom'
import { kiosk } from '../kiosk'
import { usePrintState } from '../printStatus'
import { stage } from '../stage'
import { usePlant } from '../systems'
import { briefData, clockText, type BriefMode } from '../voice/brief'
import LPbar from './LPbar.vue'

defineProps<{ mode: BriefMode }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const route = useRoute()
const { device, connected, printing } = usePlant()
const { printStateLabel } = usePrintState(device)
const blank = '—'
const corner = elbow({ x: 0, y: 0, w: 86, h: 40, stem: 12, bar: 6 })
const now = ref(new Date())
let timer: number
// Refresh chamberLive's wall-clock cutoff even when no further messages arrive.
onMounted(() => { timer = window.setInterval(() => { now.value = new Date() }, 1000) })
onBeforeUnmount(() => window.clearInterval(timer))
const data = computed(() => briefData(device.value, connected.value, printing.value,
  chamberLive() ? chamber : undefined, kiosk.battery, now.value))
const power = computed(() => data.value.power == null ? blank : data.value.power + '%')
const knownState = computed(() => !!device.value?.gcode_state && device.value.gcode_state !== GcodeState.Unknown)
const state = computed(() => {
  if (!connected.value) return t('x.no_link_t')
  const d = data.value
  if (!d.job) return knownState.value ? t('x.standing_by') : blank
  if (d.preparing) return t(d.job.gcode_state === GcodeState.Slicing ? 'print_state_slicing' : 'print_state_preparing',
    { percent: d.progress ?? blank })
  return printStateLabel.value || blank
})
// HomeView.R.c1 starts at y=140 and grows by half of the right-hand wing.
const controls = computed(() => route.path === '/home' && printing.value)
const rail = computed(() => 148 + Math.ceil(stage.wing / 4))
</script>

<style scoped>
.brief {
  --metal: var(--fa); --key: var(--c5); --hot: var(--o5); --ink: var(--g6); --sub: var(--g5);
  --stop: var(--o4); --rule: var(--g2);
  position: absolute; z-index: 3; left: 104px; right: 4px; top: 76px; height: 268px;
  color: var(--ink); pointer-events: none; white-space: nowrap;
}
.night {
  --metal: var(--g2); --key: #c98b73; --hot: #ce967c; --ink: #ab8275; --sub: #918488;
  --stop: #9b6858; --rule: var(--g1);
}
.brief > * { position: absolute; background: #000; pointer-events: auto; }
header { top: 0; left: 0; right: 0; height: 40px; display: flex; align-items: center; }
header svg { position: absolute; left: 0; top: 0; }
strong { width: 86px; flex: none; padding: 5px 0 0 18px; font-size: 16px; color: var(--hot); font-weight: 500; }
.state { font-size: 17px; color: var(--key); max-width: 42%; margin: 0 12px; flex: none; }
.name { flex: 1; font-size: 14px; text-transform: none; color: var(--sub); margin-right: 10px; }
header button { width: 96px; height: 40px; flex: none; padding: 0 15px 2px; font-size: 17px; background: var(--stop); }
header button::before { content: '×'; position: absolute; left: 10px; font: 22px/1 var(--lfont); }
header button:focus { outline: 2px solid var(--ink); outline-offset: -3px; }
header button:active { background: var(--ink); }
.field, .legend { display: block; font: 500 14px/18px var(--lfont); color: var(--sub); }
.field span { color: var(--ink); margin-left: 5px; }
small { font-size: 58%; color: var(--sub); font-weight: 400; }
.summary { left: 0; right: 0; top: 40px; height: 100px; }
.hero, .idle { display: flex; align-items: center; height: 84px; font-weight: 300; color: var(--key); }
.hero > div { text-align: center; line-height: 1.05; }
.percent { width: 30%; color: var(--hot); font-size: 68px; }
.duration { width: 40%; font-size: 49px; }
.duration.long { font-size: 39px; }
.duration small { font-size: .48em; margin: 0 3px; }
.eta { width: 30%; font-size: 49px; }
.night .percent { width: 24%; font-size: 43px; order: 1; }
.night .duration { width: 43%; font-size: 54px; }
.night .duration.long { font-size: 44px; }
.night .eta { width: 33%; font-size: 54px; }
.night .track { opacity: .4; }
.idle { justify-content: space-between; padding: 0 20px; font-size: 52px; }
.idle span:first-child { font-size: 26px; color: var(--hot); }
.track { margin-top: 6px; }
.facts { top: 140px; left: 0; right: 0; bottom: 0; }
.brief.cut .facts { right: var(--rail); padding-right: 8px; }
.line { display: flex; height: 64px; font-size: 26px; font-weight: 300; line-height: 32px; }
.line > div { flex: 1; min-width: 0; padding: 3px 0 0 9px; border-top: 4px solid var(--rule); }
.line > div:first-child { border-radius: 11px 0 0; border-left: 6px solid var(--metal); }
.line > div + div { margin-left: 5px; }
.line > div:nth-child(2) { border-color: var(--metal); }
.line:first-child { color: var(--hot); }
.line:last-child { color: var(--key); }
.cell-temp { margin-left: 7px; }
.material .field span { font: 500 11px var(--lfont-body); }
.material .ell { font-size: 19px; font-weight: 500; }
.material i { display: inline-block; width: 9px; height: 15px; outline: 1px solid var(--sub); margin: 0 3px 0 1px; }
.sensors { top: 40px; left: 0; right: var(--rail); bottom: 0; padding-right: 9px; }
.readings { display: flex; align-items: center; text-align: right; padding-right: 9px; }
.readings span { width: 20%; }
.readings span:first-child { width: 25%; text-align: left; padding-left: 12px; }
.readings span:nth-child(2) { width: 34%; }
.legend { height: 27px; }
.channel {
  height: 67px; border-top: 4px solid var(--rule); border-radius: 16px 0 0;
  border-left: 7px solid var(--metal); font-size: 24px; font-weight: 300;
}
.channel span:first-child { color: var(--ink); font-size: 17px; font-weight: 500; padding-left: 8px; }
.current { color: var(--hot); font-size: 35px; }
.channel span:nth-child(3) { font-size: 20px; }
.channel span:last-child { color: var(--key); font-size: 21px; }
.channel span.drift { color: var(--o4); }
aside, .aux { right: 0; width: var(--rail); padding: 8px 0 0 12px; font-weight: 300; color: var(--key); }
aside { top: 40px; height: 100px; padding-top: 14px; font-size: 32px; }
aside div:not(.field) { margin-bottom: 8px; }
.aux { top: 140px; height: 128px; font-size: 25px; }
.aux div:not(.field) { margin-bottom: 10px; }
</style>
