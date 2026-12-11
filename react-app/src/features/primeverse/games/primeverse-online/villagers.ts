import type { AvatarAppearance } from './shared/protocol'
import { CAMPFIRE } from './world'

/**
 * Moradores do Nexus: cinco personagens que passeiam pelos caminhos, conversam
 * com o jogador e, quando escurece, se juntam em volta da fogueira.
 *
 * As rotas são laços de pontos sobre os caminhos de pedra (o teste garante que
 * nenhum trecho atravessa casa, árvore ou marco). Todo laço passa pelo ponto
 * FIRE_APPROACH; à noite o morador segue a rota até ele e de lá contorna a
 * fogueira até o seu lugar. De manhã faz o caminho de volta e retoma a rota.
 *
 * A simulação é local a cada navegador (não passa pelo servidor), então dois
 * jogadores podem ver o mesmo morador em pontos um pouco diferentes da rota.
 */

export type Point = readonly [number, number]
export type DialogueMood = 'day' | 'night' | 'rain'

export interface Villager {
  readonly id: string
  readonly name: string
  readonly role: string
  readonly appearance: AvatarAppearance
  readonly tones: { readonly skin: string; readonly hair: string }
  readonly speed: number
  /** Laço de pontos [x, z]; precisa conter FIRE_APPROACH. */
  readonly route: readonly Point[]
  /** Pausas em segundos por índice do ponto (onde o morador para e olha em volta). */
  readonly pauses: Readonly<Record<number, number>>
  /** Ângulo do lugar dele em volta da fogueira (radianos, a partir de +X). */
  readonly seatAngle: number
  readonly lines: Readonly<Record<DialogueMood, readonly string[]>>
}

export const FIRE_APPROACH: Point = [6.6, 9.6]
const FIRE_CENTER: Point = [CAMPFIRE.x, CAMPFIRE.z]
const SEAT_RADIUS = 1.95
const ARC_RADIUS = 2.4
export const VILLAGER_REACH = 2.7

const RING: Record<string, Point> = {
  s: [0, 5.2], se: [3.7, 3.7], e: [5.2, 0], ne: [3.7, -3.7], n: [0, -5.2], nw: [-3.7, -3.7], w: [-5.2, 0], sw: [-3.7, 3.7],
}

export const VILLAGERS: readonly Villager[] = [
  {
    id: 'fibonacci',
    name: 'Vó Fibonacci',
    role: 'padeira',
    appearance: { bodyColor: '#f0c35a', accentColor: '#ff759f', visorColor: '#ff759f', characterModel: 'cipher', energyType: 'prime-ring' },
    tones: { skin: '#eebc96', hair: '#e9e4dc' },
    speed: 1.05,
    route: [[0, 8], RING.s, RING.se, RING.e, RING.ne, RING.n, RING.nw, RING.w, RING.sw, RING.s, [0, 8], [3.4, 10.6], FIRE_APPROACH, [3.4, 10.6]],
    pauses: { 0: 4, 5: 3, 12: 5 },
    seatAngle: Math.PI * 0.95,
    lines: {
      day: [
        'Bom dia! Hoje assei pãezinhos em espiral: 1, 1, 2, 3, 5, 8… cada fornada é a soma das duas anteriores.',
        'Conte as pétalas das flores do Jardim: muitas têm 3, 5 ou 8. A natureza adora a minha sequência!',
        'Divida um número da sequência pelo anterior: 8 ÷ 5, 13 ÷ 8, 21 ÷ 13… o resultado chega cada vez mais perto de 1,618.',
      ],
      night: [
        'Chega mais perto do fogo, querido! Hoje sobraram 13 pãezinhos: primo e da minha sequência ao mesmo tempo.',
        '2, 3, 5, 13 e 89 estão na minha sequência e também são primos. Será que existem infinitos assim? Ninguém sabe ainda!',
      ],
      rain: [
        'Que chuvarada! Ainda bem que trouxe o guarda-chuva. O miolo do girassol cresce em espirais de 34 e 55… números da minha sequência!',
        'Dia de chuva é dia de forno quente. 21 pães, 34 pães, 55 pães… a fila só cresce!',
      ],
    },
  },
  {
    id: 'pi',
    name: 'Pescador Pi',
    role: 'pescador',
    appearance: { bodyColor: '#5ceee5', accentColor: '#f0c35a', visorColor: '#f0c35a', characterModel: 'nexo', energyType: 'cipher-lock' },
    tones: { skin: '#a8704f', hair: '#2f2630' },
    speed: 0.95,
    route: [[0, 27], [0, 21.2], [4.6, 16.6], [5.8, 12.6], FIRE_APPROACH, [5.8, 12.6], [4.6, 16.6], [0, 21.2]],
    pauses: { 0: 9, 4: 3 },
    seatAngle: Math.PI * 0.55,
    lines: {
      day: [
        'Psiu, não espanta os peixes! Sabe por que me chamam de Pi? A volta de qualquer roda dá 3,14… vezes a largura dela.',
        'π nunca termina e nunca se repete: 3,14159265… Já decorei 30 casas e ainda falta infinito!',
        'Todo anel, toda roda e todo lago redondo escondem o mesmo número: π.',
      ],
      night: [
        'Peixe dorme cedo, então eu venho pra fogueira. A área de um círculo é π vezes o raio vezes o raio, viu?',
        'Olha a lua redondinha lá em cima. Se ela tivesse raio 1, a volta dela mediria 2π.',
      ],
      rain: [
        'Chuva boa pra pescaria! Cada gota faz um círculo na água, e cada círculo esconde um π.',
        'Com chuva o mar fica cheio de anéis. Raio dobra, área quadruplica. Repara!',
      ],
    },
  },
  {
    id: 'crivo',
    name: 'Lia Crivo',
    role: 'jardineira',
    appearance: { bodyColor: '#72e59a', accentColor: '#8d7dff', visorColor: '#f0c35a', characterModel: 'cipher', energyType: 'factor-net' },
    tones: { skin: '#f7d7bf', hair: '#b8673a' },
    speed: 1,
    route: [[-5.6, -1.2], [-14, -2.4], [-18, -1.4], [-21, 1.2], [-24, -1.6], [-18, -1.4], [-14, -2.4], [-5.6, -1.2], RING.sw, RING.s, [0, 8], [3.4, 10.6], FIRE_APPROACH, [3.4, 10.6], [0, 8], RING.s, RING.sw],
    pauses: { 3: 6, 4: 4, 12: 3 },
    seatAngle: Math.PI * 1.35,
    lines: {
      day: [
        'Cuido do jardim como quem passa um crivo: tiro os múltiplos de 2, de 3, de 5… e as flores que sobram são primas.',
        'Dica de jardineira: para saber se um número é primo, basta testar divisores até a raiz quadrada dele.',
        'O 1 não é primo nem composto. Ele é uma sementinha especial.',
      ],
      night: [
        'As flores dormem, mas os primos não acabam nunca: existem infinitos! Euclides mostrou isso há mais de 2 000 anos.',
        'À noite os vagalumes aparecem no jardim. Eu conto de dois em dois, mas o 2 é o único primo par.',
      ],
      rain: [
        'Rega de graça! Enquanto chove eu penso: todo número maior que 1 é primo ou um produto de primos.',
        '12 = 2 × 2 × 3. Toda conta de multiplicar é um jardim de primos plantados juntos.',
      ],
    },
  },
  {
    id: 'modulo',
    name: 'Guarda Módulo',
    role: 'carteiro',
    appearance: { bodyColor: '#8d7dff', accentColor: '#f0c35a', visorColor: '#f0c35a', characterModel: 'crypton', energyType: 'cipher-lock' },
    tones: { skin: '#d29a72', hair: '#5b3a2c' },
    speed: 1.35,
    route: [
      [0, 8], RING.s, RING.se, RING.e, [12, -3.3], [5.8, -2.2], [6.4, -7.2], [12, -15], [6.4, -7.2], [2.2, -8.8], [0, -9.6], [0, -24],
      [0, -9.6], [-2.2, -8.8], [-6.4, -7.2], [-12, -15], [-6.4, -7.2], [-5.8, -2.2], [-12, -3.3], RING.w, RING.sw, RING.s, [0, 8],
      [3.4, 10.6], FIRE_APPROACH, [3.4, 10.6],
    ],
    pauses: { 4: 2, 7: 2, 11: 3, 15: 2, 18: 2, 24: 2 },
    seatAngle: Math.PI * 1.7,
    lines: {
      day: [
        'Entrego cartas em 12 casas. Depois da casa 12 eu volto para a 1: isso é aritmética modular, igual ao relógio!',
        '17 horas é 5 da tarde porque 17 dividido por 12 deixa resto 5. O resto manda no relógio.',
        'A criptografia que tranca as mensagens usa contas com resto e números primos enormes. Carta segura é carta com matemática!',
      ],
      night: [
        'Última entrega do dia: a fogueira! Aqui no Nexus, um dia inteiro passa em 12 minutos.',
        'Se agora são 22h, daqui a 5 horas serão 3h da manhã: (22 + 5) mod 24 = 3.',
      ],
      rain: [
        'Carta molhada não chega! Guardei tudo na bolsa. E com chuva ou sem chuva, (7 + 8) mod 12 continua dando 3.',
        'Na chuva eu ando mais rápido: 26 pontos de entrega, e o último é sempre o primeiro de novo.',
      ],
    },
  },
  {
    id: 'vega',
    name: 'Astrônoma Vega',
    role: 'astrônoma',
    appearance: { bodyColor: '#5ceee5', accentColor: '#8d7dff', visorColor: '#ff759f', characterModel: 'primo', energyType: 'crypto-matrix' },
    tones: { skin: '#7a4b35', hair: '#2f2630' },
    speed: 0.9,
    route: [[0, -26.6], [0, -9.6], RING.nw, RING.w, RING.sw, RING.s, [0, 8], [3.4, 10.6], FIRE_APPROACH, [3.4, 10.6], [0, 8], RING.s, RING.se, RING.e, RING.ne, [0, -9.6]],
    pauses: { 0: 10, 8: 4 },
    seatAngle: Math.PI * 0.2,
    lines: {
      day: [
        'De dia o Observatório descansa, mas as estrelas continuam lá: o sol só ofusca a luz delas.',
        'Dizem que tem uma Constelação Prima escondida perto do Observatório. Já procurou?',
        'O maior primo conhecido tem mais de 41 milhões de algarismos. Escrever ele à mão levaria anos!',
      ],
      night: [
        'Olha pra cima! Quando escurece, as estrelas aparecem. Conta comigo: 2, 3, 5, 7, 11…',
        'Perto da fogueira o céu parece mais escuro e as estrelas mais brilhantes. É a mesma matemática da luz: quanto mais longe, mais fraca.',
      ],
      rain: [
        'Nuvem demais, telescópio de folga. Mas acima das nuvens o céu está limpinho!',
        'Chuva também é astronomia: a água evapora com o calor do sol e volta a cair. Um ciclo que nunca para.',
      ],
    },
  },
] as const

/* ───────────────────────────── geometria ───────────────────────────── */

function distance(a: Point, b: Point): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1])
}

export function seatPosition(villager: Villager): Point {
  return [FIRE_CENTER[0] + Math.cos(villager.seatAngle) * SEAT_RADIUS, FIRE_CENTER[1] + Math.sin(villager.seatAngle) * SEAT_RADIUS]
}

/** Caminho do ponto de chegada até o lugar na fogueira, contornando o fogo por um arco. */
export function seatPath(villager: Villager): Point[] {
  const entryAngle = Math.atan2(FIRE_APPROACH[1] - FIRE_CENTER[1], FIRE_APPROACH[0] - FIRE_CENTER[0])
  let delta = villager.seatAngle - entryAngle
  while (delta > Math.PI) delta -= Math.PI * 2
  while (delta < -Math.PI) delta += Math.PI * 2
  const steps = Math.max(1, Math.ceil(Math.abs(delta) / 0.45))
  const path: Point[] = [FIRE_APPROACH]
  for (let step = 0; step <= steps; step += 1) {
    const angle = entryAngle + (delta * step) / steps
    path.push([FIRE_CENTER[0] + Math.cos(angle) * ARC_RADIUS, FIRE_CENTER[1] + Math.sin(angle) * ARC_RADIUS])
  }
  path.push(seatPosition(villager))
  return path
}

export function fireIndex(villager: Villager): number {
  return villager.route.findIndex((point) => point[0] === FIRE_APPROACH[0] && point[1] === FIRE_APPROACH[1])
}

/* ───────────────────────────── simulação ───────────────────────────── */

export type VillagerMode = 'route' | 'toFire' | 'atFire' | 'fromFire'

export interface VillagerSim {
  mode: VillagerMode
  /** Índice do ponto de onde o morador saiu (na rota ou no caminho da fogueira). */
  index: number
  /** Metros percorridos no trecho atual. */
  progress: number
  pause: number
  x: number
  z: number
  yaw: number
  moving: boolean
}

/**
 * Ponto da rota onde o morador começa: muda a cada minuto e é igual em todos os
 * aparelhos, para jogadores que entram juntos verem os moradores perto um do outro.
 */
export function hashVillagerStart(villager: Villager, now: number): number {
  let seed = 0
  for (const char of villager.id) seed = (seed * 31 + (char.codePointAt(0) ?? 0)) >>> 0
  return (Math.floor(now / 60_000) + seed) % villager.route.length
}

export function createVillagerSim(villager: Villager, startIndex: number, atFire: boolean): VillagerSim {
  if (atFire) {
    const seat = seatPosition(villager)
    return { mode: 'atFire', index: 0, progress: 0, pause: 0, x: seat[0], z: seat[1], yaw: faceFire(seat), moving: false }
  }
  const index = ((startIndex % villager.route.length) + villager.route.length) % villager.route.length
  const point = villager.route[index]
  return { mode: 'route', index, progress: 0, pause: 1 + (index % 3), x: point[0], z: point[1], yaw: 0, moving: false }
}

function faceFire(point: Point): number {
  return Math.atan2(FIRE_CENTER[0] - point[0], FIRE_CENTER[1] - point[1])
}

/** Caminho que o morador está seguindo agora e se ele é um laço. */
function currentPath(villager: Villager, sim: VillagerSim): { points: readonly Point[]; loop: boolean } {
  if (sim.mode === 'route') return { points: villager.route, loop: true }
  if (sim.mode === 'toFire') return { points: seatPath(villager), loop: false }
  return { points: seatPath(villager).slice().reverse(), loop: false }
}

/**
 * Avança a simulação em `dt` segundos. `wantsFire` é verdadeiro quando é noite
 * (os moradores vão para a fogueira) e `hurry` acelera o passo na chuva.
 */
export function stepVillager(villager: Villager, sim: VillagerSim, dt: number, wantsFire: boolean, hurry = 1): VillagerSim {
  sim.moving = false
  if (sim.mode === 'atFire') {
    const seat = seatPosition(villager)
    sim.x = seat[0]
    sim.z = seat[1]
    sim.yaw = faceFire(seat)
    if (!wantsFire) {
      sim.mode = 'fromFire'
      sim.index = 0
      sim.progress = 0
      sim.pause = 0.6
    }
    return sim
  }

  if (sim.pause > 0) {
    sim.pause = Math.max(0, sim.pause - dt)
    return sim
  }

  let budget = villager.speed * hurry * dt
  // Um laço curto de segurança: no máximo alguns trechos por quadro.
  for (let guard = 0; guard < 8 && budget > 0; guard += 1) {
    const { points, loop } = currentPath(villager, sim)
    const from = points[sim.index]
    const nextIndex = loop ? (sim.index + 1) % points.length : sim.index + 1
    const to = points[nextIndex]
    const length = distance(from, to)
    const remaining = length - sim.progress
    const step = Math.min(budget, remaining)
    sim.progress += step
    budget -= step
    const t = length === 0 ? 1 : sim.progress / length
    sim.x = from[0] + (to[0] - from[0]) * t
    sim.z = from[1] + (to[1] - from[1]) * t
    if (length > 0.001) sim.yaw = Math.atan2(to[0] - from[0], to[1] - from[1])
    sim.moving = step > 0

    if (sim.progress < length - 1e-6) break

    // Chegou ao próximo ponto.
    sim.progress = 0
    if (sim.mode === 'route') {
      sim.index = nextIndex
      const fire = fireIndex(villager)
      if (wantsFire && nextIndex === fire) {
        sim.mode = 'toFire'
        sim.index = 0
        break
      }
      const pause = villager.pauses[nextIndex]
      if (pause) {
        sim.pause = pause
        break
      }
    } else if (nextIndex >= points.length - 1) {
      if (sim.mode === 'toFire') {
        sim.mode = 'atFire'
        sim.yaw = faceFire([sim.x, sim.z])
      } else {
        sim.mode = 'route'
        sim.index = fireIndex(villager)
        sim.pause = 0.8
      }
      break
    } else {
      sim.index = nextIndex
    }
  }
  return sim
}

export function moodFor(night: number, rain: number): DialogueMood {
  if (rain > 0.5) return 'rain'
  return night > 0.5 ? 'night' : 'day'
}

/* ─────────────── posições vivas (lidas pelo controle do jogador) ─────────────── */

export const villagerPositions = new Map<string, Point>()
/** Morador que está conversando com o jogador local; ele para e se vira para o jogador. */
export const villagerTalk: { id: string | null } = { id: null }

export function nearestVillager(x: number, z: number, reach = VILLAGER_REACH): { villager: Villager; distance: number } | null {
  let best: { villager: Villager; distance: number } | null = null
  for (const villager of VILLAGERS) {
    const position = villagerPositions.get(villager.id)
    if (!position) continue
    const d = Math.hypot(position[0] - x, position[1] - z)
    if (d <= reach && (!best || d < best.distance)) best = { villager, distance: d }
  }
  return best
}

export function villagerById(id: string): Villager | undefined {
  return VILLAGERS.find((villager) => villager.id === id)
}
