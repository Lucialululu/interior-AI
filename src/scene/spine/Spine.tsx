import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { createBoneMaterial } from './boneMaterial'
import { useVertebraGeometry } from './useVertebraGeometry'
import { SLOTS, rand, spineState } from './spineState'
import { config, configMeta } from '../scene.config'
import { motion, scrollAgo } from '../../state/motion'
import { scroll } from '../../state/scroll'

const _m = new THREE.Matrix4()
const _pivot = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _discOffset = new THREE.Matrix4()
const _above = new THREE.Vector3()
const _below = new THREE.Vector3()
const _lean = new THREE.Quaternion()
const _up = new THREE.Vector3(0, 1, 0)

/** Centre line of the spine in world space: fixed anatomy, idle undulation, and bow at speed. */
function pathAt(k: number, y: number, turn: number, t: number, out: THREE.Vector3) {
  const c = config.spine
  const m = config.motion
  const a = motion.amount
  const sx = c.sway * (Math.sin(k * 0.37) + 0.5 * Math.sin(k * 0.11 + 1.3))
  const sz = c.sway * 0.6 * Math.cos(k * 0.29)
  const cos = Math.cos(turn)
  const sin = Math.sin(turn)
  const w = t * m.waveSpeed
  const wave = m.wave * a
  const bow = motion.flex * m.bend * a * (y * y * 0.0625 - 0.25)
  return out.set(
    sx * cos + sz * sin + wave * (Math.sin(y * 0.55 - w * 1.6) + 0.4 * Math.sin(y * 0.23 + w)) + bow,
    y,
    -sx * sin + sz * cos + wave * 0.8 * Math.sin(y * 0.42 - w * 1.1 + 2.0),
  )
}

/**
 * Endless spine: a fixed pool of instanced vertebrae (and discs) recycled
 * around the visible window. The centre follows the virtual scroll exactly, so
 * cards feel attached to it; the ends trail behind and the column undulates.
 */
export function Spine() {
  const geom = useVertebraGeometry()
  const bone = useMemo(() => createBoneMaterial(true), [])
  const mesh = useRef<THREE.InstancedMesh>(null)
  const discs = useRef<THREE.InstancedMesh>(null)
  const seen = useRef(-1)

  const aVar = useMemo(() => new THREE.InstancedBufferAttribute(new Float32Array(SLOTS * 4), 4), [])
  useMemo(() => {
    aVar.setUsage(THREE.DynamicDrawUsage)
    geom.setAttribute('aVar', aVar)
  }, [geom, aVar])

  const discGeom = useMemo(() => {
    // intervertebral disc: a soft, rounded puck matching the body's footprint
    const g = new THREE.CylinderGeometry(0.76, 0.76, 0.34, 48, 3, false)
    const pos = g.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i)
      const bulge = 1.0 + 0.07 * (1 - (y / 0.15) ** 2)
      pos.setX(i, pos.getX(i) * 1.12 * bulge)
      pos.setZ(i, pos.getZ(i) * bulge)
    }
    g.computeVertexNormals()
    return g
  }, [])
  const discMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: config.spine.discColor,
        roughness: 0.75,
        metalness: 0.1,
        sheen: 0.25,
        sheenColor: new THREE.Color('#7a3cff'),
        sheenRoughness: 0.4,
      }),
    [],
  )

  useEffect(
    () => () => {
      bone.material.dispose()
      discMat.dispose()
      discGeom.dispose()
    },
    [bone, discMat, discGeom],
  )

  useFrame((state) => {
    const c = config.spine
    bone.uniforms.uTime.value = state.clock.elapsedTime
    if (seen.current !== configMeta.version) {
      seen.current = configMeta.version
      bone.sync()
      discMat.color.set(c.discColor)
    }
    const im = mesh.current
    const dm = discs.current
    if (!im || !dm) return

    const mo = config.motion
    const t = state.clock.elapsedTime
    const s = scroll.current
    const shift = s * c.cardStep
    const cardAngle = THREE.MathUtils.degToRad(c.cardAngle)
    spineState.rotation = -s * cardAngle + Math.sin(t * 0.21) * mo.idleTurn * motion.amount
    spineState.shift = shift

    const step = c.spacing * c.scale
    const kCenter = Math.round(shift / step)
    const half = SLOTS >> 1
    _discOffset.makeTranslation(0, -c.spacing * 0.5, 0)

    for (let k = kCenter - half; k < kCenter - half + SLOTS; k++) {
      const slot = ((k % SLOTS) + SLOTS) % SLOTS
      const y = shift - k * step
      // the turn starts at the centre and travels outward, so the column wrings
      const behind = (s - scrollAgo(Math.abs(y) * mo.lag)) * cardAngle * motion.amount
      const turn = spineState.rotation + Math.tanh(behind / mo.maxTwist) * mo.maxTwist

      pathAt(k, y, turn, t, _p)
      // lean each vertebra along the curve so the column bends instead of shearing
      pathAt(k - 0.5, y + step * 0.5, turn, t, _above)
      pathAt(k + 0.5, y - step * 0.5, turn, t, _below)
      _lean.setFromUnitVectors(_up, _above.sub(_below).normalize())
      _e.set(
        (rand(k, 1) - 0.5) * 2 * c.tilt,
        turn + k * c.twistPerVertebra + (rand(k, 2) - 0.5) * 0.3,
        (rand(k, 3) - 0.5) * 2 * c.tilt,
        'YXZ',
      )
      _q.setFromEuler(_e).premultiply(_lean)
      const sc = c.scale * (0.94 + rand(k, 4) * 0.12)
      _s.set(sc, sc, sc)
      // shift geometry so the spine axis runs through pivotZ
      _m.compose(_p, _q, _s).multiply(_pivot.makeTranslation(0, 0, -c.pivotZ))
      im.setMatrixAt(slot, _m)
      spineState.matrices[slot].copy(_m)
      spineState.index[slot] = k

      _m.multiply(_discOffset)
      dm.setMatrixAt(slot, _m)

      aVar.setXYZW(slot, (rand(k, 5) - 0.5) * 2 * c.variation, (rand(k, 6) - 0.5) * 2 * c.variation, rand(k, 7), 0)
    }
    im.instanceMatrix.needsUpdate = true
    dm.instanceMatrix.needsUpdate = true
    aVar.needsUpdate = true
  })

  return (
    <>
      <instancedMesh ref={mesh} args={[geom, bone.material, SLOTS]} frustumCulled={false} />
      <instancedMesh ref={discs} args={[discGeom, discMat, SLOTS]} frustumCulled={false} />
    </>
  )
}
