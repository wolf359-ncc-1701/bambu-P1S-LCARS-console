/* 3-zone PTC-aware anti-cutoff PID + Sigma-Delta time-proportional relay controller for the
   Bambu Lab P1S enclosed chamber heated by a right-wall AHS + Sinilink XY-WFTX thermostat
   (single 10A ON/OFF relay, parallel turbo fan, 70°C PTC thermal klixon, bottom-right outlet
   Z≈95 mm, front-right NTC probe Z≈314 mm / bedZ=58 mm ~100 mm from front glass door, moving
   256×256 heatbed descending from Z=372 mm to 116 mm).
   Pure deterministic TypeScript with no DOM or MQTT side effects. */

export type HoldPhase = 'off' | 'wait' | 'warm' | 'hold' | 'trim' | 'ptc' | 'cutoff'

export const P1S_GEOM = {
  boxX: 389,
  boxY: 389,
  boxZ: 458,
  build: 256,
  nozzleZ: 372,       // bedZ = 0 mm reference (hotend tip)
  probeZ: 314,        // Right-wall AHS NTC probe (~58 mm below nozzle, level with bedZ=58mm)
  probeDepthY: 100,   // ~100 mm behind front glass door
  heaterOutletZ: 95,  // Bottom-right AHS outlet below "S" (below lowest bed Z=116 mm)
  heaterIntakeZ: 210, // Mid-right AHS vertical intake zone
  bedAreaFrac: 0.52,
} as const

export type PrinterThermalCtx = {
  bedTemp?: number
  bedTarget?: number
  bedZ?: number        // mm bed drop below nozzle/probe plane (0..256)
  chamberFan?: number  // 0..1 rear exhaust fan
  auxFan?: number      // 0..1 left aux mixing fan
}

export type ChamberPidConfig = {
  target: number
  ptcGuard: boolean
  alwaysOnFan?: boolean // true when turbo fan is wired always-on independent of relay (no dead-air soakback)
  ambient?: number
}

export type ChamberPidInput = {
  temp: number
  actualRelay: boolean
  now: number
  printer?: PrinterThermalCtx
}

export type ChamberPidOut = {
  relay: boolean
  duty: number
  rawDuty: number
  dutyCap: number
  ptcEst: number
  ptcIntakeEst: number
  bedComp: number
  bedZ: number
  error: number
  rate: number
  phase: HoldPhase
  cutoffCount: number
  ptcDeltaMax: number
}

export const MIN_HOLD_TEMP = 15
export const MAX_HOLD_TEMP = 70
export const MAX_SAFE_TEMP = 70
export const WIFI_CEIL_TEMP = 55.0
export const OVERTEMP_MARGIN = 2.0
export const MIN_ON_MS = 6_000
export const MIN_OFF_MS = 8_000
export const PTC_CUTOFF_C = 70.0
export const PTC_SOFT_CEIL_C = 68.2
export const PTC_RESUME_C = 65.8
export const STALL_DETECT_SEC = 45
export const CUTOFF_COOLDOWN_MS = 28_000

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export const clampHoldTarget = (v: number, alwaysOnFan = false) =>
  Number(clamp(Number.isFinite(v) ? v : 53, MIN_HOLD_TEMP, alwaysOnFan ? WIFI_CEIL_TEMP : MAX_HOLD_TEMP).toFixed(1))

export const estimateBedZ = (opts: {
  gcodeState?: string
  layerNum?: number
  nozzleDiameter?: string | number
  fallbackZ?: number
}): number => {
  const layer = Number(opts.layerNum ?? 0)
  if ((opts.gcodeState === 'RUNNING' || opts.gcodeState === 'PAUSE') && Number.isFinite(layer) && layer > 0) {
    const lh = clamp((Number(opts.nozzleDiameter) || 0.4) * 0.5, 0.08, 0.4)
    return Number(clamp(layer * lh, 0, P1S_GEOM.build).toFixed(1))
  }
  const fb = Number(opts.fallbackZ)
  return Number(clamp(Number.isFinite(fb) ? fb : 40, 0, P1S_GEOM.build).toFixed(1))
}

export class ChamberPidController {
  private initialized = false
  private lastAt = 0
  private lastTarget = NaN
  private tempEst = 0
  private rate = 0
  private integral = 0
  private pulseDebt = 0
  private desiredRelay = false
  private switchedAt = 0
  private startedAt = 0

  /* Virtual PTC thermal observer + post-shutoff soakback + 70°C cutoff detector */
  private alwaysOnFanMode: boolean | null = null
  private ptcDelta = 0
  private ptcCoreDelta = 0
  private relayOffSec = 0
  private relayOnAt = 0
  private ptcDeltaMax = 21.5
  private ptcCooling = false
  private stallSec = 0
  private stallBaseTemp = 0
  private cutoffUntil = 0
  private cutoffCount = 0

  reset(temp = 25, actualRelay = false, now = 0) {
    this.initialized = Number.isFinite(temp)
    this.lastAt = now
    this.lastTarget = NaN
    this.tempEst = Number.isFinite(temp) ? temp : 25
    this.rate = 0
    this.integral = 0
    this.pulseDebt = 0
    this.desiredRelay = actualRelay
    this.switchedAt = now - MIN_OFF_MS
    this.startedAt = now
    this.ptcDelta = actualRelay ? 8 : 0
    this.ptcCoreDelta = actualRelay ? 4 : 0
    this.relayOffSec = 0
    this.relayOnAt = actualRelay ? now : 0
    this.ptcCooling = false
    this.stallSec = 0
    this.stallBaseTemp = this.tempEst
    this.cutoffUntil = 0
  }

  /** Clear accumulated time gap without losing learned ptcDeltaMax or integral state. */
  suspend(now = 0) {
    this.lastAt = now
    this.stallSec = 0
    this.desiredRelay = false
    this.pulseDebt = 0
    this.relayOnAt = 0
  }

  step(input: ChamberPidInput, cfg: ChamberPidConfig): ChamberPidOut {
    const target = clampHoldTarget(cfg.target, cfg.alwaysOnFan)
    const alwaysOnFan = Boolean(cfg.alwaysOnFan)
    const ambient = Number.isFinite(cfg.ambient) ? (cfg.ambient as number) : 22
    const now = input.now
    const temp = input.temp
    const pr = input.printer
    const bedZ = clamp(Number.isFinite(pr?.bedZ) ? (pr!.bedZ as number) : 40, 0, P1S_GEOM.build)
    const bedTemp = Number.isFinite(pr?.bedTemp) ? (pr!.bedTemp as number) : NaN
    const bedTarget = Number.isFinite(pr?.bedTarget) ? (pr!.bedTarget as number) : NaN
    const chamberFan = clamp(Number.isFinite(pr?.chamberFan) ? (pr!.chamberFan as number) : 0, 0, 1)
    const auxFan = clamp(Number.isFinite(pr?.auxFan) ? (pr!.auxFan as number) : 0, 0, 1)

    if (this.alwaysOnFanMode === null) {
      this.alwaysOnFanMode = alwaysOnFan
      this.ptcDeltaMax = alwaysOnFan ? 16.5 : 21.5
    } else if (this.alwaysOnFanMode !== alwaysOnFan) {
      this.alwaysOnFanMode = alwaysOnFan
      this.ptcDeltaMax = alwaysOnFan ? Math.min(this.ptcDeltaMax, 16.5) : Math.max(this.ptcDeltaMax, 21.5)
    }

    if (!Number.isFinite(temp)) {
      return {
        relay: false,
        duty: 0,
        rawDuty: 0,
        dutyCap: 1,
        ptcEst: NaN,
        ptcIntakeEst: NaN,
        bedComp: 0,
        bedZ,
        error: 0,
        rate: 0,
        phase: 'wait',
        cutoffCount: this.cutoffCount,
        ptcDeltaMax: this.ptcDeltaMax,
      }
    }

    if (!this.initialized) {
      this.reset(temp, input.actualRelay, now)
      this.lastTarget = target
    }

    const rawDt = (now - this.lastAt) / 1000
    const dt = rawDt > 0 ? clamp(rawDt, 0.25, 30) : 0
    this.lastAt = now

    if (Number.isFinite(this.lastTarget) && Math.abs(target - this.lastTarget) >= 2.0) {
      this.integral *= 0.5
      this.stallSec = 0
      this.stallBaseTemp = temp
    }
    this.lastTarget = target

    /* ---- 1. α-β thermal state estimator ---- */
    if (dt >= 0.4) {
      const pred = this.tempEst + this.rate * dt
      const res = temp - pred
      const alpha = clamp(1 - Math.exp(-dt / 6.2), 0.18, 0.74)
      const beta = ((alpha * alpha) / (2 - alpha)) * 0.72
      this.tempEst = pred + alpha * res
      this.rate = clamp(this.rate + (beta / dt) * res, -0.8, 0.8)
    } else if (dt === 0) {
      this.tempEst = temp
    }

    /* ---- 2. P1S Z-axis geometry (IMG_6626) & AHS PTC intake temperature observer ---- */
    const bedAbsZ = P1S_GEOM.nozzleZ - bedZ // 372 mm (z=0) -> 116 mm (z=256)
    const auxMix = 1 - 0.65 * auxFan
    let baffleCool = 0
    let plumeWarm = 0
    if (Number.isFinite(bedTemp)) {
      if (bedAbsZ > P1S_GEOM.probeZ && bedTemp > ambient + 5) {
        // Bed above probe (bedZ < 58 mm): lower AHS intake draws cooler sub-bed air
        baffleCool = clamp(
          ((bedAbsZ - P1S_GEOM.probeZ) / (P1S_GEOM.nozzleZ - P1S_GEOM.probeZ))
            * auxMix
            * (0.25 + 0.008 * Math.max(0, bedTemp - this.tempEst)),
          0,
          0.9,
        )
      } else if (bedAbsZ <= P1S_GEOM.probeZ) {
        // Bed at/below probe (bedZ >= 58 mm): hot bed plume enters right-wall AHS intake
        // and shrinking clearance over bottom-right outlet (95 mm) increases recirculation
        const dropFrac = clamp((P1S_GEOM.probeZ - bedAbsZ) / (P1S_GEOM.probeZ - 116), 0, 1)
        const pinchBoost = bedAbsZ < P1S_GEOM.heaterIntakeZ
          ? ((P1S_GEOM.heaterIntakeZ - bedAbsZ) / (P1S_GEOM.heaterIntakeZ - 116)) * 0.016
          : 0
        plumeWarm = clamp(
          (0.008 + dropFrac * 0.024 + pinchBoost) * auxMix * Math.max(0, bedTemp - this.tempEst),
          0,
          2.6,
        ) * (alwaysOnFan ? 0.55 : 1.0)
      }
    }
    const ptcIntakeEst = this.tempEst - baffleCool + plumeWarm

    /* ---- 3. Virtual PTC core + post-shutoff soakback thermal observer ---- */
    if (input.actualRelay) {
      if (!this.relayOnAt) this.relayOnAt = now
    } else {
      this.relayOnAt = 0
    }
    if (dt > 0) {
      if (input.actualRelay) {
        this.relayOffSec = 0
        // Under always-on forced airflow, PTC settles faster and stores less dead-air soakback
        const tauCoreHeat = alwaysOnFan ? 130 : 150
        const tauHeat = alwaysOnFan ? 48 : 55
        this.ptcCoreDelta += (this.ptcDeltaMax - this.ptcCoreDelta) * (1 - Math.exp(-dt / tauCoreHeat))
        this.ptcDelta += (this.ptcDeltaMax - this.ptcDelta) * (1 - Math.exp(-dt / tauHeat))
      } else {
        this.relayOffSec += dt
        const tauCoreCool = alwaysOnFan ? 45 : 110
        this.ptcCoreDelta *= Math.exp(-dt / tauCoreCool)
        let tauCool = 22
        if (!alwaysOnFan) {
          // Heavy continuous heat soakback slows cooling briefly when block is deeply saturated
          const deepSoak = this.ptcCoreDelta > 15 && this.relayOffSec >= 15 && this.relayOffSec <= 45
          tauCool = deepSoak ? 68 : 48
        }
        this.ptcDelta *= Math.exp(-dt / tauCool)
      }
    }
    const ptcEst = ptcIntakeEst + this.ptcDelta

    /* ---- 4. 70°C thermal-cutoff stall detector & self-adaptation ---- */
    if (cfg.ptcGuard && dt > 0 && input.actualRelay && this.tempEst >= 36 && target - this.tempEst > 0.4 && now >= this.cutoffUntil) {
      if (this.stallSec === 0) {
        this.stallBaseTemp = temp
        this.stallSec = dt
      } else if (temp >= this.stallBaseTemp + 0.15) {
        this.stallBaseTemp = temp
        this.stallSec = 0
      } else {
        this.stallSec += dt
        const stalledFlat = this.stallSec >= STALL_DETECT_SEC && temp <= this.stallBaseTemp + 0.05
        const coolingUnderLoad = this.stallSec >= 35 && temp <= this.stallBaseTemp - 0.25 && this.rate < -0.002
        if (stalledFlat || coolingUnderLoad) {
          const onDurSec = this.relayOnAt ? (now - this.relayOnAt) / 1000 : 0
          const activeTrip = onDurSec >= 40 && ptcEst >= 63.5 && this.tempEst >= 47.0
          this.cutoffCount++
          this.cutoffUntil = now + CUTOFF_COOLDOWN_MS
          if (activeTrip) {
            this.ptcDeltaMax = Math.min(26.5, this.ptcDeltaMax + 2.0)
            this.ptcDelta = Math.max(this.ptcDelta, PTC_CUTOFF_C - ptcIntakeEst)
          } else {
            // Already-open soakback klixon caught on restart: cool cleanly without corrupting ptcDeltaMax
            this.ptcDelta = Math.max(this.ptcDelta, 16)
          }
          this.stallSec = 0
          this.ptcCooling = true
          this.pulseDebt = Math.min(this.pulseDebt, 0)
        }
      }
    } else {
      this.stallSec = 0
      this.stallBaseTemp = temp
    }

    /* ---- 5. PTC anti-accumulation guard & Z-aware duty ceiling ---- */
    const inCutoff = cfg.ptcGuard && now < this.cutoffUntil
    let dutyCap = 1.0
    if (cfg.ptcGuard) {
      if (inCutoff || ptcEst >= PTC_SOFT_CEIL_C) {
        this.ptcCooling = true
      } else if (this.ptcCooling) {
        const resumeFloor = Math.min(PTC_RESUME_C, ptcIntakeEst + Math.max(1.5, PTC_SOFT_CEIL_C - ptcIntakeEst - 1.5))
        if (ptcEst <= resumeFloor) this.ptcCooling = false
      }
      if (ptcIntakeEst >= (alwaysOnFan ? 46 : 44)) {
        const margin = Math.max(2.0, PTC_CUTOFF_C - ptcIntakeEst)
        dutyCap = clamp(margin / (this.ptcDeltaMax * (alwaysOnFan ? 1.03 : 1.06)), 0.25, 1.0)
      }
      // Hot-bed stagnant-duct soft-start applies only to parallel-fan setups (always-on fan keeps duct flushed)
      if (!alwaysOnFan) {
        const runAgeSec = this.startedAt > 0 ? (now - this.startedAt) / 1000 : 999
        if (Number.isFinite(bedTemp) && bedTemp >= 60 && this.tempEst >= 43 && runAgeSec < 75) {
          dutyCap = Math.min(dutyCap, 0.68)
        }
      }
    } else {
      this.ptcCooling = false
    }

    /* ---- 6. 3-zone physics feedforward + Z-scheduled PID ---- */
    // Probe sits at bedZ=58 mm (Z=314 mm): coupling peaks near bedZ=58..100 mm and tapers above/below
    const bedRelProbe = bedZ - (P1S_GEOM.nozzleZ - P1S_GEOM.probeZ)
    const bedToProbe = bedRelProbe < 0
      ? 0.72 + 0.28 * Math.exp(bedRelProbe / 65)
      : 0.48 + 0.52 * Math.exp(-bedRelProbe / 145)
    let bedEff = bedTemp
    if (Number.isFinite(bedTemp)) {
      if (Number.isFinite(bedTarget) && bedTarget >= 30 && bedTarget > bedTemp + 2) {
        bedEff = bedTemp + clamp((bedTarget - bedTemp) * 0.25, 0, 14)
      } else if (bedTarget === 0 && bedTemp > 45) {
        bedEff = Math.max(ambient, bedTemp - 6)
      }
    }
    const baseLossFF = 0.020 * Math.max(0, target - ambient)
    const bedHeatFF = Number.isFinite(bedEff)
      ? 0.0085 * Math.max(0, bedEff - target) * bedToProbe
      : 0
    const fanLossFF = chamberFan * 0.018 * Math.max(0, target - ambient)
    const uFF = clamp(baseLossFF - bedHeatFF + fanLossFF, 0, 0.85)
    const bedComp = Number((-bedHeatFF + fanLossFF).toFixed(3))

    // Bed sits between bottom-right outlet (95 mm) and probe (314 mm) once bedZ > 58 mm
    const bedAboveProbe = Math.max(0, bedAbsZ - P1S_GEOM.probeZ) / (P1S_GEOM.nozzleZ - P1S_GEOM.probeZ)
    const underClearance = clamp(
      (bedAbsZ - P1S_GEOM.heaterOutletZ) / (P1S_GEOM.probeZ - P1S_GEOM.heaterOutletZ),
      0,
      1,
    )
    const baffleRatio = clamp(0.15 + 0.20 * (1 - bedAboveProbe) + 0.65 * (1 - underClearance), 0, 1)
    const kp = (alwaysOnFan ? 0.52 : 0.42) * (1 + 0.14 * (1 - baffleRatio))
    const kd = (alwaysOnFan ? 13.5 : 11.5) * (1 + 0.20 * baffleRatio)
    const ki = alwaysOnFan ? 0.0095 : 0.0075
    const brakeLead = (alwaysOnFan ? 7.5 : 6.0) + 2.0 * baffleRatio

    const err = target - this.tempEst
    const uP = kp * err
    const uD = -kd * this.rate
    const uPre = uFF + uP + this.integral + uD

    if (dt > 0 && Math.abs(err) <= 2.2 && !inCutoff && !this.ptcCooling) {
      const satHigh = uPre >= dutyCap && err > 0
      const satLow = uPre <= 0 && err < 0
      if (!satHigh && !satLow) {
        this.integral = clamp(this.integral + ki * err * dt, -0.45, 0.62)
      }
    }

    const rawDuty = clamp(uFF + uP + this.integral + uD, 0, 1)
    const overTemp = temp >= target + OVERTEMP_MARGIN || temp >= MAX_SAFE_TEMP || (alwaysOnFan && temp >= WIFI_CEIL_TEMP)
    const duty = overTemp || inCutoff || this.ptcCooling ? 0 : Math.min(rawDuty, dutyCap)

    /* ---- 7. Sigma-Delta time-proportional relay modulator ---- */
    if (dt > 0) {
      this.pulseDebt = clamp(this.pulseDebt + (duty - (this.desiredRelay ? 1 : 0)) * dt, -10, 10)
    }

    if (overTemp || inCutoff) {
      if (this.desiredRelay) {
        this.desiredRelay = false
        this.switchedAt = now
      }
      this.pulseDebt = Math.min(this.pulseDebt, 0)
    } else if (this.desiredRelay) {
      const elapsedOn = now - this.switchedAt
      const canCoolOff = this.ptcCooling && elapsedOn >= MIN_ON_MS
      const debtOff = alwaysOnFan
        ? (Math.abs(err) <= 0.8 ? -1.25 : Math.abs(err) <= 1.5 ? -1.6 : -2.4)
        : (Math.abs(err) <= 1.2 ? -1.8 : -2.6)
      const predictiveBrake = alwaysOnFan
        ? (temp >= target + 0.05 && this.rate > -0.002)
          || (this.rate > 0.0008 && this.tempEst + this.rate * brakeLead >= target - 0.03 && temp >= target - 0.25)
          || temp >= target + 0.30
        : (temp >= target + 0.08 && this.rate > -0.003)
          || (this.rate > 0.001 && this.tempEst + this.rate * brakeLead >= target - 0.02 && temp >= target - 0.18)
      const softOverTarget = alwaysOnFan && temp >= target + 0.35
      if (softOverTarget) this.pulseDebt = Math.min(this.pulseDebt, 0)
      if (canCoolOff || (elapsedOn >= MIN_ON_MS && (softOverTarget || predictiveBrake || duty <= 0.02 || (duty < 0.94 && this.pulseDebt <= debtOff)))) {
        this.desiredRelay = false
        this.switchedAt = now
      }
    } else {
      const elapsedOff = now - this.switchedAt
      const debtOn = alwaysOnFan
        ? (Math.abs(err) <= 0.8 ? 1.25 : Math.abs(err) <= 1.5 ? 1.6 : 2.4)
        : (Math.abs(err) <= 1.2 ? 1.8 : 2.5)
      const fallingCatch = alwaysOnFan
        ? this.rate <= -0.006 && temp <= target + 0.05 && this.tempEst + this.rate * 6.0 <= target - 0.03
        : this.rate <= -0.005
          && (temp <= target + 0.05 || this.tempEst + this.rate * 6.0 <= target - 0.02)
          && temp <= target + 0.15
      const soakFlush = !alwaysOnFan
        && elapsedOff >= 14_000
        && this.ptcDelta >= 5.5
        && this.tempEst >= 43.5
        && temp <= target + 0.25
        && this.rate <= 0.003
        && duty >= 0.20
      const safeToHeat = !this.ptcCooling && !inCutoff && (
        alwaysOnFan
          ? ((temp < target + 0.02 && this.tempEst + this.rate * 5.0 < target + 0.02 && (temp <= target - 0.05 || this.rate <= 0.001)) || fallingCatch)
          : ((temp < target + 0.02 && this.tempEst + this.rate * 6 < target + 0.02 && (temp <= target - 0.05 || this.rate <= 0.002))
            || fallingCatch
            || soakFlush)
      )
      const errRecoverThresh = alwaysOnFan ? 0.10 : 0.16
      if (elapsedOff >= MIN_OFF_MS && safeToHeat) {
        if (duty >= 0.94 || (this.pulseDebt >= debtOn && duty >= 0.04) || (err >= errRecoverThresh && duty >= 0.12) || (fallingCatch && duty >= 0.25) || soakFlush) {
          this.desiredRelay = true
          this.switchedAt = now
        }
      }
    }

    let phase: HoldPhase
    if (inCutoff) phase = 'cutoff'
    else if (this.ptcCooling) phase = 'ptc'
    else if (err > 1.2) phase = 'warm'
    else if (Math.abs(err) <= 0.5) phase = 'hold'
    else phase = 'trim'

    return {
      relay: this.desiredRelay,
      duty,
      rawDuty,
      dutyCap,
      ptcEst: Number(ptcEst.toFixed(1)),
      ptcIntakeEst: Number(ptcIntakeEst.toFixed(1)),
      bedComp,
      bedZ,
      error: Number((this.tempEst - target).toFixed(1)),
      rate: this.rate,
      phase,
      cutoffCount: this.cutoffCount,
      ptcDeltaMax: this.ptcDeltaMax,
    }
  }
}

export const createChamberPid = () => new ChamberPidController()
