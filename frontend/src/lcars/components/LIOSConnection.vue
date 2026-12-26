<template>
  <div class="ios-pane">
    <div class="iphone-head">
      <span class="lbl">{{ z ? '云端连接' : 'CLOUD LINK' }}</span>
      <span class="num ell" :class="online ? 'c-c4' : 'c-o4'">{{ name || 'P1S' }} · {{ online ? 'MQTT' : '—' }}</span>
      <LBtn :label="z ? '账户' : 'ACCOUNT'" tone="g3" shape="pl" @press="router.push('/setting/device/add')" />
      <LBtn :label="z ? '重连' : 'RELINK'" tone="c3" shape="pr" :disabled="!serial" @press="$emit('reconnect')" />
    </div>
    <div class="follow">
      <span class="lbl">{{ z ? '灵动岛' : 'LIVE' }}</span>
      <span role="status" class="ell" :class="trackProblem ? 'c-o4' : 'c-g5'">{{ trackNote }}</span>
      <LBtn v-if="handset.supported && canTrack" class="track"
        :label="tracking ? (z ? '结束跟踪' : 'STOP') : (z ? '跟踪本单' : 'TRACK JOB')"
        :tone="tracking ? 'o3' : 'c3'" :disabled="sending || (!tracking && !ready)" @press="track" />
      <LBtn class="toggle" :label="handset.enabled ? t('x.lm_on') : t('x.lm_off')" shape="pr"
            :tone="handset.enabled ? 'c3' : 'g3'" :disabled="!handset.supported" @press="toggle" />
    </div>
    <div class="camera-h"><span class="lbl">{{ z ? 'G7 画面与仓温' : 'G7 LINK' }}</span>
      <span class="state ell" role="status" :class="failed ? 'c-o4' : 'c-c4'">{{ note }}</span>
    </div>
    <label><span>HTTPS</span><input v-model.trim="origin" :disabled="busy" @input="message = ''" maxlength="255" inputmode="url" autocomplete="off"
      autocorrect="off" autocapitalize="none" spellcheck="false" placeholder="https://…workers.dev" /></label>
    <label><span>{{ z ? '查看密钥' : 'VIEW KEY' }}</span><input v-model.trim="token" :disabled="busy" @input="message = ''" maxlength="64" type="password"
      autocorrect="off" autocapitalize="none" spellcheck="false" autocomplete="off"
      :placeholder="z ? '查看端 VIEW_TOKEN · 64 位' : 'VIEW_TOKEN · 64 HEX'" /></label>
    <input ref="picker" type="file" hidden accept=".json,application/json" @change="importViewer" />
    <div class="commands">
      <LBtn :label="z ? '清除' : 'FORGET'" tone="g3" shape="pl" :disabled="!handset.serial || busy" @press="forget" />
      <LBtn :label="z ? '导入' : 'IMPORT'" tone="g4" :disabled="busy" @press="picker?.click()" />
      <LBtn :label="z ? '查看画面' : 'CAMERA'" tone="c3" :disabled="!linked || busy" @press="watchCamera" />
      <LBtn :label="z ? '测试并保存' : 'TEST + SAVE'" shape="pr" tone="o3" dot
            :disabled="!serial || !origin || !token || busy" @press="save" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import LBtn from './LBtn.vue'
import { ios, handset, followPrint, printReport, resetRelay, validViewer, viewerFields } from '../ios'
import { restartCamera, setCamEnabled } from '../camera'
import { client } from '../../printer'
import { peer, recent, samePrinter } from '../chamberPeer'
import { demo } from '../demo'
import { confirmPanel } from '../ui'

const props = defineProps<{serial: string, name: string, online: boolean}>()
defineEmits<{reconnect: []}>()
const { t, locale } = useI18n()
const z = computed(() => locale.value.startsWith('zh'))
const router = useRouter()
const linked = computed(() => !!props.serial && props.serial === handset.serial)
const origin = ref(handset.origin)
const token = ref('')
const busy = ref(false)
const failed = ref(false)
const message = ref('')
const picker = ref<HTMLInputElement>()
const importViewer = async () => {
  const input = picker.value
  const file = input?.files?.[0]
  if (!input || !file || busy.value) return
  input.value = ''
  busy.value = true
  try {
    if (file.size > 2048) throw Error('size')
    const fields = viewerFields(await file.text())
    if (!picker.value) return
    origin.value = fields.origin
    token.value = fields.token
    failed.value = false
    message.value = z.value ? '请核对域名再保存' : 'CHECK HOST BEFORE SAVING'
  } catch {
    failed.value = true
    message.value = z.value ? '请选择 iphone.json' : 'SELECT iphone.json'
  } finally { busy.value = false }
}
const note = computed(() => {
  if (message.value) return message.value
  if (!props.serial) return z.value ? '先登录并添加设备' : 'ADD A CLOUD PRINTER'
  if (linked.value) return z.value ? '已绑定本机' : 'LINKED'
  if (handset.serial) return z.value ? '已绑定其他设备' : 'OTHER PRINTER'
  return z.value ? '保存后自动同步' : 'SAVE TO SYNC'
})
const toggle = async () => {
  try { await followPrint(!handset.enabled) } catch { handset.activityProblem = true }
}
const watchCamera = () => {
  setCamEnabled(true)
  void router.replace('/home?v=camera')
}
const forget = async () => {
  if (!ios || !await confirmPanel({ title: 'G7', body: z.value ? '清除画面与仓温共享连接？' : 'CLEAR G7 LINK?',
    ok: z.value ? '清除' : 'CLEAR', cancel: z.value ? '取消' : 'CANCEL' })) return
  try {
    await ios.call({ op: 'forget' })
    resetRelay()
    message.value = origin.value = token.value = ''
    failed.value = false
    restartCamera()
  } catch { failed.value = true; message.value = 'KEYCHAIN' }
}
const save = async () => {
  if (!ios || busy.value || !props.serial) return
  const link = origin.value.replace(/\/$/, '').toLowerCase()
  failed.value = true
  if (!validViewer(link, token.value)) {
    message.value = z.value ? '请检查域名和密钥格式' : 'CHECK HTTPS OR KEY'
    return
  }
  if (handset.serial && !linked.value && !await confirmPanel({ title: 'G7', body: z.value ? '替换原有 G7 连接？' : 'REPLACE G7 LINK?',
    ok: z.value ? '确定' : 'OK', cancel: z.value ? '取消' : 'CANCEL' })) return
  const serial = props.serial
  busy.value = true
  failed.value = false
  message.value = z.value ? '连接中' : 'CHECKING'
  try {
    const result = await ios.call<{status: number, online?: boolean}>({ op: 'relay', origin: link, serial, token: token.value })
    if (result.status !== 200) {
      failed.value = true
      message.value = result.status === 401 || result.status === 403 ? (z.value ? '查看密钥无效' : 'INVALID KEY') : 'HTTP ' + result.status
      return
    }
    resetRelay(serial, link)
    token.value = ''
    setCamEnabled(true)
    restartCamera()
    message.value = result.online ? (z.value ? '已保存 · G7 在线' : 'SAVED · G7 ONLINE') : (z.value ? '已保存 · G7 离线' : 'SAVED · G7 OFFLINE')
  } catch {
    failed.value = true
    message.value = z.value ? '无法连接 · 检查 HTTPS' : 'CHECK HTTPS'
  } finally { busy.value = false }
}
const tracking = ref(false)
const sending = ref(false)
const canTrack = ref(false)
const trackProblem = ref(false)
const trackState = ref('')
const now = ref(Date.now())
const report = computed(() => printReport(client.device?.print, props.serial, props.online, client.lastPrintStatusAt, now.value))
const active = computed(() => !!report.value?.job && ['RUNNING', 'PREPARE', 'PAUSE'].includes(report.value.phase))
const ready = computed(() => active.value && !demo.on && !peer.pairing && !peer.busy && recent() && samePrinter())
const trackNote = computed(() => {
  const zh = z.value
  if (!handset.supported) return zh ? '未授权或精简版' : 'DISABLED / LITE'
  if (handset.activityProblem) return zh ? '请重新开启' : 'RESTART'
  if (sending.value || trackState.value === 'starting') return zh ? '正在请求' : 'STARTING'
  if (tracking.value) return trackState.value === 'reconnecting' ? (zh ? '重连中' : 'RELINKING') : (zh ? '跟踪中' : 'TRACKING')
  if (trackProblem.value) return zh ? '后台已结束' : 'TASK ENDED'
  if (!canTrack.value) return zh ? '前台更新' : 'FOREGROUND'
  if (!active.value) return zh ? '等待打印' : 'NO PRINT'
  if (!ready.value) return zh ? '等待 G7' : 'WAIT FOR G7'
  return zh ? '可后台更新' : 'READY'
})
interface Availability {supported: boolean, enabled: boolean, canTrack?: boolean, tracking?: boolean, trackingState?: string}
let interval = 0
let request = 0
const availability = async () => {
  if (document.hidden || !ios || sending.value) return
  now.value = Date.now()
  const mine = ++request
  try {
    const result = await ios.call<Availability>({op: 'availability'})
    if (mine !== request) return
    handset.enabled = result.enabled
    handset.supported = result.supported
    canTrack.value = !!result.canTrack
    tracking.value = !!result.tracking
    trackState.value = result.trackingState ?? ''
    trackProblem.value = ['denied','offline','expired'].includes(trackState.value)
  } catch { /* keep the last confirmed state */ }
}
const track = async () => {
  if (!ios || sending.value || (!tracking.value && !ready.value)) return
  sending.value = true
  ++request
  try {
    const enabled = !tracking.value
    await ios.call({ op: 'followJob', enabled, report: enabled ? report.value : undefined })
    if (enabled) handset.activityProblem = false
  } catch { trackProblem.value = true } finally {
    sending.value = false
    void availability()
  }
}
onMounted(() => {
  void availability()
  interval = window.setInterval(availability, 2000)
  document.addEventListener('visibilitychange', availability)
})
onBeforeUnmount(() => {
  ++request
  token.value = ''
  window.clearInterval(interval)
  document.removeEventListener('visibilitychange', availability)
})
</script>

<style scoped>
.ios-pane { width: 100%; color: var(--g6); font-size: 15px; display: grid; grid-template-rows: 33px 37px 28px 40px 40px 40px; row-gap: 8px; }
.iphone-head,.follow,.camera-h,label,.commands { display: grid; align-items: center; column-gap: 4px; }
.iphone-head { grid-template-columns: 90px minmax(0,1fr) 76px 70px; }
.ios-pane :deep(.lb) { position: relative; inset: auto; width: 100%; height: 100%; font-size: 15px; }
.follow { grid-template-columns: auto minmax(0,1fr) 102px 70px; border-bottom: 2px solid var(--g2); padding-bottom: 4px; }
.track { grid-column: 3; }
.toggle { grid-column: 4; }
.follow span+span,.state { text-align: right; font-size: 13px; }
.camera-h { grid-template-columns: 115px minmax(0,1fr); }
.lbl { color: var(--o4); }
label { grid-template-columns: 78px minmax(0,1fr); color: var(--g6); }
input { min-width: 0; align-self: stretch; padding: 0 10px; background: var(--g1); color: var(--c5); border: 0; border-bottom: 2px solid var(--g3); font: 16px system-ui,sans-serif; user-select: text; -webkit-user-select: text; text-transform: none; }
input:focus { outline: none; border-color: var(--c4); }
input::placeholder { color: var(--g5); }
.commands { grid-template-columns: 18% 19% 27% auto; }
input[type=file] { display: none; }
</style>
