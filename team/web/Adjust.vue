<script setup>
import { computed, ref, watch } from 'vue'
import { play } from '../../frontend/src/lcars/sfx'
const props=defineProps({ spec:Object, title:String, value:Number, enabled:Boolean, active:Boolean })
const emit=defineEmits(['apply'])
const v=ref(0)
const dirty=ref(false)
const unit=computed(()=>props.spec.cmd==='chamberSet'?0.1:1)
const progress=computed(()=>100*(v.value-props.spec.min)/(props.spec.max-props.spec.min))
function set(n, quiet=false) {
  v.value=Math.round(Math.max(props.spec.min, Math.min(props.spec.max,n))*10)/10
  dirty.value=!quiet
  if(!quiet)play('key')
}
watch(()=>props.value,n=>set(n??props.spec.min,true),{immediate:true})
const already=computed(()=>props.spec.cmd!=='chamberStopIn'&&v.value===props.value&&props.active)
const label=computed(()=>{
  if(props.spec.cmd==='chamberStopIn') return '设置关仓计时'
  if (already.value) return '当前设定'
  if(props.spec.cmd==='chamberSet'&&!props.active) return '启动恒温'
  return '应用设定'
})
</script>
<template>
  <div class="adjust">
    <div class="caption"><span>{{title}}</span><i/><small>{{spec.min}} – {{spec.max}} {{spec.unit}}</small></div>
    <div class="value">
      <button aria-label="减少" :disabled="!enabled||v<=spec.min" @click="set(v-spec.step)">−</button>
      <strong :class="{changed:dirty}">{{enabled||value!=null?v:'—'}}<small>{{spec.unit}}</small></strong>
      <button aria-label="增加" :disabled="!enabled||v>=spec.max" @click="set(v+spec.step)">+</button>
    </div>
    <input type="range" :aria-label="title" :min="spec.min" :max="spec.max" :step="unit" :value="v" :disabled="!enabled"
      :style="{'--fill':progress+'%'}" @input="set(+$event.target.value)"/>
    <div class="marks"><button v-for="n in spec.marks" :key="n" :disabled="!enabled" :class="{current:n===v}" @click="set(n)">{{n}}</button></div>
    <button class="apply" :disabled="!enabled||already" @click="emit('apply',v)">{{label}}</button>
  </div>
</template>
