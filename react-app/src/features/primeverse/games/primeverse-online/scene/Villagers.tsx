import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'

import type { AvatarRenderState, AvatarStateRef } from '../types'
import {
  createVillagerSim,
  hashVillagerStart,
  nearestVillager,
  stepVillager,
  type Villager,
  villagerPositions,
  villagerTalk,
  VILLAGERS,
} from '../villagers'
import OnlineAvatar from './OnlineAvatar'
import { ATMOSPHERE } from './toon/Atmosphere'
import { TOON_INK } from './toon/palette'

/**
 * Moradores do Nexus na cena: cada um é o mesmo boneco dos jogadores, guiado
 * pela simulação de `villagers.ts`. Quando conversam com o jogador, param e se
 * viram para ele; na chuva abrem um guarda-chuva.
 */

const UMBRELLA_CANOPY = new THREE.ConeGeometry(0.95, 0.42, 8, 1, true)
const UMBRELLA_TIP = new THREE.SphereGeometry(0.05, 8, 6)
const UMBRELLA_POLE = new THREE.CylinderGeometry(0.025, 0.025, 1.05, 6)
const UMBRELLA_COLORS = ['#ff759f', '#f2c94c', '#5aa9e6', '#72e59a', '#8d7dff'] as const

function Resident({ villager, index, localAvatar, reducedMotion }: {
  readonly villager: Villager
  readonly index: number
  readonly localAvatar: AvatarStateRef
  readonly reducedMotion: boolean
}): JSX.Element {
  const sim = useRef(createVillagerSim(villager, hashVillagerStart(villager, Date.now()), ATMOSPHERE.night > 0.6))
  const state = useRef<AvatarRenderState>({
    position: [sim.current.x, 0, sim.current.z],
    yaw: sim.current.yaw,
    animation: 'idle',
    speed: 0,
    nickname: villager.name,
    appearance: villager.appearance,
    emote: null,
    tones: villager.tones,
  })
  const umbrella = useRef<THREE.Group>(null)
  const canopyMaterial = useMemo(() => new THREE.MeshLambertMaterial({ color: UMBRELLA_COLORS[index % UMBRELLA_COLORS.length], side: THREE.DoubleSide }), [index])
  const inkMaterial = useMemo(() => new THREE.MeshLambertMaterial({ color: TOON_INK }), [])
  const lastWave = useRef(0)
  const nameVisible = useRef(false)
  useEffect(() => () => {
    canopyMaterial.dispose()
    inkMaterial.dispose()
    villagerPositions.delete(villager.id)
  }, [canopyMaterial, inkMaterial, villager.id])

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1)
    const render = state.current
    const player = localAvatar.current.position
    const talking = villagerTalk.id === villager.id
    const wantsFire = ATMOSPHERE.night > 0.55

    if (talking) {
      // Para a caminhada e olha para quem está falando com ele.
      sim.current.moving = false
      render.yaw = Math.atan2(player[0] - sim.current.x, player[2] - sim.current.z)
      render.animation = 'idle'
      render.speed = 0
    } else {
      stepVillager(villager, sim.current, dt, wantsFire, 1 + ATMOSPHERE.rain * 0.35)
      render.yaw = sim.current.yaw
      render.animation = sim.current.moving ? 'walk' : 'idle'
      render.speed = sim.current.moving ? villager.speed : 0
    }
    render.position = [sim.current.x, 0, sim.current.z]
    villagerPositions.set(villager.id, [sim.current.x, sim.current.z])
    // Na roda da fogueira as plaquinhas se empilhariam: só o morador mais perto (até 9 m) mostra o nome.
    const nearest = nearestVillager(player[0], player[2], 9)
    nameVisible.current = talking || nearest?.villager.id === villager.id

    // Acena de vez em quando para quem passa perto, e comemora na fogueira.
    const now = Date.now()
    const near = Math.hypot(player[0] - sim.current.x, player[2] - sim.current.z) < 5
    if (!reducedMotion && now - lastWave.current > 9_000) {
      if (near && !talking) {
        render.emote = { kind: 'wave', startedAt: now, durationMs: 1_600 }
        lastWave.current = now
      } else if (sim.current.mode === 'atFire' && Math.sin(clock.elapsedTime * 0.3 + index * 1.7) > 0.995) {
        render.emote = { kind: index % 2 ? 'celebrate' : 'heart', startedAt: now, durationMs: 1_800 }
        lastWave.current = now
      }
    }

    if (umbrella.current) {
      const open = ATMOSPHERE.rain
      umbrella.current.visible = open > 0.05
      umbrella.current.position.set(sim.current.x, 0, sim.current.z)
      umbrella.current.rotation.y = render.yaw
      const bob = sim.current.moving && !reducedMotion ? Math.abs(Math.sin(clock.elapsedTime * 7)) * 0.04 : 0
      umbrella.current.scale.setScalar(Math.max(0.001, open))
      umbrella.current.children[0].position.y = 2.95 + bob
    }
  })

  return (
    <>
      <OnlineAvatar state={state} reducedMotion={reducedMotion} nameVisible={nameVisible} />
      <group ref={umbrella} visible={false}>
        <group position={[0.46, 2.95, 0.05]} rotation={[0.08, 0, 0.16]}>
          <mesh geometry={UMBRELLA_CANOPY} material={canopyMaterial} position={[0, 0.2, 0]} />
          <mesh geometry={UMBRELLA_TIP} material={inkMaterial} position={[0, 0.44, 0]} />
          <mesh geometry={UMBRELLA_POLE} material={inkMaterial} position={[0, -0.32, 0]} />
        </group>
      </group>
    </>
  )
}

export default function Villagers({ localAvatar, reducedMotion }: {
  readonly localAvatar: AvatarStateRef
  readonly reducedMotion: boolean
}): JSX.Element {
  useEffect(() => () => {
    villagerPositions.clear()
    villagerTalk.id = null
  }, [])
  return (
    <>
      {VILLAGERS.map((villager, index) => (
        <Resident key={villager.id} villager={villager} index={index} localAvatar={localAvatar} reducedMotion={reducedMotion} />
      ))}
    </>
  )
}
