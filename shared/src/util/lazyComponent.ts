import { createElement, lazy, Suspense, type ComponentType, type ReactNode } from 'react'

/**
 * A component whose code is downloaded the first time it renders, behind its own Suspense
 * boundary, so it stays out of the bundle of everything that imports it.
 * `load` resolves to the component, e.g. `() => import('./Dialog').then((m) => m.Dialog)`.
 * `fallback` renders while it loads (default: nothing).
 * `preload()` starts the download early, e.g. on hover or after start up.
 */
export const lazyComponent = <P extends object>(
  load: () => Promise<ComponentType<P>>,
  fallback: ((props: P) => ReactNode) | null = null,
) => {
  let promise: Promise<{ default: ComponentType<P> }> | undefined
  const preload = () =>
    (promise ??= load().then(
      (component) => ({ default: component }),
      (error) => {
        // a failed preload (e.g. after a new deploy) is tried again by the next preload or the
        // first render; once it has rendered, React.lazy keeps the failure
        promise = undefined
        throw error
      },
    ))
  const Lazy = lazy(preload)
  const LazyComponent = (props: P) =>
    createElement(
      Suspense,
      { fallback: fallback ? fallback(props) : null },
      createElement(Lazy as unknown as ComponentType<P>, props),
    )
  return Object.assign(LazyComponent, { preload })
}
