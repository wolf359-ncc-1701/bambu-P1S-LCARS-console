import { describe, it, expect } from 'vitest'
import type { DevicePrint } from '@bambulab-p1screen/printer-api'
import { frameData, iosRoutes, printReport, validViewer, viewerFields } from './ios'

const base = { gcode_state: 'RUNNING', mc_percent: 62.2, layer_num: 12, total_layer_num: 22,
  mc_remaining_time: 18, task_id: '22', subtask_id: '23', subtask_name: 'Private project',
  gcode_file: 'private.3mf' } as unknown as DevicePrint
const report = (patch: Record<string, unknown>) => printReport({ ...base, ...patch }, 'TEST', true, 1000, 2000)
const origin = 'https://test.user.workers.dev'
const token = 'c'.repeat(64)
const json = (o: unknown) => viewerFields(JSON.stringify(o))

describe('iPhone status boundary', () => {
  it('carries no file name or project title to the activity', () => {
    expect(report({})).toEqual({ op: 'status', phase: 'RUNNING', percent: 62, layer: 12, layers: 22,
      minutes: 18, job: 'TEST|22|23' })
  })
  it('does not forecast progress while paused and never synthesizes a completion', () => {
    expect(report({ gcode_state: 'PAUSE' })).toMatchObject({ phase: 'PAUSE', percent: 62 })
    expect(report({ gcode_state: 'SLICING', mc_percent: -1 })).toMatchObject({ phase: 'PREPARE', percent: 0 })
    for (const value of [NaN, -1, 101, '70']) expect(report({ mc_percent: value })).toBeNull()
    for (const phase of ['IDLE','FINISH','FAILED']) expect(report({ gcode_state: phase })).toMatchObject({ phase })
    expect(report({ gcode_state: 'UNKNOWN' })).toBeNull()
  })
  it('marks old or impossible timestamps offline, even after a clock adjustment', () => {
    for (const when of [0,-1,NaN,1000,60000]) {
      expect(printReport(base, 'TEST', true, when, 50000)).toEqual({ op: 'status', phase: 'OFFLINE' })
    }
    expect(printReport(base, 'TEST', false, 1000, 1500)).toMatchObject({ phase: 'OFFLINE' })
    expect(printReport(base, '', true, 1000, 1500)).toBeNull()
  })
  it('only maps page identifiers, without control parameters', () => {
    expect([...iosRoutes.keys()]).toEqual(['home','chamber','temperature','camera','connection'])
    expect(iosRoutes.get('chamber')).toBe('/control?m=chamber')
    for (const key of ['chamber?on=1','stop','__proto__','/control','https://example.org']) expect(iosRoutes.has(key)).toBe(false)
  })
})

describe('iPhone viewer', () => {
  it('ingests only the two viewer fields', () => {
    expect(json({ origin, VIEW_TOKEN: token })).toEqual({ origin, token })
    for (const item of [null,[],{ origin, PUBLISH_TOKEN: token }, { origin, VIEW_TOKEN: token, extra: true },
      { origin, VIEW_TOKEN: 1234 },{ origin: null, VIEW_TOKEN: token }]) expect(() => json(item)).toThrow()
    expect(() => viewerFields(' '.repeat(2049))).toThrow()
  })
  it('never accepts cleartext, URL credentials, ports, relative paths or parameters', () => {
    for (const value of ['http://test.site','https://a@b.site','https://localhost','https://10.0.0.1',
      origin + '?key=test', origin + '/x', origin + ':8888', origin + '#hi']) expect(validViewer(value, token)).toBe(false)
    for (const key of [token.slice(1), token + 'c', token.toUpperCase(), ' ' + token]) expect(validViewer(origin, key)).toBe(false)
  })
  it('keeps picture frames within 4 MiB and checks both JPEG markers', () => {
    const bytes = [255,216,0,1,255,217]
    expect(Array.from(frameData(btoa(String.fromCharCode(...bytes))))).toEqual(bytes)
    for (const input of ['', '!', 'A'.repeat(5592409), btoa('text'), btoa(String.fromCharCode(...bytes.slice(1))),
      btoa(String.fromCharCode(...bytes.slice(0,-1)))]) expect(() => frameData(input)).toThrow()
  })
})
