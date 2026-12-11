import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'

import { TOON_INK } from './palette'

/**
 * Passada única de pós-processamento que dá a cara de desenho:
 *  - contorno de nanquim (bordas por profundidade inversa + por cor),
 *    com um tremido leve que muda poucas vezes por segundo, como traço à mão;
 *  - luz em faixas (cel shading) preservando o matiz;
 *  - grão de papel.
 * A profundidade inversa (1/z) é linear em tela num plano, então o chão não
 * vira um mar de riscos: só silhuetas e quinas de verdade ganham traço.
 */

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

const FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 uResolution;
uniform float uNear;
uniform float uFar;
uniform float uTime;
uniform float uLine;
uniform float uWobble;
uniform vec3 uInk;
varying vec2 vUv;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float viewZ(vec2 uv) {
  float z = texture2D(tDepth, uv).x;
  float ndc = z * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / (uFar + uNear - ndc * (uFar - uNear));
}

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

vec3 toSrgb(vec3 linear) {
  // Curva suave que segura o branco antes de estourar, e depois gama.
  vec3 soft = linear / (1.0 + linear * 0.18);
  return pow(clamp(soft * 1.12, 0.0, 1.0), vec3(1.0 / 2.2));
}

void main() {
  vec2 px = uLine / uResolution;
  float tick = floor(uTime * 5.0);
  vec2 cell = floor(vUv * uResolution / 7.0);
  vec2 wobble = (vec2(hash(cell + tick), hash(cell.yx - tick)) - 0.5) * px * uWobble;
  vec2 uv = vUv + wobble;

  float rawDepth = texture2D(tDepth, uv).x;
  float z = viewZ(uv);
  float inv = 1.0 / z;
  float invL = 1.0 / viewZ(uv - vec2(px.x, 0.0));
  float invR = 1.0 / viewZ(uv + vec2(px.x, 0.0));
  float invD = 1.0 / viewZ(uv - vec2(0.0, px.y));
  float invU = 1.0 / viewZ(uv + vec2(0.0, px.y));
  float depthEdge = abs(invL + invR + invD + invU - 4.0 * inv) / inv;
  depthEdge = rawDepth >= 0.99999 ? 0.0 : depthEdge;

  vec3 base = toSrgb(texture2D(tColor, vUv).rgb);
  float lc = luma(base);
  float l1 = luma(toSrgb(texture2D(tColor, uv - vec2(px.x, 0.0)).rgb));
  float l2 = luma(toSrgb(texture2D(tColor, uv + vec2(px.x, 0.0)).rgb));
  float l3 = luma(toSrgb(texture2D(tColor, uv - vec2(0.0, px.y)).rgb));
  float l4 = luma(toSrgb(texture2D(tColor, uv + vec2(0.0, px.y)).rgb));
  float colorEdge = length(vec2(l2 - l1, l4 - l3));

  // Traço afina com a distância para o horizonte não virar borrão.
  float distanceFade = 1.0 - smoothstep(38.0, 85.0, z);
  float ink = max(smoothstep(0.035, 0.09, depthEdge), smoothstep(0.16, 0.3, colorEdge) * 0.85) * distanceFade;

  // Cel shading: quantiza a luminância em faixas e devolve o matiz original.
  float bands = 4.0;
  float scaled = lc * bands;
  float stepped = (floor(scaled) + smoothstep(0.42, 0.58, fract(scaled))) / bands;
  vec3 cel = base * ((stepped + 0.05) / (lc + 0.05));
  cel = mix(base, cel, 0.82);

  float grain = (hash(vUv * uResolution + tick) - 0.5) * 0.04;
  vec3 color = cel + grain;
  color = mix(color, uInk, clamp(ink, 0.0, 1.0) * 0.92);
  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`

export default function ToonPost({ reducedMotion = false }: { readonly reducedMotion?: boolean }): null {
  const { gl, scene, camera, size, viewport } = useThree()
  const dpr = viewport.dpr

  const target = useMemo(() => {
    const renderTarget = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples: gl.capabilities.isWebGL2 ? 4 : 0,
      depthBuffer: true,
    })
    renderTarget.depthTexture = new THREE.DepthTexture(1, 1)
    renderTarget.depthTexture.type = THREE.UnsignedIntType
    return renderTarget
  }, [gl])

  const pass = useMemo(() => {
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        tColor: { value: target.texture },
        tDepth: { value: target.depthTexture },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uNear: { value: 0.1 },
        uFar: { value: 150 },
        uTime: { value: 0 },
        uLine: { value: 1 },
        uWobble: { value: reducedMotion ? 0 : 0.9 },
        uInk: { value: new THREE.Color(TOON_INK) },
      },
    })
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
    quad.frustumCulled = false
    const passScene = new THREE.Scene()
    passScene.add(quad)
    return { material, quad, passScene, passCamera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) }
  }, [target, reducedMotion])

  useEffect(() => {
    const width = Math.max(1, Math.floor(size.width * dpr))
    const height = Math.max(1, Math.floor(size.height * dpr))
    target.setSize(width, height)
    pass.material.uniforms.uResolution.value.set(width, height)
    pass.material.uniforms.uLine.value = Math.max(1, dpr * 0.85)
  }, [dpr, pass, size.height, size.width, target])

  useEffect(() => () => {
    target.dispose()
    pass.material.dispose()
    pass.quad.geometry.dispose()
  }, [pass, target])

  useFrame(({ clock }) => {
    const perspective = camera as THREE.PerspectiveCamera
    pass.material.uniforms.uNear.value = perspective.near
    pass.material.uniforms.uFar.value = perspective.far
    pass.material.uniforms.uTime.value = clock.elapsedTime
    gl.setRenderTarget(target)
    gl.render(scene, camera)
    gl.setRenderTarget(null)
    gl.render(pass.passScene, pass.passCamera)
  }, 1)

  return null
}
