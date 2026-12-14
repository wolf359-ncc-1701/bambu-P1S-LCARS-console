import { describe, expect, it } from 'vitest'
import {
  CUTOFF_COOLDOWN_MS,
  MIN_OFF_MS,
  MIN_ON_MS,
  P1S_GEOM,
  STALL_DETECT_SEC,
  createChamberPid,
  estimateBedZ,
  type ChamberPidOut,
} from './chamberPid'

/** 2-node closed-loop thermal plant: chamber + PTC core with 70°C mechanical klixon cutoff & parallel fan */
const runPlant = (opts: {
  target: number
  ptcGuard: boolean
  seconds: number
  startTemp?: number
  lossK?: number
  heatRate?: number
  ptcExcess?: number
  pollSec?: number
  stepSec?: number
  naiveBand?: [number, number]
}) => {
  const ambient = 25
  const lossK = opts.lossK ?? 0.0010
  const heatRate = opts.heatRate ?? 0.11
  const ptcExcess = opts.ptcExcess ?? 24
  const pollSec = opts.pollSec ?? 4
  const stepSec = opts.stepSec ?? 1

  let chamber = opts.startTemp ?? 25
  let ptc = chamber
  let relay = false
  let klixonTripped = false
  let klixonTrips = 0
  let switches = 0
  let minOnSeen = Infinity
  let minOffSeen = Infinity
  let switchedAt = -100_000
  let polledTemp = Number(chamber.toFixed(1))

  const pid = createChamberPid()
  const samples: { t: number, chamber: number, ptc: number, relay: boolean, phase: string, tripped: boolean }[] = []

  for (let sec = 0; sec <= opts.seconds; sec += stepSec) {
    const now = sec * 1000
    if (sec % pollSec === 0) {
      polledTemp = Number(chamber.toFixed(1))
    }

    let nextRelay: boolean = relay
    let phase = 'naive'
    if (opts.naiveBand) {
      const [lo, hi] = opts.naiveBand
      if (polledTemp < lo) nextRelay = true
      else if (polledTemp >= hi) nextRelay = false
    } else if (sec % 2 === 0) {
      const out = pid.step({ temp: polledTemp, actualRelay: relay, now }, { target: opts.target, ptcGuard: opts.ptcGuard, ambient })
      nextRelay = out.relay
      phase = out.phase
    }

    if (nextRelay !== relay) {
      const dwell = now - switchedAt
      if (sec > 0) {
        if (relay) minOnSeen = Math.min(minOnSeen, dwell)
        else minOffSeen = Math.min(minOffSeen, dwell)
        switches++
      }
      switchedAt = now
      relay = nextRelay
    }

    const heaterOn = relay && !klixonTripped
    chamber += (heaterOn ? heatRate : 0) - (chamber - ambient) * lossK
    if (heaterOn) {
      ptc += (chamber + ptcExcess - ptc) * (1 - Math.exp(-stepSec / 55))
      if (ptc >= 70.0) {
        klixonTripped = true
        klixonTrips++
      }
    } else {
      ptc += (chamber - ptc) * (1 - Math.exp(-stepSec / 50))
      if (klixonTripped && ptc <= 56.0) klixonTripped = false
    }

    samples.push({ t: sec, chamber, ptc, relay, phase, tripped: klixonTripped })
  }

  return { samples, klixonTrips, switches, minOnSeen, minOffSeen }
}

/** 3-node closed-loop P1S thermal plant:
 *  T_top (upper probe @ Z=372mm), T_lower (PTC intake @ Z=190mm), T_ptc (70°C klixon),
 *  moving 256×256 heatbed at bedZ(t) (0..256mm) + exhaust & aux fan couplings. */
const runP1sPlant = (opts: {
  target: number
  seconds: number
  startTemp?: number
  bedTempAt: (sec: number) => number
  bedTargetAt?: (sec: number) => number
  bedZAt: (sec: number) => number
  chamberFanAt?: (sec: number) => number
  auxFanAt?: (sec: number) => number
}) => {
  const ambient = 25
  let top = opts.startTemp ?? 25
  let lower = top - 1
  let ptc = top
  let relay = false
  let klixon = false
  let klixonTrips = 0
  let polled = Number(top.toFixed(1))

  const pid = createChamberPid()
  const samples: { t: number, top: number, lower: number, ptc: number, bedZ: number, bed: number, out: ChamberPidOut }[] = []
  let lastOut: ChamberPidOut = pid.step({ temp: polled, actualRelay: relay, now: 0 }, { target: opts.target, ptcGuard: true, ambient })

  for (let sec = 0; sec <= opts.seconds; sec++) {
    const now = sec * 1000
    const bed = opts.bedTempAt(sec)
    const bedTarget = opts.bedTargetAt ? opts.bedTargetAt(sec) : bed
    const bedZ = opts.bedZAt(sec)
    const chamberFan = opts.chamberFanAt ? opts.chamberFanAt(sec) : 0
    const auxFan = opts.auxFanAt ? opts.auxFanAt(sec) : 0

    if (sec % 4 === 0) polled = Number(top.toFixed(1))
    if (sec % 2 === 0) {
      lastOut = pid.step(
        {
          temp: polled,
          actualRelay: relay,
          now,
          printer: { bedTemp: bed, bedTarget, bedZ, chamberFan, auxFan },
        },
        { target: opts.target, ptcGuard: true, ambient },
      )
      relay = lastOut.relay
    }

    const bedAbsZ = P1S_GEOM.nozzleZ - bedZ
    const bedToTop = 0.35 + 0.65 * Math.exp(-bedZ / 115)
    const ptcToTop = 0.55 + 0.45 * (1 - Math.max(0, (bedAbsZ - P1S_GEOM.heaterOutletZ) / (P1S_GEOM.nozzleZ - P1S_GEOM.heaterOutletZ)) * 0.55)
    const heating = relay && !klixon

    // Heat exchange between bed, PTC outlet plume, lower zone, upper probe zone, and ambient + exhaust fan
    const qBedTop = 0.00055 * bedToTop * (bed - top)
    const qBedLow = 0.00038 * (1.2 - 0.5 * bedToTop) * (bed - lower)
    const fanLoss = (0.00095 + chamberFan * 0.0014) * (top - ambient)
    const mixRate = 0.012 + auxFan * 0.028

    top += (heating ? 0.105 * ptcToTop : 0) + qBedTop - fanLoss + mixRate * (lower - top)
    lower += (heating ? 0.105 * (1.1 - 0.5 * ptcToTop) : 0) + qBedLow - 0.0008 * (lower - ambient) + mixRate * (top - lower)

    if (heating) {
      ptc += (lower + 23 - ptc) * (1 - Math.exp(-1 / 55))
      if (ptc >= 70.0) { klixon = true; klixonTrips++ }
    } else {
      ptc += (lower - ptc) * (1 - Math.exp(-1 / 50))
      if (klixon && ptc <= 56.0) klixon = false
    }

    samples.push({ t: sec, top, lower, ptc, bedZ, bed, out: lastOut })
  }

  return { samples, klixonTrips }
}

describe('chamberPid', () => {
  it('avoids 70°C PTC cutoff at 60°C where naive bang-bang trips and stalls below 60°C', () => {
    const naive = runPlant({ target: 60, ptcGuard: false, seconds: 1400, naiveBand: [59.5, 60] })
    expect(naive.klixonTrips).toBeGreaterThan(0)
    const naiveTailMax = Math.max(...naive.samples.slice(-300).map(s => s.chamber))
    expect(naiveTailMax).toBeLessThan(59.0)

    const hold = runPlant({ target: 60, ptcGuard: true, seconds: 1400 })
    expect(hold.klixonTrips).toBe(0)

    const temps = hold.samples.slice(-300).map(s => s.chamber)
    expect(Math.min(...temps)).toBeGreaterThan(59.5)
    expect(Math.max(...temps)).toBeLessThan(60.5)
  })

  it('holds 42.0°C and 55.0°C within tight steady-state ripple while respecting minimum relay dwell', () => {
    for (const target of [42.0, 55.0]) {
      const sim = runPlant({ target, ptcGuard: true, seconds: 1200, startTemp: target - 4 })
      expect(sim.klixonTrips).toBe(0)
      if (sim.minOnSeen !== Infinity) expect(sim.minOnSeen).toBeGreaterThanOrEqual(MIN_ON_MS)
      if (sim.minOffSeen !== Infinity) expect(sim.minOffSeen).toBeGreaterThanOrEqual(MIN_OFF_MS)
      const tail = sim.samples.slice(-300).map(s => s.chamber)
      expect(Math.max(...tail) - target).toBeLessThan(0.5)
      expect(target - Math.min(...tail)).toBeLessThan(0.5)
    }
  })

  it('detects 70°C klixon stall, enters cooldown, and adapts ptcDeltaMax upward', () => {
    const pid = createChamberPid()
    let t = 0
    pid.step({ temp: 54.0, actualRelay: true, now: t }, { target: 60, ptcGuard: true })
    const initialMax = pid.step({ temp: 54.0, actualRelay: true, now: t + 2000 }, { target: 60, ptcGuard: true }).ptcDeltaMax

    let out = pid.step({ temp: 54.0, actualRelay: true, now: t + 4000 }, { target: 60, ptcGuard: true })
    for (let sec = 6; sec <= STALL_DETECT_SEC + 8; sec += 4) {
      t = sec * 1000
      out = pid.step({ temp: 54.0, actualRelay: true, now: t }, { target: 60, ptcGuard: true })
      if (out.cutoffCount > 0) break
    }
    expect(out.cutoffCount).toBe(1)
    expect(out.phase).toBe('cutoff')
    expect(out.relay).toBe(false)
    expect(out.ptcDeltaMax).toBeGreaterThan(initialMax)

    const mid = pid.step({ temp: 53.8, actualRelay: false, now: t + 10_000 }, { target: 60, ptcGuard: true })
    expect(mid.phase).toBe('cutoff')
    expect(mid.relay).toBe(false)

    const after = pid.step({ temp: 53.5, actualRelay: false, now: t + CUTOFF_COOLDOWN_MS + 1000 }, { target: 60, ptcGuard: true })
    expect(after.phase).not.toBe('cutoff')
  })

  it('cuts relay immediately on hard over-temp bypassing MIN_ON_MS', () => {
    const pid = createChamberPid()
    let out = pid.step({ temp: 30, actualRelay: false, now: 0 }, { target: 50, ptcGuard: true })
    out = pid.step({ temp: 30, actualRelay: false, now: MIN_OFF_MS + 1000 }, { target: 50, ptcGuard: true })
    expect(out.relay).toBe(true)

    out = pid.step({ temp: 52.1, actualRelay: true, now: MIN_OFF_MS + 2000 }, { target: 50, ptcGuard: true })
    expect(out.relay).toBe(false)
  })

  it('handles setpoint jump cleanly without negative overshoot or unbounded windup', () => {
    const pid = createChamberPid()
    let now = 0
    for (let i = 0; i < 10; i++) {
      pid.step({ temp: 40.0, actualRelay: false, now }, { target: 40.0, ptcGuard: true })
      now += 4000
    }
    const jump = pid.step({ temp: 40.0, actualRelay: false, now }, { target: 55.0, ptcGuard: true })
    expect(jump.rawDuty).toBeGreaterThan(0.75)
    expect(jump.phase).toBe('warm')
  })

  it('rejects 100°C heatbed disturbance at z=4mm with negative feedforward compensation', () => {
    const sim = runP1sPlant({
      target: 55.0,
      seconds: 1500,
      startTemp: 52.0,
      bedTempAt: sec => (sec < 300 ? 25 : Math.min(100, 25 + (sec - 300) * 0.6)),
      bedTargetAt: sec => (sec < 300 ? 0 : 100),
      bedZAt: () => 4,
    })
    expect(sim.klixonTrips).toBe(0)
    const afterBed = sim.samples.filter(s => s.t >= 450)
    expect(Math.max(...afterBed.map(s => s.top)) - 55.0).toBeLessThan(0.9)
    const tail = sim.samples.slice(-300)
    expect(Math.max(...tail.map(s => s.top)) - 55.0).toBeLessThan(0.55)
    expect(55.0 - Math.min(...tail.map(s => s.top))).toBeLessThan(0.55)
    expect(tail[tail.length - 1].out.bedComp).toBeLessThan(-0.05)
  })

  it('tracks target tightly across full Z-axis descent (0 → 240 mm) without PTC 70°C cutoff', () => {
    const sim = runP1sPlant({
      target: 58.0,
      seconds: 1800,
      startTemp: 54.0,
      bedTempAt: () => 100,
      bedZAt: sec => Math.min(240, (sec / 1800) * 240),
    })
    expect(sim.klixonTrips).toBe(0)
    const tailLowBed = sim.samples.slice(-300)
    for (const s of tailLowBed) {
      expect(Math.abs(s.top - 58.0)).toBeLessThan(0.6)
    }
    // Near bottom (z > 200mm, bedAbsZ < 172mm below PTC outlet), plume warming lifts ptcIntakeEst above chamber temp
    const endSample = tailLowBed[tailLowBed.length - 1]
    expect(endSample.out.ptcIntakeEst).toBeGreaterThan(endSample.top)
  })

  it('compensates rear chamber exhaust fan disturbance without prolonged sag', () => {
    const sim = runP1sPlant({
      target: 55.0,
      seconds: 1400,
      startTemp: 54.5,
      bedTempAt: () => 90,
      bedZAt: () => 60,
      chamberFanAt: sec => (sec >= 400 ? 0.5 : 0),
    })
    expect(sim.klixonTrips).toBe(0)
    const tail = sim.samples.slice(-300)
    expect(Math.max(...tail.map(s => Math.abs(s.top - 55.0)))).toBeLessThan(0.6)
    expect(tail[tail.length - 1].out.bedComp).toBeGreaterThan(-0.1)
  })

  it('estimates bedZ from print state, layer count, and nozzle diameter', () => {
    expect(estimateBedZ({ gcodeState: 'IDLE', layerNum: 100, nozzleDiameter: '0.4' })).toBe(40)
    expect(estimateBedZ({ gcodeState: 'IDLE', layerNum: 100, nozzleDiameter: '0.4', fallbackZ: 120 })).toBe(120)
    expect(estimateBedZ({ gcodeState: 'RUNNING', layerNum: 250, nozzleDiameter: '0.4' })).toBe(50)
    expect(estimateBedZ({ gcodeState: 'PAUSE', layerNum: 5000, nozzleDiameter: '0.6' })).toBe(256)
  })

  it('breaks past the 50C 100%-power klixon wall on the real 90C-bed AHS plant across 58->240mm Z descent', () => {
    const runRealIdentifiedPlant = (ptcGuard: boolean, naiveAlwaysOn = false) => {
      const ambient = 18.4
      const bed = 90.0
      let chamber = 44.0
      let ptc = 44.0
      let relay = false
      let klixon = false
      let klixonTrips = 0
      let polled = 44.0
      const pid = createChamberPid()
      const trace: { t: number, chamber: number, bedZ: number }[] = []

      for (let sec = 0; sec <= 1800; sec++) {
        const bedZ = 58 + (sec / 1800) * (240 - 58)
        if (sec % 4 === 0) polled = Number(chamber.toFixed(1))
        if (naiveAlwaysOn) {
          relay = true
        } else if (sec % 2 === 0) {
          const out = pid.step(
            { temp: polled, actualRelay: relay, now: sec * 1000, printer: { bedTemp: bed, bedTarget: bed, bedZ } },
            { target: 52.0, ptcGuard, ambient },
          )
          relay = out.relay
        }

        const heating = relay && !klixon
        const bedRelProbe = bedZ - (P1S_GEOM.nozzleZ - P1S_GEOM.probeZ)
        const bedToProbe = 0.48 + 0.52 * Math.exp(-bedRelProbe / 145)
        const qBed = 0.00042 * bedToProbe * (bed - chamber)
        chamber += (heating ? 0.029 : 0) + qBed - 0.00088 * (chamber - ambient)

        const intakeWarm = clampBedPinch(bedZ, bed, chamber)
        if (heating) {
          ptc += (chamber + intakeWarm + 21.0 - ptc) * (1 - Math.exp(-1 / 55))
          if (ptc >= 70.0) {
            klixon = true
            klixonTrips++
          }
        } else {
          ptc += (chamber + intakeWarm * 0.35 - ptc) * (1 - Math.exp(-1 / 75))
          if (klixon && ptc <= 52.0) klixon = false
        }
        trace.push({ t: sec, chamber, bedZ })
      }
      return { trace, klixonTrips }
    }

    const clampBedPinch = (bedZ: number, bed: number, chamber: number) => {
      const bedAbsZ = P1S_GEOM.nozzleZ - bedZ
      const frac = Math.max(0, Math.min(1, (P1S_GEOM.probeZ - bedAbsZ) / (P1S_GEOM.probeZ - 116)))
      return frac * 0.03 * Math.max(0, bed - chamber)
    }

    const naive = runRealIdentifiedPlant(false, true)
    expect(naive.klixonTrips).toBeGreaterThan(0)
    expect(Math.max(...naive.trace.map(s => s.chamber))).toBeLessThan(51.0)

    const hold = runRealIdentifiedPlant(true, false)
    expect(hold.klixonTrips).toBe(0)
    const tail = hold.trace.slice(-360).map(s => s.chamber)
    expect(Math.min(...tail)).toBeGreaterThan(51.5)
    expect(Math.max(...tail)).toBeLessThan(52.5)
  })

  it('alwaysOnFan holds 53.0°C on the real 90°C-bed AHS plant with < 53.4°C peak and ±0.22°C steady ripple across 58->240mm Z descent', () => {
    const ambient = 18.4
    const bed = 90.0
    const target = 53.0
    let chamber = 46.0
    let ptc = 46.0
    let relay = false
    let klixon = false
    let klixonTrips = 0
    let polled = Number(chamber.toFixed(1))
    let minOnSeen = Infinity
    let minOffSeen = Infinity
    let switchedAt = -100_000
    const pid = createChamberPid()
    const trace: { t: number, chamber: number }[] = []

    const clampBedPinch = (bedZ: number, b: number, c: number) => {
      const bedAbsZ = P1S_GEOM.nozzleZ - bedZ
      const frac = Math.max(0, Math.min(1, (P1S_GEOM.probeZ - bedAbsZ) / (P1S_GEOM.probeZ - 116)))
      return frac * 0.016 * Math.max(0, b - c)
    }

    for (let sec = 0; sec <= 3600; sec++) {
      const now = sec * 1000
      const bedZ = 58 + (sec / 3600) * (240 - 58)
      if (sec % 4 === 0) polled = Number(chamber.toFixed(1))
      if (sec % 2 === 0) {
        const out = pid.step(
          { temp: polled, actualRelay: relay, now, printer: { bedTemp: bed, bedTarget: bed, bedZ } },
          { target, ptcGuard: true, alwaysOnFan: true, ambient },
        )
        if (out.relay !== relay) {
          const dwell = now - switchedAt
          if (sec > 0) {
            if (relay) minOnSeen = Math.min(minOnSeen, dwell)
            else minOffSeen = Math.min(minOffSeen, dwell)
          }
          switchedAt = now
          relay = out.relay
        }
      }

      const heating = relay && !klixon
      const bedRelProbe = bedZ - (P1S_GEOM.nozzleZ - P1S_GEOM.probeZ)
      const bedToProbe = 0.48 + 0.52 * Math.exp(-bedRelProbe / 145)
      const qBed = 0.00042 * bedToProbe * (bed - chamber)
      chamber += (heating ? 0.030 : 0) + qBed - 0.00088 * (chamber - ambient)

      const intakeWarm = clampBedPinch(bedZ, bed, chamber)
      if (heating) {
        ptc += (chamber + intakeWarm + 16.0 - ptc) * (1 - Math.exp(-1 / 48))
        if (ptc >= 70.0) {
          klixon = true
          klixonTrips++
        }
      } else {
        // Always-on turbo fan flushes PTC quickly with no dead-air soakback
        ptc += (chamber + intakeWarm * 0.35 - ptc) * (1 - Math.exp(-1 / 22))
        if (klixon && ptc <= 58.0) klixon = false
      }
      trace.push({ t: sec, chamber })
    }

    expect(klixonTrips).toBe(0)
    if (minOnSeen !== Infinity) expect(minOnSeen).toBeGreaterThanOrEqual(MIN_ON_MS)
    if (minOffSeen !== Infinity) expect(minOffSeen).toBeGreaterThanOrEqual(MIN_OFF_MS)
    const peakAll = Math.max(...trace.map(s => s.chamber))
    expect(peakAll).toBeLessThan(53.4)
    const tail = trace.slice(-1800).map(s => s.chamber)
    expect(Math.max(...tail) - target).toBeLessThan(0.22)
    expect(target - Math.min(...tail)).toBeLessThan(0.22)
  })

  it('alwaysOnFan handles 25°C cold-start to 53.0°C and mid-run 95°C bed ramp safely below 55°C WiFi cliff', () => {
    const ambient = 22
    let top = 25
    let lower = 24
    let ptc = 25
    let relay = false
    let klixon = false
    let klixonTrips = 0
    let polled = 25.0
    const pid = createChamberPid()
    const trace: { t: number, top: number }[] = []

    for (let sec = 0; sec <= 2400; sec++) {
      const now = sec * 1000
      const bed = sec < 900 ? 25 : Math.min(95, 25 + (sec - 900) * 0.6)
      const bedTarget = sec < 900 ? 0 : 95
      const bedZ = 58
      if (sec % 4 === 0) polled = Number(top.toFixed(1))
      if (sec % 2 === 0) {
        const out = pid.step(
          { temp: polled, actualRelay: relay, now, printer: { bedTemp: bed, bedTarget, bedZ } },
          { target: 53.0, ptcGuard: true, alwaysOnFan: true, ambient },
        )
        relay = out.relay
      }

      const bedToTop = 0.35 + 0.65 * Math.exp(-bedZ / 115)
      const ptcToTop = 0.65
      const heating = relay && !klixon
      const qBedTop = 0.00050 * bedToTop * (bed - top)
      const qBedLow = 0.00032 * (bed - lower)
      const loss = 0.00090 * (top - ambient)
      const mix = 0.018

      top += (heating ? 0.095 * ptcToTop : 0) + qBedTop - loss + mix * (lower - top)
      lower += (heating ? 0.095 * (1.0 - 0.35 * ptcToTop) : 0) + qBedLow - 0.0008 * (lower - ambient) + mix * (top - lower)
      if (heating) {
        ptc += (lower + 16.0 - ptc) * (1 - Math.exp(-1 / 48))
        if (ptc >= 70.0) { klixon = true; klixonTrips++ }
      } else {
        ptc += (lower - ptc) * (1 - Math.exp(-1 / 22))
        if (klixon && ptc <= 58.0) klixon = false
      }
      trace.push({ t: sec, top })
    }

    expect(klixonTrips).toBe(0)
    expect(Math.max(...trace.map(s => s.top)) - 53.0).toBeLessThan(0.40)
    const tail = trace.slice(-400).map(s => s.top)
    expect(Math.max(...tail) - 53.0).toBeLessThan(0.22)
    expect(53.0 - Math.min(...tail)).toBeLessThan(0.22)
  })

  it('suppresses dead-air soakFlush in alwaysOnFan mode when slightly above 53.0°C', () => {
    const pid = createChamberPid()
    let now = 0
    for (let i = 0; i < 10; i++) {
      pid.step({ temp: 52.8, actualRelay: true, now }, { target: 53.0, ptcGuard: true, alwaysOnFan: true })
      now += 4000
    }
    for (let i = 0; i < 6; i++) {
      const out = pid.step({ temp: 53.1, actualRelay: false, now }, { target: 53.0, ptcGuard: true, alwaysOnFan: true })
      expect(out.relay).toBe(false)
      now += 4000
    }
  })
})
