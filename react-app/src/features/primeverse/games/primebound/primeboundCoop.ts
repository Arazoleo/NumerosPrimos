/**
 * Primebound co-op wire format.
 *
 * Every member broadcasts the area they are in. The one simulating that area (see
 * `coopAuthority`) also sends its creatures; the others mirror them and report the
 * damage their own hits caused. Positions travel as fractions of the area because
 * two clients may have stretched the same map differently.
 */
export interface CoopEnemySnapshot {
  /** Unique per creature. Party reinforcements share a definition id, not a key. */
  readonly key: string
  readonly x: number
  readonly y: number
  readonly hp: number
  readonly maxHp: number
  readonly awake: boolean
}

export interface PrimeboundCoopState {
  readonly areaId: string
  /** Playing, not paused, in a cutscene or in a dialogue. */
  readonly active: boolean
  /** Present only when the sender simulates the area. */
  readonly enemies: readonly CoopEnemySnapshot[] | null
}

export interface PrimeboundCoopHit {
  readonly key: string
  readonly amount: number
}

const FRACTION_SCALE = 10_000
const MAX_HITS_PER_ACTION = 16
const MAX_HIT_DAMAGE = 9_999

export function coopEnemyKey(enemyId: string, copy: string | number = 0): string {
  return copy === 0 ? enemyId : `${enemyId}~${copy}`
}

export function enemyIdFromCoopKey(key: string): string {
  const separator = key.indexOf('~')
  return separator < 0 ? key : key.slice(0, separator)
}

export function encodePrimeboundCoopState(state: PrimeboundCoopState): unknown {
  return {
    v: 2,
    a: state.areaId,
    k: state.active ? 1 : 0,
    ...(state.enemies ? {
      e: state.enemies.map((enemy) => [
        enemy.key,
        Math.round(enemy.x * FRACTION_SCALE),
        Math.round(enemy.y * FRACTION_SCALE),
        // A creature barely alive must not round down to a dead one.
        Math.ceil(enemy.hp),
        Math.ceil(enemy.maxHp),
        enemy.awake ? 1 : 0,
      ]),
    } : {}),
  }
}

export function decodePrimeboundCoopState(data: unknown): PrimeboundCoopState | null {
  if (typeof data !== 'object' || data === null) return null
  const record = data as Record<string, unknown>
  if (record.v !== 2 || typeof record.a !== 'string') return null
  if (record.e === undefined) return { areaId: record.a, active: record.k === 1, enemies: null }
  if (!Array.isArray(record.e)) return null
  const enemies: CoopEnemySnapshot[] = []
  for (const entry of record.e) {
    if (!Array.isArray(entry) || entry.length !== 6 || typeof entry[0] !== 'string') return null
    if (!entry.slice(1).every((value) => typeof value === 'number' && Number.isFinite(value))) return null
    const [key, x, y, hp, maxHp, awake] = entry as [string, number, number, number, number, number]
    enemies.push({
      key,
      x: Math.min(1, Math.max(0, x / FRACTION_SCALE)),
      y: Math.min(1, Math.max(0, y / FRACTION_SCALE)),
      hp: Math.max(0, hp),
      maxHp: Math.max(1, maxHp),
      awake: awake === 1,
    })
  }
  return { areaId: record.a, active: record.k === 1, enemies }
}

/** Several hits share one message, so a sweep through a pack loses none of them. */
export function encodePrimeboundCoopHits(areaId: string, hits: readonly PrimeboundCoopHit[]): unknown {
  return {
    v: 2,
    a: areaId,
    h: hits.slice(0, MAX_HITS_PER_ACTION)
      .map((hit) => [hit.key, Math.min(MAX_HIT_DAMAGE, Math.max(1, Math.round(hit.amount)))]),
  }
}

export function decodePrimeboundCoopHits(
  data: unknown,
): { readonly areaId: string; readonly hits: readonly PrimeboundCoopHit[] } | null {
  if (typeof data !== 'object' || data === null) return null
  const record = data as Record<string, unknown>
  if (record.v !== 2 || typeof record.a !== 'string' || !Array.isArray(record.h)) return null
  if (record.h.length > MAX_HITS_PER_ACTION) return null
  const hits: PrimeboundCoopHit[] = []
  for (const entry of record.h) {
    if (!Array.isArray(entry) || entry.length !== 2) return null
    const [key, amount] = entry as unknown[]
    if (typeof key !== 'string' || typeof amount !== 'number') return null
    if (!(amount > 0) || amount > MAX_HIT_DAMAGE) return null
    hits.push({ key, amount })
  }
  return { areaId: record.a, hits }
}

/**
 * Online reinforcement: with a party in the run, every minion is cloned once per
 * extra member (bosses never multiply), offset in a ring so the pack reads as a pack.
 */
export function reinforcementCount(partySize: number): number {
  if (!Number.isFinite(partySize) || partySize <= 1) return 0
  return Math.min(3, Math.floor(partySize) - 1)
}

export function reinforcementOffsets(copies: number, radius = 46): readonly { x: number; y: number }[] {
  return Array.from({ length: copies }, (_, index) => {
    const angle = (index + 1) / (copies + 1) * Math.PI * 2
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius }
  })
}
