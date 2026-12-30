// @ynput/ayon-frontend-shared/Feed for addons (see src/remote/AGENTS.md, "Heavy components")
import { lazyExport } from './lazyExport'

export * from '@shared/containers/Feed/index'

export const Feed = lazyExport(() => import('@shared/containers/Feed/Feed'), 'Feed')
