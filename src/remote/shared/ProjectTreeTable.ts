// @ynput/ayon-frontend-shared/ProjectTreeTable for addons (see src/remote/AGENTS.md, "Heavy components")
import { lazyExport } from './lazyExport'

export * from '@shared/containers/ProjectTreeTable/index'

export const ProjectTreeTable = lazyExport(
  () => import('@shared/containers/ProjectTreeTable/ProjectTreeTable'),
  'ProjectTreeTable',
)
export const MarkdownWidget = lazyExport(
  () => import('@shared/containers/ProjectTreeTable/widgets/MarkdownWidget'),
  'MarkdownWidget',
)
