import { describe, expect, it } from 'vitest'

import {
  coopEnemiesToLocal,
  decodeCoopState,
  encodeCoopState,
  mergeFacts,
  shouldAdoptSeed,
  type CatacombsCoopState,
} from './catacombsCoop'

const enemies = [
  { id: 'mitm-23', x: 12.34, z: -8.71, mode: 'chase' },
  { id: 'mitm-46', x: -20, z: 4, mode: 'patrol' },
] as const

const state: CatacombsCoopState = {
  seed: 4_021_337_001,
  runAgeMs: 61_250,
  levelIndex: 2,
  won: false,
  beam: { on: true, x: 0.6, z: -0.8, sprinting: true },
  noise: { x: 3, z: -4.5, intensity: 0.85, ageMs: 300 },
  enemies,
  openedDrawers: ['hotel-front-1'],
  collectedPrimes: [2, 3],
  collectedSupplies: ['hotel-cell-05'],
  solvedPuzzles: ['yellow-offices', 'modular-pools'],
}

const overTheWire = (value: CatacombsCoopState) => (
  decodeCoopState(JSON.parse(JSON.stringify(encodeCoopState(value))))
)

describe('catacombs co-op wire format', () => {
  it('round-trips a full packet through the opaque relay payload', () => {
    expect(overTheWire(state)).toEqual(state)
  })

  it('tells who mirrors a floor from who simulates one without creatures', () => {
    expect(overTheWire({ ...state, enemies: null, noise: null })).toEqual({ ...state, enemies: null, noise: null })
    expect(overTheWire({ ...state, enemies: [] })?.enemies).toEqual([])
  })

  it('rejects malformed or hostile payloads instead of throwing', () => {
    const valid = encodeCoopState(state) as Record<string, unknown>
    expect(decodeCoopState(null)).toBeNull()
    expect(decodeCoopState({ ...valid, v: 1 })).toBeNull()
    expect(decodeCoopState({ ...valid, e: [['x', 1, 2, 'flying']] })).toBeNull()
    expect(decodeCoopState({ ...valid, e: 'nope' })).toBeNull()
    expect(decodeCoopState({ ...valid, b: [1, 2] })).toBeNull()
    expect(decodeCoopState({ ...valid, l: -1 })).toBeNull()
    expect(decodeCoopState({ ...valid, p: ['2'] })).toBeNull()
  })

  it('merges facts as a union, in any order, and reports when nothing is new', () => {
    const known = ['a', 'b']
    expect(mergeFacts(known, ['b', 'a'])).toBe(known)
    expect(mergeFacts(known, ['b', 'c', 'c'])).toEqual(['a', 'b', 'c'])
    expect([...mergeFacts(['c'], ['a'])].sort()).toEqual([...mergeFacts(['a'], ['c'])].sort())
  })

  it('makes both sides agree on which map survives', () => {
    const older = { id: 'z', seed: 1, runAgeMs: 90_000 }
    const newer = { id: 'a', seed: 2, runAgeMs: 4_000 }
    expect(shouldAdoptSeed(newer, older)).toBe(true)
    expect(shouldAdoptSeed(older, newer)).toBe(false)
    expect(shouldAdoptSeed({ ...older, runAgeMs: null }, newer)).toBe(true)
    expect(shouldAdoptSeed(older, { ...older, id: 'a' })).toBe(false)
    const tieA = { id: 'a', seed: 1, runAgeMs: 1_000 }
    const tieB = { id: 'b', seed: 2, runAgeMs: 1_080 }
    expect(shouldAdoptSeed(tieA, tieB)).toBe(false)
    expect(shouldAdoptSeed(tieB, tieA)).toBe(true)
  })

  it('converts replicated creatures into inert local enemies', () => {
    const locals = coopEnemiesToLocal(enemies, [])
    expect(locals).toHaveLength(2)
    expect(locals[0].mode).toBe('chase')
    expect(locals[0].huntCooldownUntil).toBe(0)
    expect(locals[0].lastKnown).toEqual({ x: locals[0].x, z: locals[0].z })
  })
})
