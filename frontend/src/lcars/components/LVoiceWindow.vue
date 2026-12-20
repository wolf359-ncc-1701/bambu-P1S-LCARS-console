<template>
  <!-- A separate open-ended instrument. Both rails grow out of the left stem. -->
  <section class="voice-window" :data-phase="frame.phase" :style="surface" :aria-label="t('x.v_cmd')">
    <div class="glass" aria-hidden="true"></div>
    <svg class="outline" :width="width" height="108" aria-hidden="true">
      <path :d="rim" stroke="var(--ink)" stroke-width="2.5" fill="none" />
    </svg>
    <svg class="rails" :width="width" height="108" aria-hidden="true">
      <path :d="upper" fill="var(--g4)" />
      <path :d="lower" fill="var(--g3)" />
      <!-- The acknowledgement starts the counterclockwise sweep at the top
           right. Keep the result legible after the stroke has disappeared. -->
      <path class="fillet" :d="inset" pathLength="100" fill="none" stroke="var(--ink)" stroke-width="1.1" />
      <rect x="0" y="47" width="62" height="15" fill="var(--ink)" />
      <rect x="6" y="51" width="4" height="4" fill="#000" />
      <rect x="12" y="51" width="4" height="4" fill="#000" />
      <rect x="137" width="46" height="6" fill="var(--g2)" />
      <rect x="186" :width="width-211" height="6" fill="var(--g4)" />
      <rect :x="width-22" width="22" height="6" fill="var(--ink)" />
      <rect x="159" y="102" :width="width-235" height="6" fill="var(--g2)" />
      <rect :x="width-73" y="102" width="54" height="6" fill="var(--edge)" />
      <rect :x="width-16" y="102" width="16" height="6" fill="var(--g4)" />
      <g v-if="linked" class="resolving">
        <rect v-for="i in 7" :key="i" :x="width-69+(i-1)*10" y="17" width="7" height="8"
          :style="{ animationDelay: (i-1) * 94 + 'ms' }" />
      </g>
      <g v-else-if="frame.steps > 1" class="sequence">
        <rect v-for="i in frame.steps" :key="i" :x="width-69+(i-1)*(64/frame.steps)" y="17"
          :width="(64/frame.steps)-3" height="8" :fill="i <= frame.step ? 'var(--ink)' : 'var(--g2)'" />
      </g>
      <g v-else class="meter">
        <rect v-for="i in 12" :key="i" :x="width-68+(i-1)*5.5" y="17" width="4" height="8"
          :fill="i <= frame.level ? 'var(--ink)' : 'var(--g2)'" />
      </g>
    </svg>
    <div class="comm">COMPUTER</div>
    <div class="rx">{{ signal }}</div>
    <div class="status">{{ status }}</div>
    <div class="name ell">
      {{ t(frame.viaModel ? 'x.v_model_path' : 'x.v_cmd') }}
      <span v-if="frame.steps > 1"> · {{ t('x.v_step') }} {{ frame.step }} / {{ frame.steps }}</span>
    </div>
    <div class="caption" :class="{ placeholder: !frame.text, long }" dir="auto">
      <span>{{ caption }}<i v-if="receiving" aria-hidden="true"></i></span>
    </div>
    <div class="outcome body-t" :class="{ small: size(line) > 19 }" role="status" aria-atomic="true">
      <span>{{ line }}</span>
    </div>
    <button v-if="linked" type="button"
      class="cancel" :aria-label="t('x.cancel')" @click="cancelVoice" />
  </section>
</template>

<script setup lang="ts">
import { isPrinterAction } from '../voice/printerProtocol'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { elbow } from '../geom'
import { stage } from '../stage'
import { cancelVoice, phrase, type Step, type voiceWindow } from '../voice/bridge'

const props = defineProps<{ frame: typeof voiceWindow }>()
const { t, locale } = useI18n()
const width = computed(() => 418 + Math.min(96, Math.round(stage.wing * .6)))
const surface = computed(() => ({
  width: width.value + 'px',
  '--glow': String(.28 + props.frame.level * .06),
}))
const upper = elbow({ x: 0, y: 0, w: 134, h: 45, stem: 62, bar: 6, R: 25, r: 12 })
const lower = elbow({ x: 0, y: 64, w: 156, h: 44, stem: 62, bar: 6, R: 25, r: 12, corner: 'bl' })
const rim = computed(() => `M${width.value} -.6H25A25.6 25.6 0 0 0 -.6 25V83A25.6 25.6 0 0 0 25 108.6H${width.value}`)
const inset = computed(() => `M${width.value} 9.5H76A10.5 10.5 0 0 0 65.5 20V88A10.5 10.5 0 0 0 76 98.5H${width.value}`)

const linked = computed(() => props.frame.phase === 'checking' || props.frame.dictating)
const receiving = computed(() => props.frame.phase === 'listening' && !props.frame.dictating)
const negative = computed(() => ['failed', 'unknown', 'timeout', 'cancel'].includes(props.frame.phase))
const signal = computed(() => receiving.value ? 'RX' : linked.value ? 'LINK'
  : negative.value ? 'NACK' : props.frame.phase === 'working' ? 'TX' : 'ACK')
const status = computed(() => {
  if (props.frame.dictating) return t('x.v_dictating')
  switch (props.frame.phase) {
    case 'failed': case 'unknown': case 'timeout': return t('x.v_pr_no')
    case 'ok': return props.frame.command && isPrinterAction(props.frame.command) ? t('x.v_pr_done') : t('x.v_ok')
    default: return t('x.v_' + props.frame.phase)
  }
})
// Keep the most recent words in view as a long phrase is revised by the decoder.
const size = (text: string) => Array.from(text).reduce((n, c) => n + (c.charCodeAt(0) < 256 ? .48 : 1), 0)
const caption = computed(() => {
  const { text, phase } = props.frame
  if (!text) return t(phase === 'listening' ? 'x.v_say' : 'x.v_cmd')
  const limit = Math.floor((width.value - 104) / 16) * 2
  if (size(text) <= limit) return text
  let rest = Array.from(text)
  while (rest.length && size(rest.join('')) > limit - 1) rest = rest.slice(1)
  return '…' + rest.join('')
})
const long = computed(() => size(caption.value) > (width.value - 105) / 22)
const stepLabel = ({ id, value, detail }: Step & { detail?: string }) => {
  // Never show the example's number as the requested or measured value.
  if (isPrinterAction(id)) return detail || t('x.v_pr_check')
  if (id === 'chamberSet') return detail || t('x.v_ch_target') + '  ·  ' + (value ?? 0) / 10 + '°C'
  if (id === 'chamberStopIn') return detail || t('x.v_ch_delay') + '  ·  ' + value + ' MIN'
  const label = id === 'findFile' ? t('x.v_file_search')
    : id === 'brightnessLevel' ? t('x.v_level_b') : id === 'volumeLevel' ? t('x.v_level_v')
    : id === 'wakeLevel' ? t('x.v_sensitivity') : id === 'pick' ? t('x.v_pick') : phrase(id, locale.value)
  const amount = value == null ? '' : id === 'pick' ? String(value) : value + '%'
  return [label, detail || amount].filter(Boolean).join('  ·  ')
}
const line = computed(() => {
  const { phase, command, value, detail, text } = props.frame
  if (props.frame.dictating) return 'MiMo  ·  ' + t('x.v_audio_cancel')
  if (phase === 'checking') return t('x.v_trial')
  if (props.frame.error) return t('x.vm_' + props.frame.error)
  if (phase === 'unknown') {
    if (/风[扇尚上]|(?:部件|辅助|[仓舱]内)封[上赏]|排风|fan/i.test(text)) return t('x.v_try_fan')
    if (/热床|这个?床|喷[嘴头]|热端|[仓舱]温|度数|°|nozzle|bed|chamber/i.test(text)) return t('x.v_try_heat')
    if (/打印速度|调速|speed/i.test(text)) return t('x.v_try_speed')
    if (/料槽|进料|退料|耗材|ams|slot/i.test(text)) return t('x.v_try_tray')
    return t('x.v_retry_hint')
  }
  if (phase === 'listening') return t(text ? 'x.v_heard' : 'x.v_wait')
  if (phase === 'failed') return detail || t('x.v_unavailable_action')
  if ((phase === 'working' || phase === 'ok') && command) {
    const current = stepLabel({ id: command, value, detail })
    const all = [...props.frame.completed.map(stepLabel), current].join('  /  ')
    return size(all) < (width.value - 105) / 13 ? all : current
  }
  return t('x.v_' + phase)
})
</script>

<style scoped>
.voice-window {
  --ink: var(--c4); --edge: var(--c2);
  position: absolute; top: 76px; right: 0; height: 108px; z-index: 9;
  border-radius: 25px 0 0 25px; pointer-events: auto; text-transform: uppercase;
}
.glass {
  position: absolute; top: 0; left: 0; bottom: 0; right: 0; border-radius: inherit; background: rgba(0, 4, 9, .94);
}
@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .glass {
    background: rgba(0, 5, 10, .66);
    -webkit-backdrop-filter: blur(9px) saturate(.75);
    backdrop-filter: blur(9px) saturate(.75);
  }
}
.outline {
  position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none;
  filter: blur(1.6px); opacity: var(--glow); transition: opacity .095s linear;
}
.fillet { opacity: .84; }
/* Native playback of computerbeep_55 and the OK event are issued together.
   Sweep through the left bend on the pitch change, independent of text dwell. */
.voice-window[data-phase=ok] .fillet {
  stroke-dasharray: 100 100;
  animation: erase-arc 600ms linear both;
}
.voice-window[data-phase=working] { --ink: var(--y4); --edge: #8f6a2a; }
.voice-window[data-phase=checking] { --ink: var(--c5); --edge: var(--g4); }
.resolving rect { fill: var(--c5); animation: cascade 1.08s ease-in-out infinite; }
@keyframes cascade { 0%, 70%, 100% { opacity: .22; } 24%, 34% { opacity: 1; } }
.cancel { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; background: transparent; border-radius: inherit; }
.cancel:focus-visible { outline: 1px solid var(--ink); }
.voice-window[data-phase=ok] { --ink: var(--c5); --edge: var(--c3); }
.voice-window[data-phase=failed], .voice-window[data-phase=unknown], .voice-window[data-phase=timeout] {
  --ink: var(--o4); --edge: var(--o2);
}
.voice-window[data-phase=cancel] { --ink: var(--g5); --edge: var(--g3); }
.rails, .comm, .rx, .status, .name, .caption, .outcome { position: absolute; }
.rails { top: 0; left: 0; }
.comm, .rx, .status { width: 56px; text-align: right; color: #000; }
.comm { top: 23px; font-size: 12px; }
.rx { top: 48px; line-height: 13px; font-size: 11px; font-weight: 700; letter-spacing: .05em; }
.status { top: 68px; font-size: 12px; line-height: 17px; color: #fff; }
:lang(en) .status { font-size: 10px; }
.name { left: 80px; right: 82px; top: 14px; color: var(--o4); font-size: 11px; letter-spacing: .09em; line-height: 14px; }
.caption, .outcome { left: 80px; right: 12px; display: flex; align-items: center; overflow: hidden; }
.caption { top: 29px; height: 41px; line-height: 25px; font-family: var(--lfont); font-size: 22px; text-transform: none; color: #f5f7ff; }
.caption.placeholder { font-family: var(--lfont-body); color: var(--g5); font-size: 19px; }
.caption.long { font-size: 16px; line-height: 19px; }
.caption span { overflow-wrap: anywhere; }
.caption i { display: inline-block; height: .87em; width: 4px; margin-left: 4px; vertical-align: -.04em; background: var(--ink); animation: caret .9s steps(2) infinite; }
.outcome { height: 23px; top: 71px; font-size: 15px; color: var(--ink); border-top: 1px solid var(--c1); }
.outcome.small { font-size: 12px; }
.outcome span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
@keyframes caret { 50% { opacity: .25; } }
.vox-enter-active { animation: from-right .245s cubic-bezier(.18,.8,.24,1) both; }
.vox-enter-active .caption, .vox-enter-active .outcome { animation: appear .115s ease-out .085s both; }
.vox-leave-active { animation: from-right .22s cubic-bezier(.18,.8,.45,1) reverse both; }
@keyframes from-right { from { transform: translateX(calc(100% + 8px)); } to { transform: translateX(0); } }
@keyframes erase-arc { from { stroke-dashoffset: 0; } to { stroke-dashoffset: -100; } }
@keyframes appear { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  .vox-enter-active, .vox-leave-active, .vox-enter-active .caption, .vox-enter-active .outcome, .caption i,
  .voice-window[data-phase=ok] .fillet, .resolving rect { animation: none; }
  .outline { transition: none; opacity: .4; }
}
</style>
