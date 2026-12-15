<template>
  <section class="vox" :aria-label="t('x.v_cmd')">
    <div class="vx-head" :class="{ hearing, fault }">
      <span class="vx-pips" aria-hidden="true"><i v-for="i in 7" :key="i" :style="{ animationDelay: i * -0.07 + 's' }" /></span>
      <span class="vx-id">{{ t('x.v_wake_words') }}</span>
      <span v-if="computer.enabled && computer.state === 'ready'" class="vx-kind ell">{{ t(computer.transcribing ? 'x.v_on_device' : 'x.v_fixed') }}</span>
      <span role="status" class="vx-state ell">{{ t('x.v_' + computer.state) }}</span>
    </div>
    <div class="vx-row">
      <LToggle compact :on="computer.enabled" :label="t('x.v_mic')" :disabled="locked && !computer.enabled" @toggle="configureVoice({ enabled: $event })" />
      <LToggle compact :on="computer.cues" :label="t('x.v_cues')" :disabled="locked" @toggle="configureVoice({ cues: $event })" />
    </div>
    <div class="vx-row">
      <LToggle compact :on="computer.replies" :label="t('x.v_reply')" :disabled="locked" @toggle="configureVoice({ replies: $event })" />
      <LToggle compact :on="computer.readouts" :label="t('x.v_data')" :disabled="locked || !computer.replies" @toggle="configureVoice({ readouts: $event })" />
    </div>
    <div class="vx-note ell">{{ t(computer.readouts ? 'x.v_numbers' : 'x.v_local') }}</div>
    <div class="vx-guide">
      <span class="vx-rule"></span>
      <span>{{ t('x.v_examples') }}</span>
      <span class="num">{{ String(page + 1).padStart(2, '0') }} / {{ groups }}</span>
      <LBtn class="vx-step" shape="pl" tone="g3" :label="t('x.v_prev')" @press="next(-1)" />
      <LBtn class="vx-step" shape="pr" tone="c2" :label="t('x.v_next')" @press="next(1)" />
    </div>
    <div class="vx-examples">
      <div v-for="key in examples" :key="key" class="vx-example">
        <span class="ell">{{ phrase(key, locale) }}</span>
        <span class="vx-alt ell">{{ phrase(key, locale === 'en' ? 'zh' : 'en') }}</span>
      </div>
    </div>
    <div class="vx-note ell">{{ t('x.v_hint') }}</div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { commandIds, computer, configureVoice, phrase } from '../voice/bridge'
import { demo } from '../demo'
import LBtn from './LBtn.vue'
import LToggle from './LToggle.vue'

const { locale, t } = useI18n()
const page = ref(0)
const groups = Math.ceil(commandIds.length / 4)
const examples = computed(() => commandIds.slice(page.value * 4, page.value * 4 + 4))
const next = (by: number) => { page.value = (page.value + groups + by) % groups }
const hearing = computed(() => computer.state === 'listening')
const fault = computed(() => ['error', 'denied'].includes(computer.state))
const locked = computed(() => demo.on || ['unavailable', 'permission', 'starting', 'working'].includes(computer.state))
</script>

<style scoped>
.vox { position: absolute; top: 36px; left: 0; right: 0; height: 232px; }
.vx-head { display: flex; align-items: center; height: 24px; margin-bottom: 4px; color: var(--c4); }
.vx-id { font-size: 17px; letter-spacing: .06em; line-height: 20px; margin-left: 7px; }
.vx-state { margin-left: auto; font-size: 14px; text-align: right; }
.vx-kind { margin-left: 12px; font-size: 11px; color: var(--g5); }
.fault { color: var(--o4); }
.hearing { color: var(--y4); }
.vx-pips { display: flex; align-items: center; height: 18px; }
.vx-pips i { width: 4px; margin-right: 2px; height: 6px; background: currentColor; }
.vx-pips i:nth-child(even) { height: 12px; }
.vx-pips i:nth-child(4) { height: 18px; }
.hearing .vx-pips i { animation: vx .45s ease-in-out alternate infinite; }
@keyframes vx { to { transform: scaleY(.25); } }
.vx-row, .vx-examples { display: grid; grid-template-columns: 1fr 1fr; grid-gap: 4px; }
.vx-row { height: 34px; margin-bottom: 4px; }
.vx-note { height: 16px; line-height: 16px; font-size: 12px; color: var(--g5); text-transform: none; }
.vx-guide { display: flex; align-items: center; height: 32px; font-size: 12px; color: var(--o5); }
.vx-rule { flex: 1; height: 6px; background: var(--fb); margin-right: 6px; }
.vx-guide .num { margin: 0 8px; }
.vx-step { width: 69px; height: 28px; font-size: 12px; margin-left: 2px; }
.vx-examples { margin: 2px 0; grid-row-gap: 3px; }
.vx-example { display: flex; align-items: baseline; justify-content: space-between; min-width: 0; height: 27px; line-height: 25px; font-size: 14px; color: var(--g6); border-left: 5px solid var(--c2); padding: 0 5px; background: var(--g1); }
.vx-example:nth-child(even) { border-color: var(--o3); }
.vx-alt { color: var(--g5); font-size: 11px; margin-left: 4px; }
</style>
