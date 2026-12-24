import { forwardRef, useState } from 'react'
import { getOverlayScrollbars } from './loadOverlayScrollbars'

// ARC's dropdowns import overlayscrollbars for their open list. The build points that import
// here (vite-plugins/redirectImports.ts) and src/index.tsx loads it after start up, so it stays out
// of the start up bundle. A list that opens before it is there scrolls natively, and keeps doing so
// until it closes: changing over renders its options again, which loses the focused one and with it
// the keyboard. (React.lazy does that to the first list even when the code has loaded.)
export const OverlayScrollbarsComponent = forwardRef<any, any>((props, ref) => {
  const [Scrollbars] = useState(getOverlayScrollbars)

  if (Scrollbars) return <Scrollbars {...props} ref={ref} />
  return (
    <div ref={ref} className={props.className} style={{ overflow: 'auto', ...props.style }}>
      {props.children}
    </div>
  )
})
OverlayScrollbarsComponent.displayName = 'LazyOverlayScrollbars'
