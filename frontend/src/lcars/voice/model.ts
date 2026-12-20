import { reactive } from 'vue'

/** Android owns the credential. Even the edit operation contains only an instruction to prompt. */
export type KeyAction = 'keep' | 'enter' | 'clear'
export type ModelSettings = {
  enabled: boolean, baseUrl: string, model: string, hasKey: boolean, available: boolean,
  audioAvailable?: boolean, dictation?: boolean
}
export type ModelEvent = { modelConfig?: ModelSettings, modelResult: string }
export type ModelBridge = {
  saveVoiceModel?: (enabled: boolean, baseUrl: string, model: string, operation: KeyAction) => void
  testVoiceModel?: () => void
  configureVoiceDictation?: (on: boolean) => void
}
const blank = (): ModelSettings => ({ enabled: false, baseUrl: '', model: '', hasKey: false, available: false })
export const model = reactive({
  config: blank(), supported: false, busy: false, result: '', revision: 0,
})

const bridge = () => (window as unknown as { P1ScreenBridge?: ModelBridge }).P1ScreenBridge
const known = new Set(['saved', 'verified', 'disabled', 'cancelled', 'busy', 'timeout', 'network', 'unsupported',
  'invalid_url', 'invalid_model', 'invalid_key', 'key_endpoint', 'http_key', 'key_unavailable', 'storage',
  'invalid_response', 'invalid_input', 'too_large', 'truncated', 'http_401', 'http_403', 'http_429'])
export const modelResult = (code?: string) => code && known.has(code) ? code
  : code && /^http_\d{3}$/.test(code) ? 'http' : code ? 'invalid_response' : ''

export function receiveModel(e: ModelEvent) {
  const b = bridge()
  if (!b?.saveVoiceModel || !b.testVoiceModel) return
  const c = e.modelConfig
  if (c && typeof c.baseUrl === 'string' && typeof c.model === 'string') {
    // Copy only public fields. Never spread a host object into Vue state.
    const next = { enabled: c.enabled === true, baseUrl: c.baseUrl.slice(0, 2048), model: c.model.slice(0, 256),
      hasKey: c.hasKey === true, available: c.available === true,
      ...(b.configureVoiceDictation && { audioAvailable: c.audioAvailable === true,
        dictation: c.audioAvailable === true && c.dictation === true }) }
    if (!model.supported || JSON.stringify(model.config) !== JSON.stringify(next) || e.modelResult === 'saved') model.revision++
    model.config = next
    model.supported = true
  }
  model.busy = false
  model.result = modelResult(e.modelResult)
}

export function resetModel() {
  Object.assign(model, { config: blank(), supported: false, busy: false, result: '' })
  model.revision++
}

export function configureModel(on: boolean, url: string, name: string, operation: KeyAction) {
  const b = bridge()
  if (model.busy || !model.supported || !b?.saveVoiceModel) return
  model.result = ''
  model.busy = true
  try { b.saveVoiceModel(on, url.trim(), name.trim(), operation) }
  catch { model.busy = false; model.result = 'storage' }
}

export function configureDictation(on: boolean) {
  const b = bridge()
  if (model.busy || !model.supported || !model.config.audioAvailable || !b?.configureVoiceDictation) return
  model.result = ''
  model.busy = true
  try { b.configureVoiceDictation(on) }
  catch { model.busy = false; model.result = 'storage' }
}

export function testModel() {
  const b = bridge()
  if (model.busy || !model.config.enabled || !model.supported || !b?.testVoiceModel) return
  model.result = 'testing'
  model.busy = true
  try { b.testVoiceModel() }
  catch { model.busy = false; model.result = 'network' }
}
