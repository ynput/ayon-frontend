// @ynput/ayon-react-components for addons (see src/remote/AGENTS.md, "Heavy components")
import { lazyExport } from './lazyExport'

export * from '@ynput/ayon-react-components'

// brings the list of every Material symbol
export const IconSelect = lazyExport(() => import('./arcIconSelect'), 'IconSelect')
