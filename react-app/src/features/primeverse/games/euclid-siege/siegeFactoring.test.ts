import { describe, expect, it } from 'vitest'

import {
  createSiegeEnemy,
  createSiegeState,
  primeFactors,
  stepSiege,
  type SiegeInput,
  type SiegeState,
} from './siegeLogic'

const idle: SiegeInput = {
  moveX: 0,
  moveZ: 0,
  guarding: false,
  attackQueued: false,
  factorQueued: false,
  pulseQueued: false,
}

function combatState(overrides: Partial<SiegeState> = {}): SiegeState {
  const base = createSiegeState()
  return {
    ...base,
    phase: 'wave',
    elapsedMs: 3_000,
    phaseEndsAtMs: 0,
    waveIndex: 0,
    ...overrides,
  }
}

function shieldedEnemy(composite: number) {
  return { ...createSiegeEnemy({ composite, sector: 'ember' }, 0, 0), position: [0, 6] as const }
}

/** Queues a factor pulse, advancing past the lance cooldown first. */
function factor(state: SiegeState, prime: SiegeState['selectedPrime']): SiegeState {
  const ready = { ...state, elapsedMs: Math.max(state.elapsedMs, state.player.factorReadyAtMs), selectedPrime: prime }
  return stepSiege(ready, { ...idle, factorQueued: true }, 16).state
}

describe('composite shield prime factorization', () => {
  it('decomposes the wave composites into their prime factors', () => {
    expect(primeFactors(6)).toEqual([2, 3])
    expect(primeFactors(10)).toEqual([2, 5])
    expect(primeFactors(15)).toEqual([3, 5])
    expect(primeFactors(12)).toEqual([2, 2, 3])
    expect(primeFactors(25)).toEqual([5, 5])
    expect(primeFactors(91)).toEqual([7, 13])
    expect(primeFactors(210)).toEqual([2, 3, 5, 7])
  })

  it('rejects non-factorable inputs', () => {
    expect(primeFactors(1)).toEqual([])
    expect(primeFactors(0)).toEqual([])
    expect(primeFactors(-6)).toEqual([])
    expect(primeFactors(7.5)).toEqual([])
  })
})

describe('shield-dividing combat math', () => {
  it('divides the shield by a valid prime and rewards the combo', () => {
    let state = combatState({ enemies: [shieldedEnemy(15)], selectedPrime: 3 })

    state = factor(state, 3)
    expect(state.enemies[0].shieldRemaining).toBe(5)
    expect(state.combo).toBe(1)
    expect(state.bestCombo).toBe(1)
  })

  it('emits a shield-break and exposes the core when the shield reaches 1', () => {
    // 10 -> /2 = 5 -> /5 = 1
    let state = combatState({ enemies: [shieldedEnemy(10)], selectedPrime: 2 })

    const first = stepSiege(
      { ...state, selectedPrime: 2 },
      { ...idle, factorQueued: true },
      16,
    )
    state = first.state
    expect(state.enemies[0].shieldRemaining).toBe(5)

    const second = stepSiege(
      { ...state, elapsedMs: state.player.factorReadyAtMs, selectedPrime: 5 },
      { ...idle, factorQueued: true },
      16,
    )
    state = second.state
    expect(state.enemies[0].shieldRemaining).toBe(1)
    expect(second.events.some((event) => event.kind === 'shield-break')).toBe(true)
  })

  it('punishes an invalid prime: no division, enrage, and a broken combo', () => {
    let state = combatState({ enemies: [shieldedEnemy(15)], selectedPrime: 3 })

    // Build a combo with a valid factor first.
    state = factor(state, 3)
    expect(state.enemies[0].shieldRemaining).toBe(5)
    expect(state.combo).toBe(1)

    // 2 does not divide the remaining shield of 5.
    const invalid = stepSiege(
      { ...state, elapsedMs: state.player.factorReadyAtMs, selectedPrime: 2 },
      { ...idle, factorQueued: true },
      16,
    )
    state = invalid.state
    expect(state.enemies[0].shieldRemaining).toBe(5)
    expect(state.enemies[0].enragedUntilMs).toBeGreaterThan(state.elapsedMs)
    expect(state.combo).toBe(0)
    expect(invalid.events.some((event) => event.kind === 'factor-miss')).toBe(true)
  })

  it('fully factors a repeated-factor shield using the same prime twice', () => {
    // 12 = 2 * 2 * 3
    let state = combatState({ enemies: [shieldedEnemy(12)], selectedPrime: 2 })

    state = factor(state, 2)
    expect(state.enemies[0].shieldRemaining).toBe(6)
    state = factor(state, 2)
    expect(state.enemies[0].shieldRemaining).toBe(3)

    const last = stepSiege(
      { ...state, elapsedMs: state.player.factorReadyAtMs, selectedPrime: 3 },
      { ...idle, factorQueued: true },
      16,
    )
    state = last.state
    expect(state.enemies[0].shieldRemaining).toBe(1)
    expect(last.events.some((event) => event.kind === 'shield-break')).toBe(true)
  })
})
