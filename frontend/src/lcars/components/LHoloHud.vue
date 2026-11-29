<template>
  <!-- While a hologram is turned or zoomed by hand: the zoom, and a pill back to the page's
       view (a double tap on the hologram does the same; it also goes back by itself). -->
  <div v-if="ui.engaged" class="hh" :class="corner" @pointerdown.stop>
    <span class="hh-br"></span>
    <span class="hh-z num">×{{ ui.zoom.toFixed(1) }}</span>
    <button type="button" class="hh-b" :aria-label="t('x.al_reset')" @click.stop="home">{{ t('x.al_reset') }}</button>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { play } from '../sfx'

const props = withDefaults(defineProps<{
  ui: { engaged: boolean, zoom: number }
  corner?: 'tr' | 'tl' | 'br' | 'bl'
}>(), { corner: 'tr' })
const emit = defineEmits<{ (e: 'home'): void }>()
const { t } = useI18n()
const home = () => {
  play('key')
  emit('home')
}
void props
</script>

<style scoped>
.hh { position: absolute; z-index: 4; height: 20px; display: flex; align-items: center; pointer-events: auto; animation: hh-in .24s steps(3, end); }
.hh.tr { right: 2px; top: 2px; }
.hh.tl { left: 2px; top: 2px; }
.hh.br { right: 2px; bottom: 2px; }
.hh.bl { left: 2px; bottom: 2px; }
.hh-br { width: 5px; height: 14px; border: 1.4px solid var(--c4); border-right: 0; margin-right: 3px; }
.hh-z { font-size: 13px; color: var(--c5); margin-right: 5px; min-width: 30px; }
.hh-b {
  position: relative;
  height: 20px;
  padding: 0 10px;
  border: 0;
  border-radius: 10px;
  background: var(--c3);
  color: #000;
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  cursor: pointer;
}
/* the touch target is 38 px tall, the pill itself stays small */
.hh-b::after { content: ''; position: absolute; left: -6px; right: -6px; top: -9px; bottom: -9px; }
.hh-b:active { background: var(--c5); }
@keyframes hh-in { from { opacity: 0; } to { opacity: 1; } }
</style>
