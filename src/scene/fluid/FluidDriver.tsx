import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { Fluid } from './Fluid'
import { config } from '../scene.config'
import { motion } from '../../state/motion'
import { pointer } from '../../state/pointer'

/** Stirs the fluid with the mouse, or with a dragging finger on touch screens. */
export function FluidDriver() {
  const s = useMemo(
    () => ({ fluid: new Fluid(), from: new THREE.Vector2(), to: new THREE.Vector2(), push: new THREE.Vector2(), was: false }),
    [],
  )
  useEffect(() => () => s.fluid.dispose(), [s])

  useFrame(({ gl, size }, delta) => {
    const dt = Math.min(delta, 1 / 20)
    if (dt <= 0) return
    const aspect = size.width / size.height
    s.to.set(pointer.nx * 0.5 + 0.5, pointer.ny * 0.5 + 0.5)
    if (!pointer.present || !s.was) s.from.copy(s.to) // just arrived: no jump
    s.was = pointer.present
    s.push.subVectors(s.to, s.from).divideScalar(dt)
    s.push.x *= aspect
    s.push.clampLength(0, 4).multiplyScalar(motion.amount)
    s.fluid.step(gl, dt, aspect, s.from, s.to, s.push, config.fluid)
    s.from.copy(s.to)
  }, -4)
  return null
}
