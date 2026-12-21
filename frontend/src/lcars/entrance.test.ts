import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const sheet = readFileSync(new URL('./lcars.css', import.meta.url), 'utf8').replace(/\s+/g, ' ')

// The long page chain and the quick overlay chain were shared by V1.3.12 and
// V1.3.5. A route-specific rule must not silently shorten either one.
const delays = (group: 'o' | 'q') => {
  const entries = [...sheet.matchAll(/\.stg\[data-([oq])="(\d)"\]\s*\{\s*animation-delay:\s*([.\d]+)s;/g)]
  return entries.filter(([, key]) => key === group)
    .map(([, , order, seconds]) => [Number(order), Math.round(Number(seconds) * 1000)])
}

describe('LCARS V1.3.5 motion', () => {
  it('retains the two distinct arrival sequences for touch and voice', () => {
    expect(delays('o')).toEqual([[1, 60], [2, 360], [3, 660], [4, 860], [5, 1160], [6, 1760]])
    expect(delays('q')).toEqual([[1, 40], [2, 100], [3, 160], [4, 220], [5, 280]])
    expect(sheet).not.toContain('.voice-nav')
    expect(sheet).not.toMatch(/\.stg\.(?:card|silo|rec|lb|sl)\b/)
  })

  it('keeps the dark gap between the first strike and the final label', () => {
    expect(sheet).toContain('.stg { animation: stgStamp .27s step-end backwards; }')
    expect(sheet).toContain('0% { opacity: 0 } 1% { opacity: .55 } 34% { opacity: .15 } 67% { opacity: 1 }')
    expect(sheet).toContain('.stg.sx { animation-name: stgWipeX;')
    expect(sheet).toContain('.stg.sy { animation-name: stgWipeY;')
  })

  it('strobes tabs independently of the press overlay and the title', () => {
    expect(sheet).toContain('.strobe { animation: strobe .28s step-end 4; }')
    expect(sheet).toContain('.strobe.s3 { animation: strobe .2s step-end 3; }')
    expect(sheet).toContain('.flk2 { animation: flk2 .18s step-end 1; }')
    expect(sheet).toContain('.hit-a::before { animation: hitA .17s step-end 1; }')
    expect(sheet).toContain('.hit-b::before { animation: hitB .17s step-end 1; }')
  })
})
