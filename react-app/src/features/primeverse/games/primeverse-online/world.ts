import { PORTAL_ROUTES, REALMS, realmForPosition } from './shared/realms'

export type Vec3Tuple = readonly [number, number, number]

export interface CircleCollider {
  readonly x: number
  readonly z: number
  readonly radius: number
}

export interface BoxCollider {
  readonly minX: number
  readonly maxX: number
  readonly minZ: number
  readonly maxZ: number
}

export interface OnlineLandmark {
  readonly id: string
  readonly name: string
  readonly shortName: string
  readonly position: Vec3Tuple
  readonly accent: string
}

export const ONLINE_SPAWN: Vec3Tuple = REALMS[0].spawn
export const WORLD_RADIUS = 44
export const VOID_LEVEL = -8

export const ONLINE_LANDMARKS: readonly OnlineLandmark[] = [
  { id: 'spawn', name: 'Praça de Spawn', shortName: 'SPAWN', position: [0, 0, 13], accent: '#6cf6ff' },
  { id: 'core', name: 'Núcleo Primo', shortName: 'CORE', position: [0, 0, 0], accent: '#a97cff' },
  { id: 'garden', name: 'Jardim Primo', shortName: 'GARDEN', position: [-21, 0, -5], accent: '#70ffb1' },
  { id: 'temple', name: 'Templo dos Fatores', shortName: 'FACTOR', position: [21, 0, -5], accent: '#ffba6c' },
  { id: 'tower', name: 'Torre de Ulam', shortName: 'ULAM', position: [-18, 0, -24], accent: '#ff6ec7' },
  { id: 'arch', name: 'Arco Criptográfico', shortName: 'CRYPTO', position: [18, 0, -24], accent: '#69a9ff' },
  { id: 'observatory', name: 'Observatório', shortName: 'OBS.', position: [0, 0, -35], accent: '#c2d2ff' },
  { id: 'void', name: 'Plataforma do Vazio', shortName: 'VOID', position: [0, 0, 31], accent: '#ff557f' },
] as const

export const PEDESTALS = [
  { value: 12, position: [-3.45, 0, 17.5] as Vec3Tuple },
  { value: 13, position: [-1.15, 0, 19.2] as Vec3Tuple },
  { value: 15, position: [1.15, 0, 19.2] as Vec3Tuple },
  { value: 17, position: [3.45, 0, 17.5] as Vec3Tuple },
] as const

export const SECRET_POINTS = [
  { id: 'secret-997', label: '997', position: [-23.6, 1.2, -9.3] as Vec3Tuple },
  { id: 'secret-mersenne', label: '2³¹−1', position: [20.6, 1.5, -28.1] as Vec3Tuple },
  { id: 'secret-constellation', label: 'constelação prima', position: [0, 1, -39] as Vec3Tuple },
] as const

/** Caminhos de pedra que ligam a praça e o núcleo aos marcos. */
export const VILLAGE_PATHS: readonly { readonly from: Vec3Tuple; readonly to: Vec3Tuple; readonly width: number }[] = [
  { from: [0, 0, 7], to: [0, 0, 3.4], width: 2.6 },
  { from: [-5.2, 0, -2.2], to: [-15.6, 0, -4.2], width: 2.4 },
  { from: [5.2, 0, -2.2], to: [16.4, 0, -4.2], width: 2.4 },
  { from: [-6.2, 0, -7], to: [-15.8, 0, -20.4], width: 2.4 },
  { from: [6.2, 0, -7], to: [15.8, 0, -20.4], width: 2.4 },
  { from: [0, 0, -9], to: [0, 0, -31.2], width: 2.4 },
  { from: [0, 0, 20.2], to: [0, 0, 27], width: 1.9 },
]

/** Fogueira da vila: acende ao entardecer e reúne os moradores à noite. */
export const CAMPFIRE = { x: 9.6, z: 8.6, radius: 0.9, clearing: 3.4 } as const

export interface VillageHouse {
  readonly x: number
  readonly z: number
  readonly yaw: number
  readonly width: number
  readonly depth: number
  readonly height: number
  readonly variant: number
}

/** Casinhas em volta da vila: [ângulo em graus a partir de +Z, raio, largura, fundo, altura]. */
const HOUSE_LAYOUT: readonly (readonly [number, number, number, number, number])[] = [
  [25, 38.4, 4.2, 3.6, 3.1], [-25, 38.4, 4, 3.4, 3.4],
  [45, 39, 3.8, 3.4, 4.2], [-45, 39, 4.4, 3.6, 3],
  [65, 38.6, 4.2, 3.8, 3.3], [-65, 38.6, 3.6, 3.4, 4.4],
  [84, 40, 3.6, 3.2, 3], [-84, 40, 3.8, 3.4, 3.2],
  [120, 39, 4.4, 3.8, 3.6], [-120, 39, 4, 3.6, 4],
  [160, 39.6, 3.8, 3.4, 3.2], [-160, 39.6, 4.2, 3.6, 3.4],
  [55, 31.5, 3.4, 3, 2.8], [-55, 31.5, 3.6, 3.2, 3.6],
  [76, 31.8, 3.2, 3, 3.2], [-76, 31.8, 3.4, 3, 2.9],
  [100, 33, 3.4, 3.2, 3], [-100, 33, 3.6, 3, 3.3],
]

export const VILLAGE_HOUSES: readonly VillageHouse[] = HOUSE_LAYOUT.map(([degrees, radius, width, depth, height], index) => {
  const angle = degrees * Math.PI / 180
  const x = Math.sin(angle) * radius
  const z = Math.cos(angle) * radius
  return { x, z, yaw: Math.atan2(-x, -z), width, depth, height, variant: index % 4 }
})

export interface VillageTree {
  readonly x: number
  readonly z: number
  readonly scale: number
  readonly kind: number
}

function seeded(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function distanceToSegment(x: number, z: number, from: Vec3Tuple, to: Vec3Tuple): number {
  const dx = to[0] - from[0]
  const dz = to[2] - from[2]
  const lengthSq = dx * dx + dz * dz
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((x - from[0]) * dx + (z - from[2]) * dz) / lengthSq))
  return Math.hypot(x - (from[0] + dx * t), z - (from[2] + dz * t))
}

/** Árvores determinísticas: o mesmo bosque para todo mundo, longe de caminhos e marcos. */
export const VILLAGE_TREES: readonly VillageTree[] = (() => {
  const random = seeded(257)
  const trees: VillageTree[] = []
  const clear = (x: number, z: number) => (
    ONLINE_LANDMARKS.every((landmark) => Math.hypot(x - landmark.position[0], z - landmark.position[2]) > (landmark.id === 'spawn' ? 9.5 : 6.4))
    && VILLAGE_HOUSES.every((house) => Math.hypot(x - house.x, z - house.z) > 4.4)
    && VILLAGE_PATHS.every((path) => distanceToSegment(x, z, path.from, path.to) > path.width / 2 + 1.4)
    && Object.values(PORTAL_ROUTES).every((portal) => portal.fromRealm !== 'nexus' || Math.hypot(x - portal.source[0], z - portal.source[2]) > 4.2)
    && trees.every((tree) => Math.hypot(x - tree.x, z - tree.z) > 3)
    && Math.hypot(x - CAMPFIRE.x, z - CAMPFIRE.z) > CAMPFIRE.clearing + 2.2
  )
  for (let attempt = 0; attempt < 900 && trees.length < 46; attempt += 1) {
    const angle = random() * Math.PI * 2
    const radius = 12 + Math.sqrt(random()) * 30.5
    const x = Math.sin(angle) * radius
    const z = Math.cos(angle) * radius
    if (radius > 42.6 || !clear(x, z)) continue
    trees.push({ x, z, scale: 0.85 + random() * 0.55, kind: Math.floor(random() * 3) })
  }
  return trees
})()

export const CIRCLE_COLLIDERS: readonly CircleCollider[] = [
  { x: 0, z: 0, radius: 3.35 },
  { x: -21, z: -5, radius: 2.5 },
  { x: -18, z: -24, radius: 3.2 },
  { x: 0, z: -35, radius: 3.4 },
  { x: CAMPFIRE.x, z: CAMPFIRE.z, radius: CAMPFIRE.radius },
  ...VILLAGE_HOUSES.map((house) => ({ x: house.x, z: house.z, radius: Math.max(house.width, house.depth) * 0.58 })),
  ...VILLAGE_TREES.map((tree) => ({ x: tree.x, z: tree.z, radius: 0.42 * tree.scale })),
]

export const BOX_COLLIDERS: readonly BoxCollider[] = [
  { minX: 17.2, maxX: 24.8, minZ: -8.2, maxZ: -1.9 },
  { minX: 14.6, maxX: 21.5, minZ: -26.7, maxZ: -21.1 },
] as const

function collidesCircle(x: number, z: number, playerRadius: number, collider: CircleCollider): boolean {
  const dx = x - collider.x
  const dz = z - collider.z
  const radius = playerRadius + collider.radius
  return dx * dx + dz * dz < radius * radius
}

function collidesBox(x: number, z: number, playerRadius: number, collider: BoxCollider): boolean {
  const closestX = Math.max(collider.minX, Math.min(x, collider.maxX))
  const closestZ = Math.max(collider.minZ, Math.min(z, collider.maxZ))
  const dx = x - closestX
  const dz = z - closestZ
  return dx * dx + dz * dz < playerRadius * playerRadius
}

export function resolveOnlineCollision(
  previous: Vec3Tuple,
  requested: Vec3Tuple,
  playerRadius = 0.42,
): [number, number, number] {
  let x = requested[0]
  let z = requested[2]
  const y = requested[1]

  const collides = (testX: number, testZ: number) => (
    CIRCLE_COLLIDERS.some((collider) => collidesCircle(testX, testZ, playerRadius, collider))
    || BOX_COLLIDERS.some((collider) => collidesBox(testX, testZ, playerRadius, collider))
  )

  if (collides(x, previous[2])) x = previous[0]
  if (collides(x, z)) z = previous[2]
  return [x, y, z]
}

export function nearestInteraction(position: Vec3Tuple): { id: string; label: string; distance: number } | null {
  let best: { id: string; label: string; distance: number } | null = null
  const add = (id: string, label: string, point: Vec3Tuple, reach: number) => {
    const distance = Math.hypot(position[0] - point[0], position[1] - point[1], position[2] - point[2])
    if (distance <= reach && (!best || distance < best.distance)) best = { id, label, distance }
  }

  for (const pedestal of PEDESTALS) {
    add(`pedestal-${pedestal.value}`, `votar em ${pedestal.value}`, pedestal.position, 2.35)
  }
  for (const secret of SECRET_POINTS) add(secret.id, `decifrar ${secret.label}`, secret.position, 2.2)
  for (const portal of Object.values(PORTAL_ROUTES)) {
    if (portal.fromRealm === 'nexus') {
      const destination = portal.displayName ?? REALMS.find((realm) => realm.id === portal.toRealm)?.name ?? portal.label
      add(portal.id, `abrir ${destination} · jogo independente`, portal.source, 2.6)
    }
  }
  add('prime-core', 'sincronizar com o Núcleo Primo', [0, 1.6, 0], 5.2)
  return best
}

export function isInsideOnlineWorld(position: Vec3Tuple, margin = 0): boolean {
  if (!Number.isFinite(margin)) return false
  const nexus = REALMS[0]
  return Math.hypot(position[0] - nexus.center[0], position[2] - nexus.center[2])
    <= Math.max(0, nexus.radius - margin)
}

export function onlineLocationName(position: Vec3Tuple): string {
  const realm = realmForPosition(position)
  if (!realm || realm.id !== 'nexus') return 'Fora do Nexus'

  let closest = ONLINE_LANDMARKS[0]
  let closestDistance = Number.POSITIVE_INFINITY
  for (const landmark of ONLINE_LANDMARKS) {
    const distance = Math.hypot(position[0] - landmark.position[0], position[2] - landmark.position[2])
    if (distance < closestDistance) {
      closest = landmark
      closestDistance = distance
    }
  }
  return closest.name
}

export function isPrime(value: number): boolean {
  if (value < 2 || !Number.isInteger(value)) return false
  for (let divisor = 2; divisor * divisor <= value; divisor += 1) {
    if (value % divisor === 0) return false
  }
  return true
}
