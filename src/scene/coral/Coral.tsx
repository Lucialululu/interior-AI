import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { createCoralMaterial } from './coralMaterial'
import { growCoralTemplate } from './growCoral'
import { SLOTS, rand, spineState } from '../spine/spineState'
import { config, configMeta } from '../scene.config'
import { spineSize } from '../../flow/stage'
import { motion } from '../../state/motion'
import { quality } from '../../state/quality'
import { pointer } from '../../state/pointer'

const TEMPLATES = 10
const _v = new THREE.Vector3()
const _dir = new THREE.Vector3()
const _size = new THREE.Vector2()

/**
 * Coral clusters riding on the spine. A handful of grown templates are
 * shared; each spine slot shows one (or none), chosen deterministically from
 * the vertebra index, so the endless spine never repeats visibly in a run.
 */
export function Coral() {
  const material = useMemo(() => createCoralMaterial(), [])
  const templates = useMemo(() => {
    const per = Math.floor(config.coral.count / TEMPLATES)
    return Array.from({ length: TEMPLATES }, (_, i) => {
      const t = growCoralTemplate(i + 1, per)
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(t.offsets, 3))
      g.setAttribute('aParams', new THREE.BufferAttribute(t.params, 4))
      g.setAttribute('aNormal', new THREE.BufferAttribute(t.normals, 3))
      g.computeBoundingSphere()
      return g
    })
  }, [])
  const empty = useMemo(() => new THREE.BufferGeometry(), [])
  const points = useMemo(
    () =>
      Array.from({ length: SLOTS }, () => {
        const p = new THREE.Points(empty, material)
        p.matrixAutoUpdate = false
        p.frustumCulled = false
        return p
      }),
    [empty, material],
  )
  const slotK = useRef(new Int32Array(SLOTS).fill(-99999))
  const mouse = useRef(new THREE.Vector3(999, 999, 999))
  const seen = useRef(-1)
  const kept = useRef(1)
  const gl = useThree((s) => s.gl)

  useEffect(() => {
    return () => {
      templates.forEach((g) => g.dispose())
      material.dispose()
    }
  }, [templates, material])

  useFrame((state, dt) => {
    const u = material.uniforms
    u.uTime.value = state.clock.elapsedTime
    gl.getDrawingBufferSize(_size)
    u.uPxScale.value = _size.y * state.camera.projectionMatrix.elements[5] * 0.5

    if (seen.current !== configMeta.version) {
      seen.current = configMeta.version
      const c = config.coral
      u.uPointSize.value = c.pointSize
      u.uCarry.value = config.fluid.coral
      u.uMousePush.value = c.mousePush
      u.uSway.value = c.sway
      u.uSwaySpeed.value = c.swaySpeed
      u.uCoolDeep.value.set(c.coolDeep)
      u.uCoolLight.value.set(c.coolLight)
      u.uWarmDeep.value.set(c.warmDeep)
      u.uWarmLight.value.set(c.warmLight)
      u.uFleck.value.set(c.fleck)
      u.uBright.value = c.brightness
      u.uFogColor.value.set(config.fog.color)
      u.uFogDensity.value = config.fog.density
    }

    const keep = quality().particles
    if (kept.current !== keep) {
      kept.current = keep
      // fewer, slightly larger discs keep the same mass
      for (const g of templates) g.setDrawRange(0, Math.floor(g.getAttribute('position').count * keep))
      u.uPointSize.value = config.coral.pointSize * keep ** -0.3
    }
    u.uDrag.value = motion.flex * config.coral.drag * motion.amount
    u.uLift.value = motion.flex * config.coral.drag * 0.8 * motion.amount

    // mouse -> world point on a plane through the spine, eased
    if (pointer.present) {
      const cam = state.camera
      _v.set(pointer.nx, pointer.ny, 0.5).unproject(cam)
      _dir.copy(_v).sub(cam.position).normalize()
      const t = (1.5 - cam.position.z) / _dir.z
      _v.copy(cam.position).addScaledVector(_dir, t)
      mouse.current.lerp(_v, 1 - Math.exp(-6 * dt))
    } else {
      mouse.current.lerp(_v.set(mouse.current.x, mouse.current.y, 40), 1 - Math.exp(-3 * dt))
    }
    u.uMouse.value.copy(mouse.current)

    const every = Math.max(1, config.coral.clusterEvery)
    for (let s = 0; s < SLOTS; s++) {
      const k = spineState.index[s]
      const pt = points[s]
      if (slotK.current[s] !== k) {
        slotK.current[s] = k
        const has = rand(k, 11) < 1 / every
        pt.geometry = has ? templates[Math.floor(rand(k, 12) * TEMPLATES)] : empty
      }
      pt.visible = pt.geometry !== empty && spineSize(spineState.y[s]) > 0.12 && Math.abs(spineState.y[s]) < spineState.viewHalf + 3.2
      if (!pt.visible) continue
      pt.matrix.copy(spineState.matrices[s])
      pt.matrixWorld.copy(pt.matrix)
    }
  })

  return (
    <group>
      {points.map((p, i) => (
        <primitive key={i} object={p} />
      ))}
    </group>
  )
}
