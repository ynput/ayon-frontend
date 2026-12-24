import {
  createElement,
  forwardRef,
  lazy,
  Suspense,
  useState,
  type ComponentType,
  type FunctionComponent,
  type ReactNode,
} from 'react'

/**
 * A component whose code is downloaded the first time it renders, behind its own Suspense
 * boundary, so it stays out of the bundle of everything that imports it.
 * `load` resolves to the component, e.g. `() => import('./Dialog').then((m) => m.Dialog)`.
 * `fallback` renders while it loads (default: nothing). A ref is set once it has loaded.
 * `preload()` starts the download early, e.g. on hover or after start up. Once it is done the
 * component renders straight away, without the fallback.
 */
export const lazyComponent = <P extends object>(
  load: () => Promise<ComponentType<P>>,
  fallback: ((props: P) => ReactNode) | null = null,
) => {
  let promise: Promise<{ default: ComponentType<P> }> | undefined
  let loaded: ComponentType<P> | undefined
  const preload = () =>
    (promise ??= load().then(
      (component) => {
        loaded = component
        return { default: component }
      },
      (error) => {
        // a failed preload (e.g. after a new deploy) is tried again by the next preload or the
        // first render; once it has rendered, React.lazy keeps the failure
        promise = undefined
        throw error
      },
    ))
  const Lazy = lazy(preload)
  const LazyComponent = forwardRef<unknown, P>((props, ref) => {
    // decided once: another component would mount again
    const [Component] = useState(() => (loaded ?? Lazy) as unknown as ComponentType<object>)
    return createElement(
      Suspense,
      { fallback: fallback ? fallback(props as P) : null },
      createElement(Component, ref ? { ...props, ref } : props),
    )
  })
  LazyComponent.displayName = 'LazyComponent'
  return Object.assign(LazyComponent as unknown as FunctionComponent<P>, { preload })
}
