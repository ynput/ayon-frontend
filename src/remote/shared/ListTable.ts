// @ynput/ayon-frontend-shared/ListTable for addons (see src/remote/AGENTS.md, "Heavy components")
import { lazyExport } from './lazyExport'

export * from '@shared/containers/ListTable/index'

export const ListTable = lazyExport(
  () => import('@shared/containers/ListTable/ListTable'),
  'ListTable',
)
export const RecordsTable = lazyExport(
  () => import('@shared/containers/ListTable/RecordsTable'),
  'RecordsTable',
)
