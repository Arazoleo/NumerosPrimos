import { describe, expect, it } from 'vitest'

import { COOP_STALE_MS, coopAuthority, type CoopMember, type CoopSelf } from './coopAuthority'

const NOW = 10_000
const self = (overrides: Partial<CoopSelf> = {}): CoopSelf => ({
  id: 'm', zone: 0, active: true, simulating: false, ...overrides,
})
const member = (id: string, overrides: Partial<CoopMember> = {}): CoopMember => ({
  id, zone: 0, active: true, simulating: false, receivedAtMs: NOW, ...overrides,
})

describe('co-op authority', () => {
  it('falls to the lowest id when nobody simulates yet', () => {
    expect(coopAuthority(self(), [member('a'), member('z')], NOW)).toBe('a')
    expect(coopAuthority(self(), [member('z')], NOW)).toBe('m')
  })

  it('keeps whoever is already simulating, so a newcomer never resets a fight', () => {
    expect(coopAuthority(self({ simulating: true }), [member('a')], NOW)).toBe('m')
    expect(coopAuthority(self({ id: 'a' }), [member('m', { simulating: true })], NOW)).toBe('m')
  })

  it('resolves two simulating members the same way on both sides', () => {
    expect(coopAuthority(self({ simulating: true }), [member('a', { simulating: true })], NOW)).toBe('a')
    expect(coopAuthority(self({ id: 'a', simulating: true }), [member('m', { simulating: true })], NOW)).toBe('a')
  })

  it('ignores members who are paused, elsewhere or silent', () => {
    expect(coopAuthority(self(), [member('a', { active: false, simulating: true })], NOW)).toBe('m')
    expect(coopAuthority(self(), [member('a', { zone: 1, simulating: true })], NOW)).toBe('m')
    expect(coopAuthority(self(), [
      member('a', { simulating: true, receivedAtMs: NOW - COOP_STALE_MS - 1 }),
    ], NOW)).toBe('m')
  })

  it('hands over while I am away, and to nobody when everyone is', () => {
    expect(coopAuthority(self({ active: false, simulating: true }), [member('z')], NOW)).toBe('z')
    expect(coopAuthority(self({ active: false }), [member('z', { active: false })], NOW)).toBeNull()
  })
})
