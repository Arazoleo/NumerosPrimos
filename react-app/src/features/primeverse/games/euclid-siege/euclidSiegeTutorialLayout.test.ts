import { describe, expect, it } from 'vitest'

import { getEuclidTutorialPanelLayout } from './euclidSiegeTutorialLayout'

describe('Euclid Siege tutorial panel placement', () => {
  it('insets the spotlight by 8px on each side and grows it by 16px', () => {
    const layout = getEuclidTutorialPanelLayout(
      { height: 900 },
      { left: 120, top: 200, width: 300, height: 80 },
    )
    expect(layout.spotlight).toEqual({ top: 192, left: 112, width: 316, height: 96 })
  })

  it('centres the card for targets in the upper 40% of the viewport', () => {
    // top (200) is below height*0.4 (360), so the card stays centred.
    const layout = getEuclidTutorialPanelLayout(
      { height: 900 },
      { left: 0, top: 200, width: 100, height: 40 },
    )
    expect(layout.cardTop).toBe('50%')
  })

  it('uses target.top/2 when the target sits below 40% and half-top clears the minimum', () => {
    // top (500) > height*0.4 (360); 500/2 = 250 >= 180 clamp.
    const layout = getEuclidTutorialPanelLayout(
      { height: 900 },
      { left: 0, top: 500, width: 100, height: 40 },
    )
    expect(layout.cardTop).toBe('250px')
  })

  it('clamps the card top to 180px when half of target.top is smaller', () => {
    // top (370) > height*0.4 (360); 370/2 = 185 >= 180, so 185px.
    const nearBoundary = getEuclidTutorialPanelLayout(
      { height: 900 },
      { left: 0, top: 370, width: 100, height: 40 },
    )
    expect(nearBoundary.cardTop).toBe('185px')

    // top (300) > height*0.4 (240 on a 600-high viewport); 300/2 = 150 < 180 clamp.
    const clamped = getEuclidTutorialPanelLayout(
      { height: 600 },
      { left: 0, top: 300, width: 100, height: 40 },
    )
    expect(clamped.cardTop).toBe('180px')
  })

  it('treats the 40% boundary as exclusive (equal top stays centred)', () => {
    // top (360) is exactly height*0.4, which is not greater than the band, so '50%'.
    const layout = getEuclidTutorialPanelLayout(
      { height: 900 },
      { left: 0, top: 360, width: 100, height: 40 },
    )
    expect(layout.cardTop).toBe('50%')
  })
})
