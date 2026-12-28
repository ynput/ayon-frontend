// @ynput/ayon-frontend-shared/Slicer for addons (see src/remote/AGENTS.md, "Heavy components")
import { lazyExport } from './lazyExport'

export * from '@shared/containers/Slicer/index'

export const Slicer = lazyExport(
  () => import('@shared/containers/Slicer/components/Slicer'),
  'Slicer',
)
