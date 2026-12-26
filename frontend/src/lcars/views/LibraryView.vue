<template>
  <!-- Library computer: LCARS literally is the Library Computer Access/Retrieval System.
       The printer's storage is read as pattern records; one record can be committed to the
       replication bay. Reads go over the FTPS tunnel, so this needs a LAN link. -->
  <div ref="root" class="lib">
    <div class="hd stg" data-o="1">
      <!-- two shelves: the printable files, and the printer's timelapse recordings -->
      <LBtn class="tab tab1" slop="0 1 1 0" :label="t('x.lib_files')" tone="g2" shape="pl" :active="tab === 'files'" @press="setTab('files')" />
      <LBtn class="tab tab2" slop="0 0 1 1" :label="t('x.tl_tab')" tone="g2" shape="pr" :active="tab === 'tl'" @press="setTab('tl')" />
      <span class="cap">{{ tab === 'tl' ? (tlCount ? `${tlCount}` : '') : state === 'ok' ? `${files.length}` : '' }}</span>
      <LBtn v-if="tab === 'files' && state === 'loading'" class="rf" :label="t('x.cancel')" tone="g3" shape="pp" sound="cancel" @press="cancelRefresh" />
      <LBtn v-else class="rf" slop="0 2 1 2" :label="t('x.reindex')" tone="g2" shape="pp" :disabled="!lan || (tab === 'tl' && !!shelf?.busy())" @press="tab === 'files' ? refresh() : shelf?.refresh()" />
    </div>

    <LTimelapseShelf v-if="tab === 'tl'" ref="shelf" :lan="lan" :local-only="localOnly" :printing="busy" @count="tlCount = $event" @files="setTab('files')" />

    <template v-else>
    <div ref="list" class="list lscroll stg" data-o="2">
      <div v-if="!lan" class="msg">{{ t('x.lib_offline') }}</div>
      <div v-else-if="state === 'loading'" class="msg">{{ t(ftpQueue > 1 ? 'x.ftp_wait' : 'x.accessing') }}<span class="blink">_</span></div>
      <div v-else-if="state === 'error'" class="msg c-r">{{ error }}</div>
      <div v-else-if="!files.length" class="msg">{{ t('x.lib_empty') }}</div>
      <button
        v-for="(f, i) in files"
        :key="f.path"
        type="button"
        class="rec stg"
        :style="{ animationDelay: `${.36 + Math.min(i, 6) * .05}s` }"
        :class="{ on: f.path === sel?.path }"
        @click="select(f)"
      >
        <span class="rec-sl" aria-hidden="true"></span>
        <span class="rec-n ell">{{ f.name }}</span>
        <span class="rec-s num">{{ size(f.size) }}</span>
        <span class="rec-d">{{ f.dir }}</span>
      </button>
    </div>

    <div class="det stg" data-o="3">
      <div
        class="view"
        :class="{ tap: canRetry }"
        :role="canRetry ? 'button' : undefined"
        :tabindex="canRetry ? 0 : undefined"
        @click="retryPreview"
        @keydown.enter.prevent="retryPreview"
        @keydown.space.prevent="retryPreview"
      >
        <img v-if="detail.thumb" :src="detail.thumb" alt="" />
        <div v-else class="view-m cap">{{ viewText }}</div>
        <svg class="ret" width="128" height="112" aria-hidden="true">
          <path d="M2 18 V2 H18 M110 2 H126 V18 M126 94 V110 H110 M18 110 H2 V94" fill="none" stroke="var(--c3)" stroke-width="2" />
          <line x1="64" y1="0" x2="64" y2="8" stroke="var(--c3)" />
          <line x1="64" y1="104" x2="64" y2="112" stroke="var(--c3)" />
        </svg>
      </div>
      <div class="d-n ell">{{ sel?.name ?? '—' }}</div>
      <div class="d-r cap">
        <span>{{ t('x.size') }} {{ sel ? size(sel.size) : '—' }}</span>
        <span>{{ t('x.plate') }} {{ detail.plate }}</span>
      </div>
      <LToggle class="d-t" :on="opts.ams" :label="t('x.use_ams')" @toggle="opts.ams = $event" />
      <!-- each filament the plate uses and the tray it feeds from; tap to try the next tray -->
      <div v-if="opts.ams && detail.fils.length" class="fmap lscroll-x">
        <button
          v-for="f in detail.fils"
          :key="f.id"
          type="button"
          class="fm"
          :class="{ bad: trayOf(f.id) === null }"
          :aria-label="`${f.type} → ${trayOf(f.id)?.label ?? t('x.fm_none')}`"
          @click="nextTray(f.id)"
        >
          <span class="sw" :style="{ background: f.color || 'var(--g3)' }" />
          <span class="fm-t">{{ f.type || '?' }}</span>
          <span class="fm-a">→</span>
          <span class="sw" :style="{ background: trayOf(f.id)?.color || 'transparent' }" />
          <span class="fm-s num">{{ trayOf(f.id)?.label ?? '—' }}</span>
        </button>
      </div>
      <LToggle class="d-t2" :on="opts.level" :label="t('x.bed_level')" @toggle="opts.level = $event" />
      <LBtn class="go" :label="t('x.commence')" tone="o3" shape="pr" dot :disabled="!sel || busy || detail.state === 'loading' || starting" @press="commence" />
    </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { browseRows, fileMatch, selectRow, useVoiceSurface } from '../voice/context'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { GcodeState, type FTPFileInfo } from '@bambulab-p1screen/printer-api'
import { client, lanTarget } from '../../printer'
import { releaseChain } from '../ambient'
import { rememberIOSSection } from '../iosRecovery'
import { usePlant } from '../systems'
import { ftpQueue, openFtp, read3mf } from '../thumbnail'
import { autoMap, loadedTrays, toAmsMapping, type FileFilament } from '../amsMap'
import { confirmPanel, notice } from '../ui'
import LBtn from '../components/LBtn.vue'
import LToggle from '../components/LToggle.vue'
import LTimelapseShelf from '../components/LTimelapseShelf.vue'

type Rec = { name: string, path: string, dir: string, size: number }

const { t } = useI18n()
const router = useRouter()
const { device, connected } = usePlant()
const root = ref<HTMLElement | null>(null)

const lan = computed(() => {
  void device.value // the reported address can fill in for a cloud device
  return connected.value && !!lanTarget()
})
const busy = computed(() => [GcodeState.Running, GcodeState.Pause, GcodeState.Prepare, GcodeState.Slicing]
  .includes(device.value?.gcode_state ?? GcodeState.Unknown))

/* the shelf on show, kept for the session */
const TAB_KEY = 'lcars_lib_tab'
// Initial voice destinations bypass an unrelated printer scan. The query alone
// never selects a file or starts playback.
const target = router.currentRoute.value.query.v
const localOnly = ref(target === 'local')
const tab = ref<'files' | 'tl'>(target === 'files' ? 'files' : localOnly.value || target === 'tl' ? 'tl' : (() => { try { return sessionStorage.getItem(TAB_KEY) === 'tl' ? 'tl' : 'files' } catch { return 'files' } })())
if (window.lcarsIOS) watch([tab, localOnly, () => router.currentRoute.value.fullPath], () => {
  if (router.currentRoute.value.path === '/files') rememberIOSSection('/files', localOnly.value ? 'local' : tab.value)
}, { immediate: true, flush: 'post' })
const setTab = (v: 'files' | 'tl', local = false) => {
  localOnly.value = local
  if (v === 'tl' && state.value === 'loading') cancelRefresh()
  tab.value = v
  try { sessionStorage.setItem(TAB_KEY, v) } catch { /* private mode */ }
  if (v === 'files' && lan.value && state.value !== 'ok' && state.value !== 'loading') refresh()
}
const shelf = ref<InstanceType<typeof LTimelapseShelf> | null>(null)
const list = ref<HTMLElement | null>(null)
useVoiceSurface({
  name: 'files',
  blocked: () => starting.value,
  loading: () => state.value === 'loading',
  findFile(name) {
    if (tab.value !== 'files' || state.value !== 'ok' || starting.value) return { accepted: false }
    const index = fileMatch(files.value, name)
    if (index < 0) return { accepted: false, detail: t(index === -2 ? 'x.v_file_many' : 'x.v_file_none') }
    return selectRow(index, files.value, f => { void select(f) }, list.value)
  },
  handle(id, value) {
    if (id === 'files') { setTab('files'); return true }
    if (id === 'timelapses') { setTab('tl', router.currentRoute.value.query.v === 'local'); return true }
    if (id === 'refreshView') {
      if (!lan.value || state.value === 'loading') return false
      void refresh()
      return true
    }
    return browseRows(id, value, files.value, files.value.findIndex(f => f.path === sel.value?.path),
      f => { void select(f) }, list.value)
  },
})
const tlCount = ref(0)

const files = ref<Rec[]>([])
const state = ref<'idle' | 'loading' | 'ok' | 'error'>('idle')
const error = ref('')
const sel = ref<Rec | null>(null)
const detail = reactive({ thumb: '', plate: '1', state: 'idle' as 'idle' | 'loading' | 'ok' | 'big' | 'none' | 'fail', pct: 0, fils: [] as FileFilament[] })
// filament id -> tray value (null: no loaded tray of that type)
const fmap = ref<Record<number, number | null>>({})
const trays = computed(() => loadedTrays(device.value))
const trayOf = (id: number) => {
  const v = fmap.value[id]
  return v === null || v === undefined ? null : trays.value.find(t => t.value === v) ?? null
}
const nextTray = (id: number) => {
  const list = trays.value
  if (!list.length) return
  const i = list.findIndex(t => t.value === fmap.value[id])
  fmap.value = { ...fmap.value, [id]: list[(i + 1) % list.length].value }
}
const setFils = (fils: FileFilament[]) => {
  detail.fils = fils
  fmap.value = autoMap(fils, trays.value)
}
const opts = reactive({ ams: true, level: true })
// with no AMS tray loaded the job comes from the external spool: start with "use AMS" off
watch(() => trays.value.length > 0, (has) => { opts.ams = has }, { immediate: true })
// above this a preview waits for a tap: over a slow link a large file takes minutes
const PREVIEW_LIMIT = 16 * 1024 * 1024
// previews already read, by path and size, so going back to a file is instant
const previews = new Map<string, { thumb: string, plate: string, fils: FileFilament[] }>()
const previewKey = (f: Rec) => `${f.path}|${f.size}`

// only sliced projects: a bare .gcode needs a different print command than project_file
const printable = (f: FTPFileInfo) => !f.isDirectory && /\.3mf$/i.test(f.name)
const size = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`)

let refreshSeq = 0
let refreshFtp: { close: () => void } | null = null
const cancelRefresh = () => {
  refreshSeq++
  refreshFtp?.close()
  refreshFtp = null
  state.value = files.value.length ? 'ok' : 'idle'
}
const refresh = async () => {
  const mine = ++refreshSeq
  if (!lan.value) return
  state.value = 'loading'
  let ftp
  try {
    ftp = await openFtp(() => mine === refreshSeq)
    refreshFtp = ftp
    const out: Rec[] = []
    for (const dir of ['/', '/cache/']) {
      if (mine !== refreshSeq) return
      try {
        const list = await ftp.list(dir)
        list.filter(printable).forEach(f => out.push({ name: f.name, path: `${dir}${f.name}`, dir: t(dir === '/' ? 'x.dir_root' : 'x.dir_cache'), size: f.size }))
      } catch {
        // a missing directory is not an error
      }
    }
    if (mine !== refreshSeq) return
    files.value = out
    state.value = 'ok'
  } catch (e: any) {
    if (mine !== refreshSeq) return
    error.value = t('x.failed', { message: e?.message ?? String(e) })
    state.value = 'error'
  } finally {
    ftp?.close()
    if (refreshFtp === ftp) refreshFtp = null
  }
}

let seq = 0
// one preview download at a time: a new selection closes the previous FTPS session
let previewFtp: { close: () => void } | null = null
const select = async (f: Rec, force = false) => {
  previewFtp?.close()
  previewFtp = null
  const mine = ++seq
  sel.value = f
  Object.assign(detail, { thumb: '', plate: '1', state: 'idle', pct: 0 })
  setFils([])
  if (!/\.3mf$/i.test(f.name)) return
  const known = previews.get(previewKey(f))
  if (known) {
    Object.assign(detail, { thumb: known.thumb, plate: known.plate, state: known.thumb ? 'ok' : 'none' })
    setFils(known.fils)
    return
  }
  if (f.size > PREVIEW_LIMIT && !force) {
    detail.state = 'big'
    return
  }
  detail.state = 'loading'
  let ftp
  try {
    ftp = await openFtp(() => mine === seq)
    if (mine !== seq) return
    previewFtp = ftp
    const data = await ftp.downloadContent(f.path, (n) => {
      if (mine === seq && f.size > 0) detail.pct = Math.min(99, Math.floor((n / f.size) * 100))
    })
    if (mine !== seq) return
    const info = await read3mf(data)
    if (mine !== seq) return
    previews.set(previewKey(f), { thumb: info.thumbnail, plate: info.plate, fils: info.filaments })
    if (previews.size > 64) previews.delete(previews.keys().next().value!)
    Object.assign(detail, { thumb: info.thumbnail, plate: info.plate, state: info.thumbnail ? 'ok' : 'none' })
    setFils(info.filaments)
  } catch (e) {
    console.warn('[library] preview', e)
    if (mine === seq) detail.state = 'fail'
  } finally {
    ftp?.close()
    if (previewFtp === ftp) previewFtp = null
  }
}

// a failed or skipped preview is read on a tap
const canRetry = computed(() => !!sel.value && (detail.state === 'fail' || detail.state === 'big'))
const retryPreview = () => {
  if (canRetry.value && sel.value) select(sel.value, true)
}
const viewText = computed(() => {
  if (!sel.value) return t('x.select_record')
  switch (detail.state) {
    case 'loading': return detail.pct > 0 ? `${t('x.scanning_pattern')} ${detail.pct}%` : t('x.scanning_pattern')
    case 'big': return t('x.too_large')
    case 'fail': return t('x.preview_fail')
    default: return t('x.no_preview')
  }
})

const starting = ref(false)
const commence = async () => {
  const f = sel.value
  if (!f || starting.value) return
  // every filament the plate uses needs a loaded tray of its type
  if (opts.ams && detail.fils.some(x => trayOf(x.id) === null)) {
    notice(t('x.fm_missing'), 'o')
    return
  }
  // without the file's filament list (preview not read): the first tray, as before
  const amsMapping = !opts.ams ? [] : detail.fils.length ? toAmsMapping(detail.fils, fmap.value) : [0]
  const ok = await confirmPanel({ title: t('x.print_title'), body: t('x.print_body', { name: f.name }), ok: t('x.confirm'), cancel: t('x.cancel'), tone: 'o' })
  if (!ok) return
  const sdPath = f.path.replace(/^\//, '')
  starting.value = true
  try {
    await client.request('print.project_file', {
      param: `Metadata/plate_${detail.plate}.gcode`,
      url: `file:///sdcard/${sdPath}`,
      file: f.name,
      subtask_name: f.name.replace(/(\.gcode)?\.3mf$/i, ''),
      project_id: '0',
      profile_id: '0',
      task_id: '0',
      subtask_id: '0',
      md5: '',
      bed_type: 'auto',
      timelapse: false,
      bed_leveling: opts.level,
      flow_cali: false,
      vibration_cali: false,
      layer_inspect: false,
      use_ams: opts.ams,
      ams_mapping: amsMapping,
    })
    notice(t('x.commenced'), 'o')
    router.replace('/home')
  } catch (e: any) {
    notice(t('x.failed', { message: e?.message ?? String(e) }), 'r')
  } finally {
    starting.value = false
  }
}

let stop = () => {}
onMounted(() => {
  stop = releaseChain(root.value, [40, 220, 280])
  if (lan.value && tab.value === 'files') refresh()
})
// the link may come up after the page opened (boot, reconnect)
watch(lan, (ok) => { if (ok && tab.value === 'files' && state.value !== 'ok' && state.value !== 'loading') refresh() })
onBeforeUnmount(() => {
  stop()
  cancelRefresh()
  seq++
  previewFtp?.close()
})
</script>

<style scoped>
.lib { position: relative; width: calc(532px + var(--xw, 0px)); height: 268px; }
.lbl { font-size: 15px; line-height: 17px; font-weight: 600; color: var(--ft); letter-spacing: .03em; }
.hd { position: absolute; left: 0; top: 0; width: calc(300px + var(--xw, 0px) * .55); height: 24px; }
.hd .cap { position: absolute; left: 198px; top: 5px; }
.tab { position: absolute; top: 0; height: 26px; font-size: 14px; }
.tab1 { left: 0; width: 98px; }
.tab2 { left: 100px; width: 92px; }
/* a low-use control boxed in by the header and the list: 27 px, above the 24 px (28 pt) floor */
.rf { position: absolute; right: 0; top: 0; width: 84px; height: 26px; font-size: 13px; }

.list { position: absolute; left: 0; top: 28px; width: calc(300px + var(--xw, 0px) * .55); height: 240px; }
.msg { padding: 12px 4px; font-size: 14px; color: var(--g5); text-transform: none; }
.blink { animation: blink 1s steps(1, end) infinite; }
@keyframes blink { 50% { opacity: 0; } }
.rec {
  position: relative;
  display: block;
  width: 100%;
  height: 36px;
  margin: 0 0 3px;
  border: 0;
  padding: 0;
  background: var(--g1);
  color: var(--g6);
  font-family: var(--lfont);
  text-align: left;
  cursor: pointer;
  outline: none;
}
.rec:active { opacity: .72; }
.rec.on { background: var(--c1); }
.rec.on .rec-sl { background: var(--o4); }
.rec-sl { position: absolute; left: 0; top: 0; bottom: 0; width: 8px; background: var(--c2); }
.rec-n { position: absolute; left: 16px; top: 3px; right: 68px; font-size: 15px; line-height: 17px; text-transform: none; }
.rec-d { position: absolute; left: 16px; top: 21px; font-size: 11px; color: var(--g4); letter-spacing: .04em; }
.rec-s { position: absolute; right: 6px; top: 9px; font-size: 15px; color: var(--c4); }

.det { position: absolute; left: calc(310px + var(--xw, 0px) * .55); top: 0; width: calc(222px + var(--xw, 0px) * .45); height: 268px; }
.view { position: absolute; left: 0; top: 0; width: calc(128px + var(--xw, 0px) * .45); height: 112px; background: var(--g1); }
.view img { position: absolute; left: 10px; top: 6px; width: calc(108px + var(--xw, 0px) * .45); height: 100px; object-fit: contain; }
.view-m { position: absolute; left: 8px; right: 8px; top: 46px; text-align: center; }
.view.tap { cursor: pointer; }
.view.tap .view-m { color: var(--o5); }
.ret { position: absolute; left: 0; top: 0; }
.d-n { position: absolute; left: calc(136px + var(--xw, 0px) * .45); top: 0; width: 86px; font-size: 14px; line-height: 16px; color: var(--o5); text-transform: none; white-space: normal; max-height: 60px; }
.d-r { position: absolute; left: calc(136px + var(--xw, 0px) * .45); top: 66px; width: 86px; line-height: 13px; }
.d-r span { display: block; }
.d-t { position: absolute; left: 0; top: 116px; width: calc(222px + var(--xw, 0px) * .45); }
.d-t2 { position: absolute; left: 0; top: 178px; width: calc(222px + var(--xw, 0px) * .45); }
.go { position: absolute; left: 0; top: 216px; width: calc(222px + var(--xw, 0px) * .45); height: 50px; font-size: 18px; }
.fmap { position: absolute; left: 0; top: 152px; width: calc(222px + var(--xw, 0px) * .45); height: 22px; display: flex; gap: 4px; overflow-x: auto; overflow-y: hidden; }
.fm { flex: none; display: flex; align-items: center; gap: 3px; height: 22px; padding: 0 6px; border: 0; border-radius: 11px; background: var(--g1); color: var(--g6); font: 600 11px var(--lfont); cursor: pointer; }
.fm.bad { background: var(--o2); color: #000; }
.sw { width: 9px; height: 9px; border-radius: 2px; border: 1px solid var(--g4); }
.fm-a { color: var(--g4); }
.fm-s { min-width: 18px; }
</style>
