import { Canvas, useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'

import type { AvatarAppearance } from '../shared/protocol'
import type { AvatarRenderState, AvatarStateRef } from '../types'
import OnlineAvatar from './OnlineAvatar'
import { TOON } from './toon/palette'
import ToonPost from './toon/ToonPost'

/**
 * Prévia da tela de personalização: o mesmo boneco do mundo, numa ilhota,
 * virando devagar de um lado para o outro. "Testar poder" faz ele pular
 * com os braços para cima.
 */

interface CharacterPreviewProps {
  readonly appearance: AvatarAppearance
  readonly nickname: string
  readonly celebrating: boolean
  readonly reducedMotion: boolean
}

const ISLAND_GEOMETRY = new THREE.CylinderGeometry(1.55, 1.25, 0.5, 28)
const LOOK_AT = new THREE.Vector3(0, 1.36, 0)

function Turntable({ state, celebrating, reducedMotion }: {
  readonly state: AvatarStateRef
  readonly celebrating: boolean
  readonly reducedMotion: boolean
}): null {
  useFrame(({ clock, camera }) => {
    camera.lookAt(LOOK_AT)
    const time = clock.elapsedTime
    const render = state.current
    render.yaw = reducedMotion ? 0.35 : 0.35 + Math.sin(time * 0.55) * 0.75
    render.animation = celebrating ? 'jump' : 'idle'
    render.position[1] = celebrating && !reducedMotion ? Math.abs(Math.sin(time * 6.5)) * 0.28 : 0
  })
  return null
}

export default function CharacterPreview({ appearance, nickname, celebrating, reducedMotion }: CharacterPreviewProps): JSX.Element {
  const state = useRef<AvatarRenderState>({
    position: [0, 0, 0],
    yaw: 0.35,
    animation: 'idle',
    speed: 0,
    nickname,
    appearance,
    emote: null,
  })
  state.current.appearance = appearance
  state.current.nickname = nickname

  return (
    <Canvas
      className="pvo-avatar-preview__stage"
      camera={{ position: [0, 1.5, 5.6], fov: 30, near: 0.5, far: 40 }}
      dpr={[1, 2]}
      gl={{ antialias: true, powerPreference: 'low-power' }}
    >
      <color attach="background" args={[TOON.skyLow]} />
      <hemisphereLight args={['#fff4dc', '#7fb7a6', 1.15]} />
      <ambientLight intensity={0.28} />
      <directionalLight position={[3, 6, 4]} intensity={1.9} />
      <mesh geometry={ISLAND_GEOMETRY} position={[0, -0.25, 0]}>
        <meshLambertMaterial color={TOON.grass} />
      </mesh>
      <Turntable state={state} celebrating={celebrating} reducedMotion={reducedMotion} />
      <OnlineAvatar key={appearance.characterModel ?? 'primo'} state={state} local reducedMotion={reducedMotion} />
      <ToonPost reducedMotion={reducedMotion} />
    </Canvas>
  )
}
