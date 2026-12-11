import { Billboard, Text } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'

import type { QualityLevel } from '../../../graphics/useQualitySettings'
import type { DiscoveryId } from '../discovery/discoveryProgress'
import { PORTAL_ROUTES, REALMS, type PortalId, type PortalRoute } from '../shared/realms'
import { CAMPFIRE, PEDESTALS, SECRET_POINTS, VILLAGE_HOUSES, VILLAGE_PATHS, VILLAGE_TREES, type Vec3Tuple, type VillageHouse } from '../world'
import Atmosphere, { ATMOSPHERE, useGlowTexture } from './toon/Atmosphere'
import { Bent } from './toon/CurvedWorld'
import { TOON, TOON_ACCENT, TOON_INK } from './toon/palette'

/**
 * Nexus Primo como uma vila desenhada no topo de um planetinha: casas de
 * telhado colorido, bosque, caminhos de pedra e mar em volta. Os marcos e os
 * pontos de interação continuam exatamente onde o servidor espera.
 */

const PRIME_VALUES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29] as const
const ROOF_COLORS = [TOON.roofRed, TOON.roofBlue, TOON.roofGreen, TOON.roofPlum] as const
const WALL_COLORS = [TOON.wall, TOON.wallAlt, '#f4e2c6', '#e3e7dc'] as const
const DUMMY = new THREE.Object3D()

export interface NexusVillageProps {
  readonly quality: QualityLevel
  readonly reducedMotion: boolean
  readonly coreProximity: React.MutableRefObject<number>
  readonly eventPhase: string
  readonly winningValue?: number | null
  readonly eventSuccess?: boolean | null
  readonly serverCoreIntensity: number
  readonly serverCoreRingSpeed: number
  readonly discoveredSecrets: readonly DiscoveryId[]
  readonly activePortalId?: PortalId | null
  readonly onPortalSelect?: (route: PortalRoute) => void
}

/* ───────────────────────────── utilidades ───────────────────────────── */

function Paint({ color, flat = false, emissive, emissiveIntensity = 0, transparent = false, opacity = 1, side }: {
  readonly color: string
  readonly flat?: boolean
  readonly emissive?: string
  readonly emissiveIntensity?: number
  readonly transparent?: boolean
  readonly opacity?: number
  readonly side?: THREE.Side
}): JSX.Element {
  return (
    <meshLambertMaterial
      color={color}
      flatShading={flat}
      emissive={emissive ?? '#000000'}
      emissiveIntensity={emissiveIntensity}
      transparent={transparent}
      opacity={opacity}
      side={side}
    />
  )
}

/** Telhado de duas águas: prisma triangular com a cumeeira no eixo pedido. */
function Roof({ width, length, height, color, y, ridge = 'z' }: {
  readonly width: number
  readonly length: number
  readonly height: number
  readonly color: string
  readonly y: number
  readonly ridge?: 'x' | 'z'
}): JSX.Element {
  return (
    <group position={[0, y + height / 3, 0]} rotation={[0, ridge === 'x' ? Math.PI / 2 : 0, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[width / 1.299, 1, height / 1.125]}>
        <cylinderGeometry args={[0.75, 0.75, length, 3]} />
        <Paint color={color} flat />
      </mesh>
    </group>
  )
}

/** Plaquinha de papel com aba colorida, sempre virada para a câmera. */
function Sign({ title, subtitle, accent, position, scale = 1 }: {
  readonly title: string
  readonly subtitle?: string
  readonly accent: string
  readonly position: Vec3Tuple
  readonly scale?: number
}): JSX.Element {
  const width = Math.max(2.2, title.length * 0.24 + 0.9)
  return (
    <group position={position as [number, number, number]}>
      <Bent>
        <Billboard follow scale={scale}>
          <mesh position={[0.07, -0.07, -0.02]}>
            <planeGeometry args={[width, subtitle ? 1.02 : 0.68]} />
            <meshBasicMaterial color={TOON_INK} />
          </mesh>
          <mesh>
            <planeGeometry args={[width, subtitle ? 1.02 : 0.68]} />
            <meshBasicMaterial color={TOON.paper} />
          </mesh>
          <mesh position={[-width / 2 + 0.5, (subtitle ? 0.51 : 0.34) + 0.13, 0.01]}>
            <planeGeometry args={[0.82, 0.26]} />
            <meshBasicMaterial color={accent} />
          </mesh>
          <Text position={[0, subtitle ? 0.15 : 0, 0.02]} fontSize={0.34} color={TOON_INK} anchorX="center" anchorY="middle" maxWidth={width - 0.2}>
            {title}
          </Text>
          {subtitle && (
            <Text position={[0, -0.24, 0.02]} fontSize={0.15} letterSpacing={0.08} color="#6b6676" anchorX="center" anchorY="middle" maxWidth={width - 0.2}>
              {subtitle}
            </Text>
          )}
        </Billboard>
      </Bent>
    </group>
  )
}

/* ───────────────────────────── céu e mar ───────────────────────────── */

function Clouds({ quality, reducedMotion }: { readonly quality: QualityLevel; readonly reducedMotion: boolean }): JSX.Element {
  const group = useRef<THREE.Group>(null)
  const layer = useRef<THREE.Group>(null)
  const clouds = useMemo(() => {
    const count = quality === 'high' ? 11 : quality === 'medium' ? 8 : 5
    return Array.from({ length: count }, (_, index) => {
      const angle = (index / count) * Math.PI * 2 + (index % 3) * 0.37
      const radius = 62 + (index % 4) * 9
      return {
        x: Math.sin(angle) * radius,
        z: Math.cos(angle) * radius,
        y: 16 + (index % 5) * 3.2,
        scale: 3.2 + (index % 3) * 1.3,
        puffs: 3 + (index % 3),
      }
    })
  }, [quality])
  // Um material para todas as nuvens: elas mudam de cor com a hora e ficam cinza na chuva.
  const material = useMemo(() => new THREE.MeshLambertMaterial({ color: TOON.cloud, emissive: TOON.cloudShade, emissiveIntensity: 0.35, flatShading: true, fog: false }), [])
  useEffect(() => () => material.dispose(), [material])
  useFrame((_, delta) => {
    if (group.current && !reducedMotion) group.current.rotation.y += delta * (0.006 + ATMOSPHERE.rain * 0.02)
    material.color.copy(ATMOSPHERE.cloudColor)
    material.emissive.copy(ATMOSPHERE.cloudColor).multiplyScalar(0.35 + ATMOSPHERE.night * 0.1)
    if (layer.current) {
      // Céu fechado: as nuvens descem e incham, cobrindo mais do horizonte.
      layer.current.position.y = -ATMOSPHERE.cloud * 6
      layer.current.scale.setScalar(1 + ATMOSPHERE.cloud * 0.35)
    }
  })
  return (
    <group ref={group} userData={{ flat: true }}>
      <group ref={layer}>
        {clouds.map((cloud, index) => (
          <group key={index} position={[cloud.x, cloud.y, cloud.z]} scale={cloud.scale}>
            {Array.from({ length: cloud.puffs }, (_, puff) => (
              <mesh key={puff} material={material} position={[(puff - (cloud.puffs - 1) / 2) * 1.05, Math.sin(puff * 2.1) * 0.25, Math.cos(puff * 1.7) * 0.3]} scale={[1, 0.62, 0.8]}>
                <icosahedronGeometry args={[0.95 - Math.abs(puff - (cloud.puffs - 1) / 2) * 0.18, 1]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    </group>
  )
}

function Sea({ quality, reducedMotion }: { readonly quality: QualityLevel; readonly reducedMotion: boolean }): JSX.Element {
  const foam = useRef<THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>>(null)
  const foamOuter = useRef<THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>>(null)
  useFrame(({ clock }) => {
    const t = reducedMotion ? 0 : clock.elapsedTime
    if (foam.current) foam.current.scale.setScalar(1 + Math.sin(t * 0.9) * 0.006)
    if (foamOuter.current) {
      const phase = (t * 0.18) % 1
      foamOuter.current.scale.setScalar(1 + phase * 0.09)
      foamOuter.current.material.opacity = 0.75 * (1 - phase)
    }
  })
  const rocks = useMemo(() => Array.from({ length: quality === 'low' ? 5 : 11 }, (_, index) => {
    const angle = index * 2.399 + 0.4
    const radius = 50 + (index % 4) * 4.5
    return { x: Math.sin(angle) * radius, z: Math.cos(angle) * radius, scale: 0.8 + (index % 3) * 0.55 }
  }), [quality])
  return (
    <group>
      <mesh position={[0, -0.95, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0, 150, 96, 48]} />
        <Paint color={TOON.sea} />
      </mesh>
      <mesh ref={foam} position={[0, -0.9, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[44.6, 46.1, 96]} />
        <meshBasicMaterial color={TOON.foam} />
      </mesh>
      <mesh ref={foamOuter} position={[0, -0.92, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[47.2, 47.7, 96]} />
        <meshBasicMaterial color={TOON.foam} transparent opacity={0.6} depthWrite={false} />
      </mesh>
      {rocks.map((rock, index) => (
        <mesh key={index} position={[rock.x, -0.75, rock.z]} scale={[rock.scale * 1.3, rock.scale, rock.scale]} rotation={[0, index, 0]}>
          <dodecahedronGeometry args={[1, 0]} />
          <Paint color={index % 2 ? TOON.stone : TOON.stoneDark} flat />
        </mesh>
      ))}
      <Boats quality={quality} reducedMotion={reducedMotion} />
    </group>
  )
}

function Boats({ quality, reducedMotion }: { readonly quality: QualityLevel; readonly reducedMotion: boolean }): JSX.Element | null {
  const boats = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (!boats.current) return
    boats.current.children.forEach((boat, index) => {
      const t = reducedMotion ? 0 : clock.elapsedTime
      boat.position.y = -0.85 + Math.sin(t * 1.3 + index * 2) * 0.08
      boat.rotation.z = Math.sin(t * 1.1 + index) * 0.05
    })
  })
  if (quality === 'low') return null
  const entries = [
    { angle: 0.35, radius: 55, sail: TOON.paper, hull: TOON.roofRed },
    { angle: 2.6, radius: 60, sail: '#f8e7b5', hull: TOON.roofBlue },
    { angle: 4.4, radius: 52, sail: TOON.paper, hull: TOON.wood },
  ]
  return (
    <group ref={boats}>
      {entries.map((boat, index) => (
        <group key={index} position={[Math.sin(boat.angle) * boat.radius, -0.85, Math.cos(boat.angle) * boat.radius]} rotation={[0, boat.angle + Math.PI / 2, 0]}>
          <mesh position={[0, 0.25, 0]}>
            <boxGeometry args={[2.6, 0.55, 1.1]} />
            <Paint color={boat.hull} />
          </mesh>
          <mesh position={[0, 0.56, 0]}>
            <boxGeometry args={[2.3, 0.08, 0.9]} />
            <Paint color={TOON.wood} />
          </mesh>
          <mesh position={[0.1, 1.55, 0]}>
            <cylinderGeometry args={[0.05, 0.05, 2.1, 6]} />
            <Paint color={TOON.woodDark} />
          </mesh>
          <mesh position={[-0.35, 1.5, 0]} rotation={[0, Math.PI / 2, 0]}>
            <coneGeometry args={[0.9, 1.8, 3]} />
            <Paint color={boat.sail} flat />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function Birds({ reducedMotion }: { readonly reducedMotion: boolean }): JSX.Element | null {
  const flock = useRef<THREE.Group>(null)
  useFrame(({ clock }, delta) => {
    if (!flock.current || reducedMotion) return
    flock.current.rotation.y += delta * 0.08
    flock.current.children.forEach((bird, index) => {
      const flap = Math.sin(clock.elapsedTime * 7 + index * 1.3) * 0.55
      bird.children[0].rotation.z = flap
      bird.children[1].rotation.z = -flap
    })
  })
  if (reducedMotion) return null
  return (
    <group ref={flock} position={[0, 0, 0]}>
      {[0, 1, 2, 3].map((index) => (
        <group key={index} position={[Math.sin(index * 1.4) * (24 + index * 3), 13 + index * 1.4, Math.cos(index * 1.4) * (24 + index * 3)]} rotation={[0, index * 1.4 + Math.PI / 2, 0]}>
          <mesh position={[-0.35, 0, 0]}>
            <boxGeometry args={[0.7, 0.04, 0.22]} />
            <meshBasicMaterial color={TOON.paper} />
          </mesh>
          <mesh position={[0.35, 0, 0]}>
            <boxGeometry args={[0.7, 0.04, 0.22]} />
            <meshBasicMaterial color={TOON.paper} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/* ───────────────────────────── chão e vila ───────────────────────────── */

// A curvatura do mundo é aplicada vértice a vértice. Um circleGeometry é um
// leque sem vértices no miolo: o chão afundaria em linha reta entre o centro e
// a borda e as casas ficariam flutuando. Por isso todo piso grande é um anel
// subdividido (raio interno 0) ou um plano com segmentos ao longo do comprimento.

function Island(): JSX.Element {
  return (
    <group>
      <mesh position={[0, -0.62, 0]}>
        <cylinderGeometry args={[44.15, 45.6, 1.24, 96, 1]} />
        <Paint color={TOON.cliff} />
      </mesh>
      <mesh position={[0, 0.0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0, 44.15, 96, 40]} />
        <Paint color={TOON.grass} />
      </mesh>
      <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[42.4, 44.15, 96]} />
        <Paint color={TOON.sand} />
      </mesh>
    </group>
  )
}

function Paths(): JSX.Element {
  return (
    <group>
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.5, 6.6, 64, 3]} />
        <Paint color={TOON.path} />
      </mesh>
      <mesh position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[6.45, 6.75, 48]} />
        <Paint color={TOON.pathEdge} />
      </mesh>
      {VILLAGE_PATHS.map((path, index) => {
        const dx = path.to[0] - path.from[0]
        const dz = path.to[2] - path.from[2]
        const length = Math.hypot(dx, dz)
        const yaw = -Math.atan2(dz, dx)
        const stones = Math.floor(length / 1.25)
        return (
          <group key={index} position={[(path.from[0] + path.to[0]) / 2, 0.016, (path.from[2] + path.to[2]) / 2]} rotation={[0, yaw, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[length + 0.6, path.width + 0.3, Math.ceil(length / 1.2), 1]} />
              <Paint color={TOON.pathEdge} />
            </mesh>
            <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[length + 0.3, path.width, Math.ceil(length / 1.2), 1]} />
              <Paint color={TOON.path} />
            </mesh>
            {Array.from({ length: stones }, (_, stone) => (
              <mesh key={stone} position={[-length / 2 + 0.6 + stone * 1.25, 0.008, (stone % 2 ? 0.3 : -0.3) * path.width * 0.5]} rotation={[-Math.PI / 2, 0, stone]}>
                <circleGeometry args={[0.32, 6]} />
                <Paint color={TOON.stone} />
              </mesh>
            ))}
          </group>
        )
      })}
    </group>
  )
}

// Todas as janelas da vila dividem um material: acendem amarelinhas quando escurece ou chove.
const WINDOW_MATERIAL = new THREE.MeshLambertMaterial({ color: '#4c5a6e', emissive: '#ffbf5a', emissiveIntensity: 0 })
const WINDOW_DARK = new THREE.Color('#4c5a6e')
const WINDOW_LIT = new THREE.Color('#ffe2a0')

function WindowGlow(): null {
  useFrame(() => {
    const lit = ATMOSPHERE.lights
    WINDOW_MATERIAL.color.copy(WINDOW_DARK).lerp(WINDOW_LIT, lit)
    WINDOW_MATERIAL.emissiveIntensity = lit * 0.95
  })
  return null
}

function House({ house }: { readonly house: VillageHouse }): JSX.Element {
  const roof = ROOF_COLORS[house.variant]
  const wall = WALL_COLORS[(house.variant + Math.round(house.height)) % WALL_COLORS.length]
  const roofHeight = 1.15 + house.width * 0.12
  const twoStories = house.height > 3.8
  return (
    <group position={[house.x, 0, house.z]} rotation={[0, house.yaw, 0]}>
      <mesh position={[0, 0.12, 0]}>
        <boxGeometry args={[house.width + 0.4, 0.24, house.depth + 0.4]} />
        <Paint color={TOON.stoneDark} />
      </mesh>
      <mesh position={[0, house.height / 2 + 0.2, 0]}>
        <boxGeometry args={[house.width, house.height, house.depth]} />
        <Paint color={wall} />
      </mesh>
      <Roof width={house.width + 0.6} length={house.depth + 0.5} height={roofHeight} color={roof} y={house.height + 0.2} ridge="x" />
      <mesh position={[house.width * 0.28, house.height + roofHeight * 0.9, -house.depth * 0.18]}>
        <boxGeometry args={[0.45, 1.1, 0.45]} />
        <Paint color={TOON.stoneDark} />
      </mesh>
      {/* porta e janelas olham para o centro da vila (local -Z depois do yaw) */}
      <mesh position={[0, 0.95, house.depth / 2 + 0.01]}>
        <planeGeometry args={[0.8, 1.45]} />
        <Paint color={TOON.woodDark} />
      </mesh>
      <mesh position={[0, 0.3, house.depth / 2 + 0.35]}>
        <boxGeometry args={[1.2, 0.18, 0.6]} />
        <Paint color={TOON.stone} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * house.width * 0.3, house.height * 0.55 + 0.2, house.depth / 2 + 0.01]}>
            <planeGeometry args={[0.68, 0.62]} />
            <primitive object={WINDOW_MATERIAL} attach="material" />
          </mesh>
          <mesh position={[side * house.width * 0.3, house.height * 0.55 - 0.18, house.depth / 2 + 0.08]}>
            <boxGeometry args={[0.8, 0.1, 0.18]} />
            <Paint color={TOON.wood} />
          </mesh>
          {twoStories && (
            <mesh position={[side * house.width * 0.24, house.height * 0.84 + 0.2, house.depth / 2 + 0.01]}>
              <planeGeometry args={[0.55, 0.5]} />
              <primitive object={WINDOW_MATERIAL} attach="material" />
            </mesh>
          )}
        </group>
      ))}
      <mesh position={[-house.width / 2 - 0.01, house.height * 0.55 + 0.2, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[0.6, 0.6]} />
        <primitive object={WINDOW_MATERIAL} attach="material" />
      </mesh>
    </group>
  )
}

function Trees({ quality }: { readonly quality: QualityLevel }): JSX.Element {
  const trunks = useRef<THREE.InstancedMesh>(null)
  const crownsA = useRef<THREE.InstancedMesh>(null)
  const crownsB = useRef<THREE.InstancedMesh>(null)
  const detail = quality === 'low' ? 0 : 1
  useLayoutEffect(() => {
    VILLAGE_TREES.forEach((tree, index) => {
      DUMMY.position.set(tree.x, 0.75 * tree.scale, tree.z)
      DUMMY.rotation.set(0, index, 0)
      DUMMY.scale.setScalar(tree.scale)
      DUMMY.updateMatrix()
      trunks.current?.setMatrixAt(index, DUMMY.matrix)
      const tall = tree.kind === 2
      DUMMY.position.set(tree.x, (tall ? 2.6 : 2.2) * tree.scale, tree.z)
      DUMMY.scale.set(tree.scale * (tall ? 0.95 : 1.35), tree.scale * (tall ? 1.7 : 1.2), tree.scale * (tall ? 0.95 : 1.35))
      DUMMY.updateMatrix()
      crownsA.current?.setMatrixAt(index, DUMMY.matrix)
      DUMMY.position.set(tree.x + 0.45 * tree.scale, (tall ? 3.6 : 2.9) * tree.scale, tree.z - 0.25 * tree.scale)
      DUMMY.scale.setScalar(tree.scale * (tall ? 0.6 : 0.85))
      DUMMY.updateMatrix()
      crownsB.current?.setMatrixAt(index, DUMMY.matrix)
    })
    for (const mesh of [trunks.current, crownsA.current, crownsB.current]) {
      if (!mesh) continue
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    }
  }, [detail])
  return (
    <group>
      <instancedMesh ref={trunks} args={[undefined, undefined, VILLAGE_TREES.length]}>
        <cylinderGeometry args={[0.16, 0.24, 1.5, 6]} />
        <Paint color={TOON.trunk} />
      </instancedMesh>
      <instancedMesh ref={crownsA} args={[undefined, undefined, VILLAGE_TREES.length]}>
        <icosahedronGeometry args={[1, detail]} />
        <Paint color={TOON.leaf} flat />
      </instancedMesh>
      <instancedMesh ref={crownsB} args={[undefined, undefined, VILLAGE_TREES.length]}>
        <icosahedronGeometry args={[1, detail]} />
        <Paint color={TOON.leafLight} flat />
      </instancedMesh>
    </group>
  )
}

/** Postes ao longo dos caminhos; acendem amarelos ao entardecer e na chuva. */
function Lamps(): JSX.Element {
  const spots = useMemo(() => VILLAGE_PATHS.flatMap((path) => {
    const dx = path.to[0] - path.from[0]
    const dz = path.to[2] - path.from[2]
    const length = Math.hypot(dx, dz)
    const nx = -dz / length
    const nz = dx / length
    const count = Math.max(1, Math.floor(length / 7))
    return Array.from({ length: count }, (_, index) => {
      const t = (index + 0.5) / count
      const side = index % 2 ? 1 : -1
      return [path.from[0] + dx * t + nx * side * (path.width / 2 + 0.55), path.from[2] + dz * t + nz * side * (path.width / 2 + 0.55)] as const
    })
  }), [])
  const posts = useRef<THREE.InstancedMesh>(null)
  const heads = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    spots.forEach(([x, z], index) => {
      DUMMY.rotation.set(0, 0, 0)
      DUMMY.scale.setScalar(1)
      DUMMY.position.set(x, 1.15, z)
      DUMMY.updateMatrix()
      posts.current?.setMatrixAt(index, DUMMY.matrix)
      DUMMY.position.set(x, 2.45, z)
      DUMMY.updateMatrix()
      heads.current?.setMatrixAt(index, DUMMY.matrix)
    })
    for (const mesh of [posts.current, heads.current]) {
      if (!mesh) continue
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    }
  }, [spots])
  const glow = useGlowTexture()
  const headMaterial = useMemo(() => new THREE.MeshLambertMaterial({ color: TOON.lamp, emissive: '#ffcf6b', emissiveIntensity: 0.3 }), [])
  const pools = useRef<THREE.InstancedMesh>(null)
  const poolMaterial = useMemo(() => new THREE.MeshBasicMaterial({
    map: glow, color: '#ffb24d', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
  }), [glow])
  const haloMaterial = useMemo(() => new THREE.PointsMaterial({
    map: glow, color: '#ffd27a', size: 2.4, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
  }), [glow])
  const haloGeometry = useMemo(() => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(spots.flatMap(([x, z]) => [x, 2.45, z])), 3))
    return geometry
  }, [spots])
  const halos = useRef<THREE.Points>(null)
  useLayoutEffect(() => {
    spots.forEach(([x, z], index) => {
      DUMMY.position.set(x, 0.035, z)
      DUMMY.rotation.set(-Math.PI / 2, 0, 0)
      DUMMY.scale.setScalar(4.2)
      DUMMY.updateMatrix()
      pools.current?.setMatrixAt(index, DUMMY.matrix)
    })
    if (pools.current) {
      pools.current.instanceMatrix.needsUpdate = true
      pools.current.computeBoundingSphere()
    }
  }, [spots])
  useEffect(() => () => {
    headMaterial.dispose()
    poolMaterial.dispose()
    haloMaterial.dispose()
    haloGeometry.dispose()
  }, [headMaterial, poolMaterial, haloMaterial, haloGeometry])
  useFrame(() => {
    // De dia a luminária só reflete; ao anoitecer acende quente e joga uma poça de luz no chão.
    const lit = ATMOSPHERE.lights
    headMaterial.emissiveIntensity = 0.3 + lit * 1.9
    poolMaterial.opacity = lit * 0.42
    haloMaterial.opacity = lit * 0.75
    if (pools.current) pools.current.visible = lit > 0.02
    if (halos.current) halos.current.visible = lit > 0.02
  })
  return (
    <group>
      <instancedMesh ref={posts} args={[undefined, undefined, spots.length]}>
        <cylinderGeometry args={[0.06, 0.09, 2.3, 6]} />
        <Paint color="#5d5a66" />
      </instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, spots.length]} material={headMaterial}>
        <boxGeometry args={[0.34, 0.42, 0.34]} />
      </instancedMesh>
      <instancedMesh ref={pools} args={[undefined, undefined, spots.length]} material={poolMaterial} renderOrder={2}>
        <planeGeometry args={[1, 1]} />
      </instancedMesh>
      <points ref={halos} geometry={haloGeometry} material={haloMaterial} renderOrder={3} />
    </group>
  )
}

/**
 * Fogueira da vila: pedras, lenha e bancos de tronco ficam sempre ali; o fogo
 * acende ao entardecer, estala com uma luz quente que tremula e solta brasas.
 * Na chuva ela continua acesa (é fogueira de desenho animado).
 */
function Campfire({ reducedMotion }: { readonly reducedMotion: boolean }): JSX.Element {
  const flame = useRef<THREE.Group>(null)
  const light = useRef<THREE.PointLight>(null)
  const embers = useRef<THREE.Points>(null)
  const glow = useGlowTexture()
  const EMBERS = 16
  const emberGeometry = useMemo(() => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(EMBERS * 3), 3))
    return geometry
  }, [])
  const emberMaterial = useMemo(() => new THREE.PointsMaterial({
    map: glow, color: '#ffb347', size: 0.32, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }), [glow])
  const flameMaterials = useMemo(() => [
    new THREE.MeshBasicMaterial({ color: '#ff7a2f' }),
    new THREE.MeshBasicMaterial({ color: '#ffb33d' }),
    new THREE.MeshBasicMaterial({ color: '#fff0a6' }),
  ], [])
  useEffect(() => () => {
    emberGeometry.dispose()
    emberMaterial.dispose()
    flameMaterials.forEach((material) => material.dispose())
  }, [emberGeometry, emberMaterial, flameMaterials])

  const stones = useMemo(() => Array.from({ length: 10 }, (_, index) => {
    const angle = (index / 10) * Math.PI * 2
    return { x: Math.cos(angle) * 0.86, z: Math.sin(angle) * 0.86, s: 0.2 + (index % 3) * 0.04, r: index * 1.7 }
  }), [])
  // Bancos de tronco atrás dos lugares dos moradores, deixando livre o lado de quem chega.
  const benches = useMemo(() => [0.2, 0.55, 1.35, 1.7].map((turn) => turn * Math.PI), [])

  useFrame(({ clock }) => {
    const amount = Math.min(1, ATMOSPHERE.lights * 1.15)
    const time = clock.elapsedTime
    const flicker = reducedMotion ? 1 : 0.86 + Math.sin(time * 13.1) * 0.07 + Math.sin(time * 7.3 + 1.2) * 0.07
    if (flame.current) {
      flame.current.visible = amount > 0.03
      flame.current.scale.set(amount * (0.95 + (flicker - 1) * 0.5), amount * flicker, amount * (0.95 + (flicker - 1) * 0.5))
      flame.current.children.forEach((child, index) => {
        child.rotation.y = reducedMotion ? 0 : time * (0.8 + index * 0.5) * (index % 2 ? -1 : 1)
      })
    }
    if (light.current) light.current.intensity = amount * 7 * flicker
    if (embers.current) {
      embers.current.visible = amount > 0.05
      emberMaterial.opacity = amount
      const attribute = emberGeometry.getAttribute('position') as THREE.BufferAttribute
      for (let index = 0; index < EMBERS; index += 1) {
        const life = reducedMotion ? 0.5 : ((time * 0.45 + index / EMBERS) % 1)
        const angle = index * 2.4 + time * 0.3
        attribute.setXYZ(index, Math.cos(angle) * 0.25 * (1 + life), 0.4 + life * 2.6, Math.sin(angle) * 0.25 * (1 + life))
      }
      attribute.needsUpdate = true
    }
  })

  return (
    <group position={[CAMPFIRE.x, 0, CAMPFIRE.z]}>
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0, CAMPFIRE.clearing, 40, 4]} />
        <Paint color={TOON.sand} />
      </mesh>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0, 0.78, 20]} />
        <Paint color="#4a3b36" />
      </mesh>
      {stones.map((stone, index) => (
        <mesh key={index} position={[stone.x, stone.s * 0.6, stone.z]} rotation={[stone.r, stone.r * 0.7, 0]} scale={stone.s}>
          <dodecahedronGeometry args={[1, 0]} />
          <Paint color={index % 2 ? TOON.stone : TOON.stoneDark} flat />
        </mesh>
      ))}
      {[0, 1, 2].map((index) => (
        <mesh key={index} position={[0, 0.32, 0]} rotation={[0.55, (index / 3) * Math.PI * 2, 0]}>
          <cylinderGeometry args={[0.08, 0.1, 1.05, 6]} />
          <Paint color={TOON.woodDark} />
        </mesh>
      ))}
      {benches.map((angle, index) => (
        <mesh key={index} position={[Math.cos(angle) * 3.05, 0.22, Math.sin(angle) * 3.05]} rotation={[0, Math.PI / 2 - angle, Math.PI / 2]}>
          <cylinderGeometry args={[0.22, 0.22, 1.5, 8]} />
          <Paint color={TOON.wood} />
        </mesh>
      ))}
      <group ref={flame} position={[0, 0.3, 0]}>
        <mesh material={flameMaterials[0]} position={[0, 0.42, 0]}>
          <coneGeometry args={[0.46, 1.1, 7]} />
        </mesh>
        <mesh material={flameMaterials[1]} position={[0.05, 0.4, 0.04]}>
          <coneGeometry args={[0.32, 0.86, 6]} />
        </mesh>
        <mesh material={flameMaterials[2]} position={[-0.02, 0.3, -0.02]}>
          <coneGeometry args={[0.17, 0.52, 5]} />
        </mesh>
      </group>
      <pointLight ref={light} position={[0, 1.2, 0]} color="#ffa64d" intensity={0} distance={15} decay={1.4} />
      <points ref={embers} geometry={emberGeometry} material={emberMaterial} renderOrder={3} />
    </group>
  )
}

function Flowers({ quality }: { readonly quality: QualityLevel }): JSX.Element | null {
  const petals = useRef<THREE.InstancedMesh>(null)
  const spots = useMemo(() => {
    const result: { x: number; z: number; color: THREE.Color }[] = []
    const palette = ['#f2c94c', '#f29ab2', '#ffffff', '#e66f5c', '#a99be6'].map((hex) => new THREE.Color(hex))
    VILLAGE_HOUSES.forEach((house, houseIndex) => {
      for (let index = 0; index < 5; index += 1) {
        const angle = house.yaw + (index - 2) * 0.32
        result.push({
          x: house.x + Math.sin(angle) * (house.depth * 0.5 + 1.25),
          z: house.z + Math.cos(angle) * (house.depth * 0.5 + 1.25),
          color: palette[(houseIndex + index) % palette.length],
        })
      }
    })
    return result
  }, [])
  useLayoutEffect(() => {
    spots.forEach((spot, index) => {
      DUMMY.position.set(spot.x, 0.2, spot.z)
      DUMMY.rotation.set(0, index, 0)
      DUMMY.scale.setScalar(1)
      DUMMY.updateMatrix()
      petals.current?.setMatrixAt(index, DUMMY.matrix)
      petals.current?.setColorAt(index, spot.color)
    })
    if (petals.current) {
      petals.current.instanceMatrix.needsUpdate = true
      if (petals.current.instanceColor) petals.current.instanceColor.needsUpdate = true
      petals.current.computeBoundingSphere()
    }
  }, [spots])
  if (quality === 'low') return null
  return (
    <instancedMesh ref={petals} args={[undefined, undefined, spots.length]}>
      <icosahedronGeometry args={[0.2, 0]} />
      <meshLambertMaterial flatShading />
    </instancedMesh>
  )
}

/* ───────────────────────────── marcos ───────────────────────────── */

function PrimeCore({ proximity, reducedMotion, eventPhase, winningValue, serverIntensity, serverRingSpeed }: {
  readonly proximity: React.MutableRefObject<number>
  readonly reducedMotion: boolean
  readonly eventPhase: string
  readonly winningValue?: number | null
  readonly serverIntensity: number
  readonly serverRingSpeed: number
}): JSX.Element {
  const spinner = useRef<THREE.Group>(null)
  const orb = useRef<THREE.Mesh<THREE.IcosahedronGeometry, THREE.MeshLambertMaterial>>(null)
  const eventActive = eventPhase === 'revealed'

  useFrame(({ clock }, delta) => {
    const time = clock.elapsedTime
    if (spinner.current && !reducedMotion) spinner.current.rotation.y += delta * (eventActive ? 0.9 : 0.2 * Math.max(0.3, serverRingSpeed))
    if (orb.current) {
      const energy = Math.max(proximity.current, serverIntensity, eventActive ? 1 : 0)
      orb.current.position.y = 3.15 + (reducedMotion ? 0 : Math.sin(time * 1.6) * 0.18)
      orb.current.rotation.y = time * 0.3
      orb.current.material.emissiveIntensity = 0.25 + energy * 0.55
    }
  })

  return (
    <group>
      <mesh position={[0, 0.32, 0]}>
        <cylinderGeometry args={[3.35, 3.55, 0.64, 24]} />
        <Paint color={TOON.stone} />
      </mesh>
      <mesh position={[0, 0.62, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[2.95, 24]} />
        <Paint color={TOON.sea} emissive={TOON.foam} emissiveIntensity={0.12} />
      </mesh>
      <mesh position={[0, 1.2, 0]}>
        <cylinderGeometry args={[0.45, 0.7, 1.3, 8]} />
        <Paint color={TOON.stoneDark} flat />
      </mesh>
      <mesh ref={orb} position={[0, 3.15, 0]}>
        <icosahedronGeometry args={[1.05, 1]} />
        <meshLambertMaterial color={eventActive ? TOON.yellow : '#b7a2e8'} emissive={eventActive ? '#f2b84c' : TOON_ACCENT.core} emissiveIntensity={0.4} flatShading />
      </mesh>
      <group ref={spinner} position={[0, 3.15, 0]}>
        {[1.75, 2.15].map((radius, index) => (
          <mesh key={radius} rotation={[Math.PI / 2 + index * 0.5, index * 0.4, 0]}>
            <torusGeometry args={[radius, 0.06, 6, 48]} />
            <Paint color="#e0b85a" />
          </mesh>
        ))}
        {PRIME_VALUES.map((prime, index) => {
          const angle = (index / PRIME_VALUES.length) * Math.PI * 2
          const radius = index % 2 ? 2.55 : 2.25
          const lit = eventActive && prime === winningValue
          return (
            <group key={prime} position={[Math.cos(angle) * radius, Math.sin(index * 1.7) * 0.5, Math.sin(angle) * radius]}>
              <Billboard follow>
                <mesh position={[0.04, -0.04, -0.01]}>
                  <planeGeometry args={[0.66, 0.5]} />
                  <meshBasicMaterial color={TOON_INK} />
                </mesh>
                <mesh>
                  <planeGeometry args={[0.66, 0.5]} />
                  <meshBasicMaterial color={lit ? TOON.yellow : TOON.paper} />
                </mesh>
                <Text position={[0, 0, 0.01]} fontSize={0.3} color={TOON_INK} anchorX="center" anchorY="middle">{prime}</Text>
              </Billboard>
            </group>
          )
        })}
      </group>
      <Sign title="Núcleo Primo" subtitle="ORDEM EM MOVIMENTO" accent={TOON_ACCENT.core} position={[0, 5.6, 0]} />
    </group>
  )
}

function SpawnPlaza({ eventPhase, winningValue }: { readonly eventPhase: string; readonly winningValue?: number | null }): JSX.Element {
  const sequenceTerms = [2, 3, 5, 7, 11, eventPhase === 'revealed' || eventPhase === 'cooldown' ? (winningValue ?? 13) : '?'] as const
  return (
    <group>
      <mesh position={[0, 0.03, 13]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0, 7.6, 40, 8]} />
        <Paint color={TOON.path} />
      </mesh>
      <mesh position={[0, 0.034, 13]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[7.3, 7.7, 40]} />
        <Paint color={TOON.pathEdge} />
      </mesh>
      {Array.from({ length: 10 }, (_, index) => {
        const angle = index / 10 * Math.PI * 2
        return (
          <mesh key={index} position={[Math.sin(angle) * 5.2, 0.04, 13 + Math.cos(angle) * 5.2]} rotation={[-Math.PI / 2, 0, angle]}>
            <circleGeometry args={[0.55, 6]} />
            <Paint color={index % 2 ? TOON.stone : '#e9d9b8'} />
          </mesh>
        )
      })}
      <group position={[0, 0, 7.9]}>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 3.45, 2.95, -0.12]}>
            <boxGeometry args={[0.24, 5.9, 0.24]} />
            <Paint color={TOON.woodDark} />
          </mesh>
        ))}
        <mesh position={[0, 5.15, -0.14]}>
          <boxGeometry args={[7.2, 1.7, 0.12]} />
          <Paint color={TOON.wood} />
        </mesh>
        <mesh position={[0, 6.12, -0.14]}>
          <boxGeometry args={[7.6, 0.22, 0.32]} />
          <Paint color={TOON.woodDark} />
        </mesh>
        <Bent>
          <group position={[0, 5.15, -0.06]}>
            <Text position={[0, 0.58, 0]} fontSize={0.17} letterSpacing={0.12} color={TOON.paper} anchorX="center">SEQUÊNCIA DO NÚCLEO</Text>
            {sequenceTerms.map((term, index) => {
              const answerRevealed = index === sequenceTerms.length - 1 && term === 13
              return (
                <group key={`${term}-${index}`} position={[(index - 2.5) * 1.1, -0.14, 0]} rotation={[0, 0, (index % 2 ? 1 : -1) * 0.04]}>
                  <mesh>
                    <planeGeometry args={[0.88, 0.76]} />
                    <meshBasicMaterial color={answerRevealed ? TOON.yellow : TOON.paper} />
                  </mesh>
                  <Text position={[0, 0, 0.01]} fontSize={0.36} color={TOON_INK} anchorX="center" anchorY="middle">{term}</Text>
                </group>
              )
            })}
          </group>
        </Bent>
      </group>
      <Sign title="Praça de Spawn" subtitle="PROTOCOLO COOPERATIVO" accent={TOON_ACCENT.spawn} position={[-6.4, 2.6, 15.6]} scale={0.8} />
      {PEDESTALS.map((pedestal) => {
        const selected = winningValue === pedestal.value && eventPhase === 'revealed'
        return (
          <group key={pedestal.value} position={pedestal.position as [number, number, number]}>
            <mesh position={[0, 0.42, 0]}>
              <cylinderGeometry args={[0.62, 0.78, 0.84, 6]} />
              <Paint color={selected ? TOON.yellow : TOON.stone} flat />
            </mesh>
            <mesh position={[0, 0.88, 0]}>
              <cylinderGeometry args={[0.7, 0.7, 0.1, 6]} />
              <Paint color={selected ? '#f6dd8a' : TOON.paper} flat />
            </mesh>
            <Bent>
              <Billboard follow position={[0, 1.55, 0]}>
                <mesh position={[0.05, -0.05, -0.01]}>
                  <circleGeometry args={[0.42, 20]} />
                  <meshBasicMaterial color={TOON_INK} />
                </mesh>
                <mesh>
                  <circleGeometry args={[0.42, 20]} />
                  <meshBasicMaterial color={selected ? TOON.yellow : TOON.paper} />
                </mesh>
                <Text position={[0, 0, 0.01]} fontSize={0.4} color={TOON_INK} anchorX="center" anchorY="middle">{pedestal.value}</Text>
              </Billboard>
            </Bent>
          </group>
        )
      })}
    </group>
  )
}

function PrimeGarden(): JSX.Element {
  const primes = [2, 3, 5, 7, 11, 13]
  return (
    <group position={[-21, 0, -5]}>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0, 5.2, 32, 6]} />
        <Paint color={TOON.grassDark} />
      </mesh>
      <mesh position={[0, 0.25, 0]}>
        <cylinderGeometry args={[2.45, 2.6, 0.5, 16]} />
        <Paint color={TOON.wood} />
      </mesh>
      <mesh position={[0, 0.52, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[2.3, 16]} />
        <Paint color="#6b4d36" />
      </mesh>
      {primes.map((prime, index) => {
        const angle = index / primes.length * Math.PI * 2
        const height = 0.9 + prime * 0.13
        return (
          <group key={prime} position={[Math.cos(angle) * 1.45, 0.5, Math.sin(angle) * 1.45]}>
            <mesh position={[0, height / 2, 0]}>
              <cylinderGeometry args={[0.06, 0.08, height, 5]} />
              <Paint color={TOON.leafDark} />
            </mesh>
            <mesh position={[0, height + 0.2, 0]}>
              <icosahedronGeometry args={[0.34, 0]} />
              <Paint color={['#f29ab2', TOON.yellow, '#ffffff', '#e66f5c', '#a99be6', '#f2a65a'][index]} flat />
            </mesh>
            <Bent>
              <Billboard follow position={[0, height + 0.75, 0]}>
                <Text fontSize={0.3} color={TOON_INK} anchorX="center" outlineWidth={0.03} outlineColor={TOON.paper}>{prime}</Text>
              </Billboard>
            </Bent>
          </group>
        )
      })}
      {Array.from({ length: 14 }, (_, index) => {
        const angle = index / 14 * Math.PI * 2
        return (
          <mesh key={index} position={[Math.cos(angle) * 4.6, 0.38, Math.sin(angle) * 4.6]} rotation={[0, -angle, 0]}>
            <boxGeometry args={[0.12, 0.76, 0.12]} />
            <Paint color={TOON.paper} />
          </mesh>
        )
      })}
      <Sign title="Jardim Primo" subtitle="CRESCIMENTO IRREDUTÍVEL" accent={TOON_ACCENT.garden} position={[0, 4.3, 0]} />
    </group>
  )
}

function FactorTemple({ reducedMotion }: { readonly reducedMotion: boolean }): JSX.Element {
  const stones = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (!stones.current || reducedMotion) return
    stones.current.children.forEach((stone, index) => {
      stone.position.y = 1.15 + Math.sin(clock.elapsedTime * 1.4 + index) * 0.12
      stone.rotation.y = clock.elapsedTime * 0.5 + index
    })
  })
  return (
    <group position={[21, 0, -5]}>
      <mesh position={[0, 0.16, 0]}>
        <boxGeometry args={[7.6, 0.32, 6.3]} />
        <Paint color={TOON.stone} />
      </mesh>
      <mesh position={[0, 0.4, 0]}>
        <boxGeometry args={[6.8, 0.16, 5.5]} />
        <Paint color="#e6dccb" />
      </mesh>
      {[-3, 3].flatMap((x) => [-2.2, 2.2].map((z) => (
        <mesh key={`${x}-${z}`} position={[x, 1.95, z]}>
          <cylinderGeometry args={[0.32, 0.38, 3.1, 8]} />
          <Paint color={TOON.wall} flat />
        </mesh>
      )))}
      <mesh position={[0, 3.62, 0]}>
        <boxGeometry args={[7.5, 0.34, 6]} />
        <Paint color={TOON.wall} />
      </mesh>
      <Roof width={6.6} length={8} height={1.7} color={TOON_ACCENT.temple} y={3.79} ridge="x" />
      <group ref={stones}>
        {[2, 3, 5].map((factor, index) => (
          <group key={factor} position={[(index - 1) * 1.45, 1.15, 0]}>
            <mesh>
              <dodecahedronGeometry args={[0.42, 0]} />
              <Paint color={['#f2a65a', TOON.yellow, '#e66f5c'][index]} flat />
            </mesh>
          </group>
        ))}
      </group>
      <Bent>
        <Billboard follow position={[0, 2.35, 0]}>
          <Text fontSize={0.62} color={TOON_INK} anchorX="center" outlineWidth={0.04} outlineColor={TOON.paper}>30</Text>
          <Text position={[0, -0.55, 0]} fontSize={0.26} color={TOON_INK} anchorX="center" outlineWidth={0.025} outlineColor={TOON.paper}>2 × 3 × 5</Text>
        </Billboard>
      </Bent>
      <Sign title="Templo dos Fatores" subtitle="30 = 2 · 3 · 5" accent={TOON_ACCENT.temple} position={[0, 6.2, 0]} />
    </group>
  )
}

function UlamTower(): JSX.Element {
  const blocks = useMemo(() => Array.from({ length: 30 }, (_, index) => {
    const angle = index * 0.71
    return { index, x: Math.cos(angle) * 2.55, y: 0.55 + index * 0.19, z: Math.sin(angle) * 2.55, prime: [2, 3, 5, 7, 11, 13, 17, 19, 23, 29].includes(index) }
  }), [])
  const primeMesh = useRef<THREE.InstancedMesh>(null)
  const plainMesh = useRef<THREE.InstancedMesh>(null)
  const primeBlocks = blocks.filter((block) => block.prime)
  const plainBlocks = blocks.filter((block) => !block.prime)
  useLayoutEffect(() => {
    const fill = (mesh: THREE.InstancedMesh | null, entries: typeof blocks) => {
      if (!mesh) return
      entries.forEach((block, instance) => {
        DUMMY.position.set(block.x, block.y, block.z)
        DUMMY.rotation.set(0, -block.index * 0.71, 0)
        DUMMY.scale.setScalar(1)
        DUMMY.updateMatrix()
        mesh.setMatrixAt(instance, DUMMY.matrix)
      })
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    }
    fill(primeMesh.current, primeBlocks)
    fill(plainMesh.current, plainBlocks)
  }, [plainBlocks, primeBlocks])
  return (
    <group position={[-18, 0, -24]}>
      <mesh position={[0, 3.2, 0]}>
        <cylinderGeometry args={[2.1, 2.7, 6.4, 12]} />
        <Paint color={TOON.wall} />
      </mesh>
      {[1.6, 3.4, 5.2].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <cylinderGeometry args={[2.2 - y * 0.08, 2.2 - y * 0.08 + 0.05, 0.36, 12]} />
          <Paint color={TOON_ACCENT.tower} />
        </mesh>
      ))}
      <mesh position={[0, 6.7, 0]}>
        <cylinderGeometry args={[1.85, 1.85, 0.6, 12]} />
        <Paint color={TOON.lamp} emissive={TOON.lamp} emissiveIntensity={0.45} />
      </mesh>
      <mesh position={[0, 7.9, 0]}>
        <coneGeometry args={[2.2, 1.8, 12]} />
        <Paint color={TOON_ACCENT.tower} flat />
      </mesh>
      <mesh position={[0, 1.05, 2.66]}>
        <planeGeometry args={[0.95, 1.7]} />
        <Paint color={TOON.woodDark} />
      </mesh>
      <instancedMesh ref={plainMesh} args={[undefined, undefined, plainBlocks.length]}>
        <boxGeometry args={[0.5, 0.14, 0.5]} />
        <Paint color={TOON.stone} />
      </instancedMesh>
      <instancedMesh ref={primeMesh} args={[undefined, undefined, primeBlocks.length]}>
        <boxGeometry args={[0.5, 0.14, 0.5]} />
        <Paint color={TOON_ACCENT.tower} emissive={TOON_ACCENT.tower} emissiveIntensity={0.25} />
      </instancedMesh>
      <Sign title="Torre de Ulam" subtitle="A ESPIRAL OBSERVA" accent={TOON_ACCENT.tower} position={[0, 10, 0]} />
    </group>
  )
}

function CryptoArch(): JSX.Element {
  return (
    <group position={[18, 0, -24]}>
      {[-2.6, 2.6].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 2.25, 0]}>
            <boxGeometry args={[1.15, 4.5, 1.3]} />
            <Paint color={TOON.stone} />
          </mesh>
          {[0.9, 2.2, 3.5].map((y) => (
            <mesh key={y} position={[0, y, 0.66]}>
              <planeGeometry args={[0.7, 0.12]} />
              <Paint color={TOON.stoneDark} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh position={[0, 4.5, 0]}>
        <torusGeometry args={[2.6, 0.55, 8, 20, Math.PI]} />
        <Paint color={TOON.stone} flat />
      </mesh>
      <mesh position={[0, 7.15, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.55, 0.16, 6, 16]} />
        <Paint color={TOON.yellow} />
      </mesh>
      <mesh position={[0, 6.15, 0]}>
        <boxGeometry args={[0.24, 1.4, 0.24]} />
        <Paint color={TOON.yellow} />
      </mesh>
      <Bent>
        <Billboard follow position={[0, 2.5, 0]}>
          <Text fontSize={0.4} color={TOON_INK} anchorX="center" outlineWidth={0.035} outlineColor={TOON.paper}>p × q → n</Text>
        </Billboard>
      </Bent>
      <Sign title="Arco Criptográfico" subtitle="CHAVE PÚBLICA // PORTAL" accent={TOON_ACCENT.arch} position={[0, 8.6, 0]} />
    </group>
  )
}

function Observatory(): JSX.Element {
  return (
    <group position={[0, 0, -35]}>
      <mesh position={[0, 0.8, 0]}>
        <cylinderGeometry args={[3.4, 3.6, 1.6, 20]} />
        <Paint color={TOON.wall} />
      </mesh>
      <mesh position={[0, 1.6, 0]}>
        <sphereGeometry args={[3.3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <Paint color="#e9ecf2" flat />
      </mesh>
      <mesh position={[0, 3.4, 1.4]} rotation={[-0.5, 0, 0]}>
        <boxGeometry args={[1.1, 3.2, 0.2]} />
        <Paint color={TOON_ACCENT.observatory} />
      </mesh>
      <group position={[0, 4.4, 0.6]} rotation={[-0.75, 0, 0]}>
        <mesh>
          <cylinderGeometry args={[0.32, 0.45, 3.2, 10]} />
          <Paint color="#59627a" />
        </mesh>
        <mesh position={[0, 1.6, 0]}>
          <cylinderGeometry args={[0.5, 0.5, 0.2, 12]} />
          <Paint color={TOON.yellow} />
        </mesh>
      </group>
      <mesh position={[0, 1.0, 3.55]}>
        <planeGeometry args={[0.95, 1.6]} />
        <Paint color={TOON.woodDark} />
      </mesh>
      <Sign title="Observatório" subtitle="CONJECTURAS ALÉM DO HORIZONTE" accent={TOON_ACCENT.observatory} position={[0, 7.4, 0]} />
    </group>
  )
}

/** A antiga plataforma do vazio virou um píer de madeira que avança mar adentro. */
function Pier({ reducedMotion }: { readonly reducedMotion: boolean }): JSX.Element {
  const buoy = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (buoy.current && !reducedMotion) buoy.current.position.y = 0.1 + Math.sin(clock.elapsedTime * 1.8) * 0.08
  })
  return (
    <group position={[0, 0, 31]}>
      <mesh position={[0, 0.02, 0.6]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[5.6, 28]} />
        <Paint color={TOON.sea} />
      </mesh>
      <mesh position={[0, 0.025, 0.6]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[5.25, 5.75, 28]} />
        <meshBasicMaterial color={TOON.foam} />
      </mesh>
      <mesh position={[0, 0.022, 0.6]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[5.75, 6.4, 28]} />
        <Paint color={TOON.sand} />
      </mesh>
      <mesh position={[0, -0.06, 0]}>
        <boxGeometry args={[4.6, 0.22, 8.6]} />
        <Paint color={TOON.wood} />
      </mesh>
      {Array.from({ length: 9 }, (_, index) => (
        <mesh key={index} position={[0, 0.04, -4 + index]}>
          <boxGeometry args={[4.62, 0.04, 0.06]} />
          <Paint color={TOON.woodDark} />
        </mesh>
      ))}
      {[-2.15, 2.15].flatMap((x) => [-3.8, -1, 1.8, 4.1].map((z) => (
        <mesh key={`${x}-${z}`} position={[x, -0.2, z]}>
          <cylinderGeometry args={[0.16, 0.16, 1.9, 6]} />
          <Paint color={TOON.woodDark} />
        </mesh>
      )))}
      {[-2.15, 2.15].map((x) => (
        <mesh key={x} position={[x, 0.62, 0.15]}>
          <boxGeometry args={[0.1, 0.08, 8]} />
          <Paint color={TOON.woodDark} />
        </mesh>
      ))}
      <group ref={buoy} position={[3.2, 0.1, 3.4]}>
        <mesh>
          <sphereGeometry args={[0.45, 10, 8]} />
          <Paint color={TOON.red} />
        </mesh>
        <mesh position={[0, 0.1, 0]}>
          <torusGeometry args={[0.42, 0.08, 6, 14]} />
          <Paint color={TOON.paper} />
        </mesh>
      </group>
      <Sign title="Plataforma do Vazio" subtitle="NÃO HÁ FATOR ABAIXO DE ZERO" accent={TOON_ACCENT.void} position={[0, 3.2, 1]} />
    </group>
  )
}

function Secrets({ reducedMotion, discoveredSecrets }: {
  readonly reducedMotion: boolean
  readonly discoveredSecrets: readonly DiscoveryId[]
}): JSX.Element {
  const lanterns = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (!lanterns.current || reducedMotion) return
    lanterns.current.children.forEach((lantern, index) => {
      lantern.position.y = SECRET_POINTS[index].position[1] + Math.sin(clock.elapsedTime * 1.7 + index) * 0.16
      lantern.rotation.y = clock.elapsedTime * 0.6 + index
    })
  })
  return (
    <group ref={lanterns}>
      {SECRET_POINTS.map((secret) => {
        const discovered = discoveredSecrets.includes(secret.id)
        return (
          <group key={secret.id} position={secret.position as [number, number, number]}>
            <mesh>
              <cylinderGeometry args={[0.24, 0.3, 0.55, 6]} />
              <Paint color={discovered ? '#bfe6f2' : TOON.lamp} emissive={discovered ? '#8fd8e8' : '#f6c65b'} emissiveIntensity={0.6} flat />
            </mesh>
            <mesh position={[0, 0.34, 0]}>
              <coneGeometry args={[0.32, 0.22, 6]} />
              <Paint color={TOON_INK} flat />
            </mesh>
            <Bent>
              <Billboard follow position={[0, 0.85, 0]}>
                <Text fontSize={discovered ? 0.2 : 0.3} color={TOON_INK} anchorX="center" outlineWidth={0.03} outlineColor={TOON.paper}>
                  {discovered ? secret.label : '?'}
                </Text>
              </Billboard>
            </Bent>
          </group>
        )
      })}
    </group>
  )
}

/* ───────────────────────────── portais ───────────────────────────── */

function portalFacing(route: PortalRoute): number {
  const realm = REALMS.find((candidate) => candidate.id === route.fromRealm) ?? REALMS[0]
  return Math.atan2(realm.center[0] - route.source[0], realm.center[2] - route.source[2])
}

function portalName(route: PortalRoute): string {
  return route.displayName ?? REALMS.find((realm) => realm.id === route.toRealm)?.name ?? route.label
}

/** Portal desenhado: um portal de madeira com redemoinho de papel colorido. */
function VillageGate({ route, active, reducedMotion, onSelect }: {
  readonly route: PortalRoute
  readonly active: boolean
  readonly reducedMotion: boolean
  readonly onSelect?: (route: PortalRoute) => void
}): JSX.Element {
  const swirl = useRef<THREE.Group>(null)
  useFrame((_, delta) => {
    if (swirl.current && !reducedMotion) swirl.current.rotation.z -= delta * (active ? 1.6 : 0.5)
  })
  return (
    <group
      position={route.source as [number, number, number]}
      rotation={[0, portalFacing(route), 0]}
      onClick={onSelect ? (event) => { event.stopPropagation(); onSelect(route) } : undefined}
    >
      <mesh position={[0, 0.1, 0]}>
        <boxGeometry args={[4.4, 0.2, 1.5]} />
        <Paint color={TOON.stone} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 1.75, 1.75, 0]}>
          <boxGeometry args={[0.36, 3.5, 0.36]} />
          <Paint color={TOON.woodDark} />
        </mesh>
      ))}
      <mesh position={[0, 3.6, 0]}>
        <boxGeometry args={[4.6, 0.34, 0.5]} />
        <Paint color={route.accent} />
      </mesh>
      <mesh position={[0, 3.1, 0]}>
        <boxGeometry args={[3.8, 0.18, 0.3]} />
        <Paint color={TOON.woodDark} />
      </mesh>
      <group ref={swirl} position={[0, 1.6, 0.02]}>
        {[1.3, 0.95, 0.6, 0.28].map((radius, index) => (
          <mesh key={radius} position={[0, 0, index * 0.005]} rotation={[0, 0, index * 0.9]}>
            <circleGeometry args={[radius, 7 + index, 0, Math.PI * 1.55]} />
            <meshBasicMaterial color={index % 2 ? TOON.paper : route.accent} transparent opacity={active ? 0.95 : 0.82} side={THREE.DoubleSide} />
          </mesh>
        ))}
      </group>
      <Sign title={portalName(route)} subtitle={active ? 'APERTE E PARA ENTRAR' : 'EXPEDIÇÃO INDEPENDENTE'} accent={route.accent} position={[0, 5, 0]} scale={0.82} />
    </group>
  )
}

function VillageGates({ activePortalId, reducedMotion, onSelect }: {
  readonly activePortalId?: PortalId | null
  readonly reducedMotion: boolean
  readonly onSelect?: (route: PortalRoute) => void
}): JSX.Element {
  return (
    <group>
      {Object.values(PORTAL_ROUTES).filter((route) => route.fromRealm === 'nexus').map((route) => (
        <VillageGate key={route.id} route={route} active={route.id === activePortalId} reducedMotion={reducedMotion} onSelect={onSelect} />
      ))}
    </group>
  )
}

/* ───────────────────────────── cena ───────────────────────────── */

export default function NexusVillage({
  quality,
  reducedMotion,
  coreProximity,
  eventPhase,
  winningValue,
  eventSuccess,
  serverCoreIntensity,
  serverCoreRingSpeed,
  discoveredSecrets,
  activePortalId,
  onPortalSelect,
}: NexusVillageProps): JSX.Element {
  return (
    <>
      <Atmosphere quality={quality} reducedMotion={reducedMotion} />
      <WindowGlow />
      <Clouds quality={quality} reducedMotion={reducedMotion} />
      <Sea quality={quality} reducedMotion={reducedMotion} />
      <Island />
      <Paths />
      {VILLAGE_HOUSES.map((house, index) => <House key={index} house={house} />)}
      <Trees quality={quality} />
      <Lamps />
      <Campfire reducedMotion={reducedMotion} />
      <Flowers quality={quality} />
      <Birds reducedMotion={reducedMotion} />

      <SpawnPlaza eventPhase={eventPhase} winningValue={winningValue} />
      <PrimeCore
        proximity={coreProximity}
        reducedMotion={reducedMotion}
        eventPhase={eventSuccess === false ? 'idle' : eventPhase}
        winningValue={winningValue}
        serverIntensity={serverCoreIntensity}
        serverRingSpeed={serverCoreRingSpeed}
      />
      <PrimeGarden />
      <FactorTemple reducedMotion={reducedMotion} />
      <UlamTower />
      <CryptoArch />
      <Observatory />
      <Pier reducedMotion={reducedMotion} />
      <Secrets reducedMotion={reducedMotion} discoveredSecrets={discoveredSecrets} />
      <VillageGates activePortalId={activePortalId} reducedMotion={reducedMotion} onSelect={onPortalSelect} />
    </>
  )
}
