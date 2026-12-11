import { describe, expect, it } from 'vitest'

import {
  DAY_LENGTH_MS,
  describeSky,
  formatClock,
  hourAt,
  readAtmosphereOverrides,
  sampleAtmosphere,
  WEATHER_SLOT_MS,
  weatherAt,
  weatherForSlot,
} from './atmosphere'

const atHour = (hour: number) => (hour / 24) * DAY_LENGTH_MS

describe('relógio do Nexus', () => {
  it('dá a volta no dia a cada DAY_LENGTH_MS', () => {
    expect(hourAt(0)).toBe(0)
    expect(hourAt(atHour(12))).toBeCloseTo(12)
    expect(hourAt(DAY_LENGTH_MS + atHour(6))).toBeCloseTo(6)
  })

  it('formata a hora do jogo', () => {
    expect(formatClock(0)).toBe('00:00')
    expect(formatClock(13.5)).toBe('13:30')
    expect(formatClock(23.99)).toBe('23:59')
  })

  it('respeita a hora forçada pela URL', () => {
    expect(hourAt(atHour(3), { hour: 21 })).toBe(21)
    expect(hourAt(0, { hour: 26 })).toBe(2)
  })
})

describe('dia e noite', () => {
  it('é noite de madrugada, com postes acesos', () => {
    const night = sampleAtmosphere(0, { hour: 1, weather: 'clear' })
    expect(night.night).toBeCloseTo(1)
    expect(night.lights).toBeCloseTo(1)
    expect(night.sunHeight).toBeLessThan(0)
  })

  it('é dia ao meio-dia, com postes apagados e sol alto', () => {
    const noon = sampleAtmosphere(0, { hour: 12, weather: 'clear' })
    expect(noon.night).toBeCloseTo(0)
    expect(noon.lights).toBeCloseTo(0)
    expect(noon.sunHeight).toBeCloseTo(1)
    expect(noon.sunIntensity).toBeGreaterThan(1.5)
  })

  it('acende as luzes antes de escurecer de vez', () => {
    const dusk = sampleAtmosphere(0, { hour: 19, weather: 'clear' })
    expect(dusk.lights).toBeGreaterThan(0.9)
    expect(dusk.night).toBeLessThan(0.6)
  })

  it('muda de cor sem saltos ao longo do dia', () => {
    let previous = sampleAtmosphere(0, { hour: 0, weather: 'clear' }).skyMid.clone()
    for (let hour = 0.01; hour <= 24; hour += 0.01) {
      const current = sampleAtmosphere(0, { hour, weather: 'clear' }).skyMid
      const jump = Math.abs(current.r - previous.r) + Math.abs(current.g - previous.g) + Math.abs(current.b - previous.b)
      expect(jump).toBeLessThan(0.03)
      previous = current.clone()
    }
  })

  it('mantém a luz principal sempre acima do horizonte', () => {
    for (let hour = 0; hour < 24; hour += 0.5) {
      expect(sampleAtmosphere(0, { hour, weather: 'clear' }).sunDirection.y).toBeGreaterThan(0.2)
    }
  })
})

describe('clima', () => {
  it('é o mesmo para todos no mesmo instante', () => {
    const now = 1_797_000_000_000
    expect(weatherAt(now)).toEqual(weatherAt(now))
    expect(weatherForSlot(42)).toBe(weatherForSlot(42))
  })

  it('tem sol, nuvens e chuva em proporções razoáveis', () => {
    const counts = { clear: 0, cloudy: 0, rain: 0 }
    for (let slot = 0; slot < 2000; slot += 1) counts[weatherForSlot(slot)] += 1
    expect(counts.clear).toBeGreaterThan(800)
    expect(counts.cloudy).toBeGreaterThan(350)
    expect(counts.rain).toBeGreaterThan(350)
  })

  it('troca de clima com transição suave', () => {
    const slot = Array.from({ length: 200 }, (_, index) => index).find((index) => weatherForSlot(index) === 'clear' && weatherForSlot(index + 1) === 'rain')
    expect(slot).toBeDefined()
    const start = (slot as number) * WEATHER_SLOT_MS
    expect(weatherAt(start + 60_000).rain).toBe(0)
    const middle = weatherAt(start + WEATHER_SLOT_MS - 15_000).rain
    expect(middle).toBeGreaterThan(0.2)
    expect(middle).toBeLessThan(0.8)
    expect(weatherAt(start + WEATHER_SLOT_MS + 1_000).rain).toBe(1)
  })

  it('escurece o céu e acende luzes quando chove de dia', () => {
    const sunny = sampleAtmosphere(0, { hour: 12, weather: 'clear' })
    const sunnyLuma = sunny.skyMid.r + sunny.skyMid.g + sunny.skyMid.b
    const sunnyLight = sunny.sunIntensity
    const rainy = sampleAtmosphere(0, { hour: 12, weather: 'rain' })
    expect(rainy.skyMid.r + rainy.skyMid.g + rainy.skyMid.b).toBeLessThan(sunnyLuma)
    expect(rainy.sunIntensity).toBeLessThan(sunnyLight)
    expect(rainy.lights).toBeGreaterThan(0.5)
    expect(rainy.fogNear).toBeLessThan(sunny.fogNear)
  })

  it('descreve o céu para o HUD', () => {
    expect(describeSky(12, 'clear').label).toBe('Ensolarado')
    expect(describeSky(22, 'clear').label).toBe('Noite estrelada')
    expect(describeSky(12, 'rain').icon).toBe('☂')
  })
})

describe('parâmetros de URL', () => {
  it('lê hora e clima válidos', () => {
    expect(readAtmosphereOverrides('?hora=21.5&clima=chuva')).toEqual({ hour: 21.5, weather: 'rain' })
    expect(readAtmosphereOverrides('?hora=6,25&clima=SOL')).toEqual({ hour: 6.25, weather: 'clear' })
  })

  it('ignora valores inválidos', () => {
    expect(readAtmosphereOverrides('?hora=abc&clima=neve')).toEqual({})
    expect(readAtmosphereOverrides('')).toEqual({})
  })
})
