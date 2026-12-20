<template>
  <section class="vox" :aria-label="t('x.v_cmd')">
    <div class="vx-head" :class="{ hearing, fault }">
      <span class="vx-pips" aria-hidden="true">
        <i v-for="i in 7" :key="i" :class="{ lit: hearing && voiceWindow.level >= (i - 1) * 2 }" />
      </span>
      <span class="vx-id">{{ t('x.v_wake_words') }}</span>
      <span v-if="computer.enabled && computer.state === 'ready'" class="vx-kind ell">{{ t(!computer.transcribing ? 'x.v_fixed' : model.config.dictation ? 'x.v_audio_toggle' : 'x.v_on_device') }}</span>
      <span role="status" class="vx-state ell">{{ t(voiceWindow.dictating ? 'x.v_dictating' : computer.following ? 'x.v_continue' : 'x.v_' + computer.state) }}</span>
    </div>
    <div class="vx-nav">
      <div class="vx-tabs">
        <LBtn v-for="(key, i) in tabs" :key="key" :label="t('x.v_' + key + '_tab')" tone="g2" :active="tab === key"
          :shape="i === 0 ? 'pl' : i === 2 ? 'pr' : ''" @press="tab = key" />
      </div>
      <LToggle compact :on="computer.continuous" :label="t('x.v_follow')" :disabled="locked || !computer.canFollow"
        @toggle="setContinuous" />
    </div>
    <div v-if="tab === 'listen'" class="vx-page">
      <div class="vx-row">
        <LToggle compact :on="computer.enabled" :label="t('x.v_mic')" :disabled="locked && !computer.enabled" @toggle="configureVoice({ enabled: $event })" />
        <LToggle compact :on="computer.cues" :label="t('x.v_cues')" :disabled="locked" @toggle="configureVoice({ cues: $event })" />
      </div>
      <div class="vx-row">
        <LToggle compact :on="computer.replies" :label="t('x.v_reply')" :disabled="locked" @toggle="configureVoice({ replies: $event })" />
        <LToggle compact :on="computer.readouts" :label="t('x.v_data')" :disabled="locked || !computer.replies" @toggle="configureVoice({ readouts: $event })" />
      </div>
      <div class="vx-sensitivity">
        <span class="vx-label">{{ t('x.v_sensitivity') }}</span>
        <LSlider :value="level" :target="level" :max="100" :step="5" :n="20" :w="212 + stage.wing"
          :h="22" :reach="5" unit="%" :disabled="sensitivityLocked" :aria="t('x.v_sensitivity')"
          @commit="setWakeSensitivity">
          <template #default="{ shown, dragging }">
            <span class="num vx-value" :class="{ preview: dragging }">{{ computer.wakeSensitivity == null ? '—' : shown + '%' }}</span>
          </template>
        </LSlider>
        <LBtn class="vx-default" shape="pr" tone="g3" :label="t('x.v_default')"
          :disabled="sensitivityLocked || level === DEFAULT_WAKE_SENSITIVITY" @press="setWakeSensitivity(DEFAULT_WAKE_SENSITIVITY)" />
      </div>
      <div class="vx-tips">
        <div class="vx-line ell">{{ t(computer.continuous ? 'x.v_follow_hint' : 'x.v_hint') }}</div>
        <div class="vx-note ell">{{ t('x.v_demo_hint') }}</div>
        <div class="vx-note ell">{{ t(model.config.dictation ? 'x.v_audio_note' : computer.readouts ? 'x.v_numbers' : model.config.enabled ? 'x.v_model_ok' : 'x.v_plan_hint') }}</div>
      </div>
    </div>
    <div v-else-if="tab === 'commands'" class="vx-page">
      <div class="vx-guide">
        <span>{{ t('x.v_examples') }}</span>
        <span class="num">{{ String(page + 1).padStart(2, '0') }} / {{ groups }}</span>
        <span class="vx-rule"></span>
        <LBtn class="vx-step" shape="pl" tone="g3" :label="t('x.v_prev')" @press="next(-1)" />
        <LBtn class="vx-step" shape="pr" tone="c2" :label="t('x.v_next')" @press="next(1)" />
      </div>
      <div :key="page" class="vx-examples">
        <div v-for="key in examples" :key="key" class="vx-example">
          <span class="ell" :class="{ compact: locale === 'en' && !stage.wing && phrase(key, locale).length > 32 }">{{ phrase(key, locale) }}</span>
          <span class="vx-alt ell">{{ phrase(key, locale === 'en' ? 'zh' : 'en') }}</span>
        </div>
      </div>
      <div class="vx-note ell">{{ t('x.v_guide_hint') }}</div>
    </div>
    <LVoiceModel v-else class="vx-page" :locked="locked" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { commandIds, computer, configureVoice, DEFAULT_WAKE_SENSITIVITY, phrase, setContinuous, setWakeSensitivity,
  voiceWindow, type Command } from '../voice/bridge'
import { useVoiceSurface } from '../voice/context'
import { model } from '../voice/model'
import { stage } from '../stage'
import { demo } from '../demo'
import LBtn from './LBtn.vue'
import LSlider from './LSlider.vue'
import LToggle from './LToggle.vue'
import LVoiceModel from './LVoiceModel.vue'

const { locale, t } = useI18n()
const route = useRoute()
const tabs = ['listen', 'commands', 'model'] as const
const tab = ref<typeof tabs[number]>('listen')
const page = ref(0)
const top: Command[] = ['nozzleSet', 'bedSet', 'chamberSet', 'auxFanSet', 'speedSet', 'pausePrint', 'resumePrint', 'materialStatus']
const entries = [...top, ...commandIds.filter(key => !top.includes(key))]
const groups = Math.ceil(entries.length / 8)
const examples = computed(() => entries.slice(page.value * 8, page.value * 8 + 8))
const next = (by: number) => { page.value = (page.value + groups + by) % groups }
const hearing = computed(() => computer.state === 'listening')
const fault = computed(() => ['error', 'denied'].includes(computer.state))
const locked = computed(() => demo.on || !['off', 'ready', 'denied', 'error'].includes(computer.state))
const level = computed(() => computer.wakeSensitivity ?? DEFAULT_WAKE_SENSITIVITY)
const sensitivityLocked = computed(() => locked.value || computer.wakeSensitivity == null)

watch(() => route.query.turn, () => {
  const target = route.query.v
  if (target === 'commands' || target === 'model' || target === 'voice') {
    tab.value = target === 'voice' ? 'listen' : target
    page.value = 0
  }
}, { immediate: true })
useVoiceSurface({
  name: 'voice',
  handle(id) {
    if (id === 'goBack' || id === 'dismiss') {
      if (tab.value !== 'listen') { tab.value = 'listen'; return true }
      return
    }
    if (id === 'next' || id === 'previous' || id === 'pageDown' || id === 'pageUp' || id === 'first' || id === 'last') {
      const by = id === 'previous' || id === 'pageUp' ? -1 : 1
      if (id === 'next' || id === 'previous') {
        tab.value = tabs[(tabs.indexOf(tab.value) + tabs.length + by) % tabs.length]
        return true
      }
      if (tab.value !== 'commands') { tab.value = 'commands'; page.value = by > 0 ? 0 : groups - 1 }
      else if (id === 'first' || id === 'last') page.value = id === 'first' ? 0 : groups - 1
      else next(by)
      return { accepted: true, detail: (page.value + 1) + ' / ' + groups }
    }
  },
})
</script>

<style scoped>
.vox { position: absolute; top: 36px; left: 0; right: 0; height: 232px; }
.vx-head { display: flex; align-items: center; height: 20px; margin-bottom: 3px; color: var(--c4); }
.vx-nav { display: grid; grid-template-columns: 55% 1fr; column-gap: 8px; margin-bottom: 5px; }
.vx-tabs { display: flex; align-items: center; }
.vx-tabs > * { flex: 1; height: 30px; margin-right: 2px; font-size: 13px; }
.vx-page { animation: vx-acquire .18s ease-out both; }
@keyframes vx-acquire { from { opacity: .44; transform: translateX(5px); } }
@media (prefers-reduced-motion: reduce) { .vx-page { animation: none; } }
.vx-tips { display: grid; row-gap: 2px; margin-top: 5px; border-left: 5px solid var(--c2); padding-left: 8px; }
.vx-line { height: 18px; line-height: 18px; font-size: 14px; color: var(--c5); }
.vx-id { font-size: 17px; letter-spacing: .06em; line-height: 20px; margin-left: 7px; }
.vx-state { margin-left: auto; font-size: 14px; text-align: right; }
.vx-kind { margin-left: 12px; font-size: 11px; color: var(--g5); }
.fault { color: var(--o4); }
.hearing { color: var(--y4); }
.vx-pips { display: flex; align-items: center; height: 18px; }
.vx-pips i { width: 4px; margin-right: 2px; height: 6px; background: currentColor; }
.vx-pips i:nth-child(even) { height: 12px; }
.vx-pips i:nth-child(4) { height: 18px; }
.hearing .vx-pips i { opacity: .36; }
.hearing .vx-pips i.lit { opacity: 1; }
.vx-row, .vx-examples { display: grid; grid-template-columns: 1fr 1fr; grid-gap: 4px; }
.vx-row { height: 34px; margin-bottom: 4px; }
.vx-sensitivity { display: flex; align-items: center; height: 32px; }
.vx-label { width: 94px; font-size: 13px; color: var(--c4); }
.vx-value { position: absolute; left: 100%; top: 0; width: 46px; text-align: right; font-size: 16px; line-height: 22px; color: var(--o5); pointer-events: none; }
.vx-value.preview { color: var(--o6); }
.vx-default { margin-left: auto; width: 54px; height: 28px; font-size: 12px; }
.vx-default[disabled] { opacity: .65; }
.vx-note { height: 16px; line-height: 16px; font-size: 12px; color: var(--g5); text-transform: none; }
.vx-guide { display: flex; align-items: center; height: 32px; font-size: 12px; color: var(--o5); }
.vx-rule { flex: 1; height: 6px; background: var(--fb); margin: 0 6px; }
.vx-guide .num { margin: 0 8px; }
.vx-step { width: 69px; height: 28px; font-size: 12px; margin-left: 2px; }
.vx-examples { margin: 5px 0; min-height: 112px; grid-template-rows: repeat(4, 25px); grid-row-gap: 4px; }
/* Each language owns a full line. Long targets must not lose the final digits to an ellipsis. */
.vx-example { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: 14px 11px; align-items: center; min-width: 0; height: 25px; line-height: 14px; font-size: 13px; color: var(--g6); border-left: 5px solid var(--c2); padding: 0 5px; background: var(--g1); }
.vx-example:nth-child(even) { border-color: var(--o3); }
.vx-example .compact { font-size: 12px; }
.vx-alt { color: var(--g5); font-size: 10px; line-height: 10px; align-self: start; text-align: right; }
</style>
