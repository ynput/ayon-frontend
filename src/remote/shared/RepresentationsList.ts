// @ynput/ayon-frontend-shared/RepresentationsList for addons (see src/remote/AGENTS.md, "Heavy components")
import { lazyExport } from './lazyExport'

export * from '@shared/containers/RepresentationsList/index'

export const RepresentationsList = lazyExport(
  () => import('@shared/containers/RepresentationsList/RepresentationsList'),
  'RepresentationsList',
)
