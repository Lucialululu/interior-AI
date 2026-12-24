import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { createPool, shapeCard, type CardKit } from './Cards'
import { fontsReady } from './cardText'
import { PhotoCache } from './photoCache'
import { config } from '../scene.config'
import { useRoute } from '../../flow/route'
import { preview, stage } from '../../flow/stage'
import type { GalleryItem, GallerySource } from '../../gallery/source'
import { useGallery } from '../../gallery/store'
import { useUploads } from '../../gallery/uploads'
import { motion } from '../../state/motion'

const COUNT = 6
const PREVIEWS = 4
/** x, y, z, turn: loosely either side of the spine */
const PLACES = [
  [-1.45, 1.5, 3.0, 0.3],
  [1.55, 0.95, 2.7, -0.36],
  [-1.3, -0.95, 3.2, 0.26],
  [1.6, -1.4, 2.9, -0.3],
  [0.1, 0.3, 3.7, 0.05],
  [0.1, -2.05, 3.5, -0.1],
]
const HOLD = 1.7 // seconds a sorted picture stays to be read
const FLY = 0.9 // seconds into the spine

type Slot = { item: GalleryItem | null; here: number; sorted: number; fly: number }

/**
 * Loose cards beside the spine: a taste of a category on the room list, and
 * new pictures being read and then drawn into the spine on the upload screen.
 */
export function Floaters({ source, kit }: { source: GallerySource; kit: CardKit }) {
  const gl = useThree((s) => s.gl)
  const parts = useMemo(
    () => ({
      pool: createPool(kit.shared, COUNT),
      slots: Array.from({ length: COUNT }, (): Slot => ({ item: null, here: 0, sorted: 0, fly: 0 })),
      /** uploads already drawn into the spine */
      gone: new Set<string>(),
      wanted: [] as GalleryItem[],
      key: '',
      from: null as GalleryItem[] | null,
      loading: [] as GalleryItem[],
      fonts: false,
    }),
    [kit],
  )
  const photos = useMemo(() => new PhotoCache(source, gl), [source, gl])
  useEffect(() => {
    void fontsReady.finally(() => (parts.fonts = true))
    photos.open()
    return () => photos.dispose()
  }, [photos, parts])
  useEffect(() => () => parts.pool.dispose(), [parts])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const { screen } = useRoute.getState()
    const { all, byId } = useGallery.getState()
    const { slots, pool, gone } = parts
    const t = state.clock.elapsedTime
    const narrow = state.size.width / state.size.height < 1.05

    if (screen === 'rooms' && (parts.key !== String(preview.room) || parts.from !== all)) {
      parts.key = String(preview.room)
      parts.from = all
      parts.wanted = all.filter((i) => !preview.room || i.roomId === preview.room).slice(0, PREVIEWS)
    }

    let changed = false
    for (let i = 0; i < COUNT; i++) {
      const slot = slots[i]
      const card = pool.cards[i]
      // what this place should show now
      let want: GalleryItem | null = null
      if (screen === 'rooms') want = parts.wanted[i] ?? null
      else if (screen === 'upload') {
        if (slot.item && !gone.has(slot.item.id) && useUploads.getState().added.includes(slot.item.id)) want = byId.get(slot.item.id) ?? null
        else if (!slot.item)
          for (const id of useUploads.getState().added)
            if (!gone.has(id) && byId.has(id) && !slots.some((s) => s.item?.id === id)) {
              want = byId.get(id)!
              break
            }
      }

      if (want && slot.item?.id === want.id) {
        if (slot.item !== want) card.text.draw({ title: want.category, category: '' })
        slot.item = want
      }
      const stay = !!want && slot.item?.id === want.id
      if (!stay && slot.item) {
        slot.here -= dt * (motion.amount ? 4.5 : 8)
        if (slot.here <= 0) {
          slot.item = null
          changed = true
        }
      }
      if (!slot.item && want) {
        slot.item = want
        slot.here = slot.sorted = slot.fly = 0
        card.text.draw({ title: want.category, category: '' })
        card.material.uniforms.uTint.value.set(want.accent)
        card.material.uniforms.uSeed.value = i * 0.37
        changed = true
      }
      const item = slot.item
      card.group.visible = !!item
      if (!item) continue

      const u = card.material.uniforms
      const map = photos.best(item.id)
      u.uMap.value = map
      u.uShow.value = map ? 1 : 0
      if (stay && map) slot.here = Math.min(1, slot.here + dt * 1.8)

      // once sorted: name it, let it be read, then into the spine
      const uploading = screen === 'upload'
      if (uploading && stay && item.sorted && slot.here > 0.9) {
        slot.sorted += dt
        if (slot.sorted > HOLD) slot.fly = Math.min(1, slot.fly + dt / FLY)
        if (slot.fly >= 1) {
          gone.add(item.id)
          slot.here = 0
        }
      }

      shapeCard(card, item)
      const ease = slot.here * slot.here * (3 - 2 * slot.here)
      const fly = slot.fly * slot.fly * slot.fly
      const [x, y, z, turn] = PLACES[i]
      const spread = narrow ? 1.12 : 1
      const bob = Math.sin(t * 0.6 + i * 2.1) * 0.07 * motion.amount
      // nearer cards slide further when the camera moves aside, so follow it
      card.group.position.set((x * spread + (stage.pan * z) / config.camera.position[2]) * (1 - fly), (y * spread + (narrow ? 2.7 : 0.1) + bob) * (1 - fly * 0.4), z * (1 - fly) - (1 - ease) * 1.2 * motion.amount)
      card.group.rotation.set(0, turn + Math.sin(t * 0.4 + i) * 0.05 * motion.amount + fly * 2.6, 0)
      card.group.scale.setScalar((narrow ? 0.56 : 0.41) * (0.9 + 0.1 * ease) * (1 - 0.92 * fly))
      u.uPaint.value = fly
      u.uFar.value = 0
      u.uFade.value = ease * (motion.amount ? 1 : 1 - fly)
      const waiting = uploading && !item.sorted
      u.uScan.value += ((waiting ? 1 : 0) - u.uScan.value) * (1 - Math.exp(-5 * dt))

      const label = card.textMaterial.uniforms
      card.label.visible = uploading && parts.fonts && slot.sorted > 0
      card.label.scale.multiplyScalar(1.35) // smaller cards, so larger letters
      card.label.position.x += 0.54
      label.uBreak.value = Math.max(1 - slot.sorted * 1.6, slot.fly) * motion.amount
      label.uSide.value = 1
      label.uTime.value = t
      label.uFade.value = Math.min(1, slot.sorted * 3) * (1 - slot.fly) * ease
    }
    if (changed) parts.loading = slots.flatMap((s) => (s.item ? [s.item] : []))
    photos.update(parts.loading, 0, false)
  })

  return <primitive object={parts.pool.root} />
}
