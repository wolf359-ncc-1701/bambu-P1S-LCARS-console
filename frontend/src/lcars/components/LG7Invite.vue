<template>
  <LBtn v-if="!sheet" class="invite" :label="zh ? '仓温共享' : 'SHARING'" tone="c2" shape="pr" :disabled="demo.on" @press="open" />
  <div v-else class="sheet">
    <div class="top"><span>{{ zh ? '仓温控制' : 'CHAMBER CONTROL' }}</span><i></i>G7 • SYNC</div>
    <div class="qr">
      <img v-if="src" :src="src" alt="G7 QR" />
      <span v-else class="num">G7</span>
    </div>
    <div class="right">
      <div class="status" :class="failed ? 'c-o4' : 'c-c5'">{{ state }}</div>
      <div class="hint body-t">{{ help }}</div>
      <LBtn class="new" :label="zh ? '生成配对码' : 'NEW CODE'" tone="o3" shape="pr" dot :disabled="busy" @press="request('pair')" />
    </div>
    <div class="actions">
      <LBtn :label="zh ? '关闭共享' : 'DISABLE'" tone="r" shape="pl" :disabled="!enabled || busy" @press="request('disable')" />
      <LBtn :label="zh ? '重置密钥' : 'ROTATE KEY'" tone="g2" :disabled="!enabled || busy" @press="request('rotate')" />
      <LBtn :label="t('x.cf_back')" tone="c2" shape="pr" @press="close" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { androidPeer } from '../chamberHost'
import { demo } from '../demo'
import LBtn from './LBtn.vue'

const { t, locale } = useI18n()
const zh = computed(() => locale.value.startsWith('zh'))
const bridge = androidPeer()
const sheet = ref(false)
const enabled = ref(false)
const busy = ref(false)
const failed = ref(false)
const src = ref('')
const left = ref(0)
const host = ref('')
let clock = 0
let current = 0
const state = computed(() => {
  if (failed.value) return zh.value ? '请检查 Wi-Fi' : 'CHECK WI-FI'
  if (src.value) return host.value + ' • ' + left.value + ' S'
  if (busy.value) return zh.value ? '等待确认' : 'CONFIRM'
  if (enabled.value) return zh.value ? '已开启共享' : 'SHARING ON'
  return zh.value ? '未开启共享' : 'SHARING OFF'
})
const help = computed(() => {
  if (src.value) return zh.value ? '用 iPhone 在设置 → 仓温扫码。配对码仅可使用一次。'
    : 'SCAN IN IPHONE SETTINGS → CHAMBER. THIS CODE WORKS ONCE.'
  return zh.value ? '本机执行恒温。已授权的设备自动同步，局域网也可以使用配对码。'
    : 'THIS G7 RUNS THE CONTROLLER. AUTHORIZED DEVICES SYNC AUTOMATICALLY. LAN QR IS OPTIONAL.'
})
const clear = () => {
  current++
  window.clearInterval(clock)
  src.value = ''
  busy.value = false
  bridge?.chamberPairing?.('cancel')
}
const result = async (data: string) => {
  if (!sheet.value || !busy.value) return
  busy.value = false
  enabled.value = !!bridge?.chamberSharing?.()
  if (!data || data === 'off') return
  const mine = current
  try {
    const payload = JSON.parse(data)
    if (!payload?.pair || !payload?.host) throw Error()
    const expiry = Date.now() + 90000
    const code = (await import('qrcode')).default
    const url = await code.toDataURL(data, { width: 720, margin: 4, errorCorrectionLevel: 'M' })
    if (mine !== current) return
    host.value = payload.host
    src.value = url
    left.value = 90
    clock = window.setInterval(() => {
      left.value = Math.ceil((expiry - Date.now()) / 1000)
      if (left.value <= 0 || !bridge?.chamberInvitation?.()) clear()
    }, 1000)
  } catch { if (mine === current) failed.value = true }
}
const request = (action: string) => {
  if (demo.on || busy.value) return
  clear()
  busy.value = true
  failed.value = false
  bridge?.chamberPairing?.(action)
}
const open = () => {
  enabled.value = !!bridge?.chamberSharing?.()
  sheet.value = true
  window.__lcarsPairResult = result
  request('pair')
}
const close = () => {
  if (!sheet.value) return
  clear()
  sheet.value = false
  delete window.__lcarsPairResult
}
onBeforeUnmount(close)
</script>

<style scoped>
.invite { position: absolute; top: 2px; right: 0; width: 116px; height: 23px; font-size: 12px; }
.sheet { position: absolute; z-index: 8; inset: 0; background: #000; }
.top { display: flex; gap: 6px; align-items: center; font-size: 15px; color: var(--ft); }
.top i { height: 6px; background: var(--g2); flex: 1; }
.qr { position: absolute; left: 0; top: 25px; width: 186px; height: 186px; display: grid; place-items: center; color: var(--g3); background: var(--g1); font-size: 68px; }
.qr img { width: 100%; height: 100%; }
.right { position: absolute; top: 33px; left: 199px; right: 0; height: 171px; }
.status { font-size: 17px; }
.hint { margin-top: 13px; font-size: 13px; line-height: 19px; color: var(--g5); text-transform: none; }
.new { position: absolute; bottom: 0; left: 0; width: 100%; height: 37px; }
.actions { display: flex; gap: 5px; position: absolute; bottom: 4px; width: 100%; }
.actions .lb { flex: 1; height: 42px; font-size: 14px; }
</style>
