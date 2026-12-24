import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { glslColor, lights } from '../palette'
import { config } from '../scene.config'
import { spineState } from '../spine/spineState'
import { quality } from '../../state/quality'
import { stage } from '../../flow/stage'
import { glslNoise } from '../../shaders/noise'

const _size = new THREE.Vector2()
const SPAN = 14 // vertical wrap range in world units

/** Fine particles streaming in loose rings around the spine, for depth. */
export function Dust() {
  const gl = useThree((s) => s.gl)
  const { geometry, material } = useMemo(() => {
    const n = config.coral.driftCount
    const pos = new Float32Array(n * 3)
    const seed = new Float32Array(n)
    // most dust runs in thin streams that ring the spine; the rest is scattered
    const STREAMS = 6
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const inStream = i < n * 0.86
      const ring = i % STREAMS
      const spread = (Math.random() + Math.random() + Math.random() - 1.5) * (0.16 + 0.3 * Math.pow(Math.random(), 4))
      const r = inStream ? 3.4 + ring * 0.75 + spread * 2 : 1.5 + Math.pow(Math.random(), 1.4) * 6
      pos[i * 3] = r
      pos[i * 3 + 1] = inStream ? ((ring + 0.5) / STREAMS - 0.5) * SPAN + spread : (Math.random() - 0.5) * SPAN
      pos[i * 3 + 2] = a
      seed[i] = Math.random()
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      // adds light but leaves alpha alone: alpha marks clean photo
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      uniforms: { uTime: { value: 0 }, uShift: { value: 0 }, uTurn: { value: 0 }, uPxScale: { value: 1000 }, uPull: { value: new THREE.Vector3() }, uLens: { value: new THREE.Vector2(1, 1) } },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uTime;
        uniform float uShift;
        uniform float uTurn;
        uniform float uPxScale;
        uniform vec3 uPull; // screen point -1..1, strength
        uniform vec2 uLens;
        varying float vA;
        varying float vSeed;
        ${glslNoise}
        void main() {
          // position = (radius, height, angle): each ring turns at its own pace
          float r = position.x;
          float ang = position.z + uTime * 0.16 / r + uTurn * 0.45;
          float y = position.y + 0.35 * sin(ang * 2.0 + r * 1.7) + 0.12 * sin(ang * 5.0 + r * 3.0 + uTime * 0.2);
          y = mod(y + uShift * 0.6 + uTime * 0.03 + ${(SPAN / 2).toFixed(1)}, ${SPAN.toFixed(1)}) - ${(SPAN / 2).toFixed(1)};
          vec3 p = vec3(cos(ang) * r, y, sin(ang) * r - 1.0);
          p += vec3(vnoise3(p * 0.5 + uTime * 0.05), vnoise3(p * 0.5 + 3.0 + uTime * 0.05), vnoise3(p * 0.5 + 7.0)) * 0.3;
          // streams break up along their length
          float gap = smoothstep(-0.25, 0.45, vnoise3(vec3(cos(ang) * 2.2, sin(ang) * 2.2, r * 3.0)));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          // gather loosely round the pulled point, each grain on its own orbit
          vec2 at = uPull.xy * uLens * -mv.z;
          float orbit = uTime * (0.3 + aSeed) + aSeed * 60.0;
          vec2 d = at + vec2(cos(orbit) * 2.0, sin(orbit) * 0.7) * (0.55 + 0.6 * fract(aSeed * 31.0)) * -mv.z / 9.0 - mv.xy;
          mv.xy += d * uPull.z * exp(-dot(d, d) / 34.0) * (0.45 + 0.55 * fract(aSeed * 7.0));
          gl_Position = projectionMatrix * mv;
          float s = 0.016 + aSeed * aSeed * 0.034;
          gl_PointSize = max(1.0, s * uPxScale / -mv.z);
          float edge = 1.0 - smoothstep(${(SPAN / 2 - 2).toFixed(1)}, ${(SPAN / 2).toFixed(1)}, abs(p.y));
          // none between the viewer and the front photo
          float clear = smoothstep(2.2, 3.0, p.z) * (1.0 - smoothstep(2.0, 2.8, abs(p.x)));
          vA = (1.0 + 1.5 * uPull.z * exp(-dot(d, d) / 9.0)) * (1.0 - clear) * gap * smoothstep(1.5, 4.0, -mv.z) * edge * (0.35 + 0.65 * fract(aSeed * 17.0)) * (0.6 + 0.4 * sin(uTime * (0.5 + aSeed) + aSeed * 40.0));
          vSeed = aSeed;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vA;
        varying float vSeed;
        void main() {
          vec2 q = gl_PointCoord * 2.0 - 1.0;
          float d = dot(q, q);
          if (d > 1.0) discard;
          vec3 col = mix(${glslColor(lights.slate)}, ${glslColor(lights.pink)}, step(0.6, vSeed));
          col = mix(col, ${glslColor(lights.teal)}, step(0.88, vSeed));
          gl_FragColor = vec4(col * (1.0 - d) * (1.0 - d) * vA * 0.55, 0.0);
        }
      `,
    })
    return { geometry: g, material: m }
  }, [])

  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])

  useFrame((state) => {
    geometry.setDrawRange(0, Math.floor(config.coral.driftCount * quality().particles))
    material.uniforms.uTime.value = state.clock.elapsedTime
    material.uniforms.uShift.value = spineState.shift
    // spine rotation is about +Y; ring angle runs the other way
    material.uniforms.uTurn.value = -spineState.rotation
    material.uniforms.uPull.value.set(stage.pullX, stage.pullY, stage.pull)
    const lens = state.camera.projectionMatrix.elements
    material.uniforms.uLens.value.set(1 / lens[0], 1 / lens[5])
    gl.getDrawingBufferSize(_size)
    material.uniforms.uPxScale.value = _size.y * state.camera.projectionMatrix.elements[5] * 0.5
  })

  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={10} />
}
