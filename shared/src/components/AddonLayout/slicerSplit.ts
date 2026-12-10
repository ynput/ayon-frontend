// Whether the page's <Slicer> (SlicerHost) offers split panels. SlicerHost renders inside the
// addon's page while the page context is built above it (useProjectPageSlotContext), so the
// flag goes through this store, keyed by the slicer's page (SlicerProvider page=).
import { useEffect, useSyncExternalStore } from 'react'

const splitByPage = new Map<string, boolean>()
const listeners = new Set<() => void>()

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const notify = () => listeners.forEach((listener) => listener())

/** SlicerHost: register the page's split while it is mounted. */
export const useRegisterSlicerSplit = (page: string, enabled: boolean) => {
  useEffect(() => {
    splitByPage.set(page, enabled)
    notify()
    return () => {
      splitByPage.delete(page)
      notify()
    }
  }, [page, enabled])
}

/**
 * Whether the page's slicer shows split panels (as `<Slicer>` does, before the license).
 * `undefined` until its SlicerHost mounts: the context then reports the saved panels, so a
 * split page does not first reach the addon with only its first panel (a double fetch).
 */
export const useSlicerSplitEnabled = (page: string) =>
  useSyncExternalStore(subscribe, () => splitByPage.get(page))
