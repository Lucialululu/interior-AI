import { Bloom, ChromaticAberration, EffectComposer, Noise, ToneMapping, Vignette } from '@react-three/postprocessing'
import { BlendFunction, ToneMappingMode } from 'postprocessing'
import type { BloomEffect, ChromaticAberrationEffect, NoiseEffect, VignetteEffect } from 'postprocessing'
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { config, configMeta } from '../scene.config'
import { scroll } from '../../state/scroll'

const caOffset = new THREE.Vector2(0, 0)

export function Post() {
  const p = config.post
  const bloom = useRef<BloomEffect>(null)
  const ca = useRef<ChromaticAberrationEffect>(null)
  const noise = useRef<NoiseEffect>(null)
  const vig = useRef<VignetteEffect>(null)
  const seen = useRef(-1)

  useFrame(() => {
    const speed = Math.min(1, Math.abs(scroll.velocity) / config.scroll.velocityForEffects)
    const amt = config.post.chromaticMax * (0.12 + 0.88 * speed * speed)
    if (ca.current) ca.current.offset.set(amt, amt * 0.6)
    if (seen.current !== configMeta.version) {
      seen.current = configMeta.version
      const c = config.post
      if (bloom.current) {
        bloom.current.intensity = c.bloomIntensity
        bloom.current.luminanceMaterial.threshold = c.bloomThreshold
        bloom.current.luminanceMaterial.smoothing = c.bloomSmoothing
        bloom.current.mipmapBlurPass.radius = c.bloomRadius
      }
      if (noise.current) noise.current.blendMode.opacity.value = c.grain
      if (vig.current) {
        vig.current.offset = c.vignetteOffset
        vig.current.darkness = c.vignetteDarkness
      }
    }
  })

  return (
    <EffectComposer multisampling={4}>
      <Bloom
        ref={bloom}
        mipmapBlur
        intensity={p.bloomIntensity}
        luminanceThreshold={p.bloomThreshold}
        luminanceSmoothing={p.bloomSmoothing}
        radius={p.bloomRadius}
      />
      <ChromaticAberration ref={ca} offset={caOffset} radialModulation modulationOffset={0.25} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette ref={vig} offset={p.vignetteOffset} darkness={p.vignetteDarkness} />
      <Noise ref={noise} premultiply={false} blendFunction={BlendFunction.OVERLAY} opacity={p.grain} />
    </EffectComposer>
  )
}
