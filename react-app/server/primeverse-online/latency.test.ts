import { afterEach, describe, expect, it } from 'vitest'
import WebSocket from 'ws'
import {
  PROTOCOL_VERSION,
  createAvatarAppearance,
  parseServerMessage,
  type ClientMessage,
  type ServerMessage,
} from '../../src/features/primeverse/games/primeverse-online/shared/index.js'
import { MemoryPrimeverseStore } from './memoryStore.js'
import { createPrimeverseServer, type PrimeverseServerRuntime } from './server.js'
import type { PrimeverseStore } from './store.js'

type Packet<Type extends ServerMessage['type']> = Extract<ServerMessage, { type: Type }>

const runtimes: PrimeverseServerRuntime[] = []
const players: TestPlayer[] = []

afterEach(async () => {
  for (const player of players.splice(0)) player.socket.terminate()
  await Promise.all(runtimes.splice(0).map((runtime) => runtime.close()))
})

/** Every storage call pays a network round trip, like a Redis in another region. */
function distantStore(roundTripMs: number): PrimeverseStore {
  return new Proxy(new MemoryPrimeverseStore(), {
    get(target, property) {
      const value = Reflect.get(target, property, target) as unknown
      if (typeof value !== 'function') return value
      const method = value.bind(target) as (...args: unknown[]) => unknown
      if (property === 'subscribe' || property === 'start' || property === 'close') return method
      return async (...args: unknown[]) => {
        await wait(roundTripMs)
        return method(...args)
      }
    },
  })
}

class TestPlayer {
  readonly packets: ServerMessage[] = []
  id = ''
  resumeToken = ''
  private sequence = 0

  constructor(readonly socket: WebSocket) {
    socket.on('message', (raw) => {
      const parsed = parseServerMessage(raw.toString())
      if (parsed.ok) this.packets.push(parsed.value)
    })
  }

  static async join(
    runtime: PrimeverseServerRuntime,
    nickname: string,
    resumeToken?: string,
  ): Promise<TestPlayer> {
    const address = runtime.server.address()
    if (!address || typeof address === 'string') throw new Error('Test server has no TCP address.')
    const socket = new WebSocket(`ws://127.0.0.1:${address.port}/api/primeverse`)
    const player = new TestPlayer(socket)
    players.push(player)
    await new Promise<void>((resolve, reject) => {
      socket.once('open', resolve)
      socket.once('error', reject)
    })
    player.send({
      type: 'join',
      version: PROTOCOL_VERSION,
      nickname,
      appearance: createAvatarAppearance(1),
      ...(resumeToken ? { resumeToken } : {}),
    })
    const welcome = await player.next('welcome')
    player.id = welcome.playerId
    player.resumeToken = welcome.resumeToken
    return player
  }

  send(message: ClientMessage): void {
    this.socket.send(JSON.stringify(message))
  }

  walk(step: number): void {
    this.sequence += 1
    this.send({
      type: 'move',
      sequence: this.sequence,
      clientTime: Date.now(),
      position: { x: Math.sin(step * 0.06), y: 0.04, z: 13 },
      yaw: 0,
      animation: 'walk',
    })
  }

  async next<Type extends ServerMessage['type']>(
    type: Type,
    matches: (packet: Packet<Type>) => boolean = () => true,
    timeoutMs = 2_000,
  ): Promise<Packet<Type>> {
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      const index = this.packets.findIndex((packet) => packet.type === type && matches(packet as Packet<Type>))
      if (index >= 0) return this.packets.splice(index, 1)[0] as Packet<Type>
      await wait(5)
    }
    throw new Error(`Timed out waiting for ${type}.`)
  }
}

async function startRuntime(store: PrimeverseStore, instanceId: string): Promise<PrimeverseServerRuntime> {
  const runtime = createPrimeverseServer({ store, instanceId, enableTimers: false })
  runtimes.push(runtime)
  await new Promise<void>((resolve) => runtime.server.listen(0, '127.0.0.1', resolve))
  return runtime
}

describe('Primeverse under a distant store', () => {
  it('relays movement immediately and never queues a lobby click behind it', async () => {
    const runtime = await startRuntime(distantStore(120), 'distant')
    const ada = await TestPlayer.join(runtime, 'Ada')
    const gauss = await TestPlayer.join(runtime, 'Gauss')

    // Two seconds of walking used to leave several seconds of writes in the queue.
    let newest = 0
    for (let step = 1; step <= 30; step += 1) {
      ada.walk(step)
      newest = step
      await wait(67)
    }
    const last = await gauss.next('player_updated', (packet) => packet.sequence >= newest - 1, 150)
    expect(last.playerId).toBe(ada.id)

    const clickedAt = Date.now()
    ada.send({ type: 'lobby_create', activityId: 'sieve-catacombs' })
    await ada.next('lobby_state')
    expect(Date.now() - clickedAt).toBeLessThan(900)
  })

  it('keeps the last pose durable even though writes are coalesced', async () => {
    const store = new MemoryPrimeverseStore()
    const runtime = await startRuntime(store, 'durable')
    const ada = await TestPlayer.join(runtime, 'Ada')
    for (let step = 1; step <= 8; step += 1) {
      ada.walk(step)
      await wait(67)
    }
    await wait(350)
    const [stored] = (await store.getSnapshot('primeverse-001', Date.now())).players
    expect(stored.sequence).toBe(8)
  })
})

describe('Expedition lobbies across runtimes', () => {
  it('gathers friends served by different runtimes and lets them in away from the portal', async () => {
    const store = new MemoryPrimeverseStore()
    const host = await TestPlayer.join(await startRuntime(store, 'runtime-a'), 'Ada')
    const guest = await TestPlayer.join(await startRuntime(store, 'runtime-b'), 'Gauss')
    const bystander = await TestPlayer.join(runtimes[1], 'Euler')

    host.send({ type: 'lobby_create', activityId: 'sieve-catacombs' })
    const { lobby } = await host.next('lobby_state')
    guest.send({ type: 'lobby_join', code: lobby.code })
    await host.next('lobby_state', (packet) => packet.lobby.members.length === 2)
    await guest.next('lobby_state', (packet) => packet.lobby.members.length === 2)
    guest.send({ type: 'lobby_ready', ready: true })
    await host.next('lobby_state', (packet) => packet.lobby.canLaunch)

    host.send({ type: 'lobby_launch' })
    const hostLaunch = await host.next('lobby_launched')
    const guestLaunch = await guest.next('lobby_launched')
    expect(guestLaunch.seed).toBe(hostLaunch.seed)

    // Both are still standing on the spawn plaza, far from the Crypt portal.
    for (const player of [guest, host]) {
      player.send({ type: 'change_activity', activityId: 'sieve-catacombs', portalId: 'portal-catacombs' })
      const changed = await player.next('activity_changed', (packet) => packet.playerId === player.id)
      expect(changed.runId).toBe(hostLaunch.runId)
    }
    expect(bystander.packets.some((packet) => packet.type.startsWith('lobby_'))).toBe(false)
  })

  it('takes a party into the same Primebound run and delivers every hit of a burst', async () => {
    const runtime = await startRuntime(new MemoryPrimeverseStore(), 'primebound')
    const host = await TestPlayer.join(runtime, 'Ada')
    const guest = await TestPlayer.join(runtime, 'Gauss')
    host.send({ type: 'lobby_create', activityId: 'primebound' })
    const { lobby } = await host.next('lobby_state')
    guest.send({ type: 'lobby_join', code: lobby.code })
    guest.send({ type: 'lobby_ready', ready: true })
    await host.next('lobby_state', (packet) => packet.lobby.canLaunch)
    host.send({ type: 'lobby_launch' })
    const { runId } = await host.next('lobby_launched')
    for (const player of [host, guest]) {
      player.send({ type: 'change_activity', activityId: 'primebound', portalId: 'portal-primebound' })
      const changed = await player.next('activity_changed', (packet) => packet.playerId === player.id)
      expect(changed.runId).toBe(runId)
    }
    for (let seq = 1; seq <= 6; seq += 1) {
      guest.send({ type: 'party_action', runId: runId as never, seq, data: { seq } })
    }
    for (let seq = 1; seq <= 6; seq += 1) await host.next('party_action', (packet) => packet.seq === seq)
  })

  it('answers a wrong code without dropping the connection', async () => {
    const ada = await TestPlayer.join(await startRuntime(new MemoryPrimeverseStore(), 'wrong-code'), 'Ada')
    ada.send({ type: 'lobby_join', code: 'ZZZZ' })
    const refusal = await ada.next('error')
    expect(refusal.recoverable).toBe(true)
    expect(refusal.message).toContain('código')
    ada.send({ type: 'lobby_create', activityId: 'ulam-rift' })
    await ada.next('lobby_state')
  })

  it('gives the seat back to a member who reconnects through another runtime', async () => {
    const store = new MemoryPrimeverseStore()
    const first = await startRuntime(store, 'before-drop')
    const second = await startRuntime(store, 'after-drop')
    const host = await TestPlayer.join(first, 'Ada')
    host.send({ type: 'lobby_create', activityId: 'sieve-catacombs' })
    const { lobby } = await host.next('lobby_state')

    host.socket.terminate()
    await wait(60)
    const back = await TestPlayer.join(second, 'Ada', host.resumeToken)
    expect(back.id).toBe(host.id)
    const restored = await back.next('lobby_state')
    expect(restored.lobby.code).toBe(lobby.code)
    expect(restored.lobby.hostId).toBe(back.id)
  })

  it('hands the lobby over when the host leaves on purpose', async () => {
    const runtime = await startRuntime(new MemoryPrimeverseStore(), 'handover')
    const host = await TestPlayer.join(runtime, 'Ada')
    const guest = await TestPlayer.join(runtime, 'Gauss')
    host.send({ type: 'lobby_create', activityId: 'sieve-catacombs' })
    const { lobby } = await host.next('lobby_state')
    guest.send({ type: 'lobby_join', code: lobby.code })
    await guest.next('lobby_state')
    host.socket.close(1000)
    const handed = await guest.next('lobby_state', (packet) => packet.lobby.members.length === 1)
    expect(handed.lobby.hostId).toBe(guest.id)
  })
})

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}
