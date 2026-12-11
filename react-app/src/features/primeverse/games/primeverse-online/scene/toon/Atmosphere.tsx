import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'

import type { QualityLevel } from '../../../../graphics/useQualitySettings'
import { createAtmosphere, sampleAtmosphere, urlAtmosphereOverrides } from '../../atmosphere'
import { VILLAGE_TREES } from '../../world'

/**
 * Céu, luz, névoa, chuva e vagalumes do Nexus, guiados pelo relógio do mundo.
 *
 * `ATMOSPHERE` é preenchido uma vez por quadro (prioridade -3, antes de tudo)
 * e lido pelos outros componentes da cena: postes, janelas, fogueira, nuvens e
 * moradores. Assim só existe uma fonte de verdade para "que horas são" e
 * "está chovendo".
 */
export const ATMOSPHERE = createAtmosphere()

const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

// Gradiente em três faixas + disco do sol (ou da lua) + estrelas que piscam.
const SKY_FRAGMENT = /* glsl */ `
uniform vec3 uHigh;
uniform vec3 uMid;
uniform vec3 uLow;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunUp;
uniform float uStars;
uniform float uCloud;
uniform float uTime;
varying vec3 vDir;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

void main() {
  vec3 dir = normalize(vDir);
  float h = dir.y;
  vec3 color = mix(uLow, uMid, smoothstep(-0.05, 0.22, h));
  color = mix(color, uHigh, smoothstep(0.35, 0.95, h));

  // Sol de dia, lua à noite: o disco fica do lado de onde vem a luz.
  float facing = dot(dir, normalize(uSunDir));
  float disc = smoothstep(0.9965, 0.9975, facing);
  float halo = smoothstep(0.93, 1.0, facing) * 0.35;
  vec3 sunTint = mix(vec3(0.93, 0.95, 1.0), uSunColor, uSunUp);
  float visible = 1.0 - uCloud * 0.85;
  color = mix(color, sunTint, (halo + disc) * visible);
  // Lua com uma "mordida" para virar crescente.
  if (uSunUp < 0.5) {
    vec3 bite = normalize(uSunDir + vec3(0.035, 0.02, 0.0));
    float biteDisc = smoothstep(0.9968, 0.9978, dot(dir, bite));
    color = mix(color, mix(uMid, uHigh, 0.5), biteDisc * disc * visible * 0.92);
  }

  if (uStars > 0.01 && h > 0.0) {
    vec3 cell = floor(dir * 140.0);
    float star = hash(cell);
    float sparkle = 0.6 + 0.4 * sin(uTime * (1.5 + star * 3.0) + star * 40.0);
    float on = step(0.985, star) * smoothstep(0.02, 0.3, h);
    color += vec3(1.0, 0.97, 0.88) * on * sparkle * uStars * (1.0 - uCloud);
  }
  gl_FragColor = vec4(color, 1.0);
}
`

function Sky(): JSX.Element {
  const dome = useRef<THREE.Mesh>(null)
  const { camera } = useThree()
  const material = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uHigh: { value: new THREE.Color() },
      uMid: { value: new THREE.Color() },
      uLow: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color() },
      uSunUp: { value: 1 },
      uStars: { value: 0 },
      uCloud: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: SKY_VERTEX,
    fragmentShader: SKY_FRAGMENT,
  }), [])
  useEffect(() => () => material.dispose(), [material])
  useFrame(({ clock }) => {
    dome.current?.position.copy(camera.position)
    const u = material.uniforms
    ;(u.uHigh.value as THREE.Color).copy(ATMOSPHERE.skyHigh)
    ;(u.uMid.value as THREE.Color).copy(ATMOSPHERE.skyMid)
    ;(u.uLow.value as THREE.Color).copy(ATMOSPHERE.skyLow)
    ;(u.uSunDir.value as THREE.Vector3).copy(ATMOSPHERE.sunDirection)
    ;(u.uSunColor.value as THREE.Color).copy(ATMOSPHERE.sunColor)
    u.uSunUp.value = ATMOSPHERE.sunHeight > 0 ? 1 : 0
    u.uStars.value = Math.max(0, ATMOSPHERE.night * 1.15 - 0.15)
    u.uCloud.value = ATMOSPHERE.cloud
    u.uTime.value = clock.elapsedTime
  })
  return (
    <mesh ref={dome} userData={{ flat: true }} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[120, 32, 20]} />
      <primitive object={material} attach="material" />
    </mesh>
  )
}

function Lighting(): JSX.Element {
  const hemi = useRef<THREE.HemisphereLight>(null)
  const ambient = useRef<THREE.AmbientLight>(null)
  const sun = useRef<THREE.DirectionalLight>(null)
  const fill = useRef<THREE.DirectionalLight>(null)
  useFrame(() => {
    if (hemi.current) {
      hemi.current.color.copy(ATMOSPHERE.hemiSky)
      hemi.current.groundColor.copy(ATMOSPHERE.hemiGround)
      hemi.current.intensity = ATMOSPHERE.hemiIntensity
    }
    if (ambient.current) ambient.current.intensity = ATMOSPHERE.ambient
    if (sun.current) {
      sun.current.color.copy(ATMOSPHERE.sunColor)
      sun.current.intensity = ATMOSPHERE.sunIntensity
      sun.current.position.copy(ATMOSPHERE.sunDirection).multiplyScalar(40)
    }
    if (fill.current) fill.current.intensity = 0.35 * (1 - ATMOSPHERE.night * 0.6)
  })
  return (
    <>
      <hemisphereLight ref={hemi} args={['#fff4dc', '#7fb7a6', 1.15]} />
      <ambientLight ref={ambient} intensity={0.28} color="#ffffff" />
      <directionalLight ref={sun} position={[18, 34, 12]} intensity={1.9} color="#fff1d6" />
      <directionalLight ref={fill} position={[-20, 12, -18]} intensity={0.35} color="#bfe6ff" />
    </>
  )
}

/** Fundo e névoa da cena acompanham a hora e o clima. */
function SkyAndFog({ quality }: { readonly quality: QualityLevel }): null {
  const { scene } = useThree()
  const background = useMemo(() => new THREE.Color(), [])
  const fog = useMemo(() => new THREE.Fog('#a3ddd3', 46, 128), [])
  useEffect(() => {
    const previousBackground = scene.background
    const previousFog = scene.fog
    scene.background = background
    scene.fog = fog
    return () => {
      scene.background = previousBackground
      scene.fog = previousFog
    }
  }, [scene, background, fog])
  useFrame(() => {
    background.copy(ATMOSPHERE.skyMid)
    fog.color.copy(ATMOSPHERE.fog)
    const scale = quality === 'low' ? 0.72 : 1
    fog.near = ATMOSPHERE.fogNear * scale
    fog.far = ATMOSPHERE.fogFar * scale
  })
  return null
}

const RAIN_VERTEX = /* glsl */ `
attribute vec3 seed;
attribute float corner;
uniform vec3 uCenter;
uniform float uTime;
uniform float uRain;
varying float vAlpha;
const vec3 BOX = vec3(36.0, 22.0, 36.0);
void main() {
  vec3 p = seed * BOX;
  p.y = mod(p.y - uTime * 17.0 * (0.85 + seed.x * 0.3), BOX.y);
  p.x = mod(p.x - uCenter.x + uTime * 1.6, BOX.x);
  p.z = mod(p.z - uCenter.z, BOX.z);
  p -= vec3(BOX.x, 0.0, BOX.z) * 0.5;
  p.x += uCenter.x;
  p.z += uCenter.z;
  p.y += uCenter.y - 6.0;
  // A ponta de cima de cada gota fica um pouco atrás, para o risco inclinar com o vento.
  float top = corner;
  p += vec3(-0.12, 0.62, 0.0) * top;
  // Só uma parte das gotas aparece quando a chuva é fraca.
  vAlpha = step(seed.y, uRain) * (0.5 + 0.35 * top);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`

const RAIN_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
varying float vAlpha;
void main() {
  if (vAlpha <= 0.001) discard;
  gl_FragColor = vec4(uColor, vAlpha);
}
`

function Rain({ quality }: { readonly quality: QualityLevel }): JSX.Element {
  const lines = useRef<THREE.LineSegments>(null)
  const { camera } = useThree()
  const count = quality === 'high' ? 1800 : quality === 'medium' ? 1100 : 600
  const geometry = useMemo(() => {
    const positions = new Float32Array(count * 2 * 3)
    const seeds = new Float32Array(count * 2 * 3)
    const corners = new Float32Array(count * 2)
    let state = 991
    const random = () => {
      state = (state * 16807) % 2147483647
      return state / 2147483647
    }
    for (let index = 0; index < count; index += 1) {
      const sx = random()
      const sy = random()
      const sz = random()
      seeds.set([sx, sy, sz, sx, sy, sz], index * 6)
      corners.set([0, 1], index * 2)
    }
    const built = new THREE.BufferGeometry()
    built.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    built.setAttribute('seed', new THREE.BufferAttribute(seeds, 3))
    built.setAttribute('corner', new THREE.BufferAttribute(corners, 1))
    return built
  }, [count])
  const material = useMemo(() => new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uCenter: { value: new THREE.Vector3() },
      uTime: { value: 0 },
      uRain: { value: 0 },
      uColor: { value: new THREE.Color('#e6f2ff') },
    },
    vertexShader: RAIN_VERTEX,
    fragmentShader: RAIN_FRAGMENT,
  }), [])
  useEffect(() => () => {
    geometry.dispose()
    material.dispose()
  }, [geometry, material])
  useFrame(({ clock }) => {
    const visible = ATMOSPHERE.rain > 0.01
    if (lines.current) lines.current.visible = visible
    if (!visible) return
    material.uniforms.uTime.value = clock.elapsedTime
    material.uniforms.uRain.value = ATMOSPHERE.rain
    ;(material.uniforms.uCenter.value as THREE.Vector3).copy(camera.position)
    ;(material.uniforms.uColor.value as THREE.Color).set(ATMOSPHERE.night > 0.5 ? '#a9bde6' : '#5f84ad')
  })
  return <lineSegments ref={lines} geometry={geometry} material={material} userData={{ flat: true }} frustumCulled={false} renderOrder={5} />
}

/** Bolinha macia usada pelos vagalumes, pelo brilho dos postes e pelas brasas. */
export function useGlowTexture(): THREE.Texture {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 64
    canvas.height = 64
    const context = canvas.getContext('2d')
    if (context) {
      const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32)
      gradient.addColorStop(0, 'rgba(255,255,255,1)')
      gradient.addColorStop(0.35, 'rgba(255,255,255,0.55)')
      gradient.addColorStop(1, 'rgba(255,255,255,0)')
      context.fillStyle = gradient
      context.fillRect(0, 0, 64, 64)
    }
    const built = new THREE.CanvasTexture(canvas)
    built.colorSpace = THREE.SRGBColorSpace
    return built
  }, [])
  useEffect(() => () => texture.dispose(), [texture])
  return texture
}

function Fireflies({ reducedMotion }: { readonly reducedMotion: boolean }): JSX.Element {
  const points = useRef<THREE.Points>(null)
  const glow = useGlowTexture()
  // Vagalumes em volta das árvores perto do Jardim e da fogueira.
  const anchors = useMemo(() => {
    const trees = VILLAGE_TREES.filter((_, index) => index % 2 === 0).slice(0, 18)
    return trees.flatMap((tree, index) => [0, 1].map((k) => ({
      x: tree.x + Math.sin(index * 2.3 + k) * 1.6,
      z: tree.z + Math.cos(index * 1.7 + k) * 1.6,
      phase: index * 1.3 + k * 2.1,
    })))
  }, [])
  const geometry = useMemo(() => {
    const built = new THREE.BufferGeometry()
    built.setAttribute('position', new THREE.BufferAttribute(new Float32Array(anchors.length * 3), 3))
    return built
  }, [anchors])
  const material = useMemo(() => new THREE.PointsMaterial({
    map: glow,
    color: '#f6ff8a',
    size: 0.55,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0,
  }), [glow])
  useEffect(() => () => {
    geometry.dispose()
    material.dispose()
  }, [geometry, material])
  useFrame(({ clock }) => {
    const amount = ATMOSPHERE.night * (1 - ATMOSPHERE.rain)
    if (points.current) points.current.visible = amount > 0.02
    if (amount <= 0.02) return
    material.opacity = amount
    const time = reducedMotion ? 0 : clock.elapsedTime
    const attribute = geometry.getAttribute('position') as THREE.BufferAttribute
    anchors.forEach((anchor, index) => {
      attribute.setXYZ(
        index,
        anchor.x + Math.sin(time * 0.6 + anchor.phase) * 1.1,
        0.9 + Math.sin(time * 1.1 + anchor.phase * 2) * 0.45,
        anchor.z + Math.cos(time * 0.5 + anchor.phase) * 1.1,
      )
    })
    attribute.needsUpdate = true
  })
  return <points ref={points} geometry={geometry} material={material} frustumCulled={false} />
}

/** Calcula a atmosfera do quadro antes de qualquer outro componente ler `ATMOSPHERE`. */
function Clock(): null {
  useFrame(() => {
    sampleAtmosphere(Date.now(), urlAtmosphereOverrides(), ATMOSPHERE)
  }, -3)
  return null
}

export default function Atmosphere({ quality, reducedMotion }: {
  readonly quality: QualityLevel
  readonly reducedMotion: boolean
}): JSX.Element {
  // Primeiro quadro já com a hora certa, sem piscar o céu de dia.
  useMemo(() => sampleAtmosphere(Date.now(), urlAtmosphereOverrides(), ATMOSPHERE), [])
  return (
    <>
      <Clock />
      <SkyAndFog quality={quality} />
      <Lighting />
      <Sky />
      <Rain quality={quality} />
      <Fireflies reducedMotion={reducedMotion} />
    </>
  )
}
