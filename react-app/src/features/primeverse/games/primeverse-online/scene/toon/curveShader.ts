import * as THREE from 'three'

/**
 * Mundo-planetinha. A lógica do jogo continua num plano (o servidor valida
 * posições planas); só o vértice é curvado na GPU, em torno do jogador local:
 * quanto mais longe, mais o chão "cai", como se a vila estivesse no alto de um
 * planeta pequeno. Objetos com `userData.flat = true` (céu, nuvens) ficam fora.
 */
export const curvedWorldUniforms = {
  uCurveCenter: { value: new THREE.Vector2(0, 13) },
  uCurvature: { value: 0.0058 },
}

const PATCHED = Symbol('curved-world')

type PatchableMaterial = THREE.Material & {
  [PATCHED]?: true
  onBeforeCompile: (shader: THREE.WebGLProgramParametersWithUniforms, renderer: THREE.WebGLRenderer) => void
}

const PROJECT_VERTEX = /* glsl */ `
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
vec4 curvedWorld = modelMatrix * mvPosition;
vec2 curveOffset = curvedWorld.xz - uCurveCenter;
curvedWorld.y -= dot( curveOffset, curveOffset ) * uCurvature;
mvPosition = viewMatrix * curvedWorld;
gl_Position = projectionMatrix * mvPosition;
`

/** Curva um material uma única vez, preservando um onBeforeCompile anterior. */
export function curveMaterial(material: THREE.Material): void {
  const target = material as PatchableMaterial
  if (target[PATCHED]) return
  // Troika (drei <Text>) gera o próprio shader derivado; curvá-lo duplicaria uniformes.
  if ((material as { isDerivedMaterial?: boolean }).isDerivedMaterial) return
  if (material instanceof THREE.ShaderMaterial) return
  target[PATCHED] = true
  const previous = target.onBeforeCompile.bind(target)
  target.onBeforeCompile = (shader, renderer) => {
    previous(shader, renderer)
    if (!shader.vertexShader.includes('#include <project_vertex>')) return
    shader.uniforms.uCurveCenter = curvedWorldUniforms.uCurveCenter
    shader.uniforms.uCurvature = curvedWorldUniforms.uCurvature
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'uniform vec2 uCurveCenter;\nuniform float uCurvature;\nvoid main() {')
      .replace('#include <project_vertex>', PROJECT_VERTEX)
  }
  const previousKey = target.customProgramCacheKey?.bind(target)
  target.customProgramCacheKey = () => `${previousKey ? previousKey() : ''}|curved-world`
  target.needsUpdate = true
}

/** Percorre a cena e curva todo material novo que ainda não passou por aqui. */
export function curveScene(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (object.userData.flat) return
    const mesh = object as THREE.Mesh
    if (!mesh.material) return
    if (hasFlatAncestor(object)) return
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const material of materials) curveMaterial(material)
  })
}

function hasFlatAncestor(object: THREE.Object3D): boolean {
  let current = object.parent
  while (current) {
    if (current.userData.flat) return true
    current = current.parent
  }
  return false
}

/** Quanto um ponto do plano desce na tela, para posicionar coisas em CPU (rótulos, cliques). */
export function curveDrop(x: number, z: number): number {
  const dx = x - curvedWorldUniforms.uCurveCenter.value.x
  const dz = z - curvedWorldUniforms.uCurveCenter.value.y
  return (dx * dx + dz * dz) * curvedWorldUniforms.uCurvature.value
}
