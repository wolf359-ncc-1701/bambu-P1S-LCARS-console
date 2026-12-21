<template>
  <div class="g7">
    <div class="hd">
      <strong>{{ zh ? '仓温控制' : 'CHAMBER CONTROL' }}</strong>
      <i></i><span class="num">G7 • LAN</span>
    </div>
    <div class="line">
      <span>{{ zh ? '状态' : 'STATUS' }}</span>
      <b class="ell" :class="online ? 'c-c4' : 'c-o4'">{{ status }}</b>
      <span v-if="online && chamberLive()" class="num temp">{{ ch.temp.toFixed(1) }}°{{ ch.unit }}</span>
    </div>
    <div class="line">
      <label for="g7-ip">{{ zh ? '局域网地址' : 'LAN ADDRESS' }}</label>
      <input id="g7-ip" v-model.trim="ip" type="text" class="num" maxlength="15" inputmode="decimal" :disabled="!peer.host || busy"
        autocomplete="off" spellcheck="false" :placeholder="zh ? '配对时自动填写' : 'SET AT PAIRING'" />
      <LBtn v-if="peer.host" class="refresh" :label="ip === peer.host ? (zh ? '重连' : 'RETRY') : (zh ? '更新' : 'APPLY')"
        tone="c2" shape="pr" :disabled="busy || !ip" @press="connect" />
    </div>
    <div class="tools">
      <LBtn class="pair-qr" :label="zh ? '扫码配对' : 'SCAN QR'" tone="o3" shape="pl" dot :disabled="busy" @press="pair('qr')" />
      <LBtn class="pair-file" :label="zh ? '导入配对文件' : 'IMPORT FILE'" tone="c2" :disabled="busy" @press="pair('file')" />
      <LBtn v-if="peer.host" class="forget" :label="zh ? '解除配对' : 'UNPAIR'" tone="g2" shape="pr" :disabled="busy" @press="forget" />
      <LBtn v-else :label="zh ? '仅看温度' : 'MONITOR'" tone="g2" shape="pr" :disabled="busy" @press="emit('monitor')" />
    </div>
    <div class="guide body-t" :class="{ 'c-o4': problem }" role="status">{{ help }}</div>
    <div class="cta">
      <LBtn :label="t('x.ch_hist_open')" tone="c2" shape="pl" :disabled="!online" @press="openChamberHistory()" />
      <LBtn class="control" :label="zh ? '仓温控制' : 'CONTROL'" tone="o3" shape="pr" dot @press="router.replace('/control?m=chamber')" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import LBtn from './LBtn.vue'
import { chamber as ch, chamberLive } from '../chamber'
import { pairG7, peer, recent, refresh, samePrinter, unpairG7 } from '../chamberPeer'
import { demo } from '../demo'
import { confirmPanel, openChamberHistory } from '../ui'

const emit = defineEmits<{ monitor: [] }>()
const { t, locale } = useI18n()
const router = useRouter()
const zh = computed(() => locale.value.startsWith('zh'))
const ip = ref(peer.host)
const problem = ref(false)
const busy = computed(() => demo.on || peer.busy || peer.pairing)
const now = ref(Date.now())
const online = computed(() => {
  void now.value
  return recent()
})
const status = computed(() => {
  const z = zh.value
  if (peer.pairing) return z ? '正在配对' : 'PAIRING'
  if (!peer.host) return z ? '等待配对' : 'NOT PAIRED'
  if (!online.value) return z ? 'G7 未连接' : 'G7 OFFLINE'
  if (!samePrinter()) return z ? '打印机不符' : 'PRINTER MISMATCH'
  if (demo.on || !peer.writable) return z ? '已连接 · 控制锁定' : 'CONNECTED · LOCKED'
  return z ? '已同步 · G7 执行' : 'SYNCED · RUNS ON G7'
})
const help = computed(() => {
  const z = zh.value
  if (problem.value) return z ? '未完成配对。请核对局域网权限、Wi-Fi 和配对文件。'
    : 'CHECK LOCAL NETWORK PERMISSION, WI-FI AND PAIRING FILE.'
  if (!peer.host) return z ? '两台手机连接同一局域网。在 G7 设置 → 仓温 → 配对 iPhone 扫码，或导入仓温配对文件。'
    : 'ON THE SAME WI-FI, SCAN THE CODE UNDER G7 SETTINGS → CHAMBER OR IMPORT THE CHAMBER FILE.'
  if (!online.value) return z ? '请检查 Wi-Fi 和本地网络权限。G7 地址变更时可在上方更新。'
    : 'CHECK WI-FI AND LOCAL NETWORK PERMISSION. UPDATE THE ADDRESS ABOVE IF IT CHANGED.'
  if (!samePrinter()) return z ? '请切换至 G7 当前连接的打印机。' : 'SELECT THE PRINTER CONNECTED TO G7.'
  return z ? '恒温、定时和计划由 G7 持续执行。退出 iPhone 应用不影响恒温。'
    : 'G7 MAINTAINS THE TEMPERATURE AND TIMERS EVEN AFTER YOU CLOSE THIS APP.'
})
const pair = async (source: 'qr' | 'file' | 'host') => {
  problem.value = false
  const ok = await pairG7(source, ip.value)
  if (ok) ip.value = peer.host
  else problem.value = true
}
const connect = () => {
  problem.value = false
  if (ip.value !== peer.host) void pair('host')
  else void refresh()
}
const forget = async () => {
  const ok = await confirmPanel({ title: zh.value ? '解除配对' : 'UNPAIR G7',
    body: zh.value ? '删除本机的仓温密钥，G7 将继续执行原计划。' : 'REMOVE THIS KEY. G7 WILL CONTINUE RUNNING.',
    ok: t('x.confirm'), cancel: t('x.cancel'), tone: 'r' })
  if (!ok) return
  try { await unpairG7(); ip.value = peer.host; problem.value = false } catch { problem.value = true }
}
let clock = 0
onMounted(() => {
  void refresh()
  clock = window.setInterval(() => { now.value = Date.now() }, 1000)
})
onBeforeUnmount(() => window.clearInterval(clock))
</script>

<style scoped>
.g7 { height: 268px; position: relative; }
.hd, .line, .tools, .cta { display: flex; align-items: center; gap: 5px; }
.hd { height: 24px; color: var(--ft); font-size: 15px; }
.hd strong { font-weight: 600; }
.hd i { flex: 1; height: 6px; background: var(--g1); }
.hd .num { font-size: 14px; color: var(--c4); }
.line { height: 38px; border-bottom: 1px solid var(--g1); }
.line > :first-child { width: 96px; color: var(--g5); font-size: 13px; }
.line b { font-size: 16px; font-weight: 500; }
.temp { margin-left: auto; font-size: 22px; color: var(--c5); }
.line input { flex: 1; min-width: 0; height: 29px; font-size: 18px; color: var(--o5); background: var(--g1); border: 0; border-bottom: 2px solid var(--o4); padding: 0 8px; }
.line input:disabled { color: var(--g5); font: 12px var(--lfont-body); }
.refresh { width: 84px; height: 29px; font-size: 13px; }
.tools { margin-top: 9px; gap: 4px; }
.tools .lb { height: 36px; flex: 1; font-size: 14px; }
.tools .pair-file { flex: 1.15; }
.guide { margin-top: 12px; font-size: 13px; line-height: 19px; color: var(--g5); text-transform: none; }
.cta { position: absolute; inset: auto 0 4px; }
.cta .lb { flex: 1; height: 42px; font-size: 15px; }
.cta .control { flex: 1.18; }
</style>
