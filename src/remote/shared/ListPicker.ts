// @ynput/ayon-frontend-shared/ListPicker for addons (see src/remote/AGENTS.md, "Heavy components")
import { lazyExport } from './lazyExport'

export * from '@shared/containers/ListPicker/index'

export const ListPicker = lazyExport(
  () => import('@shared/containers/ListPicker/ListPicker'),
  'ListPicker',
)
export const ListPickerDialog = lazyExport(
  () => import('@shared/containers/ListPicker/ListPickerDialog'),
  'ListPickerDialog',
)
