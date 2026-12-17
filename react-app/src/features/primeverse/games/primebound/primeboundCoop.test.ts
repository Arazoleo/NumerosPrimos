import { describe, expect, it } from 'vitest'

import {
  coopEnemyKey,
  decodePrimeboundCoopHits,
  decodePrimeboundCoopState,
  encodePrimeboundCoopHits,
  encodePrimeboundCoopState,
  enemyIdFromCoopKey,
  reinforcementCount,
  reinforcementOffsets,
} from './primeboundCoop'

describe('Primebound co-op wire format', () => {
  it('round-trips the creatures of an area', () => {
    const decoded = decodePrimeboundCoopState(JSON.parse(JSON.stringify(encodePrimeboundCoopState({
      areaId: 'echo-woods',
      active: true,
      enemies: [
        { key: 'four-crawler', x: 0.25, y: 0.5, hp: 33.2, maxHp: 40, awake: true },
        { key: 'four-crawler~1', x: 0.3, y: 0.5, hp: 0.2, maxHp: 40, awake: false },
      ],
    }))))
    expect(decoded?.areaId).toBe('echo-woods')
    expect(decoded?.active).toBe(true)
    expect(decoded?.enemies?.[0]).toEqual({
      key: 'four-crawler', x: 0.25, y: 0.5, hp: 34, maxHp: 40, awake: true,
    })
    expect(decoded?.enemies?.[1]).toMatchObject({ key: 'four-crawler~1', hp: 1, awake: false })
  })

  it('tells a member who only announces their area from one who simulates it', () => {
    const heartbeat = decodePrimeboundCoopState(encodePrimeboundCoopState({
      areaId: 'twin-peaks', active: false, enemies: null,
    }))
    expect(heartbeat).toEqual({ areaId: 'twin-peaks', active: false, enemies: null })
    const cleared = decodePrimeboundCoopState(encodePrimeboundCoopState({
      areaId: 'twin-peaks', active: true, enemies: [],
    }))
    expect(cleared?.enemies).toEqual([])
  })

  it('gives every reinforcement its own key and recovers the definition id', () => {
    expect(coopEnemyKey('four-crawler')).toBe('four-crawler')
    expect(coopEnemyKey('four-crawler', 2)).not.toBe(coopEnemyKey('four-crawler', 1))
    expect(enemyIdFromCoopKey(coopEnemyKey('four-crawler', 2))).toBe('four-crawler')
    expect(enemyIdFromCoopKey('four-crawler')).toBe('four-crawler')
  })

  it('carries every hit of a sweep in one message and rejects nonsense', () => {
    const hits = [{ key: 'four-crawler', amount: 12.6 }, { key: 'four-crawler~1', amount: 7 }]
    expect(decodePrimeboundCoopHits(encodePrimeboundCoopHits('echo-woods', hits))).toEqual({
      areaId: 'echo-woods',
      hits: [{ key: 'four-crawler', amount: 13 }, { key: 'four-crawler~1', amount: 7 }],
    })
    expect(decodePrimeboundCoopHits({ v: 2, a: 'x', h: [['a', -5]] })).toBeNull()
    expect(decodePrimeboundCoopHits({ v: 2, a: 'x', h: [['a', 99_999]] })).toBeNull()
    expect(decodePrimeboundCoopHits({ v: 2, a: 'x', h: [['a', Number.NaN]] })).toBeNull()
    expect(decodePrimeboundCoopHits({ v: 1, kind: 'damage', enemyId: 'x', amount: 5 })).toBeNull()
    expect(decodePrimeboundCoopState({ v: 2, a: 'x', k: 1, e: [['a', 1, 2, 'x', 4, 1]] })).toBeNull()
  })

  it('scales reinforcements with the party and never past a cap', () => {
    expect(reinforcementCount(1)).toBe(0)
    expect(reinforcementCount(2)).toBe(1)
    expect(reinforcementCount(4)).toBe(3)
    expect(reinforcementCount(9)).toBe(3)
    const offsets = reinforcementOffsets(3)
    expect(offsets).toHaveLength(3)
    expect(new Set(offsets.map((offset) => `${offset.x.toFixed(1)}:${offset.y.toFixed(1)}`)).size).toBe(3)
  })
})
