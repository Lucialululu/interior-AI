import { lazy, Suspense, useEffect } from 'react'
import { start } from './flow/director'
import { useGallery } from './gallery/store'
import { Stage } from './scene/Stage'
import { Cursor } from './ui/Cursor'
import { Detail } from './ui/Detail'
import { Entry } from './ui/Entry'
import { Menu } from './ui/Menu'
import { Passcode } from './ui/Passcode'
import { Progress } from './ui/Progress'
import { Rooms, RoomSwitch } from './ui/Rooms'
import { Upload } from './ui/Upload'

// tuning panel: open the dev app with ?tune
const DevPanel = import.meta.env.DEV && new URLSearchParams(location.search).has('tune') ? lazy(() => import('./scene/DevPanel')) : null

export function App() {
  const phase = useGallery((s) => s.phase)
  useEffect(() => {
    if (phase === 'ready') start()
  }, [phase])
  return (
    <>
      <Stage />
      {phase === 'locked' ? (
        <Passcode />
      ) : (
        phase !== 'loading' && (
          <>
            <Entry />
            <Rooms />
            <RoomSwitch />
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
