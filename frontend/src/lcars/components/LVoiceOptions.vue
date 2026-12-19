<template>
  <aside class="options" :style="{ width: (532 + stage.wing) + 'px' }" :aria-label="t('x.v_numbers_title')">
    <svg width="100%" height="134" focusable="false" aria-hidden="true">
      <path :d="top" fill="var(--g4)" />
      <path :d="bottom" fill="var(--g3)" />
      <path d="M0 44H42V91H0Z" fill="var(--c3)" />
      <path d="M47 45V27Q47 11 63 11H122M47 89V107Q47 123 63 123H132"
        fill="none" stroke="var(--g4)" stroke-width="1" />
      <rect x="138" y="0" width="30" height="6" fill="var(--o4)" />
      <rect x="171" y="0" :width="width - 211" height="6" fill="var(--g3)" />
      <rect :x="width - 37" y="0" width="37" height="6" fill="var(--c4)" />
      <rect x="148" y="128" :width="width - 239" height="6" fill="var(--g2)" />
      <rect :x="width - 88" y="128" width="88" height="6" fill="var(--c3)" />
    </svg>
    <span class="index num">{{ String(numbers.page + 1).padStart(2, '0') }}<small>/ {{ String(numberPages).padStart(2, '0') }}</small></span>
    <header><span>{{ t('x.v_numbers_title') }}</span><i></i><span class="speak">{{ t('x.v_num_help') }}</span></header>
    <ol :key="numbers.page">
      <li v-for="(key, i) in numberedOptions" :key="key" :style="{ animationDelay: i * 24 + 'ms' }">
        <b class="num">{{ i + 1 }}</b><span class="ell">{{ phrase(key, locale) }}</span>
      </li>
    </ol>
    <footer>
      <div class="groups"><i v-for="i in numberPages" :key="i" :class="{ current: i === numbers.page + 1 }"></i></div>
      <LBtn shape="pl" tone="g3" :label="t('x.v_prev')" :disabled="numberPages < 2" @press="turnNumbers(-1)" />
      <LBtn tone="c2" :label="t('x.v_next')" :disabled="numberPages < 2" @press="turnNumbers(1)" />
      <LBtn shape="pr" tone="g3" :label="t('x.v_close_num')" @press="hideNumbers" />
    </footer>
  </aside>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { elbow } from '../geom'
import { stage } from '../stage'
import { computer, phrase } from '../voice/bridge'
import { hideNumbers, numberedOptions, numberPages, numbers, turnNumbers } from '../voice/context'
import LBtn from './LBtn.vue'

const { t, locale } = useI18n()
const width = computed(() => 532 + stage.wing)
const top = elbow({ x: 0, y: 0, w: 135, h: 41, stem: 42, bar: 6, R: 24, r: 12 })
const bottom = elbow({ x: 0, y: 94, w: 145, h: 40, stem: 42, bar: 6, R: 24, r: 12, corner: 'bl' })
let timer: number | undefined
watch(() => [numbers.revision, computer.state], () => {
  window.clearTimeout(timer)
  if (computer.state === 'ready') timer = window.setTimeout(hideNumbers, 18_000)
}, { immediate: true })
onBeforeUnmount(() => window.clearTimeout(timer))
</script>

<style scoped>
.options {
  position: absolute; top: 194px; height: 134px; right: 0; z-index: 9; background: rgba(0, 3, 8, .965);
  box-shadow: 0 0 0 3px #000; border-radius: 24px 0 0 24px; overflow: hidden;
  animation: dock .21s cubic-bezier(.22,.7,.2,1) both;
}
.index { position: absolute; top: 49px; left: 0; width: 36px; line-height: 20px; font-size: 20px; text-align: right; color: #000; }
.index small { display: block; font-size: 12px; line-height: 14px; }
header, footer, ol { position: absolute; left: 60px; right: 10px; display: flex; align-items: center; }
header { top: 12px; height: 18px; color: var(--c5); font-size: 13px; }
header i { flex: 1; height: 3px; margin: 0 9px; background: var(--g2); }
.speak { color: var(--o5); }
ol { top: 34px; margin: 0; padding: 0; list-style: none; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-gap: 4px 8px; }
li { display: flex; align-items: center; height: 25px; min-width: 0; font-size: 14px; line-height: 23px; color: var(--g6); animation: option-in .115s ease-out both; }
li b { flex: none; min-width: 28px; color: #000; background: var(--c4); text-align: right; padding-right: 5px; margin-right: 7px; }
li:nth-child(n+4) b { background: var(--c3); }
footer { top: 93px; height: 29px; }
.groups { flex: 1; display: flex; align-items: center; }
.groups i { display: block; width: 10px; height: 10px; margin-right: 3px; background: var(--g2); }
.groups .current { background: var(--o4); width: 22px; }
footer :deep(.lb) { margin-left: 3px; width: 98px; height: 28px; font-size: 13px; }
@keyframes dock { from { transform: translateX(72px); opacity: 0; } }
@keyframes option-in { from { opacity: .3; transform: translateX(9px); } }
@media (prefers-reduced-motion: reduce) { .options, li { animation: none; } }
</style>
