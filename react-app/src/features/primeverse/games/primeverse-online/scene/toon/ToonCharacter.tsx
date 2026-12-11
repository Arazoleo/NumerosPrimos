import { useEffect, useMemo, type RefObject } from 'react'
import * as THREE from 'three'

import type { AvatarAppearance, CharacterModel } from '../../shared/protocol'
import { TOON, TOON_INK } from './palette'

/**
 * Os quatro exploradores em versão "bonequinho": cabeça grande com rosto,
 * corpo curto e roupas que contam quem é cada um.
 *
 *   Primo   → astronauta: capuz de capacete com aro, antena e mochila de oxigênio.
 *   Cipher  → decifradora: cabelo com coques, óculos redondos, casaco e cachecol.
 *   Nexo    → ninja: capuz, máscara, faixa na testa com pontas ao vento e faixa na cintura.
 *   Crypton → guardião: elmo com penacho, sobrancelhas firmes, ombreiras e capa.
 *
 * A cor do traje vem de `bodyColor`, o brilho de `accentColor` e os detalhes
 * (aro, cachecol, capa) de `visorColor`. Tom de pele e cor de cabelo saem de um
 * hash do apelido, então cada jogador tem um visual estável em todas as telas.
 * O esqueleto é o mesmo para todos, para o OnlineAvatar animar sem saber o modelo.
 */

export interface ToonRig {
  readonly body: RefObject<THREE.Group>
  readonly head: RefObject<THREE.Group>
  readonly eyes: RefObject<THREE.Group>
  readonly sway: RefObject<THREE.Group>
  readonly cape: RefObject<THREE.Group>
  readonly leftArm: RefObject<THREE.Group>
  readonly rightArm: RefObject<THREE.Group>
  readonly leftLeg: RefObject<THREE.Group>
  readonly rightLeg: RefObject<THREE.Group>
  readonly leftFoot: RefObject<THREE.Mesh>
  readonly rightFoot: RefObject<THREE.Mesh>
  readonly core: RefObject<THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>>
}

/* Alturas do esqueleto (pés em y = 0). */
export const TOON_HIP_Y = 0.74
export const TOON_SHOULDER_Y = 1.27
export const TOON_NECK_Y = 1.36
/** Topo aproximado da cabeça; plaquinhas e balões ficam acima disso. */
export const TOON_HEAD_TOP = 2.45

const SKIN_TONES = ['#f7d7bf', '#eebc96', '#d29a72', '#a8704f', '#7a4b35'] as const
const HAIR_COLORS = ['#2f2630', '#5b3a2c', '#b8673a', '#e6c46f', '#3a3f66', '#c96f8f'] as const

export function hashNickname(nickname: string): number {
  let hash = 2166136261
  for (const char of nickname) {
    hash ^= char.codePointAt(0) ?? 0
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export function toonTones(nickname: string): { skin: string; hair: string; seed: number } {
  const hash = hashNickname(nickname.trim().toLowerCase() || 'explorador')
  return {
    skin: SKIN_TONES[hash % SKIN_TONES.length],
    hair: HAIR_COLORS[(hash >>> 8) % HAIR_COLORS.length],
    seed: ((hash >>> 16) % 1000) / 1000,
  }
}

/* ───────────── geometria compartilhada por todos os avatares ───────────── */

const SPHERE = new THREE.SphereGeometry(1, 20, 14)
const TOP_CAP = new THREE.SphereGeometry(1, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.58)
const HEMISPHERE = new THREE.SphereGeometry(1, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2)
const BOTTOM_CAP = new THREE.SphereGeometry(1, 22, 8, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.44)
const TORSO = new THREE.LatheGeometry(
  [
    [0, 0], [0.33, 0.02], [0.4, 0.16], [0.4, 0.38], [0.34, 0.6], [0.22, 0.74], [0, 0.78],
  ].map(([x, y]) => new THREE.Vector2(x, y)),
  20,
)
const ARM = new THREE.CapsuleGeometry(0.1, 0.3, 4, 10)
const LEG = new THREE.CapsuleGeometry(0.125, 0.3, 4, 10)
const RIM = new THREE.TorusGeometry(1, 0.13, 8, 32)
const THIN_RING = new THREE.TorusGeometry(1, 0.16, 6, 24)
const SMILE = new THREE.TorusGeometry(0.055, 0.016, 6, 12, Math.PI)
const SKIRT = new THREE.CylinderGeometry(0.36, 0.5, 0.42, 20)
const CAPE = new THREE.CylinderGeometry(0.44, 0.62, 1.02, 18, 1, true, Math.PI - 1.15, 2.3)
const BOX = new THREE.BoxGeometry(1, 1, 1)
const ROD = new THREE.CylinderGeometry(1, 1, 1, 8)

type Vec3 = [number, number, number]

interface Palette {
  readonly outfit: THREE.MeshLambertMaterial
  readonly outfitDark: THREE.MeshLambertMaterial
  readonly trim: THREE.MeshLambertMaterial
  readonly skin: THREE.MeshLambertMaterial
  readonly hair: THREE.MeshLambertMaterial
  readonly ink: THREE.MeshLambertMaterial
  readonly white: THREE.MeshBasicMaterial
  readonly blush: THREE.MeshLambertMaterial
  readonly shoe: THREE.MeshLambertMaterial
  readonly core: THREE.MeshLambertMaterial
  readonly accent: THREE.MeshLambertMaterial
  readonly cape: THREE.MeshLambertMaterial
}

function usePalette(appearance: AvatarAppearance, skin: string, hair: string): Palette {
  const { bodyColor, accentColor, visorColor } = appearance
  const palette = useMemo<Palette>(() => {
    // As cores do protocolo são vivas para o HUD; no mundo de papel elas ficam um tom mais calmo.
    const paper = new THREE.Color(TOON.paper)
    const outfit = new THREE.Color(bodyColor).lerp(paper, 0.14)
    const outfitDark = outfit.clone().multiplyScalar(0.62)
    const trim = new THREE.Color(visorColor).lerp(paper, 0.3)
    const lambert = (color: THREE.ColorRepresentation, side: THREE.Side = THREE.FrontSide) => (
      new THREE.MeshLambertMaterial({ color, side })
    )
    return {
      outfit: lambert(outfit),
      outfitDark: lambert(outfitDark),
      trim: lambert(trim),
      skin: lambert(skin),
      hair: lambert(hair),
      ink: lambert(TOON_INK),
      white: new THREE.MeshBasicMaterial({ color: '#fffdf6' }),
      blush: lambert('#f29b93'),
      shoe: lambert('#3a3644'),
      core: new THREE.MeshLambertMaterial({ color: accentColor, emissive: accentColor, emissiveIntensity: 0.5 }),
      accent: lambert(new THREE.Color(accentColor).lerp(paper, 0.1)),
      cape: lambert(trim.clone().multiplyScalar(0.85), THREE.DoubleSide),
    }
  }, [bodyColor, accentColor, visorColor, skin, hair])

  useEffect(() => () => {
    Object.values(palette).forEach((material: THREE.Material) => material.dispose())
  }, [palette])

  return palette
}

function Part({ geometry = SPHERE, material, position, scale, rotation }: {
  readonly geometry?: THREE.BufferGeometry
  readonly material: THREE.Material
  readonly position?: Vec3
  readonly scale?: Vec3 | number
  readonly rotation?: Vec3
}): JSX.Element {
  return <mesh geometry={geometry} material={material} position={position} scale={scale} rotation={rotation} castShadow />
}

/** Gema de energia; a escala fica no grupo para o OnlineAvatar poder pulsar a malha (escala 1 = tamanho base). */
function CoreGem({ p, rig, position, scale }: {
  readonly p: Palette
  readonly rig: ToonRig
  readonly position: Vec3
  readonly scale: Vec3 | number
}): JSX.Element {
  return (
    <group position={position} scale={scale}>
      <mesh ref={rig.core} geometry={SPHERE} material={p.core} />
    </group>
  )
}

/* ───────────────────────────── rosto ───────────────────────────── */

function Face({ p, rig, mouth, cheeks, brows }: {
  readonly p: Palette
  readonly rig: ToonRig
  readonly mouth: boolean
  readonly cheeks: boolean
  readonly brows?: 'firm' | 'soft'
}): JSX.Element {
  return (
    <>
      <group ref={rig.eyes}>
        {[-1, 1].map((side) => (
          <group key={side} position={[side * 0.17, 0, 0.455]}>
            <Part material={p.ink} scale={[0.064, 0.088, 0.04]} />
            <mesh geometry={SPHERE} material={p.white} position={[0.022, 0.032, 0.03]} scale={0.022} />
          </group>
        ))}
      </group>
      {cheeks && [-1, 1].map((side) => (
        <Part key={side} material={p.blush} position={[side * 0.29, -0.12, 0.385]} scale={[0.07, 0.042, 0.03]} />
      ))}
      {mouth && <Part geometry={SMILE} material={p.ink} position={[0, -0.13, 0.468]} rotation={[0, 0, Math.PI]} scale={1} />}
      {brows && [-1, 1].map((side) => (
        <Part
          key={side}
          geometry={BOX}
          material={brows === 'firm' ? p.ink : p.hair}
          position={[side * 0.17, 0.135, 0.46]}
          rotation={[0, 0, brows === 'firm' ? side * -0.32 : side * 0.12]}
          scale={[0.13, 0.03, 0.03]}
        />
      ))}
    </>
  )
}

/* ───────────────────────────── modelos ───────────────────────────── */

interface ModelProps {
  readonly p: Palette
  readonly rig: ToonRig
}

function PrimoHead({ p, rig }: ModelProps): JSX.Element {
  return (
    <>
      <Part material={p.skin} scale={[0.52, 0.49, 0.5]} />
      <Face p={p} rig={rig} mouth cheeks />
      {/* capuz do traje: casca de trás + aro na frente, o rosto aparece pela abertura */}
      <Part geometry={HEMISPHERE} material={p.outfit} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.02]} scale={0.6} />
      <Part geometry={RIM} material={p.trim} position={[0, 0, 0.05]} scale={0.585} />
      <group ref={rig.sway} position={[0, 0.58, -0.05]}>
        <Part geometry={ROD} material={p.ink} position={[0, 0.12, 0]} scale={[0.022, 0.24, 0.022]} />
        <CoreGem p={p} rig={rig} position={[0, 0.27, 0]} scale={0.075} />
      </group>
    </>
  )
}

function PrimoBody({ p }: ModelProps): JSX.Element {
  return (
    <>
      {/* mochila de oxigênio com dois cilindros */}
      <Part material={p.trim} position={[0, 1.05, -0.36]} scale={[0.3, 0.34, 0.15]} />
      {[-1, 1].map((side) => (
        <Part key={side} geometry={ROD} material={p.outfitDark} position={[side * 0.13, 1.08, -0.47]} scale={[0.08, 0.42, 0.08]} />
      ))}
      {/* painel do peito */}
      <Part material={p.trim} position={[0, 1.1, 0.36]} scale={[0.15, 0.13, 0.05]} />
      <Part geometry={THIN_RING} material={p.ink} position={[0, 0.66, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.36, 0.36, 0.3]} />
    </>
  )
}

function CipherHead({ p, rig }: ModelProps): JSX.Element {
  return (
    <>
      <Part material={p.skin} scale={[0.52, 0.49, 0.5]} />
      <Face p={p} rig={rig} mouth cheeks brows="soft" />
      {/* cabelo: calota inclinada para trás, franja e dois coques */}
      <Part geometry={TOP_CAP} material={p.hair} rotation={[-0.5, 0, 0]} position={[0, 0.03, -0.02]} scale={[0.56, 0.54, 0.56]} />
      {/* cabelo chanel atrás, até a nuca */}
      <Part material={p.hair} position={[0, -0.06, -0.17]} scale={[0.53, 0.44, 0.42]} />
      {[-0.22, 0, 0.22].map((x) => (
        <Part key={x} material={p.hair} position={[x, 0.3, 0.37 - Math.abs(x) * 0.25]} rotation={[0.4, 0, x * -1.4]} scale={[0.17, 0.1, 0.1]} />
      ))}
      <group ref={rig.sway}>
        {[-1, 1].map((side) => (
          <Part key={side} material={p.hair} position={[side * 0.42, 0.42, -0.06]} scale={0.18} />
        ))}
      </group>
      {/* óculos redondos */}
      {[-1, 1].map((side) => (
        <Part key={side} geometry={THIN_RING} material={p.ink} position={[side * 0.17, 0, 0.5]} scale={[0.1, 0.1, 0.1]} />
      ))}
      <Part geometry={BOX} material={p.ink} position={[0, 0.01, 0.52]} scale={[0.1, 0.022, 0.022]} />
    </>
  )
}

function CipherBody({ p, rig }: ModelProps): JSX.Element {
  return (
    <>
      <Part geometry={SKIRT} material={p.outfit} position={[0, 0.8, 0]} />
      <Part geometry={THIN_RING} material={p.trim} position={[0, 1.34, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.24, 0.24, 0.5]} />
      <Part material={p.trim} position={[0.13, 1.14, 0.3]} rotation={[0.25, 0, -0.15]} scale={[0.06, 0.2, 0.04]} />
      <CoreGem p={p} rig={rig} position={[-0.17, 1.12, 0.33]} scale={[0.07, 0.07, 0.035]} />
      {[0.98, 0.84].map((y) => (
        <Part key={y} material={p.ink} position={[0, y, 0.395]} scale={[0.03, 0.03, 0.02]} />
      ))}
    </>
  )
}

function NexoHead({ p, rig }: ModelProps): JSX.Element {
  return (
    <>
      <Part material={p.skin} scale={[0.52, 0.49, 0.5]} />
      <Face p={p} rig={rig} mouth={false} cheeks={false} brows="firm" />
      {/* capuz deixa só a faixa dos olhos à mostra; a máscara cobre o resto */}
      <Part geometry={TOP_CAP} material={p.outfitDark} rotation={[-0.45, 0, 0]} scale={0.565} />
      <Part geometry={BOTTOM_CAP} material={p.outfitDark} scale={0.54} />
      <Part geometry={THIN_RING} material={p.accent} position={[0, 0.2, -0.02]} rotation={[Math.PI / 2 - 0.35, 0, 0]} scale={[0.56, 0.56, 0.4]} />
      <group ref={rig.sway} position={[0, 0.24, -0.5]}>
        {[-1, 1].map((side) => (
          <Part key={side} geometry={BOX} material={p.accent} position={[side * 0.07, -0.18, -0.04]} rotation={[0.35, 0, side * 0.28]} scale={[0.08, 0.38, 0.025]} />
        ))}
      </group>
    </>
  )
}

function NexoBody({ p, rig }: ModelProps): JSX.Element {
  return (
    <>
      <Part geometry={THIN_RING} material={p.accent} position={[0, 0.9, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.41, 0.41, 0.45]} />
      <Part material={p.accent} position={[0.24, 0.84, 0.3]} rotation={[0.2, 0, -0.5]} scale={[0.05, 0.16, 0.03]} />
      {/* gola cruzada do quimono */}
      <Part geometry={BOX} material={p.outfitDark} position={[0.06, 1.14, 0.355]} rotation={[0.2, 0, 0.6]} scale={[0.07, 0.4, 0.03]} />
      <CoreGem p={p} rig={rig} position={[0, 0.9, 0.42]} scale={[0.06, 0.06, 0.03]} />
    </>
  )
}

function CryptonHead({ p, rig }: ModelProps): JSX.Element {
  return (
    <>
      <Part material={p.skin} scale={[0.52, 0.49, 0.5]} />
      <Face p={p} rig={rig} mouth cheeks brows="firm" />
      {/* elmo: meia esfera, aba dourada e protetor de nariz */}
      <Part geometry={HEMISPHERE} material={p.outfit} position={[0, 0.06, 0]} scale={[0.57, 0.55, 0.57]} />
      <Part geometry={THIN_RING} material={p.trim} position={[0, 0.07, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.57, 0.57, 0.45]} />
      <Part geometry={BOX} material={p.trim} position={[0, 0.17, 0.53]} scale={[0.06, 0.2, 0.04]} />
      <group ref={rig.sway} position={[0, 0.56, 0]}>
        <Part material={p.accent} position={[0, 0.1, -0.08]} rotation={[-0.25, 0, 0]} scale={[0.07, 0.2, 0.36]} />
      </group>
    </>
  )
}

function CryptonBody({ p, rig }: ModelProps): JSX.Element {
  return (
    <>
      {[-1, 1].map((side) => (
        <Part key={side} material={p.trim} position={[side * 0.36, 1.3, 0]} scale={[0.18, 0.12, 0.18]} />
      ))}
      <group ref={rig.cape} position={[0, 1.36, 0]}>
        <Part geometry={CAPE} material={p.cape} position={[0, -0.5, 0]} />
      </group>
      {/* brasão com fechadura no peito */}
      <Part material={p.trim} position={[0, 1.08, 0.37]} scale={[0.13, 0.15, 0.05]} />
      <CoreGem p={p} rig={rig} position={[0, 1.1, 0.41]} scale={[0.04, 0.04, 0.02]} />
      <Part geometry={BOX} material={p.ink} position={[0, 1.04, 0.41]} scale={[0.025, 0.06, 0.02]} />
      <Part geometry={THIN_RING} material={p.trim} position={[0, 0.7, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.37, 0.37, 0.3]} />
    </>
  )
}

const HEADS: Record<CharacterModel, (props: ModelProps) => JSX.Element> = {
  primo: PrimoHead,
  cipher: CipherHead,
  nexo: NexoHead,
  crypton: CryptonHead,
}
const BODIES: Record<CharacterModel, (props: ModelProps) => JSX.Element> = {
  primo: PrimoBody,
  cipher: CipherBody,
  nexo: NexoBody,
  crypton: CryptonBody,
}

/* ───────────────────────────── esqueleto ───────────────────────────── */

interface ToonCharacterProps {
  readonly rig: ToonRig
  readonly appearance: AvatarAppearance
  readonly nickname: string
  readonly initialScale?: number
  /** Pele e cabelo fixos (moradores do Nexus); sem isso, saem do hash do apelido. */
  readonly tones?: { readonly skin: string; readonly hair: string }
}

export default function ToonCharacter({ rig, appearance, nickname, initialScale = 1, tones }: ToonCharacterProps): JSX.Element {
  const model = appearance.characterModel ?? 'primo'
  const fromName = useMemo(() => toonTones(nickname), [nickname])
  const skin = tones?.skin ?? fromName.skin
  const hair = tones?.hair ?? fromName.hair
  const p = usePalette(appearance, skin, hair)
  const Head = HEADS[model]
  const Body = BODIES[model]
  const gloves = model === 'primo' ? p.trim : model === 'nexo' ? p.outfitDark : model === 'crypton' ? p.trim : p.skin
  const boots = model === 'primo' ? p.trim : p.shoe
  const sleeves = p.outfit
  const legs = model === 'primo' ? p.outfit : p.outfitDark

  return (
    <group ref={rig.body} scale={initialScale}>
      <Part geometry={TORSO} material={p.outfit} position={[0, 0.6, 0]} />
      <Body p={p} rig={rig} />

      <group ref={rig.head} position={[0, TOON_NECK_Y, 0]}>
        <group position={[0, 0.5, 0]}>
          <Head p={p} rig={rig} />
        </group>
      </group>

      {[-1, 1].map((side) => (
        <group key={side} ref={side < 0 ? rig.leftArm : rig.rightArm} position={[side * 0.4, TOON_SHOULDER_Y, 0]}>
          <Part geometry={ARM} material={sleeves} position={[0, -0.24, 0]} />
          <Part material={gloves} position={[0, -0.5, 0]} scale={0.12} />
        </group>
      ))}

      {[-1, 1].map((side) => (
        <group key={side} ref={side < 0 ? rig.leftLeg : rig.rightLeg} position={[side * 0.19, TOON_HIP_Y, 0]}>
          <Part geometry={LEG} material={legs} position={[0, -0.32, 0]} />
          <mesh
            ref={side < 0 ? rig.leftFoot : rig.rightFoot}
            geometry={SPHERE}
            material={boots}
            position={[0, -0.62, 0.06]}
            scale={[0.16, 0.12, 0.24]}
            castShadow
          />
        </group>
      ))}
    </group>
  )
}
