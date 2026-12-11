import { useFrame, useThree } from '@react-three/fiber'
import { useRef, type ReactNode } from 'react'
import * as THREE from 'three'

import type { AvatarStateRef } from '../../types'
import { curveDrop, curvedWorldUniforms, curveScene } from './curveShader'

/** Mantém o centro da curvatura no jogador e curva materiais que entram em cena. */
export function CurvedWorld({ center, curvature = 0.0058 }: {
  readonly center: AvatarStateRef
  readonly curvature?: number
}): null {
  const { scene } = useThree()
  const frame = useRef(0)
  useFrame(() => {
    const position = center.current.position
    curvedWorldUniforms.uCurveCenter.value.set(position[0], position[2])
    curvedWorldUniforms.uCurvature.value = curvature
    if (frame.current % 4 === 0) curveScene(scene)
    frame.current += 1
  }, -2)
  return null
}

const WORLD = new THREE.Vector3()

/**
 * Para o que a GPU não curva (texto do troika), desce o grupo na CPU pela
 * mesma conta, mantendo rótulos colados nos marcos.
 */
export function Bent({ children }: { readonly children: ReactNode }): JSX.Element {
  const group = useRef<THREE.Group>(null)
  useFrame(() => {
    const node = group.current
    if (!node?.parent) return
    node.parent.getWorldPosition(WORLD)
    node.position.y = -curveDrop(WORLD.x, WORLD.z)
  }, -1)
  return <group ref={group}>{children}</group>
}
