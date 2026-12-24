import { Canvas } from '@react-three/fiber'
import { Suspense } from 'react'
import * as THREE from 'three'
import { Background } from './atmosphere/Background'
import { Lighting } from './atmosphere/Lighting'
import { Post } from './post/Post'
import { VertebraStudy } from './spine/VertebraStudy'
import { config } from './scene.config'

const view = new URLSearchParams(location.search).get('view') ?? 'vertebra'

/** The one persistent WebGL canvas for the whole app. */
export function Stage() {
  const study = view === 'vertebra'
  return (
    <Canvas
      className="stage"
      dpr={[1, 2]}
      gl={{ antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false }}
      camera={{ fov: study ? 28 : config.camera.fov, position: study ? [0, 0.3, 10.5] : config.camera.position, near: 0.1, far: 80 }}
      onCreated={({ gl, scene }) => {
        gl.toneMapping = THREE.NoToneMapping
        scene.fog = new THREE.FogExp2(config.fog.color, config.fog.density)
      }}
    >
      <Background />
      <Suspense fallback={null}>
        <Lighting />
        {study && <VertebraStudy />}
      </Suspense>
      <Post />
    </Canvas>
  )
}
