<template>
  <!-- A setting row: name on a dark bar, state in a capsule end-cap that flips instantly. -->
  <div class="tg" :class="{ compact }" role="switch" tabindex="0" :aria-checked="on" :aria-label="label" :aria-disabled="disabled || undefined" @click="press" @keydown.enter.prevent="press" @keydown.space.prevent="press">
    <span class="tg-bar">
      <span class="tg-l">{{ label }}</span>
      <span v-if="sub" class="tg-s">{{ sub }}</span>
    </span>
    <span ref="cap" class="tg-cap" :class="{ on }">{{ on ? t('x.on') : t('x.off') }}</span>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { clearHit, hit } from '../ambient'
import { applyOptical, trackOptical } from '../optical'
import { play } from '../sfx'

const props = defineProps<{ on: boolean, label: string, sub?: string, disabled?: boolean, compact?: boolean }>()
const emit = defineEmits<{ (e: 'toggle', value: boolean): void }>()
const cap = ref<HTMLElement | null>(null)
const { t, locale } = useI18n()

// the state word sits centred in the capsule end: centre it by its blurred ink mass
const optical = () => applyOptical(cap.value)
let untrack: (() => void) | null = null
onMounted(() => {
  optical()
  untrack = trackOptical(optical)
})
onBeforeUnmount(() => {
  clearHit(cap.value)
  untrack?.()
})
watch(() => [props.on, locale.value], () => nextTick(optical))

const press = (e: Event) => {
  if (props.disabled) return
  // by finger the shell has flashed the cap on pointerdown already; by keyboard flash here
  if (e instanceof KeyboardEvent || (e as MouseEvent).detail === 0) hit(cap.value)
  play(props.on ? 'toggleOff' : 'toggleOn')
  emit('toggle', !props.on)
}
</script>

<style scoped>
.tg { position: relative; height: 34px; cursor: pointer; outline: none; }
.tg::after { content: ''; position: absolute; left: 0; right: 0; top: -2px; bottom: -2px; }
.tg-bar { position: absolute; left: 0; top: 0; right: 76px; height: 34px; background: var(--g1); padding: 3px 8px; }
.tg-l { display: block; font-size: 14px; line-height: 15px; color: var(--g6); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tg-s { display: block; font-size: 10px; line-height: 12px; color: var(--g5); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tg-cap {
  position: absolute;
  right: 0;
  top: 0;
  width: 72px;
  height: 34px;
  border-radius: 0 17px 17px 0;
  background: var(--g2);
  color: var(--g5);
  font-size: 14px;
  font-weight: 600;
  line-height: 34px;
  text-align: center;
}
.tg-cap.on { background: var(--c3); color: #000; }
.tg-cap::after {
  content: '';
  position: absolute;
  left: 4px;
  top: 6px;
  width: 3px;
  height: 22px;
  background: currentColor;
  transform: scaleY(.25);
  transition: transform .14s steps(3, end);
}
.tg-cap.on::after { transform: scaleY(1); }
.tg[aria-disabled=true] { cursor: default; }
.tg[aria-disabled=true] .tg-cap { background: var(--g1); color: var(--g5); }
.compact .tg-bar { right: 54px; }
.compact .tg-cap { width: 50px; }
</style>
