<template>
  <div class="g7">
    <div class="hd">
      <strong>{{ zh ? '仓温控制' : 'CHAMBER CONTROL' }}</strong>
      <i></i><span class="num">G7 • {{ peer.route === 'lan' ? 'LAN' : peer.route === 'relay' ? 'WSS' : 'LINK' }}</span>
    </div>
    <div class="line">
      <span>{{ zh ? '状态' : 'STATUS' }}</span>
      <b class="ell" :class="online ? 'c-c4' : 'c-o4'">{{ status }}</b>
      <span v-if="online && chamberLive()" class="num temp">{{ ch.temp.toFixed(1) }}°{{ ch.unit }}</span>
    </div>
    <div v-if="manual && peer.host && peer.host !== 'G7'" class="line">
      <label for="g7-ip">{{ zh ? '局域网地址' : 'LAN ADDRESS' }}</label>
      <input id="g7-ip" v-model.trim="ip" type="text" class="num" maxlength="15" inputmode="decimal" :disabled="busy"
        autocomplete="off" spellcheck="false" />
      <LBtn class="refresh" :label="ip === peer.host ? (zh ? '重连' : 'RETRY') : (zh ? '更新' : 'APPLY')"
        tone="c2" shape="pr" :disabled="busy || !ip" @press="connect" />
    </div>
    <div v-else class="line">
      <span>{{ zh ? '恒温目标' : 'HOLD TARGET' }}</span>
      <b class="num c-o4">{{ online && ch.hold.on ? ch.hold.target.toFixed(1) + '°C' : '—' }}</b>
      <b v-if="online && ch.afterPrint" class="c-c4 timer">{{ zh ? '本单结束关闭' : 'STOP AFTER PRINT' }}</b>
    </div>
    <div v-if="!manual" class="tools">
      <LBtn class="auto" :label="zh ? '重新同步' : 'SYNC G7'" tone="c2" shape="pl" dot :disabled="busy" @press="sync" />
      <LBtn :label="zh ? '连接设置' : 'CONNECTION'" tone="g3" @press="router.replace('/setting?v=comms')" />
      <LBtn class="more" :label="zh ? '手动连接' : 'MANUAL'" tone="g2" shape="pr" :disabled="busy" @press="manual = true" />
    </div>
    <div v-else class="tools">
      <LBtn class="auto" :label="zh ? '自动同步' : 'AUTO'" tone="c2" shape="pl" :disabled="busy" @press="sync" />
      <LBtn class="pair-qr" :label="zh ? '扫码' : 'SCAN'" tone="o3" :disabled="busy" @press="pair('qr')" />
      <LBtn class="pair-file" :label="zh ? '导入文件' : 'IMPORT'" tone="c2" :disabled="busy" @press="pair('file')" />
      <LBtn v-if="peer.host" class="forget" :label="zh ? '断开' : 'UNLINK'" tone="g2" shape="pr" :disabled="busy" @press="forget" />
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
import { pairG7, peer, recent, refresh, samePrinter, selectG7, unpairG7 } from '../chamberPeer'
import { demo } from '../demo'
import { confirmPanel, openChamberHistory } from '../ui'

const emit = defineEmits<{ monitor: [] }>()
const { t, locale } = useI18n()
const router = useRouter()
const zh = computed(() => locale.value.startsWith('zh'))
const ip = ref(peer.host === 'G7' ? '' : peer.host)
const manual = ref(false)
const sync = () => {
  manual.value = false
  problem.value = false
  void selectG7(true)
}
const problem = ref(false)
const busy = computed(() => demo.on || peer.busy || peer.pairing)
const now = ref(Date.now())
const online = computed(() => {
  void now.value
  return recent()
})
const status = computed(() => {
  const z = zh.value
  if (peer.pairing || (peer.pending && !peer.linked)) return z ? '连接 G7 中' : 'CONNECTING'
  if (!peer.host) return z ? '等待连接' : 'NOT LINKED'
  if (!online.value) return z ? 'G7 未连接' : 'G7 OFFLINE'
  if (!samePrinter()) return z ? '打印机不符' : 'PRINTER MISMATCH'
  if (demo.on || !peer.writable) return z ? '已连接 · 控制锁定' : 'CONNECTED · LOCKED'
  return z ? '已同步 · G7 执行' : 'SYNCED · RUNS ON G7'
})
const help = computed(() => {
  const z = zh.value
  if (problem.value) return z ? '请检查 G7 的共享设置和连接文件。' : 'CHECK G7 SHARING AND YOUR LINK FILE.'
  if (manual.value) return z ? '手动连接可使用 G7 提供的二维码或仓温文件。' : 'SCAN A G7 CODE OR IMPORT A CHAMBER FILE.'
  if (!peer.host) return z ? '在连接设置中登录同一台打印机，保存 G7 画面连接后自动同步。'
    : 'SIGN IN TO THE SAME PRINTER AND SAVE THE G7 CAMERA LINK TO SYNC.'
  if (!online.value) return z ? '请检查打印机账户、G7 共享与网络。连接恢复后会自动同步。'
    : 'CHECK YOUR PRINTER ACCOUNT AND G7 CONNECTION. SYNC WILL RESUME AUTOMATICALLY.'
  if (!samePrinter()) return z ? '请切换至 G7 当前连接的打印机。' : 'SELECT THE PRINTER CONNECTED TO G7.'
  return z ? '恒温、定时和计划由 G7 持续执行。退出 iPhone 应用不影响恒温。'
    : 'G7 MAINTAINS THE TEMPERATURE AND TIMERS EVEN AFTER YOU CLOSE THIS APP.'
})
const pair = async (source: 'qr' | 'file' | 'host') => {
  problem.value = false
  const ok = await pairG7(source, ip.value)
  if (ok) { ip.value = peer.host; manual.value = false }
  else problem.value = true
}
const connect = () => {
  problem.value = false
  if (ip.value !== peer.host) void pair('host')
  else void refresh()
}
const forget = async () => {
  const ok = await confirmPanel({ title: zh.value ? '断开共享' : 'UNLINK G7',
    body: zh.value ? '关闭本机自动同步并移除手动连接，G7 将继续执行原计划。' : 'DISABLE AUTO SYNC AND REMOVE THE SAVED KEY. G7 WILL CONTINUE RUNNING.',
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
.timer { margin-left: auto; }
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
