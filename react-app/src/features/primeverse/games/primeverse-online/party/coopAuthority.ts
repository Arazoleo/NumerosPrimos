/**
 * Who simulates the creatures of a floor or region.
 *
 * Every member of a run broadcasts where they are and whether they are really
 * playing. One of the members standing in the same zone simulates it; the others
 * mirror. Electing a single host for the whole run froze every creature whenever
 * that player was in an intro, a cutscene, paused, defeated or on another floor.
 */

/** A member silent for this long no longer counts: paused tab, defeat, lost signal. */
export const COOP_STALE_MS = 900
/** How often each member broadcasts. The server drops anything under 70 ms apart. */
export const COOP_STATE_INTERVAL_MS = 100

export interface CoopMember {
  readonly id: string
  readonly zone: string | number
  /** Playing right now, hence able to simulate. */
  readonly active: boolean
  /** Their last packet carried creatures: they are already simulating this zone. */
  readonly simulating: boolean
  readonly receivedAtMs: number
}

export interface CoopSelf {
  readonly id: string
  readonly zone: string | number
  readonly active: boolean
  readonly simulating: boolean
}

/**
 * Returns the player who owns the zone's creatures, or null while nobody can.
 * Ownership is sticky (a newcomer mirrors whoever is already there, so a fight
 * in progress is never reset) and ties fall to the lowest id, which every client
 * resolves alike without negotiating.
 */
export function coopAuthority(
  self: CoopSelf,
  members: readonly CoopMember[],
  nowMs: number,
): string | null {
  const present = members.filter((member) => (
    member.active
    && member.zone === self.zone
    && nowMs - member.receivedAtMs <= COOP_STALE_MS
  ))
  const owners = present.filter((member) => member.simulating).map((member) => member.id)
  if (self.active && self.simulating) owners.push(self.id)
  const candidates = owners.length > 0
    ? owners
    : [...present.map((member) => member.id), ...(self.active ? [self.id] : [])]
  return candidates.reduce<string | null>(
    (lowest, id) => (lowest === null || id < lowest ? id : lowest),
    null,
  )
}
