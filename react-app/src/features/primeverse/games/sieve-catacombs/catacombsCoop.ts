import type { EnemyMode, EnemyState } from './gameLogic'

/**
 * Co-op wire format for the Cripta do Crivo.
 *
 * Every member broadcasts the same packet: their floor, what they know about the
 * run and how they are lit. Drawers, seals, cells and solved elevators only ever
 * grow, so merging is a union: no order, no host, and a lost packet costs nothing.
 * Creatures come only from whoever simulates that floor (see `coopAuthority`).
 * Position, health and jumpscares stay with each player.
 */

export interface CoopEnemyState {
  readonly id: string
  readonly x: number
  readonly z: number
  readonly mode: EnemyMode
}

/** What a creature needs to know about a friend it may be hunting. */
export interface CoopBeam {
  readonly on: boolean
  /** Horizontal aim, already shortened by how far up or down they look. */
  readonly x: number
  readonly z: number
  readonly sprinting: boolean
}

export interface CoopNoise {
  readonly x: number
  readonly z: number
  readonly intensity: number
  readonly ageMs: number
}

export interface CatacombsCoopState {
  /** Which map they are playing: cabinets and seals are placed from it. */
  readonly seed: number
  readonly runAgeMs: number
  readonly levelIndex: number
  readonly won: boolean
  readonly beam: CoopBeam
  readonly noise: CoopNoise | null
  /** Present only when the sender simulates the floor. */
  readonly enemies: readonly CoopEnemyState[] | null
  readonly openedDrawers: readonly string[]
  readonly collectedPrimes: readonly number[]
  readonly collectedSupplies: readonly string[]
  readonly solvedPuzzles: readonly string[]
}

const round = (value: number, scale = 100): number => Math.round(value * scale) / scale

export function encodeCoopState(state: CatacombsCoopState): unknown {
  return {
    v: 2,
    g: state.seed,
    t: Math.round(state.runAgeMs),
    l: state.levelIndex,
    w: state.won ? 1 : 0,
    b: [state.beam.on ? 1 : 0, round(state.beam.x), round(state.beam.z), state.beam.sprinting ? 1 : 0],
    ...(state.noise ? {
      n: [round(state.noise.x), round(state.noise.z), round(state.noise.intensity), Math.round(state.noise.ageMs)],
    } : {}),
    ...(state.enemies ? {
      e: state.enemies.map((enemy) => [enemy.id, round(enemy.x), round(enemy.z), enemy.mode]),
    } : {}),
    d: state.openedDrawers,
    p: state.collectedPrimes,
    s: state.collectedSupplies,
    z: state.solvedPuzzles,
  }
}

const ENEMY_MODES: readonly EnemyMode[] = ['patrol', 'search', 'chase', 'attack', 'stunned']

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isNumberArray(value: unknown, length?: number): value is readonly number[] {
  return Array.isArray(value) && value.every(isFiniteNumber) && (length === undefined || value.length === length)
}

function isStringArray(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string')
}

export function decodeCoopState(data: unknown): CatacombsCoopState | null {
  if (typeof data !== 'object' || data === null) return null
  const record = data as Record<string, unknown>
  if (record.v !== 2 || !isFiniteNumber(record.g) || !isFiniteNumber(record.t)) return null
  if (!isFiniteNumber(record.l) || !Number.isInteger(record.l) || record.l < 0) return null
  if (!isNumberArray(record.b, 4) || !isNumberArray(record.p)) return null
  if (!isStringArray(record.d) || !isStringArray(record.s) || !isStringArray(record.z)) return null
  if (record.n !== undefined && !isNumberArray(record.n, 4)) return null
  let enemies: CoopEnemyState[] | null = null
  if (record.e !== undefined) {
    if (!Array.isArray(record.e)) return null
    enemies = []
    for (const entry of record.e) {
      if (!Array.isArray(entry) || entry.length !== 4) return null
      const [id, x, z, mode] = entry as unknown[]
      if (typeof id !== 'string' || !isFiniteNumber(x) || !isFiniteNumber(z)) return null
      if (!ENEMY_MODES.includes(mode as EnemyMode)) return null
      enemies.push({ id, x, z, mode: mode as EnemyMode })
    }
  }
  const noise = record.n as readonly number[] | undefined
  return {
    seed: record.g,
    runAgeMs: record.t,
    levelIndex: record.l,
    won: record.w === 1,
    beam: { on: record.b[0] === 1, x: record.b[1], z: record.b[2], sprinting: record.b[3] === 1 },
    noise: noise ? { x: noise[0], z: noise[1], intensity: noise[2], ageMs: noise[3] } : null,
    enemies,
    openedDrawers: record.d,
    collectedPrimes: record.p,
    collectedSupplies: record.s,
    solvedPuzzles: record.z,
  }
}

/** Same array back when nothing is new, so callers can tell whether the world changed. */
export function mergeFacts<T>(known: readonly T[], incoming: readonly T[]): readonly T[] {
  const fresh = incoming.filter((entry, index) => !known.includes(entry) && incoming.indexOf(entry) === index)
  return fresh.length === 0 ? known : [...known, ...fresh]
}

/**
 * Two members may roll different maps, entering by the portal or after a restart.
 * The run that has been going on for longer wins; near ties fall to the lowest id.
 */
export function shouldAdoptSeed(
  mine: { readonly id: string; readonly seed: number; readonly runAgeMs: number | null },
  theirs: { readonly id: string; readonly seed: number; readonly runAgeMs: number },
): boolean {
  if (mine.seed === theirs.seed) return false
  if (mine.runAgeMs === null) return true
  const lead = theirs.runAgeMs - mine.runAgeMs
  return Math.abs(lead) < 500 ? theirs.id < mine.id : lead > 0
}

/** Replicated creatures become local EnemyState with inert hunt bookkeeping. */
export function coopEnemiesToLocal(
  coop: readonly CoopEnemyState[],
  previous: readonly EnemyState[],
): readonly EnemyState[] {
  return coop.map((enemy) => {
    const before = previous.find((candidate) => candidate.id === enemy.id)
    return {
      id: enemy.id,
      x: enemy.x,
      z: enemy.z,
      mode: enemy.mode,
      waypoint: before?.waypoint ?? 0,
      lastKnown: { x: enemy.x, z: enemy.z },
      lostPlayerAt: 0,
      nextAttackAt: before?.nextAttackAt ?? 0,
      stunnedUntil: 0,
      lightStunMs: 0,
      lightImmuneUntil: 0,
      huntingSince: 0,
      huntCooldownUntil: 0,
    }
  })
}
