import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  computeEuclidSiegeXp,
  recordEuclidSiegeProgress,
  type EuclidSiegeProgressInput,
} from './progressionAdapter'

const updateBestScore = vi.fn<(gameId: string, score: number) => boolean>()
const awardXp = vi.fn<(amount: number) => void>()

vi.mock('../../../../progression/progressionStore', () => ({
  useProgressionStore: {
    getState: () => ({ updateBestScore, awardXp }),
  },
}))

function victoryRun(overrides: Partial<EuclidSiegeProgressInput> = {}): EuclidSiegeProgressInput {
  return {
    outcome: 'victory',
    score: 4_200,
    duration: 182_000,
    xp: 640,
    ...overrides,
  }
}

describe('recordEuclidSiegeProgress', () => {
  beforeEach(() => {
    updateBestScore.mockReset()
    awardXp.mockReset()
  })

  it('records a single run with exactly one store mutation of each kind', () => {
    updateBestScore.mockReturnValue(true)

    const isNewBest = recordEuclidSiegeProgress(victoryRun())

    expect(updateBestScore).toHaveBeenCalledTimes(1)
    expect(updateBestScore).toHaveBeenCalledWith('euclid-siege', 4_200)
    expect(awardXp).toHaveBeenCalledTimes(1)
    expect(awardXp).toHaveBeenCalledWith(640)
    expect(isNewBest).toBe(true)
  })

  it('returns the best-score result reported by the store', () => {
    updateBestScore.mockReturnValue(false)

    expect(recordEuclidSiegeProgress(victoryRun({ score: 10 }))).toBe(false)
    expect(updateBestScore).toHaveBeenCalledWith('euclid-siege', 10)
  })

  it('maps each run to its own single set of mutations when called per run', () => {
    updateBestScore.mockReturnValue(true)

    recordEuclidSiegeProgress(victoryRun())
    recordEuclidSiegeProgress(victoryRun({ outcome: 'defeat', score: 900, xp: 110 }))

    expect(updateBestScore).toHaveBeenCalledTimes(2)
    expect(awardXp).toHaveBeenCalledTimes(2)
    expect(awardXp).toHaveBeenNthCalledWith(1, 640)
    expect(awardXp).toHaveBeenNthCalledWith(2, 110)
  })
})

describe('computeEuclidSiegeXp', () => {
  it('awards XP on defeat so defending the reactor still rewards the player', () => {
    const defeatXp = computeEuclidSiegeXp('defeat', 1_500, 2)
    expect(defeatXp).toBeGreaterThan(0)
    // 1500 / 10 + 2 * 20 = 190, no victory bonus
    expect(defeatXp).toBe(190)
  })

  it('adds a clearance bonus on victory over the same score', () => {
    const score = 1_500
    const waves = 5
    const defeat = computeEuclidSiegeXp('defeat', score, waves)
    const victory = computeEuclidSiegeXp('victory', score, waves)
    expect(victory).toBe(defeat + 200)
  })

  it('is deterministic and never negative for degenerate inputs', () => {
    expect(computeEuclidSiegeXp('defeat', -50, -3)).toBe(0)
    expect(computeEuclidSiegeXp('victory', 0, 0)).toBe(200)
  })
})
