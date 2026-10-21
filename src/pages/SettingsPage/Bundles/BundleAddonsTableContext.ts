import { createContext, useContext } from 'react'
import type { Addon } from './types'

export type AddonRow = Omit<Addon, 'version'> & {
  title: string
  version?: string | null
  dev?: { enabled?: boolean; path?: string }
}

// values the addons table cells read. They go through context rather than the column
// definitions: flexRender treats a column's cell function as a component type, so
// recreating the columns on every selection change would remount every cell
export type BundleAddonsTableContextValue = {
  isProject?: boolean
  readOnly?: boolean
  productionAddons: Record<string, string | null>
  selection: Addon[]
  addons: Addon[]
  onSetVersion: (addonName: string, version: string | null, isServer: boolean) => void
  onDevChange?: (addonNames: string[], payload: { value: any; key: 'enabled' | 'path' }) => void
}

export const BundleAddonsTableContext = createContext<BundleAddonsTableContextValue | null>(null)

export const useBundleAddonsTableContext = () => {
  const context = useContext(BundleAddonsTableContext)
  if (!context) {
    throw new Error('useBundleAddonsTableContext must be used within BundleAddonsTable')
  }
  return context
}
