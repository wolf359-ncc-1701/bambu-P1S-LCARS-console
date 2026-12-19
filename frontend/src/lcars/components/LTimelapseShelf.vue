<template>
  <!-- The Library's timelapse tab: the printer's recordings (over the FTPS tunnel, LAN only)
       merged with the ones already on the phone (always, also offline). A tap shows the
       recording's picture; it can be downloaded, then played here or deleted. -->
  <div class="ts">
    <div ref="list" class="list lscroll">
      <div v-if="!rows.length" class="msg">
        <template v-if="state === 'loading'">{{ t(ftpQueue > 1 ? 'x.ftp_wait' : 'x.accessing') }}<span class="blink">_</span></template>
        <span v-else-if="state === 'error'" class="c-r">{{ error }}</span>
        <template v-else>{{ lan ? t('x.tl_empty') : t('x.lib_offline') }}</template>
      </div>
      <div v-if="rows.length && state === 'loading'" class="msg strip">{{ t(ftpQueue > 1 ? 'x.ftp_wait' : 'x.accessing') }}<span class="blink">_</span></div>
      <div v-else-if="rows.length && state === 'error'" class="msg strip c-r">{{ error }}</div>
      <button
        v-for="(r, i) in rows"
        :key="r.name"
        type="button"
        class="rec stg"
        :style="{ animationDelay: `${.1 + Math.min(i, 6) * .05}s` }"
        :class="[`st-${r.st}`, { on: r.name === sel }]"
        @click="select(r.name)"
      >
        <span class="rec-sl" aria-hidden="true"></span>
        <span class="rec-n num">{{ stamp(r.time) }}</span>
        <span class="rec-d">{{ stateText(r) }}</span>
        <span class="rec-s num">{{ mb(r.size) }}</span>
      </button>
    </div>

    <div class="det">
      <div class="view">
        <img v-if="thumb" :src="thumb" alt="" />
        <div v-else class="view-m cap">{{ cur ? t(thumbState === 'loading' ? 'x.tl_thumb_loading' : 'x.tl_no_thumb') : t('x.select_record') }}</div>
        <svg class="ret" :width="viewW" :height="VIEW_H" aria-hidden="true">
          <path :d="`M1 16 V1 H16 M${viewW - 16} 1 H${viewW - 1} V16 M${viewW - 1} ${VIEW_H - 16} V${VIEW_H - 1} H${viewW - 16} M16 ${VIEW_H - 1} H1 V${VIEW_H - 16}`" fill="none" stroke="var(--c3)" stroke-width="2" />
        </svg>
      </div>
      <template v-if="cur">
        <div class="d-n num">{{ stamp(cur.time) }}</div>
        <div class="d-r cap">
          <span>{{ t('x.size') }} {{ mb(cur.size) }}</span>
          <span v-if="cur.local">{{ t('x.tl_dur') }} {{ duration(cur.local) }}</span>
        </div>
        <!-- downloading: progress, rate and time left -->
        <div v-if="cur.st === 'dl'" class="prog">
          <div class="prog-b"><div class="prog-f" :style="{ width: `${dlPct}%` }" /></div>
          <div class="prog-t cap num">{{ dlPct }}% • {{ rateText }}</div>
        </div>
        <div v-else-if="tlDownload.errorName === cur.name" class="err cap">{{ t('x.tl_dl_fail') }} • {{ failText }}</div>

        <template v-if="cur.st === 'local'">
          <LBtn class="go go-l" :label="t('x.tl_play')" tone="o3" shape="pl" dot @press="startPlayer(cur.local)" />
          <LBtn class="go go-r" :label="t('x.tl_delete')" tone="g2" shape="pr" sound="cancel" @press="remove()" />
        </template>
        <LBtn v-else-if="cur.st === 'dl' || cur.st === 'queued'" class="go" :label="t('x.tl_cancel')" tone="g3" shape="pr" sound="cancel" @press="cancelDownload(cur.name)" />
        <LBtn v-else class="go" :label="t(cur.st === 'rec' ? 'x.tl_recording' : 'x.tl_download')" tone="c3" shape="pr" dot :disabled="!lan || cur.st === 'rec'" @press="download(cur)" />
      </template>
    </div>

    <LTimelapsePlayer v-if="playing" style="top: -28px" :w="532 + stage.wing" :h="268" :rec="playing.rec" :autoplay="playing.autoplay" :title="stamp(playing.rec.time)" @close="playing = null" />
  </div>
</template>

<script setup lang="ts">
import { playbackTarget } from '../voice/recording'
import { browseRows, useVoiceSurface } from '../voice/context'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ftpQueue, openFtp, bytesToDataUrl } from '../thumbnail'
import { stage } from '../stage'
import { confirmPanel, notice } from '../ui'
import { timeOfName } from '../timelapse/avi'
import { mediaKey, getThumb, listLocal, putThumb, removeLocal, type LocalRec } from '../timelapse/store'
import { mediaSource, TL_DIR, cancelDownload, isQueued, queueDownload, tlDownload, type RemoteRec } from '../timelapse/downloads'
import LBtn from './LBtn.vue'
import LTimelapsePlayer from './LTimelapsePlayer.vue'

/* printing: the printer is writing the newest recording; it is not complete until the job ends */
const props = defineProps<{ lan: boolean, printing: boolean, localOnly?: boolean }>()
const emit = defineEmits<{ (e: 'count', n: number): void, (e: 'files'): void }>()
const list = ref<HTMLElement | null>(null)
const { t } = useI18n()

type Row = { name: string, size: number, time: number, remote: RemoteRec | null, local: LocalRec | null, st: 'remote' | 'local' | 'dl' | 'queued' | 'rec' }

const remote = shallowRef<RemoteRec[]>([])
const local = shallowRef<LocalRec[]>([])
const state = ref<'idle' | 'loading' | 'ok' | 'error'>('idle')
const error = ref('')
const sel = ref('')
const playing = shallowRef<{ rec: LocalRec, autoplay: boolean } | null>(null)
const startPlayer = (rec: LocalRec | null, autoplay = false) => {
  if (!rec) return false
  playing.value = { rec, autoplay }
  return true
}
const localLoading = ref(true)

const rows = computed<Row[]>(() => {
  const map = new Map<string, Row>()
  for (const r of remote.value) map.set(r.name, { name: r.name, size: r.size, time: timeOfName(r.name) ?? r.mtime, remote: r, local: null, st: 'remote' })
  for (const l of local.value) {
    const name = l.source ? l.filename! : 'legacy:' + l.name
    const row = map.get(name)
    if (row) row.local = l
    else map.set(name, { name, size: l.size, time: l.time, remote: null, local: l, st: 'local' })
  }
  void tlDownload.queue.length // re-evaluate when the queue changes
  for (const row of map.values()) {
    row.st = tlDownload.name === row.name ? 'dl' : isQueued(row.name) ? 'queued' : row.local ? 'local' : 'remote'
  }
  const list = [...map.values()].sort((a, b) => b.time - a.time)
  // while a job runs its timelapse is still being written: the newest one on the printer
  if (props.printing) {
    const newest = list.find(r => r.remote)
    if (newest && newest.st === 'remote') newest.st = 'rec'
  }
  return list
})
const cur = computed(() => rows.value.find(r => r.name === sel.value) ?? null)
useVoiceSurface({
  name: 'timelapse',
  loading: () => localLoading.value || state.value === 'loading',
  localLoading: () => localLoading.value,
  handle(id, value) {
    if (id === 'files' || id === 'goBack') { emit('files'); return true }
    if (id === 'timelapses') {
      if (props.lan && props.localOnly && state.value === 'idle') void refresh()
      return true
    }
    if (id === 'recordPlay' || id === 'recordLatest') {
      if (localLoading.value) return false
      return startPlayer(playbackTarget(rows.value, id === 'recordPlay' ? sel.value : '', mediaSource()), true)
    }
    if (id === 'refreshView') {
      if (!props.lan || state.value === 'loading') return false
      void refresh()
      return true
    }
    return browseRows(id, value, rows.value, rows.value.findIndex(r => r.name === sel.value),
      r => { void select(r.name) }, list.value)
  },
})
watch(() => rows.value.length, n => emit('count', n), { immediate: true })

/* ---- texts ---- */
const two = (n: number) => String(n).padStart(2, '0')
const stamp = (ms: number) => {
  if (!ms) return '—'
  const d = new Date(ms)
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`
}
const mb = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`)
const duration = (l: LocalRec) => {
  const s = Math.round(l.offsets.length / (l.fps || 24))
  return `${Math.floor(s / 60)}:${two(s % 60)}`
}
const stateText = (r: Row) => {
  if (r.st === 'dl') return `${t('x.tl_downloading')} ${dlPct.value}%`
  if (r.st === 'queued') return t('x.tl_queued')
  if (r.st === 'rec') return t('x.tl_recording')
  if (r.local && !r.local.source) return t('x.tl_legacy')
  if (r.st === 'local') return r.remote || state.value !== 'ok' ? t('x.tl_local') : t('x.tl_local_only')
  return t('x.tl_on_printer')
}
const dlPct = computed(() => (tlDownload.size ? Math.min(100, Math.floor((tlDownload.got / tlDownload.size) * 100)) : 0))
const rateText = computed(() => {
  const r = tlDownload.rate
  if (!r) return '—'
  const left = Math.max(0, (tlDownload.size - tlDownload.got) / r)
  const eta = left >= 60 ? `${Math.floor(left / 60)}${t('x.u_min')}` : `${Math.ceil(left)}s`
  return `${(r / 1024).toFixed(0)} KB/s • ${t('x.tl_left')} ${eta}`
})
const failText = computed(() => (/storage full/.test(tlDownload.error) ? t('x.tl_full') : tlDownload.error))

/* ---- lists ---- */
let localSeq = 0
const loadLocal = async () => {
  const mine = ++localSeq
  localLoading.value = true
  try {
    const records = await listLocal()
    if (mine === localSeq) local.value = records.filter(l => !l.source || l.source === mediaSource())
  } catch (e) {
    if (mine === localSeq) local.value = []
    console.warn('[timelapse] local list', e)
  } finally {
    if (mine === localSeq) localLoading.value = false
  }
}
let thumbsOnPrinter = new Set<string>()
let refreshSeq = 0
let refreshFtp: { close: () => void } | null = null
const refresh = async () => {
  const mine = ++refreshSeq
  refreshFtp?.close()
  state.value = 'loading'
  await loadLocal()
  if (mine !== refreshSeq) return
  if (!props.lan) { state.value = 'idle'; return }
  let ftp
  try {
    ftp = await openFtp(() => mine === refreshSeq)
    if (mine !== refreshSeq) return
    refreshFtp = ftp
    const files = await ftp.list(TL_DIR)
    if (mine !== refreshSeq) return
    remote.value = files
      .filter(f => !f.isDirectory && /\.avi$/i.test(f.name) && f.size > 0)
      .map(f => ({ name: f.name, size: f.size, mtime: f.rawModifiedAt ? Date.parse(f.rawModifiedAt) || 0 : 0 }))
    try {
      thumbsOnPrinter = new Set((await ftp.list(`${TL_DIR}thumbnail/`)).map(f => f.name))
    } catch {
      thumbsOnPrinter = new Set()
    }
    if (mine === refreshSeq) state.value = 'ok'
  } catch (e: any) {
    if (mine !== refreshSeq) return
    error.value = t('x.failed', { message: e?.message ?? String(e) })
    state.value = 'error'
  } finally {
    ftp?.close()
    if (refreshFtp === ftp) refreshFtp = null
  }
}
defineExpose({ refresh, busy: () => state.value === 'loading' })

/* ---- the selected recording's picture: cached on the phone, else read from the printer ---- */
const thumb = ref('')
const thumbState = ref<'idle' | 'loading' | 'none'>('idle')
const thumbName = (avi: string) => avi.replace(/\.avi$/i, '.jpg')
let thumbSeq = 0
let thumbFtp: { close: () => void } | null = null
const select = async (name: string) => {
  thumbFtp?.close()
  thumbFtp = null
  sel.value = name
  const mine = ++thumbSeq
  thumb.value = ''
  thumbState.value = 'loading'
  try {
    const legacy = cur.value?.local && !cur.value.local.source
    const key = legacy ? cur.value!.local!.name : mediaKey(mediaSource(), name)
    const cached = await getThumb(key)
    if (mine !== thumbSeq) return
    if (cached) {
      thumb.value = cached
      thumbState.value = 'idle'
      return
    }
    if (legacy || !props.lan || (thumbsOnPrinter.size && !thumbsOnPrinter.has(thumbName(name)))) {
      thumbState.value = 'none'
      return
    }
    const ftp = await openFtp(() => mine === thumbSeq)
    if (mine !== thumbSeq) {
      ftp.close()
      return
    }
    thumbFtp = ftp
    try {
      const bytes = await ftp.downloadContent(`${TL_DIR}thumbnail/${thumbName(name)}`)
      const url = bytesToDataUrl(bytes, 'image/jpeg')
      void putThumb(key, url).catch(() => {})
      if (mine !== thumbSeq) return
      thumb.value = url
      thumbState.value = 'idle'
    } finally {
      ftp.close()
      if (thumbFtp === ftp) thumbFtp = null
    }
  } catch (e) {
    console.warn('[timelapse] thumbnail', e)
    if (mine === thumbSeq) thumbState.value = 'none'
  }
}

/* ---- actions ---- */
const download = (r: Row) => {
  if (r.remote) queueDownload(r.remote)
}
const remove = async () => {
  const key = cur.value?.local?.name
  if (!key) return
  const ok = await confirmPanel({ title: t('x.tl_delete'), body: t('x.tl_del_ask', { name: stamp(cur.value?.time ?? 0) }), ok: t('x.tl_delete'), cancel: t('x.cancel'), tone: 'r' })
  if (!ok) return
  try {
    await removeLocal(key)
    await loadLocal()
  } catch (e: any) {
    notice(t('x.failed', { message: e?.message ?? String(e) }), 'r')
  }
}

watch(cur, (c) => {
  if (c || !sel.value) return
  sel.value = ''
  thumb.value = ''
  thumbState.value = 'idle'
  thumbSeq++
})

/* a finished download shows up as local */
watch(() => tlDownload.saved, () => { void loadLocal() })
watch(() => props.lan && !props.localOnly, ok => { if (ok && state.value !== 'ok' && state.value !== 'loading') void refresh() })

/* the picture area follows the panel width at 16:9 */
const VIEW_H = 125
const viewW = computed(() => Math.round(222 + stage.wing * .45))

onMounted(() => { if (props.localOnly) void loadLocal(); else void refresh() })
onBeforeUnmount(() => {
  thumbSeq++
  localSeq++
  refreshSeq++
  thumbFtp?.close()
  refreshFtp?.close()
})
</script>

<style scoped>
.ts { position: absolute; left: 0; top: 28px; width: calc(532px + var(--xw, 0px)); height: 240px; }
.list { position: absolute; left: 0; top: 0; width: calc(300px + var(--xw, 0px) * .55); height: 240px; }
.msg { padding: 12px 4px; font-size: 14px; color: var(--g5); text-transform: none; }
.msg.strip { padding: 0 4px 3px; font-size: 12px; line-height: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.blink { animation: blink 1s steps(1, end) infinite; }
@keyframes blink { 50% { opacity: 0; } }
.rec { position: relative; display: block; width: 100%; height: 40px; margin: 0 0 3px; border: 0; padding: 0; background: var(--g1); color: var(--g6); font-family: var(--lfont); text-align: left; cursor: pointer; outline: none; }
.rec:active { opacity: .72; }
.rec.on { background: var(--c1); }
.rec-sl { position: absolute; left: 0; top: 0; bottom: 0; width: 8px; background: var(--c2); }
.st-local .rec-sl { background: var(--c4); }
.st-dl .rec-sl, .st-queued .rec-sl { background: var(--o4); }
.st-rec .rec-sl { background: var(--r, #FF5A3C); }
.st-rec .rec-d { color: var(--o4); }
.rec.on .rec-sl { background: var(--o5); }
.rec-n { position: absolute; left: 16px; top: 4px; font-size: 16px; line-height: 18px; }
.rec-d { position: absolute; left: 16px; top: 23px; font-size: 11px; color: var(--g4); letter-spacing: .04em; }
.st-local .rec-d { color: var(--c4); }
.st-dl .rec-d { color: var(--o4); }
.rec-s { position: absolute; right: 6px; top: 11px; font-size: 15px; color: var(--c4); }

.det { position: absolute; left: calc(310px + var(--xw, 0px) * .55); top: -28px; width: calc(222px + var(--xw, 0px) * .45); height: 268px; }
.view { position: absolute; left: 0; top: 0; width: 100%; height: 125px; background: var(--g1); overflow: hidden; }
.view img { position: absolute; left: 0; top: 0; width: 100%; height: 100%; object-fit: cover; }
.view-m { position: absolute; left: 8px; right: 8px; top: 54px; text-align: center; }
.ret { position: absolute; left: 0; top: 0; }
.d-n { position: absolute; left: 0; top: 131px; font-size: 18px; line-height: 20px; color: var(--o5); }
.d-r { position: absolute; left: 0; top: 154px; width: 100%; line-height: 14px; }
.d-r span { margin-right: 10px; }
.prog { position: absolute; left: 0; top: 176px; width: 100%; }
.prog-b { height: 8px; background: var(--g2); }
.prog-f { height: 8px; background: var(--o4); }
.prog-t { margin-top: 4px; line-height: 14px; color: var(--o5); }
.err { position: absolute; left: 0; top: 176px; width: 100%; line-height: 14px; color: var(--o4); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.go { position: absolute; left: 0; top: 216px; width: 100%; height: 50px; font-size: 18px; }
.go-l { width: calc(58% - 2px); }
.go-r { left: 58%; width: 42%; }
</style>
