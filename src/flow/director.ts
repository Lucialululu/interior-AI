import gsap from 'gsap'
import { arrange, shownRoom, unroll, useGallery } from '../gallery/store'
import { motion } from '../state/motion'
import { scroll } from '../state/scroll'
import { useRoute, type Route } from './route'
import { ENDLESS, stage } from './stage'

/** Moves the scene between screens. Every move starts from wherever things are, so it can be interrupted. */

const wide = () => window.innerWidth > window.innerHeight * 1.05
const pose = {
  entry: () => ({ top: -1.1, pan: 0, distance: 1, coil: 1 }),
  rooms: () => ({ top: ENDLESS, pan: wide() ? -2.4 : 0, distance: 1, coil: 1 }),
  upload: () => ({ top: ENDLESS, pan: wide() ? -2.6 : 0, distance: 1 }),
  gallery: () => ({ top: ENDLESS, pan: 0, distance: 1, coil: 0 }),
}

let intro: gsap.core.Timeline | null = null
export const skipIntro = () => void intro?.progress(1)

let travel: gsap.core.Tween | null = null
/** Flies down the spine to where the target already is `cards` away. Any input takes over. */
function descend(cards: number, duration: number) {
  travel?.kill()
  const from = { v: 0 }
  let expected = scroll.target
  let before = 0
  travel = gsap.to(from, {
    v: cards,
    duration,
    ease: 'sine.inOut',
    onUpdate() {
      if (scroll.target !== expected) return void travel?.kill()
      scroll.target += from.v - before
      before = from.v
      expected = scroll.target
      scroll.rest = Math.round(scroll.target)
    },
  })
}

/** With reduced motion there are no flights: the picture dips to dark, changes, and returns. */
function cut(change: () => void) {
  const veil = document.getElementById('veil')
  gsap.killTweensOf(veil)
  gsap.to(veil, {
    opacity: 1,
    duration: 0.18,
    onComplete: () => {
      change()
      gsap.to(veil, { opacity: 0, duration: 0.3, delay: 0.05 })
    },
  })
}

function assemble(room: string | null, open: string | null, ahead: number) {
  travel?.kill()
  arrange(room, open, open || !motion.amount ? 0 : ahead)
}

function show(next: Route, was: Route | null) {
  const still = motion.amount === 0
  const target = pose[next.screen]()
  const inSpiral = was?.screen === 'gallery' && stage.cards > 0.05
  gsap.killTweensOf(stage)
  winding = null
  stage.pull = Math.min(stage.pull, 0.4)

  if (still) {
    const change = () => {
      if (next.screen === 'gallery' || next.screen === 'rooms') assemble(next.room, next.open, 0)
      if (next.open) stage.openId = next.open
      Object.assign(stage, target, { cards: next.screen === 'gallery' || next.screen === 'rooms' ? 1 : 0, open: next.open ? 1 : 0, photo: 1, pull: 0, tint: 0 })
    }
    return was ? cut(change) : change()
  }

  gsap.to(stage, { ...target, pull: 0, tint: 0, duration: was ? 1.6 : 0, ease: 'power3.inOut' })

  if (next.screen === 'rooms') {
    gsap.to(stage, { open: 0, duration: 0.7, ease: 'power2.in' })
    if (stage.cards > 0.05 && shownRoom() === null) {
      arrange(null, null) // the spiral winds up into the coil
      gsap.to(stage, { cards: 1, duration: 0.8 })
    } else windRoom(null, stage.cards > 0.05 ? 0.3 : 0)
    return
  }

  if (next.screen !== 'gallery') {
    gsap.to(stage, { cards: 0, open: 0, duration: 0.7, ease: 'power2.in' })
    return
  }

  if (next.open) {
    const { items, front } = useGallery.getState()
    // from the grid or a link, any picture may be opened, not just the front one
    if (!inSpiral || was?.room !== next.room || items[front]?.id !== next.open) assemble(next.room, next.open, 0)
    stage.openId = next.open
    stage.photo = 1
    gsap.to(stage, { cards: 1, open: 1, duration: was ? 1.15 : 0, ease: 'power3.inOut' })
  } else if (was?.open) {
    // back the way it came
    gsap.to(stage, { cards: 1, duration: 0.6 })
    gsap.to(stage, {
      open: 0,
      duration: 0.95,
      ease: 'power3.inOut',
      onComplete: () => {
        stage.photo = 1
        const r = useRoute.getState()
        if (r.screen === 'gallery' && !r.open) arrange(r.room, null) // it may have been moved elsewhere
      },
    })
    if (was.room !== next.room) assemble(next.room, null, 0)
  } else if (was?.screen === 'rooms' && shownRoom() === next.room && !winding) {
    // the coil opens out into the spiral around the picture in front
    unroll()
    gsap.to(stage, { cards: 1, open: 0, duration: 0.6 })
    dive()
  } else if (inSpiral) {
    if (was!.room === next.room) return void gsap.to(stage, { cards: 1, open: 0, duration: 0.6 })
    gsap.to(stage, {
      cards: 0,
      duration: 0.5,
      ease: 'power2.in',
      onComplete: () => {
        assemble(next.room, null, 3)
        descend(3, 0.9)
        gsap.to(stage, { cards: 1, duration: 1.3, ease: 'power2.out' })
      },
    })
  } else {
    assemble(next.room, null, 6)
    if (was) descend(6, 1.7)
    else arrange(next.room, null, 0)
    gsap.to(stage, { cards: 1, duration: 1.5, delay: was ? 0.45 : 0.1, ease: 'power2.out' })
    if (was) dive()
  }
}

/** The camera swoops toward the spine and settles back. */
function dive() {
  gsap.to(stage, { keyframes: [{ distance: 0.74, duration: 0.75, ease: 'sine.inOut' }, { distance: 1, duration: 1.15, ease: 'sine.inOut' }], overwrite: 'auto' })
}

let winding: gsap.core.Tween | null = null
/** Room list: shows a category in the coil. */
function windRoom(room: string | null, out: number) {
  winding?.kill()
  winding = gsap.to(stage, {
    cards: 0,
    duration: out,
    ease: 'power1.in',
    onComplete: () => {
      winding = null
      arrange(room, null, 0)
      gsap.to(stage, { cards: 1, duration: 0.9, ease: 'power2.out' })
    },
  })
}
export function previewRoom(room: string | null) {
  if (useRoute.getState().screen !== 'rooms') return
  if (shownRoom() === room && !winding) return
  if (motion.amount) windRoom(room, 0.22)
  else arrange(room, null, 0)
}

/** The open picture has been deleted: let it fade before the list changes. */
export const dissolve = () => new Promise<void>((done) => void gsap.to(stage, { photo: 0, duration: motion.amount ? 0.5 : 0.2, onComplete: done }))

/** Light and particles lean toward a choice on the entry screen. */
export function attract(at: DOMRect | null, colour = '') {
  if (at) {
    stage.pullX = ((at.left + at.width / 2) / window.innerWidth) * 2 - 1
    stage.pullY = 1 - ((at.top + at.height / 2) / window.innerHeight) * 2
    stage.light = colour
  }
  gsap.to(stage, { pull: at ? motion.amount : 0, tint: at ? 0.75 : 0, duration: at ? 0.9 : 1.2, ease: 'power2.out', overwrite: 'auto' })
}

let started = false
/** Called once, when the gallery is first ready (or found empty). */
export function start() {
  if (started) return
  started = true
  const first = useRoute.getState()
  if (first.screen === 'entry') {
    if (motion.amount === 0) Object.assign(stage, pose.entry())
    else intro = gsap.timeline().fromTo(stage, { top: -9 }, { top: pose.entry().top, duration: 2.2, ease: 'power3.out' })
  } else {
    // wait for the first list, so an open picture can be found in it
    show(first, null)
  }
  useRoute.subscribe((next, was) => {
    intro?.kill()
    intro = null
    show(next, was)
  })
  window.addEventListener('resize', () => {
    const { pan } = pose[useRoute.getState().screen]()
    gsap.to(stage, { pan, duration: 0.4, overwrite: 'auto' })
  })
}

