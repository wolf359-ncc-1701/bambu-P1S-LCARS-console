<template>
  <div class="vm">
    <div class="head" :class="{ audio: config.audioAvailable }">
      <LToggle compact :label="t('x.v_model_toggle')" :on="enabled" :disabled="disabled" @toggle="enabled = $event" />
      <LToggle v-if="config.audioAvailable" compact :label="t('x.v_audio_toggle')" :on="!!config.dictation"
        :disabled="disabled || dirty" @toggle="configureDictation($event)" />
      <span v-if="config.audioAvailable" class="ell source">MiMo</span>
      <span v-else class="ell">{{ t('x.v_model_note') }}</span>
    </div>
    <label class="field">
      <span>{{ t('x.v_url') }}</span>
      <input v-model="url" type="url" inputmode="url" autocapitalize="off" autocomplete="off" :spellcheck="false"
        maxlength="2048" placeholder="https://api.openai.com/v1" :disabled="disabled" @keydown.enter.prevent="nameEl?.focus()" />
    </label>
    <label class="field">
      <span>{{ t('x.v_name') }}</span>
      <input ref="nameEl" v-model="name" autocapitalize="off" autocomplete="off" :spellcheck="false" maxlength="256"
        placeholder="model-id" :disabled="disabled" @keydown.enter.prevent="nameEl?.blur()" />
    </label>
    <div class="keys">
      <span class="key">API KEY</span>
      <span class="key-state ell" :class="{ stored: config.hasKey }">{{ t(config.hasKey ? 'x.v_key_set' : 'x.v_key_none') }}</span>
      <LBtn tone="c2" shape="pl" :label="t(config.hasKey ? 'x.v_key_new' : 'x.v_key_add')"
        :disabled="disabled || !config.available || !url.trim() || !name.trim()" @press="save('enter')" />
      <LBtn tone="g3" shape="pr" :label="t('x.v_key_clear')" :disabled="disabled || !config.hasKey" @press="save('clear')" />
    </div>
    <div class="foot">
      <div class="notes">
        <div class="msg ell" role="status" :class="{ bad: error }">{{ message }}</div>
        <div v-if="config.audioAvailable" class="note ell">{{ t(config.dictation ? 'x.v_audio_note' : 'x.v_model_note') }}</div>
        <div v-else-if="model.supported" class="note ell">{{ t(config.available ? 'x.v_https' : 'x.vm_key_unavailable') }}</div>
        <div v-else class="note ell">{{ t('x.v_private_link') }}</div>
      </div>
      <LBtn tone="g3" shape="pl" :label="t('x.v_test')" :disabled="disabled || !config.enabled || dirty" @press="testModel" />
      <LBtn tone="o3" shape="pr" :label="t('x.v_save')" :disabled="disabled || !dirty" @press="save('keep')" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { configureDictation, configureModel, model, testModel, type KeyAction } from '../voice/model'
import LBtn from './LBtn.vue'
import LToggle from './LToggle.vue'

const props = defineProps<{ locked: boolean }>()
const { t } = useI18n()
const config = computed(() => model.config)
const url = ref('')
const name = ref('')
const nameEl = ref<HTMLInputElement | null>(null)
const enabled = ref(false)
const disabled = computed(() => !model.supported || model.busy || props.locked)
const dirty = computed(() => url.value.trim() !== config.value.baseUrl || name.value.trim() !== config.value.model ||
  enabled.value !== config.value.enabled)
watch(() => model.revision, () => {
  enabled.value = config.value.enabled
  url.value = config.value.baseUrl
  name.value = config.value.model
}, { immediate: true })
watch([url, name, enabled], () => {
  if (!model.busy && dirty.value) model.result = ''
})
const error = computed(() => !!model.result && !['saved', 'verified', 'testing', 'cancelled'].includes(model.result))
const message = computed(() => {
  if (!model.supported) return t('x.v_model_app')
  if (model.busy && model.result !== 'testing') return t('x.v_model_busy')
  if (model.result) return t('x.vm_' + model.result)
  if (dirty.value) return t('x.v_model_dirty')
  if (config.value.dictation) return t('x.v_audio_ok')
  return t(config.value.enabled ? 'x.v_model_ok' : 'x.v_private_link')
})
const save = (key: KeyAction) => {
  if (disabled.value) return
  configureModel(enabled.value, url.value, name.value, key)
}
</script>

<style scoped>
.vm { display: grid; grid-template-rows: 34px 28px 28px 29px 34px; row-gap: 4px; font-size: 13px; }
.head, .keys, .foot, .field { display: grid; align-items: center; column-gap: 3px; }
.head { grid-template-columns: 37% 1fr; }
.head.audio { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 59px; }
.head.audio .source { text-align: center; margin: 0; color: var(--c4); border-left: 3px solid var(--c2); }
.head > span { margin-left: 5px; font-size: 12px; color: var(--g5); }
.field { grid-template-columns: 80px minmax(0, 1fr); }
.field span, .key { display: flex; align-items: center; height: 100%; padding-left: 8px; background: var(--g2); color: var(--g6); }
.field:focus-within span { color: black; background: var(--c4); }
.field input {
  min-width: 0; width: 100%; height: 28px; outline: 0; color: var(--c5); background: var(--g1);
  font: 13px/26px var(--lfont-body); border: 0; border-bottom: 2px solid var(--g3); padding: 0 8px;
  border-radius: 0; text-transform: none; touch-action: auto; user-select: text; -webkit-user-select: text;
}
.field input:focus { border-color: var(--c4); }
.field input::placeholder { color: var(--g5); }
.keys { grid-template-columns: 80px minmax(0, 1fr) 108px 62px; }
.key-state { color: var(--g5); padding-left: 8px; letter-spacing: .03em; }
.stored { color: var(--c4); }
.foot { grid-template-columns: minmax(0, 1fr) 95px 75px; }
.vm :deep(.lb) { height: 100%; font-size: 12px; }
.notes { min-width: 0; align-self: stretch; border-left: 5px solid var(--c2); padding-left: 6px; }
.msg { color: var(--c4); font-size: 13px; line-height: 18px; }
.msg.bad { color: var(--o5); }
.note { color: var(--g5); font-size: 11px; line-height: 14px; }
</style>
