// @ynput/ayon-frontend-shared/ProjectsTable for addons (see src/remote/AGENTS.md, "Heavy components")
import { lazyExport } from './lazyExport'

export * from '@shared/containers/ProjectsTable/index'

export const ProjectsTable = lazyExport(
  () => import('@shared/containers/ProjectsTable/ProjectsTable'),
  'default',
)
export const ProjectsList = lazyExport(
  () => import('@shared/containers/ProjectsTable/ProjectsList/ProjectsList'),
  'default',
)
