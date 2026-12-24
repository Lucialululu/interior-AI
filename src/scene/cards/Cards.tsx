import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { createCardGeometry } from './cardGeometry'
import { createCardMaterial, createSharedCardUniforms } from './cardMaterial'
import { CardText, TEXT_ASPECT, createTextMaterial, fontsReady } from './cardText'
import { Floaters } from './Floaters'
import { PhotoCache } from './photoCache'
import { SceneCopy } from './sceneCopy'
import { config, configMeta } from '../scene.config'
import { spinePathX } from '../spine/spineState'
import type { GalleryItem, GallerySource } from '../../gallery/source'
import { useRoute } from '../../flow/route'
import { stage } from '../../flow/stage'
import { useGallery } from '../../gallery/store'
import { motion, trailingTurn } from '../../state/motion'
import { NOTHING, pointer } from '../../state/pointer'
import { scroll } from '../../state/scroll'

/** Cards that exist at once; each is reused for whichever picture needs it. */
const POOL = 16
const AHEAD = 8

const _ray = new THREE.Raycaster()
const _ndc = new THREE.Vector2()
const _o = new THREE.Vector3()
const _d = new THREE.Vector3()
const _inv = new THREE.Matrix4()

const mod = (a: number, n: number) => ((a % n) + n) % n

export function Cards() {
  const items = useGallery((s) => s.all)
  const source = useGallery((s) => s.source)
  const kit = useMemo(() => {
    const copy = new SceneCopy()
    return { copy, shared: createSharedCardUniforms(copy.uniform) }
  }, [])
  useEffect(() => () => kit.copy.dispose(), [kit])
  return source && items.length ? (
    <>
      <Spiral source={source} kit={kit} />
      <Floaters source={source} kit={kit} />
    </>
  ) : null
}

/** What every card on screen shares. */
export type CardKit = { copy: SceneCopy; shared: ReturnType<typeof createSharedCardUniforms> }

export function createPool(shared: CardKit['shared'], size: number) {
  const geometry = createCardGeometry()
  const plane = new THREE.PlaneGeometry(1, 1)
  const root = new THREE.Group()
  const cards = Array.from({ length: size }, () => {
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
  const dispose = () => {
    geometry.dispose()
    plane.dispose()
    cards.forEach((c) => {
      c.material.dispose()
      c.textMaterial.dispose()
      c.text.texture.dispose()
    })
  }
  return { root, cards, dispose }
}
type PoolCard = ReturnType<typeof createPool>['cards'][number]

/**
 * Small cards keep roughly the picture's shape (3:4 .. 16:10). `wide` takes them to
 * the spiral's wide format, filled by the photo; `whole` opens that to the full photo.
 */
export function shapeCard(card: PoolCard, item: GalleryItem, whole = 0, wide = 0) {
  const c = config.cards
  const aspect = item.width / item.height
  const limited = THREE.MathUtils.lerp(Math.min(1.6, Math.max(0.75, aspect)), c.wide, wide)
  const h = Math.sqrt(THREE.MathUtils.lerp(c.area, c.wideArea, wide) / limited)
  const shape = limited + (aspect - limited) * whole
  const u = card.material.uniforms
  u.uSize.value.set(h * shape, h)
  u.uCrop.value.set(aspect > shape ? shape / aspect : 1, aspect < shape ? aspect / shape : 1)
  const w = THREE.MathUtils.lerp(c.textWidth, c.wideText, wide)
  card.label.scale.set(w, w / TEXT_ASPECT, 1)
  card.label.position.set((-h * limited) / 2 + w / 2 - 0.12, -h / 2 - 0.33 - 0.06 * wide, c.textLift)
}

/** Settles the open picture into its place on the page, exactly facing the camera. */
function present(card: PoolCard, camera: THREE.PerspectiveCamera, width: number, height: number, o: number) {
  const { rect } = stage
  const size = card.material.uniforms.uSize.value as THREE.Vector2
  const depth = 1.6 // nearer than any drifting dust
  const perPixel = (2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / height
  const fit = Math.min(rect.w / size.x, rect.h / size.y) * perPixel
  _o.set((rect.x + rect.w / 2 - width / 2) * perPixel, (height / 2 - rect.y - rect.h / 2) * perPixel, -depth)
  _o.applyQuaternion(camera.quaternion).add(camera.position)
  card.group.position.lerp(_o, o)
  card.group.quaternion.slerp(camera.quaternion, o)
  // size on screen grows steadily, although the card also comes closer
  card.group.scale.setScalar(THREE.MathUtils.lerp(card.group.scale.x, fit, o))
}

/** Where on the card the last pick landed, -1..1. */
const _hit = { x: 0, y: 0 }

/** Which card is under the pointer: ray against each card's face, nearest wins. */
function pick(cards: PoolCard[], camera: THREE.Camera) {
  let hit = NOTHING
  _hit.x = _hit.y = 0
  if (!pointer.onScene || useRoute.getState().screen !== 'gallery' || stage.cards <= 0.9 || stage.open >= 0.1) return hit
  _ray.setFromCamera(_ndc.set(pointer.nx, pointer.ny), camera)
  let best = Infinity
  for (const card of cards) {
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
    _hit.x = x * 2
    _hit.y = y * 2
  }
  return hit
}

/** The spiral: a helix of glass cards around the spine, driven by the scroll. */
function Spiral({ source, kit }: { source: GallerySource; kit: CardKit }) {
  const gl = useThree((s) => s.gl)
  const parts = useMemo(() => {
    const { copy, shared } = kit
    const pool = createPool(shared, POOL)
    // an empty object drawn after the spine and before the cards: takes the scene copy
    const marker = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ transparent: true, colorWrite: false, depthWrite: false }))
    marker.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3))
    marker.frustumCulled = false
    marker.renderOrder = 4
    marker.onBeforeRender = (renderer) => copy.capture(renderer)
    return { shared, pool, marker, seen: -1, fonts: false, ambient: '' }
  }, [kit])
  const photos = useMemo(() => new PhotoCache(source, gl), [source, gl])
  const camera = useThree((s) => s.camera)

  useEffect(() => {
    pointer.pick = () => pick(parts.pool.cards, camera)
    return () => void (pointer.pick = () => NOTHING)
  }, [parts, camera])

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
      parts.marker.geometry.dispose()
      parts.marker.material.dispose()
      parts.pool.dispose()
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
      pool.cards.forEach((card) => (card.index = NaN))
    }
    shared.uRipple.value.set(config.fluid.rippleFront * (1 - stage.open), config.fluid.ripple)
    gl.getDrawingBufferSize(shared.uResolution.value)
    shared.uTime.value = state.clock.elapsedTime
    shared.uBend.value = Math.abs(motion.flex) * c.bend * motion.amount

    const s = scroll.current
    // `at` counts along the spine; items[at - offset] is the picture there
    const { items, offset, front: before } = useGallery.getState()
    const { screen } = useRoute.getState()
    if (!items.length) {
      for (const card of pool.cards) card.group.visible = false
      pointer.hover = NOTHING
      return
    }
    const coil = stage.coil
    const round = screen === 'rooms'
    const at = round ? Math.round(s) : Math.min(offset + items.length - 1, Math.max(offset, Math.round(s)))
    const front = mod(at - offset, items.length)
    if (before !== front) useGallery.setState({ front })
    if (screen !== 'gallery' && !round) parts.ambient = ''
    else if (parts.ambient !== items[front].accent) stage.light = parts.ambient = items[front].accent
    photos.update(items, front, Math.abs(scroll.velocity) > 3, round)

    const hit = pointer.present ? pick(pool.cards, state.camera) : NOTHING
    const { x: hx, y: hy } = _hit
    pointer.hover = hit

    const angleStep = THREE.MathUtils.degToRad(config.spine.cardAngle)
    const narrow = state.size.width / state.size.height < 0.8
    const k = config.coil
    const radius = THREE.MathUtils.lerp(c.radius, k.radius, coil)
    const across = THREE.MathUtils.lerp(narrow ? c.narrowSpread : c.spread, k.radius, coil)
    const first = at - (POOL - AHEAD) + 1
    for (let i = first; i < first + POOL; i++) {
      const card = pool.cards[mod(i, POOL)]
      // the coil goes on for ever; its repeats fade as it opens into the spiral
      const beyond = i < offset || i >= offset + items.length
      const item = beyond && coil < 0.01 ? undefined : items[mod(i - offset, items.length)]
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
        u.uTint.value.set(item.accent)
        u.uShow.value = 0
        u.uMap.value = null
        card.hover = card.tx = card.ty = 0
        u.uSeed.value = mod(i * 17.3, 61)
        if (parts.fonts) card.text.draw(item)
      }
      // the full spiral is taller than the screen; its far ends are never seen
      if (coil < 0.01 && Math.abs(i - s) > 6.5) {
        card.group.visible = false
        continue
      }
      const opened = item.id === stage.openId && !beyond ? stage.open : 0
      shapeCard(card, item, opened, 1 - coil)

      const map = photos.best(item.id)
      u.uMap.value = map
      u.uShow.value = map ? Math.min(1, u.uShow.value + dt * 1.4) : 0

      // place on the helix, trailing with the part of the spine at the same height
      const d = i - s
      const near = Math.exp(-(d * d) / 0.3)
      // cards join from the front outward; when leaving they scatter
      const there = THREE.MathUtils.smoothstep(stage.cards * 1.45 - Math.min(Math.abs(d), 4.5) * 0.1, 0, 1)
      const away = (1 - there) * motion.amount * (1 - 0.6 * coil)
      u.uFade.value = opened > 0 ? stage.photo : there * (1 - stage.open) * (beyond ? coil : 1) * (1 - coil * THREE.MathUtils.smoothstep(Math.abs(d), 6, 7.3))
      if (u.uFade.value < 0.01) {
        card.group.visible = false
        continue
      }
      const y = -d * THREE.MathUtils.lerp(narrow ? config.spine.narrowStep : config.spine.cardStep, narrow ? k.narrowStep : k.step, coil)
      const angle = d * THREE.MathUtils.lerp(angleStep, k.angle, coil) + trailingTurn(y, angleStep)
      card.group.position.set(
        Math.sin(angle) * across + spinePathX(y, state.clock.elapsedTime) * (1 - near),
        y + c.lift + (narrow ? k.narrowLift * coil : 0) + Math.sin(state.clock.elapsedTime * 0.5 + i * 1.9) * 0.03 * motion.amount,
        Math.cos(angle) * radius,
      )
      // lean toward the pointer and come forward a little
      const on = hit === i && !pointer.touch && !pointer.down ? 1 : 0
      const ease = 1 - Math.exp(-(on ? 7 : 4) * dt)
      card.hover += (on - card.hover) * ease
      card.tx += (on * hx * c.tilt - card.tx) * ease
      card.ty += (on * -hy * c.tilt - card.ty) * ease
      u.uHover.value = card.hover
      const seed = u.uSeed.value as number
      card.group.position.x += Math.sin(seed * 3.1) * 3.4 * away
      card.group.position.y += (Math.cos(seed * 5.3) * 2.2 - 0.8) * away
      card.group.position.z += (Math.sin(seed * 7.7) * 1.5 + 0.8) * away
      const lift = card.hover * c.hoverLift * motion.amount
      card.group.position.x += Math.sin(angle) * lift
      card.group.position.z += Math.cos(angle) * lift

      // face outward, but look at the viewer while near the front
      card.group.rotation.set(card.ty * motion.amount + Math.sin(seed) * 0.9 * away, Math.cos(seed * 2.3) * 1.2 * away + angle * (1 - c.faceFront * near) - (narrow ? 0 : c.sideTurn * Math.sin(angle) * (1 - coil)) + card.tx * motion.amount, -motion.flex * 0.05 * motion.amount)
      card.group.scale.setScalar(THREE.MathUtils.lerp(narrow ? c.narrowScale : 1, narrow ? k.narrowScale : k.scale, coil) * (1 - 0.25 * away))
      if (opened > 0) present(card, state.camera as THREE.PerspectiveCamera, state.size.width, state.size.height, opened)

      const ad = Math.abs(d)
      const paint = THREE.MathUtils.smoothstep(ad, c.clearZone, c.paintBy)
      u.uPaint.value = paint * (1 - coil * (1 - k.paint))
      u.uFar.value = THREE.MathUtils.clamp(0.5 - 0.5 * Math.cos(Math.min(Math.PI, ad * THREE.MathUtils.lerp(angleStep, k.angle, coil))), 0, 1)

      const t = card.textMaterial.uniforms
      const apart = THREE.MathUtils.smoothstep(ad, 0.06, 0.95)
      t.uBreak.value = apart * motion.amount
      t.uSide.value = d >= 0 ? 1 : -1
      t.uTime.value = state.clock.elapsedTime
      t.uFade.value = (parts.fonts ? 1 : 0) * (1 - THREE.MathUtils.smoothstep(ad, motion.amount ? 0.9 : 0.1, motion.amount ? 1.7 : 0.6)) * there * Math.max(0, 1 - stage.open * 4) * Math.max(0, 1 - coil * 3)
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
