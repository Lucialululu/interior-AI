import { lazy, Suspense } from 'react'
import { useGallery } from './gallery/store'
import { Stage } from './scene/Stage'
import { Cursor } from './ui/Cursor'
import { Passcode } from './ui/Passcode'
import { Progress } from './ui/Progress'
import { Upload } from './ui/Upload'

// tuning panel: open the dev app with ?tune
const DevPanel = import.meta.env.DEV && new URLSearchParams(location.search).has('tune') ? lazy(() => import('./scene/DevPanel')) : null

export function App() {
  const locked = useGallery((s) => s.phase === 'locked')
  return (
    <>
      <Stage />
      {locked ? (
        <Passcode />
      ) : (
        <>
          <Progress />
          <Upload />
        </>
      )}
      <Cursor />
      {DevPanel && (
        <Suspense fallback={null}>
          <DevPanel />
        </Suspense>
      )}
    </>
  )
}
