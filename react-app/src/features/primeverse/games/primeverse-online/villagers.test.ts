import { describe, expect, it } from 'vitest'

import {
  createVillagerSim,
  FIRE_APPROACH,
  fireIndex,
  moodFor,
  nearestVillager,
  type Point,
  seatPath,
  seatPosition,
  stepVillager,
  villagerPositions,
  VILLAGERS,
} from './villagers'
import { BOX_COLLIDERS, CAMPFIRE, CIRCLE_COLLIDERS, WORLD_RADIUS } from './world'

const BODY_RADIUS = 0.35

function blocked(x: number, z: number): string | null {
  for (const circle of CIRCLE_COLLIDERS) {
    if (Math.hypot(x - circle.x, z - circle.z) < circle.radius + BODY_RADIUS) return `círculo em (${circle.x.toFixed(1)}, ${circle.z.toFixed(1)})`
  }
  for (const box of BOX_COLLIDERS) {
    const cx = Math.max(box.minX, Math.min(x, box.maxX))
    const cz = Math.max(box.minZ, Math.min(z, box.maxZ))
    if (Math.hypot(x - cx, z - cz) < BODY_RADIUS) return 'caixa'
  }
  if (Math.hypot(x, z) > WORLD_RADIUS - 2) return 'fora da ilha'
  return null
}

function segmentProblems(points: readonly Point[], loop: boolean): string[] {
  const problems: string[] = []
  const count = loop ? points.length : points.length - 1
  for (let index = 0; index < count; index += 1) {
    const from = points[index]
    const to = points[(index + 1) % points.length]
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    const samples = Math.max(1, Math.ceil(length / 0.2))
    for (let sample = 0; sample <= samples; sample += 1) {
      const t = sample / samples
      const x = from[0] + (to[0] - from[0]) * t
      const z = from[1] + (to[1] - from[1]) * t
      const hit = blocked(x, z)
      if (hit) {
        problems.push(`trecho ${index}: (${x.toFixed(1)}, ${z.toFixed(1)}) bate em ${hit}`)
        break
      }
    }
  }
  return problems
}

describe('moradores do Nexus', () => {
  it('têm ids únicos e falas para dia, noite e chuva', () => {
    expect(new Set(VILLAGERS.map((villager) => villager.id)).size).toBe(VILLAGERS.length)
    for (const villager of VILLAGERS) {
      expect(villager.lines.day.length).toBeGreaterThanOrEqual(2)
      expect(villager.lines.night.length).toBeGreaterThanOrEqual(2)
      expect(villager.lines.rain.length).toBeGreaterThanOrEqual(2)
    }
  })

  it('passam pelo ponto de chegada da fogueira', () => {
    for (const villager of VILLAGERS) expect(fireIndex(villager), villager.id).toBeGreaterThanOrEqual(0)
  })

  it('andam sem atravessar casas, árvores e marcos', () => {
    for (const villager of VILLAGERS) {
      expect(segmentProblems(villager.route, true), villager.id).toEqual([])
      expect(segmentProblems(seatPath(villager), false), `${villager.id} até a fogueira`).toEqual([])
    }
  })

  it('ficam em lugares separados em volta da fogueira, fora do fogo', () => {
    const seats = VILLAGERS.map(seatPosition)
    for (const [index, seat] of seats.entries()) {
      expect(Math.hypot(seat[0] - CAMPFIRE.x, seat[1] - CAMPFIRE.z)).toBeGreaterThan(CAMPFIRE.radius + BODY_RADIUS)
      for (const other of seats.slice(index + 1)) expect(Math.hypot(seat[0] - other[0], seat[1] - other[1])).toBeGreaterThan(1.1)
    }
  })

  it('vão para a fogueira à noite e voltam para a rota de manhã', () => {
    for (const villager of VILLAGERS) {
      const sim = createVillagerSim(villager, 0, false)
      let seconds = 0
      while (sim.mode !== 'atFire' && seconds < 900) {
        stepVillager(villager, sim, 0.1, true)
        seconds += 0.1
      }
      expect(sim.mode, `${villager.id} chegou à fogueira`).toBe('atFire')
      expect(Math.hypot(sim.x - seatPosition(villager)[0], sim.z - seatPosition(villager)[1])).toBeLessThan(0.01)

      seconds = 0
      while (sim.mode !== 'route' && seconds < 60) {
        stepVillager(villager, sim, 0.1, false)
        seconds += 0.1
      }
      expect(sim.mode, `${villager.id} voltou à rota`).toBe('route')
      expect(Math.hypot(sim.x - FIRE_APPROACH[0], sim.z - FIRE_APPROACH[1])).toBeLessThan(0.01)
    }
  })

  it('de dia seguem a rota sem parar na fogueira', () => {
    const villager = VILLAGERS[0]
    const sim = createVillagerSim(villager, 0, false)
    for (let step = 0; step < 3000; step += 1) {
      stepVillager(villager, sim, 0.1, false)
      expect(sim.mode).toBe('route')
    }
  })

  it('escolhe o tom da conversa pelo clima', () => {
    expect(moodFor(0, 0)).toBe('day')
    expect(moodFor(1, 0)).toBe('night')
    expect(moodFor(1, 1)).toBe('rain')
  })

  it('encontra o morador mais perto do jogador', () => {
    villagerPositions.clear()
    villagerPositions.set('pi', [0, 27])
    villagerPositions.set('vega', [0, -26.6])
    expect(nearestVillager(0.5, 26)?.villager.id).toBe('pi')
    expect(nearestVillager(10, 10)).toBeNull()
    villagerPositions.clear()
  })
})
