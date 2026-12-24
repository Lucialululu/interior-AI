import { Stage } from './scene/Stage'
import { Cursor } from './ui/Cursor'
import { Progress } from './ui/Progress'
import { lazy, Suspense } from 'react'

const DevPanel = import.meta.env.DEV ? lazy(() => import('./scene/DevPanel')) : null

export function App() {
  return (
    <>
      <Stage />
      <div className="hud hud--tl">
        <strong>Phase 3</strong> &nbsp;/&nbsp; mouse
      </div>
      <div className="hud hud--bl">Scroll &nbsp;·&nbsp; drag &nbsp;·&nbsp; arrow keys</div>
      <Progress />
      <Cursor />
      {DevPanel && (
        <Suspense fallback={null}>
          <DevPanel />
        </Suspense>
      )}
    </>
  )
}
