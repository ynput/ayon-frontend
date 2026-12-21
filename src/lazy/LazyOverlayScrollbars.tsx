import { forwardRef, lazy, Suspense } from 'react'
import { loadOverlayScrollbars } from './loadOverlayScrollbars'

// ARC's dropdowns import overlayscrollbars for their open list. The build points that import
// here (vite-plugins/redirectImports.ts) and src/index.tsx loads it after start up, so it stays out
// of the start up bundle. Until it is there, the list scrolls natively.
const Scrollbars = lazy(() =>
  loadOverlayScrollbars().then((m) => ({ default: m.OverlayScrollbarsComponent })),
)

export const OverlayScrollbarsComponent = forwardRef<unknown, any>((props, ref) => (
  <Suspense
    fallback={
      <div className={props.className} style={{ overflow: 'auto', ...props.style }}>
        {props.children}
      </div>
    }
  >
    <Scrollbars {...props} ref={ref} />
  </Suspense>
))
OverlayScrollbarsComponent.displayName = 'LazyOverlayScrollbars'
