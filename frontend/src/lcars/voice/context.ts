import { computed, nextTick, onBeforeUnmount, onMounted, reactive, shallowRef, watch } from 'vue'
import type { ActionResult, Command } from './bridge'

type SurfaceName = 'home' | 'camera' | 'files' | 'timelapse' | 'player' | 'ams' |
  'setting' | 'voice' | 'history' | 'alerts' | 'control'
export type Surface = {
  name: SurfaceName
  options: () => Command[]
  handle: (command: Command, index?: number) => boolean | ActionResult | undefined
  active?: () => boolean
  loading?: () => boolean
}
const rank: Record<SurfaceName, number> = {
  home: 1, files: 1, setting: 1, ams: 1, control: 1, alerts: 1,
  camera: 2, timelapse: 2, voice: 2, player: 3, history: 4,
}
const surfaces = shallowRef<Surface[]>([])
export const currentSurface = computed(() => surfaces.value.find(v => !v.active || v.active()))
export const numbers = reactive({ visible: false, page: 0, options: [] as Command[], revision: 0 })
export const PAGE_SIZE = 6
export const numberedOptions = computed(() => numbers.options.slice(numbers.page * PAGE_SIZE, (numbers.page + 1) * PAGE_SIZE))
export const numberPages = computed(() => Math.ceil(numbers.options.length / PAGE_SIZE))

export function hideNumbers() {
  const was = numbers.visible
  numbers.visible = false
  numbers.options = []
  numbers.page = 0
  return was
}
export function turnNumbers(by: number) {
  if (!numbers.visible || numberPages.value < 2) return false
  numbers.page = (numbers.page + numberPages.value + by) % numberPages.value
  numbers.revision++
  return true
}

// A small list of explicitly safe destinations. Never select or click arbitrary DOM nodes.
const globalOptions: Command[] = ['home', 'control', 'filament', 'files', 'alerts', 'settings',
  'briefing', 'progress', 'thermalReport', 'history', 'battery', 'voice', 'goBack', 'voiceGuide']
const allowed = new Set<Command>([...globalOptions, 'temperature', 'fans', 'chamber', 'speed', 'bed',
  'camera', 'cameraSmall', 'codeOpen', 'codeClose', 'live', 'snapshot', 'eta', 'layer', 'remaining', 'remainingLayers',
  'timelapses', 'recordPlay', 'recordPause', 'recordForward', 'recordBack', 'recordClose',
  'chartIn', 'chartOut', 'chartEarlier', 'chartLater', 'chartLatest', 'bedTrace', 'bedHide', 'ptcTrace', 'ptcHide',
  'historyHour', 'historySix', 'historyDay', 'historyWeek', 'nightWatch', 'diagnose', 'dismiss',
  'settingsDevice', 'settingsNetwork', 'settingsChamber', 'settingsSoftware', 'settingsDiagnostics',
  'settingsDisplay', 'settingsStandby', 'settingsModes', 'modelSettings', 'refreshView', 'first', 'last'])

export function showNumbers(brief: boolean) {
  const scene = currentSurface.value
  const options: Command[] = brief ? ['dismiss', 'eta', 'layer', 'thermalReport', 'remaining', 'battery']
    : scene?.options() ?? []
  const items = scene?.name === 'player' ? options : [...options, ...globalOptions]
  numbers.options = [...new Set(items.filter(item => allowed.has(item)))]
  numbers.page = 0
  numbers.visible = numbers.options.length > 0
  numbers.revision++
  return numbers.visible
}

export function registerSurface(surface: Surface) {
  surfaces.value = [surface, ...surfaces.value].sort((a, b) => rank[b.name] - rank[a.name])
  return () => {
    if (currentSurface.value === surface) hideNumbers()
    surfaces.value = surfaces.value.filter(item => item !== surface)
  }
}

// Let a routed file browser finish its initial read before completing its first ticket.
// This wait never selects a row. The next step must still obtain and claim a fresh permit.
export async function waitForList(expected: 'files' | 'timelapse', budget = 1300): Promise<boolean> {
  await nextTick()
  const surface = currentSurface.value
  if (!surface || surface.name !== expected) return false
  if (!surface.loading?.()) return true
  return new Promise(resolve => {
    const finish = (ready: boolean) => { clearTimeout(timer); stop(); resolve(ready) }
    const timer = setTimeout(() => finish(false), budget)
    const stop = watch(() => [currentSurface.value, surface.loading?.()], () => {
      if (currentSurface.value !== surface) finish(false)
      else if (!surface.loading?.()) finish(true)
    }, { flush: 'sync' })
  })
}

export function useVoiceSurface(surface: Surface) {
  let remove: (() => void) | undefined
  onMounted(() => { remove = registerSurface(surface) })
  onBeforeUnmount(() => remove?.())
}

export function onScreen(id: Command, value?: number): ActionResult | undefined {
  const result = currentSurface.value?.handle(id, value)
  return typeof result === 'boolean' ? { accepted: result } : result
}

export function rowIndex(id: Command, total: number, current: number, number?: number, page = 1) {
  const from = current < 0 ? 0 : current
  switch (id) {
    case 'pick': return number != null && Number.isInteger(number) && number > 0 && number <= 99 ? number - 1 : -1
    case 'first': return 0
    case 'last': return total - 1
    case 'next': return current + 1
    case 'previous': return current - 1
    case 'pageDown': return from >= total - 1 ? -1 : Math.min(total - 1, from + page)
    case 'pageUp': return from <= 0 ? -1 : Math.max(0, from - page)
    default: return undefined
  }
}

/** Use the same typed selection path as touch, without activating a print, delete or download. */
export function browseRows<T>(id: Command, value: number | undefined, rows: T[], current: number,
  select: (row: T) => void, container: HTMLElement | null): ActionResult | undefined {
  const entries = container?.querySelectorAll<HTMLElement>('.rec')
  const page = Math.max(1, Math.floor((container?.clientHeight ?? 0) / (entries?.[0]?.offsetHeight || 30)))
  const idx = rowIndex(id, rows.length, current, value, page)
  if (idx == null) return
  if (idx < 0 || idx >= rows.length) return { accepted: false }
  select(rows[idx])
  const el = entries?.[idx]
  if (el && container) {
    const top = el.offsetTop
    if (top < container.scrollTop || top + el.offsetHeight > container.scrollTop + container.clientHeight) {
      container.scrollTop = Math.max(0, top - Math.floor((container.clientHeight - el.offsetHeight) / 2))
    }
  }
  return { accepted: true, detail: (idx + 1) + ' / ' + rows.length }
}
