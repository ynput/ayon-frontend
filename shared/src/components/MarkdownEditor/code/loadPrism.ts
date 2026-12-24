import { useEffect, useState } from 'react'

// Prism and its languages (prism.ts) load the first time a code block needs them
type PrismModule = typeof import('./prism')

let prism: PrismModule | undefined
let loading: Promise<PrismModule> | undefined

export const loadPrism = () =>
  (loading ??= import('./prism').then(
    (module) => (prism = module),
    (error) => {
      // a failed download (e.g. a new deploy) is tried again next time
      loading = undefined
      throw error
    },
  ))

// the prism module if it has loaded already
export const getLoadedPrism = () => prism

// the prism module once it has loaded, undefined until then (or when not enabled)
export const usePrism = (enabled = true) => {
  const [module, setModule] = useState(() => prism)
  useEffect(() => {
    if (!enabled || module) return
    let active = true
    loadPrism().then(
      (loaded) => active && setModule(loaded),
      () => {},
    )
    return () => {
      active = false
    }
  }, [enabled, module])
  return enabled ? module : undefined
}
