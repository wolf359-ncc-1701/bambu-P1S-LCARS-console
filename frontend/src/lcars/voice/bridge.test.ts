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
    ticket: 0, action: '', outcome: '', ...extra,
  })
  return { ...api, ...bridge, ...handlers, set: api.configureVoice, send, close, host }
}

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
  expect(a.perform).toHaveBeenCalledWith('battery', 1)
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
  expect(a.perform).toHaveBeenCalledExactlyOnceWith('home', 2)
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

it('isolates captions, level and choice prompts from executable commands', async () => {
  const a = await setup()
  const caption = { caption: '再大一点', level: 19, action: 'lightOn', ticket: 2 }
  await a.send('working', caption)
  expect(a.voiceWindow.phase).toBe('hidden')
  await a.send('listening')
  await a.send('working', caption)
  expect(a.voiceWindow).toMatchObject({ phase: 'listening', text: '再大一点', level: 12 })
  await a.send('listening', { action: 'choiceUp' })
  await a.send('listening', { caption: '', level: 3 })
  expect(a.voiceWindow).toMatchObject({ phase: 'choice', text: '再大一点', prompt: 'choiceUp' })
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
  expect(a.perform).toHaveBeenCalledWith('volumeLevel', 7, 25)
  await a.send('ready', { outcome: 'ok', volume: 27 })
  expect(a.voiceWindow).toMatchObject({ phase: 'ok', detail: '27%', text: '音量百分之二十五' })
  vi.advanceTimersByTime(2900)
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
