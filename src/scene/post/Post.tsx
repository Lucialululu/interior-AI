import { Bloom, EffectComposer } from '@react-three/postprocessing'
import type { BloomEffect } from 'postprocessing'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { FinishEffect } from './FinishEffect'
import { config, configMeta } from '../scene.config'
import { stage } from '../../flow/stage'
import { motion } from '../../state/motion'
import { LEVELS, quality, useQuality } from '../../state/quality'
import { scroll } from '../../state/scroll'

export function Post() {
  const p = config.post
  const glow = useQuality((s) => LEVELS[s.level].bloom)
  const bloom = useRef<BloomEffect>(null)
  const finish = useMemo(() => new FinishEffect(), [])
  const seen = useRef(-1)
  useEffect(() => () => finish.dispose(), [finish])

  useFrame(({ gl }) => {
    const c = config.post
    gl.transmissionResolutionScale = Math.min(c.refractionScale, quality().refraction)
    const speed = Math.min(1, Math.abs(scroll.velocity) / config.scroll.velocityForEffects) * motion.amount
    const amt = c.chromaticMax * (0.12 + 0.88 * speed * speed)
    finish.uniforms.get('split')!.value.set(amt, amt * 0.6)
    finish.uniforms.get('blur')!.value = stage.open
    if (seen.current === configMeta.version) return
    seen.current = configMeta.version
    finish.uniforms.get('exposure')!.value = c.exposure
    finish.uniforms.get('saturation')!.value = c.saturation
    finish.uniforms.get('vignette')!.value.set(c.vignetteOffset, c.vignetteDarkness)
    finish.uniforms.get('grain')!.value = c.grain
    finish.uniforms.get('trail')!.value = config.fluid.trail
    if (bloom.current) {
      bloom.current.intensity = c.bloomIntensity
      bloom.current.luminanceMaterial.threshold = c.bloomThreshold
      bloom.current.luminanceMaterial.smoothing = c.bloomSmoothing
      bloom.current.mipmapBlurPass.radius = c.bloomRadius
    }
  })

  return (
    <EffectComposer multisampling={window.devicePixelRatio > 1.4 ? p.msaaRetina : p.msaa}>
      {glow ? <Bloom
        ref={bloom}
        mipmapBlur
        intensity={p.bloomIntensity}
        luminanceThreshold={p.bloomThreshold}
        luminanceSmoothing={p.bloomSmoothing}
        radius={p.bloomRadius}
      /> : <></>}
      <primitive object={finish} />
    </EffectComposer>
  )
}
