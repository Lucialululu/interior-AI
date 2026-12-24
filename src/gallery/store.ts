import { create } from 'zustand'
import { openGallery, type GalleryItem, type GallerySource } from './source'
import { setBounds } from '../state/scroll'

type GalleryState = {
  items: GalleryItem[]
  source: GallerySource | null
  /** card currently at the front; updated only when it changes */
  front: number
}

export const useGallery = create<GalleryState>(() => ({ items: [], source: null, front: 0 }))

void openGallery().then(({ items, source }) => {
  setBounds(0, items.length - 1)
  useGallery.setState({ items, source })
})
