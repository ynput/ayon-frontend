import { createContext, useContext } from 'react'
import type { PowerpackContextType } from './PowerpackContext'

// Re-export from separate feature files for backwards compatibility
export { powerpackFeatureOrder, powerpackFeatures } from '../../config'
export { addonConfigs } from '../../config'

export const PowerpackContext = createContext<PowerpackContextType | undefined>(undefined)

export const usePowerpack = () => {
  const context = useContext(PowerpackContext)
  if (context === undefined) {
    throw new Error('usePowerpack must be used within a PowerpackProvider')
  }
  return context
}

/**
 * Whether there is a Power Pack licence, `false` while it is checked or outside the provider
 * (e.g. an editor rendered by an addon): for power features in shared components.
 */
export const useHasPowerLicense = () => {
  const context = useContext(PowerpackContext)
  return !!context?.powerLicense && !context.isLoading
}
