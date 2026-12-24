import { Component, lazy, Suspense, useEffect, useRef, type ReactNode } from 'react'
import { start } from './flow/director'
import { useGallery } from './gallery/store'
import { giveUpOn3D, isFlat, useView } from './state/view'
import { Cursor } from './ui/Cursor'
import { Detail } from './ui/Detail'
import { Entry } from './ui/Entry'
import { Grid } from './ui/Grid'
import { Menu } from './ui/Menu'
import { Passcode } from './ui/Passcode'
import { Progress } from './ui/Progress'
import { Rooms, RoomSwitch } from './ui/Rooms'
import { Upload } from './ui/Upload'

const Stage = lazy(() => import('./scene/Stage'))

/** If the 3D scene fails for any reason, the pictures are still there as a grid. */
class Safe extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  componentDidCatch(e: unknown) {
    console.error('3D scene failed', e)
    giveUpOn3D()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

// tuning panel: open the dev app with ?tune
const DevPanel = import.meta.env.DEV && new URLSearchParams(location.search).has('tune') ? lazy(() => import('./scene/DevPanel')) : null

export function App() {
  const phase = useGallery((s) => s.phase)
  useEffect(() => {
    if (phase === 'ready') start()
  }, [phase])
  const flat = useView(isFlat)
  const broken = useView((v) => v.broken)
  // not even loaded until it is wanted; afterwards only paused, so switching back is instant
  const wanted = useRef(false)
  if (!flat) wanted.current = true
  useEffect(() => void document.documentElement.classList.toggle('is-flat', flat), [flat])
  return (
    <>
      {wanted.current && !broken && (
        <Safe>
          <Suspense fallback={null}>
            <Stage paused={flat} />
          </Suspense>
        </Safe>
      )}
      {phase === 'locked' ? (
        <Passcode />
      ) : (
        phase !== 'loading' && (
          <>
            <Entry />
            <Rooms />
            <RoomSwitch />
            <Grid />
            <Progress />
            <Upload />
            <Detail />
            <Menu />
          </>
        )
      )}
      <div id="veil" className="veil" />
      <Cursor />
      {DevPanel && (
        <Suspense fallback={null}>
          <DevPanel />
        </Suspense>
      )}
    </>
  )
}
