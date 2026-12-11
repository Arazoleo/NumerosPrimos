import * as THREE from 'three'

/**
 * Relógio e clima do Nexus.
 *
 * Tudo sai do horário do aparelho (Date.now()), sem servidor: como os relógios
 * dos jogadores andam juntos, todo mundo na sala vê a mesma hora e o mesmo
 * clima. Um dia inteiro dura DAY_LENGTH_MS e o clima é sorteado a cada
 * WEATHER_SLOT_MS por um hash do número do intervalo, com transição suave.
 *
 * Para testar sem esperar, a URL aceita `?hora=21.5` e `?clima=chuva`
 * (`sol`, `nublado` ou `chuva`).
 */

export const DAY_LENGTH_MS = 12 * 60_000
export const WEATHER_SLOT_MS = 4 * 60_000
const WEATHER_BLEND_MS = 30_000

export type WeatherKind = 'clear' | 'cloudy' | 'rain'

export interface AtmosphereOverrides {
  readonly hour?: number
  readonly weather?: WeatherKind
}

export interface Atmosphere {
  /** Hora do jogo, de 0 a 24. */
  hour: number
  /** 0 de dia, 1 em plena noite. */
  night: number
  /** 0 a 1: postes, janelas e fogueira acesos. */
  lights: number
  /** 0 a 1: quanto do céu está coberto. */
  cloud: number
  /** 0 a 1: intensidade da chuva. */
  rain: number
  weather: WeatherKind
  readonly skyHigh: THREE.Color
  readonly skyMid: THREE.Color
  readonly skyLow: THREE.Color
  readonly fog: THREE.Color
  readonly hemiSky: THREE.Color
  readonly hemiGround: THREE.Color
  hemiIntensity: number
  readonly sunColor: THREE.Color
  sunIntensity: number
  /** Direção (normalizada) de onde vem a luz principal: sol de dia, lua à noite. */
  readonly sunDirection: THREE.Vector3
  /** Altura do sol no céu, de -1 (meia-noite) a 1 (meio-dia). */
  sunHeight: number
  ambient: number
  fogNear: number
  fogFar: number
  readonly cloudColor: THREE.Color
}

interface Keyframe {
  readonly hour: number
  readonly skyHigh: string
  readonly skyMid: string
  readonly skyLow: string
  readonly fog: string
  readonly hemiSky: string
  readonly hemiGround: string
  readonly hemiIntensity: number
  readonly sunColor: string
  readonly sunIntensity: number
  readonly ambient: number
  readonly cloud: string
}

const NIGHT: Omit<Keyframe, 'hour'> = {
  skyHigh: '#18204a', skyMid: '#26316a', skyLow: '#3c4b82', fog: '#2b3767',
  hemiSky: '#8fa3e6', hemiGround: '#28324f', hemiIntensity: 0.62,
  sunColor: '#a9bdf5', sunIntensity: 0.6, ambient: 0.24, cloud: '#5a6390',
}
const DAY: Omit<Keyframe, 'hour'> = {
  skyHigh: '#52b6b2', skyMid: '#7ccfc6', skyLow: '#a6e0d6', fog: '#a3ddd3',
  hemiSky: '#fff4dc', hemiGround: '#7fb7a6', hemiIntensity: 1.15,
  sunColor: '#fff1d6', sunIntensity: 1.9, ambient: 0.28, cloud: '#ffffff',
}

const KEYFRAMES: readonly Keyframe[] = [
  { hour: 0, ...NIGHT },
  { hour: 4.6, ...NIGHT },
  {
    hour: 5.6, skyHigh: '#34407e', skyMid: '#6a679e', skyLow: '#d695a3', fog: '#8a80ab',
    hemiSky: '#d6b8d6', hemiGround: '#3e4866', hemiIntensity: 0.72, sunColor: '#f4a7a0', sunIntensity: 0.7, ambient: 0.24, cloud: '#e3b4c4',
  },
  {
    hour: 6.6, skyHigh: '#6fb4d6', skyMid: '#f0b9a0', skyLow: '#ffd49c', fog: '#f0c7aa',
    hemiSky: '#ffe2c4', hemiGround: '#88a597', hemiIntensity: 0.92, sunColor: '#ffb877', sunIntensity: 1.35, ambient: 0.26, cloud: '#ffe5d2',
  },
  { hour: 8.4, ...DAY },
  { hour: 16.4, ...DAY },
  {
    hour: 17.8, skyHigh: '#5aa3c6', skyMid: '#f4c3a0', skyLow: '#ffd9a2', fog: '#f1d2b0',
    hemiSky: '#ffe8cf', hemiGround: '#86a493', hemiIntensity: 1.05, sunColor: '#ffbf80', sunIntensity: 1.45, ambient: 0.28, cloud: '#ffe6cc',
  },
  {
    hour: 19.2, skyHigh: '#3a3f7c', skyMid: '#8d6094', skyLow: '#e38b7b', fog: '#88698f',
    hemiSky: '#c9a8d8', hemiGround: '#3f4762', hemiIntensity: 0.74, sunColor: '#ff8b6b', sunIntensity: 0.75, ambient: 0.25, cloud: '#e0a6b4',
  },
  { hour: 20.6, ...NIGHT },
  { hour: 24, ...NIGHT },
]

const STORM_GREY = new THREE.Color('#77838f')
const STORM_NIGHT = new THREE.Color('#2a3040')
const RAIN_CLOUD = new THREE.Color('#9aa3ad')
const scratchA = new THREE.Color()
const scratchB = new THREE.Color()

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

export function hourAt(now: number, overrides: AtmosphereOverrides = {}): number {
  if (overrides.hour !== undefined) return ((overrides.hour % 24) + 24) % 24
  const phase = (((now % DAY_LENGTH_MS) + DAY_LENGTH_MS) % DAY_LENGTH_MS) / DAY_LENGTH_MS
  return phase * 24
}

/** Hash inteiro estável do número do intervalo de clima. */
function slotHash(slot: number): number {
  let h = Math.imul(slot ^ 0x5bd1e995, 0x27d4eb2d)
  h ^= h >>> 15
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  return (h >>> 0) / 4294967296
}

export function weatherForSlot(slot: number): WeatherKind {
  const roll = slotHash(slot)
  return roll < 0.5 ? 'clear' : roll < 0.75 ? 'cloudy' : 'rain'
}

const WEATHER_AMOUNTS: Record<WeatherKind, { cloud: number; rain: number }> = {
  clear: { cloud: 0.12, rain: 0 },
  cloudy: { cloud: 0.62, rain: 0 },
  rain: { cloud: 1, rain: 1 },
}

/** Clima do momento, misturando com o próximo nos últimos 30 s do intervalo. */
export function weatherAt(now: number, overrides: AtmosphereOverrides = {}): { kind: WeatherKind; cloud: number; rain: number } {
  if (overrides.weather) return { kind: overrides.weather, ...WEATHER_AMOUNTS[overrides.weather] }
  const slot = Math.floor(now / WEATHER_SLOT_MS)
  const current = weatherForSlot(slot)
  const next = weatherForSlot(slot + 1)
  const intoSlot = now - slot * WEATHER_SLOT_MS
  const blend = smoothstep(WEATHER_SLOT_MS - WEATHER_BLEND_MS, WEATHER_SLOT_MS, intoSlot)
  const a = WEATHER_AMOUNTS[current]
  const b = WEATHER_AMOUNTS[next]
  return {
    kind: blend > 0.5 ? next : current,
    cloud: a.cloud + (b.cloud - a.cloud) * blend,
    rain: a.rain + (b.rain - a.rain) * blend,
  }
}

export function createAtmosphere(): Atmosphere {
  return {
    hour: 12, night: 0, lights: 0, cloud: 0, rain: 0, weather: 'clear',
    skyHigh: new THREE.Color(), skyMid: new THREE.Color(), skyLow: new THREE.Color(), fog: new THREE.Color(),
    hemiSky: new THREE.Color(), hemiGround: new THREE.Color(), hemiIntensity: 1,
    sunColor: new THREE.Color(), sunIntensity: 1, sunDirection: new THREE.Vector3(0, 1, 0), sunHeight: 1,
    ambient: 0.28, fogNear: 46, fogFar: 128, cloudColor: new THREE.Color(),
  }
}

function lerpColor(target: THREE.Color, from: string, to: string, t: number): void {
  target.set(scratchA.set(from).lerp(scratchB.set(to), t))
}

/** Preenche `out` com a atmosfera do instante `now` (sem alocar, para rodar a cada quadro). */
export function sampleAtmosphere(now: number, overrides: AtmosphereOverrides = {}, out: Atmosphere = createAtmosphere()): Atmosphere {
  const hour = hourAt(now, overrides)
  let index = 0
  while (index < KEYFRAMES.length - 2 && KEYFRAMES[index + 1].hour <= hour) index += 1
  const a = KEYFRAMES[index]
  const b = KEYFRAMES[index + 1]
  const t = smoothstep(0, 1, (hour - a.hour) / (b.hour - a.hour))

  lerpColor(out.skyHigh, a.skyHigh, b.skyHigh, t)
  lerpColor(out.skyMid, a.skyMid, b.skyMid, t)
  lerpColor(out.skyLow, a.skyLow, b.skyLow, t)
  lerpColor(out.fog, a.fog, b.fog, t)
  lerpColor(out.hemiSky, a.hemiSky, b.hemiSky, t)
  lerpColor(out.hemiGround, a.hemiGround, b.hemiGround, t)
  lerpColor(out.sunColor, a.sunColor, b.sunColor, t)
  lerpColor(out.cloudColor, a.cloud, b.cloud, t)
  out.hemiIntensity = a.hemiIntensity + (b.hemiIntensity - a.hemiIntensity) * t
  out.sunIntensity = a.sunIntensity + (b.sunIntensity - a.sunIntensity) * t
  out.ambient = a.ambient + (b.ambient - a.ambient) * t

  out.hour = hour
  out.night = 1 - smoothstep(4.4, 6.4, hour) + smoothstep(18.6, 20.6, hour)
  out.lights = 1 - smoothstep(5.6, 7, hour) + smoothstep(17.6, 18.8, hour)

  // O sol nasce às 6h a leste (+X), passa alto ao meio-dia e se põe às 18h a oeste.
  // De noite a luz principal vem da lua, do lado oposto e mais baixa.
  const sunAngle = ((hour - 6) / 12) * Math.PI
  out.sunHeight = Math.sin(sunAngle)
  const up = out.sunHeight > 0
  const elevation = up ? Math.max(0.18, out.sunHeight) : Math.max(0.3, -out.sunHeight * 0.75)
  const sideways = up ? Math.cos(sunAngle) : -Math.cos(sunAngle)
  out.sunDirection.set(sideways, elevation * 1.4, 0.38).normalize()

  const weather = weatherAt(now, overrides)
  out.weather = weather.kind
  out.cloud = weather.cloud
  out.rain = weather.rain

  // Céu fechado: cores puxam para o cinza (azulado à noite), a luz do sol enfraquece e a névoa chega mais perto.
  const grey = scratchA.copy(STORM_GREY).lerp(STORM_NIGHT, out.night)
  const overcast = Math.max(0, out.cloud - 0.12) / 0.88
  const wash = overcast * 0.38 + out.rain * 0.3
  out.skyHigh.lerp(grey, wash)
  out.skyMid.lerp(grey, wash)
  out.skyLow.lerp(grey, wash * 0.9)
  out.fog.lerp(grey, wash)
  out.cloudColor.lerp(scratchB.copy(RAIN_CLOUD).lerp(STORM_NIGHT, out.night * 0.7), overcast * 0.7)
  out.sunIntensity *= 1 - overcast * 0.45 - out.rain * 0.2
  out.hemiIntensity *= 1 - overcast * 0.12
  out.ambient += overcast * 0.06
  out.lights = Math.min(1, out.lights + out.rain * 0.55)
  out.fogNear = 46 * (1 - out.rain * 0.45) * (1 - out.night * 0.2)
  out.fogFar = 128 * (1 - out.rain * 0.3) * (1 - out.night * 0.15)
  return out
}

export function formatClock(hour: number): string {
  const totalMinutes = Math.floor(hour * 60) % (24 * 60)
  const hh = Math.floor(totalMinutes / 60)
  const mm = totalMinutes % 60
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

export function describeSky(hour: number, weather: WeatherKind): { icon: string; label: string } {
  const night = hour < 5.5 || hour >= 19.5
  if (weather === 'rain') return { icon: '☂', label: night ? 'Chuva noturna' : 'Chovendo' }
  if (weather === 'cloudy') return { icon: '☁', label: night ? 'Noite nublada' : 'Nublado' }
  if (night) return { icon: '☾', label: 'Noite estrelada' }
  if (hour < 7.5) return { icon: '☀', label: 'Amanhecer' }
  if (hour >= 17.5) return { icon: '☀', label: 'Entardecer' }
  return { icon: '☀', label: 'Ensolarado' }
}

const WEATHER_NAMES: Record<string, WeatherKind> = { sol: 'clear', limpo: 'clear', nublado: 'cloudy', chuva: 'rain' }

/** Lê `?hora=` e `?clima=` da URL; valores inválidos são ignorados. */
export function readAtmosphereOverrides(search: string): AtmosphereOverrides {
  const params = new URLSearchParams(search)
  const rawHour = params.get('hora')
  const hour = rawHour === null || rawHour.trim() === '' ? undefined : Number(rawHour.replace(',', '.'))
  const weather = WEATHER_NAMES[(params.get('clima') ?? '').toLowerCase()]
  return {
    ...(hour !== undefined && Number.isFinite(hour) ? { hour } : {}),
    ...(weather ? { weather } : {}),
  }
}

let cachedOverrides: AtmosphereOverrides | null = null
export function urlAtmosphereOverrides(): AtmosphereOverrides {
  if (cachedOverrides) return cachedOverrides
  cachedOverrides = typeof window === 'undefined' ? {} : readAtmosphereOverrides(window.location.search)
  return cachedOverrides
}
