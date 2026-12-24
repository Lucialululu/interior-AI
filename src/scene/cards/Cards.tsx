import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { createCardGeometry } from './cardGeometry'
import { createCardMaterial, createSharedCardUniforms } from './cardMaterial'
import { CardText, TEXT_ASPECT, createTextMaterial, fontsReady } from './cardText'
import { PhotoCache } from './photoCache'
import { SceneCopy } from './sceneCopy'
import { ambientTarget } from '../atmosphere/ambient'
import { config, configMeta } from '../scene.config'
import { spinePathX } from '../spine/spineState'
import type { GalleryItem, GallerySource } from '../../gallery/source'
import { useGallery } from '../../gallery/store'
import { motion, trailingTurn } from '../../state/motion'
import { scroll } from '../../state/scroll'

/** Cards that exist at once; each is reused for whichever picture needs it. */
const POOL = 12
const AHEAD = 6

const mod = (a: number, n: number) => ((a % n) + n) % n

export function Cards() {
  const items = useGallery((s) => s.items)
  const source = useGallery((s) => s.source)
  return source && items.length ? <Spiral key={items.length} items={items} source={source} /> : null
}

function createPool(shared: ReturnType<typeof createSharedCardUniforms>) {
  const geometry = createCardGeometry()
  const plane = new THREE.PlaneGeometry(1, 1)
  const root = new THREE.Group()
  const cards = Array.from({ length: POOL }, () => {
    const group = new THREE.Group()
    const material = createCardMaterial(shared)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.frustumCulled = false
    mesh.renderOrder = 5
    const text = new CardText()
    const textMaterial = createTextMaterial(text.texture)
    const label = new THREE.Mesh(plane, textMaterial)
    label.frustumCulled = false
    label.renderOrder = 6
    group.add(mesh, label)
    group.visible = false
    root.add(group)
    return { group, mesh, material, text, textMaterial, label, index: -1 }
  })
  return { root, cards, geometry, plane }
}

/** The spiral: a helix of glass cards around the spine, driven by the scroll. */
function Spiral({ items, source }: { items: GalleryItem[]; source: GallerySource }) {
  const gl = useThree((s) => s.gl)
  const parts = useMemo(() => {
    const copy = new SceneCopy()
    const shared = createSharedCardUniforms(copy.uniform)
    const pool = createPool(shared)
    // an empty object drawn after the spine and before the cards: takes the scene copy
    const marker = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ transparent: true, colorWrite: false, depthWrite: false }))
    marker.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3))
    marker.frustumCulled = false
    marker.renderOrder = 4
    marker.onBeforeRender = (renderer) => copy.capture(renderer)
    return { copy, shared, pool, marker, seen: -1, fonts: false }
  }, [])
  const photos = useMemo(() => new PhotoCache(items, source, gl), [items, source, gl])

  useEffect(() => {
    void fontsReady.finally(() => {
      parts.fonts = true
      parts.pool.cards.forEach((c) => (c.index = -1)) // redraw lettering with the real font
    })
  }, [parts])
  useEffect(() => {
    photos.open()
    return () => photos.dispose()
  }, [photos])
  useEffect(
    () => () => {
      parts.copy.dispose()
      parts.marker.geometry.dispose()
      parts.marker.material.dispose()
      parts.pool.geometry.dispose()
      parts.pool.plane.dispose()
      parts.pool.cards.forEach((c) => {
        c.material.dispose()
        c.textMaterial.dispose()
        c.text.texture.dispose()
      })
    },
    [parts],
  )

  useFrame((state, dt) => {
    const c = config.cards
    const { shared, pool } = parts
    if (parts.seen !== configMeta.version) {
      parts.seen = configMeta.version
      shared.uRadius.value = c.cornerRadius
      shared.uThickness.value = c.thickness
      shared.uBevel.value = c.bevel
      shared.uDab.value = c.dabSize
      shared.uWarp.value = c.warp
      shared.uSee.value = c.seeThrough
      shared.uRefract.value = c.refract
      shared.uEdge.value = c.edgeGlow
      shared.uDim.value = c.dim
      shared.uDuotone.value = c.duotone
      shared.uFogColor.value.set(config.fog.color)
      pool.cards.forEach((card) => (card.index = -1))
    }
    gl.getDrawingBufferSize(shared.uResolution.value)
    shared.uTime.value = state.clock.elapsedTime
    shared.uBend.value = Math.abs(motion.flex) * c.bend * motion.amount

    const s = scroll.current
    const front = Math.min(items.length - 1, Math.max(0, Math.round(s)))
    if (useGallery.getState().front !== front) {
      useGallery.setState({ front })
      ambientTarget.set(items[front].accent)
    }
    photos.update(front, Math.abs(scroll.velocity) > 3)

    const angleStep = THREE.MathUtils.degToRad(config.spine.cardAngle)
    const narrow = state.size.width / state.size.height < 0.8
    const first = front - (POOL - AHEAD) + 1
    for (let i = first; i < first + POOL; i++) {
      const card = pool.cards[mod(i, POOL)]
      const item = items[i]
      card.group.visible = !!item
      if (!item) continue
      const u = card.material.uniforms
      if (card.index !== i) {
        card.index = i
        // keep the photo's shape within 3:4 .. 16:10, equal area, crop only beyond that
        const aspect = item.width / item.height
        const shape = Math.min(1.6, Math.max(0.75, aspect))
        const h = Math.sqrt(c.area / shape)
        u.uSize.value.set(h * shape, h)
        u.uCrop.value.set(aspect > shape ? shape / aspect : 1, aspect < shape ? aspect / shape : 1)
        u.uTint.value.set(item.accent)
        u.uShow.value = 0
        u.uMap.value = null
        u.uSeed.value = mod(i * 17.3, 61)
        if (parts.fonts) card.text.draw(item)
        const w = c.textWidth
        card.label.scale.set(w, w / TEXT_ASPECT, 1)
        card.label.position.set(-u.uSize.value.x / 2 + w / 2 - 0.12, -h / 2 - 0.33, c.textLift)
      }

      const map = photos.best(i)
      u.uMap.value = map
      u.uShow.value = map ? Math.min(1, u.uShow.value + dt * 1.4) : 0

      // place on the helix, trailing with the part of the spine at the same height
      const d = i - s
      const near = Math.exp(-(d * d) / 0.3)
      const y = -d * config.spine.cardStep
      const angle = d * angleStep + trailingTurn(y, angleStep)
      card.group.position.set(
        Math.sin(angle) * c.radius + spinePathX(y, state.clock.elapsedTime) * (1 - near),
        y + c.lift + Math.sin(state.clock.elapsedTime * 0.5 + i * 1.9) * 0.03 * motion.amount,
        Math.cos(angle) * c.radius,
      )
      // face outward, but look at the viewer while near the front
      card.group.rotation.set(0, angle * (1 - c.faceFront * near), -motion.flex * 0.05 * motion.amount)
      card.group.scale.setScalar(narrow ? c.narrowScale : 1)

      const ad = Math.abs(d)
      const paint = THREE.MathUtils.smoothstep(ad, c.clearZone, c.paintBy)
      u.uPaint.value = paint
      u.uFar.value = THREE.MathUtils.clamp(0.5 - 0.5 * Math.cos(Math.min(Math.PI, ad * angleStep)), 0, 1)

      const t = card.textMaterial.uniforms
      const apart = THREE.MathUtils.smoothstep(ad, 0.06, 0.95)
      t.uBreak.value = apart * motion.amount
      t.uSide.value = d >= 0 ? 1 : -1
      t.uTime.value = state.clock.elapsedTime
      t.uFade.value = (parts.fonts ? 1 : 0) * (1 - THREE.MathUtils.smoothstep(ad, motion.amount ? 0.9 : 0.1, motion.amount ? 1.7 : 0.6))
      card.label.visible = t.uFade.value > 0.01
    }
  })

  return (
    <>
      <primitive object={parts.marker} />
      <primitive object={parts.pool.root} />
    </>
  )
}
