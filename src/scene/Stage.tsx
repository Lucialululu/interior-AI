import { Canvas, useFrame } from '@react-three/fiber'
import { Suspense } from 'react'
import * as THREE from 'three'
import { Background } from './atmosphere/Background'
import { Dust } from './atmosphere/Dust'
import { Lighting } from './atmosphere/Lighting'
import { Cards } from './cards/Cards'
import { FluidDriver } from './fluid/FluidDriver'
import { Coral } from './coral/Coral'
import { Post } from './post/Post'
import { Spine } from './spine/Spine'
import { VertebraStudy } from './spine/VertebraStudy'
import { config } from './scene.config'
import { jumpTo, scroll, stepScroll } from '../state/scroll'
import { stage } from '../flow/stage'
import { motion, stepMotion } from '../state/motion'
import { pointer } from '../state/pointer'
import { useScrollInput } from '../state/useScrollInput'

const params = new URLSearchParams(location.search)
const view = params.get('view') ?? 'spine'
// ?scroll=<n> jumps to a scroll position (for screenshots)
if (params.has('scroll')) jumpTo(Number(params.get('scroll')))

// read by scripts/motion-shots.mjs
if (import.meta.env.DEV) Object.assign(window, { __motion: { scroll, motion, pointer, stage } })

function ScrollDriver() {
  useFrame((_, dt) => {
    const step = Math.min(dt, 0.1)
    stepScroll(step)
    // a finger drags the scene; only a mouse looks around it
    const look = pointer.present && !pointer.touch ? 1 : 0
    stepMotion(step, pointer.nx * look, pointer.ny * look)
  }, -10)
  return null
}

/** Frames the spine (further back on tall screens) and keeps the camera gently alive. */
function CameraRig() {
  useFrame(({ camera, size, clock }) => {
    const aspect = size.width / size.height
    const fit = Math.min(2.3, Math.max(1, Math.pow(1.6 / aspect, 0.6)))
    const [x, y, z] = config.camera.position
    const m = config.motion
    const a = motion.amount
    const t = clock.elapsedTime
    const dx = motion.pointerX * m.parallaxX + (Math.sin(t * 0.23) + 0.5 * Math.sin(t * 0.41 + 1.7)) * m.drift
    const dy = motion.pointerY * m.parallaxY + (Math.sin(t * 0.19 + 0.8) + 0.5 * Math.sin(t * 0.37)) * m.drift * 0.7
    const px = x + stage.pan
    // opening a picture flies toward the spine
    const near = stage.distance * (1 - 0.3 * stage.open * a)
    camera.position.set(px + dx * a, y + dy * a, (z * fit + Math.abs(motion.flex) * m.dolly * a) * near)
    camera.lookAt(config.camera.lookAt[0] + stage.pan, config.camera.lookAt[1], config.camera.lookAt[2])
    camera.rotateZ(motion.flex * m.roll * a)
  }, -5)
  return null
}

/** The one persistent WebGL canvas for the whole app. */
export function Stage() {
  useScrollInput()
  const study = view === 'vertebra'
  return (
    <Canvas
      className="stage"
      dpr={[1, 2]}
      gl={{ antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false }}
      camera={{ fov: study ? 28 : config.camera.fov, position: study ? [0, 0.3, 10.5] : config.camera.position, near: 0.1, far: 80 }}
      onCreated={({ gl, scene, camera }) => {
        gl.toneMapping = THREE.NoToneMapping
        scene.fog = new THREE.FogExp2(config.fog.color, config.fog.density)
        if (!study) camera.lookAt(...config.camera.lookAt)
      }}
    >
      <ScrollDriver />
      {!study && <CameraRig />}
      <Background />
      <Suspense fallback={null}>
        <Lighting />
        {study ? (
          <VertebraStudy />
        ) : (
          <>
            <Spine />
            <Coral />
            <Dust />
            <Cards />
            <FluidDriver />
          </>
        )}
      </Suspense>
      <Post />
    </Canvas>
  )
}
