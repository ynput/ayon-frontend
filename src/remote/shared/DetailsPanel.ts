// @ynput/ayon-frontend-shared/DetailsPanel for addons (see src/remote/AGENTS.md, "Heavy components")
import { lazyExport } from './lazyExport'

export * from '@shared/containers/DetailsPanel/index'

export const DetailsPanel = lazyExport(
  () => import('@shared/containers/DetailsPanel/DetailsPanel'),
  'DetailsPanel',
)
export const DetailsPanelSlideOut = lazyExport(
  () =>
    import('@shared/containers/DetailsPanel/components/DetailsPanelSlideOut/DetailsPanelSlideOut'),
  'DetailsPanelSlideOut',
)
export const EntityFeed = lazyExport(
  () => import('@shared/containers/DetailsPanel/EntityFeed'),
  'EntityFeed',
)
