import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

async function setup(native = true) {
  const setChargeGuard = vi.fn()
  const retryChargeGuard = vi.fn()
  const battery = {
    level: 80, temp: 25, plugged: true, charging: false,
    guardOn: false, guard: 'off', low: 40, high: 80,
  }
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => k === 'lcars_charge' ? JSON.stringify({ on: true, min: 35, max: 75 }) : null,
    setItem: vi.fn(),
  })
  vi.stubGlobal('window', { P1ScreenBridge: {
    getBattery: () => JSON.stringify(battery),
    setChargeGuard: native ? setChargeGuard : undefined,
    retryChargeGuard: native ? retryChargeGuard : undefined,
  } })
  const api = await import('./kiosk')
  api.readBattery()
  return { ...api, setChargeGuard, retryChargeGuard, battery }
}

it('migrates old limits without silently enabling root control', async () => {
  const a = await setup()
  expect(a.chargePref).toEqual({ on: false, min: 35, max: 75 })
  expect(a.setChargeGuard).not.toHaveBeenCalled()
  expect(a.kiosk.battery).toMatchObject({ charging: false, plugged: true })
  a.setCharge({ on: true })
  expect(a.setChargeGuard).toHaveBeenCalledWith(true, 35, 75)
  a.setCharge({ max: 30 })
  expect(a.setChargeGuard).toHaveBeenCalledWith(true, 20, 30)
  a.setCharge({ min: 80 })
  expect(a.setChargeGuard).toHaveBeenCalledWith(true, 80, 90)
  a.setCharge({ on: false })
  expect(a.setChargeGuard).toHaveBeenCalledWith(false, 80, 90)
})

it('uses native state on reload and distinguishes reminders from a verified pause', async () => {
  const a = await setup()
  Object.assign(a.battery, { guard: 'denied', guardOn: true })
  a.readBattery()
  expect(a.kiosk.guard).toBe('denied')
  expect(a.chargePref).toEqual({ on: true, min: 40, max: 80 })
  a.battery.guard = 'paused'
  a.readBattery()
  expect(a.kiosk.guard).toBe('paused')
  expect(a.setChargeGuard).not.toHaveBeenCalled()
})

it('leaves charge control off on a shell without the native bridge', async () => {
  const a = await setup(false)
  a.setCharge({ on: true })
  expect(a.chargePref.on).toBe(false)
  expect(a.kiosk.guard).toBe('unavailable')
})

it('retries a previous denial only on an explicit press, once per attempt', async () => {
  const a = await setup()
  Object.assign(a.battery, { guardOn: true, guard: 'denied' })
  a.readBattery()
  a.setCharge({ max: 70 })
  expect(a.setChargeGuard).toHaveBeenCalledWith(true, 40, 70)
  expect(a.retryChargeGuard).not.toHaveBeenCalled()
  a.retryCharge()
  a.retryCharge()
  expect(a.retryChargeGuard).toHaveBeenCalledTimes(1)
  expect(a.kiosk.guard).toBe('checking')
  Object.assign(a.battery, { guard: 'ready', high: 70 })
  a.readBattery()
  a.retryCharge()
  expect(a.retryChargeGuard).toHaveBeenCalledTimes(1)
  expect(a.chargePref).toEqual({ on: true, min: 40, max: 70 })
})

it('retains the signed current and respects native verification even when LG hides USB', async () => {
  const a = await setup()
  Object.assign(a.battery, { guardOn: true, plugged: false, guard: 'paused', currentMa: -243 })
  a.readBattery()
  expect(a.kiosk.battery).toMatchObject({ plugged: false, charging: false, currentMa: -243 })
  expect(a.kiosk.guard).toBe('paused')
  Object.assign(a.battery, { currentMa: 180, charging: true, guard: 'unconfirmed' })
  a.readBattery()
  expect(a.kiosk.guard).toBe('unconfirmed')
  expect(a.kiosk.battery?.currentMa).toBe(180)
  Object.assign(a.battery, { currentMa: -2147483648, guard: 'limited' })
  a.readBattery()
  expect(a.kiosk.battery?.currentMa).toBeNull()
  expect(a.kiosk.guard).toBe('limited')
  expect(a.setChargeGuard).not.toHaveBeenCalled()
})

it('does not keep reporting a verified pause after stale or malformed telemetry', async () => {
  const a = await setup()
  Object.assign(a.battery, { guardOn: true, guard: 'paused', low: 40, high: 70 })
  a.readBattery()
  Object.assign(a.battery, { guard: 'unknown', low: 80, high: 35 })
  a.readBattery()
  expect(a.kiosk.guard).toBe('unconfirmed')
  expect(a.chargePref).toEqual({ on: true, min: 40, max: 70 })
  a.battery.level = -1
  a.readBattery()
  expect(a.kiosk.battery).toBeNull()
  expect(a.kiosk.guard).toBe('unconfirmed')
  a.setCharge({ min: Number.NaN })
  a.setCharge({ max: Infinity })
  expect(a.setChargeGuard).not.toHaveBeenCalled()
})

it('renders only complete switch readbacks, keeping a zero percent sample valid', async () => {
  const a = await setup()
  const at = new Date(2026, 11, 15, 7, 9).getTime()
  Object.assign(a.battery, { pauseAt: at, pauseLevel: 70, allowAt: at + 60000, allowLevel: 0 })
  a.readBattery()
  expect(a.kiosk.lastPause).toBe('12/15 07:09 · 70%')
  expect(a.kiosk.lastAllow).toBe('12/15 07:10 · 0%')
  Object.assign(a.battery, { pauseAt: 0, allowLevel: 101 })
  a.readBattery()
  expect(a.kiosk.lastPause).toBeNull()
  expect(a.kiosk.lastAllow).toBeNull()
})
