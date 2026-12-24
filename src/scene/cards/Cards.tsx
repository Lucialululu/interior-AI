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
import { NOTHING, pointer } from '../../state/pointer'
import { scroll } from '../../state/scroll'

/** Cards that exist at once; each is reused for whichever picture needs it. */
const POOL = 12
const AHEAD = 6

const _ray = new THREE.Raycaster()
const _ndc = new THREE.Vector2()
const _o = new THREE.Vector3()
const _d = new THREE.Vector3()
const _inv = new THREE.Matrix4()

const mod = (a: number, n: number) => ((a % n) + n) % n

export function Cards() {
  const items = useGallery((s) => s.items)
  const source = useGallery((s) => s.source)
  return source && items.length ? <Spiral source={source} /> : null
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
    return { group, mesh, material, text, textMaterial, label, index: NaN, item: null as GalleryItem | null, tx: 0, ty: 0, hover: 0 }
  })
  return { root, cards, geometry, plane }
}

/** The spiral: a helix of glass cards around the spine, driven by the scroll. */
function Spiral({ source }: { source: GallerySource }) {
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
    return { copy, shared, pool, marker, seen: -1, fonts: false, ambient: '' }
  }, [])
  const photos = useMemo(() => new PhotoCache(source, gl), [source, gl])

  useEffect(() => {
    void fontsReady.finally(() => {
      parts.fonts = true
      parts.pool.cards.forEach((c) => (c.index = NaN)) // redraw lettering with the real font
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
      shared.uRipple.value.set(config.fluid.rippleFront, config.fluid.ripple)
      shared.uFogColor.value.set(config.fog.color)
      pool.cards.forEach((card) => (card.index = NaN))
    }
    gl.getDrawingBufferSize(shared.uResolution.value)
    shared.uTime.value = state.clock.elapsedTime
    shared.uBend.value = Math.abs(motion.flex) * c.bend * motion.amount

    const s = scroll.current
    // `at` counts along the spine; items[at - offset] is the picture there
    const { items, offset, front: before } = useGallery.getState()
    if (!items.length) return
    const at = Math.min(offset + items.length - 1, Math.max(offset, Math.round(s)))
    const front = at - offset
    if (before !== front) useGallery.setState({ front })
    if (parts.ambient !== items[front].accent) ambientTarget.set((parts.ambient = items[front].accent))
    photos.update(items, front, Math.abs(scroll.velocity) > 3)

    // which card is under the pointer: ray against each card's face, nearest wins
    let hit = NOTHING
    let hx = 0
    let hy = 0
    if (pointer.present && pointer.onScene) {
      _ray.setFromCamera(_ndc.set(pointer.nx, pointer.ny), state.camera)
      let best = Infinity
      for (const card of pool.cards) {
        if (!card.group.visible || card.material.uniforms.uFar.value > 0.6) continue
        _inv.copy(card.group.matrixWorld).invert()
        _o.copy(_ray.ray.origin).applyMatrix4(_inv)
        _d.copy(_ray.ray.direction).transformDirection(_inv)
        const t = -_o.z / _d.z
        if (!(t > 0)) continue
        const x = (_o.x + _d.x * t) / card.material.uniforms.uSize.value.x
        const y = (_o.y + _d.y * t) / card.material.uniforms.uSize.value.y
        if (Math.abs(x) > 0.5 || Math.abs(y) > 0.5 || t > best) continue
        best = t
        hit = card.index
        hx = x * 2
        hy = y * 2
      }
    }
    pointer.hover = hit

    const angleStep = THREE.MathUtils.degToRad(config.spine.cardAngle)
    const narrow = state.size.width / state.size.height < 0.8
    const first = at - (POOL - AHEAD) + 1
    for (let i = first; i < first + POOL; i++) {
      const card = pool.cards[mod(i, POOL)]
      const item = items[i - offset]
      card.group.visible = !!item
      if (!item) {
        card.index = NaN
        continue
      }
      const u = card.material.uniforms
      if (card.index === i && card.item !== item && card.item?.id === item.id) {
        // same picture, new details: it has just been sorted, moved or renamed
        if (card.item.title !== item.title || card.item.category !== item.category) card.text.draw(item)
        card.item = item
      }
      if (card.index !== i || card.item !== item) {
        card.index = i
        card.item = item
        // keep the photo's shape within 3:4 .. 16:10, equal area, crop only beyond that
        const aspect = item.width / item.height
        const shape = Math.min(1.6, Math.max(0.75, aspect))
        const h = Math.sqrt(c.area / shape)
        u.uSize.value.set(h * shape, h)
        u.uCrop.value.set(aspect > shape ? shape / aspect : 1, aspect < shape ? aspect / shape : 1)
        u.uTint.value.set(item.accent)
        u.uShow.value = 0
        u.uMap.value = null
        card.hover = card.tx = card.ty = 0
        u.uSeed.value = mod(i * 17.3, 61)
        if (parts.fonts) card.text.draw(item)
        const w = c.textWidth
        card.label.scale.set(w, w / TEXT_ASPECT, 1)
        card.label.position.set(-u.uSize.value.x / 2 + w / 2 - 0.12, -h / 2 - 0.33, c.textLift)
      }

      const map = photos.best(item.id)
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
      // lean toward the pointer and come forward a little
      const on = hit === i && !pointer.touch && !pointer.down ? 1 : 0
      const ease = 1 - Math.exp(-(on ? 7 : 4) * dt)
      card.hover += (on - card.hover) * ease
      card.tx += (on * hx * c.tilt - card.tx) * ease
      card.ty += (on * -hy * c.tilt - card.ty) * ease
      u.uHover.value = card.hover
      const lift = card.hover * c.hoverLift * motion.amount
      card.group.position.x += Math.sin(angle) * lift
      card.group.position.z += Math.cos(angle) * lift

      // face outward, but look at the viewer while near the front
      card.group.rotation.set(card.ty * motion.amount, angle * (1 - c.faceFront * near) + card.tx * motion.amount, -motion.flex * 0.05 * motion.amount)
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
