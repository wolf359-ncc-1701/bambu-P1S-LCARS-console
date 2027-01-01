import { computed, onMounted, onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue'
import { play } from '../../frontend/src/lcars/sfx'
import { query, drop } from './transport'

export const messages = {
  joining:'正在加入队内网络', network:'网络不可用', auth:'请联系管理员更新入网授权',
  approval:'等待网络管理员批准', provision:'入网配置不可用', abi:'此设备不支持网络模块',
  peer:'等待 G7 授权或上线', policy:'设备权限与队内策略不符', unavailable:'数据已过期',
  unreachable:'暂时连不上 G7', timeout:'连接超时', offline:'等待 G7 控制台上线',
  invalid:'指令或数据无效', job:'当前没有可操作的打印任务', stale:'状态已变化，请重新操作',
  busy:'控制台正忙', confirm:'确认已失效，请重新操作', locked:'设备保护中，操作已锁定',
  refused:'设备拒绝了指令', camera:'等待打印机画面', unconfirmed:'未收到确认，请核对实际状态',
}
const protectedActions = new Set(['stopPrint','resumePrint','bedSet','nozzleSet','chamberSet','afterOff'])
export function useStation(page) {
  const data = shallowRef(null)
  const status = ref('joining')
  const station = ref('')
  const time = ref(Date.now())
  const readAt = ref(0)
  const rtt = ref(0)
  const loading = ref(false)
  const pending = ref(false)
  const notice = ref('')
  const popup = shallowRef(null)
  const camera = reactive({ src:'', full:false, high:false, loading:false, stamp:0, message:'' })
  const enabled = ref(!document.hidden)
  const p = computed(() => data.value?.print)
  const c = computed(() => data.value?.chamber)
  let epoch = 1, pollTimer, frameTimer, frameEpoch = 0, clock, noteTimer, expired
  const online = computed(() => enabled.value && data.value && !status.value && time.value - readAt.value < 16000)
  const writable = computed(() => !!(online.value && !pending.value && !data.value.busy && p.value?.writable))
  const heat = computed(() => !!(online.value && !pending.value && !data.value.busy && c.value?.writable))
  const history = ref([])
  function note(msg, sound = 'deny') {
    notice.value = msg
    play(sound)
    clearTimeout(noteTimer)
    noteTimer = setTimeout(() => { notice.value = '' }, 4200)
  }
  function clearNotice() {
    clearTimeout(noteTimer)
    notice.value=''
  }
  function schedule(delay) {
    clearTimeout(pollTimer)
    if (!enabled.value) return
    pollTimer = setTimeout(read, delay)
  }
  function cancel() {
    clearTimeout(expired)
    popup.value = null
  }
  async function read() {
    if (!enabled.value || loading.value) return
    if (pending.value) return schedule(1000)
    clearTimeout(pollTimer)
    const e = epoch, start = performance.now()
    loading.value = true
    const s = await query({call:'state'})
    if (!station.value) {
      const label = window.Station?.stationLabel?.()
      if (typeof label === 'string' && /^[a-f0-9]{10}$/.test(label)) station.value = label
    }
    if (e !== epoch) return
    loading.value = false
    if (pending.value) return schedule(1000)
    if (!s.ok || s.version !== 1 || !s.chamber || !s.revision) {
      if (!status.value) clearNotice()
      status.value = s.error || 'invalid'
      if (popup.value) cancel()
      schedule(status.value === 'joining' ? 1000 : 3000)
      return
    }
    data.value = s
    rtt.value = Math.round(performance.now()-start)
    time.value = readAt.value = Date.now()
    status.value = ''
    if (popup.value && s.revision !== popup.value.revision) { cancel(); note(messages.stale) }
    const last = history.value[history.value.length-1]
    if (last && time.value - last.t > 24000) history.value=[]
    if (s.chamber.live && typeof s.chamber.temp === 'number') {
      history.value.push({t: time.value, v: s.chamber.temp})
      if (history.value.length>75) history.value.shift()
    }
    schedule(page.value === 3 ? 4200 : 2200)
  }
  async function act(cmd, value, title) {
    if (!online.value || pending.value || popup.value || data.value.busy) return
    const req = {cmd, value, revision:data.value.revision, title}
    if (!protectedActions.has(cmd)) return send(req)
    const e = epoch
    pending.value = true
    const start = Date.now()
    const result = await query({call:'prepare',cmd,value,revision:req.revision})
    if (e !== epoch) return
    pending.value = false
    if (!result.ok || !result.confirm || Date.now()-start > 9000) {
      note(messages[result.error] || messages.stale)
      schedule(100)
      return
    }
    popup.value = {...req, confirm:result.confirm, until:start+11500}
    play('confirm')
    expired = setTimeout(() => { cancel(); note(messages.confirm) }, Math.max(0,start+11500-Date.now()))
  }
  async function send(req) {
    cancel()
    if (pending.value || !req || !online.value || req.revision !== data.value.revision ||
        (req.until && Date.now()>=req.until)) { note(messages.stale); return }
    const e = epoch
    const {cmd,value,revision,confirm} = req
    pending.value = true
    play('commit')
    const result = await query({call:'send',cmd,value,revision,confirm})
    if (e !== epoch) return
    pending.value = false
    if (result.ok) note('已提交 · '+req.title, 'ok')
    else note(messages[result.error] || messages.unconfirmed)
    // Invalidate the previous control token. An explicit new tap always
    // requires a new read, even if the response was lost.
    if (data.value) data.value = {...data.value, busy:true}
    schedule(250)
  }
  async function frame(full=false) {
    clearTimeout(frameTimer)
    if (!enabled.value || page.value!==3) return
    if (camera.loading) { if (full) camera.high=true; return }
    if (!full) camera.full=false
    if (!online.value || pending.value) {
      if (full) {
        camera.high=false
        note(online.value ? messages.busy : messages.unavailable)
      }
      frameTimer=setTimeout(frame,1200)
      return
    }
    const ticket = frameEpoch
    camera.high=full
    camera.loading=true
    camera.message=full?'读取高清原图':'接收画面'
    const result = await query({call:full?'still':'frame'})
    if (ticket!==frameEpoch) return
    camera.loading=false
    if (result.ok && result.photo) {
      camera.src=result.photo
      camera.stamp=Date.now()
      camera.full=full
      camera.message=''
    } else camera.message=messages[result.error] || messages.camera
    if (!full && camera.high) return frame(true)
    camera.high=false
    if (!camera.full) frameTimer=setTimeout(frame, result.ok ? 550 : 2300)
  }
  function resetFrame() {
    clearTimeout(frameTimer)
    frameEpoch++
    Object.assign(camera,{src:'',full:false,high:false,loading:false,stamp:0,message:''})
    if (page.value===3 && enabled.value) void frame()
  }
  function visible(yes) {
    if (enabled.value===yes) return
    enabled.value=yes
    ++epoch
    drop(); cancel()
    clearTimeout(pollTimer)
    loading.value=false
    pending.value=false
    status.value='joining'
    clearNotice()
    resetFrame()
    if (yes) read()
  }
  function visibility() {visible(!document.hidden)}
  watch(page,resetFrame)
  onMounted(()=>{
    window.teamVisible=visible
    document.addEventListener('visibilitychange',visibility)
    clock=setInterval(()=>{time.value=Date.now()},500)
    read()
  })
  onBeforeUnmount(()=>{
    visible(false)
    clearInterval(clock)
    clearTimeout(noteTimer)
    delete window.teamVisible
    document.removeEventListener('visibilitychange',visibility)
  })
  return { station, data, p, c, heat, writable, online, rtt, status, time, readAt, loading, pending, camera, frame, popup, cancel,
    history, read, act, send, note, notice }
}
