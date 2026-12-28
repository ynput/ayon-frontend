import type { ComponentType } from 'react'

let scrollbars: ComponentType<any> | undefined

// overlayscrollbars-react, for ARC's dropdown lists (LazyOverlayScrollbars.tsx)
export const loadOverlayScrollbars = () =>
  import('overlayscrollbars-react').then((m) => {
    scrollbars = m.OverlayScrollbarsComponent
  })

export const getOverlayScrollbars = () => scrollbars
