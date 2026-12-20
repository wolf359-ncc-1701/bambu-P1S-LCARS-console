import { afterEach, expect, it, vi } from 'vitest'
import grammar from '../../../../android/app/src/main/assets/voice/commands.txt?raw'
import wake from '../../../../android/app/src/main/assets/voice/wake.txt?raw'
import fixed from './commands.json'
import natural from './natural.json'
const catalog = { ...fixed, ...natural }

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.resetModules()
})

async function setup(native = true) {
  const bridge = { connectVoice: vi.fn(), configureVoice: vi.fn(), claimVoice: vi.fn(() => true), completeVoice: vi.fn() }
  const host = { P1ScreenBridge: native ? bridge : {}, __lcarsVoice: undefined as
    undefined | ((ev: Record<string, unknown>) => Promise<void>) }
  vi.stubGlobal('window', host)
  const api = await import('./bridge')
  const handlers = {
    perform: vi.fn(async () => ({ accepted: true, reading: 42.61, detail: 'value' })),
    wake: vi.fn(), notify: vi.fn(),
  }
  const close = api.connectVoice(handlers)
  const send = (state: string, extra = {}) => host.__lcarsVoice?.({
    state, enabled: true, cues: true, replies: false, readouts: false,
    turn: 1, ticket: 0, action: '', outcome: '', ...extra,
  })
  return { ...api, ...bridge, ...handlers, set: api.configureVoice, send, close, host }
}

it('keeps the live ASR window for cloud dictation without a second wake and claims one bounded temperature', async () => {
  vi.useFakeTimers()
  const a = await setup()
  await a.send('listening')
  await a.host.__lcarsVoice!({ caption: '仓温', level: 8, turn: 1 })
  await vi.advanceTimersByTimeAsync(11_000)
  await a.host.__lcarsVoice!({ caption: '参温三十五度', level: 0, turn: 1, dictating: true })
  await vi.advanceTimersByTimeAsync(6000)
  expect(a.voiceWindow).toMatchObject({ phase: 'listening', dictating: true })
  await a.host.__lcarsVoice!({ caption: '仓温三十五度', level: 0, turn: 1, dictating: false })
  await a.host.__lcarsVoice!({ caption: '过期', level: 0, turn: 2 })
  expect(a.voiceWindow.text).toBe('仓温三十五度')
  const answer = { ticket: 1, action: 'chamberSet:350' }
  await a.send('working', answer)
  await a.send('working', answer)
  expect(a.wake).toHaveBeenCalledTimes(1)
  expect(a.perform).toHaveBeenCalledExactlyOnceWith('chamberSet', 1, 350, expect.any(AbortSignal))
  a.close()
})

it('blocks heater tickets from a plan, an answer window, a malformed slot or an unbound turn', async () => {
  const a = await setup()
  let ticket = 0
  for (const extra of [{ action: 'chamberSet' }, { action: 'chamberSet:035' }, { action: 'chamberSet:351.0' },
    { action: 'chamberSet:551' }, { action: 'chamberStopIn:721' }, { action: 'chamberStopIn:0' },
    { viaModel: true }, { following: true }, { step: 1, steps: 2 }, { turn: 0 }]) {
    await a.send('listening', { turn: ++ticket })
    await a.send('working', { action: 'chamberSet:350', ticket, turn: ticket, ...extra })
    await a.send('ready')
  }
  await a.send('listening', { turn: ++ticket, following: true })
  await a.send('working', { action: 'chamberOff', ticket, turn: ticket })
  expect(a.perform).not.toHaveBeenCalled()
  expect(a.claimVoice).not.toHaveBeenCalled()
  a.close()
})

it('claims a single typed printer request only in its own newly awakened turn', async () => {
  const a = await setup()
  let ticket = 0
  for (const extra of [{ action: 'bedSet:101' }, { action: 'nozzleSet' }, { action: 'partFanSet:040' },
    { action: 'speedSet:0' }, { action: 'moveX:-2' }, { action: 'pausePrint:1' }, { action: 'loadTray:99' },
    { turn: 0 }, { action: 'resumePrint', following: true }, { action: 'axesHome', steps: 2 },
    { viaModel: true, plan: ['bedSet:60'] }]) {
    await a.send('listening', { turn: ++ticket })
    if ('viaModel' in extra) await a.send('checking', { turn: ticket, viaModel: true })
    await a.send('working', { ticket, turn: ticket, action: 'bedSet:60', ...extra })
    await a.send('ready')
  }
  await a.send('listening', { turn: ++ticket, following: true })
  await a.send('working', { ticket, turn: ticket, action: 'nozzleSet:220' })
  expect(a.perform).not.toHaveBeenCalled()
  expect(a.claimVoice).not.toHaveBeenCalled()
  await a.send('ready')
  await a.send('listening', { turn: ++ticket })
  const action = { ticket, turn: ticket, action: 'auxFanSet:40' }
  await a.send('working', action)
  await a.send('working', action)
  expect(a.claimVoice).toHaveBeenCalledExactlyOnceWith(ticket, 'auxFanSet:40')
  expect(a.perform).toHaveBeenCalledExactlyOnceWith('auxFanSet', ticket, 40, expect.any(AbortSignal))
  a.close()
})

it('only registers in a compatible shell, without enabling the microphone', async () => {
  const a = await setup(false)
  a.set({ enabled: true })
  expect(a.computer.state).toBe('unavailable')
  expect(a.host.__lcarsVoice).toBeUndefined()
  expect(a.configureVoice).not.toHaveBeenCalled()
  a.close()
})

it('keeps spoken replies off by default and gates system readouts separately', async () => {
  const a = await setup()
  await a.send('off', { enabled: false })
  a.set({ enabled: true, readouts: true })
  expect(a.configureVoice).toHaveBeenLastCalledWith(true, true, false, false)
  await a.send('permission', { enabled: false })
  a.set({ enabled: true })
  expect(a.configureVoice).toHaveBeenCalledTimes(1)
  await a.send('ready', { replies: true, readouts: true })
  a.set({ replies: false })
  expect(a.configureVoice).toHaveBeenLastCalledWith(true, true, false, false)
  a.close()
})

it('only adjusts sensitivity in a capable shell and waits for its persisted value', async () => {
  const a = await setup()
  await a.send('ready', { wakeSensitivity: 70 })
  expect(a.computer.wakeSensitivity).toBeNull()
  a.setWakeSensitivity(95)
  expect(a.configureVoice).not.toHaveBeenCalled()
  const save = vi.fn()
  Object.assign(a.host.P1ScreenBridge, { setWakeSensitivity: save })
  await a.send('off', { enabled: false, wakeSensitivity: 70 })
  expect(a.computer.wakeSensitivity).toBe(70)
  a.setWakeSensitivity(NaN)
  a.setWakeSensitivity(70)
  a.setWakeSensitivity(110)
  expect(save).toHaveBeenCalledExactlyOnceWith(100)
  expect(a.computer.wakeSensitivity).toBe(70)
  await a.send('off', { enabled: false, wakeSensitivity: 100 })
  expect(a.computer.wakeSensitivity).toBe(100)
  expect(a.computer.enabled).toBe(false)
  await a.send('ready', { wakeSensitivity: 100 })
  a.setWakeSensitivity(-1)
  expect(save).toHaveBeenLastCalledWith(0)
  await a.send('listening', { wakeSensitivity: 0 })
  a.setWakeSensitivity(50)
  expect(save).toHaveBeenCalledTimes(2)
  expect(a.computer.wakeSensitivity).toBe(0)
  expect(a.configureVoice).not.toHaveBeenCalled()
  expect(a.perform).not.toHaveBeenCalled()
  await a.send('ready', { wakeSensitivity: 101 })
  expect(a.computer.wakeSensitivity).toBeNull()
  a.close()
  expect(a.computer.wakeSensitivity).toBeNull()
})

it('only dispatches a known command after an active wake and acknowledges exactly once', async () => {
  const a = await setup()
  const command = { ticket: 1, action: 'battery' }
  await a.send('ready')
  await a.send('listening')
  await a.send('listening')
  await a.send('working', command)
  await a.send('ready', { outcome: 'ok' })
  await a.send('working', command)
  expect(a.computer.state).toBe('ready')
  expect(a.wake).toHaveBeenCalledTimes(1)
  expect(a.perform).toHaveBeenCalledTimes(1)
  expect(a.claimVoice).toHaveBeenCalledExactlyOnceWith(1, 'battery')
  expect(a.perform).toHaveBeenCalledWith('battery', 1, undefined, expect.any(AbortSignal))
  expect(a.completeVoice).toHaveBeenCalledExactlyOnceWith(1, true, 43)
  expect(a.notify).toHaveBeenCalledWith('ok', 'battery', 'value')
  a.close()
})

it('rejects foreign commands, stale tickets, inactive listening and disabled sessions', async () => {
  const a = await setup()
  await a.send('ready')
  await a.send('working', { ticket: 1, action: 'lightOff' })
  await a.send('listening')
  await a.send('working', { ticket: 2, action: 'constructor' })
  await a.send('listening')
  await a.send('working', { ticket: 0, action: 'lightOff' })
  await a.send('suspended')
  await a.send('working', { ticket: 3, action: 'lightOff', enabled: false })
  expect(a.perform).not.toHaveBeenCalled()
  expect(a.completeVoice.mock.calls).toEqual([[1, false, -1], [2, false, -1]])
  a.close()
})

it.each(['expired', 'bridge closed'])('rejects queued work before changing the console when %s', async reason => {
  const a = await setup()
  await a.send('listening')
  a.claimVoice.mockImplementationOnce(() => {
    if (reason === 'bridge closed') throw new Error('detached')
    return false
  })
  await a.send('working', { ticket: 1, action: 'lightOn' })
  expect(a.claimVoice).toHaveBeenCalledWith(1, 'lightOn')
  expect(a.perform).not.toHaveBeenCalled()
  expect(a.completeVoice).not.toHaveBeenCalled()
  await a.send('suspended')
  await a.send('ready')
  await a.send('listening')
  await a.send('working', { ticket: 2, action: 'home' })
  expect(a.perform).toHaveBeenCalledExactlyOnceWith('home', 2, undefined, expect.any(AbortSignal))
  a.close()
})

it('does not complete a turn when a pending action is detached', async () => {
  const a = await setup()
  await a.send('listening')
  const pending = a.send('working', { ticket: 1, action: 'home' })
  a.close()
  await pending
  expect(a.host.__lcarsVoice).toBeUndefined()
  expect(a.completeVoice).not.toHaveBeenCalled()
})

it('routes both wake words to the same single-turn detector and keeps near misses out', () => {
  const entries = wake.trim().split('\n').map(line => line.trim().split(/ [:#@]/))
  const route = (phones: string) => {
    const line = entries.find(t => t[0] === phones)
    return line?.[line.length - 1]
  }
  expect(route('d iàn n ǎo')).toBe('diannao')
  expect(route('K AH0 M P Y UW1 T ER0')).toBe('computer')
  expect(route('K AH0 M P Y UW1 T IH0 NG')).toBe('ignore')
  expect(route('d iàn l iàng')).toBe('ignore')
  expect(route('d iàn ch í')).toBe('ignore')
  expect(entries.filter(t => t[t.length - 1] !== 'ignore')).toHaveLength(2)
})

it('isolates captions, level and legacy messages from executable commands', async () => {
  const a = await setup()
  const caption = { caption: '再大一点', level: 19, action: 'lightOn', ticket: 2 }
  await a.send('working', caption)
  expect(a.voiceWindow.phase).toBe('hidden')
  await a.send('listening')
  await a.send('working', caption)
  expect(a.voiceWindow).toMatchObject({ phase: 'listening', text: '再大一点', level: 12 })
  await a.send('listening', { action: 'choiceUp' })
  await a.send('listening', { caption: '', level: 3 })
  expect(a.voiceWindow).toMatchObject({ phase: 'listening', text: '', level: 3 })
  await a.send('listening', { caption: '音量', level: 8 })
  expect(a.voiceWindow.text).toBe('音量')
  expect(a.wake).toHaveBeenCalledTimes(1)
  expect(a.claimVoice).not.toHaveBeenCalled()
  expect(a.perform).not.toHaveBeenCalled()
  await a.send('suspended')
  await a.send('listening', { caption: 'late', level: 1 })
  expect(a.voiceWindow).toMatchObject({ phase: 'hidden', text: '', level: 0 })
  a.close()
})

it('claims exact numeric tickets, shows the actual media level and erases old results', async () => {
  vi.useFakeTimers()
  const a = await setup()
  await a.send('listening')
  await a.send('listening', { caption: '音量百分之二十五', level: 6 })
  await a.send('working', { ticket: 7, action: 'volumeLevel:25' })
  expect(a.claimVoice).toHaveBeenCalledWith(7, 'volumeLevel:25')
  expect(a.perform).toHaveBeenCalledWith('volumeLevel', 7, 25, expect.any(AbortSignal))
  await a.send('ready', { outcome: 'ok', volume: 27 })
  expect(a.voiceWindow).toMatchObject({ phase: 'ok', detail: '27%', text: '音量百分之二十五' })
  vi.advanceTimersByTime(2400)
  expect(a.voiceWindow.phase).toBe('ok')
  await a.send('listening')
  vi.advanceTimersByTime(500)
  expect(a.voiceWindow).toMatchObject({ phase: 'listening', text: '', detail: '' })
  await a.send('ready', { outcome: 'unknown' })
  vi.advanceTimersByTime(2400)
  expect(a.voiceWindow.phase).toBe('hidden')
  a.close()
})

it('refuses out-of-range values, extra fields and choice IDs as executable actions', async () => {
  const a = await setup()
  let ticket = 0
  for (const action of ['volumeLevel:025', 'volumeLevel:101', 'brightnessLevel:-1', 'volumeLevel', 'volumeLevel:1.5',
    'brightnessLevel:25:100', 'home:1', 'choiceUp', 'volumeLevel:35\n', 'volumeLevel:0x42']) {
    await a.send('listening')
    await a.send('working', { ticket: ++ticket, action })
  }
  expect(a.perform).not.toHaveBeenCalled()
  expect(a.claimVoice).not.toHaveBeenCalled()
  a.close()
})

it('keeps the Android grammar and all three command guides in sync', async () => {
  const { commandIds, phrase } = await import('./bridge')
  const actions = new Set(grammar.trim().split('\n').map(line => line.trim().split('@').pop()))
  expect(actions).toEqual(new Set([...Object.keys(fixed), 'veto']))
  expect(commandIds).toEqual(Object.keys(catalog))
  const all = Object.values(catalog).flat().map(t => t.toUpperCase())
  expect(new Set(all).size).toEqual(all.length)
  for (const id of commandIds) {
    expect(phrase(id, 'zh')).toBe(catalog[id][0])
    expect(phrase(id, 'zh-Hant')).toBeTruthy()
    expect(phrase(id, 'en')).toBe(catalog[id][1])
  }
})

async function planShell() {
  const a = await setup()
  const cancel = vi.fn()
  Object.assign(a.host.P1ScreenBridge, { cancelVoiceTurn: cancel })
  const begin = async () => {
    await a.send('listening')
    await a.send('listening', { caption: '调到四成再看六小时仓温', level: 8 })
    await a.send('checking', { viaModel: true })
  }
  const step = (ticket: number, action: string, plan = ['brightnessLevel:40', 'historySix'], turn = 1) =>
    a.send('working', { viaModel: true, plan, step: ticket, steps: plan.length, ticket, action, turn })
  return { ...a, cancel, begin, step }
}

it('checks all model actions against the public protocol independent of the native parser', async () => {
  const { modelActions } = await import('./bridge')
  const { readFileSync } = await import('node:fs')
  const schema = JSON.parse(readFileSync(new URL('../../../public/voice/v1.json', import.meta.url), 'utf8'))
  expect(new Set(Object.keys(schema.actions))).toEqual(modelActions)
})

it('runs a fresh validated plan without painting or waiting for an extra utterance', async () => {
  const a = await planShell()
  await a.begin()
  expect(a.voiceWindow.phase).toBe('checking')
  expect(a.perform).not.toHaveBeenCalled()
  await a.step(1, 'brightnessLevel:40')
  expect(a.perform).toHaveBeenCalledWith('brightnessLevel', 1, 40, expect.any(AbortSignal))
  await a.step(2, 'historySix')
  await a.step(2, 'historySix')
  expect(a.perform).toHaveBeenCalledTimes(2)
  expect(a.claimVoice.mock.calls).toEqual([[1, 'brightnessLevel:40'], [2, 'historySix']])
  await a.send('ready', { outcome: 'ok' })
  expect(a.voiceWindow).toMatchObject({ phase: 'ok', command: 'historySix', viaModel: true, steps: 2 })
  a.close()
})

it('rejects forbidden later steps, duplicate settings, stale responses and a substituted value', async () => {
  for (const later of ['micOff', 'lightOff', 'phoneCamera', 'stopRequest', 'camera', 'recordPlay', 'pick:2',
    'brightnessLevel:5', 'brightnessLevel:4', 'dimmer', 'constructor', 'historySix ', 'volumeLevel:101']) {
    const a = await planShell()
    await a.begin()
    await a.step(1, 'brightnessLevel:40', ['brightnessLevel:40', later])
    expect(a.cancel, later).toHaveBeenCalledOnce()
    expect(a.claimVoice).not.toHaveBeenCalled()
    a.close()
  }
  for (const issue of ['value', 'turn', 'cancel', 'unexpected']) {
    const a = await planShell()
    if (issue !== 'unexpected') await a.begin()
    if (issue === 'cancel') a.cancelVoice()
    await a.step(1, issue === 'value' ? 'brightnessLevel:45' : 'brightnessLevel:40', undefined, issue === 'turn' ? 99 : 1)
    expect(a.cancel).toHaveBeenCalled()
    expect(a.perform).not.toHaveBeenCalled()
    a.close()
  }
})

it('does not advance a changed, failed or interrupted sequence', async () => {
  for (const reason of ['substitution', 'failure', 'interrupted']) {
    const a = await planShell()
    await a.begin()
    if (reason === 'failure') a.perform.mockResolvedValueOnce({ accepted: false, reading: -1, detail: '' })
    await a.step(1, 'brightnessLevel:40')
    if (reason === 'interrupted') a.cancelVoice()
    if (reason === 'substitution') await a.step(2, 'volumeUp', ['brightnessLevel:40', 'volumeUp'])
    else await a.step(2, 'historySix')
    expect(a.perform).toHaveBeenCalledOnce()
    expect(a.cancel).toHaveBeenCalled()
    a.close()
  }
})

it('aborts pending work synchronously on contact and ignores any eventual result', async () => {
  const a = await planShell()
  await a.send('listening')
  const pending = a.send('working', { ticket: 1, action: 'chartIn' })
  a.cancelVoice()
  await pending
  expect(a.perform).toHaveBeenCalledWith('chartIn', 1, undefined, expect.objectContaining({ aborted: true }))
  expect(a.completeVoice).not.toHaveBeenCalled()
  a.close()
})

it('keeps quiet follow-ups local and drops previous text even without partial captions', async () => {
  const a = await planShell()
  await a.send('listening')
  await a.send('listening', { caption: '查看文件', level: 5 })
  await a.send('working', { ticket: 1, action: 'files' })
  await a.send('ready', { outcome: 'ok' })
  await a.send('listening', { following: true, turn: 2 })
  expect(a.voiceWindow.phase).toBe('ok')
  await a.send('working', { ticket: 2, action: 'pick:3', turn: 2 })
  expect(a.voiceWindow.text).toBe('')
  expect(a.perform).toHaveBeenLastCalledWith('pick', 2, 3, expect.any(AbortSignal))
  await a.send('ready', { outcome: 'ok' })
  await a.send('listening', { following: true, turn: 3 })
  await a.send('ready', { following: true, outcome: 'timeout' })
  expect(a.notify).toHaveBeenCalledTimes(2)
  expect(a.voiceWindow.phase).toBe('hidden')
  await a.send('listening', { following: true, turn: 4 })
  await a.send('checking', { viaModel: true, turn: 4 })
  expect(a.cancel).toHaveBeenCalledOnce()
  a.close()
})

it('keeps provider secrets and error bodies out of web state and defers editing to Android', async () => {
  const a = await setup()
  const { configureModel, testModel, model } = await import('./model')
  const saveVoiceModel = vi.fn()
  const testVoiceModel = vi.fn()
  Object.assign(a.host.P1ScreenBridge, { saveVoiceModel, testVoiceModel })
  const config = { available: true, enabled: true, baseUrl: 'https://example.invalid/v1', model: 'planner',
    hasKey: true, key: 'do-not-copy', headers: { Authorization: 'secret' } }
  await a.send('ready', { modelConfig: config, modelResult: 'saved' })
  expect(JSON.stringify(model)).not.toMatch(/do-not-copy|Authorization|secret/)
  configureModel(true, ' https://example.invalid/v1 ', ' planner ', 'enter')
  testModel()
  expect(saveVoiceModel).toHaveBeenCalledExactlyOnceWith(true, config.baseUrl, config.model, 'enter')
  expect(testVoiceModel).not.toHaveBeenCalled()
  await a.send('ready', { modelResult: 'server secret' })
  expect(model.result).toBe('invalid_response')
  testModel()
  expect(testVoiceModel).toHaveBeenCalledOnce()
  await a.send('ready', { modelResult: 'http_500' })
  expect(model.result).toBe('http')
  expect(a.perform).not.toHaveBeenCalled()
  a.close()
  expect(model.config.hasKey).toBe(false)
})

it('routes a local file label as text only with an exact ticket and refuses that parameter in a model response', async () => {
  const a = await planShell()
  await a.send('listening')
  await a.send('working', { ticket: 1, action: 'findFile:风扇支架' })
  expect(a.perform).toHaveBeenCalledWith('findFile', 1, undefined, expect.any(AbortSignal), '风扇支架')
  await a.send('ready', { outcome: 'ok' })
  await a.begin()
  await a.send('working', { ticket: 2, action: 'findFile:duct', viaModel: true, plan: ['findFile:duct'] })
  expect(a.cancel).toHaveBeenCalledOnce()
  expect(a.perform).toHaveBeenCalledOnce()
  a.close()
})
