import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { createBoneMaterial } from './boneMaterial'
import { useVertebraGeometry } from './useVertebraGeometry'
import { configMeta } from '../scene.config'

/**
 * Close-up study of a single vertebra on a slow turntable.
 * URL params: ?view=vertebra&yaw=<deg>&pitch=<deg>&still=1 for fixed frames.
 */
export function VertebraStudy() {
  const geom = useVertebraGeometry()
  const bone = useMemo(() => createBoneMaterial(false), [])
  const group = useRef<THREE.Group>(null)
  const seen = useRef(-1)
  const params = useMemo(() => new URLSearchParams(location.search), [])
  const still = params.has('still')
  const yaw0 = THREE.MathUtils.degToRad(Number(params.get('yaw') ?? 35))
  const pitch = THREE.MathUtils.degToRad(Number(params.get('pitch') ?? 18))

  useEffect(() => () => bone.material.dispose(), [bone])

  useFrame((state, dt) => {
    bone.uniforms.uTime.value = state.clock.elapsedTime
    if (seen.current !== configMeta.version) {
      seen.current = configMeta.version
      bone.sync()
    }
    const g = group.current
    if (!g) return
    if (still) g.rotation.set(pitch, yaw0, 0)
    else {
      g.rotation.x = pitch
      g.rotation.y += dt * 0.18
    }
  })

  return (
    <group ref={group} rotation={[pitch, yaw0, 0]}>
      {/* centre the vertebra's visual mass (body + arch) on the turntable axis */}
      <mesh geometry={geom} material={bone.material} position={[0, 0.1, -1.2]} />
    </group>
  )
}
