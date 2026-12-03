interface TutorialViewport {
  readonly height: number
}

interface TutorialTarget {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

export interface EuclidTutorialPanelLayout {
  readonly spotlight: {
    readonly top: number
    readonly left: number
    readonly width: number
    readonly height: number
  }
  readonly cardTop: string
}

const SPOTLIGHT_PADDING = 8
const MIN_CARD_TOP = 180
const LOWER_BAND_RATIO = 0.4

export function getEuclidTutorialPanelLayout(
  viewport: TutorialViewport,
  target: TutorialTarget,
): EuclidTutorialPanelLayout {
  // Keep the card above targets sitting in the lower part of the screen,
  // honouring a minimum top margin; otherwise centre it vertically.
  const cardTop = target.top > viewport.height * LOWER_BAND_RATIO
    ? `${Math.max(MIN_CARD_TOP, target.top / 2)}px`
    : '50%'

  return {
    spotlight: {
      top: target.top - SPOTLIGHT_PADDING,
      left: target.left - SPOTLIGHT_PADDING,
      width: target.width + SPOTLIGHT_PADDING * 2,
      height: target.height + SPOTLIGHT_PADDING * 2,
    },
    cardTop,
  }
}
