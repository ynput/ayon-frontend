import { lazyComponent } from '@shared/util/lazyComponent'
import type { EntityPickerDialogProps } from './EntityPickerDialog'

/** EntityPickerDialog, with code that loads the first time one opens (its tables, tooltips, search). */
export const EntityPickerDialog = lazyComponent<EntityPickerDialogProps>(() =>
  import('./EntityPickerDialog').then((m) => m.EntityPickerDialog),
)
