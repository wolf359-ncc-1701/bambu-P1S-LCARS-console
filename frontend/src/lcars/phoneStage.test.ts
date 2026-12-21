import { describe, expect, it } from 'vitest'
import { phoneStage, stageWidthFor, STAGE_H, BASE_W } from './stage'

describe('full-glass iPhone stage', () => {
  it.each([[912,420,62],[812,375,44],[852,393,59],[932,430,59],[956,440,62],[667,375,0]])(
    'uses one uniform transform to fill %dx%d', (width, height, margin) => {
      for (const side of ['left','right']) {
        const fit = phoneStage(width, height, { side, margin })
        // 667×375 rounds a 16:9 screen to a whole number of CSS pixels.
        expect(Math.abs(fit.w * fit.scale - width)).toBeLessThan(0.5)
        expect(fit.scale * STAGE_H).toBeCloseTo(height, 4)
        expect(fit.wing + fit.cutRight + BASE_W).toBeCloseTo(fit.w)
        expect((fit.cutLeft + fit.cutRight) * fit.scale).toBeGreaterThanOrEqual(margin)
        if (margin) expect(fit.wing).toBeGreaterThanOrEqual(72)
      }
    })
  it('keeps the Android layout, letterboxes narrow windows and bounds extremes', () => {
    expect(stageWidthFor(912,420)).toBe(780)
    expect(phoneStage(660,390).w).toBe(640)
    expect(phoneStage(1024,390).w).toBe(812)
  })
})
