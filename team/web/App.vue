<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import LHoloPrinter from '../../frontend/src/lcars/components/LHoloPrinter.vue'
import LPrinter3D from '../../frontend/src/lcars/components/LPrinter3D.vue'
import { stage } from '../../frontend/src/lcars/stage'
import { elbow } from '../../frontend/src/lcars/geom'
import { initSound, play, sound, setSound } from '../../frontend/src/lcars/sfx'
import { useStation, messages } from './useStation'
import Adjust from './Adjust.vue'

const page=ref(0)
const { station, data, p, c, heat, writable, online, rtt, status, time, readAt, loading, pending, camera, frame, popup, cancel,
  history, read, act, send, notice } = useStation(page)
const names=['主页','打印控制','仓温控制','摄像头','通信']
const codes=['401','247','326','117','501']
const frameBars = [
  elbow({x:4,y:4,w:236,h:52,bar:8,stem:92,R:20,r:10,corner:'bl'}),
  elbow({x:4,y:62,w:236,h:30,bar:8,stem:92,R:20,r:10,corner:'tl'}),
  elbow({x:4,y:322,w:236,h:34,bar:6,stem:92,R:20,r:10,corner:'bl'})]
const pose = ref({})
const fit=()=>{
  const area=document.getElementById('surface')
  const width=area.clientWidth, height=area.clientHeight
  const rotate=width<height
  const w= Math.max(width,height), h=Math.min(width,height)
  const scale = Math.min(w/640,h/360)
  stage.scale=scale
  stage.w=Math.max(640,Math.min(900,w/scale))
  const x=(width-stage.w*scale)/2, y=(height-360*scale)/2
  pose.value={width:stage.w+'px',left:rotate?'50%':x+'px',top:rotate?'50%':y+'px',
    transform:rotate?'rotate(90deg) scale('+scale+') translate(-50%,-50%)':'scale('+scale+')'}
}
const clock = t=>new Date(t).toTimeString().slice(0,8)
const temp = n=>typeof n==='number'? Number(n.toFixed(1))+'°':'—'
const tempInt = n=>typeof n==='number'?Math.round(n)+'°':'—'
const mins = n=>n==null?'—':(n>=60?Math.floor(n/60)+'时':'')+n%60+'分'
const phase = computed(()=>({IDLE:'待机',FINISH:'打印完成',PREPARE:'准备中',RUNNING:'打印中',PAUSE:'已暂停',FAILED:'任务失败'})[p.value?.phase]||'等待打印机')
const relay=computed(()=>data.value?.via==='relay')
const health=computed(()=>!online.value?(messages[status.value]||messages.unavailable):!p.value?'等待打印机':p.value.fault?'设备告警':!c.value?.live?'仓温离线':'状态正常')
const fans=computed(()=>({part:p.value?.fans[0]||0,aux:p.value?.fans[1]||0,chamber:p.value?.fans[2]||0}))
const powered=computed(()=> !!(c.value?.live && c.value?.hold && !c.value.stopped))
const heatMode=computed(()=> !online.value||!c.value?.live?'离线':c.value.stopped?'已停机':c.value.hold?'恒温中':'待机')
const modelWidth = computed(()=>Math.round((stage.w-124)*0.39))
const cam = computed(()=>({yaw:-.58,pitch:.37,s:Math.min(.279,modelWidth.value/796),ox:modelWidth.value/2,oy:111}))
const holo=ref(true), audio=ref(sound.on)
const toggleSound=()=>{audio.value=!audio.value;setSound(audio.value)}
const views=['喷嘴','热床','部件风扇','辅助风扇','仓内风扇','打印速度']
const options=[
 {cmd:'nozzleSet',min:0,max:300,step:5,unit:'°C',marks:[0,200,220,240,260]},
 {cmd:'bedSet',min:0,max:100,step:5,unit:'°C',marks:[0,35,55,65,90]},
 ...['partFanSet','auxFanSet','chamberFanSet'].map(cmd=>({cmd,min:0,max:100,step:5,unit:'%',marks:[0,25,50,75,100]}))]
const chamber={cmd:'chamberSet',min:20,max:55,step:.5,unit:'°C',marks:[30,35,40,45,53]}
const timers={cmd:'chamberStopIn',min:1,max:720,step:5,unit:'分',marks:[15,30,60,90,120]}
const speeds=['静音','标准','运动','狂飙']
const values=[50,100,124,166]
const selected=ref(0), timer=ref(false)
const valueAt = i=> p.value ? [p.value.nozzleTarget,p.value.bedTarget,...p.value.fans,p.value.speed][i]:null
const reading = i=> i===0?tempInt(p.value?.nozzle):i===1?tempInt(p.value?.bed):i===5?
 (values[valueAt(i)-1]?values[valueAt(i)-1]+'%':'—'):valueAt(i)!=null?valueAt(i)+'%':'—'
function go(i,select) {
  if(popup.value)return
  if(select!==undefined)selected.value=select
  timer.value=false
  page.value=i
  play('nav')
}
function choose(i){selected.value=i;play('press')}
const spec = computed(()=>page.value===2?(timer.value?timers:chamber):options[selected.value])
const title = computed(()=>page.value===2?(timer.value?'定时关闭':'恒温目标'):views[selected.value])
const base = computed(()=>page.value===2?(timer.value?30:c.value?.target??35):valueAt(selected.value))
const printable=computed(()=>writable.value&&!p.value?.fault&&['IDLE','FINISH','PAUSE','RUNNING'].includes(p.value?.phase))
const allowed = computed(()=>page.value===2?heat.value&&(timer.value||c.value?.guard):printable.value&&base.value!=null)
function submit(n) {
  const s=spec.value
  act(s.cmd,s.cmd==='chamberSet'?Math.round(n*10):n,title.value+' '+n+s.unit)
}
const pauses=computed(()=>p.value?.phase==='PAUSE')
const progress = computed(()=>Math.max(0,Math.min(100,p.value?.percent??0)))
const chart=computed(()=>{
  const series=history.value
  const pts=series.map(s=>s.v)
  const low=Math.min(...pts, c.value?.target??35)-.8, high=Math.max(...pts, c.value?.target??35)+.8
  const y=n=>Math.max(2,Math.min(60,61-60*(n-low)/(high-low)))
  return { coords:series.map((s,i)=>(i/(series.length-1||1)*210)+','+y(s.v)).join(' '),
    goal:y(c.value?.target??35), last:y(series[series.length-1]?.v??low) }
})
const light=()=>act(p.value.light?'lightOff':'lightOn',undefined,p.value.light?'关闭照明':'开启照明')
const oldFrame=computed(()=>!!camera.stamp&&time.value-camera.stamp>15000)
const stamp=computed(()=>readAt.value?clock(readAt.value):'—')
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
onMounted(()=>{
  fit()
  window.addEventListener('resize',fit)
  if (localStorage.getItem('lcars_sound')===null) sound.on=audio.value=true
  initSound(()=>false)
})
onBeforeUnmount(()=>window.removeEventListener('resize',fit))
</script>

<template>
<div id="surface"><main class="lcars" data-tier="high" :style="pose">
  <svg class="frame" :width="stage.w" height="360" aria-hidden="true">
    <path v-for="(part,i) in frameBars" :key="i" :d="part" :class="i===2?'b':'a'"/>
    <rect x="86" y="9" width="5" height="5"/><rect x="86" y="343" width="5" height="5"/>
    <rect class="b" x="244" y="48" width="136" height="8"/><rect class="c" x="384" y="48" width="68" height="8"/>
    <rect class="a" x="456" y="48" width="132" height="8"/><rect class="b" x="592" y="48" :width="stage.w-596" height="8"/>
    <rect class="c" x="244" y="62" width="86" height="8"/><rect class="a" x="334" y="62" width="166" height="8"/>
    <rect class="b" x="504" y="62" width="56" height="8"/><rect class="a" x="564" y="62" :width="stage.w-568" height="8"/>
    <rect class="a" x="244" y="350" width="156" height="6"/><rect class="c" x="404" y="350" width="66" height="6"/>
    <rect class="b" x="474" y="350" :width="stage.w-478" height="6"/>
    <rect v-for="n in 5" :key="'t'+n" :x="438+n*22" y="50" width="11" height="4" :opacity="n%2?.85:.4"/>
    <rect v-for="n in 6" :key="'u'+n" :x="339+n*21" y="64" width="12" height="4" :opacity="1-n*.13"/>
    <g :class="['pulse',{live:online}]">
      <circle v-for="n in 6" :key="n" :cx="384+n*10" cy="52" r="2.6" :style="{animationDelay:n*.17+'s'}"/>
      <circle v-for="n in 5" :key="'b'+n" :cx="404+n*10" cy="353" r="2" :style="{animationDelay:n*.23+'s'}"/>
    </g>
  </svg>
  <div class="brand">P1S<small>LCARS · TEAM</small></div>
  <header>
    <button class="health" :class="{down:!online,warning:online&&p?.fault}" @click="go(4)">
      <span>{{health}}</span><b>{{pending?'指令传输':online?'G7 已连接':'重新连接'}}</b>
      <small>G7&nbsp; • &nbsp;{{online?(relay?'TLS RELAY':'TAILSCALE'):'LINK'}}&nbsp; / &nbsp;{{online?rtt+' MS':'STANDBY'}}</small>
    </button>
    <time>{{clock(time)}}</time>
    <div class="heading">{{names[page]}}<small>{{codes[page]}}</small></div>
  </header>
  <nav>
    <button v-for="(label,i) in names" :key="i" :class="{selected:i===page}" @click="go(i)">
      <small>0{{i+1}}-{{codes[i]}}</small>{{label}}
    </button>
  </nav>
  <span class="navfoot">{{online?'NET • 01':'NET • 00'}}</span>
  <aside class="edge" :class="{connected:online}"><i/><b/><i/><b/></aside>
  <Transition name="switch" mode="out-in">
  <section :key="page" :class="['view','view'+page,{outdated:!online}]">
    <template v-if="page===0">
      <div class="overview" :style="{width:modelWidth+'px'}">
        <LHoloPrinter v-if="holo" :w="modelWidth" :h="213" :cam="cam" :bed-z="123" :fans="fans"
          :show="{rings:true,heater:true}" :states="{chamber:p?.fault?'alert':'nominal',heater:c?.relay?'nominal':'standby'}"
          :turntable="reduced?0:64" :scan-every="reduced?0:12000" @fallback="holo=false"/>
        <svg v-else :width="modelWidth" height="213"><LPrinter3D :cam="cam" :bed-z="123" :show="{walls:true,heater:true,fans:true}" :fans="fans"/></svg>
        <button class="peek" @click="go(2)"><span>仓温 · {{heatMode}}</span><strong>{{temp(c?.temp)}}</strong></button>
      </div>
      <div class="brief">
        <div class="caption"><span>{{online?phase:'等待实时数据'}}</span><i/> <small>REPLICATOR · P1S</small></div>
        <div class="mission">
          <div class="progress">{{p?p.percent:'—'}}<small>%</small></div>
          <dl>
            <dt>层数</dt><dd>{{p?.layer??'—'}}<small> / {{p?.layers??'—'}}</small></dd>
            <dt>剩余</dt><dd>{{mins(p?.minutes)}}</dd>
            <dt>速度</dt><dd>{{reading(5)}}</dd>
          </dl>
        </div>
        <div class="tracks"><i :style="{width:progress+'%'}"/></div><div class="beam"><i/><b/></div>
        <div class="grid actions">
          <button class="metric" @click="go(1,0)">喷嘴 <strong>{{tempInt(p?.nozzle)}}<small> / {{tempInt(p?.nozzleTarget)}}</small></strong></button>
          <button class="pill yellow" :disabled="!writable||!['PAUSE','RUNNING'].includes(p?.phase)" @click="act(pauses?'resumePrint':'pausePrint',undefined,pauses?'恢复打印':'暂停打印')">{{pauses?'继续打印':'暂停打印'}}</button>
          <button class="metric" @click="go(1,1)">热床 <strong>{{tempInt(p?.bed)}}<small> / {{tempInt(p?.bedTarget)}}</small></strong></button>
          <button class="pill red" :disabled="!writable||!p?.active" @click="act('stopPrint',undefined,'停止当前打印')">停止打印</button>
          <button class="metric" @click="go(2)">恒温 <strong>{{powered?temp(c?.target):'—'}}</strong></button>
          <button class="pill cyan" @click="go(3)">查看画面</button>
        </div>
      </div>
    </template>
    <template v-if="page===1||page===2">
      <div v-if="page===1" class="equipment">
        <button v-for="(v,i) in views" :key="v" class="metric" :class="{focus:selected===i}" @click="choose(i)">{{v}}<strong>{{reading(i)}}</strong></button>
      </div>
      <div v-else class="thermal">
        <div class="caption"><span>{{heatMode}}</span><i/><small>G7 · PID</small></div>
        <div class="degree">{{temp(c?.temp)}}<small> / {{temp(c?.target)}}</small></div>
        <svg width="100%" height="65" viewBox="0 0 210 65" preserveAspectRatio="none" class="trace">
          <path v-for="y in [1,16,31,46,61]" :key="y" :d="'M0 '+y+'H210'" stroke="#29384c"/>
          <path v-if="powered" :d="'M0 '+chart.goal+'H210'" stroke="#ff977b" stroke-dasharray="4 3"/>
          <polyline v-if="history.length>1" :points="chart.coords" fill="none" stroke="#77d5fc" stroke-width="1.6"/>
          <circle v-if="history.length" :cx="history.length>1?208:2" :cy="chart.last" r="2" fill="#93e1ff"/>
        </svg>
        <div class="stat"><span>功率 {{c?.duty!=null?c.duty+'%':'—'}}</span><span>{{online&&c?.live?(c.relay?'加热中':'继电器断开'):'—'}}</span></div>
        <button class="metric" :class="{focus:!timer}" @click="timer=false;play('press')">恒温目标<strong>{{temp(c?.target)}}</strong></button>
        <button class="metric" :class="{focus:timer}" @click="timer=true;play('press')">定时关闭<strong>{{c?.timer?mins(c.timer):'—'}}</strong></button>
      </div>
      <div class="operations">
        <template v-if="page===1&&selected===5">
          <div class="caption"><span>打印速度</span><i/><small>WARP</small></div>
          <div class="speeds">
            <button v-for="(v,i) in speeds" :key="v" :disabled="!printable||!p?.active||p?.speed===i+1" :class="{current:p?.speed===i+1}" @click="act('speedSet',i+1,v)">{{v}}<strong>{{values[i]}}%</strong></button>
          </div>
        </template>
        <Adjust v-else :key="spec.cmd" :spec="spec" :title="title" :value="base" :active="page===2?powered:true" :enabled="allowed" @apply="submit" />
        <div v-if="page===2" class="bottomActions">
          <button class="cyan" :disabled="!heat||(!p?.active&&!c?.after)" @click="act(c.after?'afterOff':'chamberAfter',undefined,c.after?'取消打印后关仓':'打印后关仓')">印后关闭 · {{c?.after?'开':'关'}}</button>
          <button class="pill red" :disabled="!heat||c?.stopped" @click="act('chamberOff',undefined,'关闭仓温')">关闭仓温</button>
        </div>
        <div v-else class="bottomActions">
          <button class="yellow" :disabled="!writable||p?.light==null" @click="light">{{p?.light?'关闭照明':'打开照明'}}</button>
          <button class="pill cyan" @click="go(3)">摄像头</button>
        </div>
      </div>
    </template>
    <template v-if="page===3">
      <div class="screen">
        <img v-if="camera.src" :src="camera.src" alt="打印机实时画面" />
        <div v-else class="camwait"><i/>{{!online?health:camera.message||'等待首帧'}}</div>
        <span v-if="camera.src" class="stamp">{{camera.full?'高清抓图':oldFrame||!online?'画面已过期':'预览'}} · {{clock(camera.stamp)}}</span>
      </div>
      <div class="camButtons">
        <div class="caption"><span>画面</span><i/><small>CAM 01</small></div>
        <strong>{{p?p.percent+'%':'—'}}</strong>
        <span>{{camera.message|| (camera.full?'原图已暂停刷新':phase)}}</span>
        <button class="pill cyan" :disabled="!online||camera.high" @click="frame(!camera.full)">{{camera.full?'恢复预览':camera.high?'正在抓图':'高清抓图'}}</button>
        <button class="pill yellow" :disabled="!writable||p?.light==null" @click="light">{{p?.light?'关闭照明':'打开照明'}}</button>
        <button class="pill gray" @click="go(0)">返回主页</button>
      </div>
    </template>
    <template v-if="page===4">
      <div class="communications">
        <div class="caption"><span>队内网络</span><i/><small>{{online?(relay?'加密中继':'TAILSCALE'):'自动连接'}} · G7</small></div>
        <div class="statusLarge">{{health}}</div>
        <div class="commStats">
          <span>状态读取<strong>{{online&&rtt?rtt+' MS':'—'}}</strong></span>
          <span>最后同步<strong>{{stamp}}</strong></span>
          <span>仓温保护<strong>{{online&&c?(c.guard?'开启':'停用'):'—'}}</strong></span>
        </div>
        <div class="stationLine"><span>本机编号</span><i/> <strong>{{station?'lcars-team-'+station:'—'}}</strong></div>
        <p>{{online?(relay?'已切换至加密中继，直连恢复后自动切回。':'队内网络已连接，中继待命。'):'正在连接 G7，离线时不发送操作。'}}恒温始终由 G7 控制。</p>
        <div class="bottomActions">
          <button class="gray" @click="toggleSound">音效 · {{audio?'开':'关'}}</button>
          <button class="pill cyan" :disabled="loading||pending" @click="read">{{loading?'正在同步':'重新同步'}}</button>
        </div>
      </div>
    </template>
  </section>
  </Transition>
  <div v-if="popup" class="shade" @click.self="cancel()">
    <div class="dialog" role="dialog" aria-modal="true" aria-label="确认设备操作">
      <div class="caption"><span>确认操作</span><i/><small>G7 · {{Math.max(0,Math.ceil((popup.until-time)/1000))}} S</small></div>
      <h1>{{popup.title}}</h1>
      <p>{{popup.cmd==='stopPrint'?'本次打印会终止，无法继续。':popup.cmd==='afterOff'?'取消后，本单结束时不会自动关仓。':popup.cmd==='resumePrint'?'确认打印区域已清空，设备可以继续运动。':'操作将直接改变实体设备的温度设置。'}}</p>
      <div class="bottomActions">
        <button class="gray" @click="cancel();play('cancel')">取消</button>
        <button class="pill" :class="popup.cmd==='stopPrint'?'red':'yellow'" :disabled="pending||!online" @click="send(popup)">确认执行</button>
      </div>
    </div>
  </div>
  <div v-if="notice&&!popup" class="notice" role="status">{{notice}}</div>
</main></div>
</template>
