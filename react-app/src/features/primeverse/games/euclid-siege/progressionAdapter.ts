import { useProgressionStore } from '../../../../progression/progressionStore'

export type EuclidSiegeOutcome = 'victory' | 'defeat'

export interface EuclidSiegeProgressInput {
  readonly outcome: EuclidSiegeOutcome
  readonly score: number
  /** Run duration in milliseconds (from state.elapsedMs). */
  readonly duration: number
  readonly xp: number
}

/**
 * Translates a finished Cerco de Euclides run into progression XP.
 *
 * Defending the reactor earns XP even on a loss, so both victory and defeat
 * yield a positive, deterministic reward derived purely from the run score and
 * the number of waves held. Victory adds a clearance bonus on top.
 */
export function computeEuclidSiegeXp(outcome: EuclidSiegeOutcome, score: number, wavesSurvived: number): number {
  const safeScore = Math.max(0, Math.floor(score))
  const safeWaves = Math.max(0, Math.floor(wavesSurvived))
  const base = Math.round(safeScore / 10) + safeWaves * 20
  const victoryBonus = outcome === 'victory' ? 200 : 0
  return base + victoryBonus
}

/**
 * Records a single Cerco de Euclides run into the shared progression store.
 * Mirrors the repository adapter shape: read the store, update the best score
 * for this game id, award XP, and report whether a new best was set.
 */
export function recordEuclidSiegeProgress(result: EuclidSiegeProgressInput): boolean {
  const progression = useProgressionStore.getState()
  const isNewBest = progression.updateBestScore('euclid-siege', result.score)
  progression.awardXp(result.xp)
  return isNewBest
}
