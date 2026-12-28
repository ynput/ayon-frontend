import { lazyComponent } from '@shared/util/lazyComponent'
import type { EnumItemDialogProps } from './EnumItemDialog'

const EnumItemDialogCode = lazyComponent<EnumItemDialogProps>(() =>
  import('./EnumItemDialog').then((m) => m.EnumItemDialog),
)

/** EnumItemDialog, with code that loads the first time one opens (the icon and colour pickers). */
export const EnumItemDialog = (props: EnumItemDialogProps) =>
  props.item ? <EnumItemDialogCode {...props} /> : null
