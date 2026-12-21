<template>
  <div class="ios-pane">
    <div class="iphone-head">
      <span class="lbl">{{ z ? '云端连接' : 'CLOUD LINK' }}</span>
      <span class="num ell" :class="online ? 'c-c4' : 'c-o4'">{{ name || 'P1S' }} · {{ online ? 'MQTT' : '—' }}</span>
      <LBtn :label="z ? '账户' : 'ACCOUNT'" tone="g3" shape="pl" @press="router.push('/setting/device/add')" />
      <LBtn :label="z ? '重连' : 'RELINK'" tone="c3" shape="pr" :disabled="!serial" @press="$emit('reconnect')" />
    </div>
    <div class="follow">
      <span class="lbl">{{ z ? '灵动岛 · 实时活动' : 'LIVE ACTIVITIES' }}</span>
      <span v-if="handset.activityProblem" class="c-o4">{{ z ? '请重新开启' : 'RESTART' }}</span>
      <span v-else-if="!handset.supported" class="c-g5">{{ z ? '未授权或精简版' : 'DISABLED / LITE' }}</span>
      <LBtn class="toggle" :label="handset.enabled ? t('x.lm_on') : t('x.lm_off')" shape="pr"
            :tone="handset.enabled ? 'c3' : 'g3'" :disabled="!handset.supported" @press="toggle" />
    </div>
    <div class="camera-h"><span class="lbl">{{ z ? 'G7 摄像头' : 'G7 CAMERA' }}</span>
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
import { ios, handset, followPrint, resetRelay, validViewer, viewerFields } from '../ios'
import { restartCamera, setCamEnabled } from '../camera'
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
  return z.value ? '可选 · 只传画面' : 'OPTIONAL · VIDEO ONLY'
})
const toggle = async () => {
  try { await followPrint(!handset.enabled) } catch { handset.activityProblem = true }
}
const watchCamera = () => {
  setCamEnabled(true)
  void router.replace('/home?v=camera')
}
const forget = async () => {
  if (!ios || !await confirmPanel({ title: 'G7', body: z.value ? '清除摄像头连接？' : 'CLEAR CAMERA LINK?',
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
  if (handset.serial && !linked.value && !await confirmPanel({ title: 'G7', body: z.value ? '替换原有摄像头绑定？' : 'REPLACE CAMERA LINK?',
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
const availability = () => {
  if (!document.hidden) void ios?.call<{supported: boolean, enabled: boolean}>({op: 'availability'})
    .then(result => { handset.enabled = result.enabled; handset.supported = result.supported }).catch(() => {})
}
onMounted(() => { availability(); document.addEventListener('visibilitychange', availability) })
onBeforeUnmount(() => { token.value = ''; document.removeEventListener('visibilitychange', availability) })
</script>

<style scoped>
.ios-pane { width: 100%; color: var(--g6); font-size: 15px; display: grid; grid-template-rows: 33px 37px 28px 40px 40px 40px; row-gap: 8px; }
.iphone-head,.follow,.camera-h,label,.commands { display: grid; align-items: center; column-gap: 4px; }
.iphone-head { grid-template-columns: 90px minmax(0,1fr) 76px 70px; }
.ios-pane :deep(.lb) { position: relative; inset: auto; width: 100%; height: 100%; font-size: 15px; }
.follow { grid-template-columns: auto 1fr 88px; border-bottom: 2px solid var(--g2); padding-bottom: 4px; }
.toggle { grid-column: 3; }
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
