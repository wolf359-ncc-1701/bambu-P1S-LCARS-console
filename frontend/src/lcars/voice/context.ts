import { computed, nextTick, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue'
import type { ActionResult, Command } from './bridge'

export type SurfaceName = 'home' | 'camera' | 'files' | 'timelapse' | 'player' | 'ams' |
  'setting' | 'voice' | 'history' | 'alerts' | 'control'
export type Surface = {
  name: SurfaceName
  handle: (command: Command, index?: number) => boolean | ActionResult | undefined
  active?: () => boolean
  blocked?: () => boolean
  loading?: () => boolean
  localLoading?: () => boolean
  findFile?: (name: string) => ActionResult
}
const rank: Record<SurfaceName, number> = {
  home: 1, files: 1, setting: 1, ams: 1, control: 1, alerts: 1,
  camera: 2, timelapse: 2, voice: 2, player: 3, history: 4,
}
const surfaces = shallowRef<Surface[]>([])
export const currentSurface = computed(() => surfaces.value.find(v => !v.active || v.active()))

export function registerSurface(surface: Surface) {
  surfaces.value = [surface, ...surfaces.value].sort((a, b) => rank[b.name] - rank[a.name])
  return () => {
    surfaces.value = surfaces.value.filter(item => item !== surface)
  }
}

// undefined means still pending. The timeout bounds a missing mount/read, never delays a ready one.
function until(check: () => boolean | undefined, budget: number, signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted) return Promise.resolve(false)
  const ready = check()
  if (ready !== undefined) return Promise.resolve(ready)
  return new Promise(resolve => {
    const finish = (result: boolean) => {
      clearTimeout(timer)
      stop()
      signal?.removeEventListener('abort', cancel)
      resolve(result)
    }
    const cancel = () => finish(false)
    const timer = setTimeout(cancel, budget)
    const stop = watch(check, result => { if (result !== undefined) finish(result) }, { flush: 'sync' })
    signal?.addEventListener('abort', cancel, { once: true })
  })
}

// Router resolution may precede the entering view's mounted hook (out-in transition).
export async function waitForSurface(names: SurfaceName[], signal?: AbortSignal) {
  await nextTick()
  const match = () => names.includes(currentSurface.value?.name as SurfaceName)
  if (!await until(() => match() || undefined, 900, signal)) return
  if (!signal?.aborted && match()) return currentSurface.value
}

export function waitForReady(surface: Surface, budget: number, signal?: AbortSignal, localOnly = false) {
  const loading = localOnly && surface.localLoading ? surface.localLoading : surface.loading
  return until(() => {
    if (currentSurface.value !== surface) return false
    return loading?.() ? undefined : true
  }, budget, signal)
}

// For multi-step tickets the bridge still claims a new permit before selecting any row.
export async function waitForList(expected: 'files' | 'timelapse', budget = 1300, signal?: AbortSignal) {
  await nextTick()
  const surface = currentSurface.value
  if (surface?.name !== expected) return false
  return await waitForReady(surface, budget, signal) && currentSurface.value === surface && !signal?.aborted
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

export const validFileTerm = (phrase: string) =>
  /^[a-z0-9\u4e00-\u9fff][a-z0-9\u4e00-\u9fff -]{0,34}[a-z0-9\u4e00-\u9fff]$/.test(phrase) && !/^[0-9 -]+$/.test(phrase)

// Compare spoken labels, never construct storage paths. Prefer an exact
// title to a partial match. Duplicate titles across folders stay ambiguous.
export function fileMatch(rows: { name: string }[], phrase: string) {
  const compact = (s: string) => s.toLowerCase().replace(/[\s._()-]+/g, '')
  if (!validFileTerm(phrase)) return -1
  const needle = compact(phrase)
  const names = rows.map(row => compact(row.name.replace(/(?:\.gcode)?\.3mf$/i, '')))
  const exact = names.indexOf(needle)
  if (exact !== -1) return names.lastIndexOf(needle) === exact ? exact : -2
  const index = names.findIndex(name => name.includes(needle))
  if (index < 0) return -1
  return names.some((name, i) => i !== index && name.includes(needle)) ? -2 : index
}

/** Use the same typed selection path as touch, without activating a print, delete or download. */
export function browseRows<T>(id: Command, value: number | undefined, rows: T[], current: number,
  select: (row: T) => void, container: HTMLElement | null): ActionResult | undefined {
  const entries = container?.querySelectorAll<HTMLElement>('.rec')
  const page = Math.max(1, Math.floor((container?.clientHeight ?? 0) / (entries?.[0]?.offsetHeight || 30)))
  const idx = rowIndex(id, rows.length, current, value, page)
  if (idx == null) return
  return selectRow(idx, rows, select, container)
}

export function selectRow<T>(idx: number, rows: T[], select: (row: T) => void, container: HTMLElement | null) {
  if (!Number.isInteger(idx) || idx < 0 || idx >= rows.length) return { accepted: false }
  const entries = container?.querySelectorAll<HTMLElement>('.rec')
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
