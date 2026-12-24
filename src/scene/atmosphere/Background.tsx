import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { config, configMeta } from '../scene.config'
import { glslNoise } from '../../shaders/noise'

/**
 * Full-screen backdrop: near-black with soft coloured light pooling in the
 * corners, slowly breathing. Drawn first, no depth.
 */
export function Background() {
  const mat = useMemo(() => {
    const b = config.background
    return new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uAspect: { value: 1 },
        uBase: { value: new THREE.Color(b.base) },
        uA: { value: new THREE.Color(b.cornerA) },
        uB: { value: new THREE.Color(b.cornerB) },
        uC: { value: new THREE.Color(b.cornerC) },
        uAmbient: { value: new THREE.Color(config.ambient.tint) },
        uStrength: { value: b.cornerStrength },
        uSize: { value: b.cornerSize },
        uDrift: { value: b.drift },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy * 2.0, 0.9999, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uAspect;
        uniform vec3 uBase;
        uniform vec3 uA;
        uniform vec3 uB;
        uniform vec3 uC;
        uniform vec3 uAmbient;
        uniform float uStrength;
        uniform float uSize;
        uniform float uDrift;
        varying vec2 vUv;
        ${glslNoise}
        float pool(vec2 p, vec2 c, float r) {
          vec2 d = (p - c) * vec2(max(uAspect, 1.15), 1.0); // keep the centre dark on tall screens
          return exp(-dot(d, d) / (r * r));
        }
        void main() {
          vec2 p = vUv;
          float t = uTime * uDrift;
          vec2 w = vec2(vnoise3(vec3(p * 1.5, t)), vnoise3(vec3(p * 1.5 + 4.0, t))) * 0.08;
          p += w;
          vec3 col = uBase;
          col += uA * pool(p, vec2(1.06 + 0.06 * sin(t * 3.0), 0.92), 0.95 * uSize) * uStrength;
          col += uB * pool(p, vec2(-0.06, 0.02 + 0.06 * cos(t * 2.0)), 0.9 * uSize) * uStrength;
          col += uC * pool(p, vec2(-0.08, 1.1), 0.6 * uSize) * uStrength * 0.8;
          col += uAmbient * pool(p, vec2(0.5, 0.45), 0.9) * 0.012;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  }, [])

  let seen = -1
  useFrame((state) => {
    const u = mat.uniforms
    u.uTime.value = state.clock.elapsedTime
    u.uAspect.value = state.size.width / state.size.height
    if (seen !== configMeta.version) {
      seen = configMeta.version
      const b = config.background
      u.uBase.value.set(b.base)
      u.uA.value.set(b.cornerA)
      u.uB.value.set(b.cornerB)
      u.uC.value.set(b.cornerC)
      u.uAmbient.value.set(config.ambient.tint)
      u.uStrength.value = b.cornerStrength
      u.uSize.value = b.cornerSize
      u.uDrift.value = b.drift
    }
  })

  return (
    <mesh renderOrder={-1000} frustumCulled={false} material={mat}>
      <planeGeometry args={[1, 1]} />
    </mesh>
  )
}
