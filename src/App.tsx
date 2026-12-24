import { Stage } from './scene/Stage'
import { lazy, Suspense } from 'react'

const DevPanel = import.meta.env.DEV ? lazy(() => import('./scene/DevPanel')) : null

export function App() {
  return (
    <>
      <Stage />
      <div className="hud hud--tl">
        <strong>Phase 1</strong> &nbsp;/&nbsp; look test
      </div>
      {DevPanel && (
        <Suspense fallback={null}>
          <DevPanel />
        </Suspense>
      )}
    </>
  )
}
