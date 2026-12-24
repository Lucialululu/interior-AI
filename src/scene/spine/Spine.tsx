import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { createBoneDepthMaterial, createBoneMaterial } from './boneMaterial'
import { useVertebraGeometry } from './useVertebraGeometry'
import { SLOTS, rand, spinePathX, spineState } from './spineState'
import { palette } from '../palette'
import { config, configMeta } from '../scene.config'
import { motion, trailingTurn } from '../../state/motion'
import { quality } from '../../state/quality'
import { spineSize } from '../../flow/stage'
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
  return out.set(
    sx * cos + sz * sin + spinePathX(y, t),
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
  const depthMat = useMemo(() => createBoneDepthMaterial(), [])
  const depth = useRef<THREE.InstancedMesh>(null)
  const mesh = useRef<THREE.InstancedMesh>(null)
  const discs = useRef<THREE.InstancedMesh>(null)
  const seen = useRef(-1)
  const glassy = useRef(true)
  const frames = useRef(0)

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
        transparent: true,
        opacity: config.spine.discOpacity,
        depthWrite: false,
        roughness: 0.25,
        metalness: 0.1,
        sheen: 0.25,
        sheenColor: new THREE.Color(palette.pink),
        sheenRoughness: 0.4,
      }),
    [],
  )

  useEffect(
    () => () => {
      bone.material.dispose()
      depthMat.dispose()
      discMat.dispose()
      discGeom.dispose()
    },
    [bone, depthMat, discMat, discGeom],
  )

  useFrame((state) => {
    const c = config.spine
    bone.uniforms.uTime.value = state.clock.elapsedTime
    const { glass } = quality()
    if (seen.current !== configMeta.version || glassy.current !== glass) {
      seen.current = configMeta.version
      glassy.current = glass
      bone.sync()
      // the light version: no look-through pass, just dark gloss the scene shows through a little
      if (!glass) {
        bone.material.transmission = 0
        bone.material.color.set('#2b3d45')
        bone.material.transparent = true
        bone.material.opacity = 0.86
        bone.material.needsUpdate = true
      }
      discMat.color.set(c.discColor)
      discMat.opacity = c.discOpacity
    }
    const im = mesh.current
    const dm = discs.current
    const pre = depth.current
    if (!im || !dm || !pre) return
    if (pre.instanceMatrix !== im.instanceMatrix) pre.instanceMatrix = im.instanceMatrix

    const cam = state.camera as THREE.PerspectiveCamera
    spineState.viewHalf = cam.position.z * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) + Math.abs(cam.position.y)
    let drawn = 0

    const mo = config.motion
    const t = state.clock.elapsedTime
    const s = scroll.current
    const shift = s * (state.size.width / state.size.height < 0.8 ? c.narrowStep : c.cardStep)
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
      const turn = spineState.rotation + trailingTurn(y, cardAngle)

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
      const size = spineSize(y)
      const sc = size * c.scale * (0.94 + rand(k, 4) * 0.12)
      _s.set(sc, sc, sc)
      // shift geometry so the spine axis runs through pivotZ
      _m.compose(_p, _q, _s).multiply(_pivot.makeTranslation(0, 0, -c.pivotZ))
      const visible = size > 0.02 && Math.abs(y) < spineState.viewHalf + 1.6
      if (visible) im.setMatrixAt(drawn, _m)
      spineState.matrices[slot].copy(_m)
      spineState.index[slot] = k
      spineState.y[slot] = y
      if (!visible) continue

      _m.multiply(_discOffset)
      dm.setMatrixAt(drawn, _m)

      aVar.setXYZW(drawn, (rand(k, 5) - 0.5) * 2 * c.variation, (rand(k, 6) - 0.5) * 2 * c.variation, rand(k, 7), 0)
      drawn++
    }
    if (++frames.current === 12) bone.rebuild()
    im.count = dm.count = pre.count = drawn
    im.instanceMatrix.needsUpdate = true
    dm.instanceMatrix.needsUpdate = true
    aVar.needsUpdate = true
  })

  return (
    <>
      <instancedMesh ref={depth} args={[geom, depthMat, SLOTS]} frustumCulled={false} renderOrder={-1} />
      <instancedMesh ref={mesh} args={[geom, bone.material, SLOTS]} frustumCulled={false} />
      <instancedMesh ref={discs} args={[discGeom, discMat, SLOTS]} frustumCulled={false} />
    </>
  )
}
