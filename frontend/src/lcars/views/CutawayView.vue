<template>
  <div ref="host" class="section-host" />
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { defaultView, mountCutaway } from '../cutaway/instrument'
import { isFan } from '../cutaway/plate'
import { useCutawayTelemetry, type CutawayId } from '../cutawayTelemetry'
import { demo } from '../demo'
import { play } from '../sfx'
import { stage } from '../stage'
import '../cutaway/instrument.css'

const host = ref<HTMLElement>()
const readings = useCutawayTelemetry()
const { locale } = useI18n()
const router = useRouter()
const view = defaultView()
let display: ReturnType<typeof mountCutaway> | undefined

function back() {
  const previous = router.options.history.state.back
  if (typeof previous === 'string' && /^\/(home|control)(\?|$)/.test(previous)) router.back()
  else router.replace('/home')
}

function panel(id: CutawayId) {
  const m = isFan(id) ? 'fans' : id === 'chamber' ? 'chamber' : 'thermal'
  router.replace({ path: '/control', query: { m } })
}

function mount() {
  if (!host.value) return
  const focused = host.value.contains(document.activeElement) || document.activeElement === document.body
  display?.destroy()
  display = mountCutaway(host.value, {
    width: stage.w * 3, lang: locale.value, demo: demo.on, embedded: true,
    onBack: back, onPanel: panel, onTap: () => play('press'),
  }, view)
  display.update(readings.value)
  if (focused) display.focus()
}

onMounted(mount)
watch([() => stage.w, locale, () => demo.on], mount)
watch(readings, next => display?.update(next))
onBeforeUnmount(() => display?.destroy())
</script>

<style scoped>
.section-host { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }
</style>
