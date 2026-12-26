<template>
  <!-- Bay atmosphere: the chamber heater (a Sinilink thermostat) on the inner right bulkhead,
       led out to its panel: reading, mode, set points, a timer and a temperature schedule. -->
  <div class="ch">
    <LHoloPrinter
      v-if="holo"
      class="view stg"
      data-o="1"
      :w="532"
      :h="238"
      :cam="cam"
      :bed-z="liveBedZ"
      :states="{ core: systems.core, pad: systems.pad, heater: heaterSys }"
      :show="{ heater: true }"
      :focus="['heater', 'frame', 'glass']"
      :scan-every="9000"
      @fallback="holo = false"
      @hand="hand = $event"
    />
    <svg class="view stg" :class="{ hand }" data-o="1" width="532" height="238" viewBox="0 0 532 238" aria-hidden="true">
      <LPrinter3D v-if="!holo" :cam="cam" :heater="heaterSys" :core="systems.core" :pad="systems.pad" :show="SHOW" :bed-z="liveBedZ" />
      <path :d="`M${a.heater[0].toFixed(1)} ${a.heater[1].toFixed(1)} H${216 + stage.wing / 2} V28 H${226 + stage.wing / 2}`" fill="none" stroke-width="1.4" :data-sys="heaterSys" class="ld" />
      <circle :cx="a.heater[0]" :cy="a.heater[1]" r="3.5" :data-sys="heaterSys" fill="currentColor" />
      <text x="6" y="232" class="lab">{{ t('x.ch_heater') }}</text>
    </svg>

    <LBtn v-if="ios && configured" class="peer-link stg" data-o="2" :tone="ready ? 'c2' : 'o3'" shape="pr"
      :label="peerLabel" @press="router.replace('/setting?v=chamber')" />
    <template v-if="!configured">
      <div class="unset stg" data-o="2">
        <div class="nm">{{ ios ? peerLabel : t('x.ch_unset') }}</div>
        <div class="ds">{{ ios ? (langIOS ? '登录同一台打印机并连接 G7 画面' : 'LINK THE SAME PRINTER AND G7 CAMERA') : t('x.ch_cfg') }}</div>
        <LBtn class="go-cfg" :label="ios ? (langIOS ? '仓温共享' : 'G7 LINK') : t('x.nav_settings')" tone="o3" shape="pr" dot @press="router.replace(ios ? '/setting?v=chamber' : '/setting')" />
      </div>
    </template>

    <template v-else>
      <!-- status -->
      <div class="stat stg" data-o="2">
        <div class="nm">{{ t('x.ch_now') }}</div>
        <div class="tnow num" :data-sys="heaterSys">{{ ok ? ch.temp.toFixed(1) : '--' }}<span class="u">°{{ ch.unit }}</span></div>
        <div class="pill body-t" :class="pillClass">{{ stateText }}</div>
      </div>
      <div class="modes stg" data-o="2">
        <LBtn class="md m0" :label="t('x.ch_mode_hold')" tone="g2" shape="pl" slop="4 0 2 0" :active="mode === 'hold'" :disabled="!live || ch.unit !== 'C' || ch.afterPrint && ch.stopStatus === 'pending'" @press="enterHold" />
        <LBtn class="md m1" :label="t('x.ch_mode_auto')" tone="g2" slop="4 0 2 0" :active="mode === 'auto'" :disabled="!live" @press="setMode(true)" />
        <LBtn class="md m2" :label="t('x.ch_mode_manual')" tone="g2" shape="pr" slop="4 0 2 0" :active="mode === 'manual'" :disabled="!live" @press="setMode(false)" />
        <LBtn class="work" :label="ch.stopped ? t('x.ch_run') : t('x.ch_halt')" :tone="ch.stopped ? 'c3' : 'r'" shape="pr" dot :disabled="!live" @press="toggleWork" />
      </div>

      <div class="subs stg" data-o="3">
        <LBtn
          v-for="(s, i) in SUBS"
          :key="s"
          class="sub"
          :style="{ left: `${i * 76}px` }"
          :label="t(s === 'temp' ? 'x.thermal' : s === 'plan' ? 'x.ch_plan_tab' : `x.ch_${s}`)"
          tone="g2"
          :active="sub === s"
          @press="sub = s"
        />
      </div>

      <div class="body stg" data-o="3">
        <!-- set points -->
        <template v-if="sub === 'temp'">
          <template v-if="mode === 'hold'">
            <div class="setrow" style="top: 0">
              <div class="sl-n">{{ t('x.ch_hold_t') }}</div>
              <div class="sl-v num c-o5" role="button" tabindex="0" @click="keyHold" @keydown.enter="keyHold">{{ ch.hold.target.toFixed(1) }}°</div>
              <LSlider class="sl" :value="ch.hasData ? ch.temp : 0" :target="ch.hold.target" :max="holdLimit" :step="1" :n="20" :w="200" :h="24" :disabled="!live" :aria="t('x.ch_hold_t')" @commit="commitHold" />
            </div>
            <div class="pid">
              <div class="pid-hd body-t">
                <span class="pid-l">{{ t('x.ch_pid_duty') }} <span class="num c-o5">{{ Math.round(ch.hold.duty * 100) }}%</span><template v-if="ch.hold.ptcGuard && ch.hold.dutyCap < 0.99"> <span class="num c-y">/ {{ Math.round(ch.hold.dutyCap * 100) }}%</span></template></span>
                <span class="pid-r">PTC <span class="num" :class="ptcTone">{{ ok && Number.isFinite(ch.hold.ptcEst) ? `~${ch.hold.ptcEst.toFixed(0)}°` : '--' }}</span></span>
              </div>
              <div class="pid-bar" aria-hidden="true">
                <span v-for="i in 20" :key="i" class="pid-t" :class="dutyTickClass(i - 1)" :style="{ left: `${(i - 1) * 15}px` }"></span>
              </div>
            </div>
            <LBtn class="fan body-t" :disabled="!live" :label="t(ch.hold.alwaysOnFan ? 'x.ch_fan_always' : 'x.ch_fan_parallel')" :tone="ch.hold.alwaysOnFan ? 'c3' : 'g2'" shape="pl" slop="2 0 2 0" :dot="ch.hold.alwaysOnFan" :active="ch.hold.alwaysOnFan" @press="toggleAlwaysOnFan" />
            <LBtn class="guard body-t" :disabled="!live" :label="t('x.ch_ptc_short')" :tone="ch.hold.ptcGuard ? 'c3' : 'g2'" slop="2 0 2 0" :dot="ch.hold.ptcGuard" :active="ch.hold.ptcGuard" @press="togglePtcGuard" />
            <div class="hold-stat body-t">{{ t('x.ch_hold_err') }} <span class="num">{{ errText }}</span> • <span :class="ch.relay ? 'c-o4' : 'c-g5'">{{ t(ch.relay ? 'x.ch_relay_on' : 'x.ch_relay_off') }}</span></div>
            <div class="note body-t">{{ ios ? taskNote : t('x.ch_hold_note') }}</div>
          </template>
          <template v-else-if="mode === 'auto'">
            <div v-for="(row, i) in SETS" :key="row.k" class="setrow" :style="{ top: `${i * 52}px` }">
              <div class="sl-n">{{ t(row.label) }}</div>
              <div class="sl-v num c-o5" role="button" tabindex="0" @click="keySet(row.k)" @keydown.enter="keySet(row.k)">{{ (row.k === 'start' ? ch.startT : ch.stopT).toFixed(1) }}°</div>
              <LSlider class="sl" :value="ch.hasData ? ch.temp : 0" :target="row.k === 'start' ? ch.startT : ch.stopT" :max="80" :step="1" :n="20" :w="200" :h="24" :disabled="!live" :aria="t(row.label)" @commit="commitSet(row.k, $event)" />
            </div>
          </template>
          <template v-else>
            <LBtn class="relay r1" :label="t('x.ch_heat_on')" tone="o3" shape="pl" :active="ch.relay" :disabled="!live" @press="relay(true)" />
            <LBtn class="relay r2" :label="t('x.ch_heat_off')" tone="g3" shape="pr" :active="!ch.relay" :disabled="!live" @press="relay(false)" />
          </template>
        </template>

        <!-- temperature curve -->
        <LChamberChart v-else-if="sub === 'curve'" />

        <!-- timer -->
        <template v-else-if="sub === 'timer'">
          <div v-if="ch.timer" class="tm-on">
            <span class="num c-o5 tm-left">{{ timerLeft }}</span>
            <span class="tm-k">{{ ch.timer.kind === 'start' ? t('x.ch_heat_on') : t('x.ch_heat_off') }}</span>
            <LBtn class="tm-x" :disabled="locked" :label="t('x.ch_timer_cancel')" tone="r" shape="pr" @press="cancelTimer" />
          </div>
          <template v-else>
            <LBtn class="tk k1" :label="t('x.ch_heat_on')" tone="g2" shape="pl" :active="tkind === 'start'" @press="tkind = 'start'" />
            <LBtn class="tk k2" :label="t('x.ch_heat_off')" tone="g2" shape="pr" :active="tkind === 'stop'" @press="tkind = 'stop'" />
            <LBtn v-for="(m, i) in [30, 60, 120, 240]" :key="m" class="tmin" :style="{ left: `${i * 60}px` }" :label="`${m}`" tone="g2" shape="pp" :active="tmin === m" @press="tmin = m" />
            <LBtn class="tmin tkey" :label="t('x.keypad')" tone="o4" shape="pp" @press="keyMinutes" />
            <LBtn class="tset" :label="`${tmin} ${t(tkind === 'start' ? 'x.ch_timer_start' : 'x.ch_timer_stop')}`" tone="o3" shape="pr" dot :disabled="!live" @press="setTimer" />
          </template>
          <LBtn class="after" :disabled="locked || (!(ios ? peer.active : active) && !ch.afterPrint)" :label="t(ch.stopStatus === 'pending' ? 'x.ch_after_wait' : 'x.ch_after_print')" :tone="ch.afterPrint ? 'o3' : 'g2'" shape="pr" :dot="ch.afterPrint" :active="ch.afterPrint" @press="toggleAfter" />
          <div class="note body-t">{{ ios ? taskNote : t('x.ch_local_note') }}</div>
        </template>

        <!-- schedule -->
        <template v-else>
          <div v-if="!ch.plan.length" class="note big-note body-t">{{ t('x.ch_plan_none') }}</div>
          <div v-for="(e, i) in ch.plan.slice(0, 3)" :key="e.id" class="plan" :style="{ top: `${i * 30}px` }">
            <span class="num pl-t">{{ pad2(e.hh) }}:{{ pad2(e.mm) }}</span>
            <span class="num pl-v c-o5">{{ e.temp }}°</span>
            <LBtn class="pl-d" :disabled="locked" :label="e.daily ? t('x.ch_plan_daily') : t('x.ch_plan_once')" tone="g2" shape="pp" @press="editPlan(e.id, { daily: !e.daily })" />
            <LBtn class="pl-o" :disabled="locked" :label="e.on ? t('x.on') : t('x.off')" :tone="e.on ? 'c3' : 'g2'" shape="pp" @press="editPlan(e.id, { on: !e.on })" />
            <LBtn class="pl-x ctr" :disabled="locked" label="×" tone="r" shape="pr" @press="delPlan(e.id)" />
          </div>
          <LBtn class="pl-add" :label="t('x.ch_plan_add')" tone="o3" shape="pr" dot :disabled="locked || ch.plan.length >= 3" @press="addPlan" />
          <div class="note pl-note body-t">{{ ios ? taskNote : t('x.ch_local_note') }}</div>
        </template>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import {
  chamber as ch, chamberLive, clearChamberTimer, savePlan, setChamberAlwaysOnFan, setChamberHold, setChamberHoldTarget,
  setChamberMode, setChamberPoll, setChamberPtcGuard, setChamberRelay, setChamberAfterPrint,
  setChamberStart, setChamberStop, setChamberTimer, setChamberWork,
} from '../../chamber'
import { anchors, useCamera } from '../../plant3d'
import { WIFI_CEIL_TEMP } from '../../chamberPid'
import { demo } from '../../demo'
import { ios } from '../../ios'
import { canOperate, control, peer, recent, refresh, samePrinter } from '../../chamberPeer'
import type { ChamberAction } from '../../chamberHost'
import { stage } from '../../stage'
import { pad2, usePlant } from '../../systems'
import { confirmPanel, keypad, notice, run } from '../../ui'
import LBtn from '../../components/LBtn.vue'
import LChamberChart from '../../components/LChamberChart.vue'
import LPrinter3D from '../../components/LPrinter3D.vue'
import LHoloPrinter from '../../components/LHoloPrinter.vue'
import { holoSupported } from '../../holo/gl'
import LSlider from '../../components/LSlider.vue'

const { t, locale } = useI18n()
const langIOS = computed(() => locale.value.startsWith('zh'))
const router = useRouter()
const { systems, active } = usePlant()
const holo = ref(holoSupported())
// the hologram is turned or zoomed by hand: the leaders drawn with the page camera step aside
const hand = ref(false)
const { cam, dispose } = useCamera('iso', 108, 118, 1)
const now = ref(Date.now())
const liveBedZ = computed(() => (ch.printer.linked ? ch.printer.bedZ : 40))
const a = computed(() => anchors(cam.value, { x: 128, y: 128 }, liveBedZ.value))

const configured = computed(() => !!ch.config.mac)
const SHOW = { heater: true, walls: true }
const ok = computed(() => {
  void now.value // re-check staleness every tick
  return chamberLive()
})
const ready = computed(() => {
  void now.value
  return recent() && samePrinter()
})
const live = computed(() => !demo.on && ch.link === 'connected' && ok.value && (!ios || canOperate()))
const locked = computed(() => demo.on || !!ios && !live.value)
const taskNote = computed(() => langIOS.value ? '恒温、定时和计划由 G7 执行' : 'HOLD & TIMERS RUN ON G7')
const peerLabel = computed(() => {
  const zh = langIOS.value
  if (peer.pairing || (peer.pending && !peer.linked)) return zh ? '连接 G7 中' : 'CONNECTING G7'
  if (!peer.host) return zh ? '仓温共享' : 'G7 LINK'
  if (peer.busy) return zh ? 'G7 · 等待回报' : 'G7 · PENDING'
  if (peer.linked && !samePrinter()) return zh ? '打印机不符' : 'CHECK PRINTER'
  if (!ready.value) return zh ? 'G7 · 未连接' : 'G7 · OFFLINE'
  if (!peer.writable) return zh ? 'G7 · 控制锁定' : 'G7 · LOCKED'
  return zh ? 'G7 · 已同步' : 'G7 · SYNC'
})
const mode = computed<'hold' | 'auto' | 'manual'>(() => (ch.hold.on ? 'hold' : ch.auto ? 'auto' : 'manual'))
const heaterSys = computed(() => {
  if (!ok.value) return 'off'
  if (ch.stopped) return 'standby'
  if (ch.hold.on) {
    if (ch.hold.phase === 'cutoff') return 'alert'
    if (ch.hold.phase === 'ptc' || ch.hold.phase === 'warm' || ch.hold.phase === 'trim') return 'caution'
    return 'nominal'
  }
  return ch.relay ? 'caution' : 'nominal'
})
const pillClass = computed(() => {
  if (!ok.value) return ''
  if (ch.stopped) return 'pl-standby'
  if (ch.hold.on) {
    if (ch.hold.phase === 'cutoff') return 'pl-alert'
    if (ch.hold.phase === 'ptc') return 'pl-warn'
    if (ch.hold.phase === 'warm' || ch.hold.phase === 'trim') return 'pl-caution'
    return 'pl-nominal'
  }
  return ch.relay ? 'pl-caution' : 'pl-nominal'
})
const stateText = computed(() => {
  if (demo.on) return t('x.ch_read_only')
  if (ch.stopStatus === 'failed') return t('x.ch_after_failed')
  if (ch.stopStatus === 'pending') return t('x.ch_after_wait')
  if (ch.unit !== 'C') return t('x.ch_unit_c')
  if (!configured.value) return t('x.ch_unset')
  if (!ok.value) return t('x.ch_offline')
  if (ch.stopped) return t('x.ch_stopped')
  if (ch.hold.on) {
    switch (ch.hold.phase) {
      case 'warm': return t('x.ch_hold_warm')
      case 'hold': return t('x.ch_hold_lock')
      case 'trim': return t('x.ch_hold_trim')
      case 'ptc': return t('x.ch_hold_ptc')
      case 'cutoff': return t('x.ch_hold_cutoff')
      default: return t('x.ch_mode_hold')
    }
  }
  return ch.relay ? t('x.ch_heating') : t('x.ch_idle')
})
const ptcTone = computed(() => {
  if (!ok.value || !Number.isFinite(ch.hold.ptcEst)) return 'c-g5'
  if (ch.hold.phase === 'cutoff' || ch.hold.ptcEst >= 69) return 'c-r'
  if (ch.hold.ptcEst >= 66) return 'c-y'
  return 'c-o5'
})
const errText = computed(() => {
  if (!ok.value) return '--'
  const d = ch.temp - ch.hold.target
  const s = d > 0.04 ? '+' : d < -0.04 ? '' : '±'
  return `${s}${Math.abs(d) < 0.05 ? '0.0' : d.toFixed(1)}°`
})
const dutyTickClass = (i: number) => {
  const onTicks = Math.round(ch.hold.duty * 20)
  const capTicks = Math.round(ch.hold.dutyCap * 20)
  if (i < onTicks) return ch.relay ? 'dt-on' : 'dt-wait'
  if (ch.hold.ptcGuard && i >= capTicks) return 'dt-cap'
  return ''
}

const SUBS = ['temp', 'curve', 'timer', 'plan'] as const
const sub = ref<typeof SUBS[number]>('temp')
const SETS = [{ k: 'start' as const, label: 'x.ch_start_t' }, { k: 'stop' as const, label: 'x.ch_stop_t' }]

const fail = (m: string) => t('x.failed', { message: m })
const send = (label: string, action: ChamberAction, revision?: string) => run(label, () => control(action, revision), m => {
  if (m === 'changed') return langIOS.value ? 'G7 设置已变更，请重新操作' : 'G7 SETTINGS CHANGED'
  if (m === 'unconfirmed') return langIOS.value ? '未确认执行结果，请核对 G7' : 'UNCONFIRMED · CHECK G7'
  return langIOS.value ? 'G7 未执行，请核对连接和设置' : 'NOT APPLIED · CHECK G7'
})
const setMode = (auto: boolean) => ios
  ? send(t(auto ? 'x.ch_mode_auto' : 'x.ch_mode_manual'), { kind: 'mode', value: auto })
  : run(t(auto ? 'x.ch_mode_auto' : 'x.ch_mode_manual'), () => setChamberMode(auto), fail)
const enterHold = () => {
  if (ios) return send(t('x.ch_mode_hold'), { kind: 'hold' })
  setChamberHold(true)
  if (!ch.hold.on) return
  notice(`${t('x.ch_mode_hold')} • ${ch.hold.target.toFixed(1)}°`, 'c')
}
const holdLimit = computed(() => ch.hold.alwaysOnFan ? WIFI_CEIL_TEMP : 68)
const commitHold = (v: number, revision?: string) => {
  const clamped = Number(Math.max(20, Math.min(holdLimit.value, v)).toFixed(1))
  if (ios) return send(t('x.ch_hold_t') + ' ' + clamped.toFixed(1) + '°', { kind: 'target', value: clamped }, revision)
  setChamberHoldTarget(clamped)
  notice(`${t('x.ch_hold_t')} ${clamped.toFixed(1)}°`, 'o')
}
const keyHold = async () => {
  if (!live.value) return
  const revision = peer.revision
  const v = await keypad({
    title: t('x.ch_hold_t'),
    sub: t('x.ch_heater'),
    value: ch.hold.target,
    min: 20,
    max: holdLimit.value,
    decimals: 1,
    presets: [
      { label: 'PLA', value: 35 },
      { label: 'PETG', value: 42 },
      { label: 'ABS', value: 53 },
      { label: 'MAX', value: holdLimit.value },
    ],
  })
  if (v !== null) commitHold(v, revision)
}
const toggleAlwaysOnFan = () => {
  const next = !ch.hold.alwaysOnFan
  if (ios) return send(t(next ? 'x.ch_fan_always' : 'x.ch_fan_parallel'), { kind: 'fan', value: next })
  setChamberAlwaysOnFan(next)
  notice(`${t(next ? 'x.ch_fan_always' : 'x.ch_fan_parallel')}`, next ? 'c' : 'o')
}
const togglePtcGuard = () => {
  const next = !ch.hold.ptcGuard
  if (ios) return send(t('x.ch_ptc_guard') + ' • ' + t(next ? 'x.on' : 'x.off'), { kind: 'guard', value: next })
  setChamberPtcGuard(next)
  notice(`${t('x.ch_ptc_guard')} • ${t(next ? 'x.on' : 'x.off')}`, next ? 'c' : 'o')
}
const relay = (on: boolean) => ios
  ? send(t(on ? 'x.ch_heat_on' : 'x.ch_heat_off'), { kind: 'relay', value: on })
  : run(t(on ? 'x.ch_heat_on' : 'x.ch_heat_off'), () => setChamberRelay(on), fail)
const toggleWork = async () => {
  const revision = peer.revision
  const on = ch.stopped
  const ok = await confirmPanel({ title: t(on ? 'x.ch_run' : 'x.ch_halt'), body: t(on ? 'x.ch_confirm_run' : 'x.ch_confirm_halt'), ok: t('x.confirm'), cancel: t('x.cancel'), tone: on ? 'c' : 'r' })
  if (ok && ios) return send(t(on ? 'x.ch_run' : 'x.ch_halt'), { kind: 'work', value: on }, revision)
  if (ok) run(t(on ? 'x.ch_run' : 'x.ch_halt'), () => setChamberWork(on), fail)
}
const commitSet = (k: 'start' | 'stop', v: number, revision?: string) => {
  // the heater starts below the start point and stops at the stop point
  if ((k === 'start' && v >= ch.stopT) || (k === 'stop' && v <= ch.startT)) {
    notice(t('x.ch_hyst_err'), 'r')
    return
  }
  if (ios) return send(t(k === 'start' ? 'x.ch_start_t' : 'x.ch_stop_t') + ' ' + v + '°', { kind: k, value: v }, revision)
  run(`${t(k === 'start' ? 'x.ch_start_t' : 'x.ch_stop_t')} ${v}°`, () => (k === 'start' ? setChamberStart(v) : setChamberStop(v)), fail)
}
const keySet = async (k: 'start' | 'stop') => {
  if (!live.value) return
  const revision = peer.revision
  const v = await keypad({ title: t(k === 'start' ? 'x.ch_start_t' : 'x.ch_stop_t'), sub: t('x.ch_heater'), value: k === 'start' ? ch.startT : ch.stopT, min: 0, max: 80, decimals: 1 })
  if (v !== null) commitSet(k, v, revision)
}

/* ---- timer ---- */
const tkind = ref<'start' | 'stop'>('stop')
const tmin = ref(60)
const timerLeft = computed(() => {
  if (!ch.timer) return ''
  const s = Math.max(0, Math.round((ch.timer.at - now.value) / 1000))
  return `${Math.floor(s / 3600)}:${pad2(Math.floor(s / 60) % 60)}:${pad2(s % 60)}`
})
const keyMinutes = async () => {
  const v = await keypad({ title: t('x.ch_timer'), sub: t('x.ch_heater'), value: tmin.value, min: 1, max: 1440, unit: t('x.unit_min'), maxLen: 4 })
  if (v !== null) tmin.value = v
}
const cancelTimer = () => ios ? send(t('x.ch_timer_cancel'), { kind: 'cancelTimer' }) : clearChamberTimer()
const setTimer = () => {
  if (ios) return send(t('x.ch_timer') + ' • ' + tmin.value, { kind: 'timer', task: tkind.value, minutes: tmin.value })
  setChamberTimer(tkind.value, tmin.value)
  notice(`${t('x.ch_timer')} • ${tmin.value} ${t(tkind.value === 'start' ? 'x.ch_timer_start' : 'x.ch_timer_stop')}`, 'o')
}

const toggleAfter = () => {
  const on = !ch.afterPrint
  if (ios) return send(t('x.ch_after_print') + ' • ' + t(on ? 'x.on' : 'x.off'), { kind: 'after', value: on })
  setChamberAfterPrint(on)
  if (on !== ch.afterPrint) return notice(t('x.link_mute'), 'r')
  notice(on ? t('x.ch_after_print') : `${t('x.ch_after_print')} • ${t('x.off')}`, on ? 'o' : 'c')
}

/* ---- schedule ---- */
const addPlan = async () => {
  if (locked.value) return
  const revision = peer.revision
  const hm = await keypad({ title: t('x.ch_plan_at'), sub: t('x.ch_hhmm'), value: 730, min: 0, max: 2359, unit: '', maxLen: 4 })
  if (hm === null) return
  const hh = Math.floor(hm / 100), mm = hm % 100
  if (hh > 23 || mm > 59) {
    notice(t('x.ch_time_bad'), 'r')
    return
  }
  const temp = await keypad({ title: t('x.ch_plan_temp'), sub: t('x.ch_heater'), value: 45, min: ch.hold.on ? 20 : 5, max: ch.hold.on ? holdLimit.value : 80, decimals: 1 })
  if (temp === null) return
  if (ios) return send(t('x.ch_plan_add'), { kind: 'addPlan', hh, mm, temp }, revision)
  savePlan([...ch.plan, { id: Date.now(), hh, mm, temp, daily: true, on: true, last: '' }])
}
const editPlan = (id: number, patch: Partial<{ daily: boolean, on: boolean }>) =>
  ios ? send(t('x.ch_plan_tab'), { kind: 'editPlan', id, field: patch.on === undefined ? 'daily' : 'on', value: patch.on ?? !!patch.daily })
    : savePlan(ch.plan.map(e => (e.id === id ? { ...e, ...patch, last: patch.on ? '' : e.last } : e)))
const delPlan = (id: number) => ios ? send(t('x.ch_plan_tab'), { kind: 'deletePlan', value: id }) : savePlan(ch.plan.filter(e => e.id !== id))

let clock = 0
onMounted(() => {
  if (ios && peer.host) { peer.editing = true; void refresh() }
  else setChamberPoll(true)
  // 1 Hz only for the countdown and staleness check; this panel is open only on demand
  clock = window.setInterval(() => { if (!document.hidden) now.value = Date.now() }, 1000)
})
onBeforeUnmount(() => {
  peer.editing = false
  if (!ios || !peer.host) setChamberPoll(false)
  window.clearInterval(clock)
  dispose()
})
</script>

<style scoped>
.ch { position: relative; width: calc(532px + var(--xw, 0px)); height: 238px; }
.peer-link { position: absolute; left: 0; top: 0; width: 108px; height: 24px; z-index: 2; font-size: 12px; }
.view { margin-left: calc(var(--xw, 0px) / 2); }
.unset, .stat, .modes, .subs, .body { margin-left: var(--xw, 0px); }
.view { position: absolute; left: 0; top: 0; }
svg.view { pointer-events: none; }
svg.view > *, svg.view g > * { transition: opacity .15s steps(2, end); }
svg.view.hand > *, svg.view.hand g > * { opacity: 0 !important; }
.ld, circle[data-sys] { stroke: currentColor; opacity: 1; }
.lab { font: 600 12px var(--lfont); fill: var(--g5); }
.nm { font-size: 14px; line-height: 16px; font-weight: 600; color: var(--ft); }
.ds { font-size: 12px; line-height: 15px; color: var(--g5); margin-top: 4px; text-transform: none; }
.unset { position: absolute; left: 232px; top: 10px; width: 300px; }
.go-cfg { position: relative; margin-top: 14px; width: 160px; height: 40px; }

.reader { position: absolute; top: 10px; width: 155px; height: 40px; }
.stat { position: absolute; left: 232px; top: 0; width: 138px; height: 60px; }
.tnow { font-size: 28px; line-height: 30px; }
.tnow[data-sys] { opacity: 1; }
.tnow[data-sys=off] { color: var(--g4); }
.tnow[data-sys=nominal] { color: var(--o5); }
.u { font-size: 16px; color: var(--g5); }
.pill { position: absolute; left: 0; top: 46px; height: 18px; padding: 0 8px; border-radius: 9px; font-size: 12px; line-height: 18px; color: #000; background: var(--g3); white-space: nowrap; max-width: 138px; overflow: hidden; text-overflow: ellipsis; }
.pl-caution { background: var(--o4); }
.pl-nominal { background: var(--c3); }
.pl-standby { background: var(--g4); }
.pl-warn { background: var(--y4); }
.pl-alert { background: var(--o3); }
.modes { position: absolute; left: 374px; top: 0; width: 158px; height: 60px; }
.md { position: absolute; top: 0; height: 26px; font-size: 12px; }
.m0 { left: 0; width: 50px; }
.m1 { left: 51px; width: 48px; }
.m2 { left: 100px; width: 58px; }
.work { position: absolute; left: 0; top: 30px; width: 158px; height: 28px; font-size: 13px; }

.subs { position: absolute; left: 232px; top: 66px; width: 300px; height: 24px; }
.sub { position: absolute; top: 0; width: 72px; height: 24px; font-size: 12px; }
.body { position: absolute; left: 232px; top: 96px; width: 300px; height: 142px; }
.setrow { position: absolute; left: 0; width: 300px; height: 50px; }
.sl-n { font-size: 13px; line-height: 16px; color: var(--g6); }
.sl-v { position: absolute; right: 0; top: 0; font-size: 26px; line-height: 28px; cursor: pointer; }
.sl { position: absolute; left: 0; top: 20px; }
.pid { position: absolute; left: 0; top: 54px; width: 300px; height: 34px; }
.pid-hd { position: relative; width: 300px; height: 15px; font-size: 11px; line-height: 15px; color: var(--g5); }
.pid-l { position: absolute; left: 0; top: 0; }
.pid-r { position: absolute; right: 0; top: 0; }
.pid-bar { position: absolute; left: 0; top: 18px; width: 300px; height: 12px; }
.pid-t { position: absolute; top: 0; width: 13px; height: 12px; background: var(--g1); }
.pid-t.dt-on { background: var(--o4); }
.pid-t.dt-wait { background: var(--c3); }
.pid-t.dt-cap { background: #4a3a1c; }
.fan { position: absolute; left: 0; top: 94px; width: 92px; height: 26px; font-size: 11px; }
.guard { position: absolute; left: 94px; top: 94px; width: 92px; height: 26px; font-size: 11px; }
.hold-stat { position: absolute; left: 188px; top: 94px; width: 112px; height: 26px; background: var(--g1); border-radius: 0 13px 13px 0; padding: 0 10px 0 6px; font-size: 11px; line-height: 26px; color: var(--g6); text-align: right; white-space: nowrap; overflow: hidden; }
.relay { position: absolute; top: 6px; width: 146px; height: 56px; font-size: 18px; }
.r1 { left: 0; }
.r2 { left: 150px; }

.tk { position: absolute; top: 0; width: 146px; height: 28px; font-size: 13px; }
.k1 { left: 0; }
.k2 { left: 150px; }
.tmin { position: absolute; top: 34px; width: 56px; height: 26px; font-size: 14px; }
.tkey { left: 240px; width: 60px; font-size: 12px; }
.tset { position: absolute; left: 0; top: 66px; width: 300px; height: 32px; font-size: 15px; }
.after { position: absolute; left: 0; top: 102px; width: 300px; height: 26px; font-size: 13px; }
.tm-on { position: absolute; left: 0; top: 0; width: 300px; height: 98px; }
.tm-left { font-size: 34px; line-height: 38px; }
.tm-k { display: block; font-size: 14px; color: var(--g6); }
.tm-x { position: absolute; left: 160px; top: 4px; width: 140px; height: 36px; }
.note { position: absolute; left: 0; top: 128px; font-size: 11px; line-height: 11px; color: var(--g5); }
.big-note { top: 4px; font-size: 14px; }

.plan { position: absolute; left: 0; width: 300px; height: 26px; background: var(--g1); }
.pl-t { position: absolute; left: 8px; top: 2px; font-size: 18px; line-height: 22px; color: var(--g6); }
.pl-v { position: absolute; left: 70px; top: 2px; font-size: 18px; line-height: 22px; }
.pl-d { position: absolute; left: 120px; top: 2px; width: 62px; height: 22px; font-size: 12px; }
.pl-o { position: absolute; left: 186px; top: 2px; width: 50px; height: 22px; font-size: 12px; }
.pl-x { position: absolute; left: 240px; top: 0; width: 60px; height: 26px; }
.pl-add { position: absolute; left: 0; top: 92px; width: 300px; height: 24px; font-size: 13px; }
.pl-note { left: 0; top: 120px; width: 300px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
